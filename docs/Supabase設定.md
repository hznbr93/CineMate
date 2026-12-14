> ⏸️ **目前未使用**：v0.9.0 起登入改用本機 SQLite，不需要 Supabase。這份文件留給之後要部署到網路、改回 Supabase 時參考，對應程式在 tag `v0.8.0`。

# Supabase 設定步驟（開啟登入與雲端同步）

沒有設定 Supabase 時，CineMate 以訪客模式執行：所有功能都能用，但資料只存在這台裝置的瀏覽器。照下面步驟設定後，導覽列右上角會出現「登入」。

整個過程約 10 分鐘，免費方案就夠用。

## 1. 建立專案

1. 到 <https://supabase.com>，用 GitHub 或 Email 註冊並登入。
2. 按 **New project**：
   - Name：`cinemate`（隨意）
   - Database Password：按 Generate 產生即可，之後用不到，但請存起來
   - Region：**Northeast Asia (Tokyo)**，離台灣最近
3. 等專案建立完成，約 1～2 分鐘。

## 2. 建立資料表

1. 左側選單點 **SQL Editor** → **New query**。
2. 把專案裡 `supabase/schema.sql` 的內容整段貼上，按 **Run**。
3. 看到 `Success. No rows returned` 就完成了。

這會建立 `profiles` 資料表並開啟 Row Level Security（RLS）：每個人只能讀寫自己的資料。

## 3. 設定登入網址

左側 **Authentication** → **URL Configuration**：

| 欄位 | 開發時 | 部署到 Vercel 後 |
| --- | --- | --- |
| Site URL | `http://localhost:3123` | 改成正式網址，例如 `https://cinemate.vercel.app` |
| Redirect URLs | 新增 `http://localhost:3123/**` | 再新增 `https://你的網址/**` |

確認信、重設密碼信裡的連結都會導回這些網址。

## 4. （建議）開發時先關閉 Email 驗證

**Authentication** → **Sign In / Providers** → **Email**：

- 開發測試時可以先關掉 **Confirm email**，註冊後直接登入，不用收信。
- 正式上線前再打開。

Supabase 免費方案內建的寄信服務每小時只能寄少量信件，測試時很容易碰到上限。

## 5. 填入金鑰

左側 **Project Settings** → **API Keys**（或 **Data API**），複製兩個值到專案的 `.env.local`：

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=貼上 anon public key（或 sb_publishable_ 開頭的 publishable key）
```

- 這兩個值本來就會出現在瀏覽器端，可以公開。資料安全靠的是第 2 步的 RLS。
- **不要**把 `service_role` / `secret` key 填進來，那把鑰匙能繞過所有權限。

存檔後重新啟動開發伺服器（`npm run dev`），環境變數才會生效。

## 6. （選用）Google 登入

1. 到 [Google Cloud Console](https://console.cloud.google.com/) 建立 OAuth 用戶端 ID（類型選「網頁應用程式」）。
2. 「已授權的重新導向 URI」填 Supabase 給的回呼網址：**Authentication** → **Sign In / Providers** → **Google** 頁面上的 Callback URL。
3. 把 Client ID 和 Client Secret 貼回 Supabase 的 Google 設定並啟用。
4. 在 `.env.local` 加上 `NEXT_PUBLIC_AUTH_GOOGLE=true`，登入頁才會出現 Google 按鈕。

## 同步規則

| 情況 | 行為 |
| --- | --- |
| 訪客先用了一陣子才登入 | 訪客資料與帳號資料**合併**；衝突時以較新的為準 |
| 同一個帳號在兩台裝置使用 | 以最後修改的那份為準 |
| 另一個人在同一台電腦登入 | 不會把上一個人的資料帶進新帳號 |
| 登出 | 清除這台裝置上的個人資料（保留外觀主題），雲端資料保留 |
| 網路斷線 | 資料先存在本機，帳號頁顯示「同步失敗」，下次修改時重新上傳 |
