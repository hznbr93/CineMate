"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { useStore } from "@/lib/store";

export default function LoginPage() {
  const router = useRouter();
  const { cloud, session } = useStore();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (!cloud) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10 text-center">
        <h1 className="font-display text-3xl font-bold">登入</h1>
        <p className="text-muted">雲端資料庫尚未設定，目前為訪客模式：所有資料都存在這台裝置的瀏覽器，功能都能正常使用。</p>
        <Link href="/" className="inline-block rounded-full bg-accent px-5 py-2 font-bold text-accent-fg">
          繼續使用 →
        </Link>
      </div>
    );
  }

  if (session) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10 text-center">
        <h1 className="font-display text-3xl font-bold">已登入</h1>
        <p className="text-muted">{session.user.email}，你的口味與片單會自動同步到雲端。</p>
        <Link href="/" className="inline-block rounded-full bg-accent px-5 py-2 font-bold text-accent-fg">
          回到今晚推薦 →
        </Link>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true);
    setMessage(null);
    const { data, error } =
      mode === "signin"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
    setBusy(false);
    if (error) {
      setMessage({ ok: false, text: translate(error.message) });
      return;
    }
    if (mode === "signup" && !data.session) {
      setMessage({ ok: true, text: "註冊成功！請到信箱點擊確認信中的連結，再回來登入。" });
      return;
    }
    router.push("/");
  }

  async function google() {
    await getSupabase()?.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
  }

  const input = "w-full rounded-[var(--radius)] border border-line bg-surface px-4 py-2.5";

  return (
    <div className="mx-auto max-w-sm space-y-6 py-6">
      <div className="text-center">
        <h1 className="font-display text-3xl font-bold">{mode === "signin" ? "登入" : "建立帳號"}</h1>
        <p className="mt-1 text-sm text-muted">登入後，口味與片單會在手機和電腦間同步。</p>
      </div>

      <button onClick={google} className="w-full rounded-[var(--radius)] border border-line bg-surface px-4 py-2.5 font-bold hover:border-accent">
        使用 Google 帳號繼續
      </button>

      <div className="flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" />或使用 Email<span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={submit} className="space-y-3">
        <label className="block space-y-1">
          <span className="text-sm">Email</span>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm">密碼</span>
          <input
            type="password"
            required
            minLength={6}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={input}
          />
        </label>
        {message && <p className={`text-sm ${message.ok ? "text-accent" : "text-red-500"}`} role="status">{message.text}</p>}
        <button disabled={busy} className="w-full rounded-[var(--radius)] bg-accent px-4 py-2.5 font-bold text-accent-fg">
          {busy ? "處理中…" : mode === "signin" ? "登入" : "註冊"}
        </button>
      </form>

      <p className="text-center text-sm text-muted">
        {mode === "signin" ? "還沒有帳號？" : "已經有帳號？"}
        <button onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMessage(null); }} className="ml-1 text-accent">
          {mode === "signin" ? "建立帳號" : "登入"}
        </button>
      </p>
      <p className="text-center text-xs text-muted">不想登入也可以直接使用，資料會存在這台裝置。</p>
    </div>
  );
}

function translate(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return "Email 或密碼錯誤。";
  if (/already registered/i.test(msg)) return "這個 Email 已經註冊過，請直接登入。";
  if (/email not confirmed/i.test(msg)) return "Email 尚未驗證，請先到信箱點擊確認信。";
  if (/password/i.test(msg)) return "密碼至少需要 6 個字元。";
  return `發生錯誤：${msg}`;
}
