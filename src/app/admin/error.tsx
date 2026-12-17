"use client";
export default function ErrorPanel({ reset }: { reset: () => void }) {
  return (
    <section role="alert">
      讀取管理資料失敗。
      <button className="text-accent" onClick={reset}>
        重試
      </button>
    </section>
  );
}
