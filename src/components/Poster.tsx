import Image from "next/image";
import type { Movie } from "@/lib/types";

/** 有 TMDB 海報就顯示海報；示範模式則用片名產生色塊海報 */
export function Poster({ movie, className = "", priority = false }: { movie: Movie; className?: string; priority?: boolean }) {
  if (movie.poster) {
    return (
      <div className={`poster-zoom relative aspect-[2/3] overflow-hidden rounded-[var(--radius)] bg-surface-2 poster-shadow ${className}`}>
        <Image src={movie.poster} alt={`${movie.title} 海報`} fill sizes="(max-width: 768px) 45vw, 220px" className="object-cover" priority={priority} unoptimized />
      </div>
    );
  }
  const hue = (movie.id * 47) % 360;
  return (
    <div
      role="img"
      aria-label={`${movie.title} 海報`}
      className={`relative flex aspect-[2/3] flex-col justify-end overflow-hidden rounded-[var(--radius)] p-3 poster-shadow ${className}`}
      style={{ background: `linear-gradient(160deg, hsl(${hue} 45% 32%), hsl(${(hue + 40) % 360} 55% 12%))` }}
    >
      <span className="font-display text-lg font-bold leading-tight text-white drop-shadow">{movie.title}</span>
      <span className="text-xs text-white/70">
        {movie.originalTitle} · {movie.year}
      </span>
    </div>
  );
}
