import "server-only";
import type { Movie, Provider } from "./types";
import { DEMO_MOVIES, DEMO_NOW_PLAYING_IDS, DEMO_OVERSEAS, DEMO_PROVIDERS } from "@/data/demo-movies";

const API = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";
const LANG = "zh-TW";
const REGION = "TW";
const DAY = 60 * 60 * 24;

export const OVERSEAS_COUNTRIES = ["US", "JP", "KR", "GB", "TH"] as const;

/** 台灣常用的串流平台（依常見程度排序）與中文顯示名稱；TMDB 的台灣清單含許多海外小眾平台 */
const TW_PROVIDERS: [number, string][] = [
  [8, "Netflix"],
  [337, "Disney+"],
  [119, "Prime Video"],
  [1899, "HBO Max"],
  [350, "Apple TV+"],
  [159, "CATCHPLAY+"],
  [625, "LINE TV"],
  [623, "WeTV"],
  [344, "Rakuten Viki"],
  [283, "Crunchyroll"],
  [2800, "公視+"],
  [11, "MUBI"],
  [188, "YouTube Premium"],
];
const PROVIDER_NAME = new Map(TW_PROVIDERS);

/** TMDB 上評分人數普遍偏少的語言 */
const SMALL_LANGS = new Set(["th"]);

export function isDemoMode(): boolean {
  return !process.env.TMDB_API_KEY && !process.env.TMDB_READ_TOKEN;
}

/* ---------------- TMDB 請求 ---------------- */

async function tmdb<T>(path: string, params: Record<string, string | number | undefined> = {}, revalidate = DAY): Promise<T> {
  const url = new URL(API + path);
  const headers: HeadersInit = { accept: "application/json" };
  if (process.env.TMDB_READ_TOKEN) headers.Authorization = `Bearer ${process.env.TMDB_READ_TOKEN}`;
  else url.searchParams.set("api_key", process.env.TMDB_API_KEY ?? "");
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(6000), next: { revalidate } });
  if (!res.ok) throw new Error(`TMDB ${path} ${res.status}`);
  return res.json() as Promise<T>;
}

interface TmdbListItem {
  id: number;
  title: string;
  original_title: string;
  release_date?: string;
  genre_ids?: number[];
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  popularity: number;
  original_language: string;
}

interface TmdbDetail extends Omit<TmdbListItem, "genre_ids"> {
  runtime: number | null;
  genres: { id: number; name: string }[];
  production_countries?: { iso_3166_1: string }[];
  origin_country?: string[];
  belongs_to_collection?: { id: number } | null;
  translations?: { translations: { iso_3166_1: string; iso_639_1: string; data: { title?: string; overview?: string } }[] };
  credits?: { cast: { name: string }[]; crew: { name: string; job: string }[] };
  keywords?: { keywords: { id: number; name: string }[] };
  videos?: { results: { key: string; site: string; type: string; iso_639_1: string }[] };
  "watch/providers"?: { results: Record<string, { flatrate?: TmdbProvider[]; link?: string }> };
  release_dates?: { results: { iso_3166_1: string; release_dates: { release_date: string; type: number }[] }[] };
}

interface TmdbProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
}

interface Paged<T> {
  results: T[];
  total_pages: number;
}

const img = (p: string | null, size = "w500") => (p ? `${IMG}/${size}${p}` : null);

function fromList(m: TmdbListItem): Movie {
  return {
    id: m.id,
    title: m.title,
    originalTitle: m.original_title,
    year: m.release_date ? Number(m.release_date.slice(0, 4)) : null,
    releaseDate: m.release_date || null,
    runtime: null,
    genres: m.genre_ids ?? [],
    overview: m.overview,
    poster: img(m.poster_path),
    backdrop: img(m.backdrop_path, "w1280"),
    rating: m.vote_average,
    voteCount: m.vote_count,
    popularity: m.popularity,
    language: m.original_language,
  };
}

function fromDetail(d: TmdbDetail): Movie {
  const tw = d["watch/providers"]?.results?.[REGION];
  const trailer =
    d.videos?.results.find((v) => v.site === "YouTube" && v.type === "Trailer" && v.iso_639_1 === "zh") ??
    d.videos?.results.find((v) => v.site === "YouTube" && v.type === "Trailer");
  // 沒有台灣中文片名／簡介時（例如冷門泰國片只有泰文），依序改用香港、中國、英文版本
  const pick = (field: "title" | "overview") => {
    const list = d.translations?.translations ?? [];
    for (const [lang, region] of [["zh", "HK"], ["zh", "CN"], ["zh", "SG"], ["en", "US"], ["en", ""]]) {
      const v = list.find((t) => t.iso_639_1 === lang && (!region || t.iso_3166_1 === region))?.data[field]?.trim();
      if (v) return v;
    }
    return null;
  };
  const untranslated = d.title === d.original_title && !["zh", "cn", "en"].includes(d.original_language);
  const title = (untranslated && pick("title")) || d.title;
  const overview = d.overview?.trim() || pick("overview") || "";
  return {
    ...fromList({ ...d, title, overview, genre_ids: d.genres.map((g) => g.id) }),
    runtime: d.runtime,
    countries: d.production_countries?.map((c) => c.iso_3166_1) ?? [],
    directors: d.credits?.crew.filter((c) => c.job === "Director").map((c) => c.name) ?? [],
    cast: d.credits?.cast.slice(0, 6).map((c) => c.name) ?? [],
    keywordIds: d.keywords?.keywords.map((k) => k.id) ?? [],
    keywords: d.keywords?.keywords.slice(0, 12).map((k) => k.name) ?? [],
    providers: (tw?.flatrate ?? []).map((p) => ({ id: p.provider_id, name: PROVIDER_NAME.get(p.provider_id) ?? p.provider_name, logo: img(p.logo_path, "w92") })),
    trailerKey: trailer?.key ?? null,
    twFirst:
      (d.release_dates?.results.find((r) => r.iso_3166_1 === REGION)?.release_dates ?? [])
        .filter((r) => r.type === 2 || r.type === 3)
        .map((r) => r.release_date.slice(0, 10))
        .sort()[0] ?? null,
  };
}

async function detail(id: number): Promise<TmdbDetail> {
  return tmdb<TmdbDetail>(`/movie/${id}`, {
    language: LANG,
    append_to_response: "credits,keywords,videos,watch/providers,release_dates,translations",
    include_video_language: "zh,en,null",
  });
}

async function pages(path: string, params: Record<string, string | number | undefined>, count: number) {
  const all = await Promise.all(
    Array.from({ length: count }, (_, i) => tmdb<Paged<TmdbListItem>>(path, { ...params, page: i + 1 }).catch(() => null)),
  );
  const seen = new Set<number>();
  const out: Movie[] = [];
  for (const p of all) for (const m of p?.results ?? []) if (!seen.has(m.id)) { seen.add(m.id); out.push(fromList(m)); }
  return out;
}

/* ---------------- 對外函式 ---------------- */

export async function getMovie(id: number): Promise<Movie | null> {
  if (isDemoMode()) return DEMO_MOVIES.find((m) => m.id === id) ?? null;
  try {
    return fromDetail(await detail(id));
  } catch {
    return null;
  }
}

export async function getMovies(ids: number[]): Promise<Movie[]> {
  const list = await Promise.all(ids.map((id) => getMovie(id)));
  return list.filter((m): m is Movie => m !== null);
}

/** 推薦用的候選片庫 */
export async function getPool(): Promise<Movie[]> {
  if (isDemoMode()) return DEMO_MOVIES;
  const [popular, top] = await Promise.all([
    pages("/movie/popular", { language: LANG, region: REGION }, 5),
    pages("/movie/top_rated", { language: LANG, region: REGION }, 5),
  ]);
  const map = new Map<number, Movie>();
  for (const m of [...popular, ...top]) if (m.voteCount >= 200) map.set(m.id, m);
  return [...map.values()];
}

/** 從清單挑 n 部：依評分人數（知名度）排序，盡量避開已用過的主要類型 */
function pickDiverse(list: Movie[], n: number, usedIds: Set<number>, usedGenres: Set<number>): Movie[] {
  const sorted = list.filter((m) => m.poster && !usedIds.has(m.id)).sort((a, b) => b.voteCount - a.voteCount);
  const picked: Movie[] = [];
  for (const strict of [true, false]) {
    for (const m of sorted) {
      if (picked.length >= n) break;
      if (picked.includes(m)) continue;
      const main = m.genres[0];
      if (strict && main !== undefined && usedGenres.has(main)) continue;
      picked.push(m);
      if (main !== undefined) usedGenres.add(main);
    }
  }
  for (const m of picked) usedIds.add(m.id);
  return picked;
}

/**
 * 首次建檔用的 15 部片：混合不同族群容易看過的片，讓各年齡層都能快速表態。
 * 經典 3、近年熱門 4、日本動畫 2、日韓電影 2、泰國電影 1、華語 3，交錯排列。
 */
export async function getOnboardingMovies(): Promise<Movie[]> {
  if (isDemoMode()) {
    const usedIds = new Set<number>();
    return pickDiverse(DEMO_MOVIES, 15, usedIds, new Set());
  }
  const year = new Date().getFullYear();
  const base = { language: LANG, region: REGION, sort_by: "vote_count.desc" };
  const [classic, recent, anime, jk, chinese, thai] = await Promise.all([
    pages("/movie/top_rated", { language: LANG, region: REGION }, 3).then((l) =>
      l.filter((m) => m.voteCount > 2000 && (m.year ?? year) <= year - 10),
    ),
    pages("/discover/movie", { ...base, "primary_release_date.gte": `${year - 3}-01-01`, "vote_count.gte": 800 }, 2),
    pages("/discover/movie", { ...base, with_genres: 16, with_original_language: "ja", "vote_count.gte": 500 }, 1),
    pages("/discover/movie", { ...base, without_genres: 16, with_original_language: "ja|ko", "vote_count.gte": 500 }, 1),
    pages("/discover/movie", { ...base, with_original_language: "zh|cn", "vote_count.gte": 100 }, 2),
    pages("/discover/movie", { ...base, with_original_language: "th", "vote_count.gte": 100 }, 1),
  ]);

  const usedIds = new Set<number>();
  const usedGenres = new Set<number>();
  // 名額小的組先挑，避免熱門類型被大組用完
  const groups: { tag: string; movies: Movie[] }[] = [
    { tag: "日本動畫", movies: pickDiverse(anime, 2, usedIds, usedGenres) },
    { tag: "日韓電影", movies: pickDiverse(jk, 2, usedIds, usedGenres) },
    { tag: "泰國電影", movies: pickDiverse(thai, 1, usedIds, usedGenres) },
    { tag: "華語片", movies: pickDiverse(chinese, 3, usedIds, usedGenres) },
    { tag: "近年熱門", movies: pickDiverse(recent, 4, usedIds, usedGenres) },
    { tag: "經典", movies: pickDiverse(classic, 3, usedIds, usedGenres) },
  ];

  // 某組不足時，用經典與近年熱門補滿 15 部
  const total = groups.reduce((n, g) => n + g.movies.length, 0);
  if (total < 15) {
    const extra = pickDiverse([...classic, ...recent], 15 - total, usedIds, new Set());
    groups[5].movies.push(...extra);
  }

  // 交錯排列：經典、近年熱門、華語、日本動畫、日韓電影、泰國電影輪流出現
  const order = [5, 4, 3, 0, 1, 2].map((i) => groups[i]);
  const out: Movie[] = [];
  for (let round = 0; out.length < 15 && round < 15; round++) {
    for (const g of order) {
      const m = g.movies[round];
      if (m && out.length < 15) out.push({ ...m, tag: g.tag });
    }
  }
  return out;
}

export async function searchMovies(query: string): Promise<Movie[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  if (isDemoMode())
    return DEMO_MOVIES.filter(
      (m) => m.title.toLowerCase().includes(q) || m.originalTitle.toLowerCase().includes(q),
    );
  const res = await tmdb<Paged<TmdbListItem>>("/search/movie", { language: LANG, query, region: REGION }, 3600);
  return res.results.map(fromList);
}

/** 依中文片名與台灣上映年份找 TMDB 的片（票房榜用） */
export async function findMovieByTitle(title: string, year: number): Promise<Movie | null> {
  if (isDemoMode()) return null;
  const norm = (t: string) => t.replace(/[\s:：·・，,!！?？「」『』\-—]/g, "").toLowerCase();
  // 官方片名常帶版本，例如「神力女超人(數位2D版)」「冰雪奇緣2 (英文版)」，先拿掉括號
  title = title.replace(/[（(][^）)]*[）)]/g, " ").replace(/\s+/g, " ").trim().replace(/爲/g, "為");
  // 官方片名常比 TMDB 長（例如「庫洛魔法使 劇場版：被封印的卡片」），找不到時依序改用較短的片名。
  // 前兩個是完整片名（可當「同名」比對），後兩個是截短的片名（只用來找、不算同名）
  const full = [title, title.replace(/劇場版|電影版|數位修復版|\d+週年|特別版|加長版|導演版|[24]K\S*版|(?:加碼)?重映版?/g, " ").replace(/\s+/g, " ").trim()];
  // 完整片名可以只有一個字（例如《逃》），截短的片名至少兩個字
  const queries = [...full, title.split(/[：:]/)[0].trim(), title.split(/\s+/)[0].trim()].filter(
    (q, i, a) => q.length >= (i < full.length ? 1 : 2) && a.indexOf(q) === i,
  );
  const names = new Set(full.map(norm));
  for (const query of queries) {
    try {
      const res = await tmdb<Paged<TmdbListItem>>("/search/movie", { language: LANG, query, region: REGION }, DAY);
      const all = res.results.map(fromList);
      const gap = (m: Movie) => Math.abs((m.year ?? year) - year);
      const byGap = (list: Movie[]) => [...list].sort((a, b) => gap(a) - gap(b))[0];
      // 片名完全相同優先，不限年份（重映的老片，例如 2001 年的《神隱少女》2026 年重新上映）；
      // 同名的有好幾部時選年份相差 2 年內最接近的；都差很多年（重映）就選最多人評分的經典片。
      // 片名不同時才用年份最接近、相差 2 年內的（避免配到別集）
      const near = (list: Movie[]) => byGap(list.filter((m) => gap(m) <= 2));
      const exact = all.filter((m) => names.has(norm(m.title)));
      const hit = near(exact) ?? [...exact].sort((a, b) => b.voteCount - a.voteCount)[0] ?? near(all);
      if (hit) return (await getMovie(hit.id)) ?? hit;
    } catch {
      // 換下一個片名再試
    }
  }
  return null;
}

export interface DiscoverOptions {
  recent?: boolean;
  allGenres?: boolean;
  genres?: number[];
  excludeGenres?: number[];
  maxRuntime?: number | null;
  minYear?: number | null;
  maxYear?: number | null;
  language?: string;
  /** 多個原文語言（任一符合） */
  languages?: string[];
  /** popularity：熱門、rating：高評分、new：最新 */
  sortBy?: "popularity" | "rating" | "new";
  minRating?: number | null;
  /** 只找在這些串流平台（台灣、訂閱制）上看得到的片 */
  providers?: number[];
  /** 題材：TMDB 關鍵字編號（任一符合） */
  topics?: number[];
  excludeTopics?: number[];
  /** 自訂最低評分人數 */
  minVotes?: number;
}

const SORT = { popularity: "popularity.desc", rating: "vote_average.desc", new: "primary_release_date.desc" } as const;

/** 依條件探索（AI 情境搜尋、篩選用） */
export async function discover(o: DiscoverOptions): Promise<Movie[]> {
  if (isDemoMode()) {
    return DEMO_MOVIES.filter(
      (m) =>
        (!o.genres?.length || o.genres.some((g) => m.genres.includes(g))) &&
        (!o.excludeGenres?.length || !o.excludeGenres.some((g) => m.genres.includes(g))) &&
        (!o.maxRuntime || (m.runtime ?? 0) <= o.maxRuntime) &&
        (!o.minYear || (m.year ?? 0) >= o.minYear) &&
        (!o.maxYear || (m.year ?? 9999) <= o.maxYear) &&
        (!o.language || m.language === o.language) &&
        (!o.languages?.length || o.languages.includes(m.language)) &&
        (!o.minRating || m.rating >= o.minRating) &&
        (!o.providers?.length || !!m.providers?.some((p) => o.providers!.includes(p.id))),
    ).sort((a, b) => (o.sortBy === "rating" ? b.rating - a.rating : o.sortBy === "new" ? (b.year ?? 0) - (a.year ?? 0) : 0));
  }
  const today = new Date().toISOString().slice(0, 10);
  return pages(
    "/discover/movie",
    {
      language: LANG,
      region: REGION,
      sort_by: SORT[o.sortBy ?? "popularity"],
      // 依評分排序時提高門檻，避免冷門小片灌分
      // 近一兩年的新片評分人數還少，門檻放低，否則「2026 恐怖片」會幾乎找不到
      // 泰國片這類評分人數普遍少的語言，門檻降到五分之一，否則幾乎找不到
      "vote_count.gte":
        o.minVotes ??
        Math.ceil(
          (o.sortBy === "rating" ? 500 : o.sortBy === "new" || (o.minYear ?? 0) >= new Date().getFullYear() - 1 ? 20 : 150) *
            (o.languages?.length && o.languages.every((l) => SMALL_LANGS.has(l)) ? 0.2 : 1),
        ),
      "vote_average.gte": o.minRating ?? undefined,
      with_keywords: o.topics?.join("|"),
      without_keywords: o.excludeTopics?.join(","),
      with_genres: o.genres?.join(o.allGenres ? "," : "|"),
      without_genres: o.excludeGenres?.join(","),
      "with_runtime.lte": o.maxRuntime ?? undefined,
      "primary_release_date.gte": o.recent ? new Date(Date.now() - 180 * 86400000).toISOString().slice(0,10) : o.minYear ? `${o.minYear}-01-01` : undefined,
      // 「最新」不包含還沒上映的片
      "primary_release_date.lte": o.maxYear ? `${o.maxYear}-12-31` : o.recent || o.sortBy === "new" ? today : undefined,
      with_original_language: o.language ?? (o.languages?.length ? o.languages.join("|") : undefined),
      with_watch_providers: o.providers?.length ? o.providers.join("|") : undefined,
      watch_region: o.providers?.length ? REGION : undefined,
      with_watch_monetization_types: o.providers?.length ? "flatrate" : undefined,
    },
    3,
  );
}

/** 查詢 TMDB 關鍵字編號（英文，完全相同才算） */
export async function findKeyword(name: string): Promise<number | null> {
  if (isDemoMode()) return null;
  const res = await tmdb<Paged<{ id: number; name: string }>>("/search/keyword", { query: name }).catch(() => null);
  return res?.results.find((k) => k.name.toLowerCase() === name.toLowerCase())?.id ?? null;
}

/** 本週熱門（TMDB 全球趨勢） */
export async function getTrending(): Promise<Movie[]> {
  if (isDemoMode()) return [...DEMO_MOVIES].sort((a, b) => b.rating - a.rating).slice(0, 20);
  return pages("/trending/movie/week", { language: LANG }, 1);
}

/** 台灣院線上映中 */
export async function getNowPlaying(): Promise<{ movies: Movie[]; demo: boolean }> {
  if (isDemoMode())
    return { movies: DEMO_MOVIES.filter((m) => DEMO_NOW_PLAYING_IDS.includes(m.id)), demo: true };
  const list = await pages("/movie/now_playing", { language: LANG, region: REGION }, 3);
  // TMDB 的「上映中」是台灣上映日落在約前 6 週到後 2 天的片，列表上的日期是全球首映日。
  // 逐部查台灣的上映日：還沒上映的去掉；老片重映（例如 2001 年的《神隱少女》）標示出來
  const today = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const checked = await mapLimit(list, 8, async (m) => {
    try {
      const d = await detail(m.id);
      const dates = (d.release_dates?.results.find((r) => r.iso_3166_1 === REGION)?.release_dates ?? [])
        .filter((r) => r.type === 2 || r.type === 3)
        .map((r) => r.release_date.slice(0, 10))
        .sort();
      // 這一輪上映日：近 60 天內最早的那個（之後的多半是 IMAX、加映場等版本）
      const since = new Date(Date.parse(today) - 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const tw = dates.find((x) => x >= since && x <= today);
      if (!tw) return null;
      const movie = fromDetail(d);
      // 重映：台灣在更早的年份上映過，或是 3 年以上的老片（例如修復版）
      const rerelease = dates.some((x) => x.slice(0, 4) < tw.slice(0, 4)) || (!!movie.year && movie.year <= Number(tw.slice(0, 4)) - 3);
      return { ...movie, twRelease: { date: tw, rerelease } };
    } catch {
      return m;
    }
  });
  return { movies: checked.filter((m): m is Movie => !!m), demo: false };
}

/** 同時最多 limit 個請求，避免一次對 TMDB 發出幾百個請求被擋 */
async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** 海外好片雷達涵蓋幾年 */
export const OVERSEAS_YEARS = 20;
export const OVERSEAS_PER_YEAR = 10;
/** 每年同一國最多幾部，避免整年都是美國片 */
const OVERSEAS_PER_COUNTRY = 4;
/** 每年保留給泰國片的名額 */
const OVERSEAS_THAI_SLOTS = 2;

/** 台灣所有看片管道（訂閱、租借、購買、免費）的 TMDB 平台 id */
async function allTwProviderIds(): Promise<number[]> {
  const res = await tmdb<{ results: { provider_id: number }[] }>("/watch/providers/movie", { watch_region: REGION });
  return res.results.map((p) => p.provider_id);
}

/**
 * 海外好片雷達：近 20 年美日韓英泰出品的好片中，目前在台灣串流、租借、購買都看不到的片。
 * 每年精選 10 部，依上映日期新到舊排序。
 *
 * TMDB 對舊片的台灣上映紀錄很不完整，無法可靠判斷「台灣是否上映過」，
 * 所以改用資料可靠的「台灣看片平台上都沒有」當條件，由 TMDB 直接排除。
 */
export async function getOverseas(exclude: Set<number> = new Set()): Promise<{ movies: Movie[]; demo: boolean }> {
  if (isDemoMode()) {
    const movies = DEMO_OVERSEAS.filter(o => !exclude.has(o.id)).map((o) => {
      const m = DEMO_MOVIES.find((x) => x.id === o.id)!;
      return { ...m, foreignRelease: { country: o.country, date: o.date } };
    }).sort((a, b) => b.foreignRelease.date.localeCompare(a.foreignRelease.date));
    return { movies, demo: true };
  }
  const today = new Date().toISOString().slice(0, 10);
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: OVERSEAS_YEARS }, (_, i) => thisYear - i);
  const without = (await allTwProviderIds()).join("|");
  const countries = new Set<string>(OVERSEAS_COUNTRIES);

  const perYear = await mapLimit(years, 6, async (year) => {
    const query = (origin: string, minVotes: number, n: number) =>
      pages(
        "/discover/movie",
        {
          language: LANG,
          with_origin_country: origin,
          primary_release_year: year,
          "primary_release_date.lte": today,
          "vote_average.gte": 6.5,
          "vote_count.gte": minVotes,
          // 排除紀錄片、演唱會、電視電影與短片
          without_genres: "99|10770",
          "with_runtime.gte": 60,
          watch_region: REGION,
          without_watch_providers: without,
          sort_by: "popularity.desc",
        },
        n,
      );
    const [list, thaiList] = await Promise.all([
      // 新片評分人數還少；舊片要求多一點，確保是公認的好片
      query(OVERSEAS_COUNTRIES.join("|"), year === thisYear ? 10 : year === thisYear - 1 ? 20 : 50, 3),
      // 泰國片評分人數普遍少，和美日片一起排會被擠掉，另外查並保留名額
      query("TH", year >= thisYear - 1 ? 5 : 10, 1),
    ]);
    // 評分依人數校正（人數少的往 6.5 拉），依序查詳細資料，湊滿一年的量就停
    const score = (m: Movie) => (m.voteCount * m.rating + 200 * 6.5) / (m.voteCount + 200);
    const ranked = list.filter((m) => !exclude.has(m.id)).sort((a, b) => score(b) - score(a));
    const check = async (m: Movie) => {
      try {
        const d = await detail(m.id);
        const country = d.origin_country?.find((c) => countries.has(c));
        if (!country) return null;
        // 只有「音樂」類型的多半是演唱會影片
        if (d.genres.length === 1 && d.genres[0].id === 10402) return null;
        const twDates = (d.release_dates?.results.find((r) => r.iso_3166_1 === REGION)?.release_dates ?? [])
          .map((r) => r.release_date.slice(0, 10))
          .sort();
        // TMDB 的台灣平台資料不完整（例如《寄生上流》CATCHPLAY+ 有，TMDB 沒登記）；
        // 在台灣戲院上映過的片，通常之後都會上串流或租借，一律視為看得到
        if (twDates.some((x) => x <= today)) return null;
        const twDate = twDates.find((x) => x > today) ?? null;
        const movie: Movie = { ...fromDetail(d), foreignRelease: { country, date: d.release_date || m.releaseDate || "", twDate } };
        return { movie, series: d.belongs_to_collection?.id ?? null };
      } catch {
        return null;
      }
    };
    const details: Awaited<ReturnType<typeof check>>[] = [];
    for (let i = 0; i < ranked.length && details.filter(Boolean).length < OVERSEAS_PER_YEAR + 4; i += 10) {
      details.push(...(await mapLimit(ranked.slice(i, i + 10), 10, check)));
    }
    // 同系列一年只留一部；每國最多 4 部，不夠 10 部時再放寬
    const series = new Set<number>();
    const ok = details
      .filter((x): x is { movie: Movie; series: number | null } => x !== null)
      .filter((x) => x.series === null || (!series.has(x.series) && !!series.add(x.series)))
      .map((x) => x.movie);
    // 泰國片先保留最多 OVERSEAS_THAI_SLOTS 部
    const thai: Movie[] = [];
    const thaiRanked = thaiList.filter((m) => !exclude.has(m.id)).sort((a, b) => score(b) - score(a));
    for (let i = 0; i < thaiRanked.length && thai.length < OVERSEAS_THAI_SLOTS; i += 5) {
      for (const x of await mapLimit(thaiRanked.slice(i, i + 5), 5, check)) {
        if (!x || thai.length >= OVERSEAS_THAI_SLOTS || ok.some((m) => m.id === x.movie.id)) continue;
        if (x.series !== null && series.has(x.series)) continue;
        if (x.series !== null) series.add(x.series);
        thai.push(x.movie);
      }
    }
    const count = new Map<string, number>([["TH", thai.length]]);
    const picked = [
      ...thai,
      ...ok.filter((m) => {
        const c = m.foreignRelease!.country;
        const n = (count.get(c) ?? 0) + 1;
        count.set(c, n);
        return n <= OVERSEAS_PER_COUNTRY;
      }),
    ];
    for (const m of ok) if (picked.length < OVERSEAS_PER_YEAR && !picked.includes(m)) picked.push(m);
    return picked.slice(0, OVERSEAS_PER_YEAR);
  });

  const movies = perYear.flat().sort((a, b) => (b.foreignRelease?.date ?? "").localeCompare(a.foreignRelease?.date ?? ""));
  return { movies, demo: false };
}

/** 台灣可用的串流平台清單 */
export async function getProviders(): Promise<Provider[]> {
  if (isDemoMode()) return DEMO_PROVIDERS;
  const res = await tmdb<{ results: (TmdbProvider & { display_priorities?: Record<string, number> })[] }>(
    "/watch/providers/movie",
    { language: LANG, watch_region: REGION },
  );
  const byId = new Map(res.results.map((p) => [p.provider_id, p]));
  return TW_PROVIDERS.filter(([id]) => byId.has(id)).map(([id, name]) => ({
    id,
    name,
    logo: img(byId.get(id)!.logo_path, "w92"),
  }));
}

export async function searchPerson(query: string) {
  if (isDemoMode()) return null;
  type Person = { id: number; name: string; original_name: string };
  const data = await tmdb<Paged<Person>>("/search/person", { query, language: LANG });
  const exact = data.results.find(p => [p.name, p.original_name].some(n => n?.toLowerCase() === query.toLowerCase()));
  return exact ?? data.results[0] ?? null;
}

export async function filmography(id: number, role: string) {
  type Credit = TmdbListItem & { adult?: boolean; job?: string; department?: string; order?: number };
  const data = await tmdb<{ cast: Credit[]; crew: Credit[] }>("/person/" + id + "/movie_credits", { language: LANG });
  const works = new Map<number, { movie: Movie; roles: Set<string>; priority: number }>();
  function add(c: Credit, job: string, priority: number) {
    if (role && role !== job || c.adult) return;
    const entry = works.get(c.id) ?? { movie: fromList(c), roles: new Set<string>(), priority };
    entry.roles.add(job);
    entry.priority = Math.max(entry.priority, priority);
    works.set(c.id, entry);
  }
  for (const c of data.cast) add(c, "演出", 10 - Math.min(9, c.order ?? 9));
  for (const c of data.crew) {
    if (c.job === "Director") add(c, "導演", 10);
    else if (c.department === "Writing") add(c, "編劇", 8);
    else if (c.job === "Producer") add(c, "製片", 5);
    else if (c.job) add(c, c.job, 1);
  }
  return [...works.values()].sort((a,b) => b.priority - a.priority || b.movie.voteCount - a.movie.voteCount);
}

export async function relatedMovies(seed: Movie) {
  if (isDemoMode()) return DEMO_MOVIES.filter(m => m.id !== seed.id && m.genres.some(g => seed.genres.includes(g)));
  const path = "/movie/" + seed.id;
  const list = await pages(path + "/recommendations", { language: LANG }, 2);
  return list.concat(await pages(path + "/similar", { language: LANG }, 1)).filter(m => m.id !== seed.id);
}
