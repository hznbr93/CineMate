import "server-only";
import { cacheLife } from "next/cache";
import { getDb } from "./db";
import { getMovie } from "@/lib/tmdb";
import { IMPORTED_PERIODS } from "@/data/boxoffice";

// Only public movie metadata is cacheable. Counts and access checks stay request-scoped.
export async function adminMovie(id: number) {
  "use cache";
  const movie = await getMovie(id);
  if (movie) cacheLife("hours");
  else cacheLife("minutes");
  return movie;
}

export const size = 15;
export type Filters = {
  q: string;
  filter: string;
  old: boolean;
  page: number;
  movie: string;
  id: string;
};
type Member = {
  id: string;
  email: string;
  username: string | null;
  role: string;
  created_at: string;
  last_login: string | null;
  ratings: number;
  wants: number;
  reports: number;
};
const wants =
  "json_each(p.state,'$.watchlist') w WHERE json_type(p.state,'$.watchlist')='array' AND w.type='integer' AND w.value BETWEEN 1 AND 9007199254740991";
const ratings =
  "json_each(p.state,'$.ratings') r WHERE json_type(p.state,'$.ratings')='object' AND r.type='integer' AND r.value BETWEEN 1 AND 5 AND CAST(CAST(r.key AS INTEGER) AS TEXT)=r.key AND CAST(r.key AS INTEGER)>0";
export function members(f: Filters, latest = false) {
  const direction = f.old && !latest ? "ASC" : "DESC";
  return getDb()
    .prepare(
      `SELECT u.id,u.email,u.username,u.role,u.created_at,u.last_login,
 (SELECT count(*) FROM ${ratings}) ratings,
 (SELECT count(DISTINCT w.value) FROM ${wants}) wants,
 (SELECT count(*) FROM radar_reports WHERE user_id=u.id) reports
 FROM users u LEFT JOIN profiles p ON p.user_id=u.id
 WHERE instr(lower(concat_ws(' ',u.email,u.username)),lower(?)) AND (?='' OR u.role=?) AND (?='' OR u.id=?)
 ORDER BY u.created_at ${direction},u.id LIMIT ? OFFSET ?`,
    )
    .all(
      ...(latest
        ? ["", "", "", "", "", 10, 0]
        : [f.q, f.filter, f.filter, f.id, f.id, size + 1, (f.page - 1) * size]),
    ) as unknown as Member[];
}
export function overview() {
  const db = getDb();
  const since = (days: number) =>
    new Date(Date.now() - days * 86400000).toISOString();
  const counts = db
    .prepare(
      `SELECT count(*) 註冊使用者,count(*) FILTER(WHERE created_at>=?) 近七天新增,count(*) FILTER(WHERE created_at>=?) 近三十天新增,
 (SELECT count(*) FROM profiles p,${ratings}) 電影評分,
 (SELECT count(*) FROM (SELECT DISTINCT user_id,w.value FROM profiles p,${wants})) 想看收藏,
 (SELECT count(*) FROM radar_reports WHERE status='active') 有效回報 FROM users`,
    )
    .get(since(7), since(30))!;
  const top = db
    .prepare(
      `SELECT w.value movie_id,count(DISTINCT user_id) total FROM profiles p,${wants} GROUP BY w.value ORDER BY total DESC,movie_id LIMIT 10`,
    )
    .all() as { movie_id: number; total: number }[];
  return { counts, top };
}

type Report = {
  id: number;
  movie_id: number;
  email: string | null;
  legacy: number;
  status: string;
  created_at: string;
  active: number;
  revoked_at: string;
  revoked_by: string;
  reason: string;
  title: string;
  original: string;
};
export async function reports(f: Filters) {
  const db = getDb();
  // Bound legacy title backfill even when a large database is opened for the first time.
  const missing = db
    .prepare(
      `SELECT DISTINCT r.movie_id FROM radar_reports r LEFT JOIN report_titles t USING(movie_id)
 WHERE t.checked IS NULL OR t.checked<? ORDER BY t.checked LIMIT 11`,
    )
    .all(Date.now() - 86400000);
  const save = db.prepare(
    `INSERT INTO report_titles VALUES(?,?,?,?) ON CONFLICT(movie_id) DO UPDATE SET title=coalesce(excluded.title,title),original=coalesce(excluded.original,original),checked=excluded.checked`,
  );
  await Promise.all(
    missing.slice(0, 10).map(async (row) => {
      const id = Number(row.movie_id),
        m = await adminMovie(id);
      save.run(id, m?.title ?? null, m?.originalTitle ?? null, Date.now());
    }),
  );
  const order = f.old ? "ASC" : "DESC";
  const rows = db
    .prepare(
      `SELECT r.*,u.email,t.title,t.original,
 (SELECT count(*) FROM radar_reports a WHERE a.movie_id=r.movie_id AND a.status='active') active
 FROM radar_reports r LEFT JOIN users u ON u.id=r.user_id LEFT JOIN report_titles t USING(movie_id)
 WHERE (?='' OR r.status=?) AND (?='' OR r.movie_id=?)
 AND instr(lower(concat_ws(' ',r.movie_id,t.title,t.original,u.email,r.user_id,CASE WHEN legacy THEN '舊版' WHEN u.email IS NULL THEN '匿名' END)),lower(?))
 ORDER BY r.created_at ${order} NULLS LAST,r.id ${order} LIMIT ? OFFSET ?`,
    )
    .all(
      f.filter,
      f.filter,
      f.movie,
      f.movie,
      f.q,
      size + 1,
      (f.page - 1) * size,
    ) as unknown as Report[];
  return { rows, pending: missing[10] ? Number(missing[10].movie_id) : null };
}
export function logs(page: number) {
  return getDb()
    .prepare("SELECT * FROM admin_log ORDER BY id DESC LIMIT ? OFFSET ?")
    .all(size + 1, (page - 1) * size) as unknown as {
    actor: string;
    action: string;
    target: string;
    at: string;
    result: string;
    note: string;
  }[];
}
export function time(value: unknown) {
  return value
    ? new Date(String(value)).toLocaleString("zh-TW", {
        timeZone: "Asia/Taipei",
        hour12: false,
      })
    : "尚無紀錄";
}
export function status() {
  const db = getDb();
  const weeks = new Map<
    string,
    { from: string; count: number; source: string; at?: string }
  >();
  for (const row of db
    .prepare(
      `SELECT end_date,date(end_date,'-6 day') start,count(*) n,(SELECT max(finished) FROM box_sync WHERE status='正常' AND week=end_date) imported FROM boxoffice GROUP BY end_date`,
    )
    .all()) {
    weeks.set(String(row.end_date), {
      from: String(row.start),
      count: Number(row.n),
      source: "國家電影及視聽文化中心 · 累計快照",
      at: row.imported ? String(row.imported) : undefined,
    });
  }
  for (const p of IMPORTED_PERIODS)
    if (p.kind === "week" && p.rows.length)
      weeks.set(p.to, {
        from: p.from,
        count: p.rows.length,
        source: "國家電影及視聽文化中心 · 匯入週報",
        at: p.importedAt,
      });
  const end = [...weeks.keys()].sort().pop();
  const last = end ? weeks.get(end) : undefined;
  const attempt = db
    .prepare("SELECT * FROM box_sync ORDER BY id DESC LIMIT 1")
    .get();
  const success = db
    .prepare("SELECT max(finished) at FROM box_sync WHERE status='正常'")
    .get();
  const failure = db
    .prepare(
      "SELECT * FROM box_sync WHERE error IS NOT NULL ORDER BY id DESC LIMIT 1",
    )
    .get();
  const newest = [success?.at, ...Array.from(weeks.values(), (v) => v.at)]
    .filter(Boolean)
    .map(String)
    .sort()
    .pop();
  return {
    自動更新狀態:
      attempt?.status === "更新中" &&
      Date.now() - Date.parse(String(attempt.started)) > 300000
        ? "尚無紀錄（上次未完成）"
        : attempt?.status,
    最新統計週次: last ? last.from + " ～ " + end : null,
    統計開始: last?.from,
    統計結束: end,
    電影筆數: last?.count,
    已儲存週數: weeks.size,
    票房來源: last?.source,
    官方發布日期: null,
    本週匯入時間: time(last?.at),
    最後成功更新: time(newest),
    最後嘗試抓取: time(attempt?.started),
    最近失敗原因: failure
      ? time(failure.finished) + " · " + failure.error
      : null,
  };
}
