import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync as DB } from "node:sqlite";

/**
 * 本機 SQLite 資料庫（Node 內建 node:sqlite，不需要金鑰）。
 * 檔案存在 data/cinemate.db（已加入 .gitignore）。
 *
 * Vercel 這類 serverless 平台的檔案系統是暫時的，資料存不住，
 * 所以在那裡自動停用，網站退回訪客模式。
 */
export function dbEnabled(): boolean {
  if (process.env.CINEMATE_DB === "off") return false;
  if (process.env.VERCEL) return false;
  return true;
}

let db: DB | null = null;

export function getDb(): DB {
  if (db) return db;
  // 延後載入：停用時完全不碰 node:sqlite。
  // Turbopack 還不認得 node:sqlite，用 getBuiltinModule 直接向 Node 取，不經過打包工具。
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
  const file = process.env.CINEMATE_DB_FILE ?? path.join(process.cwd(), "data", "cinemate.db");
  mkdirSync(path.dirname(file), { recursive: true });
  const connection = new DatabaseSync(file);
  connection.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at    TEXT NOT NULL
    );

    -- 只存 token 的 SHA-256，資料庫外洩也無法直接拿來登入
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

    -- 每位使用者一列 JSON：口味、評分、片單、主題
    CREATE TABLE IF NOT EXISTS profiles (
      user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      state      TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 海外好片雷達：使用者回報「台灣其實看得到」的片，之後不再列出
    -- 全國電影票房：官方只公布「累計」票房，每週存一份快照，相減得到單週、單月票房
    CREATE TABLE IF NOT EXISTS boxoffice (
      end_date      TEXT NOT NULL,
      name          TEXT NOT NULL,
      release_date  TEXT NOT NULL,
      country       TEXT NOT NULL,
      total_amounts INTEGER NOT NULL,
      total_tickets INTEGER NOT NULL,
      theater_count INTEGER NOT NULL,
      PRIMARY KEY (end_date, name, release_date)
    );

    CREATE TABLE IF NOT EXISTS overseas_reports (
      movie_id   INTEGER PRIMARY KEY,
      reports    INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  try {
    migrate(connection);
    db = connection;
    return db;
  } catch (error) {
    connection.close();
    throw error;
  }
}

function migrate(db: DB) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const fields = db.prepare("PRAGMA table_info(users)").all();
    for (const [name, type] of Object.entries({
      role: "TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin'))",
      must_change: "INTEGER NOT NULL DEFAULT 0",
      last_login: "TEXT",
      username: "TEXT",
    })) {
      if (!fields.some(f => f.name === name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
    }
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users(username COLLATE NOCASE) WHERE username IS NOT NULL;
      CREATE INDEX IF NOT EXISTS users_created ON users(created_at);
      CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS radar_reports(
        id INTEGER PRIMARY KEY, movie_id INTEGER NOT NULL,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT, legacy INTEGER DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
        revoked_at TEXT, revoked_by TEXT, reason TEXT
      );
      CREATE INDEX IF NOT EXISTS report_movie ON radar_reports(movie_id,status);
      CREATE INDEX IF NOT EXISTS report_user ON radar_reports(user_id);
      CREATE INDEX IF NOT EXISTS report_date ON radar_reports(created_at);
      CREATE TABLE IF NOT EXISTS report_titles(movie_id INTEGER PRIMARY KEY,title TEXT,original TEXT,checked INTEGER);
      CREATE TABLE IF NOT EXISTS admin_log(
        id INTEGER PRIMARY KEY,actor TEXT,action TEXT,target TEXT,at TEXT,result TEXT,note TEXT
      );
      CREATE TABLE IF NOT EXISTS box_sync(
        id INTEGER PRIMARY KEY,started TEXT,finished TEXT,status TEXT,week TEXT,error TEXT
      );
    `);
    if (db.prepare("INSERT OR IGNORE INTO migrations VALUES ('radar-v1')").run().changes) {
      // Aggregate timestamps cannot establish individual submission times.
      db.exec(`WITH RECURSIVE old(movie,n) AS (
        SELECT movie_id,reports FROM overseas_reports WHERE reports>0
        UNION ALL SELECT movie,n-1 FROM old WHERE n>1
      ) INSERT INTO radar_reports(movie_id,legacy) SELECT movie,1 FROM old`);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
