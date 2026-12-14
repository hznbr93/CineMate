import Link from "next/link";
import { MascotMessage } from "@/components/MascotLoading";

export default function NotFound() {
  return (
    <MascotMessage mood="sad" className="py-16" text="哎呀，這一幕被剪掉了！小影找不到你要的頁面或電影。">
      <p className="font-display text-gradient text-5xl font-black">404</p>
      <Link href="/" className="inline-block btn-glow rounded-full px-5 py-2">
        回到今晚推薦
      </Link>
    </MascotMessage>
  );
}
