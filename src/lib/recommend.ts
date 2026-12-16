import type { Movie, Recommendation, SearchIntent, TasteProfile } from "./types";
import { genreNames } from "./genres";

/**
 * 內容式推薦引擎（企劃書「推薦演算法」第一階段）
 * score = 0.65 × 內容相似 + 0.3 × 品質 + 0.05 × 新鮮度（＋情境關鍵字加分），再用 MMR 讓結果多樣化。
 */

type Vec = Map<string, number>;

function features(m: Movie): Vec {
  const v: Vec = new Map();
  const add = (k: string, w: number) => v.set(k, (v.get(k) ?? 0) + w);
  for (const g of m.genres) add(`g:${g}`, 1);
  for (const d of m.directors ?? []) add(`d:${d}`, 1.2);
  for (const c of (m.cast ?? []).slice(0, 3)) add(`c:${c}`, 0.4);
  for (const k of (m.keywords ?? []).slice(0, 8)) add(`k:${k}`, 0.6);
  if (m.language) add(`l:${m.language}`, 0.4);
  if (m.year) add(`y:${Math.floor(m.year / 10) * 10}`, 0.3);
  return v;
}

function norm(v: Vec) {
  let s = 0;
  for (const x of v.values()) s += x * x;
  return Math.sqrt(s);
}

function cosine(a: Vec, b: Vec) {
  const na = norm(a), nb = norm(b);
  if (!na || !nb) return 0;
  let dot = 0;
  for (const [k, x] of a) dot += x * (b.get(k) ?? 0);
  return dot / (na * nb);
}

function quality(m: Movie) {
  const r = Math.max(0, Math.min(1, (m.rating - 5) / 4));
  const confidence = Math.min(1, Math.log10(Math.max(1, m.voteCount)) / 4);
  return r * confidence;
}

function freshness(m: Movie) {
  if (!m.year) return 0;
  const age = new Date().getFullYear() - m.year;
  return age <= 1 ? 1 : age <= 3 ? 0.5 : 0;
}

export function matchesIntent(m: Movie, intent: SearchIntent | null): boolean {
  if (!intent) return true;
  if (intent.direct && !intent.movies?.includes(m.id)) return false;
  if (intent.recent && (!m.releaseDate || m.releaseDate > new Date().toISOString().slice(0,10) ||
      m.releaseDate < new Date(Date.now() - 180 * 86400000).toISOString().slice(0,10))) return false;
  if (intent.hybrid && ((intent.minYear || intent.maxYear) && !m.year || intent.maxRuntime && m.runtime === null && !!m.keywordIds)) return false;
  if (intent.hybrid && (m.keywordIds || intent.direct || m.runtime !== null)) {
    const text = m.title + m.overview;
    if (intent.excludeTopics?.some(id => m.keywordIds?.includes(id)) || intent.excludeWords?.some(w => text.includes(w) || m.keywords?.includes(w))) return false;
    if (intent.topics?.length && !intent.topics.some(id => m.keywordIds?.includes(id)) &&
        !intent.topicWords?.some(w => text.includes(w))) return false;
  }
  if (intent.movies?.length && !intent.movies.includes(m.id)) return false;
  if (intent.allGenres && !intent.genres.every(g => m.genres.includes(g))) return false;
  if (intent.genres.length && !intent.genres.some((g) => m.genres.includes(g))) return false;
  if (intent.excludeGenres.some((g) => m.genres.includes(g))) return false;
  if (intent.maxRuntime && m.runtime && m.runtime > intent.maxRuntime) return false;
  if (intent.minYear && m.year && m.year < intent.minYear) return false;
  if (intent.maxYear && m.year && m.year > intent.maxYear) return false;
  if (intent.languages.length && !intent.languages.includes(m.language)) return false;
  return true;
}

export interface RecommendInput {
  pool: Movie[];
  /** 使用者喜歡／評分過的電影（需含詳細資料才能比對導演、關鍵字） */
  known: Movie[];
  profile: TasteProfile;
  intent?: SearchIntent | null;
  count?: number;
  batch?: number;
  /** 不套用「已訂閱平台」篩選（院線、海外好片用） */
  ignorePlatforms?: boolean;
}

/** 需要抓詳細資料來建立口味的電影 id（明確喜好優先） */
export function tasteIds(p: TasteProfile, max = 40): number[] {
  return [...new Set([...p.likes, ...p.dislikes, ...Object.keys(p.ratings).map(Number), ...(p.wants ?? []), ...p.notInterested])].slice(0, max);
}

export function buildTaste(known: Movie[], profile: TasteProfile): { vec: Vec; weights: Map<number, number> } {
  const weights = new Map<number, number>();
  // 「有興趣／沒興趣」沒看過，只算弱訊號；看過的明確評價會覆蓋
  for (const id of profile.wants ?? []) weights.set(id, 0.4);
  for (const id of profile.notInterested) weights.set(id, -0.4);
  for (const id of profile.likes) weights.set(id, 1);
  for (const id of profile.dislikes) weights.set(id, -1);
  for (const [id, r] of Object.entries(profile.ratings)) weights.set(Number(id), (r - 3) / 2);
  const vec: Vec = new Map();
  for (const m of known) {
    const w = weights.get(m.id);
    if (!w) continue;
    for (const [k, x] of features(m)) vec.set(k, (vec.get(k) ?? 0) + w * x);
  }
  for (const [k, x] of vec) if (x <= 0) vec.delete(k);
  return { vec, weights };
}

function reasonFor(m: Movie, known: Movie[], weights: Map<number, number>, intent: SearchIntent | null): string {
  if (intent?.hybrid) {
    const topic = intent.topicWords?.find(w => (m.title + m.overview).includes(w));
    const genres = genreNames(m.genres, 3).join("、");
    const cue = intent.keywords.find(w => w.length >= 2 && m.overview.includes(w));
    const preferred = genreNames(m.genres.filter(g => intent.preferred?.includes(g)), 1)[0];
    const reason = intent.evidence?.[m.id] ?? (topic ? "劇情提到「" + topic + "」" :
      intent.topics?.length ? "符合指定題材" : "");
    const why = reason || (cue ? "劇情提到「" + cue + "」" :
      preferred ? "符合你想看的" + preferred + "風格" :
      intent.recent ? m.releaseDate + " 上映" :
      intent.acclaimed ? m.voteCount.toLocaleString("zh-TW") + " 人評分" :
      intent.excludeGenres.length ? "已排除" + genreNames(intent.excludeGenres).join("、") : "");
    return [why, !intent.recent && m.year, genres, m.voteCount && "評分 " + m.rating.toFixed(1)].filter(Boolean).join(" · ");
  }
  const fv = features(m);
  // 權重 0.4 代表只是「想看」，不是看過喜歡
  const how = (k: Movie) => (weights.get(k.id) === 0.4 ? "想看" : "喜歡");
  // 喜歡的片依相似度排序，逐一找出最具體的共同點（導演 > 演員 > 類型）
  const ranked = known
    .filter((k) => (weights.get(k.id) ?? 0) > 0)
    .map((k) => ({ k, sim: cosine(fv, features(k)) }))
    .filter((x) => x.sim > 0.05)
    .sort((a, b) => b.sim - a.sim);
  const prefix = intent?.summary ? `符合「${intent.summary}」，` : "";

  for (const { k } of ranked) {
    const director = m.directors?.find((d) => k.directors?.includes(d));
    if (director) return `${prefix}因為你${how(k)}《${k.title}》，這部同樣出自 ${director} 之手`;
  }
  for (const { k } of ranked) {
    const actor = m.cast?.slice(0, 5).find((c) => k.cast?.slice(0, 5).includes(c));
    if (actor) return `${prefix}你${how(k)}的《${k.title}》主演 ${actor} 也在這部`;
  }
  for (const { k } of ranked.slice(0, 3)) {
    const shared = genreNames(m.genres.filter((g) => k.genres.includes(g)), 2);
    if (shared.length) return `${prefix}和你${how(k)}的《${k.title}》一樣是${shared.join("、")}片`;
  }
  if (ranked[0] && ranked[0].sim > 0.15) return `${prefix}風格和你${how(ranked[0].k)}的《${ranked[0].k.title}》相近`;

  const g = genreNames(m.genres, 2).join("、") || "電影";
  if (freshness(m) >= 1) return `${prefix}近期的熱門${g}片，評分 ${m.rating.toFixed(1)}`;
  return `${prefix}評分 ${m.rating.toFixed(1)} 的高口碑${g}片`;
}

export function recommend({ pool, known, profile, intent = null, count = 5, batch = 0, ignorePlatforms = false }: RecommendInput): Recommendation[] {
  const exclude = new Set(intent?.direct === "title" ? [] : [...profile.seen, ...profile.notInterested, ...(profile.wants ?? []), ...profile.likes, ...profile.dislikes, ...Object.keys(profile.ratings).map(Number)]);
  const { vec, weights } = buildTaste(known, profile);
  const platforms = new Set(profile.platforms);

  const scored = pool
    .filter((m) => !exclude.has(m.id) && matchesIntent(m, intent))
    .filter((m) => ignorePlatforms || !platforms.size || !m.providers || m.providers.some((p) => platforms.has(p.id)))
    .map((m) => {
      const fv = features(m);
      const content = vec.size ? cosine(vec, fv) : 0;
      const kwBoost = intent?.keywords.some((k) => m.keywords?.some((mk) => mk.includes(k)) || m.overview.includes(k)) ? 0.15 : 0;
      // 題材標籤有時只是順帶提到；片名或簡介真的在講這個題材的片大幅加分，排到前面
      const topicBoost = intent?.topicWords?.some((w) => m.title.includes(w) || m.overview.includes(w)) ? 0.5 : 0;
      const relevance = intent?.hybrid ? (
        (intent.preferred?.some(g => m.genres.includes(g)) ? 2 : 0) +
        intent.genres.filter(g => m.genres.includes(g)).length +
        (intent.direct ? 1 / (1 + (intent.movies?.indexOf(m.id) ?? 0) / 12) : 0) +
        (intent.acclaimed ? 2 * quality(m) : 0) + Math.min(0.08, Math.log1p(m.popularity || 0) / 100)
      ) : 0;
      const score = relevance + 0.65 * content + 0.3 * quality(m) + 0.05 * freshness(m) + kwBoost + topicBoost;
      // maxSim：和已選中的片最高的相似度（MMR 用）
      return { m, fv, score, content, maxSim: 0 };
    })
    .sort((a, b) => b.score - a.score);

  // MMR：避免前幾名過於相似。每選中一部，只需要用它更新其他候選的 maxSim
  const need = count * (batch + 1);
  const picked: typeof scored = [];
  const rest = scored.slice(0, 120);
  while (picked.length < need && rest.length) {
    let bestIdx = 0, bestVal = -Infinity;
    for (let i = 0; i < rest.length; i++) {
      const val = rest[i].score - 0.25 * rest[i].maxSim;
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
    const chosen = rest.splice(bestIdx, 1)[0];
    picked.push(chosen);
    for (const r of rest) r.maxSim = Math.max(r.maxSim, cosine(r.fv, chosen.fv));
  }

  const topContent = Math.max(0.0001, ...scored.slice(0, 50).map((x) => x.content));
  return picked.slice(count * batch, count * (batch + 1)).map(({ m, content }) => ({
    movie: m,
    match: matchScore(content / topContent, quality(m), vec.size > 0),
    reason: reasonFor(m, known, weights, intent),
  }));
}

/** 0–100 的喜好分數：相對口味相似度為主、口碑為輔 */
function matchScore(relContent: number, q: number, hasTaste: boolean): number {
  const raw = hasTaste ? 60 + relContent * 30 + q * 8 : 65 + q * 25;
  return Math.max(50, Math.min(98, Math.round(raw)));
}

/** 依口味排序一份既有清單（院線、海外好片） */
export function rankList(list: Movie[], known: Movie[], profile: TasteProfile): Recommendation[] {
  const { vec, weights } = buildTaste(known, profile);
  const contents = list.map((m) => (vec.size ? cosine(vec, features(m)) : 0));
  const topContent = Math.max(0.0001, ...contents);
  return list
    .map((m, i) => {
      const content = contents[i];
      return {
        movie: m,
        match: matchScore(content / topContent, quality(m), vec.size > 0),
        reason: reasonFor(m, known, weights, null),
        s: 0.7 * content + 0.3 * quality(m),
      };
    })
    .sort((a, b) => b.s - a.s)
    .map(({ movie, match, reason }) => ({ movie, match, reason }));
}
