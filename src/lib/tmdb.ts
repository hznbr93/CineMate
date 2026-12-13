import "server-only";
import type { Movie, Provider } from "./types";
import { DEMO_MOVIES, DEMO_NOW_PLAYING_IDS, DEMO_OVERSEAS, DEMO_PROVIDERS } from "@/data/demo-movies";

const API = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";
const LANG = "zh-TW";
const REGION = "TW";
const DAY = 60 * 60 * 24;

export const OVERSEAS_COUNTRIES = ["US", "JP", "KR", "GB"] as const;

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
  const res = await fetch(url, { headers, next: { revalidate } });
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
  credits?: { cast: { name: string }[]; crew: { name: string; job: string }[] };
  keywords?: { keywords: { name: string }[] };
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
  return {
    ...fromList({ ...d, genre_ids: d.genres.map((g) => g.id) }),
    runtime: d.runtime,
    countries: d.production_countries?.map((c) => c.iso_3166_1) ?? [],
    directors: d.credits?.crew.filter((c) => c.job === "Director").map((c) => c.name) ?? [],
    cast: d.credits?.cast.slice(0, 6).map((c) => c.name) ?? [],
    keywords: d.keywords?.keywords.slice(0, 12).map((k) => k.name) ?? [],
    providers: (tw?.flatrate ?? []).map((p) => ({ id: p.provider_id, name: PROVIDER_NAME.get(p.provider_id) ?? p.provider_name, logo: img(p.logo_path, "w92") })),
    trailerKey: trailer?.key ?? null,
  };
}

async function detail(id: number): Promise<TmdbDetail> {
  return tmdb<TmdbDetail>(`/movie/${id}`, {
    language: LANG,
    append_to_response: "credits,keywords,videos,watch/providers,release_dates",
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

/** 首次建檔用的 15 部代表作：盡量涵蓋不同類型 */
export async function getOnboardingMovies(): Promise<Movie[]> {
  const pool = isDemoMode()
    ? DEMO_MOVIES
    : await pages("/movie/top_rated", { language: LANG, region: REGION }, 3).then((l) =>
        l.filter((m) => m.poster && m.voteCount > 2000),
      );
  const picked: Movie[] = [];
  const usedGenres = new Set<number>();
  const sorted = [...pool].sort((a, b) => b.voteCount - a.voteCount);
  for (const m of sorted) {
    if (picked.length >= 15) break;
    const main = m.genres[0];
    if (main !== undefined && usedGenres.has(main) && picked.length < 12) continue;
    picked.push(m);
    if (main !== undefined) usedGenres.add(main);
  }
  for (const m of sorted) {
    if (picked.length >= 15) break;
    if (!picked.includes(m)) picked.push(m);
  }
  return picked;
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

export interface DiscoverOptions {
  genres?: number[];
  excludeGenres?: number[];
  maxRuntime?: number | null;
  minYear?: number | null;
  maxYear?: number | null;
  language?: string;
}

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
        (!o.language || m.language === o.language),
    );
  }
  return pages(
    "/discover/movie",
    {
      language: LANG,
      region: REGION,
      sort_by: "popularity.desc",
      "vote_count.gte": 150,
      with_genres: o.genres?.join("|"),
      without_genres: o.excludeGenres?.join(","),
      "with_runtime.lte": o.maxRuntime ?? undefined,
      "primary_release_date.gte": o.minYear ? `${o.minYear}-01-01` : undefined,
      "primary_release_date.lte": o.maxYear ? `${o.maxYear}-12-31` : undefined,
      with_original_language: o.language,
    },
    3,
  );
}

/** 台灣院線上映中 */
export async function getNowPlaying(): Promise<{ movies: Movie[]; demo: boolean }> {
  if (isDemoMode())
    return { movies: DEMO_MOVIES.filter((m) => DEMO_NOW_PLAYING_IDS.includes(m.id)), demo: true };
  const movies = await pages("/movie/now_playing", { language: LANG, region: REGION }, 3);
  return { movies, demo: false };
}

/** 海外好片：近 12 個月在美日韓英上映、評價好，但台灣尚未上映也沒有串流 */
export async function getOverseas(): Promise<{ movies: Movie[]; demo: boolean }> {
  if (isDemoMode()) {
    const movies = DEMO_OVERSEAS.map((o) => {
      const m = DEMO_MOVIES.find((x) => x.id === o.id)!;
      return { ...m, foreignRelease: { country: o.country, date: o.date } };
    });
    return { movies, demo: true };
  }
  const today = new Date();
  const from = new Date(today.getTime() - 365 * DAY * 1000).toISOString().slice(0, 10);
  const to = today.toISOString().slice(0, 10);
  const perCountry = await Promise.all(
    OVERSEAS_COUNTRIES.map(async (country) => {
      const list = await pages(
        "/discover/movie",
        {
          language: LANG,
          region: country,
          with_origin_country: country,
          sort_by: "popularity.desc",
          // 用首次上映日，避免舊片重映被當成新片
          "primary_release_date.gte": from,
          "primary_release_date.lte": to,
          "vote_average.gte": 6.8,
          "vote_count.gte": 30,
        },
        3,
      );
      return list.slice(0, 25).map((m) => ({ m, country }));
    }),
  );
  const candidates = new Map<number, { m: Movie; country: string }>();
  for (const list of perCountry) for (const c of list) if (!candidates.has(c.m.id)) candidates.set(c.m.id, c);

  const checked = await Promise.all(
    [...candidates.values()].map(async ({ m, country }): Promise<Movie | null> => {
      try {
        const d = await detail(m.id);
        // 台灣已上映（日期在今天以前）或已上串流就排除；台灣「即將上映」的保留並標示日期
        const twDates = (d.release_dates?.results.find((r) => r.iso_3166_1 === REGION)?.release_dates ?? [])
          .map((r) => r.release_date.slice(0, 10))
          .sort();
        const twStream = d["watch/providers"]?.results?.[REGION]?.flatrate?.length;
        if (twStream || twDates.some((x) => x <= to)) return null;
        const local = d.release_dates?.results
          .find((r) => r.iso_3166_1 === country)
          ?.release_dates.map((r) => r.release_date.slice(0, 10))
          .sort()[0];
        return { ...fromDetail(d), foreignRelease: { country, date: local ?? m.releaseDate ?? "", twDate: twDates[0] ?? null } };
      } catch {
        return null;
      }
    }),
  );
  // 每個國家最多 6 部，避免單一國家佔滿
  const perCountryCount = new Map<string, number>();
  const movies = checked
    .filter((m): m is Movie => m !== null)
    .sort((a, b) => b.rating - a.rating)
    .filter((m) => {
      const c = m.foreignRelease!.country;
      const n = (perCountryCount.get(c) ?? 0) + 1;
      perCountryCount.set(c, n);
      return n <= 6;
    });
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
