import { daily } from "./themes.mjs";

export const contestSchema = [
  "CREATE TABLE IF NOT EXISTS profiles(uid TEXT PRIMARY KEY,handle TEXT UNIQUE COLLATE NOCASE,bio TEXT,avatar INTEGER)",
  "CREATE TABLE IF NOT EXISTS links(room TEXT,seat INTEGER,submitted TEXT,PRIMARY KEY(room,seat))",
  "CREATE TABLE IF NOT EXISTS invites(room TEXT PRIMARY KEY,token TEXT UNIQUE,title TEXT)",
  "CREATE TRIGGER IF NOT EXISTS drop_invite AFTER DELETE ON band_settings BEGIN DELETE FROM invites WHERE room=OLD.room; DELETE FROM links WHERE room=OLD.room; END",
  "CREATE TRIGGER IF NOT EXISTS forget_votes_profile AFTER DELETE ON user BEGIN DELETE FROM profiles WHERE uid=OLD.id; END",
  `CREATE TABLE IF NOT EXISTS releases(
    room TEXT PRIMARY KEY, title TEXT, day TEXT, closed INTEGER DEFAULT 0, place INTEGER, score INTEGER)`,
  "CREATE INDEX IF NOT EXISTS by_release ON releases(day,closed)",
  "CREATE INDEX IF NOT EXISTS pending_releases ON releases(day) WHERE closed=0 AND day IS NOT NULL",
  "CREATE TABLE IF NOT EXISTS artists(room TEXT, seat INTEGER, alias TEXT, acknowledged INTEGER DEFAULT 0, PRIMARY KEY(room,seat))",
  "CREATE TABLE IF NOT EXISTS hearts(room TEXT, uid TEXT, PRIMARY KEY(room,uid))",
  // Don't publish rooms that began before this feature.
  `CREATE TRIGGER IF NOT EXISTS enter_contest AFTER INSERT ON band_settings
   BEGIN INSERT OR IGNORE INTO releases(room) VALUES(NEW.room); END`,
  `CREATE TRIGGER IF NOT EXISTS remove_release AFTER DELETE ON band_settings
   BEGIN DELETE FROM releases WHERE room=OLD.room;
   DELETE FROM artists WHERE room=OLD.room;
   DELETE FROM hearts WHERE room=OLD.room; END`,
  `CREATE TRIGGER IF NOT EXISTS forget_artist AFTER UPDATE OF uid ON seats
   WHEN OLD.uid<>NEW.uid BEGIN
   UPDATE artists SET alias='Anonymous' WHERE room=OLD.room AND seat=OLD.seat;
   END`,
  `CREATE TRIGGER IF NOT EXISTS forget_votes AFTER DELETE ON user
   BEGIN DELETE FROM hearts WHERE uid=OLD.id; END`,
];
export function dates(now) {
  const d = daily(now);
  const voting = new Date(Date.parse(d.date + "T00:00:00Z") - 86400000)
    .toISOString()
    .slice(0, 10);
  return { ...d, voting };
}
// Snapshot on the first request after midnight. A single UPDATE also handles
// missed days after downtime. Moderation can hide, but never rerank, an album.
export function settle(q, voting) {
  if (
    !q(
      "SELECT 1 FROM releases WHERE closed=0 AND day<? LIMIT 1",
      voting,
    ).first()
  )
    return;
  q(
    `WITH ranked AS MATERIALIZED (
    SELECT r.room,count(h.uid) points,
      row_number() OVER (PARTITION BY r.day ORDER BY count(h.uid) DESC,r.room) pos
    FROM releases r LEFT JOIN hearts h ON h.room=r.room
    WHERE r.closed=0 AND r.day<? AND r.room NOT IN (SELECT room FROM hidden)
    GROUP BY r.room)
    UPDATE releases SET closed=1,
      (place,score)=(SELECT CASE WHEN pos<=10 THEN pos END,points FROM ranked WHERE ranked.room=releases.room)
    WHERE closed=0 AND day<?`,
    voting,
    voting,
  ).run();
}
export function catalog(q, uid, day, now) {
  const info = dates(now);
  settle(q, info.voting);
  const archive =
    q(`SELECT r.day,count(*) tracks,group_concat(DISTINCT s.theme) themes
    FROM releases r JOIN band_settings s USING(room)
    WHERE r.place IS NOT NULL AND r.room NOT IN (SELECT room FROM hidden)
    GROUP BY r.day ORDER BY r.day DESC`).all().results;
  const selected =
    day === "today"
      ? info.date
      : day === "album"
        ? archive[0]?.day
        : day || info.voting;
  const tracks = selected
    ? q(
        `SELECT r.room,r.day,r.title,r.place,r.score,s.theme,g.genre,g.bpm,
    EXISTS(SELECT 1 FROM hearts h WHERE h.room=r.room AND h.uid=?) liked,
    EXISTS(SELECT 1 FROM seats WHERE room=r.room AND uid=?) mine,
    (SELECT json_group_array(json_object('seat',a.seat,'alias',a.alias,'handle',p.handle)) FROM artists a LEFT JOIN links l USING(room,seat) LEFT JOIN seats s2 ON s2.room=l.room AND s2.seat=l.seat LEFT JOIN profiles p ON p.uid=s2.uid WHERE a.room=r.room) credits
    FROM releases r JOIN band_settings s USING(room) JOIN band_styles g USING(room)
    WHERE r.day=? AND (r.day>=? OR r.place IS NOT NULL) AND r.room NOT IN (SELECT room FROM hidden)
    ORDER BY r.place,r.room`,
        uid,
        uid,
        selected,
        info.voting,
      ).all().results
    : [];
  return {
    ...info,
    archive,
    selected,
    tracks: tracks.map((t) => ({ ...t, credits: JSON.parse(t.credits) })),
  };
}
