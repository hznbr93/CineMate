"use client";
import Link from "next/link";
import { useState } from "react";
import type { Recommendation } from "@/lib/types";
import { actions, useStore } from "@/lib/store";
import { Poster } from "./Poster";
import { MovieMeta, ProviderChips } from "./MovieMeta";
import { Stars } from "./Stars";

/**
 * 推薦卡的格線：手機一欄、平板三欄、桌機五欄。
 * 用 grid-cols-1（minmax(0, 1fr)）讓欄寬跟著畫面縮，不會被長片名或不換行的文字撐出畫面。
 */
export function RecGrid({ children, className = "", ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5 ${className}`} {...rest}>
      {children}
    </div>
  );
}

export function RecCard({
  rec,
  onDismiss,
  extra,
  priority = false,
  index = 0,
}: {
  rec: Recommendation;
  onDismiss?: (id: number) => void;
  extra?: React.ReactNode;
  priority?: boolean;
  /** 第幾張卡，用來錯開進場動畫 */
  index?: number;
}) {
  const { state, update } = useStore();
  const [rating, setRating] = useState(false);
  const m = rec.movie;
  const inList = state.watchlist.includes(m.id);

  const dismiss = (fn: (id: number) => Parameters<typeof update>[0]) => {
    update(fn(m.id));
    onDismiss?.(m.id);
  };

  return (
    <div className="rise" style={{ "--i": index } as React.CSSProperties}>
    <article className="glass lift flex h-full gap-4 rounded-[var(--radius)] p-3 md:flex-col md:p-4">
      <Link href={`/movie/${m.id}`} className="w-24 shrink-0 min-[400px]:w-28 md:w-full">
        <Poster movie={m} priority={priority} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/movie/${m.id}`} className="font-display text-lg font-bold leading-snug hover:text-accent">
            {m.title}
          </Link>
          <span className="badge-match shrink-0 rounded-full px-2 py-0.5 text-xs font-bold" title="預估喜好分數">
            {rec.match}%
          </span>
        </div>
        <p className="text-sm leading-relaxed">
          <span aria-hidden className="mr-1 text-accent">✦</span>
          {rec.reason}
        </p>
        <MovieMeta movie={m} />
        <ProviderChips movie={m} />
        {rec.offPlatform && !!m.providers?.length && (
          <p className="text-xs text-amber-400" title="你訂閱的平台上符合條件的片已經推薦完了，這部在其他平台或院線">
            ⓘ 不在你訂閱的平台上
          </p>
        )}
        {extra}

        {rating ? (
          <div className="mt-auto flex items-center gap-2">
            <Stars
              value={state.ratings[m.id] ?? 0}
              onChange={(v) => {
                update(actions.rate(m.id, v));
                setRating(false);
                onDismiss?.(m.id);
              }}
            />
            <button onClick={() => setRating(false)} className="text-xs text-muted">
              取消
            </button>
          </div>
        ) : (
          <div className="mt-auto flex flex-wrap gap-1.5 pt-1 text-xs">
            <button onClick={() => update(actions.watchlist(m.id, !inList))} className={`press rounded-full border px-2.5 py-1 ${inList ? "bounce-in border-accent bg-accent/15 text-accent" : "border-line hover:border-accent"}`}>
              {inList ? "✓ 想看" : "＋ 想看"}
            </button>
            <button onClick={() => setRating(true)} className="press rounded-full border border-line px-2.5 py-1 hover:border-accent">
              看過了
            </button>
            <button onClick={() => dismiss(actions.notInterested)} className="press rounded-full border border-line px-2.5 py-1 text-muted hover:text-fg">
              不感興趣
            </button>
            <button onClick={() => dismiss(actions.dislike)} className="press rounded-full border border-line px-2.5 py-1 text-muted hover:text-fg" title="這個推薦理由不對，少推類似的">
              理由不對
            </button>
          </div>
        )}
      </div>
    </article>
    </div>
  );
}
