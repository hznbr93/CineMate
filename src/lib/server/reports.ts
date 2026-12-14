import "server-only";
import { dbEnabled, getDb } from "./db";
import { rateLimiter } from "./rate-limit";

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

/** 同一個 IP 10 分鐘內最多回報 30 次，避免公開網址被亂按清空 */
export const reportAllowed = rateLimiter(30, 10 * 60 * 1000);
