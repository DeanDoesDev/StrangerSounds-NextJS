import { unsuitable } from "../../../lib/publicText.mjs";
import { artistProgress } from "../../../lib/progress.mjs";
import { auth } from "../../../lib/auth";
import { sql, db } from "../../../lib/db";
import { ensureStyles } from "../../../db/bands";
import { dates, settle } from "../../../lib/contest.mjs";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function GET(req: Request) {
  ensureStyles(db);
  const session = await auth.api.getSession({ headers: req.headers });
  const uid = session?.user.id,
    handle = new URL(req.url).searchParams.get("name");
  if (!handle && !uid) return reply({ error: "Sign in" }, 401);
  const profile = sql
    .prepare(
      "SELECT uid,handle,bio,avatar FROM profiles WHERE " +
        (handle ? "handle=?" : "uid=?") +
        " AND uid NOT IN (SELECT uid FROM blocks)",
    )
    .get(handle || uid!) as
    { uid: string; handle: string; bio: string; avatar: number } | undefined;
  if (!profile)
    return handle
      ? reply({ error: "Artist unavailable." }, 404)
      : reply({ create: true });
  const day = dates(Date.now());
  settle(
    (s: string, ...args: unknown[]) => db.prepare(s).bind(...args),
    day.voting,
  );
  const songs = sql
    .prepare(
      `SELECT r.room,r.title,r.day,r.place,l.submitted,a.seat,g.genre,json_extract(a.part,'$.preset') preset,
 (SELECT count(*) FROM applause x WHERE x.room=a.room AND x.seat=a.seat) cheers,
 EXISTS(SELECT 1 FROM saves23 t WHERE t.room=a.room AND t.seat=a.seat AND t.lease=a.lease) rescue,
 coalesce(r.score,(SELECT count(*) FROM hearts WHERE room=r.room)) votes
 FROM seats a JOIN links l USING(room,seat) JOIN releases r USING(room) JOIN band_styles g USING(room)
 WHERE a.uid=? AND r.day IS NOT NULL AND r.room NOT IN (SELECT room FROM hidden) ORDER BY r.day DESC`,
    )
    .all(profile.uid) as {
    room: string;
    title: string;
    day: string;
    place: number;
    submitted: string;
    seat: number;
    genre: string;
    votes: number;
  }[];
  const { showStreak, streak, longest, ...progress } = artistProgress(
    sql,
    profile.uid,
    day,
    uid === profile.uid,
  );
  const { uid: id, ...artist } = profile;
  const look = sql.prepare("SELECT look,shelf FROM look23 WHERE uid=?").get(id);
  const records =
    look?.shelf || uid === id
      ? sql
          .prepare(
            "SELECT r.title,r.room FROM favorites f JOIN releases r USING(room) WHERE f.uid=? AND r.day IS NOT NULL AND f.room NOT IN (SELECT room FROM hidden) ORDER BY f.created DESC",
          )
          .all(id)
      : [];
  const people = sql
    .prepare(
      `SELECT p.handle,count(*) n FROM seats a JOIN links l USING(room,seat) JOIN releases r USING(room) JOIN seats b ON b.room=a.room AND b.uid<>a.uid LEFT JOIN links bl ON bl.room=b.room AND bl.seat=b.seat LEFT JOIN profiles p ON p.uid=b.uid AND bl.room IS NOT NULL WHERE a.uid=? AND r.day IS NOT NULL AND r.room NOT IN (SELECT room FROM hidden) GROUP BY b.uid,p.handle ORDER BY n DESC`,
    )
    .all(id);
  const partners = people.filter((p) => p.handle).slice(0, 5);
  const counts = sql
    .prepare(
      `SELECT count(distinct b.uid) n,count(*) total FROM seats a JOIN links l USING(room,seat) JOIN releases r USING(room) JOIN seats b ON b.room=a.room AND b.uid<>a.uid WHERE a.uid=? AND r.day IS NOT NULL AND r.room NOT IN (SELECT room FROM hidden)`,
    )
    .get(id);
  const unique = Number(counts?.n),
    repeat = Number(counts?.total) > unique;
  const combos = sql
    .prepare(
      `SELECT r.room,r.title,r.score,bs.sounds FROM releases r JOIN seats a USING(room) JOIN links l USING(room,seat) JOIN band_settings bs USING(room) WHERE a.uid=? AND r.closed=1 AND r.score IS NOT NULL AND r.room NOT IN (SELECT room FROM hidden) ORDER BY r.score DESC LIMIT 1`,
    )
    .get(id);
  const solo =
    uid === id &&
    !!sql
      .prepare("SELECT 1 FROM sqlite_master WHERE name='solo_songs'")
      .get() &&
    !!sql
      .prepare(
        "SELECT 1 FROM solo_songs WHERE owner=? AND NOT EXISTS(SELECT 1 FROM json_each(project,'$.tracks') WHERE json_array_length(value,'$.notes')=0)",
      )
      .get(id);
  return reply({
    progress,
    artist: {
      ...artist,
      showStreak,
      look: look?.look || 0,
      shelf: !!look?.shelf,
    },
    records,
    partners,
    combos,
    solo,
    unique,
    repeat,
    genreCount: sql.prepare("SELECT count(*) n FROM band_genres").get()?.n,
    longest,
    own: uid === id,
    streak,
    songs: songs.map((s) => ({
      ...s,
      votes: s.day < day.voting ? s.votes : null,
    })),
  });
}
export async function POST(req: Request) {
  if (
    req.headers.get("origin") !==
      new URL(process.env.BETTER_AUTH_URL!).origin ||
    req.headers.get("content-type") !== "application/json"
  )
    return reply({ error: "Use the studio." }, 403);
  const uid = (await auth.api.getSession({ headers: req.headers }))?.user.id;
  if (!uid || sql.prepare("SELECT 1 FROM blocks WHERE uid=?").get(uid))
    return reply({ error: "Account unavailable." }, 403);
  ensureStyles(db);
  const {
    handle,
    bio,
    avatar,
    look = 0,
    shelf = false,
    showStreak,
  } = (await req.json().catch(() => null)) ?? {};
  if (
    (showStreak !== undefined && typeof showStreak !== "boolean") ||
    typeof handle !== "string" ||
    !/^[a-zA-Z0-9_]{3,22}$/.test(handle) ||
    typeof bio !== "string" ||
    unsuitable(handle) ||
    unsuitable(bio) ||
    bio.length > 160 ||
    !Number.isInteger(avatar) ||
    avatar < 0 ||
    avatar >= 24
  )
    return reply(
      {
        error:
          "Use 3–22 letters, numbers or underscores and a friendly bio without links.",
      },
      400,
    );
  const count = Number(
    sql
      .prepare(
        "SELECT count(*) n FROM seats JOIN links USING(room,seat) JOIN releases USING(room) WHERE uid=? AND day IS NOT NULL AND room NOT IN (SELECT room FROM hidden)",
      )
      .get(uid)?.n,
  );
  if (
    !Number.isInteger(look) ||
    look < 0 ||
    look > 3 ||
    count < [0, 1, 5, 10][look]
  )
    return reply({ error: "Unlock this style by finishing more songs." }, 400);
  try {
    db.batch([
      db
        .prepare("INSERT OR REPLACE INTO look23 VALUES(?,?,?)")
        .bind(uid, look, +(shelf === true)),
      db
        .prepare(
          "INSERT INTO profiles VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET handle=excluded.handle,bio=excluded.bio,avatar=excluded.avatar",
        )
        .bind(uid, handle, bio.trim(), avatar),
      db
        .prepare(
          "UPDATE artists SET alias=? WHERE (room,seat) IN (SELECT room,seat FROM links JOIN seats USING(room,seat) WHERE uid=?)",
        )
        .bind("@" + handle, uid),
      ...(showStreak === undefined
        ? []
        : [
            db
              .prepare("UPDATE artist_membership SET showStreak=? WHERE uid=?")
              .bind(+showStreak, uid),
          ]),
    ]);
  } catch (e) {
    if (String(e).includes("UNIQUE"))
      return reply({ error: "That username is taken." }, 409);
    throw e;
  }
  return reply({ saved: true });
}
