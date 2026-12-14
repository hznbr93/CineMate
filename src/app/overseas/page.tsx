"use client";
import { useEffect, useState } from "react";
import type { Recommendation } from "@/lib/types";
import { COUNTRY_NAMES } from "@/lib/genres";
import { actions, useStore } from "@/lib/store";
import { RecCard } from "@/components/RecCard";
import { MascotMessage } from "@/components/MascotLoading";

const COUNTRIES = ["US", "JP", "KR", "GB", "TH"] as const;

function twNote(twDate?: string | null) {
  const today = new Date().toISOString().slice(0, 10);
  if (!twDate) return "台灣串流、租借都看不到";
  return twDate > today ? `台灣預計 ${twDate} 上映` : "台灣串流、租借都看不到";
}

export default function OverseasPage() {
  const { state, ready, profile, update } = useStore();
  const [items, setItems] = useState<Recommendation[] | null>(null);
  const [demo, setDemo] = useState(false);
  const [country, setCountry] = useState<string>("ALL");
  const [notice, setNotice] = useState<string | null>(null);

  // 回報「台灣看得到」：存進伺服器，之後所有人的雷達都不再列出；本機先移除
  const report = (id: number, title: string) => {
    setItems((l) => l?.filter((r) => r.movie.id !== id) ?? null);
    fetch("/api/radar/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) })
      .then((r) => setNotice(r.ok ? `已回報《${title}》台灣看得到，謝謝！之後不會再列出。` : `已從這次的清單移除《${title}》。`))
      .catch(() => setNotice(`已從這次的清單移除《${title}》。`));
  };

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

  // 依海外上映日期由新到舊排序，再依年份分組
  const dateOf = (r: Recommendation) => r.movie.foreignRelease?.date || r.movie.releaseDate || "";
  const shown = items
    ?.filter((r) => country === "ALL" || r.movie.foreignRelease?.country === country)
    .sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
  const groups: { year: string; recs: Recommendation[] }[] = [];
  for (const r of shown ?? []) {
    const year = dateOf(r).slice(0, 4) || "年份未定";
    const last = groups[groups.length - 1];
    if (last?.year === year) last.recs.push(r);
    else groups.push({ year, recs: [r] });
  }
  const chip = (on: boolean) => `press rounded-full border px-4 py-1.5 text-sm ${on ? "bounce-in btn-glow border-transparent" : "border-line text-muted"}`;

  return (
    <div className="space-y-6">
      <section>
        <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">海外好片雷達</h1>
        <p className="mt-1 text-muted">近 20 年美國、日本、韓國、英國、泰國的口碑好片，台灣沒有上映紀錄，串流、租借、購買也都看不到。每年精選 10 部，依年份由新到舊排列。</p>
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

      {!items && <MascotMessage text="小影正在環遊世界找好片…（第一次載入要比對 20 年的片，約需 10～20 秒）" loading />}
      {shown && shown.length === 0 && <MascotMessage mood="happy" text="這個國家近 20 年的好片在台灣都看得到了，可以到「院線」或「今晚」找找看。" />}
      {shown && shown.length > 0 && <p className="text-sm text-muted">共 {shown.length} 部，橫跨 {groups.length} 個年份</p>}
      {notice && (
        <p role="status" className="rounded-xl border border-line px-4 py-2 text-sm">
          {notice}
        </p>
      )}

      {groups.map((g, gi) => (
        <section key={g.year} className="space-y-3" aria-labelledby={`year-${g.year}`}>
          <h2 id={`year-${g.year}`} className="font-display flex items-baseline gap-3 border-b border-line pb-2 text-2xl font-black">
            <span className="text-gradient">{g.year}</span>
            <span className="text-sm font-normal text-muted">{g.recs.length} 部</span>
          </h2>
      <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
        {g.recs.map((rec, i) => {
          const fr = rec.movie.foreignRelease;
          const on = state.notify.includes(rec.movie.id);
          return (
            <RecCard
              key={rec.movie.id}
              rec={rec}
              priority={gi === 0 && i < 5}
              onDismiss={(id) => setItems((l) => l?.filter((r) => r.movie.id !== id) ?? null)}
              extra={
                <div className="space-y-2">
                  {fr && (
                    <p className="text-xs text-muted">
                      {COUNTRY_NAMES[fr.country] ?? fr.country}出品・{fr.date || "日期未定"} 上映
                      <br />
                      {twNote(fr.twDate)}
                    </p>
                  )}
                  <button
                    onClick={() => update(actions.notify(rec.movie.id, !on))}
                    aria-pressed={on}
                    className={`w-full rounded-full border px-3 py-1.5 text-xs ${on ? "bounce-in btn-glow border-transparent" : "border-accent text-accent"}`}
                  >
                    {on ? "🔔 已追蹤，台灣能看時通知你" : "🔔 台灣能看時通知我"}
                  </button>
                  <button
                    onClick={() => report(rec.movie.id, rec.movie.title)}
                    className="w-full text-center text-xs text-muted underline underline-offset-2 hover:text-fg"
                  >
                    台灣其實看得到？回報
                  </button>
                </div>
              }
            />
          );
        })}
      </div>
        </section>
      ))}
      <p className="text-xs text-muted">「通知我」目前會把片加進「片單 → 等台灣上映」，提醒功能將在之後版本推出。資料來源：TMDB，台灣平台以 TMDB 收錄為準。</p>
    </div>
  );
}
