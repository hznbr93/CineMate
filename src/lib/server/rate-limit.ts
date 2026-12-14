import "server-only";

/**
 * 簡單的頻率限制（記憶體內，伺服器重啟歸零）：同一個 key 在 windowMs 內最多 limit 次。
 * 回傳的函式每呼叫一次就記一次，超過上限回傳 false。
 */
export function rateLimiter(limit: number, windowMs: number): (key: string) => boolean {
  const hits = new Map<string, number[]>();
  return (key) => {
    const now = Date.now();
    // 偶爾清掉過期的 key，避免長時間運作後越積越多
    if (hits.size > 5000) for (const [k, list] of hits) if (now - list[list.length - 1] >= windowMs) hits.delete(k);
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= limit) {
      hits.set(key, list);
      return false;
    }
    list.push(now);
    hits.set(key, list);
    return true;
  };
}
