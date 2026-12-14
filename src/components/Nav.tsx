"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountButton } from "./AccountButton";

const LINKS = [
  { href: "/", label: "今晚", icon: "★" },
  { href: "/search", label: "找片", icon: "⌕" },
  { href: "/theaters", label: "院線", icon: "▣" },
  { href: "/boxoffice", label: "熱門", icon: "▲" },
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
      <header className="glass sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
          <Link href="/" className="tap font-display flex items-center gap-2 text-lg font-bold tracking-wide">
            <span aria-hidden className="spin-slow text-xl text-accent">✷</span>
            <span className="text-gradient">影伴</span> CineMate
          </Link>
          <nav className="ml-auto hidden gap-1 md:flex" aria-label="主要導覽">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-full px-3 py-1.5 text-sm transition ${
                  active(l.href) ? "btn-glow" : "press text-muted hover:bg-surface-2 hover:text-fg"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto md:ml-0">
            <AccountButton />
          </div>
        </div>
      </header>
      <nav
        aria-label="底部導覽"
        className="glass fixed inset-x-0 bottom-0 z-30 grid grid-cols-7 border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`press relative flex flex-col items-center gap-0.5 py-2 text-[0.6875rem] ${active(l.href) ? "text-accent" : "text-muted"}`}
          >
            {active(l.href) && <span aria-hidden className="bar-gradient absolute inset-x-5 top-0 h-0.5 rounded-full" />}
            <span aria-hidden className={`text-base leading-none ${active(l.href) ? "bounce-in" : ""}`}>{l.icon}</span>
            {l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
