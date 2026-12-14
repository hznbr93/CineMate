import { NextResponse } from "next/server";
import { getTrending } from "@/lib/tmdb";

/** GET /api/trending：本週熱門 */
export async function GET() {
  return NextResponse.json({ movies: (await getTrending()).slice(0, 20) });
}
