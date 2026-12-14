"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Movie, Provider } from "@/lib/types";
import { actions, useStore } from "@/lib/store";
import { Poster } from "@/components/Poster";
import { MovieMeta } from "@/components/MovieMeta";

type Answer = "like" | "dislike" | "skip";

export default function Onboarding() {
  const router = useRouter();
  const { update } = useStore();
  const [movies, setMovies] = useState<Movie[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [step, setStep] = useState<"taste" | "platforms">("taste");
  const [picked, setPicked] = useState<number[]>([]);
  // 卡片飛出動畫進行中（避免連點）
  const [leaving, setLeaving] = useState<Answer | null>(null);

  useEffect(() => {
    fetch("/api/onboarding").then((r) => r.json()).then((d) => setMovies(d.movies));
    fetch("/api/providers").then((r) => r.json()).then((d) => setProviders(d.providers));
  }, []);

  const current = movies[index];
  const done = movies.length > 0 && index >= movies.length;

  function answer(a: Answer) {
    if (!current || leaving) return;
    const id = current.id;
    const next = () => {
      setAnswers((prev) => ({ ...prev, [id]: a }));
      setIndex((i) => i + 1);
      setLeaving(null);
    };
    // 減少動態效果時直接換下一張
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return next();
    setLeaving(a);
    setTimeout(next, 300);
  }

  // 鍵盤操作：← 不喜歡、→ 喜歡、↓ 沒看過
  useEffect(() => {
    if (step !== "taste") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") answer("like");
      if (e.key === "ArrowLeft") answer("dislike");
      if (e.key === "ArrowDown") answer("skip");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function finish() {
    const likes = Object.entries(answers).filter(([, a]) => a === "like").map(([id]) => Number(id));
    const dislikes = Object.entries(answers).filter(([, a]) => a === "dislike").map(([id]) => Number(id));
    update((s) => ({
      ...s,
      onboarded: true,
      likes: [...new Set([...s.likes, ...likes])],
      dislikes: [...new Set([...s.dislikes, ...dislikes])],
      seen: [...new Set([...s.seen, ...likes, ...dislikes])],
    }));
    update(actions.platforms(picked));
    router.push("/");
  }

  if (step === "platforms") {
    return (
      <section className="mx-auto max-w-xl">
        <p className="text-sm text-muted">步驟 2 / 2</p>
        <h1 className="font-display mt-1 text-3xl font-black">你有訂閱哪些<span className="text-gradient">平台</span>？</h1>
        <p className="mt-2 text-muted">推薦只會出現你看得到的片。之後可以在「設定」修改，不勾選代表不限平台。</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          {providers.map((p) => {
            const on = picked.includes(p.id);
            return (
              <button
                key={p.id}
                onClick={() => setPicked((l) => (on ? l.filter((x) => x !== p.id) : [...l, p.id]))}
                aria-pressed={on}
                className={`press rounded-[var(--radius)] border px-4 py-3 text-left transition ${
                  on ? "bounce-in border-accent bg-accent/15 shadow-[0_0_18px_rgb(var(--glow)/0.3)]" : "glass hover:border-accent"
                }`}
              >
                {on ? "✓ " : ""}
                {p.name}
              </button>
            );
          })}
        </div>
        <button onClick={finish} className="btn-glow mt-8 w-full rounded-full py-3">
          開始看推薦
        </button>
      </section>
    );
  }

  const liked = Object.values(answers).filter((a) => a === "like").length;

  return (
    <section className="mx-auto max-w-md">
      <p className="text-sm text-muted">步驟 1 / 2　口味快速建檔</p>
      <h1 className="font-display mt-1 text-3xl font-black">這些電影你<span className="text-gradient">喜歡</span>嗎？</h1>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={movies.length} aria-valuenow={index}>
        <div className="bar-gradient h-full rounded-full transition-all duration-500" style={{ width: `${movies.length ? (index / movies.length) * 100 : 0}%` }} />
      </div>

      {!movies.length && <p className="mt-10 text-center text-muted">載入中…</p>}

      {current && (
        <div className="mt-6">
          <div key={current.id} className={leaving ? `fly-${leaving}` : "pop-in"}>
            <div className="relative mx-auto w-64">
              <Poster movie={current} priority />
              {leaving === "like" && <span className="bounce-in absolute left-3 top-3 rotate-[-12deg] rounded-lg border-2 border-green-400 bg-black/50 px-3 py-1 text-lg font-black text-green-400">喜歡 👍</span>}
              {leaving === "dislike" && <span className="bounce-in absolute right-3 top-3 rotate-[12deg] rounded-lg border-2 border-red-400 bg-black/50 px-3 py-1 text-lg font-black text-red-400">不喜歡 👎</span>}
            </div>
            {current.tag && (
              <p className="mt-4 text-center">
                <span className="rounded-full bg-accent/15 px-3 py-0.5 text-xs text-accent ring-1 ring-accent/40">{current.tag}</span>
              </p>
            )}
            <h2 className={`${current.tag ? "mt-2" : "mt-4"} text-center text-xl font-bold`}>{current.title}</h2>
            <div className="text-center">
              <MovieMeta movie={current} />
            </div>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-3">
            <button onClick={() => answer("dislike")} className="press glass rounded-full py-3 hover:border-red-400">
              👎 不喜歡
            </button>
            <button onClick={() => answer("skip")} className="press glass rounded-full py-3 text-muted">
              沒看過
            </button>
            <button onClick={() => answer("like")} className="btn-glow rounded-full py-3">
              👍 喜歡
            </button>
          </div>
          <p className="mt-3 text-center text-xs text-muted">
            {index + 1} / {movies.length}　鍵盤：← 不喜歡　↓ 沒看過　→ 喜歡
          </p>
        </div>
      )}

      {done && (
        <div className="mt-10 text-center">
          <p className="text-lg">
            你喜歡其中 <strong className="text-accent">{liked}</strong> 部
          </p>
          {liked === 0 && <p className="mt-2 text-sm text-muted">沒有喜歡的也沒關係，我們會先推薦口碑最好的片，再從你的評分慢慢學習。</p>}
          <button onClick={() => setStep("platforms")} className="btn-glow mt-6 w-full rounded-full py-3">
            下一步：選擇平台
          </button>
        </div>
      )}
    </section>
  );
}
