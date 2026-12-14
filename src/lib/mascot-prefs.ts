"use client";
import { useSyncExternalStore } from "react";

/**
 * 小影的偏好（存在這台裝置）：已看過哪些頁面的說明、要不要顯示右下角的小幫手。
 * 和片單等帳號資料分開存，不會同步到雲端。
 */
const KEY = "cinemate:mascot";

export interface MascotPrefs {
  seen: string[];
  hidden: boolean;
}

const DEFAULT: MascotPrefs = { seen: [], hidden: false };
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: MascotPrefs } | null = null;

function read(): MascotPrefs {
  const raw = localStorage.getItem(KEY);
  if (cache && cache.raw === raw) return cache.value;
  let value = DEFAULT;
  try {
    value = raw ? { ...DEFAULT, ...JSON.parse(raw) } : DEFAULT;
  } catch {
    // 壞掉的資料當作預設值
  }
  cache = { raw, value };
  return value;
}

function write(next: MascotPrefs) {
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === KEY && l();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** 伺服器渲染時沒有 localStorage：先當作「都看過」，避免說明泡泡閃一下 */
const SERVER: MascotPrefs = { seen: ["*"], hidden: true };

export function useMascotPrefs(): MascotPrefs {
  return useSyncExternalStore(subscribe, read, () => SERVER);
}

export const mascotPrefs = {
  markSeen(key: string) {
    const p = read();
    if (!p.seen.includes(key)) write({ ...p, seen: [...p.seen, key] });
  },
  setHidden(hidden: boolean) {
    write({ ...read(), hidden });
  },
  /** 重新顯示某一頁的說明 */
  replay(key: string) {
    const p = read();
    write({ ...p, seen: p.seen.filter((k) => k !== key) });
  },
  /** 重新顯示每一頁的說明 */
  resetTips() {
    write({ ...read(), seen: [] });
  },
};
