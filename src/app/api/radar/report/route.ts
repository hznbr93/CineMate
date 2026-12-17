import { NextResponse } from "next/server";
import { clientIp, currentUser } from "@/lib/server/auth";
import { disabled, fail, readJson } from "@/lib/server/http";
import { reportAllowed, reportOverseas } from "@/lib/server/reports";

/** POST /api/radar/report  { id }：回報這部片在台灣其實看得到，之後海外好片雷達不再列出 */
export async function POST(req: Request) {
  const off = disabled();
  if (off) return off;
  const { id } = await readJson<{ id: number }>(req);
  if (!Number.isSafeInteger(id) || (id as number) <= 0) return fail(400, "電影 id 不正確。");
  if (!reportAllowed(await clientIp())) return fail(429, "回報太頻繁了，請稍後再試。");
  reportOverseas(id as number, (await currentUser())?.id ?? null);
  return NextResponse.json({ ok: true });
}
