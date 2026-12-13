import { NextResponse } from "next/server";
import { getMovies } from "@/lib/tmdb";

/** GET /api/movies?ids=1,2,3 */
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 60);
  return NextResponse.json({ movies: await getMovies(ids) });
}
