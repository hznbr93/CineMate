"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { useStore } from "@/lib/store";
import { SYNC_LABEL } from "@/components/AccountButton";

type Mode = "signin" | "signup" | "forgot";

const GOOGLE = process.env.NEXT_PUBLIC_AUTH_GOOGLE === "true";
const input =
  "w-full rounded-[var(--radius)] border border-line bg-surface px-4 py-2.5 outline-none transition focus:border-accent focus:shadow-[0_0_0_4px_rgb(var(--glow)/0.18)]";

export default function LoginPage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-muted">載入中…</p>}>
      <Login />
    </Suspense>
  );
}

function Login() {
  const { cloud, session, ready } = useStore();
  const resetting = useSearchParams().get("mode") === "reset";

  if (!cloud) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10 text-center">
        <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">登入</h1>
        <p className="text-muted">雲端資料庫尚未設定，目前為訪客模式：所有資料都存在這台裝置的瀏覽器，功能都能正常使用。</p>
        <Link href="/" className="btn-glow inline-block rounded-full px-5 py-2">
          繼續使用 →
        </Link>
      </div>
    );
  }
  if (!ready) return <p className="py-20 text-center text-muted">載入中…</p>;
  if (session && resetting) return <NewPassword />;
  if (session) return <Account />;
  return <AuthForm />;
}

/** 已登入：帳號資訊、同步狀態、登出 */
function Account() {
  const router = useRouter();
  const { session, sync, signOut, state } = useStore();
  const [busy, setBusy] = useState(false);
  if (!session) return null;
  const email = session.user.email ?? "";
  const provider = session.user.app_metadata?.provider === "google" ? "Google 帳號" : "Email 與密碼";
  const stats = [
    ["喜歡", state.likes.length],
    ["評分", Object.keys(state.ratings).length],
    ["想看", state.watchlist.length],
  ] as const;

  return (
    <div className="mx-auto max-w-sm space-y-6 py-6">
      <div className="pop-in glass space-y-4 rounded-[var(--radius)] p-6 text-center">
        <span className="btn-glow mx-auto grid h-16 w-16 place-items-center rounded-full text-2xl font-black uppercase">{email.slice(0, 1)}</span>
        <div>
          <h1 className="font-display text-2xl font-black">我的帳號</h1>
          <p className="mt-1 break-all text-sm">{email}</p>
          <p className="text-xs text-muted">登入方式：{provider}</p>
        </div>
        <p
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs ring-1 ${
            sync === "error" ? "text-red-400 ring-red-400/40" : sync === "synced" ? "text-emerald-400 ring-emerald-400/40" : "text-amber-400 ring-amber-400/40"
          }`}
          role="status"
        >
          ● {SYNC_LABEL[sync]}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {stats.map(([label, n]) => (
            <div key={label} className="rounded-[var(--radius)] bg-surface-2/60 py-2">
              <p className="text-gradient text-xl font-black">{n}</p>
              <p className="text-xs text-muted">{label}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted">口味、評分、片單與主題會自動同步，換手機或電腦登入同一個帳號就能接著用。</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Link href="/" className="btn-glow rounded-full py-2.5 text-center">
          回到今晚推薦
        </Link>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await signOut();
            router.push("/");
          }}
          className="press glass rounded-full py-2.5 hover:border-red-400"
        >
          {busy ? "登出中…" : "登出"}
        </button>
      </div>
      <p className="text-center text-xs text-muted">登出後這台裝置上的個人資料會清除，雲端資料仍保留，下次登入就會回來。</p>
    </div>
  );
}

/** 從重設密碼信點進來後設定新密碼 */
function NewPassword() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = (await getSupabase()?.auth.updateUser({ password })) ?? {};
    setBusy(false);
    if (error) return setMessage({ ok: false, text: translate(error.message) });
    setMessage({ ok: true, text: "密碼已更新！" });
    setTimeout(() => router.push("/"), 1000);
  }

  return (
    <div className="mx-auto max-w-sm space-y-6 py-6">
      <div className="text-center">
        <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">設定新密碼</h1>
        <p className="mt-1 text-sm text-muted">輸入新的密碼，之後用它登入。</p>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <PasswordField value={password} onChange={setPassword} show={show} onToggle={() => setShow(!show)} autoComplete="new-password" label="新密碼" />
        {message && <Message {...message} />}
        <button disabled={busy} className="btn-glow w-full rounded-[var(--radius)] px-4 py-2.5">
          {busy ? "處理中…" : "更新密碼"}
        </button>
      </form>
    </div>
  );
}

function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function switchMode(m: Mode) {
    setMode(m);
    setMessage(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true);
    setMessage(null);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/login?mode=reset` });
        if (error) return setMessage({ ok: false, text: translate(error.message) });
        return setMessage({ ok: true, text: "已寄出重設密碼信，請到信箱點擊連結。沒收到的話記得看垃圾郵件。" });
      }
      const { data, error } =
        mode === "signin"
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
      if (error) return setMessage({ ok: false, text: translate(error.message) });
      if (mode === "signup" && !data.session) {
        return setMessage({ ok: true, text: "註冊成功！請到信箱點擊確認信中的連結，完成後就會自動登入。" });
      }
      router.push("/");
    } catch {
      setMessage({ ok: false, text: "連線失敗，請檢查網路後再試一次。" });
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    await getSupabase()?.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
  }

  const title = { signin: "登入", signup: "建立帳號", forgot: "忘記密碼" }[mode];
  const tab = (on: boolean) => `flex-1 rounded-full py-1.5 text-sm ${on ? "btn-glow" : "text-muted hover:text-fg"}`;

  return (
    <div className="mx-auto max-w-sm space-y-6 py-6">
      <div className="text-center">
        <span className="float inline-block text-4xl" aria-hidden>
          🎬
        </span>
        <h1 className="font-display text-gradient mt-1 text-3xl font-black md:text-4xl">{title}</h1>
        <p className="mt-1 text-sm text-muted">
          {mode === "forgot" ? "輸入註冊時的 Email，我們會寄重設密碼的連結給你。" : "登入後，口味與片單會在手機和電腦間同步。"}
        </p>
      </div>

      {mode !== "forgot" && (
        <div className="flex rounded-full border border-line p-1" role="tablist">
          <button role="tab" aria-selected={mode === "signin"} className={tab(mode === "signin")} onClick={() => switchMode("signin")}>
            登入
          </button>
          <button role="tab" aria-selected={mode === "signup"} className={tab(mode === "signup")} onClick={() => switchMode("signup")}>
            建立帳號
          </button>
        </div>
      )}

      {GOOGLE && mode !== "forgot" && (
        <>
          <button onClick={google} className="press glass flex w-full items-center justify-center gap-2 rounded-[var(--radius)] px-4 py-2.5 font-bold hover:border-accent">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-xs font-black text-[#4285F4]">G</span>
            使用 Google 帳號繼續
          </button>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" />或使用 Email<span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}

      <form onSubmit={submit} className="space-y-3">
        <label className="block space-y-1">
          <span className="text-sm">Email</span>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} placeholder="you@example.com" />
        </label>
        {mode !== "forgot" && (
          <PasswordField
            value={password}
            onChange={setPassword}
            show={show}
            onToggle={() => setShow(!show)}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            label="密碼"
            hint={mode === "signup" ? "至少 6 個字元" : undefined}
          />
        )}
        {mode === "signin" && (
          <p className="text-right">
            <button type="button" onClick={() => switchMode("forgot")} className="text-xs text-muted underline hover:text-accent">
              忘記密碼？
            </button>
          </p>
        )}
        {message && <Message {...message} />}
        <button disabled={busy} className="btn-glow w-full rounded-[var(--radius)] px-4 py-2.5">
          {busy ? "處理中…" : { signin: "登入", signup: "註冊", forgot: "寄出重設信" }[mode]}
        </button>
      </form>

      {mode === "forgot" && (
        <p className="text-center text-sm">
          <button onClick={() => switchMode("signin")} className="text-accent">
            ← 回到登入
          </button>
        </p>
      )}
      <p className="text-center text-xs text-muted">
        不想登入也可以直接使用，資料會存在這台裝置。
        <br />
        之後再登入，現有的口味和片單會一起合併到帳號裡。
      </p>
    </div>
  );
}

function PasswordField(p: { value: string; onChange: (v: string) => void; show: boolean; onToggle: () => void; autoComplete: string; label: string; hint?: string }) {
  return (
    <label className="block space-y-1">
      <span className="flex justify-between text-sm">
        {p.label}
        {p.hint && <span className="text-xs text-muted">{p.hint}</span>}
      </span>
      <span className="relative block">
        <input
          type={p.show ? "text" : "password"}
          required
          minLength={6}
          autoComplete={p.autoComplete}
          value={p.value}
          onChange={(e) => p.onChange(e.target.value)}
          className={`${input} pr-16`}
        />
        <button type="button" onClick={p.onToggle} className="absolute inset-y-0 right-3 text-xs text-muted hover:text-fg" aria-label={p.show ? "隱藏密碼" : "顯示密碼"}>
          {p.show ? "隱藏" : "顯示"}
        </button>
      </span>
    </label>
  );
}

function Message({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p className={`bounce-in rounded-[var(--radius)] px-3 py-2 text-sm ${ok ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`} role="status">
      {text}
    </p>
  );
}

function translate(msg: string): string {
  if (/failed to fetch|network|fetch failed/i.test(msg)) return "連線失敗，請檢查網路後再試一次。";
  if (/invalid login credentials/i.test(msg)) return "Email 或密碼錯誤。";
  if (/already registered/i.test(msg)) return "這個 Email 已經註冊過，請直接登入。";
  if (/email not confirmed/i.test(msg)) return "Email 尚未驗證，請先到信箱點擊確認信。";
  if (/rate limit|too many|security purposes/i.test(msg)) return "嘗試太多次了，請稍等一分鐘再試。";
  if (/signups not allowed/i.test(msg)) return "目前暫停開放註冊。";
  if (/same.*password|different from the old/i.test(msg)) return "新密碼不能和舊密碼相同。";
  if (/password/i.test(msg)) return "密碼至少需要 6 個字元。";
  if (/invalid.*email|email.*invalid/i.test(msg)) return "Email 格式不正確。";
  return `發生錯誤：${msg}`;
}
