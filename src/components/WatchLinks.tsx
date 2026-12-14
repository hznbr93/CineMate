"use client";
import type { Movie } from "@/lib/types";
import { actions, useStore } from "@/lib/store";
import { sessionStart } from "@/lib/watch-check";

/**
 * 詳情頁的「台灣可觀看平台」：每個平台都能點，開啟 TMDB 的觀看頁（各平台的深層連結由 JustWatch 提供）。
 * 點下去時記住這部片，下次回到首頁會問「看完了嗎？」。
 */
export function WatchLinks({ movie }: { movie: Movie }) {
  const { update } = useStore();
  if (!movie.providers?.length) return <p className="text-xs text-muted">目前沒有台灣串流平台上架（或資料尚未更新）</p>;

  const href = `https://www.themoviedb.org/movie/${movie.id}/watch?locale=TW`;
  const remember = () => {
    sessionStart();
    update(actions.watching({ id: movie.id, title: movie.title, poster: movie.poster, at: new Date().toISOString() }));
  };

  return (
    <div className="space-y-1.5">
      <ul className="flex flex-wrap gap-2" aria-label="可觀看平台">
        {movie.providers.map((p) => (
          <li key={p.id}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={remember}
              className="press inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-3 py-1 text-sm pointer-coarse:min-h-9 hover:border-accent hover:text-accent"
            >
              {p.name}
              <span aria-hidden className="text-xs">↗</span>
              <span className="sr-only">（在新分頁開啟觀看連結）</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">點平台開啟觀看連結（由 JustWatch 提供）。</p>
    </div>
  );
}
