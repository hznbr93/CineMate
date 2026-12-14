// 一鍵分享：打包 → 啟動正式版網站 → 開 Cloudflare 臨時通道 → 印出 https 網址
//
//   npm run share              （預設會先重新打包）
//   npm run share -- --no-build（沿用上次打包結果，啟動比較快）
//
// 網址每次啟動都會不同；這個視窗關掉，網站就會下線。資料存在這台電腦的 data/cinemate.db。
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";

const PORT = Number(process.env.PORT ?? 3000);
const ROOT = process.cwd();
const NEXT = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
const noBuild = process.argv.includes("--no-build");

function findCloudflared() {
  const candidates = [
    process.env.CLOUDFLARED,
    "C:/Program Files (x86)/cloudflared/cloudflared.exe",
    "C:/Program Files/cloudflared/cloudflared.exe",
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  // 交給 PATH 找
  const probe = spawnSync("cloudflared", ["--version"], { stdio: "ignore", shell: process.platform === "win32" });
  if (probe.status === 0) return "cloudflared";
  return null;
}

const portFree = (port) =>
  new Promise((resolve) => {
    const s = net.createServer().once("error", () => resolve(false)).once("listening", () => s.close(() => resolve(true)));
    s.listen(port);
  });

async function waitForServer(url, ms = 60000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return true;
    } catch {
      /* 還沒好 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

const cloudflared = findCloudflared();
if (!cloudflared) {
  console.error("找不到 cloudflared。請先安裝：winget install --id Cloudflare.cloudflared");
  process.exit(1);
}
if (!(await portFree(PORT))) {
  console.error(`連接埠 ${PORT} 已被占用。可以關掉占用的程式，或換一個：PORT=3001 npm run share`);
  process.exit(1);
}

if (!noBuild || !existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
  console.log("▶ 打包正式版（約 1 分鐘）…");
  const b = spawnSync(process.execPath, [NEXT, "build"], { stdio: "inherit" });
  if (b.status !== 0) process.exit(b.status ?? 1);
}

console.log(`▶ 啟動網站 http://localhost:${PORT}`);
const web = spawn(process.execPath, [NEXT, "start", "-p", String(PORT)], { stdio: ["ignore", "inherit", "inherit"] });
if (!(await waitForServer(`http://localhost:${PORT}/api/auth`))) {
  console.error("網站沒有成功啟動。");
  web.kill();
  process.exit(1);
}

// Cloudflare 臨時通道偶爾會回 429（太多人同時申請），自動重試幾次
const MAX_TRIES = 5;
let tunnel = null;
let tries = 0;
let stopping = false;

function openTunnel() {
  tries++;
  console.log(`▶ 開啟 Cloudflare 臨時通道…${tries > 1 ? `（第 ${tries} 次）` : ""}`);
  let shown = false;
  tunnel = spawn(cloudflared, ["tunnel", "--no-autoupdate", "--url", `http://localhost:${PORT}`], { stdio: ["ignore", "pipe", "pipe"] });
  const onOutput = (buf) => {
    const text = String(buf);
    const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && !shown) {
      shown = true;
      const line = "─".repeat(m[0].length + 4);
      console.log(`\n┌${line}┐\n│  ${m[0]}  │\n└${line}┘`);
      console.log("把這個網址分享出去，任何人都能用手機或電腦打開（通道建好後約 10～30 秒可連上）。");
      console.log("這個視窗開著網站才會在線上；按 Ctrl+C 結束。\n");
    }
    for (const l of text.split("\n")) if (/ ERR |failed|error/i.test(l)) console.error("  cloudflared：" + l.trim());
  };
  tunnel.stdout.on("data", onOutput);
  tunnel.stderr.on("data", onOutput);
  tunnel.on("exit", (code) => {
    if (stopping) return;
    if (!shown && tries < MAX_TRIES) {
      const wait = 10 * tries;
      console.error(`通道沒有建立成功，${wait} 秒後重試…`);
      setTimeout(openTunnel, wait * 1000);
      return;
    }
    console.error(`Cloudflare 通道結束（${code}）。網站仍可在 http://localhost:${PORT} 使用；稍後再執行一次 npm run share -- --no-build。`);
    web.kill();
    process.exit(code ?? 1);
  });
}
openTunnel();

function stop() {
  stopping = true;
  tunnel?.kill();
  web.kill();
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
web.on("exit", (code) => {
  if (stopping) return;
  console.error(`網站結束（${code}）。`);
  stopping = true;
  tunnel?.kill();
  process.exit(code ?? 1);
});
