import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { disabled, fail } from "@/lib/server/http";

const MAX_BYTES = 256 * 1024;

/** GET /api/profile：讀取登入者存在帳號裡的資料 */
export async function GET() {
  const off = disabled();
  if (off) return off;
  const user = await currentUser();
  if (!user) return fail(401, "請先登入。");
  const row = getDb().prepare("SELECT state FROM profiles WHERE user_id = ?").get(user.id) as { state: string } | undefined;
  return NextResponse.json({ state: row ? JSON.parse(row.state) : null });
}

/** PUT /api/profile  { state }：儲存登入者的資料 */
export async function PUT(req: Request) {
  const off = disabled();
  if (off) return off;
  const user = await currentUser();
  if (!user) return fail(401, "請先登入。");
  const text = await req.text();
  if (text.length > MAX_BYTES) return fail(413, "資料太大了。");
  let state: unknown;
  try {
    state = JSON.parse(text).state;
  } catch {
    return fail(400, "資料格式錯誤。");
  }
  if (!state || typeof state !== "object" || Array.isArray(state)) return fail(400, "資料格式錯誤。");
  const updatedAt = typeof (state as { updatedAt?: unknown }).updatedAt === "string" ? (state as { updatedAt: string }).updatedAt : new Date().toISOString();
  getDb()
    .prepare(
      "INSERT INTO profiles (user_id, state, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at",
    )
    .run(user.id, JSON.stringify(state), updatedAt);
  return NextResponse.json({ ok: true });
}
