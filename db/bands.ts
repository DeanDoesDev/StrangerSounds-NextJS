import { unsuitable } from "../lib/publicText.mjs";
import { progressSchema } from "../lib/progress.mjs";
import { defaultSounds } from "../lib/genreSounds.mjs";
import { tables, messages, reactions } from "../lib/community.mjs";
import {
  contestSchema,
  dates,
  settle,
  entryWindow,
  publicTrack,
  grace,
} from "../lib/contest.mjs";
import { dayKey, themeAt, themes } from "../lib/themes.mjs";
import { validSound } from "../lib/drumKits.mjs";
// Initial catalog. After first launch edit band_genres in SQLite.
// These are creative prompts, not required tempos for an entire genre.
const genres = [
  ["Lo-fi", [68, 72, 76, 80, 84]],
  ["Reggae", [70, 74, 78, 82]],
  ["R&B", [72, 78, 84, 90, 96]],
  ["Boom bap", [84, 88, 92, 96]],
  ["Reggaeton", [88, 92, 96, 100]],
  ["Afrobeats", [98, 102, 106, 110, 114]],
  ["Funk", [96, 100, 104, 108, 112]],
  ["Indie pop", [96, 104, 112, 120, 128]],
  ["Synthwave", [84, 92, 100, 108, 116]],
  ["Disco", [110, 114, 118, 122, 126]],
  ["House", [120, 122, 124, 126, 128]],
  ["UK garage", [128, 130, 132, 134, 136]],
  ["Techno", [128, 132, 136, 140, 144]],
  ["Trap", [130, 135, 140, 145, 150]],
  ["Indie rock", [110, 120, 130, 140, 150]],
  ["Pop punk", [148, 156, 164, 172, 180]],
  ["Jungle", [156, 160, 164, 168]],
  ["Drum & bass", [168, 170, 172, 174, 176]],
] as const;

type Database = typeof import("../lib/db").db;
const initialized = new WeakSet<Database>();
export function ensureStyles(db: Database) {
  if (initialized.has(db)) return;
  const statement = (sql: string, ...values: unknown[]) => ({
    all: () =>
      db
        .prepare(sql)
        .bind(...values)
        .all(),
  });
  db.batch([
    statement(
      "CREATE TABLE IF NOT EXISTS draft_receipts(lease TEXT PRIMARY KEY, rev INTEGER, nonce TEXT)",
    ),
    statement(
      "CREATE TRIGGER IF NOT EXISTS forget_receipt AFTER DELETE ON seats BEGIN DELETE FROM draft_receipts WHERE lease=OLD.lease; END",
    ),
    statement(
      "CREATE TABLE IF NOT EXISTS public_starts(room TEXT PRIMARY KEY, themeDay TEXT NOT NULL)",
    ),

    statement(`CREATE TABLE IF NOT EXISTS band_genres (
      name TEXT PRIMARY KEY NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 40),
      bpms TEXT NOT NULL CHECK(json_valid(bpms) AND json_type(bpms)='array'
        AND json_array_length(bpms)>0)
    )`),
    ...["INSERT", "UPDATE"].map((event) =>
      statement(`
      CREATE TRIGGER IF NOT EXISTS check_band_genres_${event}
      BEFORE ${event} ON band_genres
      WHEN EXISTS(SELECT 1 FROM json_each(NEW.bpms)
        WHERE type!='integer' OR value NOT BETWEEN 50 AND 220)
      BEGIN SELECT RAISE(ABORT,'Use integer BPMs from 50 to 220'); END`),
    ),
    statement(`CREATE TRIGGER IF NOT EXISTS keep_one_band_genre
      BEFORE DELETE ON band_genres WHEN (SELECT count(*) FROM band_genres)=1
      BEGIN SELECT RAISE(ABORT,'Keep at least one genre'); END`),
    statement(
      `INSERT INTO band_genres(name,bpms)
      SELECT value->>0,value->1 FROM json_each(?)
      WHERE NOT EXISTS (SELECT 1 FROM band_genres)`,
      JSON.stringify(genres),
    ),
    statement(`CREATE TABLE IF NOT EXISTS band_styles (
      room TEXT PRIMARY KEY NOT NULL, genre TEXT NOT NULL,
      bpm INTEGER NOT NULL CHECK(bpm BETWEEN 50 AND 220)
    )`),
    statement(`CREATE TABLE IF NOT EXISTS genre_sounds (
      genre TEXT PRIMARY KEY, pools TEXT NOT NULL CHECK(json_valid(pools)))`),
    statement(
      `INSERT OR IGNORE INTO genre_sounds(genre,pools)
      SELECT g.name,coalesce(j.value,?) FROM band_genres g LEFT JOIN json_each(?) j ON j.key=g.name`,
      JSON.stringify(defaultSounds("")),
      JSON.stringify(
        Object.fromEntries(genres.map(([name]) => [name, defaultSounds(name)])),
      ),
    ),
    statement(`CREATE TABLE IF NOT EXISTS band_settings (
      room TEXT PRIMARY KEY, theme TEXT NOT NULL, sounds TEXT NOT NULL CHECK(json_valid(sounds)))`),
    statement(`CREATE TRIGGER IF NOT EXISTS remove_band_settings AFTER DELETE ON band_styles
      BEGIN DELETE FROM band_settings WHERE room=OLD.room; END`),
    statement(
      "CREATE TRIGGER IF NOT EXISTS forget_start AFTER DELETE ON band_settings BEGIN DELETE FROM public_starts WHERE room=OLD.room; END",
    ),
    ...[...contestSchema, ...tables, ...progressSchema]
      .filter(
        (s) =>
          !s.includes("forget_votes") ||
          db
            .prepare(
              "SELECT 1 FROM sqlite_master WHERE type='table' AND name='user'",
            )
            .bind()
            .first(),
      )
      .map((s) => statement(s)),
    // Only rooms created after this migration receive eight bars.
    statement(
      `CREATE TABLE IF NOT EXISTS eight_bar_rooms(room TEXT PRIMARY KEY)`,
    ),
    statement(`CREATE TRIGGER IF NOT EXISTS register_eight AFTER INSERT ON band_styles
      BEGIN INSERT OR IGNORE INTO eight_bar_rooms VALUES(NEW.room); END`),
    statement(`CREATE TRIGGER IF NOT EXISTS remove_eight AFTER DELETE ON band_styles
      BEGIN DELETE FROM eight_bar_rooms WHERE room=OLD.room; END`),
    statement(`CREATE TABLE IF NOT EXISTS genre_examples(
      genre TEXT PRIMARY KEY, content TEXT NOT NULL, rev INTEGER NOT NULL)`),
    statement(`CREATE TRIGGER IF NOT EXISTS cleanup_band_styles AFTER DELETE ON seats
      WHEN NOT EXISTS(SELECT 1 FROM seats WHERE room=OLD.room)
      BEGIN DELETE FROM band_styles WHERE room=OLD.room; END`),
  ]);
  // Normalize known legacy labels before recovering original theme dates.
  db.prepare(
    `UPDATE band_settings SET theme=substr(theme,instr(theme,' · ')+3)
    WHERE instr(theme,' · ')>0
    AND substr(theme,1,instr(theme,' · ')-1) IN (SELECT value FROM json_each(?))
    AND substr(theme,instr(theme,' · ')+3) IN (SELECT value FROM json_each(?))`,
  )
    .bind(
      JSON.stringify([
        "Slow and sad",
        "Playful and bouncy",
        "Happy bounce",
        "Tense pulse",
        "Warm and romantic",
        "Soft and laid-back",
        "Heavy and fierce",
        "Hopeful build",
        "Funky groove",
        "Dreamy and slow",
        "Fast and frantic",
        "Big and triumphant",
      ]),
      JSON.stringify(themes),
    )
    .run();
  repairPublicReleases(db);
  // A legacy room lacks a creation date. Only infer its collection if its
  // stored prompt agrees with the calendar on the first recorded turn.
  const earlier = db
    .prepare(
      `SELECT s.room,b.theme,min(s.since) firstTurn
    FROM seats s JOIN releases r USING(room) JOIN band_settings b USING(room)
    WHERE s.room NOT IN (SELECT room FROM public_starts)
    AND s.room NOT IN (SELECT room FROM invites)
    GROUP BY s.room HAVING min(s.pool)=1`,
    )
    .bind()
    .all<{ room: string; theme: string; firstTurn: number }>().results;
  const starts = earlier
    .filter((r) => r.theme === themeAt(r.firstTurn))
    .map((r) =>
      statement(
        "INSERT OR IGNORE INTO public_starts SELECT room,? FROM releases WHERE room=?",
        dayKey(r.firstTurn),
        r.room,
      ),
    );
  if (starts.length) db.batch(starts);
  // Preserve published rankings. Upgrade open entries from their frozen prompt.
  const previous = db
    .prepare(
      `SELECT r.room,r.day,r.closed,ps.themeDay,max(s.since) completed
    FROM releases r JOIN seats s USING(room) LEFT JOIN public_starts ps USING(room)
    WHERE r.day IS NOT NULL AND r.room NOT IN (SELECT room FROM contest_dates)
    GROUP BY r.room HAVING min(s.done)=1 AND min(s.pool)=1 AND count(*)=4`,
    )
    .bind()
    .all<{
      room: string;
      day: string;
      closed: number;
      themeDay: string;
      completed: number;
    }>().results;
  if (previous.length)
    db.batch(
      previous.flatMap((r) => {
        const w = entryWindow(r.themeDay || r.day, r.completed);
        return [
          statement(
            "INSERT OR IGNORE INTO contest_dates(room,finishedDay,late) VALUES(?,?,?)",
            r.room,
            r.day,
            r.closed ? 0 : w.late,
          ),
          statement(
            "UPDATE releases SET day=?,closed=? WHERE room=? AND closed=0",
            w.day,
            w.late,
            r.room,
          ),
        ];
      }),
    );
  initialized.add(db);
}

// A release placeholder or a submitted public credit proves the room
// participated in Discover. Older sessions without that evidence stay private.
export function repairPublicReleases(db: Database) {
  const q = (s: string, ...args: unknown[]) => db.prepare(s).bind(...args);
  const missing = q(`SELECT s.room,max(s.since) completed
 FROM seats s JOIN band_settings b USING(room) JOIN band_styles g USING(room)
 LEFT JOIN releases r USING(room)
 WHERE r.day IS NULL AND s.room NOT IN (SELECT room FROM hidden)
 AND NOT EXISTS(SELECT 1 FROM invites WHERE room=s.room)
 AND (r.room IS NOT NULL OR EXISTS(SELECT 1 FROM public_starts ps WHERE ps.room=s.room) OR EXISTS(SELECT 1 FROM artists a WHERE a.room=s.room))
 GROUP BY s.room HAVING count(*)=4 AND min(s.pool)=1 AND min(s.done)=1`).all<{
    room: string;
    completed: number;
  }>().results;
  for (const { room, completed } of missing) {
    const start = q(
      "SELECT themeDay FROM public_starts WHERE room=?",
      room,
    ).first<{ themeDay: string }>();
    const window = entryWindow(start?.themeDay, completed);
    db.batch([
      q(
        `INSERT INTO releases(room,title,day)
    SELECT ?,?,? WHERE (SELECT count(*) FROM seats WHERE room=? AND done=1 AND pool=1)=4
    AND NOT EXISTS(SELECT 1 FROM invites WHERE room=?)
    AND NOT EXISTS(SELECT 1 FROM hidden WHERE room=?)
    ON CONFLICT(room) DO UPDATE SET day=excluded.day,title=coalesce(nullif(releases.title,''),excluded.title)
    WHERE releases.day IS NULL`,
        room,
        "Track " + room.slice(0, 6),
        window.day,
        room,
        room,
        room,
      ),
      q(
        "INSERT OR IGNORE INTO contest_dates(room,finishedDay,late) VALUES(?,?,?)",
        room,
        window.finishedDay,
        window.late,
      ),
      q("UPDATE releases SET closed=1 WHERE room=? AND ?=1", room, window.late),
      q(
        "INSERT OR IGNORE INTO artists(room,seat,alias) SELECT room,seat,'Anonymous'  FROM seats WHERE room=? AND pool=1 AND done=1",
        room,
      ),
    ]);
  }
}

export class Problem extends Error {
  status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}
type Row = {
  room: string;
  uid: string;
  seat: number;
  part: string;
  done: number;
  rev: number;
  lease: string;
  until: number;
  since: number;
  pool: number;
};
const lifetime = 15 * 60 * 1000;

// The existing SQLite column has INTEGER affinity. Prefix text so even
// "001" stays a message and never turns into an old preset number.
function encodeHint(value: unknown) {
  if (typeof value === "number" && Number.isInteger(value) && messages[value]) return value;
  if (value == null || value === 0) return null;
  if (typeof value !== "string" || value.length > 200)
    throw new Problem("Keep your message within 200 characters.", 400);
  const text = value.trim();
  if (!text) return null;
  if (unsuitable(text.replaceAll(String.fromCharCode(8205), "")))
    throw new Problem("Please edit your message to remove links, contact details or inappropriate text.", 400);
  return "msg:" + text;
}
function decodeHint(value: unknown) {
  if (typeof value === "number") return value;
  return typeof value === "string" && value.startsWith("msg:") ? value.slice(4) : undefined;
}
export function validate(raw: any, seat: number, final: boolean, bars: number) {
  const bad = () => {
    throw new Problem("Check your notes and sound preset.", 400);
  };
  if (
    !validSound(seat, raw) ||
    !Array.isArray(raw.notes) ||
    raw.notes.length > bars * 16 * (seat ? 109 : 16)
  )
    bad();
  if (final && !raw.notes.length) throw new Problem("Add a note first.", 400);
  const fx = {
    swing: raw.swing,
    volume: raw.volume,
    reverb: raw.reverb,
    delay: raw.delay,
  };
  if (
    Object.values(fx).some(
      (v) => v !== undefined && (!Number.isFinite(v) || v < 0 || v > 100),
    )
  )
    bad();
  const used = new Set<number>();
  const notes = raw.notes.map((n: any) => {
    if (!n || ![n.pitch, n.step, n.length].every(Number.isInteger)) bad();
    const { pitch, step, length } = n;
    if (
      step < 0 ||
      length < 1 ||
      step + length > bars * 16 ||
      Math.floor(step / 16) !== Math.floor((step + length - 1) / 16) ||
      (seat === 0
        ? pitch < 0 || pitch > 15 || length !== 1
        : pitch < 12 || pitch > 120)
    )
      bad();
    for (let j = step; j < step + length; j++) {
      const id = pitch * 16 * bars + j;
      if (used.has(id)) bad();
      used.add(id);
    }
    if (
      n.velocity !== undefined &&
      (!Number.isInteger(n.velocity) || n.velocity < 1 || n.velocity > 100)
    )
      bad();
    if (
      n.lag !== undefined &&
      (!Number.isInteger(n.lag) || n.lag < 0 || n.lag > 24)
    )
      bad();
    return { pitch, step, length, lag: n.lag, velocity: n.velocity };
  });
  const linked = bars === 8 && raw.linked === true;
  if (linked) {
    const first = notes.filter((n: { step: number }) => n.step < 64);
    if (final && !first.length) bad();
    return JSON.stringify({
      ...fx,
      notes: [
        ...first,
        ...first.map((n: { step: number }) => ({ ...n, step: n.step + 64 })),
      ],
      preset: raw.preset,
      roundRobin: raw.roundRobin,
      linked,
    });
  }
  return JSON.stringify({
    ...fx,
    notes,
    preset: raw.preset,
    roundRobin: raw.roundRobin,
    ...(bars === 8 ? { linked: false } : {}),
  });
}
const reunionKey = Symbol();
export async function perform(
  db: typeof import("../lib/db").db,
  uid: string,
  b: any,
  now = Date.now(),
) {
  const q = (sql: string, ...values: unknown[]) =>
    db.prepare(sql).bind(...values);
  const action = b?.action;
  let room = b?.room;
  if (action === "invite") {
    ensureStyles(db);
    if (typeof b.token !== "string") throw new Problem("Invalid invite.", 400);
    const match = q(
      "SELECT room FROM invites WHERE token=? AND room NOT IN (SELECT room FROM hidden)",
      b.token,
    ).first<{ room: string }>();
    if (!match) throw new Problem("This invitation is no longer active.", 404);
    room = match.room;
    if (
      q(
        "SELECT 1 FROM reunions WHERE newroom=? AND NOT EXISTS(SELECT 1 FROM seats WHERE room=original AND uid=?)",
        room,
        uid,
      ).first()
    )
      throw new Problem(
        "Only the original musicians can join this reunion.",
        403,
      );
    db.batch([
      q("DELETE FROM seats WHERE room=? AND done=0 AND until<=?", room, now),
      q(
        `WITH roles(n) AS (VALUES(0),(1),(2),(3))
      INSERT INTO seats(room,seat,uid,pool,since,until,lease,part)
      SELECT i.room,n,?,0,?,?,?,json_object('notes',json_array(),'preset',json_extract(s.sounds,'$['||n||']'))
      FROM invites i JOIN band_settings s USING(room) CROSS JOIN roles
      WHERE i.token=? AND i.room NOT IN (SELECT room FROM hidden)
      AND NOT EXISTS(SELECT 1 FROM seats a WHERE a.room=i.room AND (a.uid=? OR a.seat=n OR a.done=0))
      ORDER BY random() LIMIT 1`,
        uid,
        now,
        now + lifetime,
        crypto.randomUUID(),
        b.token,
        uid,
      ),
    ]);
    if (!q("SELECT 1 FROM seats WHERE room=? AND uid=?", room, uid).first())
      throw new Problem(
        "Another player is recording or this band is full. Try the invite again after their turn.",
      );
    return perform(db, uid, { action: "read", room }, now);
  }
  const live = "(done=1 OR until>?)";
  if (action === "history") {
    ensureStyles(db);
    settle(q, dates(now).voting);
    const r = await q(
      `SELECT coalesce(r.title,(SELECT title FROM invites WHERE room=a.room)) title,r.day,r.place,coalesce(r.place IS NOT NULL AND art.acknowledged=0,0) award,
      sum(b.done)=4 AND NOT EXISTS(SELECT 1 FROM seen WHERE room=a.room AND uid=a.uid) AS unread,max(b.since) AS updated,
      a.since AS joined,coalesce(style.genre,'Freestyle') AS genre,coalesce(style.bpm,120) AS bpm,
      a.room,a.seat,a.done,a.pool,count(*) AS players,sum(b.done) AS finished
    FROM seats a JOIN seats b ON a.room=b.room LEFT JOIN band_styles style ON style.room=a.room LEFT JOIN releases r ON r.room=a.room LEFT JOIN artists art ON art.room=a.room AND art.seat=a.seat WHERE a.uid=? AND a.room NOT IN (SELECT room FROM hidden) AND (a.done=1 OR a.until>?) AND (b.done=1 OR b.until>?)
    GROUP BY a.room ORDER BY max(b.since) DESC,a.room`,
      uid,
      now,
      now,
    ).all();
    return { history: r.results };
  }
  if (
    action !== "match" &&
    action !== "private" &&
    (typeof room !== "string" || !/^([a-f0-9-]{36})$/.test(room))
  )
    throw new Problem("Invalid band address.", 400);
  ensureStyles(db);
  if (["favorite", "applaud", "reunite"].includes(action)) {
    if (
      !q(
        "SELECT 1 FROM releases WHERE room=? AND day IS NOT NULL AND room NOT IN (SELECT room FROM hidden)",
        room,
      ).first()
    )
      throw new Problem("Song unavailable.", 404);
    if (action === "favorite") {
      q(
        b.on === true
          ? "INSERT OR IGNORE INTO favorites VALUES(?,?,?)"
          : "DELETE FROM favorites WHERE uid=? AND room=?",
        uid,
        room,
        ...(b.on === true ? [now] : []),
      ).run();
    } else if (action === "applaud") {
      if (
        !Number.isInteger(b.seat) ||
        b.seat < 0 ||
        b.seat > 3 ||
        !Number.isInteger(b.kind) ||
        b.kind < -1 ||
        b.kind >= reactions.length ||
        q(
          "SELECT 1 FROM seats WHERE room=? AND uid=? AND seat=?",
          room,
          uid,
          b.seat,
        ).first()
      )
        throw new Problem("Choose another musician’s contribution.", 400);
      if (b.kind === -1)
        q(
          "DELETE FROM applause WHERE room=? AND uid=? AND seat=?",
          room,
          uid,
          b.seat,
        ).run();
      else
        q(
          "INSERT OR REPLACE INTO applause VALUES(?,?,?,?)",
          uid,
          room,
          b.seat,
          b.kind,
        ).run();
    } else {
      if (
        !q(
          "SELECT 1 FROM seats WHERE room=? AND uid=? AND done=1",
          room,
          uid,
        ).first()
      )
        throw new Problem("Members only.", 403);
      q("INSERT OR IGNORE INTO encore VALUES(?,?)", room, uid).run();
      if (
        q("SELECT count(*) n FROM encore WHERE room=?", room).first<{
          n: number;
        }>()?.n === 4 &&
        !q("SELECT 1 FROM reunions WHERE original=?", room).first()
      ) {
        return perform(
          db,
          uid,
          { action: "private", original: room, proof: reunionKey },
          now,
        );
      }
    }
    return { saved: true };
  }
  if (action === "ack") {
    await q(
      "UPDATE artists SET acknowledged=1 WHERE room=? AND seat=(SELECT seat FROM seats WHERE uid=? AND room=?) AND EXISTS(SELECT 1 FROM releases WHERE room=? AND place IS NOT NULL)",
      room,
      uid,
      room,
      room,
    ).run();
    return { acknowledged: true };
  }
  if (action === "vote") {
    const { voting: day, acceptingVotes } = dates(now);
    if (!acceptingVotes)
      throw new Problem("Voting opens one hour after the theme changes.", 403);
    if (typeof b.on !== "boolean") throw new Problem("Choose a vote.", 400);
    const valid = `EXISTS(SELECT 1 FROM releases r WHERE r.room=? AND r.day=? AND r.closed=0 AND ${publicTrack}
      AND NOT EXISTS(SELECT 1 FROM seats WHERE room=r.room AND uid=?)
      AND NOT EXISTS(SELECT 1 FROM blocks WHERE uid=?)
      AND NOT EXISTS(SELECT 1 FROM contest_dates cd WHERE cd.room=r.room AND cd.late=1))`;
    const args = [room, day, uid, uid];
    const [check] = db.batch([
      q("SELECT 1 WHERE " + valid, ...args),
      q(
        b.on
          ? "INSERT OR IGNORE INTO hearts SELECT ?,? WHERE " + valid
          : "DELETE FROM hearts WHERE room=? AND uid=? AND " + valid,
        room,
        uid,
        ...args,
      ),
    ]);
    if (!check.results.length)
      throw new Problem("Voting is closed or you played on this song.", 403);
    return { liked: b.on };
  }
  if (action === "match" || action === "private") {
    const priv = action === "private";
    const newRoom = crypto.randomUUID();
    const lease = crypto.randomUUID();
    // SQLite serializes the batch. Re-check availability inside the write so
    // simultaneous requests cannot reserve the same turn.
    const result = await db.batch<{ room: string }>([
      q("DELETE FROM seats WHERE done=0 AND until<=?", now),
      q(
        `WITH target(id) AS (
        SELECT coalesce((SELECT room FROM seats WHERE ?=0 AND pool=1 AND room<>? AND room NOT IN (SELECT room FROM hidden) GROUP BY room
          HAVING count(*)<4 AND (?=0 OR count(*)=3) AND min(done)=1 AND max(uid=?)=0
          ORDER BY count(*) DESC,max(since),room LIMIT 1),?)
        ), roles(n) AS (VALUES(0),(1),(2),(3))
        INSERT INTO seats(room,seat,uid,pool,since,until,lease,part)
        SELECT id,n,?,?,?, ?,?,json_object('notes',json_array(),'preset',CASE WHEN n=0 THEN 3 ELSE 0 END) FROM target CROSS JOIN roles
        WHERE id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM seats WHERE room=id AND (done=0 OR seat=n))
        AND (?=1 OR NOT EXISTS (SELECT 1 FROM seats WHERE uid=? AND done=0 AND pool=1 AND room NOT IN (SELECT room FROM hidden)))
        ORDER BY random() LIMIT 1`,
        +priv,
        typeof b.excludeRoom === "string" ? b.excludeRoom : "",
        +(b.rescue === true),
        uid,
        b.rescue === true && !priv ? null : newRoom,
        uid,
        +!priv,
        now,
        now + lifetime,
        lease,
        +priv,
        uid,
      ),
      // Only the brand new room can match this UUID. Pick genre first
      // so styles with longer tempo lists have the same probability.
      q(
        `WITH choice AS MATERIALIZED (
           SELECT name,bpms FROM band_genres ORDER BY random() LIMIT 1
         )
         INSERT INTO band_styles(room,genre,bpm)
         SELECT ?,choice.name,t.value FROM choice,json_each(choice.bpms) t
         WHERE EXISTS(SELECT 1 FROM seats WHERE room=?)
         ORDER BY random() LIMIT 1`,
        newRoom,
        newRoom,
      ),
      // Freeze all four voices now. Replacement players inherit the same sound.
      q(
        `INSERT INTO band_settings(room,theme,sounds)
         SELECT style.room,?,json_array(
           (SELECT value FROM json_each(pool.data,'$[0]') ORDER BY random() LIMIT 1),
           (SELECT value FROM json_each(pool.data,'$[1]') ORDER BY random() LIMIT 1),
           (SELECT value FROM json_each(pool.data,'$[2]') ORDER BY random() LIMIT 1),
           (SELECT value FROM json_each(pool.data,'$[3]') ORDER BY random() LIMIT 1))
         FROM band_styles style JOIN (
           SELECT g.name,coalesce(s.pools,?) AS data FROM band_genres g LEFT JOIN genre_sounds s ON g.name=s.genre
         ) pool ON pool.name=style.genre WHERE style.room=?`,
        themeAt(now),
        JSON.stringify(defaultSounds("")),
        newRoom,
      ),
      q(
        `UPDATE seats SET part=json_set(part,'$.preset',json_extract(settings.sounds,'$[' || seats.seat || ']'))
         FROM band_settings settings WHERE seats.room=settings.room AND seats.lease=?`,
        lease,
      ),
      ...(!priv
        ? [
            q(
              "INSERT INTO public_starts SELECT room,? FROM band_settings WHERE room=?",
              dayKey(now),
              newRoom,
            ),
            q(
              "INSERT OR IGNORE INTO releases(room) SELECT room FROM band_settings WHERE room=?",
              newRoom,
            ),
          ]
        : []),
      ...(b.rescue === true && !priv
        ? [
            q(
              "INSERT OR REPLACE INTO saves23 SELECT room,seat,lease FROM seats WHERE lease=?",
              lease,
            ),
          ]
        : []),
      ...(b.proof === reunionKey
        ? [q("INSERT INTO reunions VALUES(?,?)", b.original, newRoom)]
        : []),
      ...(priv
        ? [
            q("DELETE FROM releases WHERE room=?", newRoom),
            q(
              "INSERT INTO invites VALUES(?,?,NULL)",
              newRoom,
              crypto.randomUUID(),
            ),
            q("SELECT room FROM seats WHERE room=?", newRoom),
          ]
        : [
            q(
              "SELECT room FROM seats WHERE uid=? AND pool=1 AND done=0 AND room NOT IN (SELECT room FROM hidden) ORDER BY since LIMIT 1",
              uid,
            ),
          ]),
    ]);
    room = result[result.length - 1].results[0]?.room;
    if (!room)
      throw new Problem(
        b.rescue
          ? "No open final turns right now."
          : "No turn available. Try again.",
      );
  } else if (["save", "submit", "leave", "renew"].includes(action)) {
    const seat = await q(
      "SELECT * FROM seats WHERE room=? AND uid=?",
      room,
      uid,
    ).first<Row>();
    if (!seat || seat.lease !== b.lease || (!seat.done && seat.until <= now))
      throw new Problem("Your turn has expired.", 410);
    if (seat.done)
      throw new Problem("Seat expired or already locked. Reopen My bands.");
    const guard = " WHERE room=? AND uid=? AND lease=? AND done=0 AND until>?";
    const args = [room, uid, b.lease, now];
    if (action === "leave") {
      if (
        !Number.isSafeInteger(b.rev) ||
        !q("DELETE FROM seats" + guard + " AND rev=?", ...args, b.rev).run()
          .meta.changes
      )
        throw new Problem("Track changed in another tab. Reopen My bands.");
      return { left: true };
    }
    // If a pre-upgrade band had multiple unexpired drafts, queue them by arrival.
    const first = await q(
      "SELECT seat FROM seats WHERE room=? AND done=0 AND until>? ORDER BY since,seat LIMIT 1",
      room,
      now,
    ).first<Row>();
    if (first?.seat !== seat.seat)
      throw new Problem("Another player has the current turn.");
    if (action === "renew") {
      if (
        !q(
          "UPDATE seats SET until=max(until,?)" + guard + " AND rev=?",
          now + lifetime,
          ...args,
          seat.rev,
        ).run().meta.changes
      )
        throw new Problem("Turn changed. Refresh the band.");
    } else {
      if (!Number.isSafeInteger(b.rev) || b.rev !== seat.rev)
        throw new Problem("Track changed in another tab. Reopen My bands.");
      if (
        q("SELECT 1 FROM band_settings WHERE room=?", room).first() &&
        b.part?.preset !== JSON.parse(seat.part).preset
      )
        throw new Problem("Use the sound assigned to your part.", 400);
      const part = validate(
        b.part,
        seat.seat,
        action === "submit",
        q("SELECT 1 FROM eight_bar_rooms WHERE room=?", room).first() ? 8 : 4,
      );
      const clean = (v: unknown, max: number, fallback: string) => {
        if (v === undefined || v === "") return fallback;
        if (
          typeof v !== "string" ||
          !v.trim() ||
          unsuitable(v) ||
          v.length > max ||
          /[\x00-\x1f\x7f@<>\u202a-\u202e\u2066-\u2069]/.test(v)
        )
          throw new Problem(
            "Use a friendly name without links, email addresses or repeated text.",
            400,
          );
        return v.trim();
      };
      const statements = [
        q(
          "UPDATE seats SET part=?,rev=rev+1,until=?,since=CASE WHEN ? THEN max(?,coalesce((SELECT max(since)+1 FROM seats WHERE room=? AND done=1),0)) ELSE since END,done=?" +
            guard +
            " AND rev=? RETURNING seat",
          part,
          now + lifetime,
          +(action === "submit"),
          now,
          room,
          +(action === "submit"),
          ...args,
          b.rev ?? -1,
        ),
      ];
      if (action === "submit") {
        const handle =
          b.credit === true && seat.pool
            ? q("SELECT handle FROM profiles WHERE uid=?", uid).first<{
                handle: string;
              }>()?.handle
            : null;
        if (b.credit === true && seat.pool && !handle)
          throw new Problem("Set up your public profile first.", 400);
        const start = q(
          "SELECT themeDay FROM public_starts WHERE room=?",
          room,
        ).first<{ themeDay: string }>();
        const window = entryWindow(start?.themeDay, now);
        const title = clean(b.title, 64, "Track " + room.slice(0, 6));
        if (!seat.pool) {
          statements.push(
            q(
              "INSERT INTO artists(room,seat,alias) SELECT ?,?,? WHERE changes()=1 AND EXISTS(SELECT 1 FROM invites WHERE room=?)",
              room,
              seat.seat,
              clean(b.alias, 28, "Anonymous"),
              room,
            ),
            q(
              "UPDATE invites SET title=? WHERE room=? AND changes()=1 AND (SELECT count(*) FROM seats WHERE room=? AND done=1)=4",
              title,
              room,
              room,
            ),
          );
        } else {
          statements.push(
            q(
              // Only recover rooms with explicit evidence of public participation.
              `INSERT OR IGNORE INTO releases(room)
               SELECT room FROM band_settings WHERE room=?
               AND (room IN (SELECT room FROM public_starts) OR room IN (SELECT room FROM artists))
               AND room NOT IN (SELECT room FROM invites) AND room NOT IN (SELECT room FROM hidden)`,
              room,
            ),
            q(
              `INSERT INTO artists(room,seat,alias) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM releases WHERE room=?)`,
              room,
              seat.seat,
              handle ? "@" + handle : clean(b.alias, 28, "Anonymous"),
              room,
            ),
            q(
              `UPDATE releases SET title=?,day=?,closed=? WHERE room=? AND day IS NULL
              AND (SELECT count(*) FROM seats WHERE room=? AND done=1 AND pool=1)=4
              AND EXISTS(SELECT 1 FROM seats WHERE room=? AND seat=? AND lease=? AND rev=? AND done=1)
              AND NOT EXISTS(SELECT 1 FROM invites WHERE room=?)`,
              title,
              window.day,
              window.late,
              room,
              room,
              room,
              seat.seat,
              b.lease,
              Number(b.rev) + 1,
              room,
            ),
          );
          statements.push(
            q(
              `INSERT OR IGNORE INTO contest_dates(room,finishedDay,late)
            SELECT room,?,? FROM releases WHERE room=? AND day IS NOT NULL`,
              window.finishedDay,
              window.late,
              room,
            ),
          );
          if (handle)
            statements.push(
              q(
                "INSERT INTO links SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM artists WHERE room=? AND seat=? AND alias=?) AND EXISTS(SELECT 1 FROM seats WHERE room=? AND seat=? AND lease=? AND rev=? AND done=1)",
                room,
                seat.seat,
                dates(now).date,
                room,
                seat.seat,
                "@" + handle,
                room,
                seat.seat,
                b.lease,
                Number(b.rev) + 1,
              ),
            );
        }
      }
      const handoff = action === "submit" ? encodeHint(b.hint) : null;
      if (handoff !== null)
        statements.push(
          q(
            "INSERT OR REPLACE INTO directions SELECT room,seat,? FROM seats WHERE room=? AND seat=? AND lease=? AND rev=? AND done=1",
            handoff,
            room,
            seat.seat,
            b.lease,
            Number(b.rev) + 1,
          ),
        );
      if (
        action === "save" &&
        typeof b.nonce === "string" &&
        b.nonce.length <= 64
      )
        statements.push(
          q(
            "INSERT OR REPLACE INTO draft_receipts VALUES(?,?,?)",
            b.lease,
            b.rev + 1,
            b.nonce,
          ),
        );
      else
        statements.push(q("DELETE FROM draft_receipts WHERE lease=?", b.lease));
      // Fail inside BEGIN IMMEDIATE, before credits, hints or the release can change.
      const [write, ...effects] = statements;
      db.batch([
        {
          all() {
            const result = write.all();
            if (!result.results.length)
              throw new Problem(
                "Track changed in another tab. Reopen My bands.",
              );
            return result;
          },
        },
        ...effects,
      ]);
    }
  } else if (action !== "read") throw new Problem("Unknown request.", 400);
  const { results } = await q(
    "SELECT * FROM seats WHERE room=? AND " +
      live +
      " ORDER BY done DESC,since,seat",
    room,
    now,
  ).all<Row>();
  if (
    action === "read" &&
    typeof b.lease === "string" &&
    !results.some((r) => r.uid === uid && r.lease === b.lease)
  )
    throw new Problem("Your turn has expired.", 410);
  if (!results.length) throw new Problem("This band has expired.", 404);
  const mine = results.find((r) => r.uid === uid);
  const finished = results.filter((r) => r.done).length;
  if (!mine && (finished !== 4 || !results[0].pool))
    throw new Problem("This song is unfinished or your turn expired.", 403);
  const waiting =
    !!mine && !mine.done && results.find((r) => !r.done)?.uid !== uid;
  // Never send future parts (even muted), other drafts or another player's identity.
  const visible = results.filter(
    (r) =>
      finished === 4 ||
      r === mine ||
      (r.done && mine && (!mine.done || r.since < mine.since)),
  );

  const settings = q(
    "SELECT theme,sounds FROM band_settings WHERE room=?",
    room,
  ).first<{ theme: string; sounds: string }>();
  const style = q(
    "SELECT genre,bpm FROM band_styles WHERE room=?",
    room,
  ).first<{ genre: string; bpm: number }>();
  const release = q("SELECT title,day FROM releases WHERE room=?", room).first<{
    title: string | null;
    day: string | null;
  }>();
  return {
    invite:
      mine && !mine.pool
        ? q("SELECT token FROM invites WHERE room=?", room).first<{
            token: string;
          }>()?.token
        : undefined,
    hint:
      mine && !mine.done
        ? decodeHint(q(
            "SELECT d.hint FROM seats s LEFT JOIN directions d USING(room,seat) WHERE s.room=? AND s.done=1 ORDER BY s.since DESC LIMIT 1",
            room,
          ).first<{ hint: number | string }>()?.hint)
        : undefined,
    competition: !!release,
    cutoffPassed:
      !!release &&
      !release.day &&
      !!q(
        "SELECT 1 FROM public_starts WHERE room=? AND themeDay<?",
        room,
        dayKey(now - grace),
      ).first(),
    title: release
      ? release.title
      : q("SELECT title FROM invites WHERE room=?", room).first<{
          title: string;
        }>()?.title,
    day: release?.day,
    credits: q(
      `SELECT a.seat,coalesce('@'||p.handle,a.alias) alias,p.avatar,p.handle
 FROM artists a JOIN seats s USING(room,seat)
 LEFT JOIN links l ON l.room=a.room AND l.seat=a.seat AND s.pool=1
 LEFT JOIN profiles p ON p.uid=s.uid AND l.room IS NOT NULL
 WHERE a.room=? AND s.done=1 ORDER BY a.seat`,
      room,
    )
      .all<{
        seat: number;
        alias: string;
        avatar: number | null;
        handle: string | null;
      }>()
      .results.filter((c) => visible.some((r) => r.seat === c.seat)),
    room,
    bars: q("SELECT 1 FROM eight_bar_rooms WHERE room=?", room).first() ? 8 : 4,
    theme: settings?.theme ?? null,
    sounds: settings ? JSON.parse(settings.sounds) : null,
    genre: style?.genre ?? "Freestyle",
    bpm: style?.bpm ?? 120,
    pool: !!results[0].pool,
    finished,
    mine: mine?.seat ?? -1,
    lease: mine?.lease,
    serverNow: now,
    expiresAt: mine && !mine.done && !waiting ? mine.until : null,
    receipt:
      mine && !mine.done
        ? q(
            "SELECT nonce FROM draft_receipts WHERE lease=? AND rev=?",
            mine.lease,
            mine.rev,
          ).first<{ nonce: string }>()?.nonce
        : undefined,
    rev: mine?.rev,
    locked: !mine || !!mine.done || waiting,
    waiting,
    composing: results.some((r) => !r.done),
    parts: visible.map((r) => ({
      seat: r.seat,
      done: !!r.done,
      ...JSON.parse(r.part),
    })),
  };
}
