import { db, sql } from "./db";
import { ensureStyles, validate, Problem } from "../db/bands";

const week = 7 * 24 * 60 * 60 * 1000;
let ready = false;
export function prepareRecovery() {
  if (ready) return;
  ensureStyles(db);
  // Capture the expiring seat before matchmaking removes it and possibly its room.
  sql.exec(`
 CREATE TABLE IF NOT EXISTS turn_recovery(
  lease TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  room TEXT NOT NULL, seat INTEGER NOT NULL, genre TEXT NOT NULL, bpm INTEGER NOT NULL,
  bars INTEGER NOT NULL, part TEXT NOT NULL, until INTEGER NOT NULL, saved TEXT
 );
 CREATE INDEX IF NOT EXISTS recovery_owner ON turn_recovery(owner,until);
 CREATE INDEX IF NOT EXISTS recovery_until ON turn_recovery(until);
 CREATE VIEW IF NOT EXISTS recovery_source AS
 SELECT s.lease,s.uid owner,s.room,s.seat,coalesce(g.genre,'Freestyle') genre,
 coalesce(g.bpm,120) bpm,CASE WHEN e.room IS NULL THEN 4 ELSE 8 END bars,s.part,s.until
 FROM seats s LEFT JOIN band_styles g ON s.room=g.room
 LEFT JOIN eight_bar_rooms e ON e.room=s.room
 WHERE s.done=0 AND s.uid IN (SELECT id FROM user);
 CREATE TRIGGER IF NOT EXISTS keep_expired_turn BEFORE DELETE ON seats
 WHEN OLD.done=0 AND OLD.until BETWEEN unixepoch('subsec')*1000-${week} AND unixepoch('subsec')*1000
 BEGIN
 INSERT OR IGNORE INTO turn_recovery(lease,owner,room,seat,genre,bpm,bars,part,until)
 SELECT * FROM recovery_source WHERE room=OLD.room AND seat=OLD.seat;
 END;`);
  ready = true;
}
export function pruneRecovery() {
  sql
    .prepare("DELETE FROM turn_recovery WHERE until<=?")
    .run(Date.now() - week);
}
export function recovery(owner: string, b: any) {
  prepareRecovery();
  const now = Date.now();
  pruneRecovery();
  // Unclaimed rooms may still contain the expired seat until the next match.
  sql
    .prepare(
      `INSERT OR IGNORE INTO turn_recovery(lease,owner,room,seat,genre,bpm,bars,part,until)
 SELECT * FROM recovery_source WHERE owner=? AND until<=? AND until>?`,
    )
    .run(owner, now, now - week);
  if (b.action === "expired") {
    return sql
      .prepare(
        `SELECT lease,room,seat,genre,until+? AS deadline FROM turn_recovery
    WHERE owner=? AND saved IS NULL AND json_array_length(part,'$.notes')>0 ORDER BY until DESC`,
      )
      .all(week, owner);
  }
  if (typeof b.lease !== "string") throw new Problem("Choose a draft.", 400);
  sql.exec("BEGIN IMMEDIATE");
  try {
    const row = sql
      .prepare(
        "SELECT * FROM turn_recovery WHERE owner=? AND lease=? AND until>?",
      )
      .get(owner, b.lease, now - week);
    if (!row)
      throw new Problem(
        "This draft is no longer available to this account.",
        404,
      );
    if (row.saved) {
      const saved = sql
        .prepare("SELECT id,rev FROM solo_songs WHERE owner=? AND id=?")
        .get(owner, row.saved);
      if (!saved) throw new Problem("The recovered copy was deleted.", 404);
      sql.exec("COMMIT");
      return saved;
    }
    const seat = Number(row.seat),
      bars = Number(row.bars);
    const part = JSON.parse(
      validate(b.part ?? JSON.parse(String(row.part)), seat, true, bars),
    );
    const song = {
      bars,
      bpm: row.bpm,
      tracks: [0, 1, 2, 3].map((i) => ({
        notes: i === seat ? part.notes : [],
        preset: i === seat ? part.preset : 0,
        roundRobin: i === seat ? part.roundRobin : undefined,
        swing: i === seat ? part.swing : undefined,
        volume: i === seat ? (part.volume ?? 75) : 75,
        reverb: i === seat ? part.reverb : undefined,
        delay: i === seat ? part.delay : undefined,
        mute: false,
        solo: false,
      })),
    };
    const id = crypto.randomUUID(),
      title =
        row.genre + " · " + ["Drums", "Bass", "Piano", "Lead"][seat] + " draft";
    sql
      .prepare(
        "INSERT INTO solo_songs(id,owner,title,project,created,updated) VALUES(?,?,?,?,?,?)",
      )
      .run(id, owner, title, JSON.stringify(song), now, now);
    sql
      .prepare(
        "UPDATE turn_recovery SET saved=?,part='{}' WHERE owner=? AND lease=?",
      )
      .run(id, owner, b.lease);
    sql.exec("COMMIT");
    return { id, rev: 1 };
  } catch (e) {
    sql.exec("ROLLBACK");
    throw e;
  }
}
