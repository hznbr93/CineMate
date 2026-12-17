"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { FontSize, TasteProfile, ThemeName, UserState, Watching } from "./types";
import { accountApi, type AuthUser } from "./account";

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
  fontSize: "md",
  city: null,
  updatedAt: new Date(0).toISOString(),
};

interface Store {
  state: UserState;
  ready: boolean;
  /** 目前登入的帳號 */
  user: AuthUser | null;
  /** 這個環境有沒有開啟帳號功能（本機 SQLite；部署到 Vercel 時為 false） */
  cloud: boolean;
  sync: SyncStatus;
  /** 登入或註冊，回傳使用者或錯誤訊息 */
  signIn: (mode: "signin" | "signup", email: string, password: string) => Promise<string | AuthUser>;
  signOut: () => Promise<void>;
  /** 刪除帳號；成功回傳 null */
  deleteAccount: (password: string) => Promise<string | null>;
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
  fontSize: (fontSize: FontSize) => (s: UserState) => ({ ...s, fontSize }),
  city: (city: string | null) => (s: UserState) => ({ ...s, city }),
  watching: (watching: Watching | null) => (s: UserState) => ({ ...s, watching }),
};

const union = (a: number[], b: number[]) => [...new Set([...a, ...b])];

/**
 * 訪客資料與帳號資料合併：清單取聯集，衝突時以較新的那份為準。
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
  const [user, setUser] = useState<AuthUser | null>(null);
  const [cloud, setCloud] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  /** 已完成帳號資料載入的帳號 id；在這之前先不判斷是否需要建檔，避免登入後被誤導去建檔頁 */
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [sync, setSync] = useState<SyncStatus>("local");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 最新狀態：讓同一輪內連續的 update 都能接著上一次的結果算，
  // 並且把存檔這類副作用放在 setState 外面（React 可能重複執行 setState 的計算函式）
  const latest = useRef(state);
  const replaceState = useCallback((next: UserState) => {
    latest.current = next;
    setState(next);
  }, []);
  const userId = user?.mustChange ? undefined : user?.id ?? null;

  // 讀取本機資料（localStorage 只能在瀏覽器讀，需在掛載後同步一次，避免 SSR hydration 不一致）
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    replaceState(loadLocal());
    setLocalReady(true);
  }, [replaceState]);

  // 登入狀態（登入資訊在 httpOnly cookie，由伺服器判斷）
  useEffect(() => {
    accountApi.status().then((r) => {
      if (r.ok) {
        setCloud(r.data.enabled);
        setUser(r.data.user);
      }
      setAuthChecked(true);
    });
  }, []);

  // 登入後載入帳號資料並與本機資料整合
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      setSync("syncing");
      const r = await accountApi.loadProfile();
      if (cancelled) return;
      if (!r.ok) {
        setSync("error");
        setLoadedFor(userId);
        return;
      }
      const remote = r.data.state ? ({ ...EMPTY_STATE, ...r.data.state } as UserState) : null;
      const local = loadLocal();
      const owner = localStorage.getItem(OWNER_KEY);
      let next: UserState;
      if (owner && owner !== userId) {
        // 本機是另一個帳號留下的資料：不能上傳到這個帳號
        next = remote ?? { ...EMPTY_STATE, theme: local.theme, fontSize: local.fontSize };
      } else if (owner === userId) {
        // 同一個帳號：誰新用誰（可能在離線時改過）
        next = remote && remote.updatedAt > local.updatedAt ? remote : local;
      } else {
        // 訪客資料第一次遇到這個帳號：合併
        next = remote ? mergeStates(remote, local) : local;
      }
      localStorage.setItem(KEY, JSON.stringify(next));
      localStorage.setItem(OWNER_KEY, userId);
      replaceState(next);
      setLoadedFor(userId);
      if (next !== remote && (next.onboarded || remote)) {
        const up = await accountApi.saveProfile(next);
        if (cancelled) return;
        setSync(up.ok ? "synced" : "error");
      } else setSync("synced");
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, replaceState]);

  // 主題
  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  // 字體大小（調整根字級，整個網頁的 rem 單位一起等比例縮放）
  useEffect(() => {
    document.documentElement.dataset.font = state.fontSize ?? "md";
  }, [state.fontSize]);

  const persist = useCallback(
    (next: UserState) => {
      localStorage.setItem(KEY, JSON.stringify(next));
      if (!userId) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      setSync("syncing");
      saveTimer.current = setTimeout(async () => {
        const r = await accountApi.saveProfile(next);
        setSync(r.ok ? "synced" : "error");
      }, 600);
    },
    [userId],
  );

  const signIn = useCallback(async (mode: "signin" | "signup", email: string, password: string) => {
    const r = mode === "signin" ? await accountApi.signIn(email, password) : await accountApi.signUp(email, password);
    if (!r.ok) return r.error;
    setUser(r.data.user);
    return r.data.user;
  }, []);

  /** 清掉這台裝置上的個人資料（保留外觀主題） */
  const clearLocal = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    // 主題和字體大小是這台裝置的偏好，登出後保留
    const cleared = { ...EMPTY_STATE, theme: state.theme, fontSize: state.fontSize };
    localStorage.setItem(KEY, JSON.stringify(cleared));
    localStorage.removeItem(OWNER_KEY);
    replaceState(cleared);
    setUser(null);
    setLoadedFor(null);
    setSync("local");
  }, [state.theme, state.fontSize, replaceState]);

  /** 登出：帳號資料保留，下次登入就會回來 */
  const signOut = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    await accountApi.signOut();
    clearLocal();
  }, [clearLocal]);

  const deleteAccount = useCallback(
    async (password: string) => {
      const r = await accountApi.deleteAccount(password);
      if (!r.ok) return r.error;
      clearLocal();
      return null;
    },
    [clearLocal],
  );

  const ready = localReady && authChecked && (!userId || loadedFor === userId);

  const update = useCallback(
    (fn: (s: UserState) => UserState) => {
      const next = { ...fn(latest.current), updatedAt: new Date().toISOString() };
      replaceState(next);
      persist(next);
    },
    [persist, replaceState],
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
    [state.likes, state.dislikes, state.ratings, state.seen, state.notInterested, state.platforms, state.watchlist],
  );

  return (
    <Ctx.Provider value={{ state, ready, user, cloud, sync: userId ? sync : "local", signIn, signOut, deleteAccount, update, reset, profile }}>
      {children}
    </Ctx.Provider>
  );
}

const noopSubscribe = () => () => {};
const SERVER_PROFILE: TasteProfile = { likes: [], dislikes: [], ratings: {}, seen: [], notInterested: [], platforms: [], wants: [] };

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore 必須在 StoreProvider 內使用");
  // Suspense 裡的元件會比較晚 hydrate，那時登入狀態可能已經載入，畫面會和伺服器 HTML 不一致。
  // hydrate 期間一律回傳和伺服器相同的初始值，hydrate 完成後 React 會立刻用真正的值重畫。
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return hydrated ? s : { ...s, state: EMPTY_STATE, ready: false, user: null, cloud: false, sync: "local", profile: SERVER_PROFILE };
}
