import { NextResponse } from "next/server";
import { currentUser, deleteUser, endSession, findUserById, verifyPassword } from "@/lib/server/auth";
import { disabled, fail, readJson } from "@/lib/server/http";

/** DELETE /api/auth/account  { password }：刪除帳號與帳號資料 */
export async function DELETE(req: Request) {
  const off = disabled();
  if (off) return off;
  const user = await currentUser();
  if (!user) return fail(401, "請先登入。");
  const body = await readJson<{ password: string }>(req);
  const row = findUserById(user.id);
  if (!row || typeof body.password !== "string" || !(await verifyPassword(body.password, row.password_hash))) {
    return fail(401, "密碼不正確。");
  }
  if (!deleteUser(user.id)) return fail(403, "無法刪除此帳號。");
  await endSession(); // sessions、profiles 會一併刪除（ON DELETE CASCADE）
  return NextResponse.json({ ok: true });
}
