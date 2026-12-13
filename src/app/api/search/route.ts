import { NextResponse } from "next/server";
import { discover, searchMovies } from "@/lib/tmdb";

/** GET /api/search?q=片名&genre=18&maxRuntime=120&minYear=2000&maxYear=2020 */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const q = p.get("q")?.trim() ?? "";
  const num = (k: string) => (p.get(k) ? Number(p.get(k)) : null);
  const genre = num("genre");
  const filters = { maxRuntime: num("maxRuntime"), minYear: num("minYear"), maxYear: num("maxYear") };

  let movies = q
    ? await searchMovies(q)
    : await discover({ genres: genre ? [genre] : [], ...filters });
  if (q) {
    movies = movies.filter(
      (m) =>
        (!genre || m.genres.includes(genre)) &&
        (!filters.maxRuntime || !m.runtime || m.runtime <= filters.maxRuntime) &&
        (!filters.minYear || (m.year ?? 0) >= filters.minYear) &&
        (!filters.maxYear || (m.year ?? 9999) <= filters.maxYear),
    );
  }
  return NextResponse.json({ movies: movies.slice(0, 40) });
}
