"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { TasteProfile, ThemeName, UserState } from "./types";
import { getSupabase } from "./supabase";

const KEY = "cinemate:v1";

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
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const supabase = getSupabase();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 讀取本機資料（localStorage 只能在瀏覽器讀，需在掛載後同步一次，避免 SSR hydration 不一致）
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(loadLocal());
    setReady(true);
  }, []);

  // 登入狀態
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  // 登入後從雲端載入；雲端較新就用雲端，否則把本機資料上傳
  useEffect(() => {
    if (!supabase || !session) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("profiles").select("state").eq("id", session.user.id).maybeSingle();
      if (cancelled) return;
      const remote = data?.state as UserState | undefined;
      const local = loadLocal();
      if (remote && remote.updatedAt > local.updatedAt) {
        setState({ ...EMPTY_STATE, ...remote });
        localStorage.setItem(KEY, JSON.stringify(remote));
      } else if (local.onboarded) {
        await supabase.from("profiles").upsert({ id: session.user.id, state: local, updated_at: local.updatedAt });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, session]);

  // 主題
  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  const persist = useCallback(
    (next: UserState) => {
      localStorage.setItem(KEY, JSON.stringify(next));
      if (!supabase || !session) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        supabase.from("profiles").upsert({ id: session.user.id, state: next, updated_at: next.updatedAt });
      }, 600);
    },
    [supabase, session],
  );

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
    <Ctx.Provider value={{ state, ready, session, cloud: !!supabase, update, reset, profile }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore 必須在 StoreProvider 內使用");
  return s;
}
