import type { SearchIntent } from "./types";
import { GENRES } from "./genres";

/** 中文關鍵字 → TMDB 類型 id */
const GENRE_WORDS: [RegExp, number[]][] = [
  [/輕鬆|好笑|搞笑|喜劇|開心|療癒|放空/, [35]],
  [/動作|打鬥|爽片|刺激/, [28]],
  [/冒險/, [12]],
  [/動畫|卡通|動漫/, [16]],
  [/犯罪|黑幫|警匪/, [80]],
  [/紀錄/, [99]],
  [/劇情|感人|催淚|想哭/, [18]],
  [/家庭|闔家|小孩|親子/, [10751]],
  [/奇幻|魔法/, [14]],
  [/歷史|史詩/, [36]],
  [/恐怖|嚇人|鬼/, [27]],
  [/音樂|歌舞/, [10402]],
  [/懸疑|推理|燒腦|反轉/, [9648]],
  [/愛情|浪漫|約會|戀愛/, [10749]],
  [/科幻|太空|未來|外星/, [878]],
  [/驚悚|緊張/, [53]],
  [/戰爭/, [10752]],
  [/西部/, [37]],
];

const LANG_WORDS: [RegExp, string][] = [
  [/日本|日片|日影/, "ja"],
  [/韓國|韓片|韓影/, "ko"],
  [/台灣|國片/, "zh"],
  [/香港|港片/, "cn"],
  [/美國|好萊塢|歐美|英語/, "en"],
  [/法國|法片/, "fr"],
];

const CN_NUM: Record<string, number> = { 一: 1, 兩: 2, 二: 2, 三: 3, 半: 0.5 };

function parseRuntime(q: string): number | null {
  const m = q.match(/(\d+(?:\.\d+)?|[一兩二三])\s*(個)?\s*(半)?\s*(小時|hr|h)\s*(內|以內|以下|左右)?/i);
  if (m) {
    const base = CN_NUM[m[1]] ?? Number(m[1]);
    return Math.round((base + (m[3] ? 0.5 : 0)) * 60);
  }
  const min = q.match(/(\d{2,3})\s*分鐘/);
  if (min) return Number(min[1]);
  if (/短一點|短片|不要太長/.test(q)) return 110;
  return null;
}

function parseYears(q: string): { minYear: number | null; maxYear: number | null } {
  const decade = q.match(/(\d{2})\s*年代/);
  if (decade) {
    const d = Number(decade[1]);
    const start = d >= 30 ? 1900 + d : 2000 + d;
    return { minYear: start, maxYear: start + 9 };
  }
  if (/最新|新片|近期|最近/.test(q)) return { minYear: new Date().getFullYear() - 2, maxYear: null };
  if (/經典|老片/.test(q)) return { minYear: null, maxYear: 2005 };
  return { minYear: null, maxYear: null };
}

/** 沒有 AI 金鑰時的規則式解析 */
export function parseIntentRules(query: string): SearchIntent {
  const q = query.trim();
  const genres: number[] = [];
  const excludeGenres: number[] = [];

  for (const [re, ids] of GENRE_WORDS) {
    const m = q.match(re);
    if (!m) continue;
    const idx = q.indexOf(m[0]);
    const before = q.slice(Math.max(0, idx - 3), idx);
    if (/不要|不想|別|不看/.test(before)) excludeGenres.push(...ids);
    else genres.push(...ids);
  }

  const languages = LANG_WORDS.filter(([re]) => re.test(q)).map(([, l]) => l);
  const { minYear, maxYear } = parseYears(q);
  const maxRuntime = parseRuntime(q);

  const keywords = q
    .split(/[\s,，、。！!？?]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && w.length <= 8);

  const parts: string[] = [];
  const LANG_NAMES: Record<string, string> = { ja: "日本", ko: "韓國", zh: "華語", cn: "粵語", en: "英語", fr: "法國" };
  if (genres.length) parts.push([...new Set(genres)].map((g) => GENRES[g]).join("、"));
  if (excludeGenres.length) parts.push("不要" + [...new Set(excludeGenres)].map((g) => GENRES[g]).join("、"));
  if (maxRuntime) parts.push(`${maxRuntime} 分鐘內`);
  if (languages.length) parts.push(languages.map((l) => LANG_NAMES[l] ?? l).join("、") + "片");
  if (minYear || maxYear) parts.push(`年份 ${minYear ?? "不限"}–${maxYear ?? "今"}`);

  return {
    genres: [...new Set(genres)],
    excludeGenres: [...new Set(excludeGenres)],
    maxRuntime,
    minYear,
    maxYear,
    languages,
    keywords,
    summary: parts.length ? parts.join("，") : `依「${q}」找相近的片`,
  };
}
