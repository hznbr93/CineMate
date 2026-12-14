import type { Metadata } from "next";
import Link from "next/link";
import { Mascot } from "@/components/Mascot";

export const metadata: Metadata = { title: "關於、資料來源與隱私權" };

const SOURCES: { name: string; use: string; href: string }[] = [
  { name: "TMDB（The Movie Database）", use: "電影資料、海報、演員、評分、各國上映日期", href: "https://www.themoviedb.org/" },
  { name: "JustWatch", use: "台灣串流平台上架資料與觀看連結（透過 TMDB 提供）", href: "https://www.justwatch.com/tw" },
  { name: "國家電影及視聽文化中心「全國電影票房統計」", use: "熱門榜的週、月與歷年票房", href: "https://boxofficetw.tfai.org.tw/" },
  { name: "開眼電影網", use: "院線雷達的本期首輪片單與台灣上映日", href: "https://www.atmovies.com.tw/" },
  { name: "YouTube", use: "預告片（嵌入播放）", href: "https://www.youtube.com/" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="glass space-y-3 rounded-[var(--radius)] p-5">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-4">
        <Mascot mood="wave" size={72} label="" />
        <div>
          <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">關於影伴</h1>
          <p className="mt-1 text-sm text-muted">少滑一點，多看一點。跨串流平台的個人電影推薦。</p>
        </div>
      </div>

      <Section title="資料來源">
        <ul className="space-y-2">
          {SOURCES.map((s) => (
            <li key={s.name}>
              <a href={s.href} target="_blank" rel="noopener noreferrer" className="font-bold underline underline-offset-2 hover:text-accent">
                {s.name}
              </a>
              <span className="text-muted">：{s.use}</span>
            </li>
          ))}
        </ul>
        <p className="text-muted">本產品使用 TMDB API，但未經 TMDB 認可或認證。可觀看平台資料由 JustWatch 提供。</p>
        <p className="text-muted">吉祥物「小影」是本站原創角色。</p>
      </Section>

      <Section title="隱私權政策">
        <p>我們只蒐集推薦需要的最少資料：</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>沒有登入時</strong>：口味、評分、片單、訂閱平台與外觀設定存在你的瀏覽器裡（localStorage）。產生推薦時，會把口味資料送到伺服器計算，算完就丟掉，不會儲存。
          </li>
          <li>
            <strong>登入後</strong>：Email、加密過的密碼（scrypt 雜湊，我們看不到原本的密碼），以及上述資料會存在伺服器，讓你換裝置也能用。
          </li>
          <li>
            <strong>不蒐集</strong>真實姓名、電話或付款資料。
          </li>
          <li>
            <strong>定位</strong>：「找我附近的電影院」只在你的瀏覽器取得位置，直接用來開啟 Google 地圖搜尋，不會傳到本站伺服器、也不會儲存。
          </li>
          <li>
            <strong>AI 找片</strong>：你輸入的那句話會送到 AI 模型解析成搜尋條件，不會附上 Email 等可以認出你的資料。
          </li>
          <li>
            <strong>回報「台灣看得到」</strong>：只記錄是哪部電影；為了防止灌票，會暫時在記憶體裡用連線位址限制回報頻率，不寫進資料庫。
          </li>
        </ul>
        <p>
          你可以隨時到
          <Link href="/settings" className="mx-1 underline underline-offset-2 hover:text-accent">
            設定
          </Link>
          匯出所有資料（JSON），或刪除帳號；刪除後帳號與資料會立即從資料庫移除。
        </p>
        <p className="text-muted">Cookie：只使用一個登入用的 httpOnly cookie（30 天有效，登出即刪除），沒有廣告或追蹤用的 cookie。</p>
      </Section>

      <Section title="服務條款">
        <ul className="list-disc space-y-1 pl-5">
          <li>本站提供的是電影資訊與推薦，不提供影片播放、下載、盜版連結或跨區觀看方法。</li>
          <li>串流平台、上映日期與票房資料來自上方各資料來源，可能有延遲或錯誤，請以平台與影城官網為準。</li>
          <li>場次與訂票一律連到影城官網，本站不販售電影票。</li>
          <li>推薦排序只依你的口味，不接受付費置入；若日後有合作內容，會清楚標示「合作」。</li>
          <li>請勿用自動程式大量存取本站。</li>
        </ul>
      </Section>
    </div>
  );
}
