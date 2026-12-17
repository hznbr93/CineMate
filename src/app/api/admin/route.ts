import { z } from "zod";
import {
  currentUser,
  checkPassword,
  hashPassword,
  endOtherSessions,
  clearFails,
} from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { disabled, fail } from "@/lib/server/http";

const report = {
  id: z.number().int().positive(),
  reason: z.string().trim().max(300),
};
const schema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("reset"),
    id: z.uuid(),
    password: z.string().max(200),
  }),
  z.strictObject({
    action: z.literal("delete"),
    id: z.uuid(),
    confirm: z.uuid(),
  }),
  z.strictObject({ action: z.literal("revoke"), ...report }),
  z.strictObject({ action: z.literal("batch"), ...report }),
]);

export async function POST(req: Request) {
  const off = disabled();
  if (off) return off;
  const actor = await currentUser();
  if (actor?.role !== "admin") return fail(actor ? 403 : 401, "無管理權限");
  const protocol =
    req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ??
    new URL(req.url).protocol.slice(0, -1);
  if (
    req.headers.get("origin") !== protocol + "://" + req.headers.get("host") ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return fail(403, "請求來源錯誤");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "資料格式錯誤");
  const input = parsed.data;
  const db = getDb();
  const log = (result: string, note: string) =>
    db
      .prepare(
        "INSERT INTO admin_log(actor,action,target,at,result,note) VALUES(?,?,?,?,?,?)",
      )
      .run(
        actor.id,
        input.action,
        String(input.id),
        new Date().toISOString(),
        result,
        note,
      );
  if (input.action === "reset") {
    const bad = checkPassword(input.password);
    if (bad) {
      log("失敗", "密碼不符規則");
      return fail(400, bad);
    }
  }
  const hash =
    input.action === "reset" ? await hashPassword(input.password) : "";
  const active = await currentUser();
  if (active?.role !== "admin" || active.id !== actor.id)
    return fail(403, "請重新登入");
  db.exec("BEGIN IMMEDIATE");
  try {
    let note = "";
    if (input.action === "reset" || input.action === "delete") {
      const target = db
        .prepare("SELECT email FROM users WHERE id=? AND role='user'")
        .get(input.id);
      if (!target || actor.id === input.id) throw Error();
      if (input.action === "delete") {
        if (
          input.confirm !== input.id ||
          !db
            .prepare("DELETE FROM users WHERE id=? AND role='user'")
            .run(input.id).changes
        )
          throw Error();
        note = "已刪除帳號與個人片單，回報匿名保留";
      } else {
        db.prepare(
          "UPDATE users SET password_hash=?,must_change=1 WHERE id=?",
        ).run(hash, input.id);
        endOtherSessions(input.id, undefined);
        clearFails(String(target.email));
        note = "已撤銷所有登入，須更換臨時密碼";
      }
    } else {
      const key = input.action === "batch" ? "movie_id" : "id";
      const result = db
        .prepare(
          `UPDATE radar_reports SET status='revoked',revoked_at=?,revoked_by=?,reason=? WHERE ${key}=? AND status='active'`,
        )
        .run(new Date().toISOString(), actor.id, input.reason, input.id);
      if (!result.changes) throw Error();
      note = String(result.changes) + " 筆 " + input.reason;
    }
    log("成功", note);
    db.exec("COMMIT");
    return Response.json({ ok: true });
  } catch {
    db.exec("ROLLBACK");
    log("失敗", "目標受保護、狀態已變更或交易失敗");
    return fail(409, "操作未完成，請確認目標及權限後重新整理。");
  }
}
