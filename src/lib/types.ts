export interface Provider {
  id: number;
  name: string;
  logo?: string | null;
}

export interface Movie {
  id: number;
  title: string;
  originalTitle: string;
  year: number | null;
  releaseDate: string | null;
  runtime: number | null;
  genres: number[];
  overview: string;
  poster: string | null;
  backdrop?: string | null;
  rating: number;
  voteCount: number;
  popularity: number;
  language: string;
  countries?: string[];
  directors?: string[];
  cast?: string[];
  keywordIds?: number[];
  keywords?: string[];
  providers?: Provider[];
  trailerKey?: string | null;
  /** 口味建檔時標示的來源分組，例如「經典」「華語片」 */
  tag?: string;
  /** 國外上映資訊（海外好片雷達用） */
  foreignRelease?: { country: string; date: string; twDate?: string | null } | null;
  /** 台灣院線上映日（院線雷達用）；rerelease 表示是老片重映 */
  twRelease?: {
    date: string;
    rerelease: boolean;
    /** 官方最新一週票房之後才上映，還沒有票房資料 */
    fresh?: boolean;
  } | null;
  /** TMDB 登記的台灣首次院線上映日（詳細資料才有） */
  twFirst?: string | null;
}

export interface Recommendation {
  movie: Movie;
  /** 0–100 的預估喜好分數 */
  match: number;
  reason: string;
  /** 使用者訂閱的平台上沒有（訂閱平台的片不夠時補上的） */
  offPlatform?: boolean;
}

/** 情境搜尋解析出的條件 */
export interface SearchIntent {
  direct?: "person" | "title" | "similar";
  evidence?: Record<number, string>;
  preferred?: number[];
  acclaimed?: boolean;
  recent?: boolean;
  hybrid?: boolean;
  allGenres?: boolean;
  excludeWords?: string[];
  genres: number[];
  excludeGenres: number[];
  maxRuntime: number | null;
  minYear: number | null;
  maxYear: number | null;
  languages: string[];
  keywords: string[];
  /** 主題片單的人工精選電影（TMDB 編號）：有的話只從這些片裡挑 */
  movies?: number[];
  /** 題材（TMDB 關鍵字編號，任一符合）：有的話只推薦有這些標籤的片 */
  topics?: number[];
  /** 不要的題材（TMDB 關鍵字編號） */
  excludeTopics?: number[];
  /** 題材的中文說法：簡介有提到的片排前面 */
  topicWords?: string[];
  /** 句子裡沒有任何看得懂的條件：不改變推薦，直接告訴使用者 */
  unknown?: boolean;
  summary: string;
}

/** 推薦時由瀏覽器送給伺服器的使用者口味資料 */
export interface TasteProfile {
  likes: number[];
  dislikes: number[];
  ratings: Record<string, number>;
  seen: number[];
  notInterested: number[];
  platforms: number[];
  /** 想看（含口味建檔時按「有興趣」的片）：較弱的正向訊號 */
  wants?: number[];
}

export type ThemeName = "cinema" | "daylight" | "retro" | "neon";

/** 字體大小：小、中（預設）、大 */
export type FontSize = "sm" | "md" | "lg";

export interface UserState extends TasteProfile {
  version: 1;
  onboarded: boolean;
  watchlist: number[];
  /** 海外好片：台灣上線時通知 */
  notify: number[];
  theme: ThemeName;
  /** 舊資料沒有這個欄位，視為 "md" */
  fontSize?: FontSize;
  city: string | null;
  /** 從詳情頁點平台去看的片；下次回到首頁時問「看完了嗎？」，一鍵評分 */
  watching?: Watching | null;
  updatedAt: string;
}

export interface Watching {
  id: number;
  title: string;
  poster: string | null;
  /** 點去平台的時間（ISO） */
  at: string;
}

/** 票房榜的一筆 */
export interface BoxOfficeItem {
  rank: number;
  /** 上週名次：undefined 表示沒有資料可比，null 表示上週不在前 10 名 */
  prevRank?: number | null;
  name: string;
  releaseDate: string;
  country: string;
  /** 這段期間的票房（新台幣） */
  amount: number;
  tickets: number;
  totalAmount: number;
  theaters: number;
  movie: Movie | null;
  /** 官方匯出資料的「金額變動(%)」：和上一期比；null 表示這期才上映 */
  change?: number | null;
}

/** period：兩份快照相減的真正期間票房；newReleases：資料還不夠時，近期上映新片的累計票房；allTime：歷年累計排行 */
export interface BoxOfficeBoard {
  mode: "period" | "newReleases" | "allTime";
  /** 排名依據：票數（人次）或金額 */
  by: "tickets" | "amount";
  /** 當月榜的月份（1～12） */
  month?: number;
  /** 當月榜：本站還沒有月初的快照，期間比整個月短 */
  partial?: boolean;
  from: string;
  to: string;
  items: BoxOfficeItem[];
  /** 資料來源：官方網站匯出的週／月票房（imported），或開放資料快照相減（snapshot） */
  source?: "imported" | "snapshot";
}

/** scripts/import-boxoffice.py 從官方匯出檔產生的一期票房 */
export interface ImportedPeriod {
  importedAt?: string;
  kind: "week" | "month";
  from: string;
  to: string;
  rows: {
    name: string;
    releaseDate: string;
    country: string;
    theaters: number;
    amount: number;
    amountChange: number;
    tickets: number;
    totalAmount: number;
    totalTickets: number;
    days: number;
  }[];
}
