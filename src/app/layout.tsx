import type { Metadata, Viewport } from "next";
import { Noto_Sans_TC, Noto_Serif_TC } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import { Suspense } from "react";
import { Nav, NavFallback } from "@/components/Nav";
import { isDemoMode } from "@/lib/tmdb";
import { MascotTip } from "@/components/MascotTip";
import { MascotHelper } from "@/components/MascotHelper";

const sans = Noto_Sans_TC({ variable: "--font-noto-sans", weight: ["400", "500", "700"], subsets: ["latin"] });
const serif = Noto_Serif_TC({ variable: "--font-noto-serif", weight: ["400", "700"], subsets: ["latin"] });

export const metadata: Metadata = {
  title: "影伴 CineMate — 少滑一點，多看一點",
  description: "跨串流平台的個人電影推薦：60 秒建立口味，每次給你 5 部今晚就能看的片。",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#0b0b0f" };

// 在頁面繪製前套用主題，避免閃爍
// 在頁面繪製前套用主題與字體大小，避免閃爍
const themeScript = `try{var s=JSON.parse(localStorage.getItem("cinemate:v1")||"{}"),d=document.documentElement;d.dataset.theme=s.theme||"cinema";d.dataset.font=s.fontSize||"md"}catch(e){document.documentElement.dataset.theme="cinema"}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const demo = isDemoMode();
  return (
    <html lang="zh-Hant-TW" data-theme="cinema" data-font="md" suppressHydrationWarning className={`${sans.variable} ${serif.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        <div className="aurora" aria-hidden>
          <span />
          <span />
          <span />
        </div>
        <StoreProvider>
          <Suspense fallback={<NavFallback />}>
            <Nav />
          </Suspense>
          {demo && (
            <div className="glass border-x-0 border-t-0 px-4 py-2 text-center text-xs text-muted">
              示範模式：尚未設定 TMDB 金鑰，目前使用內建示範資料，評分、平台與上映狀態僅供展示。
            </div>
          )}
          <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 md:pb-12">
            {/* 用到網址的元件要包在 Suspense 裡，動態路由才能預先渲染 */}
            <Suspense fallback={null}>
              <MascotTip />
            </Suspense>
            {children}
          </main>
          <Suspense fallback={null}>
            <MascotHelper />
          </Suspense>
          <footer className="mx-auto max-w-6xl px-4 pb-24 text-xs text-muted md:pb-8">
            吉祥物「小影」是本站原創角色。電影資料來源：TMDB；可觀看平台資料由 JustWatch 提供。本產品使用 TMDB API，但未經 TMDB 認可或認證。
          </footer>
        </StoreProvider>
      </body>
    </html>
  );
}
