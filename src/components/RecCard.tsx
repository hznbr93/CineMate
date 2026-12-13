"use client";
import Link from "next/link";
import { useState } from "react";
import type { Recommendation } from "@/lib/types";
import { actions, useStore } from "@/lib/store";
import { Poster } from "./Poster";
import { MovieMeta, ProviderChips } from "./MovieMeta";
import { Stars } from "./Stars";

export function RecCard({ rec, onDismiss, extra, priority = false }: { rec: Recommendation; onDismiss?: (id: number) => void; extra?: React.ReactNode; priority?: boolean }) {
  const { state, update } = useStore();
  const [rating, setRating] = useState(false);
  const m = rec.movie;
  const inList = state.watchlist.includes(m.id);

  const dismiss = (fn: (id: number) => Parameters<typeof update>[0]) => {
    update(fn(m.id));
    onDismiss?.(m.id);
  };

  return (
    <article className="flex gap-4 rounded-[var(--radius)] border border-line bg-surface p-3 md:flex-col md:p-4">
      <Link href={`/movie/${m.id}`} className="w-28 shrink-0 md:w-full">
        <Poster movie={m} priority={priority} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/movie/${m.id}`} className="font-display text-lg font-bold leading-snug hover:text-accent">
            {m.title}
          </Link>
          <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-fg" title="預估喜好分數">
            {rec.match}%
          </span>
        </div>
        <p className="text-sm leading-relaxed">{rec.reason}</p>
        <MovieMeta movie={m} />
        <ProviderChips movie={m} />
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
            <button onClick={() => update(actions.watchlist(m.id, !inList))} className={`rounded-full border px-2.5 py-1 ${inList ? "border-accent text-accent" : "border-line"}`}>
              {inList ? "✓ 想看" : "＋ 想看"}
            </button>
            <button onClick={() => setRating(true)} className="rounded-full border border-line px-2.5 py-1">
              看過了
            </button>
            <button onClick={() => dismiss(actions.notInterested)} className="rounded-full border border-line px-2.5 py-1 text-muted">
              不感興趣
            </button>
            <button onClick={() => dismiss(actions.dislike)} className="rounded-full border border-line px-2.5 py-1 text-muted" title="這個推薦理由不對，少推類似的">
              理由不對
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
