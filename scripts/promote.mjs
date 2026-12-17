import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";

// Run on the application host only after verifying the registered account ID.
const [id, email] = process.argv.slice(2);
if (!id || !email)
  throw new Error("用法：node scripts/promote.mjs 使用者ID Email");
const file = resolve(process.env.CINEMATE_DB_FILE ?? "data/cinemate.db");
const { realpathSync } = await import("node:fs");
const db = new DatabaseSync(realpathSync(file));
try {
  db.exec("BEGIN IMMEDIATE");
  const changed = db
    .prepare(
      "UPDATE users SET role='admin' WHERE id=? AND email=? AND role='user' AND must_change=0",
    )
    .run(id, email.trim().toLowerCase());
  if (!changed.changes) throw new Error("請確認帳號、角色及臨時密碼狀態");
  db.prepare("DELETE FROM sessions WHERE user_id=?").run(id);
  db.exec("COMMIT");
  console.log("已授予管理員權限，請重新登入。");
} finally {
  db.close();
}
