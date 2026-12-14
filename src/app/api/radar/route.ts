import { NextResponse } from "next/server";
import { getMovies, getNowPlaying, getOverseas } from "@/lib/tmdb";
import { rankList, tasteIds } from "@/lib/recommend";
import type { TasteProfile } from "@/lib/types";

/** POST /api/radar  body: { kind: "now" | "overseas", profile } */
export async function POST(req: Request) {
  const { kind, profile } = (await req.json()) as { kind: "now" | "overseas"; profile: TasteProfile };
  const { movies, demo } = kind === "overseas" ? await getOverseas() : await getNowPlaying();
  const known = await getMovies(tasteIds(profile));
  return NextResponse.json({ items: rankList(movies, known, profile), demo });
}
