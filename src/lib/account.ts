"use client";
import type { UserState } from "./types";

/** 前端呼叫帳號 API 的小工具（資料存在本機 SQLite，見 src/lib/server） */
export interface AuthUser {
  role: "admin" | "user";
  mustChange: boolean;
  id: string;
  email: string;
  createdAt: string;
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function call<T>(url: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const res = await fetch(url, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error ?? `發生錯誤（${res.status}）` };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "連線失敗，請檢查網路後再試一次。" };
  }
}

const post = <T>(url: string, body: unknown, method = "POST") => call<T>(url, { method, body: JSON.stringify(body) });

export const accountApi = {
  status: () => call<{ enabled: boolean; user: AuthUser | null }>("/api/auth"),
  signIn: (email: string, password: string) => post<{ user: AuthUser }>("/api/auth/signin", { email, password }),
  signUp: (email: string, password: string) => post<{ user: AuthUser }>("/api/auth/signup", { email, password }),
  signOut: () => post<{ ok: true }>("/api/auth/signout", {}),
  changePassword: (current: string, next: string) => post<{ ok: true }>("/api/auth/password", { current, next }),
  deleteAccount: (password: string) => post<{ ok: true }>("/api/auth/account", { password }, "DELETE"),
  loadProfile: () => call<{ state: UserState | null }>("/api/profile"),
  saveProfile: (state: UserState) => post<{ ok: true }>("/api/profile", { state }, "PUT"),
};
