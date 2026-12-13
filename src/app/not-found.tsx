import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4 py-20 text-center">
      <p className="font-display neon-text text-5xl font-bold">404</p>
      <p className="text-muted">這一幕被剪掉了，找不到你要的頁面或電影。</p>
      <Link href="/" className="inline-block rounded-full bg-accent px-5 py-2 font-bold text-accent-fg">
        回到今晚推薦
      </Link>
    </div>
  );
}
