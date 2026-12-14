"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Movie, Provider, Recommendation, SearchIntent } from "@/lib/types";
import { GENRES } from "@/lib/genres";
import { THEMES, type Theme } from "@/lib/themes";
import { useStore } from "@/lib/store";
import { MoodSearch } from "@/components/MoodSearch";
import { RecCard } from "@/components/RecCard";
import { MovieTile, TileGrid } from "@/components/MovieTile";
import { MascotMessage } from "@/components/MascotLoading";

const GENRE_EMOJI: Record<number, string> = {
  28: "💥", 12: "🗺️", 16: "🎨", 35: "😂", 80: "🕵️", 99: "🌍", 18: "🎭", 10751: "👨‍👩‍👧", 14: "🧙",
  36: "📜", 27: "👻", 10402: "🎵", 9648: "🔍", 10749: "💕", 878: "🚀", 53: "😱", 10752: "⚔️", 37: "🤠",
};

const LANGS = [
  { v: "", label: "語言不限" },
  { v: "zh,cn", label: "華語" },
  { v: "ja", label: "日本" },
  { v: "ko", label: "韓國" },
  { v: "th", label: "泰國" },
  { v: "en", label: "英語" },
  { v: "fr,es,de,it", label: "歐洲" },
];

const RUNTIMES = [
  { v: "", label: "片長不限" },
  { v: "100", label: "100 分鐘內" },
  { v: "120", label: "2 小時內" },
  { v: "150", label: "2.5 小時內" },
];

const YEAR = new Date().getFullYear();
const ERAS = [
  { v: "", label: "年代不限", min: null, max: null },
  { v: "new", label: "近 3 年", min: YEAR - 3, max: null },
  { v: "2010", label: "2010 年代", min: 2010, max: 2019 },
  { v: "2000", label: "2000 年代", min: 2000, max: 2009 },
  { v: "1990", label: "90 年代", min: 1990, max: 1999 },
  { v: "old", label: "1990 以前", min: null, max: 1989 },
];

const RATINGS = [
  { v: "", label: "評分不限" },
  { v: "7", label: "★ 7 以上" },
  { v: "8", label: "★ 8 以上" },
];

const SORTS = [
  { v: "popularity", label: "🔥 熱門" },
  { v: "rating", label: "⭐ 高評分" },
  { v: "new", label: "🆕 最新" },
];

/** 一排可單選的標籤按鈕 */
function ChipRow({ label, options, value, onChange }: { label: string; options: { v: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-10 shrink-0 pt-1.5 text-xs font-semibold text-muted">{label}</span>
      <div className="-mx-1 flex flex-1 gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-visible">
        {options.map((o) => {
          const on = value === o.v;
          return (
            <button
              key={o.v}
              onClick={() => onChange(o.v)}
              aria-pressed={on}
              className={`press shrink-0 rounded-full px-3 py-1.5 text-sm transition ${
                on ? "btn-glow" : "border border-line bg-surface-2/50 text-muted hover:border-accent hover:text-fg"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** 🎲 從目前結果隨機挑一部，直接打開詳情 */
function RandomPick({ ids }: { ids: number[] }) {
  const router = useRouter();
  const [rolling, setRolling] = useState(false);
  if (!ids.length) return null;
  return (
    <button
      onClick={() => {
        setRolling(true);
        const id = ids[Math.floor(Math.random() * ids.length)];
        setTimeout(() => router.push(`/movie/${id}`), 450);
      }}
      className="press rounded-full border border-accent/50 px-4 py-1.5 text-sm text-accent hover:bg-accent/10"
    >
      <span className={`inline-block ${rolling ? "animate-spin" : ""}`}>🎲</span> 選擇困難？隨機挑一部
    </button>
  );
}

function ThemeCard({ theme, index, onPick }: { theme: Theme; index: number; onPick: () => void }) {
  return (
    <div className="rise" style={{ "--i": index } as React.CSSProperties}>
      <button
        onClick={onPick}
        className="group lift press relative block h-28 w-full overflow-hidden rounded-[var(--radius)] p-4 text-left text-white shadow-lg md:h-32"
        style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.to})` }}
      >
        <span className="absolute -right-2 -bottom-3 text-6xl opacity-30 transition-transform duration-300 group-hover:scale-110 md:text-7xl" aria-hidden>
          {theme.emoji}
        </span>
        <span className="text-2xl" aria-hidden>
          {theme.emoji}
        </span>
        <span className="mt-1 block font-display text-base font-black leading-tight drop-shadow md:text-lg">{theme.title}</span>
        <span className="block text-xs text-white/80">{theme.desc}</span>
      </button>
    </div>
  );
}

export default function SearchPage() {
  const { profile } = useStore();
  const [mode, setMode] = useState<"mood" | "filter">("mood");

  // 情境搜尋（AI 或主題卡）
  const [intent, setIntent] = useState<SearchIntent | null>(null);
  const [themeId, setThemeId] = useState<string | null>(null);
  const [recs, setRecs] = useState<Recommendation[] | null>(null);
  const [trending, setTrending] = useState<Movie[] | null>(null);

  // 片名／條件搜尋
  const [q, setQ] = useState("");
  const [submittedQ, setSubmittedQ] = useState("");
  const [genre, setGenre] = useState("");
  const [lang, setLang] = useState("");
  const [runtime, setRuntime] = useState("");
  const [era, setEra] = useState("");
  const [minRating, setMinRating] = useState("");
  const [sort, setSort] = useState("popularity");
  /** 平台："" 不限、"mine" 我訂閱的平台、或單一平台 id */
  const [platform, setPlatform] = useState("");
  const [providers, setProviders] = useState<Provider[]>([]);
  const [found, setFound] = useState<{ key: string; movies: Movie[] } | null>(null);

  const theme = THEMES.find((t) => t.id === themeId) ?? null;

  useEffect(() => {
    fetch("/api/trending")
      .then((r) => r.json())
      .then((d) => setTrending(d.movies))
      .catch(() => setTrending([]));
    fetch("/api/providers")
      .then((r) => r.json())
      .then((d) => setProviders(d.providers))
      .catch(() => {});
  }, []);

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

  function pickIntent(i: SearchIntent | null, fromTheme: string | null = null) {
    setRecs(null);
    setThemeId(fromTheme);
    setIntent(i);
    if (i) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // 條件一改就重新搜尋；key 不同代表結果還沒回來
  const searchKey = useMemo(() => {
    const e = ERAS.find((x) => x.v === era);
    const p = new URLSearchParams();
    if (submittedQ) p.set("q", submittedQ);
    if (genre) p.set("genre", genre);
    if (lang) p.set("lang", lang);
    if (runtime) p.set("maxRuntime", runtime);
    if (e?.min) p.set("minYear", String(e.min));
    if (e?.max) p.set("maxYear", String(e.max));
    if (minRating) p.set("minRating", minRating);
    const ids = platform === "mine" ? profile.platforms.join(",") : platform;
    if (ids) p.set("providers", ids);
    p.set("sort", sort);
    return p.toString();
  }, [submittedQ, genre, lang, runtime, era, minRating, sort, platform, profile.platforms]);

  useEffect(() => {
    if (mode !== "filter") return;
    let cancelled = false;
    fetch(`/api/search?${searchKey}`)
      .then((r) => r.json())
      .then((d) => !cancelled && setFound({ key: searchKey, movies: d.movies }))
      .catch(() => !cancelled && setFound({ key: searchKey, movies: [] }));
    return () => {
      cancelled = true;
    };
  }, [mode, searchKey]);

  const loading = found?.key !== searchKey;
  const results = found?.movies ?? [];
  const anyFilter = !!(submittedQ || genre || lang || runtime || era || minRating || platform);

  function resetFilters() {
    setQ("");
    setSubmittedQ("");
    setGenre("");
    setLang("");
    setRuntime("");
    setEra("");
    setMinRating("");
    setPlatform("");
    setSort("popularity");
  }

  const tab = (on: boolean) => `rounded-full px-4 py-1.5 text-sm ${on ? "btn-glow" : "text-muted hover:text-fg"}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">找片</h1>
        <p className="mt-1 text-sm text-muted">用一句話、一個主題，或一組條件，找到今晚想看的那部。</p>
      </div>

      <div className="inline-flex rounded-full border border-line p-1" role="tablist">
        <button role="tab" aria-selected={mode === "mood"} className={tab(mode === "mood")} onClick={() => setMode("mood")}>
          ✨ 心情與主題
        </button>
        <button role="tab" aria-selected={mode === "filter"} className={tab(mode === "filter")} onClick={() => setMode("filter")}>
          🔎 片名／條件
        </button>
      </div>

      {mode === "mood" ? (
        <section className="space-y-8">
          <MoodSearch active={intent} onIntent={(i) => pickIntent(i)} />

          {intent ? (
            <>
              {theme && (
                <div
                  className="pop-in flex items-center gap-4 rounded-[var(--radius)] p-5 text-white shadow-lg"
                  style={{ background: `linear-gradient(135deg, ${theme.from}, ${theme.to})` }}
                >
                  <span className="text-5xl" aria-hidden>
                    {theme.emoji}
                  </span>
                  <div>
                    <p className="text-xs text-white/80">主題片單</p>
                    <h2 className="font-display text-2xl font-black">{theme.title}</h2>
                    <p className="text-sm text-white/85">{theme.desc}，依你的口味排序</p>
                  </div>
                </div>
              )}

              {!recs && <MascotMessage text="小影正在找符合的片…" loading />}
              {recs && recs.length === 0 && <MascotMessage mood="sad" text="沒有符合的片，換個說法或主題試試看。" />}
              {recs && recs.length > 0 && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-muted">為你挑了 {recs.length} 部</p>
                    <RandomPick ids={recs.map((r) => r.movie.id)} />
                  </div>
                  <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
                    {recs.map((r, i) => (
                      <RecCard key={r.movie.id} rec={r} index={i} priority={i < 5} onDismiss={(id) => setRecs((l) => l?.filter((x) => x.movie.id !== id) ?? null)} />
                    ))}
                  </div>
                </>
              )}

              <div>
                <h2 className="mb-3 text-sm font-semibold text-muted">換個主題</h2>
                <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
                  {THEMES.filter((t) => t.id !== themeId).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => pickIntent(t.intent, t.id)}
                      className="press shrink-0 rounded-full px-3 py-1.5 text-sm text-white"
                      style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }}
                    >
                      {t.emoji} {t.title}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <h2 className="font-display mb-1 text-xl font-black">🎞️ 主題片單</h2>
                <p className="mb-4 text-sm text-muted">不知道怎麼形容？點一個主題，我們依你的口味挑片。</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {THEMES.map((t, i) => (
                    <ThemeCard key={t.id} theme={t} index={i} onPick={() => pickIntent(t.intent, t.id)} />
                  ))}
                </div>
              </div>

              <div>
                <h2 className="font-display mb-1 text-xl font-black">📈 本週熱門</h2>
                <p className="mb-4 text-sm text-muted">全世界這週最多人在看的電影。</p>
                {!trending && <div className="shimmer h-56 rounded-[var(--radius)]" />}
                {trending && trending.length > 0 && (
                  <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-3">
                    {trending.map((m, i) => (
                      <div key={m.id} className="relative w-32 shrink-0 md:w-36">
                        <span className="absolute -top-2 -left-1 z-10 grid h-7 w-7 place-items-center rounded-full bg-accent text-sm font-black text-bg shadow">
                          {i + 1}
                        </span>
                        <MovieTile movie={m} index={i} priority={i < 3} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      ) : (
        <section className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmittedQ(q.trim());
            }}
            className="flex gap-2"
          >
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="輸入片名，例如：神隱少女、Inception"
              aria-label="片名"
              className="min-w-0 flex-1 rounded-full border border-line bg-surface px-4 py-2.5 outline-none transition focus:border-accent focus:shadow-[0_0_0_4px_rgb(var(--glow)/0.18)]"
            />
            <button className="btn-glow shrink-0 rounded-full px-5">搜尋</button>
          </form>

          <div className="glass space-y-3 rounded-[var(--radius)] p-4">
            <ChipRow
              label="類型"
              value={genre}
              onChange={setGenre}
              options={[{ v: "", label: "全部" }, ...Object.entries(GENRES).map(([id, name]) => ({ v: id, label: `${GENRE_EMOJI[Number(id)] ?? ""} ${name}` }))]}
            />
            <ChipRow label="語言" value={lang} onChange={setLang} options={LANGS} />
            <ChipRow label="年代" value={era} onChange={setEra} options={ERAS} />
            <ChipRow label="片長" value={runtime} onChange={setRuntime} options={RUNTIMES} />
            <ChipRow label="評分" value={minRating} onChange={setMinRating} options={RATINGS} />
            {providers.length > 0 && (
              <ChipRow
                label="平台"
                value={platform}
                onChange={setPlatform}
                options={[
                  { v: "", label: "平台不限" },
                  ...(profile.platforms.length ? [{ v: "mine", label: "⭐ 我訂閱的" }] : []),
                  ...providers.map((x) => ({ v: String(x.id), label: x.name })),
                ]}
              />
            )}
            <ChipRow label="排序" value={sort} onChange={setSort} options={SORTS} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {loading ? "搜尋中…" : anyFilter ? `找到 ${results.length} 部` : `熱門電影 ${results.length} 部，選個條件縮小範圍`}
              {anyFilter && (
                <button onClick={resetFilters} className="ml-3 text-xs underline">
                  清除條件
                </button>
              )}
            </p>
            {!loading && <RandomPick ids={results.map((m) => m.id)} />}
          </div>

          {loading && !found && (
            <TileGrid>
              {Array.from({ length: 12 }, (_, i) => (
                <div key={i} className="shimmer aspect-[2/3] rounded-[var(--radius)]" />
              ))}
            </TileGrid>
          )}
          {!loading && results.length === 0 && <MascotMessage mood="sad" text="找不到符合的電影，放寬一點條件試試看。" />}
          {found && results.length > 0 && (
            <div className={`transition-opacity ${loading ? "opacity-50" : ""}`}>
              <TileGrid>
                {results.map((m, i) => (
                  <MovieTile key={m.id} movie={m} index={i} priority={i < 2} />
                ))}
              </TileGrid>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
