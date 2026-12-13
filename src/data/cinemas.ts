/**
 * 台灣主要連鎖影城：場次、訂票一律連到各影城官網（企劃書決策 7）。
 * 個別影城的地址與營業狀態會變動，因此不寫死，改用 Google 地圖搜尋「城市＋影城名稱」。
 */

export interface CinemaChain {
  id: string;
  name: string;
  url: string;
}

export const CITIES = [
  "台北市",
  "新北市",
  "桃園市",
  "新竹市",
  "台中市",
  "台南市",
  "高雄市",
  "基隆市",
  "新竹縣",
  "苗栗縣",
  "彰化縣",
  "嘉義市",
  "屏東縣",
  "宜蘭縣",
  "花蓮縣",
  "台東縣",
] as const;

export const CINEMA_CHAINS: CinemaChain[] = [
  { id: "vs", name: "威秀影城", url: "https://www.vscinemas.com.tw/" },
  { id: "showtimes", name: "秀泰影城", url: "https://www.showtimes.com.tw/" },
  { id: "ambassador", name: "國賓影城", url: "https://www.ambassador.com.tw/" },
  { id: "miramar", name: "美麗華影城", url: "https://www.miramarcinemas.tw/" },
  { id: "sk", name: "新光影城", url: "https://www.skcinemas.com/" },
  { id: "centuryasia", name: "喜樂時代影城", url: "https://www.centuryasia.com.tw/" },
  { id: "lux", name: "樂聲影城", url: "https://www.luxcinema.com.tw/" },
];

export function mapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function nearbyCinemasUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/${encodeURIComponent("電影院")}/@${lat.toFixed(5)},${lng.toFixed(5)},14z`;
}
