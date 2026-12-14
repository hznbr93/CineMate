"use client";
import { useState } from "react";
import type { SearchIntent } from "@/lib/types";

const EXAMPLES = ["想看輕鬆的，兩小時內", "下雨天想看溫暖的日本動畫", "燒腦的科幻片", "跟另一半看的浪漫喜劇"];

/** AI 情境搜尋：用一句話描述想看的片 */
export function MoodSearch({ active, onIntent }: { active: SearchIntent | null; onIntent: (i: SearchIntent | null) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState<string | null>(null);

  async function submit(q: string) {
    if (!q.trim()) return;
    setBusy(true);
    const res = await fetch("/api/intent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: q }),
    });
    const data = await res.json();
    setBusy(false);
    setSource(data.source);
    onIntent(data.intent);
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
          placeholder="說說想看什麼，例如：輕鬆的、兩小時內"
          className="min-w-0 flex-1 rounded-full border border-line bg-bg/70 px-4 py-2.5 text-sm outline-none transition focus:border-accent focus:shadow-[0_0_0_4px_rgb(var(--glow)/0.18)]"
        />
        <button disabled={busy} className="btn-glow shrink-0 rounded-full px-5 text-sm">
          {busy ? <span className="inline-block animate-pulse">理解中…</span> : "✨ AI 找片"}
        </button>
      </form>

      {active ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">目前條件：</span>
          <span className="bounce-in rounded-full bg-accent/15 px-3 py-1 text-accent ring-1 ring-accent/40">{active.summary}</span>
          {source === "rules" && <span className="text-xs text-muted">（未設定 AI 金鑰，使用關鍵字解析）</span>}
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
        <div className="mt-3 flex flex-wrap gap-2">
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
      )}
    </div>
  );
}
