"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "今晚", icon: "★" },
  { href: "/search", label: "找片", icon: "⌕" },
  { href: "/theaters", label: "院線", icon: "▣" },
  { href: "/overseas", label: "海外", icon: "✈" },
  { href: "/lists", label: "片單", icon: "☰" },
  { href: "/settings", label: "設定", icon: "⚙" },
];

export function Nav() {
  const path = usePathname();
  if (path.startsWith("/onboarding")) return null;
  return <NavView path={path} />;
}

/** 動態路由預先渲染時的替代導覽列（尚無網址資訊，不標示目前頁面） */
export function NavFallback() {
  return <NavView path={null} />;
}

function NavView({ path }: { path: string | null }) {
  const active = (href: string) => path !== null && (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
          <Link href="/" className="font-display text-lg font-bold tracking-wide">
            <span className="neon-text text-accent">影伴</span> CineMate
          </Link>
          <nav className="ml-auto hidden gap-1 md:flex" aria-label="主要導覽">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-full px-3 py-1.5 text-sm transition ${
                  active(l.href) ? "bg-accent text-accent-fg" : "text-muted hover:text-fg"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <nav
        aria-label="底部導覽"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-surface/95 backdrop-blur md:hidden"
      >
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active(l.href) ? "text-accent" : "text-muted"}`}
          >
            <span aria-hidden className="text-base leading-none">{l.icon}</span>
            {l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
