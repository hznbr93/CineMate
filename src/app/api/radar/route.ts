import { NextResponse } from "next/server";
import { getMovies, getNowPlaying, getOverseas } from "@/lib/tmdb";
import { rankList } from "@/lib/recommend";
import type { TasteProfile } from "@/lib/types";

/** POST /api/radar  body: { kind: "now" | "overseas", profile } */
export async function POST(req: Request) {
  const { kind, profile } = (await req.json()) as { kind: "now" | "overseas"; profile: TasteProfile };
  const { movies, demo } = kind === "overseas" ? await getOverseas() : await getNowPlaying();
  const knownIds = [...new Set([...profile.likes, ...profile.dislikes, ...Object.keys(profile.ratings).map(Number)])];
  const known = await getMovies(knownIds.slice(0, 40));
  return NextResponse.json({ items: rankList(movies, known, profile), demo });
}
