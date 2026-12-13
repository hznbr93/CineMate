import type { Movie } from "@/lib/types";
import { genreNames } from "@/lib/genres";

export function MovieMeta({ movie }: { movie: Movie }) {
  const parts = [
    movie.year,
    movie.runtime ? `${movie.runtime} 分鐘` : null,
    genreNames(movie.genres, 3).join("・"),
    movie.rating ? `★ ${movie.rating.toFixed(1)}` : null,
  ].filter(Boolean);
  return <p className="text-sm text-muted">{parts.join("　")}</p>;
}

export function ProviderChips({ movie, empty = "台灣串流平台暫無" }: { movie: Movie; empty?: string }) {
  if (!movie.providers) return null;
  if (!movie.providers.length) return <p className="text-xs text-muted">{empty}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="可觀看平台">
      {movie.providers.map((p) => (
        <li key={p.id} className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-xs">
          {p.name}
        </li>
      ))}
    </ul>
  );
}
