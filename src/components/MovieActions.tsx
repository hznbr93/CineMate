"use client";
import { actions, useStore } from "@/lib/store";
import { Stars } from "./Stars";

/** 詳情頁的操作：想看、評分（看過）、喜歡／不喜歡、不感興趣 */
export function MovieActions({ id }: { id: number }) {
  const { state, update } = useStore();
  const inList = state.watchlist.includes(id);
  const seen = state.seen.includes(id);
  const liked = state.likes.includes(id);
  const disliked = state.dislikes.includes(id);
  const hidden = state.notInterested.includes(id);
  const rating = state.ratings[id] ?? 0;

  const chip = (on: boolean) =>
    `rounded-full border px-4 py-2 text-sm transition ${on ? "border-accent bg-accent text-accent-fg" : "border-line hover:border-accent"}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => update(actions.watchlist(id, !inList))} className={chip(inList)} aria-pressed={inList}>
          {inList ? "✓ 已加入想看" : "＋ 想看"}
        </button>
        <button onClick={() => update(actions.seen(id, !seen))} className={chip(seen)} aria-pressed={seen}>
          {seen ? "✓ 看過了" : "看過了"}
        </button>
        <button onClick={() => update(liked ? (s) => ({ ...s, likes: s.likes.filter((x) => x !== id) }) : actions.like(id))} className={chip(liked)} aria-pressed={liked}>
          👍 喜歡
        </button>
        <button onClick={() => update(disliked ? (s) => ({ ...s, dislikes: s.dislikes.filter((x) => x !== id) }) : actions.dislike(id))} className={chip(disliked)} aria-pressed={disliked}>
          👎 不喜歡
        </button>
        <button
          onClick={() => update(hidden ? (s) => ({ ...s, notInterested: s.notInterested.filter((x) => x !== id) }) : actions.notInterested(id))}
          className={chip(hidden)}
          aria-pressed={hidden}
        >
          {hidden ? "已設為不推薦" : "不感興趣"}
        </button>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted">我的評分</span>
        <Stars value={rating} onChange={(v) => update(actions.rate(id, v))} />
        {rating > 0 && <span className="text-sm text-muted">{rating} / 5</span>}
      </div>
    </div>
  );
}
