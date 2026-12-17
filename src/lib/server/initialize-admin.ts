import "server-only";
import { randomUUID } from "node:crypto";
import { checkPassword, hashPassword, normalizeEmail } from "./auth";
import { dbEnabled, getDb } from "./db";

export async function initializeAdmin() {
  const { ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_USERNAME && !ADMIN_EMAIL && !ADMIN_PASSWORD) return;
  const username = ADMIN_USERNAME?.trim();
  const email = normalizeEmail(ADMIN_EMAIL);
  if (
    !username ||
    username.length > 64 ||
    /\p{Cc}/u.test(username) ||
    !email ||
    !ADMIN_PASSWORD?.trim() ||
    checkPassword(ADMIN_PASSWORD)
  ) {
    console.error("[管理員初始化] 環境變數不完整或格式不符，已略過。");
    return;
  }
  if (!dbEnabled()) {
    console.error("[管理員初始化] SQLite 未啟用，已略過。");
    return;
  }

  const db = getDb();
  const lookup = db.prepare("SELECT role FROM users WHERE email = ?");
  const conflict =
    "[管理員初始化] 帳號衝突，Email 或名稱已被其他帳號使用，未修改任何權限。";
  const existing = lookup.get(email);
  if (existing) {
    if (existing.role !== "admin") console.error(conflict);
    return;
  }

  // Another instance may finish startup while scrypt is running. Never update on conflict.
  const hash = await hashPassword(ADMIN_PASSWORD);
  const result = db
    .prepare(
      `
    INSERT INTO users(id, username, email, password_hash, created_at, role)
    VALUES (?, ?, ?, ?, ?, 'admin') ON CONFLICT DO NOTHING
  `,
    )
    .run(randomUUID(), username, email, hash, new Date().toISOString());
  if (result.changes) console.info("[管理員初始化] 已建立管理員帳號。");
  else if (lookup.get(email)?.role !== "admin") console.error(conflict);
}
