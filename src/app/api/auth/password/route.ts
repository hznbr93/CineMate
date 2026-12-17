import { NextResponse } from "next/server";
import { checkPassword, currentToken, currentUser, endOtherSessions, findUserById, setPassword, verifyPassword } from "@/lib/server/auth";
import { disabled, fail, readJson } from "@/lib/server/http";

/** POST /api/auth/password  { current, next }：修改密碼，並登出其他裝置 */
export async function POST(req: Request) {
  const off = disabled();
  if (off) return off;
  const user = await currentUser(true);
  if (!user) return fail(401, "請先登入。");
  const body = await readJson<{ current: string; next: string }>(req);
  const row = findUserById(user.id);
  if (!row || typeof body.current !== "string" || !(await verifyPassword(body.current, row.password_hash))) {
    return fail(401, "目前的密碼不正確。");
  }
  const bad = checkPassword(body.next);
  if (bad) return fail(400, bad);
  if (body.next === body.current) return fail(400, "新密碼不能和舊密碼相同。");
  if (!await setPassword(user.id, body.next as string, row.password_hash)) return fail(409, "請重新登入。");
  endOtherSessions(user.id, await currentToken());
  return NextResponse.json({ ok: true });
}
