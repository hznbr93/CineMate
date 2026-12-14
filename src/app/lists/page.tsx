"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Movie } from "@/lib/types";
import { actions, useStore } from "@/lib/store";
import { MovieTile, TileGrid } from "@/components/MovieTile";
import { MascotMessage } from "@/components/MascotLoading";

type Tab = "watchlist" | "seen" | "notify";

const TABS: { key: Tab; label: string; empty: string }[] = [
  { key: "watchlist", label: "想看", empty: "還沒有想看的片。在推薦卡片上按「＋ 想看」就會出現在這裡。" },
  { key: "seen", label: "看過", empty: "還沒有看過的紀錄。按「看過了」並評分，推薦會越來越準。" },
  { key: "notify", label: "等台灣上映", empty: "還沒有追蹤的海外片。到「海外」頁按「台灣上了通知我」。" },
];

export default function ListsPage() {
  const { state, ready, update } = useStore();
  const [tab, setTab] = useState<Tab>("watchlist");
  const [movies, setMovies] = useState<Record<number, Movie>>({});

  const ids = useMemo(() => {
    if (tab === "watchlist") return state.watchlist;
    if (tab === "notify") return state.notify;
    return [...new Set([...state.seen, ...Object.keys(state.ratings).map(Number)])];
  }, [tab, state.watchlist, state.notify, state.seen, state.ratings]);

  const missing = ids.filter((id) => !movies[id]);
  const missingKey = missing.join(",");

  useEffect(() => {
    if (!missingKey) return;
    let cancelled = false;
    fetch(`/api/movies?ids=${missingKey}`)
      .then((r) => r.json())
      .then((d: { movies: Movie[] }) => {
        if (cancelled) return;
        setMovies((prev) => ({ ...prev, ...Object.fromEntries(d.movies.map((m) => [m.id, m])) }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [missingKey]);

  if (!ready) return <MascotMessage text="小影正在準備中…" loading className="py-20" />;

  const current = TABS.find((t) => t.key === tab)!;
  // 最新加入的排前面
  const list = [...ids].reverse().map((id) => movies[id]).filter(Boolean);
  const count = (t: Tab) => (t === "watchlist" ? state.watchlist.length : t === "notify" ? state.notify.length : new Set([...state.seen, ...Object.keys(state.ratings).map(Number)]).size);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">我的片單</h1>

      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`press rounded-full border px-4 py-1.5 text-sm ${tab === t.key ? "bounce-in btn-glow border-transparent" : "border-line text-muted"}`}
          >
            {t.label}（{count(t.key)}）
          </button>
        ))}
      </div>

      {ids.length === 0 ? (
        <MascotMessage mood="sleep" className="glass rounded-[var(--radius)] p-8" text={current.empty}>
          <Link href="/" className="btn-glow rounded-full px-5 py-2 text-sm">
            去看今晚推薦 →
          </Link>
        </MascotMessage>
      ) : list.length === 0 ? (
        <MascotMessage text="小影正在翻片單…" loading />
      ) : (
        <>
        {list.length < ids.length && <p className="text-sm text-muted" role="status">還有 {ids.length - list.length} 部載入中…</p>}
        <TileGrid>
          {list.map((m, i) => (
            <MovieTile key={m.id} movie={m} priority={i < 2}>
              {tab === "seen" && (
                <p className="text-xs text-accent">{state.ratings[m.id] ? "★".repeat(state.ratings[m.id]) : "看過（未評分）"}</p>
              )}
              <div className="flex flex-wrap gap-1.5 text-xs">
                {tab === "watchlist" && (
                  <>
                    <button onClick={() => update(actions.seen(m.id))} className="rounded-full border border-line px-2.5 py-1">
                      看完了
                    </button>
                    <button onClick={() => update(actions.watchlist(m.id, false))} className="rounded-full border border-line px-2.5 py-1 text-muted">
                      移除
                    </button>
                  </>
                )}
                {tab === "seen" && (
                  <button
                    onClick={() =>
                      update((s) => {
                        const ratings = { ...s.ratings };
                        delete ratings[m.id];
                        return { ...s, seen: s.seen.filter((x) => x !== m.id), ratings };
                      })
                    }
                    className="rounded-full border border-line px-2.5 py-1 text-muted"
                  >
                    移除紀錄
                  </button>
                )}
                {tab === "notify" && (
                  <button onClick={() => update(actions.notify(m.id, false))} className="rounded-full border border-line px-2.5 py-1 text-muted">
                    取消追蹤
                  </button>
                )}
              </div>
            </MovieTile>
          ))}
        </TileGrid>
        </>
      )}
    </div>
  );
}
