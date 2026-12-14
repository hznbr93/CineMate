"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { TasteProfile, ThemeName, UserState } from "./types";
import { getSupabase } from "./supabase";

const KEY = "cinemate:v1";
/** 本機資料屬於哪個帳號（沒有代表訪客資料） */
const OWNER_KEY = "cinemate:owner";

/** local：未登入；syncing：同步中；synced：已同步；error：同步失敗（資料仍在本機） */
export type SyncStatus = "local" | "syncing" | "synced" | "error";

export const EMPTY_STATE: UserState = {
  version: 1,
  onboarded: false,
  likes: [],
  dislikes: [],
  ratings: {},
  seen: [],
  notInterested: [],
  platforms: [],
  watchlist: [],
  notify: [],
  theme: "cinema",
  city: null,
  updatedAt: new Date(0).toISOString(),
};

interface Store {
  state: UserState;
  ready: boolean;
  session: Session | null;
  cloud: boolean;
  sync: SyncStatus;
  signOut: () => Promise<void>;
  update: (fn: (s: UserState) => UserState) => void;
  reset: () => void;
  profile: TasteProfile;
}

const Ctx = createContext<Store | null>(null);

const toggle = (list: number[], id: number, on: boolean) =>
  on ? (list.includes(id) ? list : [...list, id]) : list.filter((x) => x !== id);

export const actions = {
  like: (id: number) => (s: UserState) => ({ ...s, likes: toggle(s.likes, id, true), dislikes: toggle(s.dislikes, id, false) }),
  dislike: (id: number) => (s: UserState) => ({ ...s, dislikes: toggle(s.dislikes, id, true), likes: toggle(s.likes, id, false) }),
  rate: (id: number, score: number) => (s: UserState) => ({
    ...s,
    ratings: { ...s.ratings, [id]: score },
    seen: toggle(s.seen, id, true),
    watchlist: toggle(s.watchlist, id, false),
  }),
  seen: (id: number, on = true) => (s: UserState) => ({ ...s, seen: toggle(s.seen, id, on), watchlist: on ? toggle(s.watchlist, id, false) : s.watchlist }),
  notInterested: (id: number) => (s: UserState) => ({ ...s, notInterested: toggle(s.notInterested, id, true), watchlist: toggle(s.watchlist, id, false) }),
  watchlist: (id: number, on: boolean) => (s: UserState) => ({ ...s, watchlist: toggle(s.watchlist, id, on) }),
  notify: (id: number, on: boolean) => (s: UserState) => ({ ...s, notify: toggle(s.notify, id, on), watchlist: on ? toggle(s.watchlist, id, true) : s.watchlist }),
  platforms: (ids: number[]) => (s: UserState) => ({ ...s, platforms: ids }),
  theme: (theme: ThemeName) => (s: UserState) => ({ ...s, theme }),
  city: (city: string | null) => (s: UserState) => ({ ...s, city }),
};

const union = (a: number[], b: number[]) => [...new Set([...a, ...b])];

/**
 * 訪客資料與雲端帳號資料合併：清單取聯集，衝突時以較新的那份為準。
 * 例：在新裝置先用訪客身分建檔，再登入舊帳號，兩邊的喜好都會保留。
 */
export function mergeStates(remote: UserState, local: UserState): UserState {
  const [older, newer] = remote.updatedAt > local.updatedAt ? [local, remote] : [remote, local];
  const likes = union(older.likes, newer.likes).filter((id) => !newer.dislikes.includes(id));
  const dislikes = union(older.dislikes, newer.dislikes).filter((id) => !newer.likes.includes(id));
  const ratings = { ...older.ratings, ...newer.ratings };
  const seen = union(older.seen, newer.seen);
  return {
    ...older,
    ...newer,
    onboarded: older.onboarded || newer.onboarded,
    likes,
    dislikes,
    ratings,
    seen,
    notInterested: union(older.notInterested, newer.notInterested),
    watchlist: union(older.watchlist, newer.watchlist).filter((id) => !seen.includes(id) && !(String(id) in ratings)),
    notify: union(older.notify, newer.notify),
    platforms: newer.platforms.length ? newer.platforms : older.platforms,
    updatedAt: new Date().toISOString(),
  };
}

function loadLocal(): UserState {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...EMPTY_STATE, ...JSON.parse(raw) } : EMPTY_STATE;
  } catch {
    return EMPTY_STATE;
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<UserState>(EMPTY_STATE);
  const [localReady, setLocalReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const supabase = getSupabase();
  const [authChecked, setAuthChecked] = useState(!supabase);
  /** 已完成雲端載入的帳號 id；在這之前先不判斷是否需要建檔，避免登入後被誤導去建檔頁 */
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [sync, setSync] = useState<SyncStatus>("local");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userId = session?.user.id ?? null;

  // 讀取本機資料（localStorage 只能在瀏覽器讀，需在掛載後同步一次，避免 SSR hydration 不一致）
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(loadLocal());
    setLocalReady(true);
  }, []);

  // 登入狀態
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthChecked(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  // 登入後載入雲端資料並與本機資料整合
  useEffect(() => {
    if (!supabase || !userId) return;
    let cancelled = false;
    (async () => {
      setSync("syncing");
      const { data, error } = await supabase.from("profiles").select("state").eq("id", userId).maybeSingle();
      if (cancelled) return;
      if (error) {
        setSync("error");
        setLoadedFor(userId);
        return;
      }
      const remote = data?.state ? ({ ...EMPTY_STATE, ...(data.state as UserState) } as UserState) : null;
      const local = loadLocal();
      const owner = localStorage.getItem(OWNER_KEY);
      let next: UserState;
      if (owner && owner !== userId) {
        // 本機是另一個帳號留下的資料：不能上傳到這個帳號
        next = remote ?? { ...EMPTY_STATE, theme: local.theme };
      } else if (owner === userId) {
        // 同一個帳號：誰新用誰（可能在離線時改過）
        next = remote && remote.updatedAt > local.updatedAt ? remote : local;
      } else {
        // 訪客資料第一次遇到這個帳號：合併
        next = remote ? mergeStates(remote, local) : local;
      }
      localStorage.setItem(KEY, JSON.stringify(next));
      localStorage.setItem(OWNER_KEY, userId);
      setState(next);
      setLoadedFor(userId);
      if (next !== remote && (next.onboarded || remote)) {
        const { error: upErr } = await supabase.from("profiles").upsert({ id: userId, state: next, updated_at: next.updatedAt });
        if (cancelled) return;
        setSync(upErr ? "error" : "synced");
      } else setSync("synced");
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, userId]);

  // 主題
  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  const persist = useCallback(
    (next: UserState) => {
      localStorage.setItem(KEY, JSON.stringify(next));
      if (!supabase || !userId) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      setSync("syncing");
      saveTimer.current = setTimeout(async () => {
        const { error } = await supabase.from("profiles").upsert({ id: userId, state: next, updated_at: next.updatedAt });
        setSync(error ? "error" : "synced");
      }, 600);
    },
    [supabase, userId],
  );

  /** 登出：清掉這台裝置上的個人資料（保留外觀主題），雲端資料不受影響 */
  const signOut = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    await supabase?.auth.signOut();
    const cleared = { ...EMPTY_STATE, theme: state.theme };
    localStorage.setItem(KEY, JSON.stringify(cleared));
    localStorage.removeItem(OWNER_KEY);
    setState(cleared);
    setLoadedFor(null);
    setSync("local");
  }, [supabase, state.theme]);

  const ready = localReady && authChecked && (!userId || loadedFor === userId);

  const update = useCallback(
    (fn: (s: UserState) => UserState) => {
      setState((prev) => {
        const next = { ...fn(prev), updatedAt: new Date().toISOString() };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const reset = useCallback(() => update(() => ({ ...EMPTY_STATE })), [update]);

  const profile = useMemo<TasteProfile>(
    () => ({
      likes: state.likes,
      dislikes: state.dislikes,
      ratings: state.ratings,
      seen: state.seen,
      notInterested: state.notInterested,
      platforms: state.platforms,
      wants: state.watchlist,
    }),
    [state],
  );

  return (
    <Ctx.Provider value={{ state, ready, session, cloud: !!supabase, sync: userId ? sync : "local", signOut, update, reset, profile }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore 必須在 StoreProvider 內使用");
  return s;
}
