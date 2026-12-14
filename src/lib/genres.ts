/** TMDB 電影類型（繁體中文） */
export const GENRES: Record<number, string> = {
  28: "動作",
  12: "冒險",
  16: "動畫",
  35: "喜劇",
  80: "犯罪",
  99: "紀錄",
  18: "劇情",
  10751: "家庭",
  14: "奇幻",
  36: "歷史",
  27: "恐怖",
  10402: "音樂",
  9648: "懸疑",
  10749: "愛情",
  878: "科幻",
  53: "驚悚",
  10752: "戰爭",
  37: "西部",
};

export function genreNames(ids: number[], max = 3): string[] {
  return ids
    .map((id) => GENRES[id])
    .filter(Boolean)
    .slice(0, max);
}

export const COUNTRY_NAMES: Record<string, string> = {
  US: "美國",
  JP: "日本",
  KR: "韓國",
  GB: "英國",
  TH: "泰國",
  TW: "台灣",
};
