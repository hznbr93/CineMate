import "server-only";
import { findMovieByTitle, getNowPlaying } from "@/lib/tmdb";
import { latestWeekTitles, officialRuns, officialWeek, type OfficialRun } from "./boxoffice";
import { getFirstRuns } from "./atmovies";
import type { Movie } from "@/lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;
/** 院線清單只留台灣上映日在這幾天內的片 */
const WINDOW_DAYS = 60;
const taipeiToday = () => new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
const windowStart = () => new Date(Date.parse(taipeiToday()) - WINDOW_DAYS * DAY_MS).toISOString().slice(0, 10);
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
 * 現在台灣戲院上映中的片：開眼電影網「本期首輪」兩個月內上映、官方最新一週有票房的片，加上還有票房的重映片。
 * 開眼讀不到時改用 TMDB：
 * 1. TMDB「上映中」清單會留著已經下檔的片（約 6 週內上映的都算），所以對照官方最新一週的全國票房：
 *    那一週之前就上映、那一週卻沒有票房的片，視為已下檔。那一週之後才上映的新片還沒有票房資料，照 TMDB 保留。
 * 2. TMDB 清單也會漏片（例如長映的片、重映的老片），官方週票房前 40 名裡沒收錄的補進來。
 */
export async function getShowingNow(): Promise<{ movies: Movie[]; demo: boolean }> {
  const fromAtmovies = await showingFromAtmovies().catch(() => null);
  if (fromAtmovies) return { movies: fromAtmovies, demo: false };
  const res = await showingFromTmdb();
  if (res.demo) return res;
  const start = windowStart();
  return { ...res, movies: res.movies.filter((m) => !m.twRelease || m.twRelease.date >= start) };
}

/**
 * 主要來源：開眼電影網「本期首輪」對照官方最新一週的全國票房。
 * - 開眼兩個月內上映的片：那一週有票房才列。那一週當中或之後才上映的新片，官方還沒有完整一週的資料
 *   （例如週四上映的片常要到下一週才列入），先列出並標示新片。
 * - 官方那一週有票房、但開眼兩個月內沒有的片：重映的老片（開眼沿用多年前的上映日）一律列出，
 *   上映日用這一輪的第一天；其他片在兩個月內上映的才列（例如開眼首輪沒列的片）。
 * 片名對應 TMDB 取得海報、簡介、評分；同一部片的不同版本只留一筆。
 */
async function showingFromAtmovies(): Promise<Movie[] | null> {
  const today = taipeiToday();
  const start = windowStart();
  const all = (await getFirstRuns()).filter((x) => x.date <= today);
  const week = officialWeek();
  // 官方週票房太舊（超過 3 週）時不拿來判斷，只看開眼兩個月內的片
  const fresh = week && Date.parse(today) - Date.parse(week.to) <= 21 * DAY_MS ? week : null;
  const boxOffice = (name: string) => fresh && bestRun(name, fresh.rows);

  type Pick = { name: string; date: string; year: number; fromOfficial?: boolean; oldRecord?: boolean; fresh?: boolean };
  const picks: Pick[] = [];
  const used = new Set<OfficialRun>();
  for (const x of all.filter((x) => x.date >= start)) {
    if (!fresh) {
      picks.push({ name: x.name, date: x.date, year: Number(x.date.slice(0, 4)) });
      continue;
    }
    if (x.date >= fresh.from && !boxOffice(x.name)) {
      picks.push({ name: x.name, date: x.date, year: Number(x.date.slice(0, 4)), fresh: true });
      continue;
    }
    const r = boxOffice(x.name);
    if (!r) continue; // 那一週沒有票房：已下檔
    used.add(r);
    picks.push({ name: x.name, date: x.date, year: Number(x.date.slice(0, 4)) });
  }
  // 重映：官方那一週有票房、但不在上面清單裡的片（開眼沿用舊上映日，或首輪清單沒列）
  for (const r of fresh?.rows ?? []) {
    if (used.has(r)) continue;
    const old = all.find((x) => x.date < start && similar(norm(x.name), norm(r.name)) >= 0.75);
    picks.push({
      name: old?.name ?? r.name.replace(/[（(][^）)]*[）)]\s*$/, "").trim(),
      date: r.runStart,
      year: Number(r.releaseDate.slice(0, 4)),
      fromOfficial: true,
      // 官方沿用一年以上的舊紀錄、片名註明重映／修復：這一輪是重映
      oldRecord: r.runStart !== r.releaseDate || /重映|修復/.test(r.name),
    });
  }

  const found = await Promise.all(picks.map((p) => findMovieByTitle(p.name, p.year).catch(() => null)));
  const seen = new Set<number>();
  const out: Movie[] = [];
  found.forEach((m, i) => {
    if (!m || seen.has(m.id)) return;
    const p = picks[i];
    // 從官方補進來的片：重映（舊紀錄、片名註明，或 3 年以上的老片）一律列；
    // 其他片要在兩個月內上映（一般片上映超過兩個月、還有零星票房的不列）
    // 台灣一年前就上映過才算老片重映；TMDB 沒有台灣首映紀錄時，才用「3 年以上的老片」判斷
    // （例如 2022 年的《雙雄起義》2026 年才第一次在台灣上映，不算重映）
    const oldFilm = m.twFirst
      ? Date.parse(p.date) - Date.parse(m.twFirst) > 365 * DAY_MS
      : !!m.year && m.year <= Number(p.date.slice(0, 4)) - 3;
    if (p.fromOfficial && !p.oldRecord && !oldFilm && p.date < start) return;
    seen.add(m.id);
    const rerelease =
      !!p.oldRecord ||
      (!!p.fromOfficial && oldFilm) ||
      /重映|修復/.test(p.name) ||
      (!!m.twFirst && Date.parse(p.date) - Date.parse(m.twFirst) > 365 * DAY_MS) ||
      (!m.twFirst && !!m.year && m.year <= Number(p.date.slice(0, 4)) - 10);
    // 片名用台灣上映片名（TMDB 有些只有簡體或原文片名）
    out.push({ ...m, title: p.name, twRelease: { date: p.date, rerelease, fresh: p.fresh } });
  });
  const missed = picks.filter((_, i) => !found[i]).map((x) => x.name);
  if (missed.length) console.warn(`院線：TMDB 找不到 ${missed.length} 部：${missed.join("、")}`);
  return out.length ? out : null;
}

/** 官方週票房裡和這個片名最像的一筆 */
function bestRun(name: string, rows: OfficialRun[]): OfficialRun | undefined {
  let best: OfficialRun | undefined;
  let top = 0.75;
  for (const r of rows) {
    const s = similar(norm(name), norm(r.name));
    if (s >= top) {
      best = r;
      top = s + 1e-9;
    }
  }
  return best;
}

/** 備用來源（開眼讀不到時）：TMDB「上映中」對照官方週票房 */
async function showingFromTmdb(): Promise<{ movies: Movie[]; demo: boolean }> {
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
