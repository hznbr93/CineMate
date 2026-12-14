import { NextResponse } from "next/server";
import { checkPassword, createUser, findUserByEmail, normalizeEmail, startSession } from "@/lib/server/auth";
import { disabled, fail, readJson } from "@/lib/server/http";

/** POST /api/auth/signup  { email, password } */
export async function POST(req: Request) {
  const off = disabled();
  if (off) return off;
  const body = await readJson<{ email: string; password: string }>(req);
  const email = normalizeEmail(body.email);
  if (!email) return fail(400, "Email 格式不正確。");
  const bad = checkPassword(body.password);
  if (bad) return fail(400, bad);
  if (findUserByEmail(email)) return fail(409, "這個 Email 已經註冊過，請直接登入。");
  const user = await createUser(email, body.password as string);
  await startSession(user.id);
  return NextResponse.json({ user });
}
