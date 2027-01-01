import { setupBeta } from "../../../lib/beta";
import { defaultSounds, validPools } from "../../../lib/genreSounds.mjs";
import { auth } from "../../../lib/auth";
import { ensureStyles, validate, Problem } from "../../../db/bands";
import { sql, db } from "../../../lib/db";
import { backup } from "node:sqlite";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const json = (data: unknown, status = 200) =>
  Response.json(data, { headers, status });
const fail = (error: string, status = 400) => json({ error }, status);
const all = (q: string, ...params: (string | number)[]) =>
  sql.prepare(q).all(...params);
const one = (q: string, ...params: (string | number)[]) =>
  sql.prepare(q).get(...params);
const run = (q: string, ...params: (string | number)[]) =>
  sql.prepare(q).run(...params);
function dashboard(me: string) {
  setupBeta();
  const users =
    all(`SELECT u.id,u.name,u.email,u.emailVerified verified,u.createdAt joined,
 a.uid IS NOT NULL admin,b.uid IS NOT NULL banned,count(s.room) submissions,max(s.since) latest
 FROM user u LEFT JOIN studio_admin a ON u.id=a.uid LEFT JOIN blocks b ON b.uid=u.id LEFT JOIN seats s ON s.uid=u.id AND s.done=1 GROUP BY u.id ORDER BY u.createdAt DESC`);
  const tracks =
    all(`SELECT s.room,s.seat,s.done,s.since,s.until,s.uid,h.room IS NOT NULL hidden
 FROM seats s LEFT JOIN hidden h ON s.room=h.room ORDER BY s.since DESC`);
  const reports = all(
    `SELECT r.*,s.uid,v.reviewed FROM reports r LEFT JOIN seats s ON s.room=r.room AND s.seat=r.role LEFT JOIN reviews v ON v.room=r.room AND v.reporter=r.reporter ORDER BY r.created DESC`,
  );
  return json({
    me,
    users,
    tracks,
    reports,
    feedback: all(
      "SELECT id,created,kind,body FROM beta_notes ORDER BY id DESC LIMIT 80",
    ),
    log: all(
      "SELECT actor,action,target,created FROM admin_log ORDER BY id DESC LIMIT 60",
    ),
    now: Date.now(),
  });
}
export async function POST(req: Request) {
  const origin = process.env.BETTER_AUTH_URL;
  if (
    !origin ||
    req.headers.get("origin") !== new URL(origin).origin ||
    req.headers.get("content-type") !== "application/json" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("Invalid origin.", 403);
  const session = await auth.api.getSession({
    headers: req.headers,
    query: { disableCookieCache: true },
  });
  if (!session) return fail("Sign in to your admin account first.", 401);
  const me = session.user.id;
  const allowed = () =>
    one(
      "SELECT 1 FROM studio_admin a JOIN user u ON a.uid=u.id WHERE uid=? AND uid NOT IN (SELECT uid FROM blocks)",
      me,
    );
  if (
    !one("SELECT 1 FROM sqlite_master WHERE name='studio_admin'") ||
    !allowed()
  )
    return fail("This account does not have admin access.", 403);
  const b = await req.json().catch(() => null);
  if (!b || typeof b.action !== "string") return fail("Invalid request.");
  const { action, id, reporter, confirm } = b;
  const audit = (target: string) =>
    run(
      "INSERT INTO admin_log(actor,action,target,created) VALUES(?,?,?,?)",
      me,
      action,
      target,
      Date.now(),
    );
  if (!allowed()) return fail("Access revoked.", 403);
  if (["genres", "saveGenre", "parts"].includes(action)) ensureStyles(db);
  if (action === "genres") {
    return json(
      all(`SELECT g.name,g.bpms,e.rev,e.content,s.pools FROM band_genres g LEFT JOIN genre_sounds s ON s.genre=g.name
      LEFT JOIN genre_examples e ON g.name=e.genre ORDER BY g.name COLLATE NOCASE`).map(
        (row) => ({
          name: row.name,
          bpms: JSON.parse(String(row.bpms)),
          pools: row.pools
            ? JSON.parse(String(row.pools))
            : defaultSounds(String(row.name)),
          rev: row.rev ?? 0,
          guide: row.content ? JSON.parse(String(row.content)) : null,
        }),
      ),
    );
  }
  if (action === "saveGenre") {
    const name = typeof b.name === "string" ? b.name.trim() : "";
    if (
      !name ||
      name.length > 40 ||
      !Array.isArray(b.bpms) ||
      !b.bpms.length ||
      b.bpms.length > 171 ||
      b.bpms.some((x: number) => !Number.isInteger(x) || x < 50 || x > 220)
    )
      return fail("Choose a name and integer BPMs from 50 to 220.");
    if (!validPools(b.pools))
      return fail("Choose at least one valid sound for each role.");
    const tips = b.tips;
    if (
      !Array.isArray(tips) ||
      tips.length !== 4 ||
      tips.some((t) => typeof t !== "string" || !t.trim() || t.length > 300)
    )
      return fail(
        "Enter one playing tip per instrument, up to 300 characters each.",
      );
    if (!Array.isArray(b.tracks) || b.tracks.length !== 4)
      return fail("Four tracks required.");
    let content: string;
    try {
      const tracks = b.tracks.map((t: any, i: number) => {
        if (!Number.isFinite(t.volume) || t.volume <= 0 || t.volume > 100)
          throw new Problem("Give every instrument a volume above zero.");
        return {
          ...JSON.parse(validate(t, i, true, 4)),
          volume: t.volume,
          mute: false,
          solo: false,
        };
      });
      content = JSON.stringify({
        tips: tips.map((t: string) => t.trim()),
        tracks,
      });
    } catch (e) {
      return fail(
        e instanceof Problem ? e.message : "Check the four example tracks.",
      );
    }
    sql.exec("BEGIN IMMEDIATE");
    try {
      const old = one(
        "SELECT name FROM band_genres WHERE name=? COLLATE NOCASE",
        name,
      );
      const rev = Number(
        one("SELECT rev FROM genre_examples WHERE genre=?", name)?.rev ?? 0,
      );
      if (
        (b.create && old) ||
        (!b.create && old?.name !== name) ||
        rev !== b.rev
      ) {
        sql.exec("ROLLBACK");
        return fail(
          b.create
            ? "That genre exists. Select it to edit it."
            : "This genre changed. Reload before saving.",
          409,
        );
      }
      run(
        "INSERT INTO band_genres(name,bpms) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET bpms=excluded.bpms",
        name,
        JSON.stringify([...new Set(b.bpms)]),
      );
      run(
        "INSERT INTO genre_examples(genre,content,rev) VALUES(?,?,?) ON CONFLICT(genre) DO UPDATE SET content=excluded.content,rev=excluded.rev",
        name,
        content,
        rev + 1,
      );
      run(
        "INSERT INTO genre_sounds(genre,pools) VALUES(?,?) ON CONFLICT(genre) DO UPDATE SET pools=excluded.pools",
        name,
        JSON.stringify(b.pools),
      );
      audit(name);
      sql.exec("COMMIT");
      return json({ rev: rev + 1 });
    } catch {
      sql.exec("ROLLBACK");
      return fail("Unable to publish this genre.", 409);
    }
  }
  if (action === "overview") return dashboard(me);
  if (action === "backup") {
    if (confirm !== "BACKUP") return fail("Confirm backup.");
    const dir = await mkdtemp(join(tmpdir(), "studio-"));
    try {
      const path = join(dir, "studio.sqlite");
      await backup(sql, path);
      const data = await readFile(path);
      if (!allowed()) return fail("Access revoked.", 403);
      audit("database");
      return new Response(new Uint8Array(data), {
        headers: {
          ...headers,
          "Content-Type": "application/octet-stream",
          "Content-Disposition": 'attachment; filename="studio.sqlite"',
        },
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  if (typeof id !== "string" || !id || id.length > 150)
    return fail("Invalid target.");
  if (action === "parts")
    return json(
      all(
        "SELECT seat,part,coalesce(bpm,120) bpm,CASE WHEN e.room IS NULL THEN 4 ELSE 8 END bars FROM seats s LEFT JOIN band_styles g ON g.room=s.room LEFT JOIN eight_bar_rooms e ON e.room=s.room WHERE s.room=? AND done=1 ORDER BY since",
        id,
      ).map((t) => ({
        seat: t.seat,
        bars: t.bars,
        bpm: t.bpm,
        ...JSON.parse(String(t.part)),
      })),
    );
  sql.exec("BEGIN IMMEDIATE");
  try {
    const reject = (message: string) => {
      sql.exec("ROLLBACK");
      return fail(message, 409);
    };
    if (["block", "unblock", "delete", "rename"].includes(action)) {
      const user = one("SELECT email FROM user WHERE id=?", id);
      if (!user || one("SELECT 1 FROM studio_admin WHERE uid=?", id))
        return reject("Missing or protected account.");
      if (action === "block") {
        run("INSERT OR IGNORE INTO blocks VALUES (?,unixepoch())", id);
        run("DELETE FROM seats WHERE uid=? AND done=0", id);
      } else if (action === "unblock")
        run("DELETE FROM blocks WHERE uid=?", id);
      else if (action === "rename") {
        if (typeof b.name !== "string" || !b.name.trim() || b.name.length > 64)
          return reject("Use a name of 1–64 characters.");
        run(
          "UPDATE user SET name=?, updatedAt=? WHERE id=?",
          b.name.trim(),
          new Date().toISOString(),
          id,
        );
      } else {
        if (confirm !== user.email)
          return reject("Enter the exact account email.");
        run("DELETE FROM seats WHERE uid=? AND done=0", id);
        for (const row of all("SELECT room FROM seats WHERE uid=?", id))
          run(
            "UPDATE seats SET uid=?,lease=? WHERE room=? AND uid=?",
            "deleted-" + crypto.randomUUID(),
            crypto.randomUUID(),
            String(row.room),
            id,
          );
        for (const table of ["blocks", "subscriptions", "seen"])
          run("DELETE FROM " + table + " WHERE uid=?", id);
        run("DELETE FROM reviews WHERE reporter=?", id);
        run("DELETE FROM reports WHERE reporter=?", id);
        run(
          "DELETE FROM quotas WHERE substr(bucket,instr(bucket,':')+1)=?",
          id,
        );
        run(
          "DELETE FROM verification WHERE value=? OR identifier=?",
          id,
          String(user.email),
        );
        run("DELETE FROM session WHERE userId=?", id);
        run("DELETE FROM account WHERE userId=?", id);
        run("DELETE FROM user WHERE id=?", id);
      }
    } else if (["hide", "restore"].includes(action)) {
      if (!one("SELECT 1 FROM seats WHERE room=? AND done=1", id))
        return reject("No submitted song found.");
      if (action === "hide") {
        run("INSERT OR IGNORE INTO hidden VALUES(?,unixepoch())", id);
        run("DELETE FROM seats WHERE room=? AND done=0", id);
      } else run("DELETE FROM hidden WHERE room=?", id);
    } else if (action === "release") {
      if (
        !Number.isSafeInteger(b.until) ||
        !run(
          "DELETE FROM seats WHERE room=? AND uid=? AND done=0 AND until=? AND until<=?",
          id,
          String(b.uid),
          b.until,
          Date.now(),
        ).changes
      )
        return reject("This turn changed or is still active.");
    } else if (action === "resolve" || action === "reopen") {
      if (
        typeof reporter !== "string" ||
        !one("SELECT 1 FROM reports WHERE room=? AND reporter=?", id, reporter)
      )
        return reject("Report not found.");
      if (action === "resolve")
        run(
          "INSERT OR REPLACE INTO reviews VALUES(?,?,?)",
          id,
          reporter,
          Date.now(),
        );
      else run("DELETE FROM reviews WHERE room=? AND reporter=?", id, reporter);
    } else return reject("Unknown action.");
    audit(id);
    sql.exec("COMMIT");
    return json({ ok: true });
  } catch (e) {
    sql.exec("ROLLBACK");
    throw e;
  }
}
