import "server-only";
import { dbEnabled, getDb } from "./db";

/** 被回報「台灣看得到」的片 id（資料庫停用時為空） */
export function hiddenOverseas(): Set<number> {
  if (!dbEnabled()) return new Set();
  const rows = getDb().prepare("SELECT movie_id FROM overseas_reports").all() as { movie_id: number }[];
  return new Set(rows.map((r) => r.movie_id));
}

export function reportOverseas(movieId: number) {
  getDb()
    .prepare(
      `INSERT INTO overseas_reports (movie_id, reports, updated_at) VALUES (?, 1, ?)
       ON CONFLICT(movie_id) DO UPDATE SET reports = reports + 1, updated_at = excluded.updated_at`,
    )
    .run(movieId, new Date().toISOString());
}

/* 簡單的頻率限制：同一個 IP 10 分鐘內最多回報 30 次，避免公開網址被亂按清空 */
const hits = new Map<string, number[]>();
export function reportAllowed(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60 * 1000);
  if (list.length >= 30) return false;
  list.push(now);
  hits.set(ip, list);
  return true;
}
