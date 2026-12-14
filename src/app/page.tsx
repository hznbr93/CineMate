"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Recommendation, SearchIntent } from "@/lib/types";
import { useStore } from "@/lib/store";
import { RecCard } from "@/components/RecCard";
import { MoodSearch } from "@/components/MoodSearch";
import { SkeletonCards } from "@/components/Skeleton";
import { MascotMessage } from "@/components/MascotLoading";
import { Mascot } from "@/components/Mascot";
import { WatchCheck } from "@/components/WatchCheck";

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

  // 只在換批次或情境時重新推薦；回饋造成的 profile 變動不立即重抓（避免卡片跳動），
  // 但每次重抓都要用最新的口味資料，所以用 ref 取得目前的 profile
  const profileRef = useRef(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    if (!ready || !state.onboarded) return;
    let cancelled = false;
    fetch("/api/recommend", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ profile: profileRef.current, intent, batch }),
    })
      .then((r) => r.json())
      .then((d) => d.items as Recommendation[])
      .then((list) => !cancelled && setItems(list))
      .catch(() => !cancelled && setItems([]))
      .finally(() => !cancelled && setLoadedKey(requestKey));
    return () => {
      cancelled = true;
    };
  }, [ready, state.onboarded, batch, intent, requestKey]);

  if (!ready || !state.onboarded) return <MascotMessage text="小影正在準備中…" loading className="py-20" />;

  const hour = new Date().getHours();
  const greeting = hour < 5 ? "夜深了" : hour < 11 ? "早安" : hour < 18 ? "午安" : "晚安";

  return (
    <div>
      <section className="glass spotlight relative mb-6 overflow-hidden rounded-[calc(var(--radius)*1.5)] px-5 py-7 md:px-8 md:py-10">
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-2 md:right-8 md:gap-4">
          <span className="float hidden text-3xl md:inline">🎬</span>
          <span className="float hidden text-3xl md:inline" style={{ animationDelay: "-3s" }}>✨</span>
          <Mascot mood={hour >= 18 || hour < 5 ? "cheer" : "wave"} size={110} className="hidden sm:block" label="" />
          <Mascot mood={hour >= 18 || hour < 5 ? "cheer" : "wave"} size={64} className="opacity-90 sm:hidden" label="" />
        </div>
        <p className="text-sm text-muted">{greeting}！小影問你：今天想看什麼？</p>
        <h1 className="font-display mt-2 text-4xl font-black tracking-tight md:text-5xl">
          今晚推薦 <span className="text-gradient">5 部</span>
        </h1>
        <p className="mt-3 max-w-xl text-sm text-muted md:text-base">依你的口味和訂閱的平台挑選，每部都告訴你為什麼適合你。</p>
      </section>

      <WatchCheck />

      <MoodSearch
        active={intent}
        onIntent={(i) => {
          setIntent(i);
          setBatch(0);
        }}
      />

      {loading && !items && <SkeletonCards />}
      {items && items.length === 0 && (
        <MascotMessage mood="sad" className="glass rounded-[var(--radius)] p-6" text="小影找不到符合條件的片…試試換個說法，或到「設定」放寬平台條件。" />
      )}

      <div className={`grid gap-4 transition-opacity duration-300 md:grid-cols-3 lg:grid-cols-5 ${loading ? "pointer-events-none opacity-40" : ""}`}>
        {items?.map((rec, i) => (
          <RecCard key={rec.movie.id} rec={rec} index={i} priority={i < 5} onDismiss={(id) => setItems((l) => l?.filter((r) => r.movie.id !== id) ?? null)} />
        ))}
      </div>

      <div className="mt-8 flex justify-center">
        <button onClick={() => setBatch((b) => b + 1)} disabled={loading} className="btn-glow group rounded-full px-7 py-3">
          <span aria-hidden className={`mr-1.5 inline-block transition-transform duration-500 group-hover:rotate-180 ${loading ? "animate-spin" : ""}`}>↻</span>
          換一批
        </button>
      </div>
    </div>
  );
}
