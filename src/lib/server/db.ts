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
  db = new DatabaseSync(file);
  db.exec(`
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
    CREATE TABLE IF NOT EXISTS overseas_reports (
      movie_id   INTEGER PRIMARY KEY,
      reports    INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  return db;
}
