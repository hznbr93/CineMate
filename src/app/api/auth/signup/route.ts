import { NextResponse } from "next/server";
import { checkPassword, clientIp, createUser, findUserByEmail, isLocked, normalizeEmail, recordFail, startSession } from "@/lib/server/auth";
import { disabled, fail, readJson } from "@/lib/server/http";

/** POST /api/auth/signup  { email, password } */
export async function POST(req: Request) {
  const off = disabled();
  if (off) return off;
  // 公開網址上避免被大量註冊：同一個 IP 10 分鐘內最多 5 個帳號
  const ipKey = `signup:${await clientIp()}`;
  if (isLocked(ipKey)) return fail(429, "註冊太頻繁了，請稍後再試。");
  const body = await readJson<{ email: string; password: string }>(req);
  const email = normalizeEmail(body.email);
  if (!email) return fail(400, "Email 格式不正確。");
  const bad = checkPassword(body.password);
  if (bad) return fail(400, bad);
  if (findUserByEmail(email)) return fail(409, "這個 Email 已經註冊過，請直接登入。");
  const user = await createUser(email, body.password as string);
  recordFail(ipKey); // 計數用：每成功註冊一次算一次
  await startSession(user.id);
  return NextResponse.json({ user });
}
