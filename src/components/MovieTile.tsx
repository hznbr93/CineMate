import Link from "next/link";
import type { Movie } from "@/lib/types";
import { genreNames } from "@/lib/genres";
import { Poster } from "./Poster";

/** 精簡的海報卡：搜尋結果、片單、相似推薦用 */
export function MovieTile({ movie, children, priority = false, index = 0 }: { movie: Movie; children?: React.ReactNode; priority?: boolean; index?: number }) {
  return (
    <article className="rise flex flex-col gap-2" style={{ "--i": Math.min(index, 12) } as React.CSSProperties}>
      <Link href={`/movie/${movie.id}`} className="group block">
        <Poster movie={movie} className="transition duration-300 group-hover:-translate-y-1.5" priority={priority} />
        <h3 className="mt-2 line-clamp-2 font-bold leading-snug transition-colors group-hover:text-accent">{movie.title}</h3>
      </Link>
      <p className="text-xs text-muted">
        {[movie.year, genreNames(movie.genres, 2).join("・"), movie.rating ? `★ ${movie.rating.toFixed(1)}` : null]
          .filter(Boolean)
          .join("　")}
      </p>
      {children}
    </article>
  );
}

export function TileGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">{children}</div>;
}
