import { moods } from "./moods";
import type { SearchIntent } from "./types";
import { GENRES } from "./genres";
import { findTopics } from "./topics";

/** 中文關鍵字 → TMDB 類型 id */
const GENRE_WORDS: [RegExp, number[]][] = [
  [/輕鬆|好笑|搞笑|喜劇|開心|放空/, [35]],
  [/動作|打鬥|刺激/, [28]],
  [/冒險/, [12]],
  [/動畫|卡通|動漫/, [16]],
  [/犯罪|黑幫|警匪/, [80]],
  [/紀錄/, [99]],
  [/劇情|感人|想哭/, [18]],
  [/家庭|闔家|小孩|親子/, [10751]],
  [/奇幻|魔法/, [14]],
  [/歷史|史詩/, [36]],
  [/恐怖|嚇人|鬼/, [27]],
  [/音樂|歌舞/, [10402]],
  [/懸疑|推理/, [9648]],
  [/愛情|浪漫|約會|戀愛/, [10749]],
  [/科幻|太空|未來|外星/, [878]],
  [/驚悚|緊張/, [53]],
  [/戰爭/, [10752]],
  [/西部/, [37]],
];

const LANG_WORDS: [RegExp, string][] = [
  [/日本|日片|日影/, "ja"],
  [/韓國|韓片|韓影/, "ko"],
  [/泰國|泰片|泰影/, "th"],
  [/台灣|台片|華語|(?<![韓美法泰英德中])國片/, "zh"],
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

const okYear = (y: number) => y >= 1900 && y <= new Date().getFullYear() + 2;

export function parseYears(q: string): { minYear: number | null; maxYear: number | null } {
  const now = new Date().getFullYear();
  // 2010年代、2010s
  const fullDecade = q.match(/((?:19|20)\d0)\s*(?:年代|s)/i);
  if (fullDecade) {
    const start = Number(fullDecade[1]);
    return { minYear: start, maxYear: start + 9 };
  }
  // 90 年代
  const decade = q.match(/(\d{2})\s*年代/);
  if (decade) {
    const d = Number(decade[1]);
    const start = d >= 30 ? 1900 + d : 2000 + d;
    return { minYear: start, maxYear: start + 9 };
  }
  // 2015 到 2020、2015-2020、2015～2020年
  const range = q.match(/((?:19|20)\d{2})\s*年?\s*(?:到|至|-|–|~|～)\s*((?:19|20)\d{2})/);
  if (range) {
    const [a, b] = [Number(range[1]), Number(range[2])].sort((x, y) => x - y);
    if (okYear(a) && okYear(b)) return { minYear: a, maxYear: b };
  }
  // 2020 年以後／之後／後／起、2010 年以前／之前／前
  const after = q.match(/((?:19|20)\d{2})\s*年?\s*(?:以後|之後|以来|以來|後|起)/);
  if (after && okYear(Number(after[1]))) return { minYear: Number(after[1]), maxYear: null };
  const before = q.match(/((?:19|20)\d{2})\s*年?\s*(?:以前|之前|前)/);
  if (before && okYear(Number(before[1]))) return { minYear: null, maxYear: Number(before[1]) - 1 };
  // 單一年份：2026、2026年
  const single = q.match(/(?<!\d)((?:19|20)\d{2})(?!\d)/);
  if (single && okYear(Number(single[1]))) return { minYear: Number(single[1]), maxYear: Number(single[1]) };
  if (/今年/.test(q)) return { minYear: now, maxYear: now };
  if (/去年/.test(q)) return { minYear: now - 1, maxYear: now - 1 };
  if (/前年/.test(q)) return { minYear: now - 2, maxYear: now - 2 };
  if (/經典|老片/.test(q)) return { minYear: null, maxYear: 2005 };
  return { minYear: null, maxYear: null };
}

/** 本地規則優先解析 */
export function parseIntentRules(query: string): SearchIntent {
  let q = query.trim().replace(/\baction\b/gi, "動作").replace(/\bcomedy\b/gi, "喜劇")
    .replace(/\bsci[- ]?fi\b/gi, "科幻").replace(/\bhorror\b/gi, "恐怖");
  const preferred: number[] = [];
  const descriptions: string[] = [];
  const hints: string[] = [];
  const avoid: string[] = [];
  const excluded: number[] = [];
  for (const [pattern, label, ids, words] of moods) {
    const match = pattern.exec(q);
    if (!match) continue;
    if (label === "復仇") {
      if (!/(不要|排除|不看)$/.test(q.slice(0,match.index))) hints.push(...words);
      continue; // 保留原詞供 findTopics 比對
    }
    if (/(不要|別|不想看|不看|排除)(太|很|有)?\s*$/.test(q.slice(0, match.index))) {
      excluded.push(...ids);
      avoid.push(...words);
      descriptions.push("避開" + match[0]);
    } else {
      descriptions.push(label);
      preferred.push(...ids);
      hints.push(...words);
    }
    q = q.replace(match[0], " ");
  }
  const genres: number[] = [];
  const excludeGenres: number[] = excluded;

  for (const [re, ids] of GENRE_WORDS) {
    const m = q.match(re);
    if (!m) continue;
    const idx = q.indexOf(m[0]);
    const before = q.slice(0, idx);
    if (/(?:不要|不想看?|別|不看|排除)(?:太|有)?(?:愛情|恐怖|喜劇|動作|科幻|、|和|或|\s)*$/.test(before)) excludeGenres.push(...ids);
    else genres.push(...ids);
  }

  const languages = LANG_WORDS.filter(([re]) => re.test(q)).map(([, l]) => l);
  const { minYear, maxYear } = parseYears(q);
  const maxRuntime = parseRuntime(q);

  const keywords = q
    .split(/[\s,，、。！!？?]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && w.length <= 8);

  const topics = topicIntent(q);

  const parts = descriptions;
  if (/最近|近期|最新|新片/.test(q)) parts.push("近 180 天上映");
  if (topics.label) parts.push(topics.label);
  const LANG_NAMES: Record<string, string> = { ja: "日本", ko: "韓國", th: "泰國", zh: "華語", cn: "粵語", en: "英語", fr: "法國" };
  if (genres.length) parts.push([...new Set(genres)].map((g) => GENRES[g]).join("、"));
  if (excludeGenres.length) parts.push("不要" + [...new Set(excludeGenres)].map((g) => GENRES[g]).join("、"));
  if (maxRuntime) parts.push(`${maxRuntime} 分鐘內`);
  if (languages.length) parts.push(languages.map((l) => LANG_NAMES[l] ?? l).join("、") + "片");
  if (minYear && minYear === maxYear) parts.push(`${minYear} 年`);
  else if (minYear && maxYear) parts.push(`${minYear}–${maxYear} 年`);
  else if (minYear) parts.push(`${minYear} 年以後`);
  else if (maxYear) parts.push(`${maxYear} 年（含）以前`);

  return {
    genres: [...new Set(genres)],
    excludeGenres: [...new Set(excludeGenres)],
    maxRuntime,
    minYear,
    maxYear,
    languages,
    keywords: [...hints, ...keywords],
    allGenres: genres.length > 1 && !/或|任一|都可以/.test(q),
    hybrid: true, preferred, acclaimed: descriptions.includes("高評分、高口碑優先"), recent: /最近|近期|最新|新片/.test(query),
    ...topics.fields,
    excludeWords: [...avoid, ...(topics.fields.excludeWords ?? [])],
    unknown: parts.length === 0,
    summary: parts.length ? parts.join("，") : q,
  };
}

/** 句子裡的題材 → 篩選欄位與中文說明 */
export function topicIntent(q: string): { label: string; fields: Pick<SearchIntent, "topics" | "excludeTopics" | "topicWords" | "excludeWords"> } {
  const { include, exclude } = findTopics(q);
  const names = (list: typeof include) => list.map((x) => x.label).join("、");
  return {
    label: [include.length ? `${names(include)}題材` : "", exclude.length ? `不要${names(exclude)}` : ""].filter(Boolean).join("，"),
    fields: {
      ...(include.length && { topics: include.flatMap((x) => x.ids), topicWords: include.flatMap((x) => x.words) }),
      ...(exclude.length && { excludeTopics: exclude.flatMap((x) => x.ids), excludeWords: exclude.flatMap((x) => x.words) }),
    },
  };
}
