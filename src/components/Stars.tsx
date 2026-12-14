"use client";
import { useState } from "react";

export function Stars({ value, onChange, size = "text-2xl" }: { value: number; onChange: (v: number) => void; size?: string }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex" role="radiogroup" aria-label="評分" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} 星`}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(n)}
          className={`${size} leading-none transition pointer-coarse:px-1.5 ${n <= shown ? "text-accent" : "text-line"}`}
        >
          ★
        </button>
      ))}
    </div>
  );
}
