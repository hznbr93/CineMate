import "server-only";
import { NextResponse } from "next/server";
import { dbEnabled } from "./db";

export const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** 資料庫停用（例如部署在 Vercel）時回傳 503，前端會維持訪客模式 */
export const disabled = () => (dbEnabled() ? null : fail(503, "這個環境沒有開啟帳號功能，目前為訪客模式。"));

export async function readJson<T>(req: Request): Promise<Partial<T>> {
  try {
    return (await req.json()) as Partial<T>;
  } catch {
    return {};
  }
}
