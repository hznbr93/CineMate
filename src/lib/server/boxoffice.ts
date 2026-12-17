import "server-only";
import { dbEnabled, getDb } from "./db";
import { findMovieByTitle } from "@/lib/tmdb";
import type { BoxOfficeBoard, BoxOfficeItem, ImportedPeriod } from "@/lib/types";
import { IMPORTED_PERIODS } from "@/data/boxoffice";

/**
 * 台灣全國電影票房（國家電影及視聽文化中心，政府資料開放平臺資料集 94224）。
 * 官方開放資料只有「2016 年至今的累計票房」，每週更新一次（資料截至上週日）。
 * 所以每週存一份快照，用「這週累計 − 上週累計」算出單週票房，「− 4 週前累計」算出單月票房。
 * 另外可以匯入官方網站匯出的週／月票房檔（scripts/import-boxoffice.py），那是官方直接算好的數字，
 * 同一期以匯入的為準；快照算得出更新的一期時才改用快照。
 */
const SOURCE = "https://boxofficetw.tfai.org.tw/OpenData/statistic/since2016";
const DAY_MS = 24 * 60 * 60 * 1000;
const TOP = 10;

interface Raw {
  End: string;
  List: { Country: string; Name: string; ReleaseDate: string; TheaterCount: number; TotalTickets: number; TotalAmounts: number }[];
}
interface Row {
  name: string;
  release_date: string;
  country: string;
  total_amounts: number;
  total_tickets: number;
  theater_count: number;
}
interface Snapshot {
  end: string;
  rows: Row[];
  /** 2016 年以來累計票房最高的片（歷年排行用） */
  allTime: Row[];
}
const ALL_TIME_TOP = 50;

// 資料檔約 3 MB，超過 Next 的 fetch 快取上限，自己在記憶體快取 2 小時
let cache: { at: number; snap: Snapshot } | null = null;

async function fetchOfficial(): Promise<Snapshot> {
  if (cache && Date.now() - cache.at < 2 * 60 * 60 * 1000) return cache.snap;
  const res = await fetch(SOURCE, { signal: AbortSignal.timeout(60000), cache: "no-store", headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`票房資料 ${res.status}`);
  const raw = (await res.json()) as Raw;
  const end = raw.End.slice(0, 10);
  // 只留近一年上映、可能還在戲院的片
  const since = new Date(Date.parse(end) - 365 * DAY_MS).toISOString().slice(0, 10);
  const toRow = (x: Raw["List"][number]): Row => ({
    name: x.Name.trim(),
    release_date: x.ReleaseDate.slice(0, 10),
    country: x.Country,
    total_amounts: x.TotalAmounts,
    total_tickets: x.TotalTickets,
    theater_count: x.TheaterCount,
  });
  // 同片名、同上映日的多筆（不同發行商或版本）加總成一筆
  const merged = new Map<string, Row>();
  for (const r of raw.List.filter((x) => x.ReleaseDate.slice(0, 10) >= since).map(toRow)) {
    const k = `${r.name}|${r.release_date}`;
    const m = merged.get(k);
    if (!m) merged.set(k, r);
    else {
      m.total_amounts += r.total_amounts;
      m.total_tickets += r.total_tickets;
      m.theater_count = Math.max(m.theater_count, r.theater_count);
    }
  }
  const rows = [...merged.values()];
  const allTime = [...raw.List].sort((a, b) => b.TotalAmounts - a.TotalAmounts).slice(0, ALL_TIME_TOP).map(toRow);
  if (!rows.length) throw new Error("票房來源無有效資料");
  const snap = { end, rows, allTime };
  cache = { at: Date.now(), snap };
  return snap;
}

/** 抓官方資料；如果是新的一週，存成快照。伺服器啟動時與每 2 小時自動執行。 */
export async function syncBoxOffice(): Promise<Snapshot> {
  if (!dbEnabled()) return fetchOfficial();
  const db = getDb();
  if (cache && Date.now()-cache.at < 7200000 && db.prepare("SELECT 1 FROM boxoffice WHERE end_date=?").get(cache.snap.end)) return cache.snap;
  const attempt = db.prepare("INSERT INTO box_sync(started,status) VALUES(?,'更新中')").run(new Date().toISOString()).lastInsertRowid;
  try {
    const snap = await fetchOfficial();
    const has = db.prepare("SELECT 1 FROM boxoffice WHERE end_date = ? LIMIT 1").get(snap.end);
    if (!has) {
      const ins = db.prepare(
        "INSERT OR IGNORE INTO boxoffice (end_date, name, release_date, country, total_amounts, total_tickets, theater_count) VALUES (?, ?, ?, ?, ?, ?, ?)",
      );
      db.exec("BEGIN");
      try {
        for (const r of snap.rows) ins.run(snap.end, r.name, r.release_date, r.country, r.total_amounts, r.total_tickets, r.theater_count);
        db.prepare("UPDATE box_sync SET finished=?,status='正常',week=? WHERE id=?").run(new Date().toISOString(),snap.end,attempt);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    } else {
      db.prepare("UPDATE box_sync SET finished=?,status='等待來源更新',week=? WHERE id=?").run(new Date().toISOString(),snap.end,attempt);
    }
    return snap;
  } catch (e) {
    const reason = e instanceof Error && /^票房(資料 \d+|來源無有效資料)$/.test(e.message) ? e.message :
      e instanceof Error && e.name==="TimeoutError" ? "連線逾時" : "來源連線、解析或儲存失敗";
    db.prepare("UPDATE box_sync SET finished=?,status='更新失敗',error=? WHERE id=?").run(new Date().toISOString(),reason,attempt);
    throw e;
  }
}

function snapshotAt(end: string): Map<string, Row> | null {
  if (!dbEnabled()) return null;
  const rows = getDb().prepare("SELECT * FROM boxoffice WHERE end_date = ?").all(end) as unknown as Row[];
  if (!rows.length) return null;
  return new Map(rows.map((r) => [`${r.name}|${r.release_date}`, r]));
}

const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * DAY_MS).toISOString().slice(0, 10);

type Entry = { row: Row; amount: number; tickets: number };

/** 某個期間的票房：latest 累計 − base 累計（base 沒有這部片時視為 0，也就是期間內新上映） */
function deltas(latest: Row[], base: Map<string, Row>): Entry[] {
  return latest
    .map((row) => {
      const p = base.get(`${row.name}|${row.release_date}`);
      return { row, amount: row.total_amounts - (p?.total_amounts ?? 0), tickets: row.total_tickets - (p?.total_tickets ?? 0) };
    })
    .filter((x) => x.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

async function enrich(list: Entry[], n = TOP, prevRank?: Map<string, number>): Promise<BoxOfficeItem[]> {
  const top = list.slice(0, n);
  const movies = await Promise.all(top.map((x) => findMovieByTitle(x.row.name, Number(x.row.release_date.slice(0, 4)))));
  return top.map((x, i) => ({
    rank: i + 1,
    prevRank: prevRank ? (prevRank.get(`${x.row.name}|${x.row.release_date}`) ?? null) : undefined,
    name: x.row.name,
    releaseDate: x.row.release_date,
    country: x.row.country,
    amount: x.amount,
    tickets: x.tickets,
    totalAmount: x.row.total_amounts,
    theaters: x.row.theater_count,
    movie: movies[i],
  }));
}

/** 最新一期匯入的官方週／月票房 */
function latestImported(kind: ImportedPeriod["kind"]): ImportedPeriod | undefined {
  return IMPORTED_PERIODS.filter((p) => p.kind === kind).sort((a, b) => b.to.localeCompare(a.to))[0];
}

/** 官方匯出檔直接排名（依金額）；這期才上映的片標 NEW，其他附上和上一期比的金額變動 */
async function importedBoard(p: ImportedPeriod): Promise<BoxOfficeBoard> {
  const top = [...p.rows].sort((a, b) => b.amount - a.amount).slice(0, TOP);
  const movies = await Promise.all(top.map((x) => findMovieByTitle(x.name, Number(x.releaseDate.slice(0, 4)))));
  return {
    mode: "period",
    by: "amount",
    source: "imported",
    month: p.kind === "month" ? Number(p.from.slice(5, 7)) : undefined,
    from: p.from,
    to: p.to,
    items: top.map((x, i) => ({
      rank: i + 1,
      name: x.name,
      releaseDate: x.releaseDate,
      country: x.country,
      amount: x.amount,
      tickets: x.tickets,
      totalAmount: x.totalAmount,
      theaters: x.theaters,
      movie: movies[i],
      // 官方對上一期沒有資料的片填 0，這時不顯示變動
      change: x.releaseDate >= p.from ? null : x.amountChange === 0 ? undefined : x.amountChange,
    })),
  };
}

/**
 * 當週十大電影：官方最新一週（週一～週日，7 天）依票房金額排名。
 * 需要剛好上一週的快照；有再上一週的快照時，順便算出上週名次（升降箭頭）。
 * 資料不足時，只列這 7 天內上映的新片（它們的累計票房全部落在這週，數字正確但不完整）。
 */
async function weekBoard(latest: Snapshot): Promise<BoxOfficeBoard> {
  const from = addDays(latest.end, -6);
  const prev = snapshotAt(addDays(latest.end, -7));
  const imported = latestImported("week");
  if (imported && (!prev || imported.to >= latest.end)) return importedBoard(imported);
  if (prev) {
    const prev2 = snapshotAt(addDays(latest.end, -14));
    let prevRank: Map<string, number> | undefined;
    if (prev2) {
      const last = deltas([...prev.values()], prev2).slice(0, TOP);
      prevRank = new Map(last.map((x, i) => [`${x.row.name}|${x.row.release_date}`, i + 1]));
    }
    return { mode: "period", by: "amount", source: "snapshot", from, to: latest.end, items: await enrich(deltas(latest.rows, prev), TOP, prevRank) };
  }
  const list = latest.rows
    .filter((r) => r.release_date >= from)
    .map((row) => ({ row, amount: row.total_amounts, tickets: row.total_tickets }))
    .sort((a, b) => b.amount - a.amount);
  return { mode: "newReleases", by: "amount", from, to: latest.end, items: await enrich(list) };
}

/**
 * 當月十大電影：最新資料所在的月份，從月初到最新一週的票房。
 * 官方以週（週一～週日）為單位，所以用「上個月最後一個週日」的快照當起點；
 * 還沒有那份快照時，用本月最早的快照當起點（期間會短一點，頁面標示實際日期）；
 * 連一份都沒有時，只列本月上映的新片。
 */
async function monthBoard(latest: Snapshot): Promise<BoxOfficeBoard> {
  const month = Number(latest.end.slice(5, 7));
  const monthStart = `${latest.end.slice(0, 7)}-01`;
  const imported = latestImported("month");
  // 匯入的月份已經是最新月份，或快照湊不出完整的月初起點時，用匯入的官方月票房
  if (imported && imported.from >= monthStart) return importedBoard(imported);
  if (dbEnabled()) {
    const db = getDb();
    const before = db.prepare("SELECT MAX(end_date) AS e FROM boxoffice WHERE end_date < ? AND end_date >= ?").get(monthStart, addDays(monthStart, -7)) as {
      e: string | null;
    };
    const inMonth = db.prepare("SELECT MIN(end_date) AS e FROM boxoffice WHERE end_date >= ? AND end_date < ?").get(monthStart, latest.end) as {
      e: string | null;
    };
    if (imported && !before.e) return importedBoard(imported);
    const baseEnd = before.e ?? inMonth.e;
    const base = baseEnd ? snapshotAt(baseEnd) : null;
    if (base && baseEnd) {
      return {
        mode: "period",
        by: "amount",
        month,
        partial: !before.e,
        source: "snapshot",
        from: addDays(baseEnd, 1),
        to: latest.end,
        items: await enrich(deltas(latest.rows, base)),
      };
    }
  }
  if (imported) return importedBoard(imported);
  const list = latest.rows
    .filter((r) => r.release_date >= monthStart)
    .map((row) => ({ row, amount: row.total_amounts, tickets: row.total_tickets }))
    .sort((a, b) => b.amount - a.amount);
  return { mode: "newReleases", by: "amount", month, from: monthStart, to: latest.end, items: await enrich(list) };
}

/** 歷年排行：官方累計票房直接排序（資料從 2016 年開始） */
async function allTimeBoard(latest: Snapshot): Promise<BoxOfficeBoard> {
  const list = latest.allTime.map((row) => ({ row, amount: row.total_amounts, tickets: row.total_tickets }));
  return { mode: "allTime", by: "amount", from: "2016-01-01", to: latest.end, items: await enrich(list, ALL_TIME_TOP) };
}

/** 已匯入官方月票房的月份（YYYY-MM），由舊到新 */
export function importedMonths(): string[] {
  return IMPORTED_PERIODS.filter((p) => p.kind === "month")
    .map((p) => p.from.slice(0, 7))
    .sort();
}

/** 指定月份（YYYY-MM）的官方月票房前 10 名；沒有匯入那個月就回傳 null */
export async function getMonthBoard(key: string): Promise<BoxOfficeBoard | null> {
  const p = IMPORTED_PERIODS.find((x) => x.kind === "month" && x.from.slice(0, 7) === key);
  return p ? importedBoard(p) : null;
}

export async function getBoxOffice(): Promise<{ week: BoxOfficeBoard; month: BoxOfficeBoard; allTime: BoxOfficeBoard; months: string[]; updated: string }> {
  const latest = await syncBoxOffice();
  const [week, month, allTime] = await Promise.all([weekBoard(latest), monthBoard(latest), allTimeBoard(latest)]);
  return { week, month, allTime, months: importedMonths(), updated: latest.end };
}

/**
 * 匯入的官方週／月票房裡，每部片「這一輪」的上映日。
 * 官方上映日是那筆票房紀錄的登記日，老片重映常沿用好幾年前的紀錄（例如《神隱少女》登記 2022-09-08），
 * 這時用放映天數推回這一輪的第一天：月票房放映 4 天 → 該月最後 4 天開始；不在月票房裡就看週票房。
 */
export interface OfficialRun {
  name: string;
  releaseDate: string;
  runStart: string;
  /** 這一週的票房 */
  amount: number;
}
export function officialRuns(): OfficialRun[] {
  return officialWeek()?.rows ?? [];
}
/** 最新一期匯入的官方週票房（有票房的片），附每部片這一輪的上映日 */
export function officialWeek(): { from: string; to: string; rows: OfficialRun[] } | null {
  const week = latestImported("week");
  if (!week) return null;
  const month = IMPORTED_PERIODS.filter((p) => p.kind === "month" && p.to <= week.from && p.to >= addDays(week.from, -1))[0];
  const inMonth = new Map(month?.rows.map((r) => [`${r.name}|${r.releaseDate}`, r]) ?? []);
  const monthDays = month ? Math.round((Date.parse(month.to) - Date.parse(month.from)) / DAY_MS) + 1 : 0;
  const rows = week.rows.filter((r) => r.amount > 0).map((r) => {
    let runStart = r.releaseDate;
    if (Date.parse(week.to) - Date.parse(r.releaseDate) > 365 * DAY_MS) {
      const m = inMonth.get(`${r.name}|${r.releaseDate}`);
      if (m && month && m.days < monthDays) runStart = addDays(month.to, 1 - m.days);
      else if (!m && r.days < 7) runStart = addDays(week.to, 1 - r.days);
      else if (!m) runStart = week.from;
    }
    return { name: r.name, releaseDate: r.releaseDate, runStart, amount: r.amount };
  });
  return { from: week.from, to: week.to, rows };
}

/**
 * 最新一週「有票房」的片名（院線雷達用來判斷哪些片還在戲院）。
 * 優先用匯入的官方週票房；開放資料快照算得出更新的一週時改用快照。
 */
export interface WeekTitle {
  name: string;
  releaseDate: string;
  amount: number;
}
export async function latestWeekTitles(): Promise<{ from: string; to: string; rows: WeekTitle[] } | null> {
  const imported = latestImported("week");
  let best = imported
    ? { from: imported.from, to: imported.to, rows: imported.rows.filter((r) => r.amount > 0).map((r) => ({ name: r.name, releaseDate: r.releaseDate, amount: r.amount })) }
    : null;
  try {
    const latest = await fetchOfficial();
    const prev = snapshotAt(addDays(latest.end, -7));
    if (prev && (!best || latest.end > best.to)) {
      best = {
        from: addDays(latest.end, -6),
        to: latest.end,
        rows: deltas(latest.rows, prev).map((x) => ({ name: x.row.name, releaseDate: x.row.release_date, amount: x.amount })),
      };
    }
  } catch {
    // 開放資料暫時拿不到時，用匯入的資料
  }
  return best;
}
