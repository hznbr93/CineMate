"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { SearchIntent } from "@/lib/types";

const EXAMPLES = ["爽的", "星爺演的喜劇", "像全面啟動但不要太燒腦", "想看輕鬆的，兩小時內", "下雨天想看溫暖的日本動畫", "燒腦的科幻片", "跟癌症有關的電影", "跟另一半看的浪漫喜劇", "不要恐怖的韓國片", "泰國恐怖片", "90 年代的經典港片"];
const RECENT_KEY = "cinemate:recent-searches";

function loadRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
  } catch {
    return [];
  }
}

/** AI 情境搜尋：用一句話描述想看的片 */
export function MoodSearch({ active, onIntent }: { active: SearchIntent | null; onIntent: (i: SearchIntent | null) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  // 看不懂的句子：不套用條件，直接說明，避免推薦沒變卻寫「符合」
  const [unknown, setUnknown] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  // localStorage 只能在瀏覽器讀，掛載後再載入
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setRecent(loadRecent()), []);

  function remember(q: string) {
    const next = [q, ...recent.filter((x) => x !== q)].slice(0, 6);
    setRecent(next);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  }

  function clearRecent() {
    setRecent([]);
    localStorage.removeItem(RECENT_KEY);
  }

  async function submit(q: string) {
    if (busy || !q.trim()) return;
    remember(q.trim());
    setBusy(true);
    setError(false);
    setUnknown(null);
    try {
      const res = await fetch("/api/intent", {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error();
      setUnknown(data.intent.unknown ? q.trim() : null);
      if (!data.intent.unknown) onIntent(data.intent);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="glass mb-6 rounded-[var(--radius)] p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
        className="flex gap-2"
      >
        <label htmlFor="mood" className="sr-only">
          用一句話描述想看的電影
        </label>
        <input
          id="mood"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="輸入片名、人物或心情，例如：爽的"
          className="min-w-0 flex-1 rounded-full border border-line bg-bg/70 px-4 py-2.5 text-sm outline-none transition focus:border-accent focus:shadow-[0_0_0_4px_rgb(var(--glow)/0.18)]"
        />
        <button disabled={busy} className="btn-glow shrink-0 rounded-full px-5 text-sm">
          {busy ? <span className="inline-block animate-pulse">理解中…</span> : "✨ AI 找片"}
        </button>
      </form>

      {error && <p role="alert" className="mt-3 text-sm">暫時無法搜尋，請稍後再試。</p>}
      {unknown && (
        <p role="status" className="mt-3 text-sm">
          小影看不懂「{unknown}」，所以推薦沒有改變。試試題材（癌症、喪屍、時空旅行）、類型、國家或年代；也可以輸入《片名》、星爺或爽片，或到找片頁的
          <Link href="/search" className="text-accent underline underline-offset-2">
            片名／條件
          </Link>
          。
        </p>
      )}

      {active ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">系統理解：</span>
          <span className="bounce-in rounded-full bg-accent/15 px-3 py-1 text-accent ring-1 ring-accent/40">{active.summary}</span>
          <button
            onClick={() => {
              setText("");
              onIntent(null);
            }}
            className="text-xs text-muted underline"
          >
            清除
          </button>
        </div>
      ) : (
        <>
        {recent.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">🕘 最近搜尋</span>
            {recent.map((r) => (
              <button
                key={r}
                onClick={() => {
                  setText(r);
                  submit(r);
                }}
                className="press rounded-full bg-accent/10 px-3 py-1 text-xs text-accent ring-1 ring-accent/30 hover:bg-accent/20"
              >
                {r}
              </button>
            ))}
            <button onClick={clearRecent} className="text-xs text-muted underline">
              清除紀錄
            </button>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">💡 試試看</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => {
                setText(ex);
                submit(ex);
              }}
              className="press rounded-full border border-line bg-surface-2/60 px-3 py-1 text-xs text-muted hover:-translate-y-0.5 hover:border-accent hover:text-fg"
            >
              {ex}
            </button>
          ))}
        </div>
        </>
      )}
    </div>
  );
}
