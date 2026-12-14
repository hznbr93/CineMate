"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Mascot } from "./Mascot";
import { GUIDES, guideKey } from "@/lib/guide";
import { mascotPrefs, useMascotPrefs } from "@/lib/mascot-prefs";

/** 逐字顯示；使用者偏好減少動態時直接顯示全文。換句子時用 key 重新掛載 */
function useTypewriter(text: string) {
  const [n, setN] = useState(() => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? text.length : 0));
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x >= text.length ? (clearInterval(t), x) : x + 1)), 28);
    return () => clearInterval(t);
  }, [text]);
  return { shown: text.slice(0, n), done: n >= text.length, finish: () => setN(text.length) };
}

/**
 * 頁首的小影導覽：第一次進到某一頁時出現，逐句說明這頁怎麼用。
 * 看完或按「略過」後就不再自動出現（右下角的小影可以再叫出來）。
 */
export function MascotTip() {
  const path = usePathname();
  const key = guideKey(path);
  const prefs = useMascotPrefs();
  const show = !!key && !prefs.hidden && !prefs.seen.includes(key) && !prefs.seen.includes("*");
  if (!show) return null;
  return <TipView key={key} guideId={key} />;
}

function TipView({ guideId }: { guideId: string }) {
  const g = GUIDES[guideId];
  const [i, setI] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [done, setDone] = useState(false);
  const last = i === g.lines.length - 1;
  const [skip, setSkip] = useState(0);

  const close = () => {
    setLeaving(true);
    setTimeout(() => mascotPrefs.markSeen(guideId), 250);
  };
  const next = () => {
    if (!done) return setSkip((s) => s + 1);
    if (last) close();
    else {
      setDone(false);
      setI(i + 1);
    }
  };

  return (
    <section
      aria-label={`小影的導覽：${g.title}`}
      className={`mb-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5 ${leaving ? "fly-fade" : "pop-in"}`}
    >
      <button onClick={next} className="shrink-0 self-start sm:self-center" aria-label="下一句">
        <Mascot mood={last && done ? "happy" : g.mood} size={84} />
      </button>
      <div className="speech speech-up w-full flex-1 p-4 sm:p-5">
        <p className="mb-1 flex items-center justify-between text-xs text-muted">
          <span>
            <b className="text-accent">小影</b>的導覽 · {g.title}
          </span>
          <span aria-hidden>
            {i + 1} / {g.lines.length}
          </span>
        </p>
        <Typed key={i} text={g.lines[i]} skip={skip} onDone={() => setDone(true)} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="mr-auto flex gap-1" aria-hidden>
            {g.lines.map((_, k) => (
              <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? "w-5 bg-accent" : "w-1.5 bg-line"}`} />
            ))}
          </span>
          <button onClick={close} className="press rounded-full px-3 py-1 text-xs text-muted hover:text-fg">
            略過
          </button>
          {i > 0 && (
            <button
              onClick={() => {
                setDone(false);
                setI(i - 1);
              }}
              className="press rounded-full border border-line px-3 py-1 text-sm">
              上一句
            </button>
          )}
          <button onClick={next} className="btn-glow rounded-full px-4 py-1 text-sm font-bold">
            {last ? "知道了！" : "下一句 ›"}
          </button>
        </div>
      </div>
    </section>
  );
}

/** 一句話逐字出現；skip 增加時直接顯示全文 */
function Typed({ text, skip, onDone }: { text: string; skip: number; onDone: () => void }) {
  const { shown, done, finish } = useTypewriter(text);
  const [lastSkip, setLastSkip] = useState(skip);
  if (skip !== lastSkip) {
    setLastSkip(skip);
    finish();
  }
  useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);
  return (
    <p className={`min-h-[3em] text-base leading-relaxed ${done ? "" : "caret"}`} aria-live="polite">
      <span className="sr-only">{text}</span>
      <span aria-hidden>{shown}</span>
    </p>
  );
}
