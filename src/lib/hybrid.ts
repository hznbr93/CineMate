import { parseIntentRules } from "./intent-rules";
import { moods } from "./moods";
import { searchMovies, searchPerson, filmography, relatedMovies, findKeyword } from "./tmdb";
import type { SearchIntent, Movie } from "./types";

const aliases: [RegExp, string][] = [
  [/周星馳|周星驰|星爺|星爷|stephen\s*chow/i, "Stephen Chow"],
  [/諾蘭|诺兰|christopher nolan/i, "Christopher Nolan"],
  [/成龍|成龙|jackie chan/i, "Jackie Chan"],
  [/梁朝偉|tony leung/i, "Tony Leung Chiu-wai"],
];
const roles: [RegExp, string][] = [
  [/導演|執導|導的|directed by/i, "導演"],
  [/編劇|編寫|寫的|written by/i, "編劇"],
  [/演員|主演|演出|參演|演的|starring/i, "演出"],
  [/製片|監製/, "製片"],
];

function wrap(base: SearchIntent, direct: SearchIntent["direct"], label: string, entries: [Movie,string][]): SearchIntent {
  const evidence: Record<number,string> = {};
  const movies: number[] = [];
  for (const [m, reason] of entries) {
    if (evidence[m.id] || base.excludeGenres.some(g => m.genres.includes(g)) ||
        base.allGenres && !base.genres.every(g => m.genres.includes(g)) ||
        base.genres.length && !base.genres.some(g => m.genres.includes(g)) ||
        base.languages.length && !base.languages.includes(m.language) ||
        base.minYear && (!m.year || m.year < base.minYear) ||
        base.maxYear && (!m.year || m.year > base.maxYear)) continue;
    movies.push(m.id);
    evidence[m.id] = reason;
    if (movies.length === 60) break;
  }
  return { ...base, direct, movies, evidence, unknown: false, summary: [label, base.unknown ? "" : base.summary].filter(Boolean).join("，") };
}

const clean = (q: string) => q.replace(/^(?:請|幫我|找找|推薦|想看|我想看|找|一部|幾部|電影|片名|叫做|的|\s)+|(?:的電影|電影|作品|的|片單|[，。！？,?]|\s)+$/g,"").trim();
const normalize = (s: string) => s.toLowerCase().replace(/[\s·・:：]/g,"");

export async function resolveIntent(q: string): Promise<SearchIntent> {
  const comparison = q.match(/(?:像|類似於?|跟)(?:《([^》]+)》|(.+?))(?:一樣|類似|那樣|的電影|但|，|,|$)/);
  const similar = comparison && (!comparison[0].startsWith("跟") || /一樣|類似/.test(comparison[0])) ? comparison : null;
  const quoted = q.match(/《([^》]+)》/);
  if (similar || quoted) {
    const ref = similar ?? quoted!;
    const title = (ref[1] || ref[2]).trim();
    const results = await searchMovies(title);
    const seed = results.find(m => [m.title,m.originalTitle].some(t => normalize(t) === normalize(title))) ?? results[0];
    if (!seed) return { ...parseIntentRules(""), direct: "title", movies: [] };
    const base = parseIntentRules(q.replace(ref[0],""));
    if (!similar) return wrap(base,"title","片名《" + seed.title + "》",[[seed,"片名符合"]]);
    const label = "類似《" + seed.title + "》";
    return wrap(base,"similar",label,(await relatedMovies(seed)).map(m => [m,label]));
  }

  const alias = aliases.find(([pattern]) => pattern.test(q));
  const job = roles.find(([pattern]) => pattern.test(q));
  const rules = parseIntentRules(q);
  let rest = alias ? q.replace(alias[0],"") : q;
  if (job) rest = rest.replace(job[0]," ");
  let name = rest;
  for (const [pattern] of moods) name = name.replace(pattern," ");
  for (const word of rules.topicWords ?? []) name = name.replace(word," ");
  name = clean(name.replace(/(?:19|20)?\d{2}\s*(?:年代|年)?|以前|之前|以後|之後|早期|最近|上映|今年|去年|經典|老片|不要|搞笑|好笑|喜劇|動作|科幻|愛情|恐怖|劇情|懸疑|動畫|驚悚|犯罪|浪漫|港片|韓國|日本|台灣|action|comedy|sci-fi|horror/gi," "));
  if (/^(?:的|片|電影|適合|上映|\s)*$/.test(name)) name = "";
  const query = alias?.[1] ?? (rules.unknown && !job && !/以前|早期/.test(q) ? clean(q) : name);
  const possibleName = query && (alias || job || query.length > 1) && query.length <= 60 && !/[，。？！,]|一起|適合|下雨天|分鐘|小時|相關|有關|另一半/.test(query);
  const raw = q.trim();
  const titleQuery = clean(raw) || raw;
  const tryTitle = !alias && !job && raw && (rules.unknown || name || /^\d{4}$/.test(raw));
  const [titles, person] = await Promise.all([
    tryTitle ? searchMovies(titleQuery) : [],
    possibleName ? searchPerson(query).catch(error => {
      if (alias || job) throw error;
      return null;
    }) : null,
  ]);
  const exact = titles.filter(m => [m.title,m.originalTitle].some(t => normalize(t) === normalize(titleQuery)));
  if (exact.length && !job) return wrap(parseIntentRules(""),"title","片名《" + raw + "》",exact.map(m => [m,"片名符合"]));
  const exactPerson = person && [person.name, person.original_name].some(n => n && normalize(n) === normalize(query));
  if (person && (alias || job || exactPerson || rules.unknown && query.length >= 3 && !/想|適合|可以|希望|看完|心情/.test(query))) {
    const works = await filmography(person.id,job?.[1] ?? "");
    const base = parseIntentRules(alias ? rest : rest.replace(query,""));
    if (/以前|早期/.test(q) && !base.maxYear) {
      base.maxYear = new Date().getFullYear() - 10;
      base.summary = (base.unknown ? "" : base.summary + "，") + base.maxYear + " 年及更早";
      base.unknown = false;
    }
    const display = alias?.[1] === "Stephen Chow" ? "周星馳" : person.name;
    return wrap(base,"person",display + (job?.[1] ?? "參與的作品"),works.map(w => [w.movie,display + [...w.roles].join("、")]));
  }
  if (alias || job) return { ...parseIntentRules(""), direct: "person", movies: [] };
  if (!rules.unknown) return rules;
  const matches = titles.filter(m => [m.title,m.originalTitle].some(t => normalize(t).includes(normalize(titleQuery))));
  if (matches.length) return wrap(rules,"title","片名包含「" + raw + "」",matches.map(m => [m,"片名相符"]));
  const id = /^[a-z -]+$/i.test(q) ? await findKeyword(q) : null;
  return id ? { ...rules, topics: [id], unknown: false, summary: q + " 題材" } : rules;
}
