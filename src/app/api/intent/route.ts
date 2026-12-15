import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { GENRES } from "@/lib/genres";
import { parseIntentRules, topicIntent } from "@/lib/intent-rules";
import { findKeyword } from "@/lib/tmdb";
import { clientIp } from "@/lib/server/auth";
import { rateLimiter } from "@/lib/server/rate-limit";
import type { SearchIntent } from "@/lib/types";

const IntentSchema = z.object({
  genres: z.array(z.number().int()),
  excludeGenres: z.array(z.number().int()),
  maxRuntime: z.number().int().nullable(),
  minYear: z.number().int().nullable(),
  maxYear: z.number().int().nullable(),
  languages: z.array(z.string()),
  keywords: z.array(z.string()),
  summary: z.string(),
});

const GENRE_LIST = Object.entries(GENRES)
  .map(([id, name]) => `${id}=${name}`)
  .join(", ");

const SYSTEM = `你是電影推薦 App「影伴 CineMate」的搜尋解析器。把使用者用中文描述的觀影情境，轉成結構化篩選條件。

規則：
- genres / excludeGenres 只能用這些 TMDB 類型 id：${GENRE_LIST}。依情境推斷（例如「輕鬆」→喜劇，「想哭」→劇情），使用者說不要的放進 excludeGenres。
- maxRuntime 單位分鐘，沒提到時間就給 null。「兩小時內」= 120。
- minYear / maxYear 是上映年份範圍，沒提到就 null。「90 年代」= 1990–1999，「2026」或「2026 年」= 2026–2026，「2020 以後」= 2020 起，「今年」「去年」換算成年份，「最近」= 今年減 2 年起。
- languages 用 ISO 639-1 代碼（日本→ja、韓國→ko、泰國→th、台灣→zh、美國→en），沒提到就空陣列。
- keywords 放 1–5 個英文 TMDB 關鍵字風格的主題詞（例如 time travel, heist, coming of age），幫助比對劇情。
- summary 用繁體中文一句話（20 字內）說明你理解的需求，例如「兩小時內、輕鬆的日本動畫」。
- 只根據使用者的描述推斷，不確定的欄位留空。`;

/** AI 呼叫上限：同一個 IP 10 分鐘最多 20 次，超過就用關鍵字解析（使用者仍拿得到結果，成本不會失控） */
const aiAllowed = rateLimiter(20, 10 * 60 * 1000);

/** 同一句話（同一年）不重複問 AI；最多記 500 句，超過時丟掉最舊的 */
const cache = new Map<string, SearchIntent>();
const CACHE_MAX = 500;

/** 關鍵字解析；整句看不懂時，再試試是不是 TMDB 的英文題材標籤（例如直接輸入 cancer） */
async function byRules(q: string): Promise<SearchIntent> {
  const intent = parseIntentRules(q);
  if (!intent.unknown) return intent;
  const id = await findKeyword(q);
  return id ? { ...intent, topics: [id], unknown: false, summary: `${q} 題材` } : intent;
}

/** POST /api/intent  body: { query } → { intent, source: "ai" | "rules" } */
export async function POST(req: Request) {
  const { query } = (await req.json().catch(() => ({}))) as { query?: string };
  const q = (query ?? "").trim().slice(0, 300);
  if (!q) return NextResponse.json({ error: "query is required" }, { status: 400 });

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ intent: await byRules(q), source: "rules" });
  }
  const key = `${new Date().getFullYear()}|${q}`;
  const cached = cache.get(key);
  if (cached) return NextResponse.json({ intent: cached, source: "ai" });
  if (!aiAllowed(await clientIp())) return NextResponse.json({ intent: await byRules(q), source: "rules" });

  try {
    const client = new Anthropic();
    const response = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 2000,
      output_config: { effort: "low", format: zodOutputFormat(IntentSchema) },
      system: SYSTEM,
      messages: [{ role: "user", content: `今年是 ${new Date().getFullYear()} 年。使用者的需求：${q}` }],
    });

    const parsed = response.stop_reason === "refusal" ? null : response.parsed_output;
    if (!parsed) return NextResponse.json({ intent: await byRules(q), source: "rules" });

    const valid = (ids: number[]) => ids.filter((id) => id in GENRES);
    const intent: SearchIntent = {
      ...parsed,
      genres: valid(parsed.genres),
      excludeGenres: valid(parsed.excludeGenres),
      ...topicIntent(q).fields,
    };
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, intent);
    return NextResponse.json({ intent, source: "ai" });
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      console.error(`[intent] Claude API error ${error.status}:`, error.message);
    } else {
      console.error("[intent]", error);
    }
    // AI 失敗時退回規則式解析，使用者仍拿得到結果
    return NextResponse.json({ intent: await byRules(q), source: "rules" });
  }
}
