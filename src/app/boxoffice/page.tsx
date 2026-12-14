"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { BoxOfficeBoard, BoxOfficeItem } from "@/lib/types";

type Data = { week: BoxOfficeBoard; month: BoxOfficeBoard; allTime: BoxOfficeBoard; updated: string };

/** 新台幣金額：1 億以上用「億」，其餘用「萬」 */
function money(n: number) {
  if (n >= 1e8) return `${(n / 1e8).toFixed(2)} 億`;
  if (n >= 1e4) return `${Math.round(n / 1e4).toLocaleString("zh-TW")} 萬`;
  return n.toLocaleString("zh-TW");
}
const weeks = (b: BoxOfficeBoard) => Math.round((Date.parse(b.to) - Date.parse(b.from)) / 864e5 / 7);
/** 今年的片只顯示月/日，往年的片加上年份 */
const md = (d: string) =>
  `${d.slice(0, 4) === String(new Date().getFullYear()) ? "" : `${d.slice(0, 4)}/`}${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

export default function BoxOfficePage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"week" | "month" | "allTime">("week");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/boxoffice")
      .then(async (r) => {
        const d = await r.json();
        if (cancelled) return;
        if (!r.ok) setError(d.error ?? "暫時拿不到票房資料。");
        else setData(d);
      })
      .catch(() => !cancelled && setError("暫時拿不到票房資料，請檢查網路後重新整理。"));
    return () => {
      cancelled = true;
    };
  }, []);

  const board = data?.[tab];
  const value = (x: BoxOfficeItem) => (board?.by === "tickets" ? x.tickets : x.amount);
  const max = Math.max(1, ...(board?.items.map(value) ?? [1]));
  const chip = (on: boolean) => `press rounded-full border px-4 py-1.5 text-sm ${on ? "bounce-in btn-glow border-transparent" : "border-line text-muted"}`;

  return (
    <div className="space-y-6">
      <section>
        <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">熱門榜</h1>
        <p className="mt-1 text-muted">台灣戲院票房排行，資料來自國家電影及視聽文化中心「全國電影票房統計」，每週更新。</p>
      </section>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="期間">
        <button role="tab" aria-selected={tab === "week"} onClick={() => setTab("week")} className={chip(tab === "week")}>
          本週票數
        </button>
        <button role="tab" aria-selected={tab === "month"} onClick={() => setTab("month")} className={chip(tab === "month")}>
          本月票房
        </button>
        <button role="tab" aria-selected={tab === "allTime"} onClick={() => setTab("allTime")} className={chip(tab === "allTime")}>
          歷年 Top 50
        </button>
      </div>

      {!data && !error && <p className="py-10 text-center text-muted">正在讀取全國票房資料…</p>}
      {error && <p className="py-10 text-center text-muted">{error}</p>}

      {board && (
        <>
          <div className="space-y-2">
            <p className="text-sm text-muted">
              {board.mode === "allTime"
                ? `2016 年至 ${board.to}，全台累計票房最高的 50 部`
                : board.mode === "period"
                  ? tab === "week"
                    ? `${board.from} ～ ${board.to}（7 天），全台售出票數排行`
                    : `${board.from} ～ ${board.to}，${weeks(board) === 1 ? "單週" : `近 ${weeks(board)} 週`}全台票房`
                  : tab === "week"
                    ? `${board.from} ～ ${board.to}（7 天）上映的新片，票數排行`
                    : `${board.from} ～ ${board.to} 上映新片，上映至今的累計票房`}
            </p>
            {board.mode === "allTime" && (
              <p role="note" className="rounded-xl border border-line px-4 py-2 text-xs text-muted">
                官方全國票房統計從 2016 年才開始，更早上映的片（例如《阿凡達》2009、《賽德克・巴萊》2011）不在這份資料裡。同一部片重新上映或分成不同版本（例如英文版、中文版）時，官方會分開計算。
              </p>
            )}
            {board.mode === "newReleases" && tab === "week" && (
              <p role="note" className="rounded-xl border border-line px-4 py-2 text-xs text-muted">
                官方開放資料只公布「累計」票數，這 7 天的票數要用這週和上週的累計相減才算得出來。本站從 2026 年 12 月起每週記錄，官方下一次更新（通常每週一、二公布上週資料）後，就會列出所有上映中電影這 7 天的票數排行。
                在那之前，先列出這 7 天內上映的新片：它們上映至今的票數全部落在這 7 天內，數字是正確的，但上映較久的片還沒有列入。
              </p>
            )}
            {board.mode === "newReleases" && tab === "month" && (
              <p role="note" className="rounded-xl border border-line px-4 py-2 text-xs text-muted">
                官方開放資料只公布「累計」票房，單月票房要用前後幾週的資料相減才算得出來。本站從 2026 年 12 月起每週記錄，累積滿 4 週後就會顯示真正的本月票房；在那之前先列出近期上映新片的累計票房。
              </p>
            )}
          </div>

          {board.items.length === 0 && <p className="py-10 text-center text-muted">這段期間沒有票房資料。</p>}
          <ol className="space-y-3">
            {board.items.map((x) => (
              <Row key={`${x.name}-${x.releaseDate}`} item={x} max={max} by={board.by} />
            ))}
          </ol>
          <p className="text-xs text-muted">
            資料截至 {data!.updated}（週日）。票房為新台幣，含全台戲院；上映未滿 7 天的片官方不列入統計。來源：
            <a href="https://data.gov.tw/dataset/94224" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              政府資料開放平臺「全國電影票房統計數據」
            </a>
            。
          </p>
        </>
      )}
    </div>
  );
}

function Row({ item: x, max, by }: { item: BoxOfficeItem; max: number; by: BoxOfficeBoard["by"] }) {
  const v = by === "tickets" ? x.tickets : x.amount;
  const m = x.movie;
  const medal = x.rank <= 3 ? "text-gradient" : "text-muted";
  const title = m ? (
    <Link href={`/movie/${m.id}`} className="font-display text-lg font-bold leading-snug hover:text-accent">
      {x.name}
    </Link>
  ) : (
    <span className="font-display text-lg font-bold leading-snug">{x.name}</span>
  );
  return (
    <li className="glass lift flex items-center gap-3 rounded-[var(--radius)] p-3 sm:gap-4">
      <span className={`font-display w-8 shrink-0 text-center text-2xl font-black sm:w-10 sm:text-3xl ${medal}`}>{x.rank}</span>
      <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-2">
        {m?.poster ? (
          <Image src={m.poster} alt="" fill sizes="64px" className="object-cover" />
        ) : (
          <span aria-hidden className="flex h-full items-center justify-center text-2xl">🎬</span>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          {title}
          {m && m.rating > 0 && <span className="text-xs text-muted">★ {m.rating.toFixed(1)}</span>}
        </div>
        <p className="text-xs text-muted">
          {x.country} · {md(x.releaseDate)} 上映 · {x.theaters} 家戲院
        </p>
        <div className="flex items-center gap-2">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
            <div className="bar-gradient h-full rounded-full" style={{ width: `${Math.max(4, (v / max) * 100)}%` }} />
          </div>
          <span className="shrink-0 text-sm font-bold">{by === "tickets" ? `${x.tickets.toLocaleString("zh-TW")} 張` : `NT$ ${money(x.amount)}`}</span>
        </div>
        <p className="text-xs text-muted">
          {by === "tickets" ? `票房 NT$ ${money(x.amount)}` : `${x.tickets.toLocaleString("zh-TW")} 人次`}
          {x.totalAmount !== x.amount && ` · 上映至今累計 ${money(x.totalAmount)}`}
        </p>
      </div>
    </li>
  );
}
