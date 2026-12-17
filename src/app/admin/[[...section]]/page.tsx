import { Suspense, type ReactNode } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import { dbEnabled } from "@/lib/server/db";
import {
  members,
  overview,
  reports,
  status,
  logs,
  time,
  size,
  type Filters,
} from "@/lib/server/admin";
import { adminMovie } from "@/lib/server/admin";
import { Poster } from "@/components/Poster";
import { Action, IndexProgress } from "../Actions";
import "../admin.css";

const titles: Record<string, string> = {
  "": "後台總覽",
  users: "使用者管理",
  reports: "回報管理",
  "data-status": "資料狀態",
  "audit-logs": "操作紀錄",
};
type Props = PageProps<"/admin/[[...section]]">;
export default function Page(props: Props) {
  return (
    <Suspense fallback={<p role="status">正在載入管理資料…</p>}>
      <Dashboard {...props} />
    </Suspense>
  );
}
async function Dashboard({ params, searchParams }: Props) {
  await io();
  const user = dbEnabled() ? await currentUser(true) : null;
  if (!user || user.mustChange) redirect("/login");
  if (user.role !== "admin") redirect("/");
  const section = (await params).section?.join("/") ?? "";
  if (!Object.hasOwn(titles, section)) notFound();
  const query = await searchParams;
  const get = (k: string) =>
    typeof query[k] === "string" ? query[k].trim().slice(0, 254) : "";
  const filter = get("filter");
  const f = {
    filter: ["user", "admin", "active", "revoked"].includes(filter)
      ? filter
      : "",
    q: get("q"),
    id: get("id"),
    movie: get("movie"),
    old: get("order") === "old",
    page: /^[1-9]\d{0,5}$/.test(get("page")) ? Number(get("page")) : 1,
  };
  const nav = (
    <nav>
      {Object.entries(titles).map(([key, title]) => (
        <Link
          key={key}
          aria-current={key === section ? "page" : undefined}
          href={key ? "/admin/" + key : "/admin"}
        >
          {title}
        </Link>
      ))}
      <Link href="/">← 返回 CineMate</Link>
    </nav>
  );
  return (
    <div className="cm-admin">
      <aside className="hidden md:block">
        <strong>管理員後台</strong>
        {nav}
      </aside>
      <div className="min-w-0">
        <details className="md:hidden" key={section}>
          <summary>☰　管理選單</summary>
          {nav}
        </details>
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-3xl font-black">
            {titles[section]}
          </h1>
          <span className="text-sm text-muted">CineMate ／ 台北時間</span>
        </header>
        <Suspense
          key={JSON.stringify([section, f])}
          fallback={<p role="status">讀取中…</p>}
        >
          <Content section={section} f={f} />
        </Suspense>
      </div>
    </div>
  );
}

function Table({ heads, rows }: { heads: string; rows: ReactNode[][] }) {
  if (!rows.length) return <p className="panel">目前沒有符合的紀錄。</p>;
  return (
    <div className="panel overflow-x-auto" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {heads.split(" ").map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
async function Film({
  id,
  title,
  original,
}: {
  id: number;
  title?: string;
  original?: string;
}) {
  const m = await adminMovie(id);
  return (
    <Link className="flex items-center gap-3" href={"/movie/" + id}>
      {m && <Poster movie={m} className="w-12 shrink-0" />}
      <span>
        {m?.title || title || "電影詳情"} · {m?.year ?? "—"}
        <small>{m?.originalTitle || original}</small>
        <small>TMDB {id} ↗</small>
      </span>
    </Link>
  );
}
async function Content({ section, f }: { section: string; f: Filters }) {
  if (!section) {
    const { counts, top } = overview();
    return (
      <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {Object.entries(counts).map(([k, v]) => (
            <div className="panel p-4" key={k}>
              {k}
              <strong className="block text-3xl text-accent">
                {String(v)}
              </strong>
            </div>
          ))}
        </div>
        <h2>想看排行榜 · TOP 10</h2>
        <Table
          heads="排名 電影 想看人數"
          rows={top.map((r, i) => [
            i + 1,
            <Film key={r.movie_id} id={r.movie_id} />,
            r.total,
          ])}
        />
        <h2>最近註冊 · 10 人</h2>
        <Table
          heads="帳號 角色 註冊時間"
          rows={members(f, true).map((r) => [
            <Link key={r.id} href={"/admin/users?id=" + r.id}>
              {r.email}
            </Link>,
            r.role,
            time(r.created_at),
          ])}
        />
      </>
    );
  }
  if (section === "data-status")
    return (
      <>
        <Table
          heads="項目 最新紀錄"
          rows={Object.entries(status()).map(([k, v]) => [
            k,
            String(v ?? "尚無紀錄"),
          ])}
        />
        <p className="text-sm text-muted">
          同週優先採用官方匯入週報。累計快照筆數包含近一年上映電影，非單週有售票的電影數。
        </p>
      </>
    );
  const users = section === "users";
  const url = (page: number) =>
    "/admin/" +
    section +
    "?" +
    new URLSearchParams({
      q: f.q,
      filter: f.filter,
      order: f.old ? "old" : "new",
      page: String(page),
      movie: f.movie,
      id: f.id,
    });
  const pager = (length: number) => (
    <div className="flex items-center justify-end gap-4">
      {f.page > 1 && <Link href={url(f.page - 1)}>上一頁</Link>}第 {f.page} 頁
      {length > size && <Link href={url(f.page + 1)}>下一頁</Link>}
    </div>
  );
  if (section === "audit-logs") {
    const labels: Record<string, string> = {
      reset: "重設密碼 · 使用者",
      delete: "刪除帳號 · 使用者",
      revoke: "撤銷 · 回報",
      batch: "批次撤銷 · 電影",
    };
    const rows = logs(f.page);
    return (
      <>
        <Table
          heads="操作時間 操作者 操作及目標 結果 備註"
          rows={rows
            .slice(0, size)
            .map((r) => [
              time(r.at),
              r.actor,
              labels[r.action] + " " + r.target,
              r.result,
              r.note,
            ])}
        />
        {pager(rows.length)}
      </>
    );
  }
  const form = (
    <form className="flex flex-wrap gap-2" key={JSON.stringify(f)}>
      <input
        name="q"
        aria-label="搜尋"
        className="min-w-0 flex-1"
        placeholder={users ? "名稱或 Email" : "片名、TMDB ID 或回報者"}
        defaultValue={f.q}
        maxLength={254}
      />
      {f.movie && <input type="hidden" name="movie" value={f.movie} />}
      <select aria-label="篩選" name="filter" defaultValue={f.filter}>
        <option value="">全部</option>
        {users ? (
          <>
            <option value="user">一般使用者</option>
            <option value="admin">管理員</option>
          </>
        ) : (
          <>
            <option value="active">有效</option>
            <option value="revoked">已撤銷</option>
          </>
        )}
      </select>
      <select
        aria-label="時間排序"
        name="order"
        defaultValue={f.old ? "old" : "new"}
      >
        <option value="new">新到舊</option>
        <option value="old">舊到新</option>
      </select>
      <button>搜尋</button>
      <Link className="self-center" href={"/admin/" + section}>
        清除
      </Link>
    </form>
  );
  if (users) {
    const rows = members(f);
    return (
      <>
        {f.id ? <Link href="/admin/users">← 全部使用者</Link> : form}
        <Table
          heads="使用者名稱／Email／ID 角色 註冊／最近登入 評分 想看 回報 操作"
          rows={rows.slice(0, size).map((r) => {
            const summary =
              r.email +
              " · " +
              r.id +
              " · 評分 " +
              r.ratings +
              " ／ 想看 " +
              r.wants +
              " ／ 回報 " +
              r.reports;
            return [
              <div key={r.id}>
                <Link href={"/admin/users?id=" + r.id}>
                  {r.username ?? r.email.split("@")[0]} · 詳情
                </Link>
                <small>{r.email}</small>
                <small>{r.id}</small>
              </div>,
              r.role,
              <div key="time">
                {time(r.created_at)}
                <small>{time(r.last_login)}</small>
              </div>,
              r.ratings,
              r.wants,
              <Link key="reports" href={"/admin/reports?q=" + r.id}>
                {r.reports}
              </Link>,
              r.role === "user" ? (
                <div key={r.id} className="grid gap-2">
                  <Action action="reset" id={r.id} summary={summary} />
                  <Action action="delete" id={r.id} summary={summary} />
                </div>
              ) : (
                "受保護"
              ),
            ];
          })}
        />
        {!f.id && pager(rows.length)}
        {f.id && rows[0] && (
          <>
            <h2>帳號詳細資料</h2>
            <Table
              heads="項目 內容"
              rows={[
                ["ID", rows[0].id],
                ["使用者名稱", rows[0].username ?? rows[0].email.split("@")[0]],
                ["Email", rows[0].email],
                ["註冊", time(rows[0].created_at)],
                ["最近登入", time(rows[0].last_login)],
                ["角色", rows[0].role],
                ["評分", rows[0].ratings],
                ["收藏", rows[0].wants],
                ["回報", rows[0].reports],
              ]}
            />
          </>
        )}
      </>
    );
  }
  const { rows, pending } = await reports(f);
  return (
    <>
      {form}
      {pending && <IndexProgress key={pending} />}
      {f.movie && <h2>TMDB {f.movie} 的回報</h2>}
      <Table
        heads="電影 回報者／時間 狀態 有效數 操作"
        rows={rows.slice(0, size).map((r) => {
          const summary = "TMDB " + r.movie_id + " · 有效 " + r.active + " 筆";
          return [
            <div key={r.movie_id}>
              <Film id={r.movie_id} title={r.title} original={r.original} />
              <Link href={"/admin/reports?movie=" + r.movie_id}>
                本片所有回報 →
              </Link>
            </div>,
            <div key="who">
              #{r.id} · {r.legacy ? "舊版紀錄" : (r.email ?? "匿名")}
              <small>{time(r.created_at)}</small>
            </div>,
            r.status === "active" ? (
              "有效"
            ) : (
              <div key="reason">
                已撤銷
                <small>
                  {time(r.revoked_at)} ／ {r.revoked_by}
                </small>
                {r.reason}
              </div>
            ),
            r.active,
            <div key={r.id} className="grid gap-2">
              {r.status === "active" && (
                <Action
                  action="revoke"
                  id={r.id}
                  summary={summary + " · 回報 #" + r.id}
                />
              )}
              {r.active > 0 && (
                <Action action="batch" id={r.movie_id} summary={summary} />
              )}
            </div>,
          ];
        })}
      />
      {pager(rows.length)}
    </>
  );
}
