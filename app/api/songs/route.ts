import { setupBeta, originFor, fork } from "../../../lib/beta";
import { validSound } from "../../../lib/drumKits.mjs";
import { recovery } from "../../../lib/turnRecovery";
import { Problem } from "../../../db/bands";
import { auth } from "../../../lib/auth";
import { sql } from "../../../lib/db";
import type { Song } from "../../store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function reply(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
function fail(error: string, status = 400) {
  return reply({ error }, status);
}

// The existing SQLite database is upgraded on the first signed-in request.
let ready = false;
function ensureTable() {
  if (ready) return;
  sql.exec(`CREATE TABLE IF NOT EXISTS solo_songs(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
 title TEXT NOT NULL, project TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1,
 created INTEGER NOT NULL, updated INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS solo_library ON solo_songs(owner,updated DESC);`);
  setupBeta();
  ready = true;
}
function valid(s: Song) {
  if (
    !s ||
    ![1, 2, 4, 6, 8, 12, 16, 24, 32].includes(s.bars) ||
    !Number.isFinite(s.bpm) ||
    s.bpm < 50 ||
    s.bpm > 220 ||
    !Array.isArray(s.tracks) ||
    s.tracks.length !== 4
  )
    return false;
  return s.tracks.every((t, i) => {
    if (
      !t ||
      !validSound(i, t) ||
      [t.reverb, t.delay, t.swing].some(
        (v) => v !== undefined && (!Number.isFinite(v) || v < 0 || v > 100),
      ) ||
      !Number.isFinite(t.volume) ||
      t.volume < 0 ||
      t.volume > 100 ||
      typeof t.mute !== "boolean" ||
      typeof t.solo !== "boolean" ||
      !Array.isArray(t.notes) ||
      t.notes.length > s.bars * 16 * (i ? 109 : 16)
    )
      return false;
    const used = new Set<number>();
    for (const n of t.notes) {
      if (
        !n ||
        (n.lag !== undefined &&
          (!Number.isInteger(n.lag) || n.lag < 0 || n.lag > 24)) ||
        (n.velocity !== undefined &&
          (!Number.isInteger(n.velocity) ||
            n.velocity < 1 ||
            n.velocity > 100)) ||
        ![n.pitch, n.step, n.length].every(Number.isInteger) ||
        n.step < 0 ||
        n.length < 1 ||
        n.step + n.length > s.bars * 16 ||
        (i
          ? n.pitch < 12 || n.pitch > 120
          : n.pitch < 0 || n.pitch > 15 || n.length !== 1)
      )
        return false;
      for (let j = n.step; j < n.step + n.length; j++) {
        const key = n.pitch * s.bars * 16 + j;
        if (used.has(key)) return false;
        used.add(key);
      }
    }
    return true;
  });
}
export async function POST(request: Request) {
  const base = process.env.BETTER_AUTH_URL;
  if (
    !base ||
    request.headers.get("origin") !== new URL(base).origin ||
    request.headers.get("content-type") !== "application/json" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("Use the studio to manage songs.", 403);
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return fail("Sign in to use My songs.", 401);
  const owner = session.user.id;
  ensureTable();
  if (sql.prepare("SELECT 1 FROM blocks WHERE uid=?").get(owner))
    return fail("Account suspended.", 403);
  const reader = request.body?.getReader();
  if (!reader) return fail("Missing request.");
  let size = 0,
    text = "";
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 8500000) {
      await reader.cancel();
      return fail("Project too large.", 413);
    }
    text += decoder.decode(value, { stream: true });
  }
  let b;
  try {
    b = JSON.parse(text + decoder.decode());
  } catch {
    return fail("Invalid request.");
  }
  if (!b || typeof b.action !== "string") return fail("Invalid request.");
  if (b.action === "expired" || b.action === "recover") {
    try {
      return reply(recovery(owner, b));
    } catch (e) {
      if (e instanceof Problem) return fail(e.message, e.status);
      throw e;
    }
  }
  const { action, id, rev, song } = b;
  if (action === "feedback" || action === "incident") {
    const now = Date.now();
    const body = typeof b.body === "string" ? b.body.trim() : "";
    if (
      !body ||
      body.length > 800 ||
      (action === "incident" &&
        !/^(error|unhandledrejection) on \/[a-z-]{0,35}$/.test(body))
    )
      return fail("Use up to 800 characters.");
    const result = sql
      .prepare(
        "INSERT INTO beta_notes(uid,kind,body,created) SELECT ?,?,?,? WHERE (SELECT count(*) FROM beta_notes WHERE uid=? AND kind=? AND created>?)<5",
      )
      .run(owner, action, body, now, owner, action, now - 3600000);
    return result.changes
      ? reply({ ok: true })
      : fail("Please try again in an hour.", 429);
  }
  if (
    ["practice", "remix", "create", "duplicate"].includes(action) &&
    Number(
      sql
        .prepare(
          "SELECT count(*) n FROM solo_songs WHERE owner=? AND created>?",
        )
        .get(owner, Date.now() - 60000)?.n,
    ) >= 10
  )
    return fail("Wait a minute before creating more songs.", 429);
  if (["practice", "remix"].includes(action)) {
    if (typeof b.room !== "string") return fail("Choose a band.");

    const copy = fork(owner, b.room, action);
    return copy
      ? reply(copy)
      : fail("This song is unavailable. Check My bands for updates.", 404);
  }
  const title = typeof b.title === "string" ? b.title.trim() : "";
  if (
    ["create", "rename", "duplicate"].includes(action) &&
    (!title || title.length > 80)
  )
    return fail("Use a song name of 1–80 characters.");
  if (["create", "save"].includes(action) && !valid(song))
    return fail("Check the song’s tempo, sounds and note positions.");
  if (action === "list")
    return reply(
      sql
        .prepare(
          `SELECT id,title,rev,created,updated,json_extract(project,'$.bpm') bpm,json_extract(project,'$.bars') bars FROM solo_songs WHERE owner=? ORDER BY updated DESC,id`,
        )
        .all(owner),
    );
  const now = Date.now();
  if (action === "create") {
    const fresh = crypto.randomUUID();
    sql
      .prepare(
        "INSERT INTO solo_songs(id,owner,title,project,created,updated) VALUES(?,?,?,?,?,?)",
      )
      .run(fresh, owner, title, JSON.stringify(song), now, now);
    return reply({ id: fresh, rev: 1 });
  }
  if (typeof id !== "string" || !id) return fail("Missing song ID.");
  const row = sql
    .prepare("SELECT title,rev,project FROM solo_songs WHERE id=? AND owner=?")
    .get(id, owner);
  if (!row) return fail("Song not found in this account.", 404);
  if (action === "read")
    return reply({
      id,
      title: row.title,
      rev: row.rev,
      source: originFor(id),
      song: JSON.parse(String(row.project)),
    });
  if (!Number.isSafeInteger(rev)) return fail("Missing revision.");
  const conflict = () =>
    fail(
      "This song changed in another tab. Save a copy to keep your edits, or reload to see the newer version.",
      409,
    );
  if (rev !== row.rev) return conflict();
  if (action === "duplicate") {
    const fresh = crypto.randomUUID();
    sql
      .prepare(
        "INSERT INTO solo_songs(id,owner,title,project,created,updated) VALUES(?,?,?,?,?,?)",
      )
      .run(fresh, owner, title, row.project, now, now);
    sql
      .prepare("INSERT INTO sources SELECT ?,room,kind FROM sources WHERE id=?")
      .run(fresh, id);
    return reply({ id: fresh, rev: 1 });
  }
  if (action === "delete") {
    const result = sql
      .prepare("DELETE FROM solo_songs WHERE owner=? AND id=? AND rev=?")
      .run(owner, id, rev);
    return result.changes ? reply({ ok: true }) : conflict();
  }
  if (action !== "save" && action !== "rename") return fail("Unknown action.");
  const result = sql
    .prepare(
      "UPDATE solo_songs SET title=?,project=?,updated=?,rev=rev+1 WHERE owner=? AND id=? AND rev=?",
    )
    .run(
      action === "rename" ? title : row.title,
      action === "save" ? JSON.stringify(song) : row.project,
      now,
      owner,
      id,
      rev,
    );
  return result.changes ? reply({ id, rev: rev + 1 }) : conflict();
}
