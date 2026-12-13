import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getMovie, getNowPlaying, getPool } from "@/lib/tmdb";
import { rankList } from "@/lib/recommend";
import { genreNames, COUNTRY_NAMES } from "@/lib/genres";
import { Poster } from "@/components/Poster";
import { ProviderChips } from "@/components/MovieMeta";
import { MovieActions } from "@/components/MovieActions";
import { MovieTile, TileGrid } from "@/components/MovieTile";

type Props = { params: Promise<{ id: string }> };

export default function MoviePage({ params }: Props) {
  return (
    <Suspense fallback={<p className="py-20 text-center text-muted">載入電影資料…</p>}>
      <MovieDetail params={params} />
    </Suspense>
  );
}

async function MovieDetail({ params }: Props) {
  const { id: raw } = await params;
  // 相似片排序會用到「今年」計算新鮮度，必須在請求時才計算
  await connection();
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const [movie, nowPlaying, pool] = await Promise.all([getMovie(id), getNowPlaying(), getPool()]);
  if (!movie) notFound();

  const inTheaters = nowPlaying.movies.some((m) => m.id === id);
  // 相似片：以這部片當作唯一喜歡的片，對片庫排序
  const similar = rankList(
    pool.filter((m) => m.id !== id),
    [movie],
    { likes: [id], dislikes: [], ratings: {}, seen: [], notInterested: [], platforms: [] },
  )
    .slice(0, 6)
    .map((r) => r.movie);

  const facts: [string, string | null][] = [
    ["上映", movie.releaseDate ?? (movie.year ? String(movie.year) : null)],
    ["片長", movie.runtime ? `${movie.runtime} 分鐘` : null],
    ["類型", genreNames(movie.genres, 5).join("、") || null],
    ["導演", movie.directors?.join("、") || null],
    ["主演", movie.cast?.slice(0, 6).join("、") || null],
    ["國家", movie.countries?.map((c) => COUNTRY_NAMES[c] ?? c).join("、") || null],
    ["評分", movie.rating ? `★ ${movie.rating.toFixed(1)}（${movie.voteCount.toLocaleString()} 人評分）` : null],
  ];

  return (
    <div className="space-y-10">
      <Link href="/" className="text-sm text-muted hover:text-accent">
        ← 回到今晚推薦
      </Link>

      <section className="grid gap-8 md:grid-cols-[260px_1fr]">
        <Poster movie={movie} priority className="mx-auto w-52 md:w-full" />
        <div className="space-y-5">
          <div>
            <h1 className="font-display neon-text text-3xl font-bold md:text-4xl">{movie.title}</h1>
            {movie.originalTitle !== movie.title && <p className="mt-1 text-muted">{movie.originalTitle}</p>}
          </div>

          {inTheaters && (
            <Link href="/theaters" className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-fg">
              🎬 院線上映中，查附近影城場次 →
            </Link>
          )}

          <p className="leading-relaxed">{movie.overview || "暫無劇情簡介。"}</p>

          <dl className="grid grid-cols-[4rem_1fr] gap-x-4 gap-y-2 text-sm">
            {facts
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>

          <div className="space-y-2">
            <h2 className="text-sm text-muted">台灣可觀看平台</h2>
            <ProviderChips movie={movie} empty="目前沒有台灣串流平台上架（或資料尚未更新）" />
          </div>

          <MovieActions id={movie.id} />
        </div>
      </section>

      {movie.trailerKey && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">預告片</h2>
          <div className="aspect-video overflow-hidden rounded-[var(--radius)] border border-line">
            <iframe
              className="h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${movie.trailerKey}`}
              title={`${movie.title} 預告片`}
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          </div>
        </section>
      )}

      {similar.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold">喜歡這部，也可以看看</h2>
          <TileGrid>
            {similar.map((m) => (
              <MovieTile key={m.id} movie={m} />
            ))}
          </TileGrid>
        </section>
      )}
    </div>
  );
}
