"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { BoxOfficeBoard, BoxOfficeItem } from "@/lib/types";
import { MascotMessage } from "@/components/MascotLoading";

type Data = { week: BoxOfficeBoard; month: BoxOfficeBoard; allTime: BoxOfficeBoard; months: string[]; updated: string };

/** 新台幣金額：1 億以上用「億」，其餘用「萬」 */
function money(n: number) {
  if (n >= 1e8) return `${(n / 1e8).toFixed(2)} 億`;
  if (n >= 1e4) return `${Math.round(n / 1e4).toLocaleString("zh-TW")} 萬`;
  return n.toLocaleString("zh-TW");
}
const CN_MONTH = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
/** 期間：12/7－12/13 */
const span = (b: BoxOfficeBoard) => `${md(b.from)}－${md(b.to)}`;
/** 今年的片只顯示月/日，往年的片加上年份 */
const md = (d: string) =>
  `${d.slice(0, 4) === String(new Date().getFullYear()) ? "" : `${d.slice(0, 4)}/`}${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

export default function BoxOfficePage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"week" | "month" | "allTime">("week");
  /** 使用者在下拉選單選的月份（YYYY-MM）；null＝預設最新一個月 */
  const [pick, setPick] = useState<string | null>(null);
  /** 已抓過的月份榜單快取，切回來不必重抓 */
  const [months, setMonths] = useState<Record<string, BoxOfficeBoard | { error: string }>>({});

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

  // 預設月份：主 API 給的當月榜（官方匯入資料時就是那個月），否則用最新匯入的月份
  const defaultKey = data ? (data.month.source === "imported" ? data.month.from.slice(0, 7) : data.months.at(-1) ?? null) : null;
  const monthKey = pick ?? defaultKey;
  const year = monthKey?.slice(0, 4) ?? "";
  const monthOptions = data?.months.filter((k) => k.startsWith(year)) ?? [];
  const picked = monthKey ? months[monthKey] : undefined;
  const monthError = picked && "error" in picked ? picked.error : null;
  const monthBoard = picked && !("error" in picked) ? picked : monthKey === defaultKey ? data?.month : undefined;

  function chooseMonth(key: string) {
    setPick(key);
    if (months[key] || key === defaultKey) return;
    fetch(`/api/boxoffice?month=${key}`)
      .then(async (r) => {
        const d = await r.json();
        setMonths((m) => ({ ...m, [key]: r.ok ? d : { error: d.error ?? "暫時拿不到這個月的票房資料。" } }));
      })
      .catch(() => setMonths((m) => ({ ...m, [key]: { error: "暫時拿不到這個月的票房資料，請檢查網路後再試。" } })));
  }

  const board = tab === "month" ? monthBoard : data?.[tab];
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
          當週十大電影
        </button>
        <button role="tab" aria-selected={tab === "month"} onClick={() => setTab("month")} className={chip(tab === "month")}>
          {year || "2026"}每月十大電影
        </button>
        <button role="tab" aria-selected={tab === "allTime"} onClick={() => setTab("allTime")} className={chip(tab === "allTime")}>
          歷年 Top 50
        </button>
      </div>

      {data && tab === "month" && monthOptions.length > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">選擇月份</span>
          <select
            value={monthKey ?? ""}
            onChange={(e) => chooseMonth(e.target.value)}
            className="rounded-full border border-line bg-surface-2 px-4 py-1.5 font-bold focus:border-accent focus:outline-none"
          >
            {monthOptions.map((k) => (
              <option key={k} value={k}>
                {CN_MONTH[Number(k.slice(5, 7))]}月
              </option>
            ))}
          </select>
        </label>
      )}

      {!data && !error && <MascotMessage text="小影正在統計全國票房…" loading />}
      {error && <MascotMessage mood="sad" text={error} />}
      {data && tab === "month" && !monthBoard && !monthError && (
        <MascotMessage text={`小影正在翻${CN_MONTH[Number(monthKey?.slice(5, 7) ?? 0)]}月的票房紀錄…`} loading />
      )}
      {data && tab === "month" && monthError && <MascotMessage mood="sad" text={monthError} />}

      {board && (
        <>
          <div className="space-y-2">
            <p className="text-sm text-muted">
              {board.mode === "allTime"
                ? `2016 年至 ${board.to}，全台累計票房最高的 50 部`
                : board.mode === "period"
                  ? tab === "week"
                    ? `${span(board)}（週一～週日），全台票房前 10 名`
                    : `${span(board)}，${CN_MONTH[board.month ?? 0]}月全台票房前 10 名${board.partial ? "（本站從這週開始記錄，月初那幾天還沒算進去）" : ""}`
                  : tab === "week"
                    ? `${span(board)}（週一～週日）上映的新片，票房排行`
                    : `${span(board)}，${CN_MONTH[board.month ?? 0]}月上映的新片，票房排行`}
            </p>
            {board.mode === "allTime" && (
              <p role="note" className="rounded-xl border border-line px-4 py-2 text-xs text-muted">
                官方全國票房統計從 2016 年才開始，更早上映的片（例如《阿凡達》2009、《賽德克・巴萊》2011）不在這份資料裡。同一部片重新上映或分成不同版本（例如英文版、中文版）時，官方會分開計算。
              </p>
            )}
            {board.mode === "newReleases" && (
              <p role="note" className="rounded-xl border border-line px-4 py-2 text-xs text-muted">
                官方開放資料只公布「累計」票房，{tab === "week" ? "一週" : "一個月"}的票房要用前後兩週的累計相減才算得出來。本站從 2026 年 12 月起每週記錄，
                官方開放資料下一次更新後，就會列出所有上映中電影的{tab === "week" ? "當週" : "當月"}票房前 10 名。在那之前，先列出這段期間上映的新片：它們的票房全部落在這段期間內，數字正確，但上映較久的片還沒有列入。
              </p>
            )}
          </div>

          {board.items.length === 0 && <MascotMessage mood="sleep" text="這段期間沒有票房資料。" />}
          <ol className="space-y-3">
            {board.items.map((x) => (
              <Row
                key={`${x.name}-${x.releaseDate}`}
                item={x}
                max={max}
                by={board.by}
                period={board.mode === "allTime" ? null : span(board)}
                prev={tab === "month" ? "上月" : "上週"}
              />
            ))}
          </ol>
          <p className="text-xs text-muted">
            資料截至 {board.mode === "allTime" ? data!.updated : board.to}。票房為新台幣，含全台戲院
            {tab === "month" ? "；當月上映未滿 7 天的片官方不列入月統計" : ""}
            {board.source === "imported" ? "，箭頭是和" + (tab === "month" ? "上月" : "上週") + "比的票房金額變動" : ""}。來源：
            {board.source === "imported" ? (
              <a href="https://boxofficetw.tfai.org.tw/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                國家電影及視聽文化中心「全國電影票房統計」{tab === "month" ? "月" : "週"}票房官方資料
              </a>
            ) : (
              <a href="https://data.gov.tw/dataset/94224" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                政府資料開放平臺「全國電影票房統計數據」
              </a>
            )}
            。
          </p>
        </>
      )}
    </div>
  );
}

/** 升降：官方匯出資料用金額變動（%），快照資料用和上週比的名次 */
function Trend({ x, prev }: { x: BoxOfficeItem; prev: string }) {
  if (x.change === null) return <span className="rounded-full bg-accent/15 px-1.5 text-[0.625rem] font-bold text-accent ring-1 ring-accent/40">NEW</span>;
  if (typeof x.change === "number") {
    const up = x.change > 0;
    return (
      <span className={`whitespace-nowrap text-[0.625rem] font-bold ${up ? "text-emerald-400" : "text-rose-400"}`} title={`票房比${prev}${up ? "增加" : "減少"} ${Math.abs(x.change)}%`}>
        {up ? "▲" : "▼"}
        {Math.round(Math.abs(x.change))}%
      </span>
    );
  }
  if (x.prevRank === undefined) return null;
  if (x.prevRank === null) return <span className="rounded-full bg-accent/15 px-1.5 text-[0.625rem] font-bold text-accent ring-1 ring-accent/40">NEW</span>;
  const d = x.prevRank - x.rank;
  if (d === 0) return <span className="text-xs text-muted" title="名次和上週相同">＝</span>;
  return (
    <span className={`text-xs font-bold ${d > 0 ? "text-emerald-400" : "text-rose-400"}`} title={`上週第 ${x.prevRank} 名`}>
      {d > 0 ? "↑" : "↓"}
      {Math.abs(d)}
    </span>
  );
}

function Row({ item: x, max, by, period, prev }: { item: BoxOfficeItem; max: number; by: BoxOfficeBoard["by"]; period: string | null; prev: string }) {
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
      <span className="flex w-8 shrink-0 flex-col items-center gap-0.5 sm:w-10">
        <span className={`font-display text-2xl font-black sm:text-3xl ${medal}`}>{x.rank}</span>
        <Trend x={x} prev={prev} />
      </span>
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
          {period ? `${period} · ` : ""}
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
