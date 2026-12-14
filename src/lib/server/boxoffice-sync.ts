import { syncBoxOffice } from "./boxoffice";

let started = false;

/** 每 2 小時抓一次官方票房（官方每週更新），不擋住伺服器啟動 */
export function startBoxOfficeSync() {
  if (started) return;
  started = true;
  const run = () => syncBoxOffice().catch((e) => console.warn("[票房] 同步失敗：", e instanceof Error ? e.message : e));
  setTimeout(run, 5_000);
  setInterval(run, 2 * 60 * 60 * 1000).unref?.();
}
