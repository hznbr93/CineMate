"""
匯入官方「全國電影票房統計」網站匯出的週票房／月票房 PDF，給熱門榜使用。

用法：
  python scripts/import-boxoffice.py "票房資料匯出週票房 2026-11-30 到 2026-12-06.pdf" "票房資料匯出月票房 2026-11.pdf"

需要 pdftotext（xpdf 或 poppler，Git for Windows 內建）。
PDF 表格的片名常被拆成好幾行，所以拆出來的片名只當線索：
再用官方開放資料（同一部片的上映日、累計金額）找出正確片名。
輸出 src/data/boxoffice/<week|month>-<起日>.json，並重寫 index.ts 讓網站靜態匯入。
"""
import difflib, json, os, re, subprocess, sys, tempfile, urllib.request
from statistics import median

OPEN_DATA = "https://boxofficetw.tfai.org.tw/OpenData/statistic/since2016"
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "src", "data", "boxoffice")
NUM_COLS = ["theaters", "amount", "amountChange", "tickets", "ticketsChange", "share", "days", "totalAmount", "totalTickets"]
NUM_TOK = re.compile(r"-?[\d,]+(?:\.\d+)?")
FULL_NUM = re.compile(r"^-?\d{1,3}(,\d{3})*(\.\d+)?$")


def parse_page(L):
    # 主行：開頭是序號、後面接國別
    main = [i for i, l in enumerate(L) if re.match(r"^\s{0,6}\d{1,4}\s{2,}[^\d\s]", l)]
    if not main:
        return []
    # 數字欄位：從「最後 9 個 token 都是數字」的主行推出每欄的字元範圍
    ranges = [[10**9, -1] for _ in NUM_COLS]
    for i in main:
        toks = [(m.start(), m.end(), m.group()) for m in re.finditer(r"\S+", L[i])]
        tail = toks[-9:]
        if len(toks) > 9 and all(NUM_TOK.fullmatch(t[2]) for t in tail) and toks[-10][0] < tail[0][0]:
            for c, (s, e, _) in enumerate(tail):
                ranges[c][0] = min(ranges[c][0], s)
                ranges[c][1] = max(ranges[c][1], e)
    num_start = ranges[0][0] - 1
    # 文字欄（國別、片名、上映日）的起點：每頁版面不同，從主行推
    cs, ns, ds = [], [], []
    for i in main:
        toks = [(m.start(), m.group()) for m in re.finditer(r"\S+", L[i][:num_start])]
        if len(toks) >= 2:
            cs.append(toks[1][0])
        dt = [p for p, t in toks if re.match(r"\d{4}/", t)]
        if dt:
            ds.append(dt[0])
        if len(toks) >= 3 and not re.match(r"\d{4}/", toks[2][1]) and (not dt or toks[2][0] < dt[0]):
            ns.append(toks[2][0])
    C0, N0, D0 = int(median(cs)) - 1, int(min(ns)) - 1, int(median(ds)) - 1

    def owner(li):
        return min(main, key=lambda m: (abs(m - li), m))

    skip = lambda l: not l.strip() or "序號" in l or "票房資料匯出" in l
    rows = {m: {"seq": int(L[m].split()[0]), **{c: "" for c in NUM_COLS}} for m in main}
    pieces = {m: {"country": [], "name": [], "date": []} for m in main}
    numfrag = {c: [] for c in NUM_COLS}
    for li, l in enumerate(L):
        if skip(l):
            continue
        for m_ in re.finditer(r"\S+", l):
            s, e, t = m_.start(), m_.end(), m_.group()
            if s >= num_start and re.fullmatch(r"[-\d,.]+", t):
                for c, (a, b) in zip(NUM_COLS, ranges):
                    if s <= b + 1 and e >= a - 1:
                        numfrag[c].append((li, t))
                        break
        o = owner(li)
        seg = l[:num_start]
        if li == o:
            seg = re.sub(r"^\s*\d+", lambda m: " " * len(m.group()), seg, count=1)
        for k, part in (("country", seg[C0:N0]), ("name", seg[N0:D0]), ("date", seg[D0 : D0 + 11])):
            if part.strip():
                pieces[o][k].append(part.strip())
    # 被拆成上下兩段的數字接回去（例如 17,956,98 + 1）
    for c in NUM_COLS:
        frs = sorted(numfrag[c])
        i = 0
        while i < len(frs):
            li, t = frs[i]
            lines = [li]
            while not FULL_NUM.match(t) and i + 1 < len(frs):
                i += 1
                t += frs[i][1]
                lines.append(frs[i][0])
            o = next((x for x in lines if x in rows), None) or owner(lines[0])
            rows[o][c] = rows[o][c] or t
            i += 1
    out = []
    for m in main:
        r, p = rows[m], pieces[m]
        r["country"] = "".join(p["country"])
        r["name"] = " ".join(p["name"])
        r["date"] = "".join(p["date"]).replace(" ", "").replace("/", "-")
        for c in NUM_COLS:
            v = r[c].replace(",", "")
            r[c] = float(v) if "." in v else int(v) if v not in ("", "-") else None
        out.append(r)
    return out


def parse_pdf(path):
    with tempfile.TemporaryDirectory() as d:
        txt = os.path.join(d, "out.txt")
        subprocess.run(["pdftotext", "-table", "-enc", "UTF-8", path, txt], check=True)
        text = open(txt, encoding="utf-8").read()
    title = next(l.strip() for l in text.split("\n") if l.strip())
    m = re.search(r"(週|月)票房\s*(\d{4}-\d{2}-\d{2})\s*到\s*(\d{4}-\d{2}-\d{2})", title)
    if not m:
        sys.exit(f"看不出期間：{title}")
    rows = [r for pg in text.split("\f") for r in parse_page(pg.split("\n"))]
    bad = [r for r in rows if None in [r[c] for c in NUM_COLS] or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", r["date"])]
    if bad:
        sys.exit(f"{path}：有 {len(bad)} 列解析失敗，例如序號 {bad[0]['seq']}")
    seqs = sorted(r["seq"] for r in rows)
    if seqs != list(range(1, len(rows) + 1)):
        sys.exit(f"{path}：序號不連續，可能漏讀")
    return {"kind": "week" if m.group(1) == "週" else "month", "from": m.group(2), "to": m.group(3)}, rows


def fix_names(rows, official):
    """同一上映日的官方片名裡，挑和 PDF 片名最像的；累計金額相同的直接對上。"""
    by_date = {}
    for x in official:
        by_date.setdefault(x["ReleaseDate"][:10], {}).setdefault(x["Name"].strip(), set()).add(round(x["TotalAmounts"]))
    taken = set()
    pairs = []
    for i, r in enumerate(rows):
        for name, totals in by_date.get(r["date"], {}).items():
            score = difflib.SequenceMatcher(None, r["name"].replace(" ", ""), name.replace(" ", "")).ratio()
            if r["totalAmount"] in totals:
                score += 1
            pairs.append((score, i, name))
    done = set()
    for score, i, name in sorted(pairs, reverse=True):
        if i in done or (rows[i]["date"], name) in taken or score < 0.3:
            continue
        rows[i]["name"] = name
        done.add(i)
        taken.add((rows[i]["date"], name))
    for i, r in enumerate(rows):
        if i not in done:
            print(f"  ⚠ 找不到官方片名，保留 PDF 讀到的：{r['name']}（{r['date']}）")


def main(paths):
    if not paths:
        sys.exit(__doc__)
    with urllib.request.urlopen(OPEN_DATA, timeout=60) as res:
        official = json.load(res)["List"]
    os.makedirs(OUT_DIR, exist_ok=True)
    for path in paths:
        meta, rows = parse_pdf(path)
        fix_names(rows, official)
        # 同片名、同上映日（不同發行商或版本）合併
        merged = {}
        for r in rows:
            k = (r["name"], r["date"])
            if k in merged:
                m = merged[k]
                for c in ("amount", "tickets", "totalAmount", "totalTickets"):
                    m[c] += r[c]
                m["theaters"] = max(m["theaters"], r["theaters"])
            else:
                merged[k] = {
                    "name": r["name"],
                    "releaseDate": r["date"],
                    "country": r["country"],
                    "theaters": r["theaters"],
                    "amount": r["amount"],
                    "amountChange": r["amountChange"],
                    "tickets": r["tickets"],
                    "totalAmount": r["totalAmount"],
                    "totalTickets": r["totalTickets"],
                    "days": r["days"],
                }
        items = sorted(merged.values(), key=lambda x: -x["amount"])
        out = os.path.join(OUT_DIR, f"{meta['kind']}-{meta['from']}.json")
        from datetime import datetime, timezone
        json.dump({**meta, "importedAt": datetime.now(timezone.utc).isoformat(), "rows": items}, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"{meta['kind']} {meta['from']}～{meta['to']}：{len(items)} 部 → {os.path.relpath(out)}")
        for x in items[:10]:
            print(f"  {x['amount']:>12,}  {x['name']}")
    write_index()


def write_index():
    files = sorted(f for f in os.listdir(OUT_DIR) if re.fullmatch(r"(week|month)-\d{4}-\d{2}-\d{2}\.json", f))
    lines = ["// 由 scripts/import-boxoffice.py 產生，請勿手動修改", 'import type { ImportedPeriod } from "@/lib/types";']
    names = []
    for i, f in enumerate(files):
        lines.append(f'import p{i} from "./{f}";')
        names.append(f"p{i}")
    lines.append(f"export const IMPORTED_PERIODS = [{', '.join(names)}] as ImportedPeriod[];")
    open(os.path.join(OUT_DIR, "index.ts"), "w", encoding="utf-8").write("\n".join(lines) + "\n")


if __name__ == "__main__":
    main(sys.argv[1:])
