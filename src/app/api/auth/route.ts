import { NextResponse } from "next/server";
import { dbEnabled } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";

/** GET /api/auth：帳號功能是否開啟、目前登入的使用者 */
export async function GET() {
  if (!dbEnabled()) return NextResponse.json({ enabled: false, user: null });
  return NextResponse.json({ enabled: true, user: await currentUser(true) });
}
