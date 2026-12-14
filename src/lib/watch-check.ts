/**
 * 「上次的《X》看完了嗎？」：使用者從詳情頁點平台去看片後，下次回來時在首頁問一次。
 * 「下次回來」＝之後開的新分頁（新的瀏覽階段），或距離點擊已超過 3 小時。
 */
const SESSION_KEY = "cinemate:session-start";
const LATER_MS = 3 * 60 * 60 * 1000;

/** 這個瀏覽階段（分頁）的開始時間；第一次呼叫時記下來 */
export function sessionStart(): number {
  try {
    const saved = Number(sessionStorage.getItem(SESSION_KEY));
    if (saved) return saved;
    const now = Date.now();
    sessionStorage.setItem(SESSION_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

/** 點擊時間在這個瀏覽階段之前，或已經過了 3 小時 */
export function isFromEarlier(at: string, now = Date.now()): boolean {
  const t = Date.parse(at);
  return t < sessionStart() || now - t > LATER_MS;
}
