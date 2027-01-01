import { sql, db } from "./db";
import { ensureStyles } from "../db/bands";
import { creditList, publicTrack } from "./contest.mjs";
export function setupBeta() {
  ensureStyles(db);
  sql.exec(`CREATE TABLE IF NOT EXISTS beta_notes(id INTEGER PRIMARY KEY,uid TEXT REFERENCES user(id) ON DELETE CASCADE,kind TEXT,body TEXT,created INTEGER);
 CREATE INDEX IF NOT EXISTS beta_by_user ON beta_notes(uid,created);
 CREATE TABLE IF NOT EXISTS sources(id TEXT PRIMARY KEY REFERENCES solo_songs(id) ON DELETE CASCADE,room TEXT,kind TEXT);`);
}
export function released(room: string) {
  ensureStyles(db);
  return sql
    .prepare(
      `SELECT r.title,g.genre,g.bpm,${creditList} credits FROM releases r JOIN band_styles g USING(room) WHERE r.room=? AND ${publicTrack}`,
    )
    .get(room) as
    { title: string; genre: string; bpm: number; credits: string } | undefined;
}
export function originFor(id: string) {
  const src = sql.prepare("SELECT room,kind FROM sources WHERE id=?").get(id);
  if (!src) return;
  const room = String(src.room);
  const row = sql
    .prepare(
      `SELECT r.title,${creditList} credits FROM releases r WHERE r.room=? AND r.room NOT IN (SELECT room FROM hidden) AND r.room NOT IN (SELECT room FROM invites)`,
    )
    .get(room);
  if (!row) return { kind: src.kind, label: "Original unavailable" };
  return {
    kind: src.kind,
    credits: JSON.parse(String(row.credits)),
    label: [
      row.title || "Work in progress",
      ...JSON.parse(String(row.credits)).map((c: { alias: string }) => c.alias),
    ].join(" · "),
    room: row.title ? room : undefined,
  };
}
export function fork(uid: string, room: string, kind: string) {
  const practice = kind === "practice";
  const source = sql
    .prepare(
      `SELECT r.title,g.bpm,EXISTS(SELECT 1 FROM eight_bar_rooms WHERE room=r.room) wide FROM releases r JOIN band_styles g USING(room)
 WHERE r.room=? AND r.room NOT IN (SELECT room FROM hidden) AND r.room NOT IN (SELECT room FROM invites) AND
 ${practice ? "r.day IS NULL AND EXISTS(SELECT 1 FROM seats WHERE room=r.room AND pool=1 AND uid=? AND done=1)" : publicTrack}`,
    )
    .get(room, ...(practice ? [uid] : []));
  if (!source) return;
  const rows = sql
    .prepare(
      "SELECT seat,part FROM seats WHERE room=? AND done=1 AND pool=1 ORDER BY seat",
    )
    .all(room);
  const tracks = Array.from({ length: 4 }, (_, i) => {
    const row = rows.find((r) => r.seat === i);
    return {
      volume: 75,
      notes: [],
      preset: i === 0 ? 3 : 0,
      ...(row ? JSON.parse(String(row.part)) : {}),
      mute: false,
      solo: false,
    };
  });
  const song = { bars: source.wide ? 8 : 4, bpm: source.bpm, tracks };
  const id = crypto.randomUUID(),
    now = Date.now();
  db.batch([
    db
      .prepare(
        "INSERT INTO solo_songs(id,owner,title,project,created,updated) VALUES(?,?,?,?,?,?)",
      )
      .bind(
        id,
        uid,
        practice ? "Practice · " + room.slice(0, 8) : "Remix · " + source.title,
        JSON.stringify(song),
        now,
        now,
      ),
    db.prepare("INSERT INTO sources VALUES(?,?,?)").bind(id, room, kind),
  ]);
  return { id, rev: 1 };
}
