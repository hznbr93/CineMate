"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Movie, Provider } from "@/lib/types";
import { actions, useStore } from "@/lib/store";
import { Poster } from "@/components/Poster";
import { MovieMeta } from "@/components/MovieMeta";
import { MascotMessage } from "@/components/MascotLoading";

/** 看過：喜歡／不喜歡；沒看過：有興趣／沒興趣／跳過 */
type Answer = "like" | "dislike" | "skip" | "interested" | "uninterested";

/** 滑動超過這個距離（px）才算數 */
const SWIPE = 80;

/** 滑動方向對應的回答：→ 喜歡、← 不喜歡、↑ 有興趣、↓ 跳過 */
function swipeAnswer(x: number, y: number): Answer | null {
  if (Math.abs(x) >= Math.abs(y)) return x > SWIPE ? "like" : x < -SWIPE ? "dislike" : null;
  return y < -SWIPE ? "interested" : y > SWIPE ? "skip" : null;
}

export default function Onboarding() {
  const router = useRouter();
  const { update, state, ready, cloud, user } = useStore();
  const [movies, setMovies] = useState<Movie[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [step, setStep] = useState<"taste" | "platforms">("taste");
  const [picked, setPicked] = useState<number[]>([]);
  // 卡片飛出動畫進行中（避免連點）
  const [leaving, setLeaving] = useState<Answer | null>(null);
  // 拖曳海報中的位移；放開時依方向回答
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  // 答題區（海報＋按鈕）；手機上答完一題若按鈕跑出畫面，捲回來讓下一張整個看得到
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/onboarding").then((r) => r.json()).then((d) => setMovies(d.movies));
    fetch("/api/providers").then((r) => r.json()).then((d) => setProviders(d.providers));
  }, []);

  // 已經建過口味的人（例如剛登入、帳號資料已載入）不用再做一次，直接去看推薦。
  // 從設定按「重新建立口味」會先把 onboarded 設成 false，所以不受影響。
  useEffect(() => {
    if (ready && state.onboarded && index === 0 && step === "taste") router.replace("/");
  }, [ready, state.onboarded, index, step, router]);

  const current = movies[index];
  const done = movies.length > 0 && index >= movies.length;

  function answer(a: Answer) {
    if (!current || leaving) return;
    const id = current.id;
    const next = () => {
      setAnswers((prev) => ({ ...prev, [id]: a }));
      setIndex((i) => i + 1);
      setLeaving(null);
      setDrag(null);
      requestAnimationFrame(() => {
        const el = cardRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        // 底部留給手機導覽列
        if (r.top < 0 || r.bottom > innerHeight - 72) el.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
      });
    };
    // 減少動態效果時直接換下一張
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return next();
    setLeaving(a);
    setTimeout(next, 300);
  }

  // 鍵盤操作：← 不喜歡、→ 喜歡、↑ 有興趣、Backspace/X 沒興趣、↓ 跳過
  useEffect(() => {
    if (step !== "taste") return;
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Answer> = {
        ArrowRight: "like",
        ArrowLeft: "dislike",
        ArrowUp: "interested",
        ArrowDown: "skip",
        Backspace: "uninterested",
        x: "uninterested",
        X: "uninterested",
      };
      const a = map[e.key];
      if (!a) return;
      e.preventDefault();
      answer(a);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onPointerDown = (e: React.PointerEvent) => {
    if (leaving) return;
    dragStart.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const start = dragStart.current;
    if (start) setDrag({ x: e.clientX - start.x, y: e.clientY - start.y });
  };
  // 用放開那一刻的位置判斷（快速甩動時，最後一次移動可能還沒更新到畫面）
  const onPointerUp = (e: React.PointerEvent) => {
    const start = dragStart.current;
    dragStart.current = null;
    const a = start ? swipeAnswer(e.clientX - start.x, e.clientY - start.y) : null;
    // 有回答時保留目前位移，讓飛出動畫從手指放開的位置接著走；換下一張時才歸零
    if (a) answer(a);
    else setDrag(null);
  };
  // 被系統取消（例如來電、切換視窗）時只放回原位，不當作回答
  const onPointerCancel = () => {
    dragStart.current = null;
    setDrag(null);
  };
  // 飛出動畫中顯示回答；拖曳中顯示放開後會是哪個回答
  const stamp = leaving ?? (drag ? swipeAnswer(drag.x, drag.y) : null);

  const idsOf = (want: Answer) => Object.entries(answers).filter(([, a]) => a === want).map(([id]) => Number(id));

  function finish() {
    const likes = idsOf("like");
    const dislikes = idsOf("dislike");
    const interested = idsOf("interested");
    const uninterested = idsOf("uninterested");
    update((s) => ({
      ...s,
      onboarded: true,
      likes: [...new Set([...s.likes, ...likes])],
      dislikes: [...new Set([...s.dislikes, ...dislikes])],
      seen: [...new Set([...s.seen, ...likes, ...dislikes])],
      // 有興趣 → 直接放進「想看」片單；沒興趣 → 之後不再推薦
      watchlist: [...new Set([...s.watchlist, ...interested])],
      notInterested: [...new Set([...s.notInterested, ...uninterested])],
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
        <button onClick={finish} className="btn-glow mt-8 w-full rounded-full py-2.5 sm:py-3">
          開始看推薦
        </button>
      </section>
    );
  }

  const liked = idsOf("like").length;
  const wanted = idsOf("interested").length;

  return (
    <section className="mx-auto max-w-md">
      {cloud && !user && (
        <div className="glass pop-in mb-5 flex items-center gap-3 rounded-[var(--radius)] p-3">
          <span className="text-2xl" aria-hidden>
            👋
          </span>
          <p className="min-w-0 flex-1 text-sm">
            <span className="font-bold">已經有帳號了嗎？</span>
            <span className="block text-xs text-muted">登入後直接看推薦，不用再建一次口味。</span>
          </p>
          <Link href="/login" className="btn-glow shrink-0 rounded-full px-4 py-1.5 text-sm">
            登入
          </Link>
        </div>
      )}
      <p className="text-sm text-muted">步驟 1 / 2　口味快速建檔</p>
      <h1 className="font-display mt-1 text-3xl font-black">這些電影你<span className="text-gradient">喜歡</span>嗎？</h1>
      <p className="mt-1 text-sm text-muted">看過就說喜不喜歡；沒看過也可以告訴我們有沒有興趣。</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={movies.length} aria-valuenow={index}>
        <div className="bar-gradient h-full rounded-full transition-all duration-500" style={{ width: `${movies.length ? (index / movies.length) * 100 : 0}%` }} />
      </div>

      {!movies.length && <MascotMessage text="小影正在挑幾部電影給你…" loading className="mt-10" />}

      {current && (
        <div ref={cardRef} className="mt-4 scroll-mt-20 sm:mt-6">
          <div key={current.id} className={leaving ? `fly-${leaving}` : "pop-in"}>
            <div
              className={`relative mx-auto w-[clamp(8rem,26svh,16rem)] cursor-grab touch-none select-none active:cursor-grabbing ${drag ? "" : "transition-transform duration-200"}`}
              style={drag ? { transform: `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 20}deg)` } : undefined}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              // 擋掉瀏覽器原生的「拖曳圖片」，否則會中斷滑動
              onDragStart={(e) => e.preventDefault()}
            >
              <Poster movie={current} priority />
              {stamp === "like" && <span className="bounce-in absolute left-3 top-3 rotate-[-12deg] rounded-lg border-2 border-green-400 bg-black/50 px-3 py-1 text-lg font-black text-green-400">喜歡 👍</span>}
              {stamp === "dislike" && <span className="bounce-in absolute right-3 top-3 rotate-[12deg] rounded-lg border-2 border-red-400 bg-black/50 px-3 py-1 text-lg font-black text-red-400">不喜歡 👎</span>}
              {stamp === "interested" && <span className="bounce-in absolute left-1/2 top-3 -translate-x-1/2 rounded-lg border-2 border-accent bg-black/50 px-3 py-1 text-lg font-black text-accent">有興趣 ✨</span>}
              {stamp === "uninterested" && <span className="bounce-in absolute left-1/2 top-3 -translate-x-1/2 rounded-lg border-2 border-zinc-400 bg-black/50 px-3 py-1 text-lg font-black text-zinc-300">沒興趣 💤</span>}
              {stamp === "skip" && <span className="bounce-in absolute bottom-3 left-1/2 -translate-x-1/2 rounded-lg border-2 border-zinc-400 bg-black/50 px-3 py-1 text-lg font-black text-zinc-300">跳過 ⏭</span>}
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
          <p className="mt-4 text-xs font-semibold tracking-wider text-muted sm:mt-6">看過的話</p>
          <div className="mt-1.5 grid grid-cols-2 gap-3">
            <button onClick={() => answer("dislike")} className="press glass rounded-full py-2.5 sm:py-3 hover:border-red-400">
              👎 不喜歡
            </button>
            <button onClick={() => answer("like")} className="btn-glow rounded-full py-2.5 sm:py-3">
              👍 喜歡
            </button>
          </div>
          <p className="mt-3 text-xs font-semibold tracking-wider text-muted sm:mt-4">沒看過的話</p>
          <div className="mt-1.5 grid grid-cols-3 gap-3">
            <button onClick={() => answer("uninterested")} className="press glass rounded-full py-2.5 sm:py-3 text-muted hover:border-zinc-400">
              💤 沒興趣
            </button>
            <button onClick={() => answer("skip")} className="press glass rounded-full py-2.5 sm:py-3 text-muted">
              跳過
            </button>
            <button onClick={() => answer("interested")} className="press glass rounded-full border-accent/60 py-3 text-accent hover:bg-accent/10">
              ✨ 有興趣
            </button>
          </div>
          <p className="mt-3 text-center text-xs text-muted">
            {index + 1} / {movies.length}　也可以滑動海報：→ 喜歡　← 不喜歡　↑ 有興趣　↓ 跳過
          </p>
          <p className="mt-1 hidden text-center text-xs text-muted md:block">鍵盤：← 不喜歡　→ 喜歡　↑ 有興趣　X 沒興趣　↓ 跳過
          </p>
        </div>
      )}

      {done && (
        <div className="mt-10 text-center">
          <p className="text-lg">
            你喜歡其中 <strong className="text-accent">{liked}</strong> 部
            {wanted > 0 && (
              <>
                ，對 <strong className="text-accent">{wanted}</strong> 部有興趣
              </>
            )}
          </p>
          {wanted > 0 && <p className="mt-2 text-sm text-muted">有興趣的片已經幫你放進「片單 → 想看」。</p>}
          {liked === 0 && wanted === 0 && <p className="mt-2 text-sm text-muted">沒有喜歡的也沒關係，我們會先推薦口碑最好的片，再從你的評分慢慢學習。</p>}
          <button onClick={() => setStep("platforms")} className="btn-glow mt-6 w-full rounded-full py-2.5 sm:py-3">
            下一步：選擇平台
          </button>
        </div>
      )}
    </section>
  );
}
