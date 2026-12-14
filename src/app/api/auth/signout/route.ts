import { NextResponse } from "next/server";
import { dbEnabled } from "@/lib/server/db";
import { endSession } from "@/lib/server/auth";

/** POST /api/auth/signout */
export async function POST() {
  if (dbEnabled()) await endSession();
  return NextResponse.json({ ok: true });
}
