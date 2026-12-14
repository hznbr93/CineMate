"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FontSize, Provider, ThemeName } from "@/lib/types";
import { actions, useStore } from "@/lib/store";
import { SYNC_LABEL } from "@/components/AccountButton";
import { CITIES } from "@/data/cinemas";
import { MascotMessage } from "@/components/MascotLoading";
import { Mascot } from "@/components/Mascot";
import { mascotPrefs, useMascotPrefs } from "@/lib/mascot-prefs";

const FONT_SIZES: { id: FontSize; name: string; desc: string; sample: string }[] = [
  { id: "sm", name: "小", desc: "一個畫面看到更多內容", sample: "text-sm" },
  { id: "md", name: "中", desc: "預設大小", sample: "text-base" },
  { id: "lg", name: "大", desc: "字比較大，閱讀更輕鬆", sample: "text-xl" },
];

const THEMES: { id: ThemeName; name: string; desc: string }[] = [
  { id: "cinema", name: "影廳", desc: "深黑配金色，像關燈後的戲院（預設）" },
  { id: "daylight", name: "白晝", desc: "明亮乾淨，白天閱讀舒服" },
  { id: "retro", name: "復古膠卷", desc: "米黃紙感與暖棕，老電影院風情" },
  { id: "neon", name: "霓虹", desc: "深藍紫配霓虹光，賽博龐克夜景" },
];

function Section({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-4 glass rounded-[var(--radius)] p-5">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { state, ready, update, reset, user, cloud, sync, signOut } = useStore();
  const [providers, setProviders] = useState<Provider[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/providers")
      .then((r) => r.json())
      .then((d) => !cancelled && setProviders(d.providers))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) return <MascotMessage text="小影正在準備中…" loading className="py-20" />;

  const togglePlatform = (id: number) =>
    update(actions.platforms(state.platforms.includes(id) ? state.platforms.filter((x) => x !== id) : [...state.platforms, id]));

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cinemate-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function clearAll() {
    if (!confirm("確定要刪除所有口味、片單與設定嗎？此動作無法復原。")) return;
    reset();
    router.push("/onboarding");
  }

  const stats = [
    ["喜歡", state.likes.length],
    ["評分", Object.keys(state.ratings).length],
    ["想看", state.watchlist.length],
    ["不感興趣", state.notInterested.length],
  ] as const;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">設定</h1>

      <Section title="帳號">
        {!cloud ? (
          <p className="text-sm text-muted">訪客模式：資料只存在這台裝置的瀏覽器。這個環境沒有開啟帳號功能（例如部署在 Vercel 上時）。</p>
        ) : user ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm">
              已登入：<span className="font-bold">{user.email}</span>
              <span className={`ml-2 text-xs ${sync === "error" ? "text-red-400" : sync === "synced" ? "text-emerald-400" : "text-amber-400"}`}>● {SYNC_LABEL[sync]}</span>
            </p>
            <Link href="/login" className="press rounded-full border border-line px-4 py-1.5 text-sm hover:border-accent">
              帳號
            </Link>
            <button onClick={() => signOut()} className="press rounded-full border border-line px-4 py-1.5 text-sm hover:border-red-400">
              登出
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-muted">目前未登入，資料只存在這台裝置。</p>
            <Link href="/login" className="btn-glow rounded-full px-4 py-1.5 text-sm">
              登入／註冊
            </Link>
          </div>
        )}
      </Section>

      <Section title="外觀主題">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="外觀主題">
          {THEMES.map((t) => {
            const on = state.theme === t.id;
            return (
              <button
                key={t.id}
                role="radio"
                aria-checked={on}
                onClick={() => update(actions.theme(t.id))}
                data-theme={t.id}
                className={`rounded-[var(--radius)] border-2 bg-bg p-4 text-left text-fg transition ${on ? "border-accent" : "border-line"}`}
              >
                <div className="mb-3 flex gap-1.5" aria-hidden>
                  <span className="h-6 w-6 rounded-full bg-surface ring-1 ring-line" />
                  <span className="h-6 w-6 rounded-full bg-accent" />
                  <span className="h-6 w-6 rounded-full bg-surface-2 ring-1 ring-line" />
                </div>
                <span className="font-display neon-text font-bold">
                  {t.name} {on && "✓"}
                </span>
                <span className="mt-1 block text-xs text-muted">{t.desc}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="字體大小">
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="字體大小">
          {FONT_SIZES.map((f) => {
            const on = (state.fontSize ?? "md") === f.id;
            return (
              <button
                key={f.id}
                role="radio"
                aria-checked={on}
                onClick={() => update(actions.fontSize(f.id))}
                className={`press rounded-[var(--radius)] border-2 p-3 text-center transition md:p-4 ${on ? "border-accent bg-accent/10" : "border-line hover:border-accent/60"}`}
              >
                <span className={`font-display block font-black leading-none ${f.sample} ${on ? "text-accent" : ""}`} aria-hidden>
                  Aa 字
                </span>
                <span className="mt-2 block font-bold">
                  {f.name} {on && "✓"}
                </span>
                <span className="mt-0.5 hidden text-xs text-muted sm:block">{f.desc}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="我的串流平台">
        <p className="text-sm text-muted">推薦只會出現你有訂閱的平台上的片；都不選則不限平台。</p>
        <div className="flex flex-wrap gap-2">
          {providers.map((p) => {
            const on = state.platforms.includes(p.id);
            return (
              <button
                key={p.id}
                onClick={() => togglePlatform(p.id)}
                aria-pressed={on}
                className={`press rounded-full border px-4 py-1.5 text-sm ${on ? "bounce-in btn-glow border-transparent" : "border-line"}`}
              >
                {on ? "✓ " : ""}
                {p.name}
              </button>
            );
          })}
          {providers.length === 0 && <span className="text-sm text-muted">載入平台清單…</span>}
        </div>
      </Section>

      <Section title="所在縣市">
        <p className="text-sm text-muted">院線雷達會用來幫你找附近影城。</p>
        <select
          value={state.city ?? ""}
          onChange={(e) => update(actions.city(e.target.value || null))}
          aria-label="所在縣市"
          className="rounded-[var(--radius)] border border-line bg-surface-2 px-3 py-2 text-sm"
        >
          <option value="">未設定</option>
          {CITIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Section>

      <Section title="口味資料">
        <dl className="grid grid-cols-4 gap-3 text-center">
          {stats.map(([k, v]) => (
            <div key={k} className="rounded-[var(--radius)] bg-surface-2 p-3">
              <dd className="font-display text-2xl font-bold text-accent">{v}</dd>
              <dt className="text-xs text-muted">{k}</dt>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              update((s) => ({ ...s, onboarded: false }));
              router.push("/onboarding");
            }}
            className="rounded-full border border-line px-4 py-1.5 text-sm"
          >
            重新建立口味
          </button>
          <button onClick={exportData} className="rounded-full border border-line px-4 py-1.5 text-sm">
            匯出我的資料（JSON）
          </button>
          <button onClick={clearAll} className="rounded-full border border-red-500/60 px-4 py-1.5 text-sm text-red-500">
            刪除所有資料
          </button>
        </div>
      </Section>

      <MascotSection />

      <p className="text-center text-xs text-muted">
        <Link href="/about" className="tap underline underline-offset-2 hover:text-accent">
          關於影伴・資料來源・隱私權政策・服務條款
        </Link>
      </p>
    </div>
  );
}

/** 小影助手：右下角小幫手的開關、重新顯示每頁導覽 */
function MascotSection() {
  const prefs = useMascotPrefs();
  const [reset, setReset] = useState(false);
  return (
    <Section title="小影助手" id="mascot">
      <div className="flex items-center gap-4">
        <Mascot mood={prefs.hidden ? "sleep" : reset ? "cheer" : "happy"} size={72} />
        <p className="text-sm text-muted">
          {prefs.hidden
            ? "小影在休息中。打開後，畫面右下角會出現小影，隨時可以問這一頁怎麼用。"
            : "小影會在每一頁第一次打開時說明怎麼用，之後可以點右下角的小影再看一次。"}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          role="switch"
          aria-checked={!prefs.hidden}
          onClick={() => mascotPrefs.setHidden(!prefs.hidden)}
          className={`press rounded-full border px-4 py-1.5 text-sm ${prefs.hidden ? "border-line" : "btn-glow border-transparent"}`}
        >
          {prefs.hidden ? "叫醒小影" : "小影出現中（點我讓它休息）"}
        </button>
        <button
          onClick={() => {
            mascotPrefs.resetTips();
            setReset(true);
          }}
          disabled={prefs.hidden}
          className="press rounded-full border border-line px-4 py-1.5 text-sm disabled:opacity-50"
        >
          {reset ? "✓ 每一頁的導覽都會重新出現" : "重新顯示每一頁的導覽"}
        </button>
      </div>
    </Section>
  );
}
