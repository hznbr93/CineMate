import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getMovie, getPool } from "@/lib/tmdb";
import { getShowingNow } from "@/lib/server/now-playing";
import { rankList } from "@/lib/recommend";
import { genreNames, COUNTRY_NAMES } from "@/lib/genres";
import { Poster } from "@/components/Poster";
import { WatchLinks } from "@/components/WatchLinks";
import { MovieActions } from "@/components/MovieActions";
import { MovieTile, TileGrid } from "@/components/MovieTile";
import { MascotMessage } from "@/components/MascotLoading";

type Props = { params: Promise<{ id: string }> };

/** 每部片自己的標題與分享預覽：「片名（年份）在哪看・類似推薦」，承接「XX 在哪看」的搜尋 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = Number((await params).id);
  const movie = Number.isInteger(id) && id > 0 ? await getMovie(id).catch(() => null) : null;
  if (!movie) return { title: "找不到這部電影" };
  const where = movie.providers?.length ? `台灣可在 ${movie.providers.map((p) => p.name).join("、")} 觀看。` : "";
  const description = `${where}${movie.overview}`.slice(0, 150) || `${movie.title} 的劇情、演員、評分與類似推薦。`;
  const title = `${movie.title}${movie.year ? `（${movie.year}）` : ""}在哪看・劇情・類似推薦`;
  return {
    title,
    description,
    openGraph: { title, description, type: "video.movie", images: movie.poster ? [movie.poster] : [] },
  };
}

export default function MoviePage({ params }: Props) {
  return (
    <Suspense fallback={<MascotMessage text="小影正在翻電影資料…" loading className="py-20" />}>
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

  const [movie, nowPlaying, pool] = await Promise.all([getMovie(id), getShowingNow(), getPool()]);
  if (!movie) notFound();

  const showing = nowPlaying.movies.find((m) => m.id === id);
  const inTheaters = !!showing;
  // 台灣上映日：院線上映中的用官方票房紀錄（重映時是這一輪的日期），否則用 TMDB 登記的台灣首映日
  const tw = showing?.twRelease;
  // 相似片：以這部片當作唯一喜歡的片，對片庫排序
  const similar = rankList(
    pool.filter((m) => m.id !== id),
    [movie],
    { likes: [id], dislikes: [], ratings: {}, seen: [], notInterested: [], platforms: [] },
  )
    .slice(0, 6)
    .map((r) => r.movie);

  const facts: [string, string | null][] = [
    ["台灣上映", tw ? `${tw.date}${tw.rerelease ? "（重映）" : ""}` : (movie.twFirst ?? null)],
    ["全球首映", movie.releaseDate ?? (movie.year ? String(movie.year) : null)],
    ["片長", movie.runtime ? `${movie.runtime} 分鐘` : null],
    ["類型", genreNames(movie.genres, 5).join("、") || null],
    ["導演", movie.directors?.join("、") || null],
    ["主演", movie.cast?.slice(0, 6).join("、") || null],
    ["國家", movie.countries?.map((c) => COUNTRY_NAMES[c] ?? c).join("、") || null],
    ["評分", movie.rating ? `★ ${movie.rating.toFixed(1)}（${movie.voteCount.toLocaleString()} 人評分）` : null],
  ];

  return (
    <div className="space-y-10">
      {movie.backdrop && (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[70vh] overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- 純裝飾的模糊背景，不需要圖片最佳化 */}
          <img src={movie.backdrop} alt="" className="page-enter h-full w-full scale-110 object-cover opacity-40 blur-sm" />
          <div className="absolute inset-0 bg-gradient-to-b from-bg/40 via-bg/75 to-bg" />
        </div>
      )}
      <Link href="/" className="tap press inline-block text-sm text-muted hover:text-accent">
        ← 回到今晚推薦
      </Link>

      <section className="grid gap-8 md:grid-cols-[260px_1fr]">
        <div className="pop-in mx-auto w-52 md:w-full">
          <Poster movie={movie} priority className="ring-1 ring-white/10" />
        </div>
        <div className="space-y-5">
          <div>
            <h1 className="font-display text-gradient text-4xl font-black md:text-5xl">{movie.title}</h1>
            {movie.originalTitle !== movie.title && <p className="mt-1 text-muted">{movie.originalTitle}</p>}
          </div>

          {inTheaters && (
            <Link href="/theaters" className="inline-flex items-center gap-2 btn-glow rounded-full px-4 py-2 text-sm">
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
            <WatchLinks movie={movie} />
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
