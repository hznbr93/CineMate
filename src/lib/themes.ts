import type { SearchIntent } from "./types";

/** 找片頁的主題片單：點一下就直接套用條件，不需要 AI 解析 */
export interface Theme {
  id: string;
  emoji: string;
  title: string;
  desc: string;
  /** 卡片漸層的兩個顏色 */
  from: string;
  to: string;
  intent: SearchIntent;
}

const base: Omit<SearchIntent, "summary"> = {
  genres: [],
  excludeGenres: [],
  maxRuntime: null,
  minYear: null,
  maxYear: null,
  languages: [],
  keywords: [],
};

const t = (id: string, emoji: string, title: string, desc: string, from: string, to: string, i: Partial<SearchIntent>): Theme => ({
  id,
  emoji,
  title,
  desc,
  from,
  to,
  intent: { ...base, ...i, summary: title },
});

export const THEMES: Theme[] = [
  t("rainy", "🌧️", "下雨天窩著看", "溫暖、慢慢來的故事", "#3b82f6", "#6366f1", { genres: [18, 10749, 16], excludeGenres: [27, 53] }),
  t("cry", "😭", "想好好哭一場", "後勁很強的劇情片", "#8b5cf6", "#ec4899", { genres: [18], excludeGenres: [35, 27], keywords: ["感人", "家人", "離別"] }),
  t("brain", "🧠", "燒腦反轉", "看完想再看一次", "#0ea5e9", "#14b8a6", { genres: [9648, 53, 878], excludeGenres: [10751] }),
  t("laugh", "😂", "放空大笑", "什麼都不用想", "#f59e0b", "#ef4444", { genres: [35], excludeGenres: [27, 53, 10752] }),
  t("date", "💑", "約會夜", "兩個人一起看剛好", "#f43f5e", "#f97316", { genres: [10749, 35], excludeGenres: [27, 10752] }),
  t("family", "👨‍👩‍👧", "闔家觀賞", "大人小孩都喜歡", "#22c55e", "#06b6d4", { genres: [10751, 16], excludeGenres: [27, 53, 80] }),
  t("night", "🌙", "深夜不敢關燈", "恐怖與驚悚", "#475569", "#7f1d1d", { genres: [27, 53] }),
  t("space", "🚀", "宇宙與未來", "科幻大片", "#1e3a8a", "#7c3aed", { genres: [878] }),
  t("anime", "🗾", "日本動畫", "吉卜力、新海誠…", "#ec4899", "#f59e0b", { genres: [16], languages: ["ja"] }),
  t("korea", "🔥", "韓影後勁", "韓國電影精選", "#dc2626", "#2563eb", { languages: ["ko"], excludeGenres: [99] }),
  t("thai", "🐘", "泰國電影", "恐怖、愛情、搞笑都強", "#0891b2", "#a21caf", { languages: ["th"], excludeGenres: [99] }),
  t("action", "💥", "動作爽片", "腎上腺素飆升", "#ea580c", "#facc15", { genres: [28, 12] }),
  t("classic", "🏆", "影史經典", "2000 年以前的名作", "#a16207", "#78350f", { maxYear: 2000, excludeGenres: [99] }),
  t("short", "⏱️", "90 分鐘快看", "時間不多也能看完", "#10b981", "#3b82f6", { maxRuntime: 95 }),
  t("chinese", "🀄", "華語好片", "台灣、香港、中國", "#b91c1c", "#d97706", { languages: ["zh", "cn"], excludeGenres: [99] }),
  t("doc", "🌍", "看見真實世界", "紀錄片", "#15803d", "#0f766e", { genres: [99] }),
  t("music", "🎵", "音樂與歌舞", "邊看邊想跟著唱", "#c026d3", "#6366f1", { genres: [10402] }),
];
