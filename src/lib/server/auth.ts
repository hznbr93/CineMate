import "server-only";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { getDb } from "./db";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const SESSION_COOKIE = "cm_session";
const SESSION_DAYS = 30;
export const MIN_PASSWORD = 8;

export interface AuthUser {
  role: "admin" | "user";
  mustChange: boolean;
  id: string;
  email: string;
  createdAt: string;
}

/* ---------------- 密碼 ---------------- */

/** scrypt 雜湊，格式：scrypt$鹽$雜湊（皆為 base64） */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltB64, hashB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}

export function normalizeEmail(email: unknown): string | null {
  if (typeof email !== "string") return null;
  const e = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254 ? e : null;
}

export function checkPassword(password: unknown): string | null {
  if (typeof password !== "string" || password.length < MIN_PASSWORD) return `密碼至少需要 ${MIN_PASSWORD} 個字元。`;
  if (password.length > 200) return "密碼太長了。";
  return null;
}

/* ---------------- 登入嘗試次數限制（記憶體內，重啟歸零） ---------------- */

const attempts = new Map<string, { count: number; until: number }>();
const MAX_FAILS = 5;
const LOCK_MS = 10 * 60 * 1000;

export function isLocked(key: string): boolean {
  const a = attempts.get(key);
  return !!a && a.count >= MAX_FAILS && a.until > Date.now();
}

export function recordFail(key: string) {
  // 偶爾清掉已解鎖的紀錄，避免長時間運作後越積越多
  if (attempts.size > 5000) for (const [k, v] of attempts) if (v.until < Date.now()) attempts.delete(k);
  const a = attempts.get(key);
  const fresh = !a || a.until < Date.now();
  attempts.set(key, { count: fresh ? 1 : a.count + 1, until: Date.now() + LOCK_MS });
}

export function clearFails(key: string) {
  attempts.delete(key);
}

/* ---------------- 使用者 ---------------- */

interface UserRow {
  role: AuthUser["role"];
  must_change: number;
  id: string;
  email: string;
  password_hash: string;
  created_at: string;
}

const toUser = (r: UserRow): AuthUser => ({ role: r.role, mustChange: !!r.must_change, id: r.id, email: r.email, createdAt: r.created_at });

export function findUserByEmail(email: string): UserRow | undefined {
  return getDb().prepare("SELECT * FROM users WHERE email = ?").get(email) as UserRow | undefined;
}

export function findUserById(id: string): UserRow | undefined {
  return getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
}

export async function createUser(email: string, password: string): Promise<AuthUser> {
  const row: UserRow = { role: 'user', must_change: 0, id: randomUUID(), email, password_hash: await hashPassword(password), created_at: new Date().toISOString() };
  getDb().prepare("INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)").run(row.id, row.email, row.password_hash, row.created_at);
  return toUser(row);
}

export async function setPassword(userId: string, password: string, previous: string) {
  return getDb().prepare("UPDATE users SET password_hash = ?, must_change=0 WHERE id = ? AND password_hash=?").run(await hashPassword(password), userId, previous).changes;
}

export function deleteUser(userId: string) {
  return getDb().prepare("DELETE FROM users WHERE id = ? AND role='user' AND must_change=0").run(userId).changes;
}

export { toUser };

/* ---------------- Session ---------------- */

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** 建立登入狀態並寫入 httpOnly cookie（前端 JavaScript 讀不到） */
export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(new Date().toISOString());
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(sha256(token), userId, expires.toISOString());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // 依實際連線決定：經 Cloudflare 通道是 HTTPS（加 Secure），同 Wi-Fi 用 IP 連線是 HTTP（不能加，否則登不進去）
    secure: await isHttps(),
    path: "/",
    expires,
  });
}

/** 這次請求是不是 HTTPS（Cloudflare 等反向代理會帶 x-forwarded-proto） */
async function isHttps(): Promise<boolean> {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim();
  return proto === "https";
}

/** 請求者的 IP（經 Cloudflare 時用它提供的真實 IP） */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) getDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
  store.delete(SESSION_COOKIE);
}

/** 登出這個帳號在所有裝置上的登入（改密碼時用） */
export function endOtherSessions(userId: string, keepToken: string | undefined) {
  getDb()
    .prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?")
    .run(userId, keepToken ? sha256(keepToken) : "");
}

/** 目前登入的使用者；沒登入或過期回傳 null */
export async function currentUser(allowTemporary = false): Promise<AuthUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = getDb()
    .prepare(
      "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
    )
    .get(sha256(token), new Date().toISOString()) as UserRow | undefined;
  return row && (allowTemporary || !row.must_change) ? toUser(row) : null;
}

export async function currentToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}
