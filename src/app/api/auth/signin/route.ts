import { getDb } from "@/lib/server/db";
import { NextResponse } from "next/server";
import { clearFails, findUserByEmail, hashPassword, isLocked, normalizeEmail, recordFail, startSession, toUser, verifyPassword } from "@/lib/server/auth";
import { disabled, fail, readJson } from "@/lib/server/http";

/** POST /api/auth/signin  { email, password } */
export async function POST(req: Request) {
  const off = disabled();
  if (off) return off;
  const body = await readJson<{ email: string; password: string }>(req);
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return fail(400, "請輸入 Email 和密碼。");
  if (isLocked(email)) return fail(429, "密碼錯誤太多次，請 10 分鐘後再試。");

  const row = findUserByEmail(email);
  // 帳號不存在也做一次雜湊，讓回應時間一致，避免被用來探測哪些 Email 有註冊
  const ok = row ? await verifyPassword(password, row.password_hash) : (await hashPassword(password), false);
  if (!row || !ok) {
    recordFail(email);
    return fail(401, "Email 或密碼錯誤。");
  }
  if (!getDb().prepare("UPDATE users SET last_login=? WHERE id=? AND password_hash=?").run(new Date().toISOString(),row.id,row.password_hash).changes) return fail(401,"請重新登入。");
  clearFails(email);
  await startSession(row.id);
  return NextResponse.json({ user: toUser(row) });
}
