import { createHash } from "node:crypto";
import { auth } from "../../../lib/auth";
import { sql, db } from "../../../lib/db";
import { ensureStyles } from "../../../db/bands";
import { dates, settle } from "../../../lib/contest.mjs";
import { artistProgress } from "../../../lib/progress.mjs";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function viewer(req: Request) {
  const session = await auth.api.getSession({ headers: req.headers });
  const uid = session?.user.id;
  if (!uid) return;
  ensureStyles(db);
  if (!sql.prepare("SELECT 1 FROM blocks WHERE uid=?").get(uid)) return uid;
}
type Item = {
  id: string;
  at: number;
  title: string;
  detail: string;
  href: string;
  xp: number;
  unread: boolean;
};
function load(uid: string) {
  const phase = dates(Date.now());
  settle(
    (s: string, ...a: unknown[]) => db.prepare(s).bind(...a),
    phase.voting,
  );
  const start = Number(
    sql.prepare("SELECT since FROM notification_epoch WHERE id=1").get()?.since,
  );
  const read = new Set(
    sql
      .prepare("SELECT event FROM notification_reads WHERE uid=?")
      .all(uid)
      .map((x) => x.event),
  );
  const items: Item[] = [];
  const progress = artistProgress(
    sql,
    uid,
    phase,
    true,
    (
      id: string,
      at: number,
      title: string,
      detail: string,
      href: string,
      xp: number,
      legacy: boolean,
    ) => {
      items.push({
        id,
        at,
        title,
        detail,
        href,
        xp,
        unread: !read.has(id) && (at >= start || legacy),
      });
    },
  );
  // On the final turn, show submission XP before the completion and daily bonuses.
  const order = ["part", "complete", "daily", "album", "feature"];
  const rank = (item: Item) => order.indexOf(item.id.split(":")[0]);
  items.sort(
    (a, b) => b.at - a.at || rank(b) - rank(a) || b.id.localeCompare(a.id),
  );
  return {
    items,
    xp: progress.xp,
    unread: items.filter((i) => i.unread).length,
  };
}
export async function GET(req: Request) {
  const uid = await viewer(req);
  if (!uid) return reply(null);
  const result = load(uid);
  const full = new URL(req.url).searchParams.has("all");
  return reply({
    ...result,
    scope: createHash("sha256").update(uid).digest("hex").slice(0, 16),
    items: full ? result.items : result.items.filter((i) => i.unread),
  });
}
export async function POST(req: Request) {
  if (
    req.headers.get("origin") !==
      new URL(process.env.BETTER_AUTH_URL!).origin ||
    req.headers.get("content-type") !== "application/json"
  )
    return reply(null, 403);
  const uid = await viewer(req);
  if (!uid) return reply(null, 401);
  const now = Date.now(),
    key = "inbox:" + uid;
  const quota = sql
    .prepare(
      `INSERT INTO quotas VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING hits`,
    )
    .get(key, now + 60000, now, now);
  if (Number(quota?.hits) > 90) return reply(null, 429);
  if (Number(req.headers.get("content-length")) > 16000)
    return reply(null, 413);
  const body = await req.json().catch(() => null);
  if (
    !Array.isArray(body?.ids) ||
    body.ids.length > 150 ||
    !body.ids.every((i: unknown) => typeof i === "string" && i.length <= 80)
  )
    return reply(null, 400);
  const ids = new Set(body.ids);
  const rows = load(uid).items.filter((i) => i.unread && ids.has(i.id));
  if (rows.length)
    db.batch(
      rows.map((i) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO notification_reads(uid,event) VALUES(?,?)",
          )
          .bind(uid, i.id),
      ),
    );
  return reply({ ok: true });
}
