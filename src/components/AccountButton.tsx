"use client";
import Link from "next/link";
import { useStore, type SyncStatus } from "@/lib/store";

const SYNC_DOT: Record<SyncStatus, string> = {
  local: "bg-zinc-400",
  syncing: "bg-amber-400 animate-pulse",
  synced: "bg-emerald-400",
  error: "bg-red-500",
};

export const SYNC_LABEL: Record<SyncStatus, string> = {
  local: "未登入，資料只存在這台裝置",
  syncing: "同步中…",
  synced: "已同步到雲端",
  error: "同步失敗，資料仍保存在這台裝置，稍後會再試",
};

/** 導覽列右上角：未登入顯示「登入」，登入後顯示頭像與同步狀態 */
export function AccountButton() {
  const { cloud, session, sync } = useStore();
  if (!cloud) return null;
  if (!session)
    return (
      <Link href="/login" className="btn-glow shrink-0 rounded-full px-4 py-1.5 text-sm">
        登入
      </Link>
    );
  const email = session.user.email ?? "";
  const avatar = session.user.user_metadata?.avatar_url as string | undefined;
  return (
    <Link href="/login" className="press relative shrink-0" aria-label={`帳號：${email}（${SYNC_LABEL[sync]}）`} title={`${email}\n${SYNC_LABEL[sync]}`}>
      {avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-full ring-2 ring-accent/60" />
      ) : (
        <span className="btn-glow grid h-9 w-9 place-items-center rounded-full text-sm font-black uppercase">{email.slice(0, 1) || "?"}</span>
      )}
      <span className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full ring-2 ring-bg ${SYNC_DOT[sync]}`} aria-hidden />
    </Link>
  );
}
