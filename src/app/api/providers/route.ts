import { NextResponse } from "next/server";
import { getProviders, isDemoMode } from "@/lib/tmdb";

export async function GET() {
  return NextResponse.json({ providers: await getProviders(), demo: isDemoMode() });
}
