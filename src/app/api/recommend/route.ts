import { NextResponse } from "next/server";
import { getMovies, getPool, discover, isDemoMode } from "@/lib/tmdb";
import { recommend, tasteIds } from "@/lib/recommend";
import type { Movie, Recommendation, SearchIntent, TasteProfile } from "@/lib/types";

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
  const platforms = profile.platforms ?? [];

  // 主題片單有人工精選的片時，只從那些片裡挑（依使用者口味排序），不混入一般熱門片
  if (intent?.direct && !intent.movies?.length) return NextResponse.json({ items: [], onPlatformTotal: 0, demo: isDemoMode() });
  const preferred = intent?.preferred?.filter(g => !intent.excludeGenres.includes(g)) ?? [];
  const filters = intent && {
    ...intent,
    genres: intent.genres.length ? intent.genres : preferred,
    sortBy: intent.acclaimed ? "rating" as const : intent.recent ? "new" as const : undefined,
  };
  const curated = intent?.movies?.length ? intent.movies : null;
  // 指定題材（例如癌症）時，候選片只從有該題材標籤的片來：一般熱門片清單沒有標籤資料，混進來就不符合題材了
  const byTopic = !!(intent?.topics?.length || intent?.excludeTopics?.length);
  const [pool, known, extra, onPlatform] = await Promise.all([
    curated || byTopic || intent?.hybrid ? Promise.resolve([] as Movie[]) : getPool(),
    getMovies(tasteIds(profile)),
    curated ? getMovies(curated) : filters ? discover({ ...filters, minVotes: filters.recent ? 1 : byTopic ? 50 : undefined }) : Promise.resolve([] as Movie[]),
    // 直接找「在使用者的平台上看得到」的片，否則熱門片裡剛好在他平台上的很少
    platforms.length && !curated ? discover({ ...(filters ?? {}), providers: platforms, minVotes: intent ? 10 : 100 }) : Promise.resolve([] as Movie[]),
  ]);
  let candidates = dedupe([...onPlatform, ...extra, ...pool]);

  if (!isDemoMode() && !curated) {
    // 片庫清單沒有導演、關鍵字與平台資料：先粗排，再補上前段候選的詳細資料後精排。
    // 平台上的片另外粗排，避免被其他平台的熱門片擠掉。
    const noPlatform = { ...profile, platforms: [] };
    const roughOn = recommend({ pool: onPlatform, known, profile: noPlatform, intent, count: 30 });
    const roughAll = recommend({ pool: candidates, known, profile: noPlatform, intent, count: Math.max(40, count * (batch + 2)) });
    const ids = dedupe([...roughOn, ...roughAll].map((x) => x.movie)).map((m) => m.id).slice(0, 80);
    candidates = await getMovies(ids);
  }

  // 先排使用者平台上的片；不夠時再接其他平台也符合條件的片（標示出來），不會出現空白
  const MAX = 100;
  const rank = (ignorePlatforms = false) => recommend({ pool: candidates, known, profile, intent, count: MAX, ignorePlatforms });
  if (filters?.hybrid && !curated && !rank(true).length) {
    // 先降低票數門檻，再放寬推測的氛圍類型。不可移除指定題材或排除條件。
    const attempts = [filters.genres];
    if (intent && preferred.length && !intent.genres.length && filters.topics?.length) attempts.push([]);
    for (const genres of attempts) {
      const more = await discover({ ...filters, genres, minVotes: 0 });
      candidates = dedupe([...candidates, ...await getMovies(more.map(m => m.id).slice(0,40))]);
      if (rank(true).length) break;
    }
  }
  const own = rank();
  let ordered: Recommendation[] = own;
  if (platforms.length) {
    const ownIds = new Set(own.map((x) => x.movie.id));
    const others = recommend({ pool: candidates.filter((m) => !ownIds.has(m.id)), known, profile, intent, count: MAX, ignorePlatforms: true });
    ordered = [...own, ...others.map((x) => ({ ...x, offPlatform: true }))];
  }
  const items = ordered.slice(count * batch, count * (batch + 1));
  return NextResponse.json({ items, onPlatformTotal: own.length, demo: isDemoMode() });
}

function dedupe(list: Movie[]) {
  const seen = new Set<number>();
  return list.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
}
