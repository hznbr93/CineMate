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
  /** 已載入的片；null 代表讀不到（TMDB 已沒有這部或暫時錯誤），不再算「載入中」 */
  const [movies, setMovies] = useState<Record<number, Movie | null>>({});
  /** 平台篩選："" 全部、"mine" 我訂閱的平台、或單一平台 id */
  const [platform, setPlatform] = useState("");

  const ids = useMemo(() => {
    if (tab === "watchlist") return state.watchlist;
    if (tab === "notify") return state.notify;
    return [...new Set([...state.seen, ...Object.keys(state.ratings).map(Number)])];
  }, [tab, state.watchlist, state.notify, state.seen, state.ratings]);

  const missing = ids.filter((id) => !(id in movies));
  const missingKey = missing.join(",");

  useEffect(() => {
    if (!missingKey) return;
    let cancelled = false;
    fetch(`/api/movies?ids=${missingKey}`)
      .then((r) => r.json())
      .then((d: { movies: Movie[] }) => {
        if (cancelled) return;
        const got = new Map(d.movies.map((m) => [m.id, m]));
        setMovies((prev) => ({ ...prev, ...Object.fromEntries(missingKey.split(",").map((id) => [id, got.get(Number(id)) ?? null])) }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [missingKey]);

  if (!ready) return <MascotMessage text="小影正在準備中…" loading className="py-20" />;

  const current = TABS.find((t) => t.key === tab)!;
  // 最新加入的排前面
  const all = [...ids].reverse().map((id) => movies[id]).filter((m): m is Movie => !!m);
  const failed = ids.filter((id) => movies[id] === null).length;
  // 篩選選項只列出這個分頁裡有出現的平台
  const present = [...new Map(all.flatMap((m) => m.providers ?? []).map((p) => [p.id, p])).values()];
  const wanted = platform === "mine" ? state.platforms : platform ? [Number(platform)] : null;
  const list = wanted ? all.filter((m) => m.providers?.some((p) => wanted.includes(p.id))) : all;
  const chip = (on: boolean) => `press rounded-full border px-3 py-1 text-xs ${on ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:border-accent"}`;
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
            onClick={() => {
              setTab(t.key);
              setPlatform("");
            }}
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
      ) : all.length === 0 && missing.length > 0 ? (
        <MascotMessage text="小影正在翻片單…" loading />
      ) : (
        <>
        {(present.length > 0 || platform) && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="依平台篩選">
            <span className="text-xs font-semibold text-muted">平台</span>
            <button onClick={() => setPlatform("")} aria-pressed={!platform} className={chip(!platform)}>
              全部
            </button>
            {state.platforms.length > 0 && (
              <button onClick={() => setPlatform("mine")} aria-pressed={platform === "mine"} className={chip(platform === "mine")}>
                ⭐ 我訂閱的
              </button>
            )}
            {present.map((p) => (
              <button key={p.id} onClick={() => setPlatform(String(p.id))} aria-pressed={platform === String(p.id)} className={chip(platform === String(p.id))}>
                {p.name}
              </button>
            ))}
          </div>
        )}
        {missing.length > 0 && <p className="text-sm text-muted" role="status">還有 {missing.length} 部載入中…</p>}
        {failed > 0 && <p className="text-xs text-muted">有 {failed} 部暫時讀不到電影資料。</p>}
        {list.length === 0 && platform && <MascotMessage mood="sleep" text="這個平台上沒有片單裡的片。" />}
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
