// The release and its credit are the source of truth. Profile reads, votes,
// edits and retries never create reward events. Removing a release removes XP.
import { offsetDay } from "./contest.mjs";
import { daily } from "./themes.mjs";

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
  `CREATE TABLE IF NOT EXISTS notification_reads(uid TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, event TEXT NOT NULL, PRIMARY KEY(uid,event))`,
  `CREATE TABLE IF NOT EXISTS notification_epoch(id INTEGER PRIMARY KEY, since INTEGER NOT NULL)`,
  `INSERT OR IGNORE INTO notification_epoch VALUES(1,unixepoch('subsec')*1000)`,
];

const levelSize = 100;
const instruments = ["Drums", "Bass", "Piano", "Lead"];
// One locked seat per musician and room. Replays never add a second award.
// Visitors only see progress attributable to already-public linked work.
/** @param {((id:string, at:number, title:string, detail:string, href:string, xp:number, legacy:boolean)=>void)|null} [emit] */
export function artistProgress(sql, uid, calendar, own = false, emit = null) {
  const membership = sql
    .prepare("SELECT member,showStreak FROM artist_membership WHERE uid=?")
    .get(uid);
  const rows = sql
    .prepare(
      `
 SELECT s.room,s.seat,s.pool,s.since,l.submitted,r.day,r.place,coalesce(r.title,i.title,'Your band') title,
 i.room IS NOT NULL invited, a.alias IS NOT NULL credited, a.acknowledged,
 json_extract(s.part,'$.volume') IS NOT 0 AND json_array_length(s.part,'$.notes')>0 AND
 (coalesce(json_extract(s.part,'$.linked'),0)=0 OR EXISTS(SELECT 1 FROM json_each(s.part,'$.notes') n WHERE json_extract(n.value,'$.step')<64)) audible,
 EXISTS(SELECT 1 FROM seen WHERE uid=s.uid AND room=s.room) seen,
 (SELECT count(*) FROM seats WHERE room=s.room AND done=1) finished,
 (SELECT count(DISTINCT uid) FROM seats WHERE room=s.room AND done=1 AND pool=1) players,
 (SELECT max(since) FROM seats WHERE room=s.room AND done=1) completeAt
 FROM seats s LEFT JOIN links l USING(room,seat) LEFT JOIN releases r USING(room)
 LEFT JOIN artists a USING(room,seat) LEFT JOIN invites i USING(room)
 WHERE s.uid=? AND s.done=1 AND NOT EXISTS(SELECT 1 FROM hidden WHERE room=s.room)
 AND NOT EXISTS(SELECT 1 FROM blocks WHERE uid=s.uid) ORDER BY s.since,s.room`,
    )
    .all(uid);
  const qualifies = (row) =>
    !!(
      row.audible &&
      row.pool &&
      !row.invited &&
      row.submitted &&
      row.submitted <= calendar.date &&
      row.credited &&
      row.day &&
      row.finished === 4 &&
      row.players === 4
    );
  const days = new Set(),
    albums = new Set(),
    roles = new Set(),
    releaseTimes = new Map();
  let last,
    collabs = 0,
    submissions = 0,
    chartTopper = false;
  for (const row of rows) {
    const { room, seat, submitted, finished, day, place, title, completeAt } =
      row;
    const visible = qualifies(row);
    if (!own && !visible) continue;
    if (own)
      last = {
        seat,
        finished,
        reason: !row.audible
          ? "silent"
          : !row.pool || row.invited
            ? "private"
            : !submitted
              ? "unlinked"
              : finished < 4
                ? "waiting"
                : visible
                  ? "counted"
                  : "unavailable",
      };
    const url = "/multiplayer?band=" + encodeURIComponent(room);
    const counted = visible && row.audible;
    if (row.audible) {
      submissions++;
      emit?.(
        "part:" + room,
        row.since,
        "Part submitted",
        instruments[seat] + " · " + title,
        url,
        5,
        false,
      );
    }
    if (finished === 4) {
      emit?.(
        "complete:" + room,
        completeAt,
        "Song complete",
        title,
        url,
        counted ? 20 : 0,
        !row.seen,
      );
    }
    if (place && row.pool && !row.invited && day && finished === 4 && emit) {
      if (!releaseTimes.has(day))
        releaseTimes.set(
          day,
          daily(Date.parse(offsetDay(day, 1) + "T12:00Z")).until,
        );
      emit(
        "album:" + room,
        releaseTimes.get(day),
        "Daily album · #" + place,
        title,
        "/discover?day=" + day + "#" + room,
        0,
        !row.acknowledged,
      );
    }
    if (!counted) continue;
    collabs++;
    roles.add(seat);
    days.add(submitted);
    if (place) {
      albums.add(day);
      if (place === 1) chartTopper = true;
    }
  }
  if (emit) {
    // The first completion for each submission day establishes the bonus.
    const creditedDays = new Set();
    for (const row of rows
      .filter(qualifies)
      .sort((a, b) => a.completeAt - b.completeAt)) {
      if (creditedDays.has(row.submitted)) continue;
      creditedDays.add(row.submitted);
      emit(
        "daily:" + row.submitted,
        row.completeAt,
        "Daily bonus",
        "First qualifying collaboration for this theme cycle",
        "/artist",
        5,
        false,
      );
    }
    for (const day of albums)
      emit(
        "feature:" + day,
        releaseTimes.get(day),
        "Album bonus",
        "Featured on the daily album",
        "/discover?day=" + day,
        25,
        false,
      );
  }
  const breakdown = {
    submissions: submissions * 5,
    collaborations: collabs * 20,
    participation: days.size * 5,
    albums: albums.size * 25,
  };
  const xp = Object.values(breakdown).reduce((a, b) => a + b, 0);
  let streak = 0,
    longest = 0,
    previous = null;
  if (membership?.showStreak) {
    for (const date of [...days].sort()) {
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
    ...(last ? { lastPart: last } : {}),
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
