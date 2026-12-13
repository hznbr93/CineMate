import { NextResponse } from "next/server";
import { getOnboardingMovies, isDemoMode } from "@/lib/tmdb";

export async function GET() {
  return NextResponse.json({ movies: await getOnboardingMovies(), demo: isDemoMode() });
}
