// 同步 docs/開發紀錄.md 中由程式產生的區塊：
//   1. 功能進度表（讀取 docs/features.json）
//   2. 版本紀錄（讀取 docs/versions/*.md）
//   3. Commit 紀錄（讀取 git log）
// 手寫內容放在標記區塊之外，不會被覆蓋。
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const logPath = path.join(root, "docs", "開發紀錄.md");
const featuresPath = path.join(root, "docs", "features.json");
const versionsDir = path.join(root, "docs", "versions");

const STATUS = { done: "✅ 完成", doing: "🚧 進行中", todo: "⬜ 未開始", demo: "🟡 示範資料" };

function replaceBlock(text, name, body) {
  const start = `<!-- AUTO:${name}:START -->`;
  const end = `<!-- AUTO:${name}:END -->`;
  const re = new RegExp(`${start}[\\s\\S]*?${end}`);
  const block = `${start}\n${body.trim()}\n${end}`;
  return re.test(text) ? text.replace(re, block) : `${text.trimEnd()}\n\n${block}\n`;
}

function featureTable() {
  if (!existsSync(featuresPath)) return "_尚無功能清單_";
  const features = JSON.parse(readFileSync(featuresPath, "utf8"));
  const done = features.filter((f) => f.status === "done").length;
  const rows = features.map(
    (f) => `| ${f.id} | ${f.name} | ${STATUS[f.status] ?? f.status} | ${f.note ?? ""} |`,
  );
  return [
    `完成 ${done} / ${features.length} 項。`,
    "",
    "| 編號 | 功能 | 狀態 | 備註 |",
    "| --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
}

function semver(name) {
  return name.replace(/^v|\.md$/g, "").split(".").map(Number);
}

function versionList() {
  if (!existsSync(versionsDir)) return "_尚無版本紀錄_";
  const files = readdirSync(versionsDir)
    .filter((f) => /^v\d+\.\d+\.\d+\.md$/.test(f))
    .sort((a, b) => {
      const [x, y] = [semver(a), semver(b)];
      return y[0] - x[0] || y[1] - x[1] || y[2] - x[2];
    });
  if (!files.length) return "_尚無版本紀錄_";
  const rows = files.map((f) => {
    const text = readFileSync(path.join(versionsDir, f), "utf8");
    const title = (text.match(/^#\s+(.+)$/m)?.[1] ?? f).replace(/^v[\d.]+[：:]\s*/, "");
    const date = text.match(/\|\s*日期\s*\|\s*([^|]+?)\s*\|/)?.[1] ?? "";
    const version = f.replace(/\.md$/, "");
    return `| [${version}](versions/${f}) | ${date} | ${title} |`;
  });
  return ["| 版本 | 日期 | 內容 |", "| --- | --- | --- |", ...rows].join("\n");
}

function commitLog() {
  let out = "";
  try {
    out = execSync('git log --date=format:"%Y-%m-%d %H:%M" --pretty=format:"%ad\t%s"', {
      cwd: root,
      encoding: "utf8",
    });
  } catch {
    return "_尚無 commit_";
  }
  const rows = out
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [date, subject] = line.split("\t");
      return `| ${date} | ${subject.replace(/\|/g, "\\|")} |`;
    });
  return ["| 時間 | 內容 |", "| --- | --- |", ...rows].join("\n");
}

const original = readFileSync(logPath, "utf8");
let next = replaceBlock(original, "FEATURES", featureTable());
next = replaceBlock(next, "VERSIONS", versionList());
next = replaceBlock(next, "COMMITS", commitLog());

if (next !== original) {
  writeFileSync(logPath, next);
  console.log("docs/開發紀錄.md 已更新");
} else {
  console.log("docs/開發紀錄.md 無變更");
}
