"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Recommendation, SearchIntent } from "@/lib/types";
import { useStore } from "@/lib/store";
import { RecCard } from "@/components/RecCard";
import { MoodSearch } from "@/components/MoodSearch";

export default function Home() {
  const router = useRouter();
  const { state, ready, profile } = useStore();
  const [items, setItems] = useState<Recommendation[] | null>(null);
  const [batch, setBatch] = useState(0);
  const [intent, setIntent] = useState<SearchIntent | null>(null);
  // 目前要求的批次 vs 已載入的批次；兩者不同就代表正在載入
  const requestKey = `${batch}|${JSON.stringify(intent)}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (ready && !state.onboarded) router.replace("/onboarding");
  }, [ready, state.onboarded, router]);

  const load = useCallback(
    async (b: number, i: SearchIntent | null) => {
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ profile, intent: i, batch: b }),
      });
      return (await res.json()).items as Recommendation[];
    },
    // 只在換批次或情境時重新推薦；回饋造成的 profile 變動不立即重抓，避免卡片跳動
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!ready || !state.onboarded) return;
    let cancelled = false;
    load(batch, intent)
      .then((list) => !cancelled && setItems(list))
      .catch(() => !cancelled && setItems([]))
      .finally(() => !cancelled && setLoadedKey(requestKey));
    return () => {
      cancelled = true;
    };
  }, [ready, state.onboarded, batch, intent, load, requestKey]);

  if (!ready || !state.onboarded) return <p className="py-20 text-center text-muted">載入中…</p>;

  const hour = new Date().getHours();
  const greeting = hour < 11 ? "早安" : hour < 18 ? "午安" : "晚安";

  return (
    <div>
      <section className="mb-6">
        <p className="text-sm text-muted">{greeting}，今天想看什麼？</p>
        <h1 className="font-display neon-text mt-1 text-3xl font-bold">今晚推薦 5 部</h1>
      </section>

      <MoodSearch
        active={intent}
        onIntent={(i) => {
          setIntent(i);
          setBatch(0);
        }}
      />

      {loading && !items && <p className="py-16 text-center text-muted">正在為你挑片…</p>}
      {items && items.length === 0 && (
        <p className="rounded-[var(--radius)] border border-line bg-surface p-6 text-center text-muted">
          沒有找到符合條件的片。試試換個說法，或到「設定」放寬平台條件。
        </p>
      )}

      <div className={`grid gap-4 md:grid-cols-3 lg:grid-cols-5 ${loading ? "opacity-50" : ""}`}>
        {items?.map((rec) => (
          <RecCard key={rec.movie.id} rec={rec} onDismiss={(id) => setItems((l) => l?.filter((r) => r.movie.id !== id) ?? null)} />
        ))}
      </div>

      <div className="mt-8 flex justify-center">
        <button onClick={() => setBatch((b) => b + 1)} disabled={loading} className="rounded-full border border-accent px-6 py-2.5 text-accent hover:bg-accent hover:text-accent-fg">
          ↻ 換一批
        </button>
      </div>
    </div>
  );
}
