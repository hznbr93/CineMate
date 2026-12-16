import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { GENRES } from "@/lib/genres";
import { resolveIntent } from "@/lib/hybrid";
import { findKeyword } from "@/lib/tmdb";
import { clientIp } from "@/lib/server/auth";
import { rateLimiter } from "@/lib/server/rate-limit";
import type { SearchIntent } from "@/lib/types";

const IntentSchema = z.object({
  genres: z.array(z.number().int()),
  excludeGenres: z.array(z.number().int()),
  maxRuntime: z.number().int().nullable(),

  languages: z.array(z.string()),
  keywords: z.array(z.string()),

});

const GENRE_LIST = Object.entries(GENRES)
  .map(([id, name]) => `${id}=${name}`)
  .join(", ");

const SYSTEM = `你是電影推薦 App「影伴 CineMate」的搜尋解析器。把使用者用中文描述的觀影情境，轉成結構化篩選條件。

規則：
- genres / excludeGenres 只能用這些 TMDB 類型 id：${GENRE_LIST}。依情境推斷（例如「輕鬆」→喜劇，「想哭」→劇情），使用者說不要的放進 excludeGenres。
- maxRuntime 單位分鐘，沒提到時間就給 null。「兩小時內」= 120。
- languages 用 ISO 639-1 代碼（日本→ja、韓國→ko、泰國→th、台灣→zh、美國→en），沒提到就空陣列。
- keywords 放 1–5 個英文 TMDB 關鍵字風格的主題詞（例如 time travel, heist, coming of age），幫助比對劇情。
- 不輸出片名、人物、年份或電影編號。不能理解就全部留空。
- 只根據使用者的描述推斷，不確定的欄位留空。`;

/** AI 呼叫上限：同一個 IP 10 分鐘最多 20 次，超過就用關鍵字解析（使用者仍拿得到結果，成本不會失控） */
const aiAllowed = rateLimiter(20, 10 * 60 * 1000);

type Result = { intent: SearchIntent; source: "rules" | "ai" };
const cache = new Map<string, { expires: number; value: Result }>();

async function resolve(q: string): Promise<Result> {
  const intent = await resolveIntent(q);
  const local: Result = { intent, source: "rules" };
  if (intent.direct || !intent.unknown || !process.env.ANTHROPIC_API_KEY || !aiAllowed(await clientIp())) return local;
  try {
    const client = new Anthropic({ timeout: 8500, maxRetries: 0 });
    const response = await client.messages.parse({
      model: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
      max_tokens: 1000,
      output_config: { effort: "low", format: zodOutputFormat(IntentSchema) },
      system: SYSTEM,
      messages: [{ role: "user", content: q }],
    });
    const parsed = response.parsed_output;
    if (!parsed || response.stop_reason === "refusal") return local;
    const valid = (ids: number[]) => ids.filter(id => id in GENRES);
    const genres = valid(parsed.genres);
    const excludeGenres = valid(parsed.excludeGenres);
    const languages = parsed.languages.filter(l => /^[a-z]{2}$/.test(l));
    const keywords = parsed.keywords.filter(k => /^[a-z -]{2,40}$/i.test(k)).slice(0,3);
    const resolved = await Promise.all(keywords.map(findKeyword));
    const topics = resolved.filter((id): id is number => !!id);
    const maxRuntime = parsed.maxRuntime && parsed.maxRuntime > 0 && /分鐘|小時|hours?/i.test(q) ? parsed.maxRuntime : null;
    if (!genres.length && !topics.length && !languages.length && !maxRuntime && !excludeGenres.length) return local;
    const summary = [...genres.map(g => GENRES[g]), ...excludeGenres.map(g => "排除" + GENRES[g]),
      ...languages, ...keywords.filter((_, i) => resolved[i]), maxRuntime && maxRuntime + " 分鐘內"].filter(Boolean).join("、");
    return { source: "ai", intent: { ...intent, unknown: false, genres, excludeGenres, languages,
      keywords, topics, maxRuntime, summary } };
  } catch {
    return local;
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const q = typeof body?.query === "string" ? body.query.normalize("NFKC").trim().slice(0,300) : "";
  if (!q) return NextResponse.json({ error: "query is required" }, { status: 400 });
  const cached = cache.get(q);
  if (cached && cached.expires > Date.now()) return NextResponse.json(cached.value);
  try {
    const value = await resolve(q);
    if (!value.intent.unknown && value.intent.movies?.length !== 0) {
      if (cache.size >= 500) cache.delete(cache.keys().next().value!);
      cache.set(q, { expires: Date.now() + 900000, value });
    }
    return NextResponse.json(value);
  } catch {
    return NextResponse.json({ error: "電影資料暫時無法取得，請稍後再試。" }, { status: 503 });
  }
}
