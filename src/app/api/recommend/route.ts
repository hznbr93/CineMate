import { NextResponse } from "next/server";
import { getMovies, getPool, discover, isDemoMode } from "@/lib/tmdb";
import { recommend, tasteIds } from "@/lib/recommend";
import type { Movie, SearchIntent, TasteProfile } from "@/lib/types";

interface Body {
  profile: TasteProfile;
  intent?: SearchIntent | null;
  batch?: number;
  /** 一次回傳幾部，預設 5，最多 20 */
  count?: number;
}

export async function POST(req: Request) {
  const { profile, intent = null, batch = 0, count: rawCount = 5 } = (await req.json()) as Body;
  const count = Math.min(20, Math.max(1, Math.floor(rawCount)));

  const [pool, known, extra] = await Promise.all([
    getPool(),
    getMovies(tasteIds(profile)),
    intent ? discover(intent) : Promise.resolve([] as Movie[]),
  ]);
  let candidates = dedupe([...extra, ...pool]);

  if (!isDemoMode()) {
    // 片庫清單沒有導演、關鍵字與平台資料：先粗排，再補上前段候選的詳細資料後精排
    const rough = recommend({ pool: candidates, known, profile: { ...profile, platforms: [] }, intent, count: Math.max(40, count * (batch + 2)) });
    const detailed = await getMovies(rough.map((r) => r.movie.id));
    candidates = detailed;
  }

  const items = recommend({ pool: candidates, known, profile, intent, count, batch });
  return NextResponse.json({ items, demo: isDemoMode() });
}

function dedupe(list: Movie[]) {
  const seen = new Set<number>();
  return list.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
}
