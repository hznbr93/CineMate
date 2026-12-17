// Run after next build. Each scenario starts a real server on loopback.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const fresh = () => join(tmpdir(), randomUUID() + ".db");
const password = randomUUID();
const email = randomUUID() + "@example.test";
const config = {
  ADMIN_USERNAME: randomUUID(),
  ADMIN_EMAIL: email,
  ADMIN_PASSWORD: password,
};
async function run(file, settings, check) {
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  socket.close();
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
    {
      env: {
        ...process.env,
        VERCEL: "",
        CINEMATE_DB: "on",
        CINEMATE_DB_FILE: file,
        ADMIN_USERNAME: "",
        ADMIN_EMAIL: "",
        ADMIN_PASSWORD: "",
        ...settings,
      },
    },
  );
  let output = "";
  for (const stream of [server.stdout, server.stderr])
    stream.setEncoding("utf8").on("data", (text) => (output += text));
  const base = "http://127.0.0.1:" + port;
  const db = new DatabaseSync(file);
  try {
    for (let i = 0; i < 100; i++) {
      if ((await fetch(base + "/api/auth").catch(() => null))?.ok) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    await check(db, base);
  } finally {
    db.close();
    if (server.exitCode === null) {
      const closed = once(server, "close");
      server.kill();
      await closed;
    }
    assert(!output.includes(password));
    if (settings.ADMIN_PASSWORD)
      assert(!output.includes(settings.ADMIN_PASSWORD));
  }
  return output;
}
const file = fresh();
async function login(db, base) {
  const row = db.prepare("SELECT * FROM users").get();
  assert.equal(row.username, config.ADMIN_USERNAME);
  assert(row.password_hash.startsWith("scrypt$"));
  const res = await fetch(base + "/api/auth/signin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal((await res.json()).user.role, "admin");
  const page = await fetch(base + "/admin/users?q=" + config.ADMIN_USERNAME, {
    headers: { cookie: res.headers.get("set-cookie").split(";")[0] },
  });
  assert((await page.text()).includes(email));
}
await run(file, config, login);
await run(file, { ...config, ADMIN_PASSWORD: randomUUID() }, login);
await run(fresh(), config, login);
const normal = fresh();
await run(normal, {}, async (db, base) => {
  const res = await fetch(base + "/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal((await res.json()).user.role, "user");
  assert.equal(db.prepare("SELECT count(*) n FROM users").get().n, 1);
});
const output = await run(normal, config, (db) =>
  assert.equal(db.prepare("SELECT role FROM users").get().role, "user"),
);
assert(output.includes("帳號衝突"));
await run(fresh(), { ...config, ADMIN_PASSWORD: "" }, (db) =>
  assert(
    !db.prepare("SELECT 1 FROM sqlite_master WHERE name='users'").get() ||
      !db.prepare("SELECT 1 FROM users").get(),
  ),
);
console.log(
  "Admin initialization, restart, recovery, conflict, missing credentials and log checks passed",
);
