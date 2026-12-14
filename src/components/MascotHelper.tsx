"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Mascot } from "./Mascot";
import { GUIDES, guideKey } from "@/lib/guide";
import { mascotPrefs, useMascotPrefs } from "@/lib/mascot-prefs";

/**
 * 右下角的小幫手：隨時按小影，就能看這一頁的說明。
 * 頁首導覽正在顯示時先躲起來；可以在「設定」關掉。
 */
export function MascotHelper() {
  const path = usePathname();
  const key = guideKey(path);
  const prefs = useMascotPrefs();
  // 記下在哪一頁打開的，換頁就自動收起來
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => setOpenAt((typeof v === "function" ? v(open) : v) ? path : null);
  const [hint, setHint] = useState(false);

  // 每次開網站，過一會兒探頭提示一次「有問題可以問我」
  useEffect(() => {
    if (sessionStorage.getItem("cinemate:mascot-hint")) return;
    const t = setTimeout(() => {
      setHint(true);
      sessionStorage.setItem("cinemate:mascot-hint", "1");
      setTimeout(() => setHint(false), 6000);
    }, 12000);
    return () => clearTimeout(t);
  }, []);

  const tipShowing = !!key && !prefs.seen.includes(key) && !prefs.seen.includes("*");
  if (prefs.hidden || tipShowing) return null;
  const g = key ? GUIDES[key] : null;

  return (
    <div className="fixed bottom-20 right-3 z-40 flex flex-col items-end gap-2 md:bottom-6 md:right-6">
      {open && (
        <div role="dialog" aria-label="小影的說明" className="speech pop-in w-[min(22rem,calc(100vw-1.5rem))] p-4 [&::before]:hidden">
          <div className="mb-2 flex items-center justify-between">
            <p className="font-display font-bold">
              <span className="text-accent">小影</span>：{g ? `「${g.title}」怎麼用？` : "需要幫忙嗎？"}
            </p>
            <button onClick={() => setOpen(false)} aria-label="關閉" className="press rounded-full px-2 text-muted hover:text-fg">
              ✕
            </button>
          </div>
          {g ? (
            <ol className="space-y-2 text-sm leading-relaxed">
              {g.lines.map((l, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[0.7rem] font-bold text-accent-fg">{i + 1}</span>
                  <span>{l}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">這一頁沒有特別的說明。可以從下方選單去其他頁面看看！</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {key && (
              <button
                onClick={() => {
                  mascotPrefs.replay(key);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="press rounded-full border border-line px-3 py-1 hover:border-accent">
                ▶ 重新播放導覽
              </button>
            )}
            <Link href="/settings#mascot" className="press rounded-full border border-line px-3 py-1 text-muted hover:text-fg">
              小影設定
            </Link>
          </div>
        </div>
      )}
      {hint && !open && (
        <p className="speech pop-in px-3 py-1.5 text-sm [&::before]:hidden" role="status">
          看不懂這頁？點我問小影！
        </p>
      )}
      <button
        onClick={() => {
          setOpen((o) => !o);
          setHint(false);
        }}
        aria-expanded={open}
        aria-label="問小影：這一頁怎麼用"
        className="peek press glass lift flex h-16 w-16 items-end justify-center overflow-hidden rounded-full border-2 border-accent/60 shadow-lg"
      >
        <span aria-hidden>
          <Mascot mood={open ? "happy" : "wave"} size={56} className="translate-y-1" label="" />
        </span>
      </button>
    </div>
  );
}
