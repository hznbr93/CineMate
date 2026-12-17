"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
export function IndexProgress() {
  const router = useRouter();
  useEffect(() => {
    const timer = setTimeout(() => router.refresh(), 3000);
    return () => clearTimeout(timer);
  }, [router]);
  return <p role="status">片名索引分批更新中，搜尋結果將自動更新。</p>;
}
const labels = {
  reset: "重設密碼",
  delete: "刪除帳號",
  revoke: "撤銷回報",
  batch: "整部撤銷",
};
export function Action({
  action,
  id,
  summary,
}: {
  action: keyof typeof labels;
  id: string | number;
  summary: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const router = useRouter();
  const deleting = action === "delete";
  return (
    <>
      <button
        className={deleting ? "danger" : ""}
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
      >
        {labels[action]}
      </button>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => dialog.current?.querySelector("form")?.reset()}
      >
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            if (
              deleting &&
              !window.confirm("最後確認：永久刪除 " + summary + "？")
            )
              return;
            setBusy(true);
            setError("");
            try {
              const res = await fetch("/api/admin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action, id, ...fields }),
              });
              const data = await res.json();
              if (!res.ok || !data.ok) {
                setError(data.error || "操作失敗");
                return;
              }
              dialog.current?.close();
              router.refresh();
              window.alert(labels[action] + "成功");
            } catch {
              setError("連線失敗，請重新整理確認結果。");
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>{labels[action]}</h2>
          <p>{summary}</p>
          {deleting ? (
            <>
              <strong className="danger">
                帳號、評分與收藏將永久刪除，無法復原。回報將匿名保留。
              </strong>
              <label>
                請輸入完整 ID 確認
                <input name="confirm" required pattern={String(id)} />
              </label>
            </>
          ) : action === "reset" ? (
            <label>
              臨時密碼（將登出所有裝置，下次登入須更換）
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={200}
                required
              />
            </label>
          ) : (
            <label>
              {action === "batch" ? "撤銷本片全部有效回報" : "只撤銷這筆回報"}
              ，原因選填，請勿填入敏感資訊
              <textarea name="reason" maxLength={300} />
            </label>
          )}
          {error && (
            <p role="alert" className="danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              取消
            </button>
            <button className="danger" disabled={busy}>
              {busy ? "處理中…" : "確認" + labels[action]}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
