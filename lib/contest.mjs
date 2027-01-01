import { daily, dayKey } from "./themes.mjs";

export const contestSchema = [
  "CREATE TABLE IF NOT EXISTS contest_dates(room TEXT PRIMARY KEY,finishedDay TEXT NOT NULL, late INTEGER NOT NULL, draw INTEGER DEFAULT (random()))",
  "CREATE INDEX IF NOT EXISTS contest_finished ON contest_dates(finishedDay)",
  "CREATE TRIGGER IF NOT EXISTS clean_contest_dates AFTER DELETE ON band_settings BEGIN DELETE FROM contest_dates WHERE room=OLD.room; END",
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
export const grace = 3600000;
export function offsetDay(day, amount) {
  return new Date(Date.parse(day + "T00:00:00Z") + amount * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function dates(now) {
  const d = daily(now);
  const voting = offsetDay(d.date, -1);
  // Use local calendar boundaries, including Vancouver's 23 and 25 hour days.
  const opens = daily(Date.parse(voting + "T12:00Z")).until + grace;
  return {
    ...d,
    voting,
    opens,
    acceptingVotes: now >= opens,
    albumDay: offsetDay(d.date, -2),
  };
}
export function entryWindow(start, completed) {
  const finishedDay = dayKey(completed);
  const day = start || finishedDay;
  return { day, finishedDay, late: Number(dayKey(completed - grace) > day) };
}
// All public surfaces use the same eligibility checks.
export const publicTrack = `r.day IS NOT NULL AND r.room NOT IN (SELECT room FROM hidden)
  AND r.room NOT IN (SELECT room FROM invites)
  AND (SELECT count(*) FROM seats WHERE room=r.room AND pool=1 AND done=1)=4`;
export const creditList = `(SELECT json_group_array(json_object('seat',a.seat,
 'alias',coalesce('@'||p.handle,a.alias,'Anonymous'),'handle',p.handle) ORDER BY a.seat)
 FROM artists a LEFT JOIN links l USING(room,seat)
 LEFT JOIN seats s2 ON s2.room=l.room AND s2.seat=l.seat
 LEFT JOIN profiles p ON p.uid=s2.uid AND p.uid NOT IN (SELECT uid FROM blocks)
 WHERE a.room=r.room)`;
// Give each listener an offset in a random-ID ordering. Each successive
// five-minute window advances one slot. Never sort by votes while polls are open.
function rotate(rows, listener, day, now) {
  if (rows.length < 2) return rows;
  let seed = 0;
  for (const c of day + listener)
    seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  const n = (seed + Math.floor(now / 300000)) % rows.length;
  return rows.slice(n).concat(rows.slice(0, n));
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
      row_number() OVER (PARTITION BY r.day ORDER BY count(h.uid) DESC,cd.draw,r.room) pos
    FROM releases r LEFT JOIN contest_dates cd USING(room)
    LEFT JOIN hearts h ON h.room=r.room AND h.uid NOT IN (SELECT uid FROM blocks)
      AND NOT EXISTS (SELECT 1 FROM seats s WHERE s.room=r.room AND s.uid=h.uid)
    WHERE r.closed=0 AND r.day<? AND ${publicTrack}
    AND coalesce(cd.late,0)=0
    AND NOT EXISTS(SELECT 1 FROM releases old WHERE old.day=r.day AND old.closed=1 AND old.place IS NOT NULL)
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
    q(`SELECT r.day,count(*) tracks,min(s.theme) themes,count(DISTINCT s.theme) themeCount,sum(r.score) votes
    FROM releases r JOIN band_settings s USING(room)
    WHERE r.place IS NOT NULL AND ${publicTrack}
    GROUP BY r.day ORDER BY r.day DESC`).all().results;
  // The release feed uses completion date. Contests always use the original prompt.
  const prompt = /^theme-\d{4}-\d{2}-\d{2}$/.test(day) ? day.slice(6) : null;
  const selected =
    prompt ||
    (day === "today"
      ? info.date
      : day === "album"
        ? archive[0]?.day
        : day || info.voting);
  const today = !prompt && selected === info.date;
  const ballot = !prompt && selected === info.voting;
  const album = !prompt && !today && !ballot;
  const tracks = selected
    ? q(
        `SELECT r.room,r.day,ps.themeDay,r.title,r.place,r.score,s.theme,g.genre,g.bpm,
    EXISTS(SELECT 1 FROM hearts h WHERE h.room=r.room AND h.uid=?) liked,
    EXISTS(SELECT 1 FROM seats WHERE room=r.room AND uid=?) mine,
    ${creditList} credits,coalesce(cd.late,0) late
    FROM releases r JOIN band_settings s USING(room) JOIN band_styles g USING(room)
    LEFT JOIN public_starts ps USING(room) LEFT JOIN contest_dates cd USING(room)
    WHERE ${
      prompt
        ? "coalesce(ps.themeDay,r.day)=?"
        : today
          ? "coalesce(cd.finishedDay,r.day)=?"
          : ballot
            ? "r.day=? AND r.closed=0 AND coalesce(cd.late,0)=0"
            : "r.day=? AND r.place IS NOT NULL"
    }
    AND ${publicTrack}
    ORDER BY r.place,r.room`,
        uid,
        uid,
        selected,
      ).all().results
    : [];
  const sorted =
    ballot || today ? rotate(tracks, uid || "guest", selected, now) : tracks;
  const featured = album ? sorted[0]?.room : undefined;
  return {
    ...info,
    prompt,
    featured,
    released: album && selected ? offsetDay(selected, 2) : null,
    archive: archive.map((a) => ({ ...a, released: offsetDay(a.day, 2) })),
    selected,
    tracks: sorted.map((t) => ({ ...t, credits: JSON.parse(t.credits) })),
  };
}
