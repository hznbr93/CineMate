"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { accountApi } from "@/lib/account";
import { SYNC_LABEL } from "@/components/AccountButton";
import { MascotMessage } from "@/components/MascotLoading";

type Mode = "signin" | "signup" | "forgot";

const MIN_PASSWORD = 8;
const input =
  "w-full rounded-[var(--radius)] border border-line bg-surface px-4 py-2.5 outline-none transition focus:border-accent focus:shadow-[0_0_0_4px_rgb(var(--glow)/0.18)]";

export default function LoginPage() {
  const { cloud, user, ready } = useStore();

  if (!ready) return <MascotMessage text="小影正在準備中…" loading className="py-20" />;
  if (!cloud) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10 text-center">
        <h1 className="font-display text-gradient text-3xl font-black md:text-4xl">登入</h1>
        <p className="text-muted">這個環境沒有開啟帳號功能，目前為訪客模式：所有資料都存在這台裝置的瀏覽器，功能都能正常使用。</p>
        <Link href="/" className="btn-glow inline-block rounded-full px-5 py-2">
          繼續使用 →
        </Link>
      </div>
    );
  }
  return user ? <Account /> : <AuthForm />;
}

/* ---------------- 已登入：帳號頁 ---------------- */

function Account() {
  const router = useRouter();
  const { user, sync, signOut, state } = useStore();
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<"password" | "delete" | null>(null);
  if (!user) return null;
  const stats = [
    ["喜歡", state.likes.length],
    ["評分", Object.keys(state.ratings).length],
    ["想看", state.watchlist.length],
  ] as const;
  if (user.mustChange) return <section className="mx-auto max-w-md"><h1 className="text-xl font-bold">請先更換臨時密碼</h1><ChangePassword onDone={() => window.location.reload()} /><button onClick={signOut}>登出</button></section>;
  const since = new Date(user.createdAt).toLocaleDateString("zh-TW", { year: "numeric", month: "long", day: "numeric" });

  return (
    <div className="mx-auto max-w-sm space-y-6 py-6">
      <div className="pop-in glass space-y-4 rounded-[var(--radius)] p-6 text-center">
        <span className="btn-glow mx-auto grid h-16 w-16 place-items-center rounded-full text-2xl font-black uppercase">{user.email.slice(0, 1)}</span>
        <div>
          <h1 className="font-display text-2xl font-black">我的帳號</h1>
          <p className="mt-1 break-all text-sm">{user.email}</p>
          <p className="text-xs text-muted">{since} 加入</p>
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
        <p className="text-xs text-muted">口味、評分、片單與主題會自動存到帳號，換瀏覽器登入同一個帳號就能接著用。</p>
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
      <p className="text-center text-xs text-muted">登出後這台裝置上的個人資料會清除，帳號資料仍保留，下次登入就會回來。</p>

      <div className="glass divide-y divide-line rounded-[var(--radius)]">
        {user.role === "admin" && <Link className="block p-4 font-bold text-accent" href="/admin">管理員後台 →</Link>}
        <Expandable title="🔑 修改密碼" open={panel === "password"} onToggle={() => setPanel(panel === "password" ? null : "password")}>
          <ChangePassword onDone={() => setPanel(null)} />
        </Expandable>
        {user.role !== "admin" && <Expandable title="🗑️ 刪除帳號" open={panel === "delete"} onToggle={() => setPanel(panel === "delete" ? null : "delete")} danger>
          <DeleteAccount />
        </Expandable>}
      </div>
    </div>
  );
}

function Expandable(p: { title: string; open: boolean; onToggle: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <button onClick={p.onToggle} aria-expanded={p.open} className={`flex w-full items-center justify-between px-4 py-3 text-left text-sm ${p.danger ? "text-red-400" : ""}`}>
        {p.title}
        <span className={`text-muted transition-transform ${p.open ? "rotate-90" : ""}`}>›</span>
      </button>
      {p.open && <div className="px-4 pb-4">{p.children}</div>}
    </div>
  );
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await accountApi.changePassword(current, next);
    setBusy(false);
    if (!r.ok) return setMessage({ ok: false, text: r.error });
    setMessage({ ok: true, text: "密碼已更新，其他裝置上的登入已登出。" });
    setCurrent("");
    setNext("");
    setTimeout(onDone, 1500);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <PasswordField label="目前的密碼" value={current} onChange={setCurrent} show={show} onToggle={() => setShow(!show)} autoComplete="current-password" />
      <PasswordField label="新密碼" hint={`至少 ${MIN_PASSWORD} 個字元`} value={next} onChange={setNext} show={show} onToggle={() => setShow(!show)} autoComplete="new-password" min={MIN_PASSWORD} />
      {message && <Message {...message} />}
      <button disabled={busy} className="btn-glow w-full rounded-[var(--radius)] py-2 text-sm">
        {busy ? "處理中…" : "更新密碼"}
      </button>
    </form>
  );
}

function DeleteAccount() {
  const router = useRouter();
  const { deleteAccount } = useStore();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm("確定要刪除帳號嗎？帳號裡的口味、評分與片單都會永久刪除，無法復原。")) return;
    setBusy(true);
    const err = await deleteAccount(password);
    setBusy(false);
    if (err) return setError(err);
    router.push("/");
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-xs text-muted">帳號與帳號裡的所有資料會永久刪除。請輸入密碼確認。</p>
      <PasswordField label="密碼" value={password} onChange={setPassword} show={show} onToggle={() => setShow(!show)} autoComplete="current-password" />
      {error && <Message ok={false} text={error} />}
      <button disabled={busy} className="press w-full rounded-[var(--radius)] border border-red-400/60 py-2 text-sm text-red-400 hover:bg-red-500/10">
        {busy ? "刪除中…" : "永久刪除帳號"}
      </button>
    </form>
  );
}

/* ---------------- 未登入：登入／註冊 ---------------- */

function AuthForm() {
  const router = useRouter();
  const { signIn, state } = useStore();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasGuestData = state.onboarded;

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "forgot") return;
    setBusy(true);
    setError(null);
    const result = await signIn(mode, email, password);
    setBusy(false);
    if (typeof result === "string") return setError(result);
    if (!result.mustChange) router.push("/");
  }

  const tab = (on: boolean) => `flex-1 rounded-full py-1.5 text-sm ${on ? "btn-glow" : "text-muted hover:text-fg"}`;

  if (mode === "forgot") {
    return (
      <div className="mx-auto max-w-sm space-y-6 py-6">
        <div className="text-center">
          <span className="float inline-block text-4xl" aria-hidden>
            🔑
          </span>
          <h1 className="font-display text-gradient mt-1 text-3xl font-black md:text-4xl">忘記密碼</h1>
        </div>
        <div className="glass space-y-3 rounded-[var(--radius)] p-5 text-sm">
          <p>這個版本的帳號存在架站電腦的資料庫裡，沒有寄信功能，所以無法自動寄重設信。</p>
          <p>請聯絡網站管理員，由管理員在伺服器上執行下面的指令幫你設定新密碼：</p>
          <pre className="overflow-x-auto rounded-[var(--radius)] bg-bg/70 p-3 text-xs">npm run reset-password -- 你的Email</pre>
          <p className="text-xs text-muted">登入後也可以隨時在「我的帳號 → 修改密碼」自行更改。</p>
        </div>
        <p className="text-center text-sm">
          <button onClick={() => switchMode("signin")} className="text-accent">
            ← 回到登入
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm space-y-6 py-6">
      <div className="text-center">
        <span className="float inline-block text-4xl" aria-hidden>
          🎬
        </span>
        <h1 className="font-display text-gradient mt-1 text-3xl font-black md:text-4xl">{mode === "signin" ? "登入" : "建立帳號"}</h1>
        <p className="mt-1 text-sm text-muted">登入後，口味與片單會存到帳號，換瀏覽器也能接著用。</p>
      </div>

      <div className="flex rounded-full border border-line p-1" role="tablist">
        <button role="tab" aria-selected={mode === "signin"} className={tab(mode === "signin")} onClick={() => switchMode("signin")}>
          登入
        </button>
        <button role="tab" aria-selected={mode === "signup"} className={tab(mode === "signup")} onClick={() => switchMode("signup")}>
          建立帳號
        </button>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <label className="block space-y-1">
          <span className="text-sm">Email</span>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} placeholder="you@example.com" />
        </label>
        <PasswordField
          label="密碼"
          hint={mode === "signup" ? `至少 ${MIN_PASSWORD} 個字元` : undefined}
          value={password}
          onChange={setPassword}
          show={show}
          onToggle={() => setShow(!show)}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          min={mode === "signup" ? MIN_PASSWORD : 1}
        />
        {mode === "signin" && (
          <p className="text-right">
            <button type="button" onClick={() => switchMode("forgot")} className="text-xs text-muted underline hover:text-accent">
              忘記密碼？
            </button>
          </p>
        )}
        {error && <Message ok={false} text={error} />}
        <button disabled={busy} className="btn-glow w-full rounded-[var(--radius)] px-4 py-2.5">
          {busy ? "處理中…" : mode === "signin" ? "登入" : "註冊"}
        </button>
      </form>

      <p className="text-center text-xs text-muted">
        {hasGuestData ? "你目前用訪客身分建立的口味和片單，登入後會一起合併到帳號裡。" : "不想登入也可以直接使用，資料會存在這台裝置。"}
      </p>
      {!hasGuestData && (
        <p className="text-center text-sm">
          <Link href="/onboarding" className="text-accent hover:underline">
            先不登入，去建立口味 →
          </Link>
        </p>
      )}
    </div>
  );
}

/* ---------------- 共用 ---------------- */

function PasswordField(p: { value: string; onChange: (v: string) => void; show: boolean; onToggle: () => void; autoComplete: string; label: string; hint?: string; min?: number }) {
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
          minLength={p.min ?? 1}
          autoComplete={p.autoComplete}
          value={p.value}
          onChange={(e) => p.onChange(e.target.value)}
          className={`${input} pr-16`}
        />
        <button type="button" onClick={p.onToggle} className="absolute inset-y-0 right-1 px-2 text-xs text-muted hover:text-fg" aria-label={p.show ? "隱藏密碼" : "顯示密碼"}>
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
