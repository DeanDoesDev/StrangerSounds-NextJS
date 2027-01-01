import { auth } from "../../../lib/auth";
import { db, sql } from "../../../lib/db";
import { ensureStyles } from "../../../db/bands";
import { dates, settle, publicTrack } from "../../../lib/contest.mjs";
import { mailEnabled } from "../../../lib/mail";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  ensureStyles(db);
  const day = dates(Date.now()),
    q = (s: string, ...args: unknown[]) => db.prepare(s).bind(...args);
  settle(q, day.voting);
  const user = (await auth.api.getSession({ headers: req.headers }))?.user;
  const uid = user?.id ?? null;
  const room = new URL(req.url).searchParams.get("room");
  const reply = (d: unknown) =>
    Response.json(d, { headers: { "Cache-Control": "private,no-store" } });
  if (room) {
    const mine = sql
      .prepare("SELECT seat FROM seats WHERE room=? AND uid=?")
      .get(room, uid)?.seat;
    const record = sql
      .prepare(
        `SELECT r.day,r.closed, EXISTS(SELECT 1 FROM hearts WHERE room=r.room AND uid=?) liked FROM releases r WHERE r.room=? AND ${publicTrack}`,
      )
      .get(uid, room);
    if (!record) return reply({ unavailable: true });
    return reply({
      voting: day.acceptingVotes && record.day === day.voting && !record.closed,
      liked: !!record.liked,
      refreshIn: (day.acceptingVotes ? day.until : day.opens) - day.now,
      member: !!uid,
      mine: mine ?? -1,
      saved: !!sql
        .prepare("SELECT 1 FROM favorites WHERE uid=? AND room=?")
        .get(uid, room),
      votes: sql
        .prepare(
          "SELECT seat,kind,count(*) total,max(uid=?) selected FROM applause WHERE room=? GROUP BY seat,kind",
        )
        .all(uid, room),
      request:
        mine === undefined
          ? null
          : sql
              .prepare(
                "SELECT count(*) total,max(uid=?) voted FROM encore WHERE room=?",
              )
              .get(uid, room),
    });
  }
  const stats = sql
    .prepare(
      `WITH slots AS (SELECT room,sum(done) n,sum(done=0 AND until>?) live,max(uid=?) mine FROM seats WHERE pool=1 AND room NOT IN (SELECT room FROM hidden) GROUP BY room)
 SELECT count(*) FILTER(WHERE n=3 AND live=0 AND mine=0) rescue,count(*) FILTER(WHERE n BETWEEN 1 AND 3 AND live=0) waiting,count(*) FILTER(WHERE live>0) composing FROM slots`,
    )
    .get(Date.now(), uid);
  const tracks = sql
    .prepare(
      `SELECT r.room,r.title,r.day,r.place,r.score,g.genre,s.theme,
 EXISTS(SELECT 1 FROM favorites f WHERE f.room=r.room AND f.uid=?) saved,
 EXISTS(SELECT 1 FROM seats x WHERE x.room=r.room AND x.uid=?) mine,
 EXISTS(SELECT 1 FROM hearts WHERE room=r.room AND uid=?) liked,
 EXISTS(SELECT 1 FROM seats a JOIN seats b ON a.room=b.room JOIN seats other ON other.uid=b.uid JOIN links l ON l.room=other.room AND l.seat=other.seat WHERE a.uid=? AND a.uid<>b.uid AND a.done=1 AND b.done=1 AND other.room=r.room AND a.room<>r.room) familiar
 FROM releases r JOIN band_styles g USING(room) JOIN band_settings s USING(room)
 WHERE ${publicTrack} ORDER BY (SELECT max(since) FROM seats WHERE room=r.room) DESC`,
    )
    .all(uid, uid, uid, uid);
  const reunions = uid
    ? sql
        .prepare(
          `SELECT r.title,r.room,i.token,(SELECT count(*) FROM encore WHERE room=r.room) total,EXISTS(SELECT 1 FROM encore WHERE room=r.room AND uid=?) voted
 FROM releases r JOIN seats a USING(room) LEFT JOIN reunions u ON u.original=r.room LEFT JOIN invites i ON i.room=u.newroom
 WHERE a.uid=? AND r.room NOT IN (SELECT room FROM hidden) AND EXISTS(SELECT 1 FROM encore WHERE room=r.room)`,
        )
        .all(uid, uid)
    : [];
  const times = sql
    .prepare(
      "SELECT max(since)-min(since) ms FROM seats WHERE pool=1 AND done=1 AND room NOT IN (SELECT room FROM hidden) GROUP BY room HAVING count(*)=4 ORDER BY ms",
    )
    .all();
  return reply({
    tracks,
    stats,
    reunions,
    member: !!uid,
    voting: day.acceptingVotes ? day.voting : "",
    today: day.date,
    typical: times.length >= 4 ? times[Math.floor(times.length / 2)].ms : 0,
    mail: mailEnabled && user?.emailVerified,
    subscribed: !!sql.prepare("SELECT 1 FROM prize_opt WHERE uid=?").get(uid),
  });
}
