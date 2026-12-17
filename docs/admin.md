# CineMate 管理員後台

## 啟動時自動建立管理員

在 Render 的 Environment 設定 ADMIN_USERNAME（顯示名稱，1 至 64 字元）、ADMIN_EMAIL（登入信箱）、ADMIN_PASSWORD（密碼，8 至 200 字元，建議使用密碼管理器產生長隨機密碼）。請勿將實際值寫進版本庫。三項皆有效且 SQLite 啟用時，Node 伺服器啟動才會建立新帳號。管理員用原本 /login 的 Email 和密碼登入，點頭像進入管理員後台。

以正規化後的 Email 辨識帳號。已存在的管理員不會被更新。一般帳號占用信箱或其他帳號占用已儲存的名稱時，只記錄衝突。需更改既有密碼時請使用帳號頁。若資料庫遺失，保留這三項設定可在新資料庫重新建立管理員，密碼會採用當時環境變數值。這無法復原原有資料，仍需做好持久化與備份。

## 部署和手動授權（已自動建立者略過第 4 步）

1. 確認服務使用支援 node:sqlite 的 Node 版本，本機驗證版本為 26.14.0。先用 SQLite 一致性備份保存現有資料，確認備份可讀。WAL 模式下不能只複製正在寫入的主檔。
2. 專案沒有 Render 部署描述檔，無法藉 Git 判定線上是否已有磁碟。[Render 持久磁碟文件](https://render.com/docs/disks)說明服務預設檔案系統是暫時的。**若尚未持久化，務必在重啟或重新部署之前先匯出資料。** 使用單一服務實例，把持久磁碟掛載於例如 /var/data，設定 `CINEMATE_DB_FILE=/var/data/cinemate.db`，確認已有的資料庫安全移到該位置再切換。空路徑會建立空資料庫。已有持久磁碟請沿用原路徑。不要設定 CINEMATE_DB=off 或 VERCEL。沒有新增必要環境變數，不需要管理員密碼變數。保留既有電影及 AI 金鑰。
3. 執行 `npm ci`、`npm run build`，以 `npm start` 啟動。首次開啟 SQLite 時會在交易中檢查欄位，以 migrations 的 radar-v1 標記防止重複匯入。可先開啟登入頁並登入以觸發。不要讓新舊程式同時寫入，舊版 overseas_reports 已停止同步。回滾程式前需另行處理新回報和撤銷資料。
4. 先從原網站註冊專用帳號，確認這是本人控制的帳號。登入後在同一瀏覽器開啟 /api/auth 取得 user.id 和 user.email。系統沒有驗證信箱所有權，不能僅憑相同 Email 授權。於服務主機專案根目錄、同一資料庫環境執行下列指令，把兩個參數換成已核對的值。

```sh
node scripts/promote.mjs "使用者ID" "Email"
```

腳本不讀取 .env.local，使用自訂路徑時須先在 shell 設定 CINEMATE_DB_FILE。腳本只提升現有一般帳號並登出所有裝置，沒有設定或重設密碼。重新登入後從頭像 → 管理員後台進入 /admin。確認服務代理保留對外 Host 與正確 x-forwarded-proto，否則 Origin 驗證會拒絕修改。

## 功能和資料

- /admin 顯示即時 SQLite 統計、最近註冊及想看排行。以 profiles.state 的 ratings 及 watchlist 計算，排除未同步的本機資料。同一帳號收藏同一電影只計一次。只快取公開電影資料。
- /admin/users 以 Email 的 @ 前段顯示名稱，有 users.username 時優先顯示該名稱。users 增加 role、last_login、must_change。既有帳號預設 user，最近登入從此次更新起記錄。管理員不能由網站刪除。一般帳號刪除會連帶清除 sessions 和 profiles，回報匿名保留。臨時密碼沿用 scrypt，更換前無法讀寫雲端片單。
- /admin/reports 逐筆管理 radar_reports。舊表只有電影、次數和末次更新，故按次數匯入，不推定個別時間或身分。訪客仍可回報。撤銷直接改變下一次海外雷達的排除集合，不改官方來源、評分或收藏。report_titles 為片名搜尋索引，每批最多更新十部。TMDB 不可用時可按 ID 查找。
- /admin/data-status 合併 SQLite 快照及匯入週報，以結束日去重，同週採用匯入週報。快照開始日依既有七日週期算出。box_sync 記錄實際抓取、結果、失敗摘要，命中記憶體快取不新增嘗試。匯入工具新增 importedAt。來源缺少官方發布日，歷史匯入時間也不回填。空白資訊顯示「尚無紀錄」。
- /admin/audit-logs 顯示 admin_log。新增唯一寫入端點 POST /api/admin，使用 JSON action 欄位 reset、delete、revoke、batch。依序以使用者 ID、使用者 ID、回報 ID、電影 ID 為目標。讀取在受保護的伺服器頁面內完成。原因會保存，禁止填入密碼、金鑰或個資。

## 檔案

新增 `scripts/{promote,admin.test}.mjs`、`src/app/admin/[[...section]]/page.tsx`、同一 admin 目錄的 Actions.tsx、admin.css、error.tsx、`src/app/api/admin/route.ts`、`src/lib/server/admin.ts` 和本文件。

修改 scripts/import-boxoffice.py、src/app/login/page.tsx、src/app/api 下 auth、auth/account、auth/password、auth/signin、radar/report 的 route.ts，以及 src/lib 下 account.ts、store.tsx、tmdb.ts、types.ts 和 server 下 auth.ts、boxoffice.ts、db.ts、reports.ts。

## 驗證

- npm run build、npm run lint 和 npm test 通過，既有搜尋測試 7 項通過。
- 建置後執行 `node scripts/admin.test.mjs`。在暫存 SQLite 與獨立本機正式模式伺服器驗證重複遷移、授權、拒絕一般帳號與跨站請求、統計及去重、搜尋分頁、密碼重設及撤銷登入、強制改密碼、刪除及外鍵、單筆和多筆回報、批次撤銷、官方票房保留、週次、操作紀錄及前台路由。
- 額外設定 CM_BROWSER_TEST=1 可用本機安裝的 playwright-core 與 Chrome 操作手機版。已用 375 × 812 模擬視窗驗證帳號入口、導覽、搜尋、對話框、撤銷和更新結果，並驗證臨時密碼登入畫面。
- 測試使用示範電影與隔離資料。沒有部署 Render、修改正式帳號、呼叫付費 AI 模型或驗證正式金鑰與外部服務可用性。手機測試為瀏覽器模擬。
