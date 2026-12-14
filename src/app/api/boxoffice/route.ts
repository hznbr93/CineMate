import { NextResponse } from "next/server";
import { getBoxOffice } from "@/lib/server/boxoffice";

/** GET /api/boxoffice：本週與本月台灣票房榜 */
export async function GET() {
  try {
    return NextResponse.json(await getBoxOffice());
  } catch {
    return NextResponse.json({ error: "暫時拿不到票房資料，請稍後再試。" }, { status: 502 });
  }
}
