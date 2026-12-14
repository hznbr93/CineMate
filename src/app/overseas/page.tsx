"use client";
import { useEffect, useState } from "react";
import type { Recommendation } from "@/lib/types";
import { COUNTRY_NAMES } from "@/lib/genres";
import { actions, useStore } from "@/lib/store";
import { RecCard } from "@/components/RecCard";

const COUNTRIES = ["US", "JP", "KR", "GB"] as const;

export default function OverseasPage() {
  const { state, ready, profile, update } = useStore();
  const [items, setItems] = useState<Recommendation[] | null>(null);
  const [demo, setDemo] = useState(false);
  const [country, setCountry] = useState<string>("ALL");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    fetch("/api/radar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "overseas", profile }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setItems(d.items);
        setDemo(d.demo);
      })
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const shown = items?.filter((r) => country === "ALL" || r.movie.foreignRelease?.country === country);
  const chip = (on: boolean) => `press rounded-full border px-4 py-1.5 text-sm ${on ? "bounce-in btn-glow border-transparent" : "border-line text-muted"}`;

  return (
    <div className="space-y-6">
      <section>
        <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">海外好片雷達</h1>
        <p className="mt-1 text-muted">近一年在美國、日本、韓國、英國上映且口碑好，但台灣還沒上映、也還沒上串流的片。</p>
        {demo && <p className="mt-2 text-xs text-muted">示範模式：上映日期與台灣上映狀態為示範資料。</p>}
      </section>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="國家">
        <button role="tab" aria-selected={country === "ALL"} onClick={() => setCountry("ALL")} className={chip(country === "ALL")}>
          全部
        </button>
        {COUNTRIES.map((c) => (
          <button key={c} role="tab" aria-selected={country === c} onClick={() => setCountry(c)} className={chip(country === c)}>
            {COUNTRY_NAMES[c]}
          </button>
        ))}
      </div>

      {!items && <p className="py-10 text-center text-muted">正在搜尋海外好片…</p>}
      {shown && shown.length === 0 && <p className="py-10 text-center text-muted">這個國家近一年的好片都已經在台灣上映或上架串流了，可以到「院線」或「今晚」找找看。</p>}

      <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
        {shown?.map((rec, i) => {
          const fr = rec.movie.foreignRelease;
          const on = state.notify.includes(rec.movie.id);
          return (
            <RecCard
              key={rec.movie.id}
              rec={rec}
              priority={i < 5}
              onDismiss={(id) => setItems((l) => l?.filter((r) => r.movie.id !== id) ?? null)}
              extra={
                <div className="space-y-2">
                  {fr && (
                    <p className="text-xs text-muted">
                      {COUNTRY_NAMES[fr.country] ?? fr.country}上映：{fr.date || "日期未定"}
                      <br />
                      {fr.twDate ? `台灣預計 ${fr.twDate} 上映` : "台灣尚未上映"}
                    </p>
                  )}
                  <button
                    onClick={() => update(actions.notify(rec.movie.id, !on))}
                    aria-pressed={on}
                    className={`w-full rounded-full border px-3 py-1.5 text-xs ${on ? "bounce-in btn-glow border-transparent" : "border-accent text-accent"}`}
                  >
                    {on ? "🔔 已追蹤，台灣上映會通知你" : "🔔 台灣上了通知我"}
                  </button>
                </div>
              }
            />
          );
        })}
      </div>
      <p className="text-xs text-muted">「通知我」目前會把片加進「片單 → 等台灣上映」，上映提醒將在之後版本推出。</p>
    </div>
  );
}
