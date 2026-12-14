import { NextResponse, type NextRequest } from "next/server";
import { getBoxOffice, getMonthBoard } from "@/lib/server/boxoffice";

/**
 * GET /api/boxoffice：本週、本月與歷年台灣票房榜
 * GET /api/boxoffice?month=2026-03：指定月份的官方月票房前 10 名
 */
export async function GET(req: NextRequest) {
  const month = req.nextUrl.searchParams.get("month");
  try {
    if (month !== null) {
      if (!/^\d{4}-\d{2}$/.test(month)) return NextResponse.json({ error: "月份格式要像 2026-03。" }, { status: 400 });
      const board = await getMonthBoard(month);
      if (!board) return NextResponse.json({ error: "這個月還沒有票房資料。" }, { status: 404 });
      return NextResponse.json(board);
    }
    return NextResponse.json(await getBoxOffice());
  } catch {
    return NextResponse.json({ error: "暫時拿不到票房資料，請稍後再試。" }, { status: 502 });
  }
}
