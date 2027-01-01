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
      `SELECT r.room,r.title,r.day,r.place,l.submitted,a.seat,g.genre,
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
  const days = new Set(
    sql
      .prepare(
        "SELECT submitted FROM links JOIN seats USING(room,seat) WHERE uid=? AND room NOT IN (SELECT room FROM hidden)",
      )
      .all(profile.uid)
      .map((r) => r.submitted),
  );
  let streak = 0,
    base = Date.parse(days.has(day.date) ? day.date : day.voting);
  while (
    days.has(new Date(base - streak * 86400000).toISOString().slice(0, 10))
  )
    streak++;
  let longest = 0,
    run = 0,
    last = 0;
  for (const stamp of [...days]
    .map((d) => Date.parse(String(d)))
    .sort((a, b) => a - b)) {
    run = stamp - last === 86400000 ? run + 1 : 1;
    longest = Math.max(longest, run);
    last = stamp;
  }
  const { uid: id, ...artist } = profile;
  return reply({
    artist,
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
  const { handle, bio, avatar } = (await req.json().catch(() => null)) ?? {};
  if (
    typeof handle !== "string" ||
    !/^[a-zA-Z0-9_]{3,22}$/.test(handle) ||
    typeof bio !== "string" ||
    bio.length > 160 ||
    !Number.isInteger(avatar) ||
    avatar < 0 ||
    avatar >= 24
  )
    return reply(
      { error: "Use 3–22 letters, numbers or underscores and a short bio." },
      400,
    );
  try {
    db.batch([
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
    ]);
  } catch (e) {
    if (String(e).includes("UNIQUE"))
      return reply({ error: "That username is taken." }, 409);
    throw e;
  }
  return reply({ saved: true });
}
