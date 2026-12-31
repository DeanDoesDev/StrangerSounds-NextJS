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
function validate(raw: any, seat: number, final: boolean) {
  const bad = () => {
    throw new Problem("Check your notes and sound preset.", 400);
  };
  if (
    !Number.isInteger(raw?.preset) ||
    raw.preset < 0 ||
    raw.preset > 2 ||
    !Array.isArray(raw.notes) ||
    raw.notes.length > 1408
  )
    bad();
  if (final && !raw.notes.length) throw new Problem("Add a note first.", 400);
  const used = new Set<number>();
  const notes = raw.notes.map((n: any) => {
    if (!n || ![n.pitch, n.step, n.length].every(Number.isInteger)) bad();
    const { pitch, step, length } = n;
    if (
      step < 0 ||
      length < 1 ||
      step + length > 64 ||
      Math.floor(step / 16) !== Math.floor((step + length - 1) / 16) ||
      (seat === 0
        ? pitch < 0 || pitch > 15 || length !== 1
        : pitch < 12 || pitch > 120)
    )
      bad();
    for (let j = step; j < step + length; j++) {
      const id = pitch * 64 + j;
      if (used.has(id)) bad();
      used.add(id);
    }
    return { pitch, step, length };
  });
  return JSON.stringify({ notes, preset: raw.preset });
}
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
  const live = "(done=1 OR until>?)";
  if (action === "history") {
    const r = await q(
      `SELECT NOT EXISTS(SELECT 1 FROM seen WHERE room=a.room AND uid=a.uid) AS unread,max(b.since) AS updated,a.room,a.seat,a.done,a.pool,count(*) AS players,sum(b.done) AS finished
    FROM seats a JOIN seats b ON a.room=b.room WHERE a.uid=? AND a.room NOT IN (SELECT room FROM hidden) AND (a.done=1 OR a.until>?) AND (b.done=1 OR b.until>?)
    GROUP BY a.room ORDER BY max(b.since) DESC,a.room`,
      uid,
      now,
      now,
    ).all();
    return { history: r.results };
  }
  if (
    action !== "match" &&
    (typeof room !== "string" || !/^([a-f0-9-]{36})$/.test(room))
  )
    throw new Problem("Invalid band address.", 400);
  if (action === "match") {
    // SQLite serializes the batch. Re-check availability inside the write so
    // simultaneous requests cannot reserve the same turn.
    const result = await db.batch<{ room: string }>([
      q("DELETE FROM seats WHERE done=0 AND until<=?", now),
      q(
        `WITH target(id) AS (
        SELECT coalesce((SELECT room FROM seats WHERE pool=1 AND room NOT IN (SELECT room FROM hidden) GROUP BY room
          HAVING count(*)<4 AND min(done)=1 AND max(uid=?)=0
          ORDER BY count(*) DESC,min(since),room LIMIT 1),?)
        ), roles(n) AS (VALUES(0),(1),(2),(3))
        INSERT INTO seats(room,seat,uid,pool,since,until,lease)
        SELECT id,n,?,1,?,?,? FROM target CROSS JOIN roles
        WHERE NOT EXISTS (SELECT 1 FROM seats WHERE room=id AND (done=0 OR seat=n))
        AND NOT EXISTS (SELECT 1 FROM seats WHERE uid=? AND done=0 AND pool=1)
        ORDER BY random() LIMIT 1`,
        uid,
        crypto.randomUUID(),
        uid,
        now,
        now + lifetime,
        crypto.randomUUID(),
        uid,
      ),
      q(
        "SELECT room FROM seats WHERE uid=? AND pool=1 AND done=0 ORDER BY since LIMIT 1",
        uid,
      ),
    ]);
    room = result[2].results[0]?.room;
    if (!room) throw new Problem("No turn available. Try again.");
  } else if (["save", "submit", "leave", "renew"].includes(action)) {
    const seat = await q(
      "SELECT * FROM seats WHERE room=? AND uid=?",
      room,
      uid,
    ).first<Row>();
    if (!seat || seat.lease !== b.lease || seat.done || seat.until <= now)
      throw new Problem("Seat expired or already locked. Reopen My bands.");
    const guard = " WHERE room=? AND uid=? AND lease=? AND done=0 AND until>?";
    const args = [room, uid, b.lease, now];
    if (action === "leave") {
      await q("DELETE FROM seats" + guard, ...args).run();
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
    if (action === "renew")
      await q(
        "UPDATE seats SET until=?" + guard,
        now + lifetime,
        ...args,
      ).run();
    else {
      const part = validate(b.part, seat.seat, action === "submit");
      const r = await q(
        "UPDATE seats SET part=?,rev=rev+1,until=?,since=CASE WHEN ? THEN max(?,coalesce((SELECT max(since)+1 FROM seats WHERE room=? AND done=1),0)) ELSE since END,done=?" +
          guard +
          " AND rev=?",
        part,
        now + lifetime,
        +(action === "submit"),
        now,
        room,
        +(action === "submit"),
        ...args,
        b.rev ?? -1,
      ).run();
      if (!r.meta.changes)
        throw new Problem("Track changed in another tab. Reopen My bands.");
    }
  } else if (action !== "read") throw new Problem("Unknown request.", 400);
  const { results } = await q(
    "SELECT * FROM seats WHERE room=? AND " +
      live +
      " ORDER BY done DESC,since,seat",
    room,
    now,
  ).all<Row>();
  if (!results.length) throw new Problem("This band has expired.", 404);
  const mine = results.find((r) => r.uid === uid);
  const finished = results.filter((r) => r.done).length;
  if (!mine && finished !== 4)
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

  return {
    room,
    pool: !!results[0].pool,
    finished,
    mine: mine?.seat ?? -1,
    lease: mine?.lease,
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
