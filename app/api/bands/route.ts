import { prepareRecovery, pruneRecovery } from "../../../lib/turnRecovery";
import { albumMail, announce, mailEnabled } from "../../../lib/mail";
import { settle, dates } from "../../../lib/contest.mjs";
import { after } from "next/server";
import { auth, googleEnabled } from "../../../lib/auth";
import { sql, db } from "../../../lib/db";
import { ensureStyles, perform, Problem } from "../../../db/bands";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function respond(x: unknown, status = 200) {
  return Response.json(x, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
function quota(uid: string, tag: string, limit: number) {
  const now = Date.now(),
    bucket = tag + ":" + uid;
  const row = sql
    .prepare(
      "INSERT INTO quotas VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN expires<=? THEN 1 ELSE hits+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING hits",
    )
    .get(bucket, now + 60000, now, now);
  if (Number(row?.hits) > limit)
    throw new Problem("Take a short break and try again in a minute.", 429);
}
export async function POST(request: Request) {
  if (
    request.headers.get("content-type") !== "application/json" ||
    (request.headers.get("origin") &&
      request.headers.get("origin") !==
        new URL(process.env.BETTER_AUTH_URL!).origin) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return respond({ error: "Use the studio to join." }, 403);
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session)
    return respond(
      { error: "Sign in to join a band.", google: googleEnabled },
      401,
    );
  const uid = session.user.id;
  if (sql.prepare("SELECT 1 FROM blocks WHERE uid=?").get(uid))
    return respond({ error: "This account has been suspended." }, 403);
  try {
    quota(uid, "requests", 160);
    const reader = request.body?.getReader(),
      decoder = new TextDecoder();
    let size = 0,
      body = "";
    if (reader)
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 850000) {
          await reader.cancel();
          return respond({ error: "Track too large." }, 413);
        }
        body += decoder.decode(value, { stream: true });
      }
    const b = JSON.parse(body + decoder.decode());
    if (!b || typeof b.action !== "string")
      throw new Problem("Invalid request.", 400);
    if (["match", "private", "invite"].includes(b.action)) {
      quota(uid, "match", 10);
      prepareRecovery();
      pruneRecovery();
    }
    if (["applaud", "favorite", "reunite"].includes(b.action))
      quota(uid, "social", 55);
    if (b.action === "vote") quota(uid, "vote", 40);
    if (b.action === "submit") quota(uid, "submit", 6);
    if (
      typeof b.room === "string" &&
      sql.prepare("SELECT 1 FROM hidden WHERE room=?").get(b.room)
    )
      throw new Problem("This song was removed.", 404);
    if (b.action === "prizeMail") {
      if (!mailEnabled || !session.user.emailVerified)
        throw new Problem("Verified email required.", 403);
      ensureStyles(db);
      if (b.on === true) {
        settle(
          (s: string, ...args: unknown[]) => db.prepare(s).bind(...args),
          dates(Date.now()).voting,
        );
        db.batch([
          db
            .prepare(
              "INSERT OR IGNORE INTO prize_mail SELECT s.uid,r.room FROM releases r JOIN seats s USING(room) WHERE s.uid=? AND r.place IS NOT NULL AND NOT EXISTS(SELECT 1 FROM prize_opt WHERE uid=s.uid)",
            )
            .bind(uid),
          db.prepare("INSERT OR IGNORE INTO prize_opt VALUES(?)").bind(uid),
        ]);
      } else sql.prepare("DELETE FROM prize_opt WHERE uid=?").run(uid);
      return respond({ saved: true });
    }
    if (b.action === "subscription") {
      if (!mailEnabled || !session.user.emailVerified)
        return respond({ available: false });
      if (b.on === true)
        sql.prepare("INSERT OR IGNORE INTO subscriptions VALUES(?)").run(uid);
      if (b.on === false)
        sql.prepare("DELETE FROM subscriptions WHERE uid=?").run(uid);
      return respond({
        available: true,
        subscribed: !!sql
          .prepare("SELECT 1 FROM subscriptions WHERE uid=?")
          .get(uid),
      });
    }
    if (b.action === "guide") {
      const view = await perform(db, uid, { action: "read", room: b.room });
      if (!("genre" in view) || !view.genre)
        throw new Problem("Missing genre", 404);
      const row = sql
        .prepare("SELECT content FROM genre_examples WHERE genre=?")
        .get(view.genre);
      return respond({ guide: row ? JSON.parse(String(row.content)) : null });
    }
    if (b.action === "report") {
      quota(uid, "report", 4);
      if (
        !Number.isInteger(b.seat) ||
        ![
          "Spam",
          "Inappropriate title or credit",
          "Disruptive audio",
          "Rights concern",
        ].includes(b.reason) ||
        typeof b.room !== "string"
      )
        throw new Problem("Choose a track and reason.", 400);
      const view = await perform(db, uid, { action: "read", room: b.room });
      if (
        !("parts" in view) ||
        view.mine === b.seat ||
        !view.parts?.some((p) => p.seat === b.seat && p.done)
      )
        throw new Problem("Track unavailable.", 403);
      sql
        .prepare("INSERT OR IGNORE INTO reports VALUES(?,?,?,?,?)")
        .run(b.room, uid, b.seat, b.reason, Date.now());
      return respond({ reported: true });
    }
    const data = await perform(db, uid, b);
    let reveal = false;
    if ("finished" in data && data.finished === 4 && data.mine >= 0)
      reveal =
        b.deferSeen === true
          ? !sql
              .prepare("SELECT 1 FROM seen WHERE room=? AND uid=?")
              .get(data.room, uid)
          : !!sql
              .prepare("INSERT OR IGNORE INTO seen VALUES(?,?)")
              .run(data.room, uid).changes;
    if (b.action === "submit" && data.finished === 4 && mailEnabled)
      after(() => announce(data.room, uid));
    if (b.action === "history" && mailEnabled) after(() => albumMail());
    return respond(reveal ? { ...data, reveal } : data);
  } catch (e) {
    if (
      request.signal.aborted ||
      (e instanceof Error && "code" in e && e.code === "ECONNRESET")
    )
      return respond({ error: "Request interrupted." }, 499);
    if (e instanceof Problem) return respond({ error: e.message }, e.status);
    if (e instanceof SyntaxError)
      return respond({ error: "Invalid request." }, 400);
    throw e;
  }
}
