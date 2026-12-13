import type { Movie, Recommendation, SearchIntent, TasteProfile } from "./types";
import { genreNames } from "./genres";

/**
 * 內容式推薦引擎（企劃書「推薦演算法」第一階段）
 * score = 0.6 × 內容相似 + 0.3 × 品質 + 0.1 × 新鮮度，再用 MMR 讓結果多樣化。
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

export function buildTaste(known: Movie[], profile: TasteProfile): { vec: Vec; weights: Map<number, number> } {
  const weights = new Map<number, number>();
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
  const liked = known.filter((k) => (weights.get(k.id) ?? 0) > 0);
  const fv = features(m);
  let best: Movie | null = null;
  let bestSim = 0;
  for (const k of liked) {
    const s = cosine(fv, features(k));
    if (s > bestSim) { bestSim = s; best = k; }
  }
  const prefix = intent?.summary ? `符合「${intent.summary}」，` : "";
  if (best && bestSim > 0.15) {
    const director = m.directors?.find((d) => best!.directors?.includes(d));
    if (director) return `${prefix}因為你喜歡《${best.title}》，這部同樣出自 ${director} 之手`;
    const actor = m.cast?.find((c) => best!.cast?.slice(0, 3).includes(c));
    if (actor) return `${prefix}你喜歡的《${best.title}》主演 ${actor} 也在這部`;
    const shared = genreNames(m.genres.filter((g) => best!.genres.includes(g)), 2);
    if (shared.length) return `${prefix}和你喜歡的《${best.title}》一樣是${shared.join("、")}片`;
  }
  const g = genreNames(m.genres, 2).join("、") || "電影";
  if (freshness(m) >= 1) return `${prefix}近期的熱門${g}片，評分 ${m.rating.toFixed(1)}`;
  return `${prefix}評分 ${m.rating.toFixed(1)} 的高口碑${g}片`;
}

export function recommend({ pool, known, profile, intent = null, count = 5, batch = 0, ignorePlatforms = false }: RecommendInput): Recommendation[] {
  const exclude = new Set([...profile.seen, ...profile.notInterested, ...profile.likes, ...profile.dislikes, ...Object.keys(profile.ratings).map(Number)]);
  const { vec, weights } = buildTaste(known, profile);
  const platforms = new Set(profile.platforms);

  const scored = pool
    .filter((m) => !exclude.has(m.id) && matchesIntent(m, intent))
    .filter((m) => ignorePlatforms || !platforms.size || !m.providers || m.providers.some((p) => platforms.has(p.id)))
    .map((m) => {
      const content = vec.size ? cosine(vec, features(m)) : 0;
      const kwBoost = intent?.keywords.some((k) => m.keywords?.some((mk) => mk.includes(k)) || m.overview.includes(k)) ? 0.15 : 0;
      const score = 0.6 * content + 0.3 * quality(m) + 0.1 * freshness(m) + kwBoost;
      return { m, score, content };
    })
    .sort((a, b) => b.score - a.score);

  // MMR：避免前幾名過於相似
  const need = count * (batch + 1);
  const picked: typeof scored = [];
  const rest = scored.slice(0, 120);
  while (picked.length < need && rest.length) {
    let bestIdx = 0, bestVal = -Infinity;
    for (let i = 0; i < rest.length; i++) {
      const fv = features(rest[i].m);
      const maxSim = picked.reduce((mx, p) => Math.max(mx, cosine(fv, features(p.m))), 0);
      const val = rest[i].score - 0.25 * maxSim;
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
    picked.push(rest.splice(bestIdx, 1)[0]);
  }

  return picked.slice(count * batch, count * (batch + 1)).map(({ m, content }) => ({
    movie: m,
    match: Math.max(55, Math.min(98, Math.round(62 + content * 40 + quality(m) * 8))),
    reason: reasonFor(m, known, weights, intent),
  }));
}

/** 依口味排序一份既有清單（院線、海外好片） */
export function rankList(list: Movie[], known: Movie[], profile: TasteProfile): Recommendation[] {
  const { vec, weights } = buildTaste(known, profile);
  return list
    .map((m) => {
      const content = vec.size ? cosine(vec, features(m)) : 0;
      return {
        movie: m,
        match: Math.max(50, Math.min(98, Math.round(60 + content * 40 + quality(m) * 8))),
        reason: reasonFor(m, known, weights, null),
        s: 0.7 * content + 0.3 * quality(m),
      };
    })
    .sort((a, b) => b.s - a.s)
    .map(({ movie, match, reason }) => ({ movie, match, reason }));
}
