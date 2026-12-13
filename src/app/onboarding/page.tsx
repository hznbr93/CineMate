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

  useEffect(() => {
    fetch("/api/onboarding").then((r) => r.json()).then((d) => setMovies(d.movies));
    fetch("/api/providers").then((r) => r.json()).then((d) => setProviders(d.providers));
  }, []);

  const current = movies[index];
  const done = movies.length > 0 && index >= movies.length;

  function answer(a: Answer) {
    if (!current) return;
    setAnswers((prev) => ({ ...prev, [current.id]: a }));
    setIndex((i) => i + 1);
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
        <h1 className="font-display mt-1 text-2xl font-bold">你有訂閱哪些平台？</h1>
        <p className="mt-2 text-muted">推薦只會出現你看得到的片。之後可以在「設定」修改，不勾選代表不限平台。</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          {providers.map((p) => {
            const on = picked.includes(p.id);
            return (
              <button
                key={p.id}
                onClick={() => setPicked((l) => (on ? l.filter((x) => x !== p.id) : [...l, p.id]))}
                aria-pressed={on}
                className={`rounded-[var(--radius)] border px-4 py-3 text-left transition ${
                  on ? "border-accent bg-accent/15" : "border-line bg-surface hover:border-muted"
                }`}
              >
                {on ? "✓ " : ""}
                {p.name}
              </button>
            );
          })}
        </div>
        <button onClick={finish} className="mt-8 w-full rounded-full bg-accent py-3 font-bold text-accent-fg">
          開始看推薦
        </button>
      </section>
    );
  }

  const liked = Object.values(answers).filter((a) => a === "like").length;

  return (
    <section className="mx-auto max-w-md">
      <p className="text-sm text-muted">步驟 1 / 2　口味快速建檔</p>
      <h1 className="font-display mt-1 text-2xl font-bold">這些電影你喜歡嗎？</h1>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={movies.length} aria-valuenow={index}>
        <div className="h-full bg-accent transition-all" style={{ width: `${movies.length ? (index / movies.length) * 100 : 0}%` }} />
      </div>

      {!movies.length && <p className="mt-10 text-center text-muted">載入中…</p>}

      {current && (
        <div className="mt-6">
          <Poster movie={current} className="mx-auto w-64" priority />
          <h2 className="mt-4 text-center text-xl font-bold">{current.title}</h2>
          <div className="text-center">
            <MovieMeta movie={current} />
          </div>
          <div className="mt-6 grid grid-cols-3 gap-3">
            <button onClick={() => answer("dislike")} className="rounded-full border border-line bg-surface py-3">
              👎 不喜歡
            </button>
            <button onClick={() => answer("skip")} className="rounded-full border border-line bg-surface py-3 text-muted">
              沒看過
            </button>
            <button onClick={() => answer("like")} className="rounded-full bg-accent py-3 font-bold text-accent-fg">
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
          <button onClick={() => setStep("platforms")} className="mt-6 w-full rounded-full bg-accent py-3 font-bold text-accent-fg">
            下一步：選擇平台
          </button>
        </div>
      )}
    </section>
  );
}
