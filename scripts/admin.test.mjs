// Run after next build. Never attach to an existing web service or database.
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { createServer } from "node:net";
const path = join(tmpdir(), "cm-" + randomUUID() + ".db");
const db = new DatabaseSync(path);
db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT UNIQUE,password_hash TEXT,created_at TEXT);
CREATE TABLE overseas_reports(movie_id INTEGER PRIMARY KEY,reports INTEGER,updated_at TEXT);
INSERT INTO overseas_reports VALUES(99999999,2,'2020-01-01');`);
const env = {
  ...process.env,
  ADMIN_USERNAME: "",
  ADMIN_EMAIL: "",
  ADMIN_PASSWORD: "",
  CINEMATE_DB_FILE: path,
  CINEMATE_DB: "on",
  TMDB_API_KEY: "",
  TMDB_READ_TOKEN: "",
  ANTHROPIC_API_KEY: "",
  VERCEL: "",
};
const socket = createServer().listen(0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port;
socket.close();
const base = "http://127.0.0.1:" + port;
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    String(port),
  ],
  { env, stdio: "inherit" },
);
async function request(route, cookie = "", body, code = 200, origin = base) {
  const r = await fetch(base + route, {
    method: body ? (route === "/api/profile" ? "PUT" : "POST") : "GET",
    headers: { cookie, origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, code, route + " " + r.status);
  return r;
}
const html = async (path, cookie) => (await request(path, cookie)).text();
try {
  for (let i = 0; i < 100; i++) {
    if (await fetch(base + "/api/auth").catch(() => null)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const password = randomUUID(),
    temporary = randomUUID();
  async function auth(email, signup = false, pw = password) {
    const res = await request(
      "/api/auth/" + (signup ? "signup" : "signin"),
      "",
      { email, password: pw, role: "admin" },
    );
    const { user } = await res.json();
    return { ...user, cookie: res.headers.get("set-cookie").split(";")[0] };
  }
  await request("/api/admin", "", {}, 401);
  const first = await auth("operator@example.test", true);
  assert.equal(first.role, "user");
  assert.equal(
    db
      .prepare(
        "select count(*) n from radar_reports where legacy=1 and created_at is null",
      )
      .get().n,
    2,
  );
  execFileSync(
    process.execPath,
    ["scripts/promote.mjs", first.id, first.email],
    { env },
  );
  execFileSync(
    process.execPath,
    [
      "--conditions=react-server",
      "--experimental-strip-types",
      "--input-type=module",
      "-e",
      "import {getDb} from './src/lib/server/db.ts';getDb().close()",
    ],
    { env },
  );
  assert.equal(db.prepare("SELECT count(*) n FROM radar_reports").get().n, 2);
  const admin = await auth(first.email),
    a = admin.cookie;
  assert.equal(admin.role, "admin");
  const member = await auth("reader@example.test", true),
    u = member.cookie;
  assert.match(await html("/admin", ""), /NEXT_REDIRECT.*login/s);
  assert.match(await html("/admin", u), /NEXT_REDIRECT/);
  const reset = { action: "reset", id: member.id, password: temporary };
  await request("/api/admin", u, reset, 403);
  await request("/api/admin", a, reset, 403, "https://example.test");
  await request(
    "/api/admin",
    a,
    { action: "delete", id: admin.id, confirm: admin.id },
    409,
  );
  await request("/api/profile", u, {
    state: { ratings: { 10: 4, 11: 3 }, watchlist: [12, 12, 13] },
  });
  await request("/api/profile", a, {
    state: { ratings: { 14: 5 }, watchlist: [12] },
  });
  const folder = "src/data/boxoffice";
  const weeks = readdirSync(folder)
    .filter((name) => /^week-.*\.json$/.test(name))
    .map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")))
    .filter((p) => p.rows.length)
    .sort((a, b) => b.to.localeCompare(a.to));
  if (weeks.length)
    assert(
      (await html("/admin/data-status", a)).includes(
        weeks[0].from + " ～ " + weeks[0].to,
      ),
    );
  const home = await html("/admin", a);
  assert.match(home, /註冊使用者<strong[^>]*>2</);
  assert.match(home, /電影評分<strong[^>]*>3</);
  assert.match(home, /想看收藏<strong[^>]*>3</);
  assert.match(home, /movie\/12.*?<td>2<\/td>.*?movie\/13/s);
  for (let i = 0; i < 16; i++)
    db.prepare(
      "INSERT INTO users(id,email,password_hash,created_at) VALUES(?,?,?,?)",
    ).run(
      randomUUID(),
      "fixture" + i + "@example.test",
      "!",
      new Date().toISOString(),
    );
  assert.match(
    await html("/admin/users?q=reader&filter=user", a),
    /reader@example.test/,
  );
  assert.doesNotMatch(
    await html("/admin/users?filter=admin", a),
    /reader@example.test/,
  );
  assert.match(
    await html("/admin/users?q=fixture&page=2", a),
    /fixture\d+@example.test/,
  );
  console.log("Access, migration, totals, ranking and filters OK");
  await request("/api/admin", a, reset);
  await request("/api/profile", u, undefined, 401);
  const temp = await auth(member.email, false, temporary);
  assert(temp.mustChange);
  await request("/api/profile", temp.cookie, undefined, 401);
  await request("/api/auth/password", temp.cookie, {
    current: temporary,
    next: randomUUID(),
  });
  await request("/api/profile", temp.cookie);
  const radar = async () =>
    (
      await (
        await request("/api/radar", "", {
          kind: "overseas",
          profile: {
            likes: [],
            dislikes: [],
            ratings: {},
            seen: [],
            notInterested: [],
            platforms: [],
            wants: [],
          },
        })
      ).json()
    ).items.map((i) => i.movie.id);
  const id = (await radar())[0];
  assert(id);
  db.prepare("INSERT INTO boxoffice VALUES(?,?,?,?,?,?,?)").run(
    "2030-01-06",
    "fixture",
    "2030-01-01",
    "TW",
    100,
    10,
    1,
  );
  const report = async () => {
    await request("/api/radar/report", temp.cookie, { id });
    return db.prepare("SELECT max(id) n FROM radar_reports").get().n;
  };
  const revoke = async (n) =>
    request("/api/admin", a, { action: "revoke", id: n, reason: "fixture" });
  const one = await report();
  assert(!(await radar()).includes(id));
  await revoke(one);
  assert((await radar()).includes(id));
  assert.match(
    await html("/admin/reports?q=reader&filter=revoked", a),
    /reader@example.test/,
  );
  const title = db
    .prepare("SELECT title FROM report_titles WHERE movie_id=?")
    .get(id).title;
  assert(title);
  assert.match(
    await html("/admin/reports?q=" + encodeURIComponent(title), a),
    /reader@example.test/,
  );
  const two = await report();
  await report();
  await revoke(two);
  assert(!(await radar()).includes(id));
  await request("/api/admin", a, { action: "batch", id, reason: "fixture" });
  assert((await radar()).includes(id));
  assert.match(await html("/admin/reports?movie=" + id, a), /已撤銷/);
  assert.match(await html("/admin/data-status", a), /2029-12-31 ～ 2030-01-06/);
  assert.equal(
    db
      .prepare("SELECT total_amounts n FROM boxoffice WHERE name='fixture'")
      .get().n,
    100,
  );
  if (process.env.CM_BROWSER_TEST) {
    const { chromium } = await import(
      process.env.CM_BROWSER_TEST === "1"
        ? "playwright-core"
        : process.env.CM_BROWSER_TEST
    );
    const browser = await chromium.launch({
      channel: "chrome",
      headless: true,
    });
    try {
      const page = await browser.newPage({
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      });
      page.setDefaultTimeout(6000);
      await page
        .context()
        .addCookies([
          { url: base, name: "cm_session", value: a.split("=")[1] },
        ]);
      await page.goto(base + "/login");
      await page.getByRole("link", { name: /管理員後台/ }).tap();
      await page.locator(".cm-admin summary").tap();
      await page.locator(".cm-admin details a[href='/admin/users']").tap();
      await page.getByPlaceholder("名稱或 Email").fill("reader");
      await page.locator(".cm-admin form > button").first().tap();
      await page.waitForURL(/q=reader/);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      );
      await page
        .getByRole("button", { name: "重設密碼", exact: true })
        .first()
        .tap();
      await page.getByRole("button", { name: "取消" }).tap();
      await page.goto(base + "/admin/reports?movie=99999999");
      await page
        .getByRole("button", { name: "撤銷回報", exact: true })
        .first()
        .tap();
      await page.locator("dialog[open] textarea").fill("測試舊版");
      const success = page.waitForEvent("dialog").then(async (dialog) => {
        const message = dialog.message();
        await dialog.accept();
        return message;
      });
      await page.getByRole("button", { name: "確認撤銷回報" }).tap();
      assert.match(await success, /成功/);
      await page
        .locator(".cm-admin td")
        .filter({ hasText: "測試舊版" })
        .first()
        .waitFor();
      assert.equal(
        db
          .prepare(
            "SELECT count(*) n FROM radar_reports WHERE legacy=1 AND status='active'",
          )
          .get().n,
        1,
      );
      const account = await browser.newPage();
      account.setDefaultTimeout(6500);
      await request("/api/admin", a, reset);
      await account.goto(base + "/login");
      await account.locator("input[type=email]").fill(member.email);
      await account.locator("input[type=password]").fill(temporary);
      await account
        .locator("form")
        .getByRole("button", { name: "登入", exact: true })
        .click();
      await account.getByText("請先更換臨時密碼").waitFor();
      console.log(
        "Mobile navigation, filtering, scrolling, dialog and revoke OK",
      );
    } finally {
      await browser.close();
    }
  }
  await request("/api/admin", a, {
    action: "delete",
    id: member.id,
    confirm: member.id,
  });
  await request("/api/profile", temp.cookie, undefined, 401);
  assert.equal(db.prepare("SELECT count(*) n FROM profiles").get().n, 1);
  assert.equal(
    db
      .prepare(
        "SELECT count(DISTINCT action) n FROM admin_log WHERE result='成功'",
      )
      .get().n,
    4,
  );
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
  const audit = await html("/admin/audit-logs", a);
  assert.match(audit, /批次撤銷/);
  assert(!audit.includes(temporary));
  await request("/api/intent", "", { query: "喜劇" });
  await request("/api/search?q=test");
  await request("/api/boxoffice?month=2026-03");
  await request("/");
  await request("/lists");
  await request("/search");
  console.log(
    "Reset, revocation, radar, official data, deletion, audit and search OK",
  );
} finally {
  server.kill();
  db.close();
}
