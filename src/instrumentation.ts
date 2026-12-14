/** 伺服器啟動時執行一次：開始定期抓票房資料，讓每週快照不會漏掉 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startBoxOfficeSync } = await import("./lib/server/boxoffice-sync");
  startBoxOfficeSync();
}
