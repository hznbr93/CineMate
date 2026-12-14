import "server-only";
import { findMovieByTitle, getNowPlaying } from "@/lib/tmdb";
import { latestWeekTitles, officialRuns } from "./boxoffice";
import type { Movie } from "@/lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;
/** 官方週票房前幾名裡，TMDB 上映清單沒收錄的片要補進來 */
const BOX_OFFICE_TOP = 40;

/** 比對片名用：去掉空白、標點、版本註記，統一異體字 */
const norm = (t: string) =>
  t
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/[\s:：·・，,!！?？「」『』《》\-—.]/g, "")
    .replace(/祕/g, "秘")
    .replace(/臺/g, "台")
    .toLowerCase();

/** 兩個片名的相似度（字元雙字組 Dice 係數，0～1） */
function similar(a: string, b: string) {
  if (a === b) return 1;
  if (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))) return 0.9;
  const grams = (s: string) => Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2));
  const x = grams(a);
  const y = grams(b);
  if (!x.length || !y.length) return 0;
  const pool = [...y];
  let hit = 0;
  for (const g of x) {
    const i = pool.indexOf(g);
    if (i >= 0) {
      hit++;
      pool.splice(i, 1);
    }
  }
  return (2 * hit) / (x.length + y.length);
}

const score = (m: Movie, name: string) => Math.max(...[norm(m.title), norm(m.originalTitle)].map((x) => similar(x, norm(name))));
const sameTitle = (m: Movie, name: string) => score(m, name) >= 0.75;

/** 官方紀錄裡和這部片最像的一筆 */
function bestOfficial<T extends { name: string }>(m: Movie, rows: T[]): T | undefined {
  let best: T | undefined;
  let top = 0.75;
  for (const r of rows) {
    const s = score(m, r.name);
    if (s >= top) {
      best = r;
      top = s + 1e-9;
    }
  }
  return best;
}

/**
 * 現在台灣戲院上映中的片。
 * 1. TMDB「上映中」清單會留著已經下檔的片（約 6 週內上映的都算），所以對照官方最新一週的全國票房：
 *    那一週之前就上映、那一週卻沒有票房的片，視為已下檔。那一週之後才上映的新片還沒有票房資料，照 TMDB 保留。
 * 2. TMDB 清單也會漏片（例如長映的片、重映的老片），官方週票房前 40 名裡沒收錄的補進來。
 */
export async function getShowingNow(): Promise<{ movies: Movie[]; demo: boolean }> {
  const res = await getNowPlaying();
  if (res.demo) return res;
  const week = await latestWeekTitles().catch(() => null);
  // 票房資料太舊（超過 3 週）就不拿來判斷
  if (!week || Date.now() - Date.parse(week.to) > 21 * DAY_MS) return res;

  const kept = res.movies.filter((m) => !m.twRelease || m.twRelease.date > week.to || week.rows.some((r) => sameTitle(m, r.name)));
  const missing = [...week.rows]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, BOX_OFFICE_TOP)
    .filter((r) => !kept.some((m) => sameTitle(m, r.name)));
  const found = await Promise.all(missing.map((r) => findMovieByTitle(r.name, Number(r.releaseDate.slice(0, 4))).catch(() => null)));
  const seen = new Set(kept.map((m) => m.id));
  const added: Movie[] = [];
  found.forEach((m, i) => {
    if (!m || seen.has(m.id)) return;
    seen.add(m.id);
    const date = missing[i].releaseDate;
    // 官方上映日超過一年的（長映或重映）、或 3 年以上的老片，標示為重映
    const old = Date.parse(week.to) - Date.parse(date) > 365 * DAY_MS || (!!m.year && m.year <= Number(date.slice(0, 4)) - 3);
    added.push({ ...m, twRelease: { date, rerelease: old } });
  });
  // 上映日以官方票房紀錄為準（TMDB 的台灣日期常差幾天，或記成加映、正式上映前的日期）
  const runs = officialRuns();
  const movies = [...kept, ...added].map((m) => {
    const r = bestOfficial(m, runs);
    if (!r || !m.twRelease) return m;
    const rerelease = r.runStart !== r.releaseDate || (!!m.year && m.year <= Number(r.runStart.slice(0, 4)) - 3) || /重映|修復/.test(r.name);
    return { ...m, twRelease: { date: r.runStart, rerelease } };
  });
  return { ...res, movies };
}
