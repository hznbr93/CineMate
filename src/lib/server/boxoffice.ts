import "server-only";
import { dbEnabled, getDb } from "./db";
import { findMovieByTitle } from "@/lib/tmdb";
import type { BoxOfficeBoard, BoxOfficeItem } from "@/lib/types";

/**
 * 台灣全國電影票房（國家電影及視聽文化中心，政府資料開放平臺資料集 94224）。
 * 官方開放資料只有「2016 年至今的累計票房」，每週更新一次（資料截至上週日）。
 * 所以每週存一份快照，用「這週累計 − 上週累計」算出單週票房，「− 4 週前累計」算出單月票房。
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
  const res = await fetch(SOURCE, { cache: "no-store", headers: { accept: "application/json" } });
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
  const rows = raw.List.filter((x) => x.ReleaseDate.slice(0, 10) >= since).map(toRow);
  const allTime = [...raw.List].sort((a, b) => b.TotalAmounts - a.TotalAmounts).slice(0, ALL_TIME_TOP).map(toRow);
  const snap = { end, rows, allTime };
  cache = { at: Date.now(), snap };
  return snap;
}

/** 抓官方資料；如果是新的一週，存成快照。伺服器啟動時與每 2 小時自動執行。 */
export async function syncBoxOffice(): Promise<Snapshot> {
  const snap = await fetchOfficial();
  if (dbEnabled()) {
    const db = getDb();
    const has = db.prepare("SELECT 1 FROM boxoffice WHERE end_date = ? LIMIT 1").get(snap.end);
    if (!has) {
      const ins = db.prepare(
        "INSERT OR IGNORE INTO boxoffice (end_date, name, release_date, country, total_amounts, total_tickets, theater_count) VALUES (?, ?, ?, ?, ?, ?, ?)",
      );
      db.exec("BEGIN");
      try {
        for (const r of snap.rows) ins.run(snap.end, r.name, r.release_date, r.country, r.total_amounts, r.total_tickets, r.theater_count);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
  }
  return snap;
}

function snapshotAt(end: string): Map<string, Row> | null {
  if (!dbEnabled()) return null;
  const rows = getDb().prepare("SELECT * FROM boxoffice WHERE end_date = ?").all(end) as unknown as Row[];
  if (!rows.length) return null;
  return new Map(rows.map((r) => [`${r.name}|${r.release_date}`, r]));
}

/** 最接近目標日期、但不晚於它的快照日期（至少比最新的早 7 天） */
function earlierEnd(latest: string, daysBack: number): string | null {
  if (!dbEnabled()) return null;
  const target = new Date(Date.parse(latest) - daysBack * DAY_MS).toISOString().slice(0, 10);
  const maxEnd = new Date(Date.parse(latest) - 7 * DAY_MS).toISOString().slice(0, 10);
  // 先找目標日期當天或之前最近的；沒有的話找目標之後、但至少早一週的（資料還不夠 4 週時）
  const before = getDb().prepare("SELECT MAX(end_date) AS e FROM boxoffice WHERE end_date <= ?").get(target) as { e: string | null };
  if (before.e) return before.e;
  const after = getDb().prepare("SELECT MIN(end_date) AS e FROM boxoffice WHERE end_date <= ?").get(maxEnd) as { e: string | null };
  return after.e;
}

const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * DAY_MS).toISOString().slice(0, 10);

async function enrich(list: { row: Row; amount: number; tickets: number }[], n = TOP): Promise<BoxOfficeItem[]> {
  const top = list.slice(0, n);
  const movies = await Promise.all(top.map((x) => findMovieByTitle(x.row.name, Number(x.row.release_date.slice(0, 4)))));
  return top.map((x, i) => ({
    rank: i + 1,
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

/** 用兩份快照相減排名；沒有較早的快照時，改列近期上映新片的累計票房 */
interface BoardOptions {
  daysBack: number;
  fallbackDays: number;
  /** 依票數（人次）或金額排名 */
  by: "tickets" | "amount";
  /** 一定要剛好 daysBack 天前的快照（本週榜：期間必須正好 7 天） */
  exact?: boolean;
}

async function board(latest: Snapshot, { daysBack, fallbackDays, by, exact }: BoardOptions): Promise<BoxOfficeBoard> {
  const fromEnd = exact ? (snapshotAt(addDays(latest.end, -daysBack)) ? addDays(latest.end, -daysBack) : null) : earlierEnd(latest.end, daysBack);
  const prev = fromEnd ? snapshotAt(fromEnd) : null;
  const key = (x: { amount: number; tickets: number }) => (by === "tickets" ? x.tickets : x.amount);
  if (prev && fromEnd) {
    const list = latest.rows
      .map((row) => {
        const p = prev.get(`${row.name}|${row.release_date}`);
        return { row, amount: row.total_amounts - (p?.total_amounts ?? 0), tickets: row.total_tickets - (p?.total_tickets ?? 0) };
      })
      .filter((x) => key(x) > 0)
      .sort((a, b) => key(b) - key(a));
    return { mode: "period", by, from: addDays(fromEnd, 1), to: latest.end, items: await enrich(list) };
  }
  const since = addDays(latest.end, -fallbackDays + 1);
  const list = latest.rows
    .filter((r) => r.release_date >= since)
    .map((row) => ({ row, amount: row.total_amounts, tickets: row.total_tickets }))
    .sort((a, b) => key(b) - key(a));
  return { mode: "newReleases", by, from: since, to: latest.end, items: await enrich(list) };
}

/** 歷年排行：官方累計票房直接排序（資料從 2016 年開始） */
async function allTimeBoard(latest: Snapshot): Promise<BoxOfficeBoard> {
  const list = latest.allTime.map((row) => ({ row, amount: row.total_amounts, tickets: row.total_tickets }));
  return { mode: "allTime", by: "amount", from: "2016-01-01", to: latest.end, items: await enrich(list, ALL_TIME_TOP) };
}

export async function getBoxOffice(): Promise<{ week: BoxOfficeBoard; month: BoxOfficeBoard; allTime: BoxOfficeBoard; updated: string }> {
  const latest = await syncBoxOffice();
  const [week, month, allTime] = await Promise.all([
    // 本週：正好 7 天、依票數排名；資料不足時只列這 7 天內上映的新片
    board(latest, { daysBack: 7, fallbackDays: 7, by: "tickets", exact: true }),
    board(latest, { daysBack: 28, fallbackDays: 35, by: "amount" }),
    allTimeBoard(latest),
  ]);
  return { week, month, allTime, updated: latest.end };
}
