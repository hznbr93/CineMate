import { NextResponse } from "next/server";
import { getMovies, getPool, discover, isDemoMode } from "@/lib/tmdb";
import { recommend } from "@/lib/recommend";
import type { Movie, SearchIntent, TasteProfile } from "@/lib/types";

interface Body {
  profile: TasteProfile;
  intent?: SearchIntent | null;
  batch?: number;
}

const knownIds = (p: TasteProfile) =>
  [...new Set([...p.likes, ...p.dislikes, ...Object.keys(p.ratings).map(Number)])].slice(0, 40);

export async function POST(req: Request) {
  const { profile, intent = null, batch = 0 } = (await req.json()) as Body;

  const [pool, known, extra] = await Promise.all([
    getPool(),
    getMovies(knownIds(profile)),
    intent ? discover(intent) : Promise.resolve([] as Movie[]),
  ]);
  let candidates = dedupe([...extra, ...pool]);

  if (!isDemoMode()) {
    // 片庫清單沒有導演、關鍵字與平台資料：先粗排，再補上前段候選的詳細資料後精排
    const rough = recommend({ pool: candidates, known, profile: { ...profile, platforms: [] }, intent, count: 40 });
    const detailed = await getMovies(rough.map((r) => r.movie.id));
    candidates = detailed;
  }

  const items = recommend({ pool: candidates, known, profile, intent, count: 5, batch });
  return NextResponse.json({ items, demo: isDemoMode() });
}

function dedupe(list: Movie[]) {
  const seen = new Set<number>();
  return list.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
}
