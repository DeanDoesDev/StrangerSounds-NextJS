// The release and its credit are the source of truth. Profile reads, votes,
// edits and retries never create reward events. Removing a release removes XP.
import { publicTrack } from "./contest.mjs";

export const progressSchema = [
  `CREATE TABLE IF NOT EXISTS artist_membership(
    member INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL UNIQUE,
    showStreak INTEGER NOT NULL DEFAULT 0 CHECK(showStreak IN (0,1)))`,
  // Backfill in original profile insertion order, without consuming new IDs on restart.
  `INSERT INTO artist_membership(uid)
    SELECT uid FROM profiles p WHERE NOT EXISTS
    (SELECT 1 FROM artist_membership m WHERE m.uid=p.uid) ORDER BY p.rowid`,
  `CREATE TRIGGER IF NOT EXISTS enroll_artist AFTER INSERT ON profiles
    BEGIN INSERT INTO artist_membership(uid) VALUES(NEW.uid); END`,
  `CREATE TRIGGER IF NOT EXISTS forget_membership AFTER DELETE ON profiles
    BEGIN DELETE FROM artist_membership WHERE uid=OLD.uid; END`,
];

const perDay = 3,
  levelSize = 100;
export function artistProgress(sql, uid, calendar) {
  const membership = sql
    .prepare("SELECT member,showStreak FROM artist_membership WHERE uid=?")
    .get(uid);
  const entries = sql
    .prepare(
      `SELECT s.room,s.seat,s.part,l.submitted,r.day,r.place
    FROM seats s JOIN links l USING(room,seat) JOIN releases r USING(room)
    JOIN artists a USING(room,seat)
    WHERE s.uid=? AND ${publicTrack} AND l.submitted<=?
    AND NOT EXISTS(SELECT 1 FROM blocks WHERE uid=s.uid)
    AND (SELECT count(DISTINCT uid) FROM seats WHERE room=s.room)=4
    ORDER BY l.submitted,s.since,s.room`,
    )
    .all(uid, calendar.date);
  const days = new Map(),
    albums = new Set(),
    roles = new Set(),
    rooms = new Set();
  let collabs = 0,
    chartTopper = false;
  for (const row of entries) {
    if (rooms.has(row.room)) continue;
    rooms.add(row.room);
    const part = JSON.parse(row.part);
    if (!part.notes?.length || part.volume === 0) continue;
    // Ignore mix, note ordering and the automatic second half of linked loops.
    const notes = part.notes
      .filter((n) => !part.linked || n.step < 64)
      .map((n) => [n.pitch, n.step, n.length].join("/"))
      .sort();
    if (!notes.length) continue;
    const key = row.seat + ":" + notes.join(",");
    let patterns = days.get(row.submitted);
    if (!patterns) {
      patterns = new Set();
      days.set(row.submitted, patterns);
    }
    if (patterns.size < perDay && !patterns.has(key)) {
      patterns.add(key);
      collabs++;
    }
    roles.add(row.seat);
    if (row.place) {
      albums.add(row.day);
      if (row.place === 1) chartTopper = true;
    }
  }
  const breakdown = {
    collaborations: collabs * 20,
    participation: days.size * 5,
    albums: albums.size * 25,
  };
  const xp =
    breakdown.collaborations + breakdown.participation + breakdown.albums;
  let streak = 0,
    longest = 0,
    previous = null;
  if (membership?.showStreak) {
    for (const date of days.keys()) {
      const stamp = Date.parse(date + "T00:00Z");
      streak =
        previous !== null && stamp - previous === 86400000 ? streak + 1 : 1;
      longest = Math.max(longest, streak);
      previous = stamp;
    }
    if (!days.has(calendar.date) && !days.has(calendar.voting)) streak = 0;
  }
  const founder = !!membership && membership.member <= 100;
  return {
    xp,
    breakdown,
    level: 1 + Math.floor(xp / levelSize),
    toward: xp % levelSize,
    levelSize,
    counted: collabs,
    activeDays: days.size,
    albumCount: albums.size,
    roles: roles.size,
    chartTopper,
    founder,
    showStreak: !!membership?.showStreak,
    streak,
    longest,
  };
}
