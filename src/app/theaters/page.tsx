"use client";
import { useEffect, useState } from "react";
import type { Recommendation } from "@/lib/types";
import { actions, useStore } from "@/lib/store";
import { CINEMA_CHAINS, CITIES, mapsSearchUrl, nearbyCinemasUrl } from "@/data/cinemas";
import { RecCard, RecGrid } from "@/components/RecCard";
import { MascotMessage } from "@/components/MascotLoading";

/** 今年只顯示月/日，往年加上年份 */
const twDate = (d: string) =>
  `${d.slice(0, 4) === String(new Date().getFullYear()) ? "" : `${d.slice(0, 4)}/`}${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

export default function TheatersPage() {
  const { state, ready, profile, update } = useStore();
  const [items, setItems] = useState<Recommendation[] | null>(null);
  const [demo, setDemo] = useState(false);
  const [geo, setGeo] = useState<"idle" | "busy" | "denied">("idle");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    fetch("/api/radar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "now", profile }),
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
    // 只在進入頁面時排序一次，回饋不重新排序
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  function findNearby() {
    if (!navigator.geolocation) return setGeo("denied");
    setGeo("busy");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo("idle");
        window.open(nearbyCinemasUrl(pos.coords.latitude, pos.coords.longitude), "_blank", "noopener");
      },
      () => setGeo("denied"),
      { timeout: 10000 },
    );
  }

  const city = state.city;
  const cityLabel = city ?? "台灣";

  return (
    <div className="space-y-10">
      <section>
        <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">院線雷達</h1>
        <p className="mt-1 text-muted">現在台灣戲院上映中的片，依你的口味排序；場次與訂票請到影城官網。</p>
        <p className="mt-1 text-xs text-muted">
          列出官方最新一週全國票房還有收入的片：兩個月內上映的首輪片，以及重映的老片；剛上映、還沒有票房資料的標示「新片」。上映清單與台灣上映日來自
          <a href="https://www.atmovies.com.tw/movie/now/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            開眼電影網「本期首輪」
          </a>
          ，票房來自國家影視聽中心「全國電影票房統計」。
        </p>
        {demo && <p className="mt-2 text-xs text-muted">示範模式：上映清單為示範資料。</p>}
      </section>

      <section className="space-y-4 glass rounded-[var(--radius)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-xl font-bold">找影城</h2>
          <select
            value={city ?? ""}
            onChange={(e) => update(actions.city(e.target.value || null))}
            aria-label="選擇縣市"
            className="rounded-[var(--radius)] border border-line bg-surface-2 px-3 py-1.5 text-sm"
          >
            <option value="">選擇縣市</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button onClick={findNearby} disabled={geo === "busy"} className="rounded-full border border-accent px-4 py-1.5 text-sm text-accent">
            {geo === "busy" ? "定位中…" : "📍 找我附近的電影院"}
          </button>
          {geo === "denied" && <span className="text-xs text-muted">無法取得位置，請改選縣市。</span>}
        </div>
        {/* 手機兩欄小卡、按鈕上下排；平板以上改成較寬的卡片格線 */}
        <ul className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {CINEMA_CHAINS.map((c) => (
            <li key={c.id} className="glass lift flex min-w-0 flex-col gap-2 rounded-[var(--radius)] p-2.5 sm:p-3">
              <span className="font-bold">{c.name}</span>
              <div className="flex flex-col gap-1.5 text-xs sm:flex-row sm:flex-wrap sm:gap-2">
                <a href={c.url} target="_blank" rel="noopener noreferrer" aria-label={`${c.name}官網查場次（新分頁）`} className="tap btn-glow justify-center rounded-full px-3 py-1 text-center">
                  官網查場次 ↗
                </a>
                <a
                  href={mapsSearchUrl(`${city ?? ""} ${c.name}`.trim())}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${cityLabel}的${c.name}分店地圖（新分頁）`}
                  className="tap justify-center rounded-full border border-line px-3 py-1 text-center"
                >
                  <span className="hidden sm:inline">{cityLabel}</span>分店地圖 ↗
                </a>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">分店資訊以各影城官網為準。</p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold">上映中，最合你口味</h2>
        {!items && <MascotMessage text="小影正在查戲院上映清單…" loading />}
        {items && items.length === 0 && <MascotMessage mood="sad" text="目前沒有上映資料。" />}
        <RecGrid>
          {items?.map((rec, i) => (
            <RecCard
              key={rec.movie.id}
              rec={rec}
              priority={i < 5}
              onDismiss={(id) => setItems((l) => l?.filter((r) => r.movie.id !== id) ?? null)}
              extra={
                <>
                  {rec.movie.twRelease && (
                    <p className="text-xs text-muted">
                      {rec.movie.twRelease.rerelease && (
                        <span className="mr-1.5 rounded-full bg-accent/15 px-1.5 py-0.5 font-bold text-accent ring-1 ring-accent/40">重映</span>
                      )}
                      {rec.movie.twRelease.fresh && (
                        <span className="mr-1.5 rounded-full bg-emerald-400/15 px-1.5 py-0.5 font-bold text-emerald-400 ring-1 ring-emerald-400/40" title="官方最新一週票房之後才上映，還沒有票房資料">
                          新片
                        </span>
                      )}
                      台灣 {twDate(rec.movie.twRelease.date)} 上映
                    </p>
                  )}
                  <a
                    href={mapsSearchUrl(`${city ?? ""} 電影院 ${rec.movie.title}`.trim())}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tap text-xs text-accent underline-offset-2 hover:underline"
                  >
                    🎬 找{cityLabel}哪裡在演 ↗
                  </a>
                </>
              }
            />
          ))}
        </RecGrid>
      </section>
    </div>
  );
}
