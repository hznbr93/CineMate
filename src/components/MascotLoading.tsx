import { Mascot, type MascotMood } from "./Mascot";

/** 載入中、找不到資料時的小影畫面 */
export function MascotMessage({
  text,
  mood = "think",
  loading = false,
  children,
  className = "py-14",
}: {
  text: string;
  mood?: MascotMood;
  loading?: boolean;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center gap-3 text-center ${className}`} role={loading ? "status" : undefined}>
      <Mascot mood={mood} size={88} label="" />
      <p className="max-w-md text-muted">{text}</p>
      {loading && (
        <span className="dots" aria-hidden>
          <span />
          <span />
          <span />
        </span>
      )}
      {children}
    </div>
  );
}
