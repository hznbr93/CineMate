import "server-only";

/**
 * 開眼電影網「本期首輪」：台灣戲院目前首輪上映的片與台灣正式上映日。
 * TMDB 的台灣上映日常不準，官方票房的「上映日」是票房紀錄起始日（含搶先場、特映），
 * 所以院線清單與上映日以這份為準。每 6 小時重新讀一次。
 */
const SOURCE = "https://www.atmovies.com.tw/movie/now/";
export const ATMOVIES_URL = SOURCE;

export interface FirstRun {
  name: string;
  /** 台灣上映日 YYYY-MM-DD */
  date: string;
  runtime: number | null;
  /** 上映廳數 */
  halls: number | null;
}

let cache: { at: number; list: FirstRun[] } | null = null;

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();

export async function getFirstRuns(): Promise<FirstRun[]> {
  if (cache && Date.now() - cache.at < 6 * 60 * 60 * 1000) return cache.list;
  const res = await fetch(SOURCE, { cache: "no-store" });
  if (!res.ok) throw new Error(`開眼電影網 ${res.status}`);
  const html = await res.text();
  const re =
    /<a href="\/movie\/f\w+\/">\s*([^<]+?)\s*<\/a>\s*<span class="runtime">\s*(\d{4})\/(\d{1,2})\/(\d{1,2})\s*(?:\((\d+)分\))?\s*(?:\((\d+)廳\))?/g;
  const list: FirstRun[] = [];
  for (const m of html.matchAll(re)) {
    list.push({
      name: decode(m[1]),
      date: `${m[2]}-${m[3].padStart(2, "0")}-${m[4].padStart(2, "0")}`,
      runtime: m[5] ? Number(m[5]) : null,
      halls: m[6] ? Number(m[6]) : null,
    });
  }
  // 版面改了讀不到東西時，不要把空清單快取起來
  if (list.length < 10) throw new Error("開眼電影網的版面可能改了，讀不到上映清單");
  cache = { at: Date.now(), list };
  return list;
}
