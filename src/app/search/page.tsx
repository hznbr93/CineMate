"use client";
import { useEffect, useState } from "react";
import type { Movie, Recommendation, SearchIntent } from "@/lib/types";
import { GENRES } from "@/lib/genres";
import { useStore } from "@/lib/store";
import { MoodSearch } from "@/components/MoodSearch";
import { RecCard } from "@/components/RecCard";
import { MovieTile, TileGrid } from "@/components/MovieTile";

const RUNTIMES = [
  { v: "", label: "片長不限" },
  { v: "100", label: "100 分鐘內" },
  { v: "120", label: "2 小時內" },
  { v: "150", label: "2.5 小時內" },
];

const ERAS = [
  { v: "", label: "年代不限", min: null, max: null },
  { v: "new", label: "近 3 年", min: new Date().getFullYear() - 3, max: null },
  { v: "2010", label: "2010 年代", min: 2010, max: 2019 },
  { v: "2000", label: "2000 年代", min: 2000, max: 2009 },
  { v: "1990", label: "90 年代", min: 1990, max: 1999 },
  { v: "old", label: "1990 以前", min: null, max: 1989 },
];

export default function SearchPage() {
  const { profile } = useStore();
  const [mode, setMode] = useState<"mood" | "filter">("mood");

  // 情境搜尋
  const [intent, setIntent] = useState<SearchIntent | null>(null);
  const [recs, setRecs] = useState<Recommendation[] | null>(null);

  // 片名／條件搜尋
  const [q, setQ] = useState("");
  const [genre, setGenre] = useState("");
  const [runtime, setRuntime] = useState("");
  const [era, setEra] = useState("");
  const [results, setResults] = useState<Movie[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!intent) return;
    let cancelled = false;
    fetch("/api/recommend", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ profile, intent, count: 10 }),
    })
      .then((r) => r.json())
      .then((d) => !cancelled && setRecs(d.items))
      .catch(() => !cancelled && setRecs([]));
    return () => {
      cancelled = true;
    };
    // 只在情境改變時搜尋
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

  async function runSearch(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    const e2 = ERAS.find((x) => x.v === era);
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (genre) p.set("genre", genre);
    if (runtime) p.set("maxRuntime", runtime);
    if (e2?.min) p.set("minYear", String(e2.min));
    if (e2?.max) p.set("maxYear", String(e2.max));
    try {
      const res = await fetch(`/api/search?${p}`);
      setResults((await res.json()).movies);
    } catch {
      setResults([]);
    } finally {
      setBusy(false);
    }
  }

  const tab = (on: boolean) => `rounded-full px-4 py-1.5 text-sm ${on ? "bg-accent text-accent-fg" : "text-muted hover:text-fg"}`;
  const select = "rounded-[var(--radius)] border border-line bg-surface px-3 py-2 text-sm";

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-bold">找片</h1>

      <div className="inline-flex rounded-full border border-line p-1" role="tablist">
        <button role="tab" aria-selected={mode === "mood"} className={tab(mode === "mood")} onClick={() => setMode("mood")}>
          ✨ 說說你的心情
        </button>
        <button role="tab" aria-selected={mode === "filter"} className={tab(mode === "filter")} onClick={() => setMode("filter")}>
          片名／條件
        </button>
      </div>

      {mode === "mood" ? (
        <section className="space-y-6">
          <MoodSearch
            active={intent}
            onIntent={(i) => {
              setRecs(null);
              setIntent(i);
            }}
          />
          {intent && !recs && <p className="py-10 text-center text-muted">正在找符合的片…</p>}
          {recs && recs.length === 0 && <p className="py-10 text-center text-muted">沒有符合的片，換個說法試試看。</p>}
          {recs && recs.length > 0 && (
            <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
              {recs.map((r, i) => (
                <RecCard key={r.movie.id} rec={r} priority={i < 5} onDismiss={(id) => setRecs((l) => l?.filter((x) => x.movie.id !== id) ?? null)} />
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-6">
          <form onSubmit={runSearch} className="flex flex-wrap gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="輸入片名，例如：神隱少女、Inception"
              aria-label="片名"
              className="min-w-0 flex-1 basis-64 rounded-[var(--radius)] border border-line bg-surface px-4 py-2"
            />
            <select value={genre} onChange={(e) => setGenre(e.target.value)} className={select} aria-label="類型">
              <option value="">類型不限</option>
              {Object.entries(GENRES).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <select value={runtime} onChange={(e) => setRuntime(e.target.value)} className={select} aria-label="片長">
              {RUNTIMES.map((r) => (
                <option key={r.v} value={r.v}>
                  {r.label}
                </option>
              ))}
            </select>
            <select value={era} onChange={(e) => setEra(e.target.value)} className={select} aria-label="年代">
              {ERAS.map((r) => (
                <option key={r.v} value={r.v}>
                  {r.label}
                </option>
              ))}
            </select>
            <button disabled={busy} className="rounded-[var(--radius)] bg-accent px-5 py-2 font-bold text-accent-fg">
              {busy ? "搜尋中…" : "搜尋"}
            </button>
          </form>

          {results && results.length === 0 && <p className="py-10 text-center text-muted">找不到符合的電影。</p>}
          {results && results.length > 0 && (
            <>
              <p className="text-sm text-muted">找到 {results.length} 部</p>
              <TileGrid>
                {results.map((m, i) => (
                  <MovieTile key={m.id} movie={m} priority={i < 2} />
                ))}
              </TileGrid>
            </>
          )}
        </section>
      )}
    </div>
  );
}
