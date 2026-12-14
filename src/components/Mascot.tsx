/**
 * 網站吉祥物「小影」：一隻爆米花桶。純 SVG，不需要圖片檔。
 * mood 決定表情與動作；動畫都寫在 globals.css（mascot-*），使用者偏好減少動態時會停止。
 */
export type MascotMood = "wave" | "point" | "think" | "happy" | "cheer" | "sleep" | "sad";

const INK = "#2b2118";
const CREAM = "#fff6e4";
const STRIPE = "#ef4b4b";

export function Mascot({ mood = "wave", size = 96, className = "", label = "小影" }: { mood?: MascotMood; size?: number; className?: string; label?: string }) {
  const closed = mood === "sleep";
  const smiley = mood === "happy" || mood === "cheer";
  return (
    <svg
      viewBox="0 0 120 150"
      width={size}
      height={(size * 150) / 120}
      role="img"
      aria-label={label}
      className={`mascot shrink-0 overflow-visible ${className}`}
    >
      <defs>
        <clipPath id="mascot-bucket">
          <path d="M26 56 L94 56 L87 126 Q86 133 79 133 L41 133 Q34 133 33 126 Z" />
        </clipPath>
      </defs>

      {/* 影子 */}
      <ellipse cx="60" cy="144" rx="30" ry="4" fill="rgb(0 0 0 / 0.18)" className="mascot-shadow" />

      <g className="mascot-bob">
        {/* 腳 */}
        <ellipse cx="48" cy="137" rx="8" ry="4.5" fill={INK} />
        <ellipse cx="72" cy="137" rx="8" ry="4.5" fill={INK} />

        {/* 左手 */}
        {mood === "cheer" ? (
          <g className="mascot-cheer-left">
            <path d="M29 88 Q16 78 12 62" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
            <circle cx="12" cy="60" r="5" fill={CREAM} stroke={INK} strokeWidth="2.5" />
          </g>
        ) : (
          <g>
            <path d="M29 90 Q17 96 14 108" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
            <circle cx="14" cy="110" r="5" fill={CREAM} stroke={INK} strokeWidth="2.5" />
          </g>
        )}

        {/* 右手：依動作不同 */}
        {mood === "wave" && (
          <g className="mascot-wave">
            <path d="M91 88 Q104 80 108 64" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
            <circle cx="108" cy="61" r="5" fill={CREAM} stroke={INK} strokeWidth="2.5" />
          </g>
        )}
        {mood === "point" && (
          <g className="mascot-point">
            <path d="M91 90 L112 84" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
            <circle cx="114" cy="83" r="5" fill={CREAM} stroke={INK} strokeWidth="2.5" />
          </g>
        )}
        {mood === "cheer" && (
          <g className="mascot-cheer-right">
            <path d="M91 88 Q104 78 108 62" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
            <circle cx="108" cy="60" r="5" fill={CREAM} stroke={INK} strokeWidth="2.5" />
          </g>
        )}
        {mood === "think" && (
          <g>
            <path d="M91 92 Q102 100 90 108" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
            <circle cx="88" cy="109" r="5" fill={CREAM} stroke={INK} strokeWidth="2.5" />
          </g>
        )}
        {(mood === "happy" || mood === "sleep" || mood === "sad") && (
          <g>
            <path d="M91 90 Q103 96 106 108" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
            <circle cx="106" cy="110" r="5" fill={CREAM} stroke={INK} strokeWidth="2.5" />
          </g>
        )}

        {/* 爆米花 */}
        <g className="mascot-corn" stroke="#e2b874" strokeWidth="2" fill={CREAM}>
          <circle cx="34" cy="50" r="12" />
          <circle cx="86" cy="50" r="12" />
          <circle cx="48" cy="38" r="13" />
          <circle cx="72" cy="38" r="13" />
          <circle cx="60" cy="27" r="12" className="mascot-kernel" />
          <circle cx="40" cy="27" r="7" className="mascot-kernel" style={{ animationDelay: "-1.3s" }} />
          <circle cx="81" cy="27" r="7" className="mascot-kernel" style={{ animationDelay: "-2.6s" }} />
        </g>

        {/* 桶身與紅白條紋 */}
        <g clipPath="url(#mascot-bucket)">
          <rect x="20" y="50" width="80" height="90" fill={CREAM} />
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x={24 + i * 16} y="50" width="8" height="90" fill={STRIPE} />
          ))}
        </g>
        <path d="M26 56 L94 56 L87 126 Q86 133 79 133 L41 133 Q34 133 33 126 Z" fill="none" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
        {/* 桶口 */}
        <rect x="21" y="50" width="78" height="11" rx="5.5" fill={CREAM} stroke={INK} strokeWidth="2.5" />
        <rect x="27" y="53" width="20" height="3" rx="1.5" fill="rgb(var(--glow) / 0.9)" />

        {/* 臉 */}
        <rect x="37" y="70" width="46" height="42" rx="15" fill="#fffaf0" stroke={INK} strokeWidth="2" />
        {closed ? (
          <g stroke={INK} strokeWidth="2.5" strokeLinecap="round" fill="none">
            <path d="M45 87 Q50 91 55 87" />
            <path d="M65 87 Q70 91 75 87" />
          </g>
        ) : smiley ? (
          <g stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none">
            <path d="M45 89 Q50 82 55 89" />
            <path d="M65 89 Q70 82 75 89" />
          </g>
        ) : (
          <g className="mascot-eyes">
            <ellipse cx="50" cy="87" rx="4.5" ry="5.5" fill={INK} />
            <ellipse cx="70" cy="87" rx="4.5" ry="5.5" fill={INK} />
            <circle cx="51.6" cy="85" r="1.6" fill="#fff" />
            <circle cx="71.6" cy="85" r="1.6" fill="#fff" />
          </g>
        )}
        {mood === "sad" && (
          <g stroke={INK} strokeWidth="2" strokeLinecap="round">
            <path d="M45 79 L53 81" />
            <path d="M75 79 L67 81" />
          </g>
        )}
        {/* 腮紅 */}
        <ellipse cx="44" cy="97" rx="4.5" ry="2.8" fill="#ff9d9d" opacity="0.8" />
        <ellipse cx="76" cy="97" rx="4.5" ry="2.8" fill="#ff9d9d" opacity="0.8" />
        {/* 嘴巴 */}
        {mood === "sad" ? (
          <path d="M54 102 Q60 97 66 102" stroke={INK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
        ) : mood === "think" ? (
          <ellipse cx="62" cy="100" rx="3" ry="2.4" fill={INK} />
        ) : mood === "sleep" ? (
          <ellipse cx="60" cy="100" rx="2.6" ry="3" fill={INK} />
        ) : smiley || mood === "wave" ? (
          <path d="M53 97 Q60 107 67 97 Z" fill="#c2413a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        ) : (
          <path d="M54 98 Q60 104 66 98" stroke={INK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
        )}
      </g>

      {/* 頭上的小符號 */}
      {mood === "think" && (
        <text x="98" y="30" fontSize="22" fontWeight="900" fill="rgb(var(--glow))" className="mascot-float">
          ?
        </text>
      )}
      {mood === "sleep" && (
        <g fill="rgb(var(--glow))" fontWeight="900" className="mascot-float">
          <text x="92" y="34" fontSize="14">z</text>
          <text x="102" y="22" fontSize="18">Z</text>
        </g>
      )}
      {(mood === "cheer" || mood === "happy") && (
        <g fill="rgb(var(--glow))" className="mascot-twinkle">
          <path d="M8 34 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5z" />
          <path d="M108 30 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2z" style={{ animationDelay: "-0.8s" }} />
        </g>
      )}
    </svg>
  );
}
