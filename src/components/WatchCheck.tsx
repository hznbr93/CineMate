"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { actions, useStore } from "@/lib/store";
import { isFromEarlier } from "@/lib/watch-check";
import type { UserState } from "@/lib/types";
import { Stars } from "./Stars";
import { Mascot } from "./Mascot";

/**
 * 首頁的「上次的《X》看完了嗎？」：看完的人通常不會主動回來評分，所以下次回來時直接問，一鍵評分。
 * 只在客戶端、使用者資料載入後才會顯示（首頁在 ready 之前不渲染這個元件）。
 */
export function WatchCheck() {
  const { state, update } = useStore();
  const w = state.watching;
  // 評分後先顯示一下謝謝，再收起來
  const [thanks, setThanks] = useState<string | null>(null);
  useEffect(() => {
    if (!thanks) return;
    const t = setTimeout(() => setThanks(null), 4000);
    return () => clearTimeout(t);
  }, [thanks]);

  if (thanks) {
    return (
      <div role="status" className="glass pop-in mb-6 flex items-center gap-3 rounded-[var(--radius)] p-4">
        <Mascot mood="happy" size={48} label="" />
        <p className="text-sm">{thanks}</p>
      </div>
    );
  }
  if (!w || state.seen.includes(w.id) || String(w.id) in state.ratings || !isFromEarlier(w.at)) return null;

  const done = (fn: (s: UserState) => UserState, message: string | null) => {
    update((s) => ({ ...fn(s), watching: null }));
    if (message) setThanks(message);
  };

  return (
    <section aria-label="上次看的片" className="glass pop-in mb-6 flex gap-4 rounded-[var(--radius)] p-4">
      <Link href={`/movie/${w.id}`} className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-2">
        {w.poster ? <Image src={w.poster} alt="" fill sizes="64px" className="object-cover" /> : <span className="flex h-full items-center justify-center text-2xl">🎬</span>}
      </Link>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-bold">
          上次的《
          <Link href={`/movie/${w.id}`} className="hover:text-accent">
            {w.title}
          </Link>
          》看完了嗎？
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm text-muted">看完了，給幾顆星：</span>
          <Stars value={0} onChange={(v) => done(actions.rate(w.id, v), `謝謝！小影記下你給《${w.title}》${v} 顆星，下次推薦會更準。`)} />
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <button onClick={() => done(actions.watchlist(w.id, true), `《${w.title}》留在「想看」片單，有空再看。`)} className="press rounded-full border border-line px-3 py-1">
            還沒看，留在想看
          </button>
          <button onClick={() => done(actions.notInterested(w.id), null)} className="press rounded-full border border-line px-3 py-1 text-muted">
            沒興趣了
          </button>
          <button onClick={() => done((s) => s, null)} className="press rounded-full px-3 py-1 text-muted underline-offset-2 hover:underline">
            不用問了
          </button>
        </div>
      </div>
    </section>
  );
}
