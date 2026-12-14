// 管理員重設密碼：npm run reset-password -- someone@example.com
// 沒有寄信服務，忘記密碼時由管理員在架站的電腦上執行。會產生一組隨機新密碼並登出該帳號所有裝置。
import { DatabaseSync } from "node:sqlite";
import { randomBytes, scryptSync } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!email) {
  console.error("用法：npm run reset-password -- 使用者的Email");
  process.exit(1);
}
const file = process.env.CINEMATE_DB_FILE ?? path.join(process.cwd(), "data", "cinemate.db");
if (!existsSync(file)) {
  console.error(`找不到資料庫：${file}`);
  process.exit(1);
}
const db = new DatabaseSync(file);
const user = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
if (!user) {
  console.error(`沒有這個帳號：${email}`);
  process.exit(1);
}
// 格式與 src/lib/server/auth.ts 相同：scrypt$鹽$雜湊
const password = randomBytes(9).toString("base64url");
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64);
db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(`scrypt$${salt.toString("base64")}$${hash.toString("base64")}`, user.id);
db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
console.log(`已重設 ${email} 的密碼。\n新密碼：${password}\n請轉交給使用者，並提醒登入後到「我的帳號 → 修改密碼」改掉。`);
