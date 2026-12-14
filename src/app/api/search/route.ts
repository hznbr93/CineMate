import { NextResponse } from "next/server";
import { discover, searchMovies } from "@/lib/tmdb";

const SORTS = ["popularity", "rating", "new"] as const;
type Sort = (typeof SORTS)[number];

/**
 * GET /api/search?q=片名&genre=18&lang=ja,ko&maxRuntime=120&minYear=2000&maxYear=2020&minRating=7&sort=rating
 * 有片名時用關鍵字搜尋再套條件；沒有片名時用條件探索。
 */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const q = p.get("q")?.trim() ?? "";
  const num = (k: string) => (p.get(k) ? Number(p.get(k)) : null);
  const genre = num("genre");
  const languages = (p.get("lang") ?? "").split(",").filter(Boolean);
  const sortParam = p.get("sort") as Sort | null;
  const sortBy: Sort = sortParam && SORTS.includes(sortParam) ? sortParam : "popularity";
  const filters = { maxRuntime: num("maxRuntime"), minYear: num("minYear"), maxYear: num("maxYear"), minRating: num("minRating") };

  let movies = q
    ? await searchMovies(q)
    : await discover({ genres: genre ? [genre] : [], languages, sortBy, ...filters });
  if (q) {
    movies = movies.filter(
      (m) =>
        (!genre || m.genres.includes(genre)) &&
        (!languages.length || languages.includes(m.language)) &&
        (!filters.maxRuntime || !m.runtime || m.runtime <= filters.maxRuntime) &&
        (!filters.minYear || (m.year ?? 0) >= filters.minYear) &&
        (!filters.maxYear || (m.year ?? 9999) <= filters.maxYear) &&
        (!filters.minRating || m.rating >= filters.minRating),
    );
    if (sortBy === "rating") movies.sort((a, b) => b.rating - a.rating);
    if (sortBy === "new") movies.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  }
  return NextResponse.json({ movies: movies.slice(0, 40) });
}
