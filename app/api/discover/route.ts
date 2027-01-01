import { auth } from "../../../lib/auth";
import { db } from "../../../lib/db";
import { ensureStyles } from "../../../db/bands";
import { catalog, settle, dates } from "../../../lib/contest.mjs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const room = params.get("room");
  const q = (s: string, ...args: unknown[]) => db.prepare(s).bind(...args);
  const reply = (body: unknown, status = 200) =>
    Response.json(body, {
      status,
      headers: { "Cache-Control": "private,no-store" },
    });
  ensureStyles(db);
  if (room) {
    settle(q, dates(Date.now()).voting);
    const record = q(
      `SELECT r.title,r.room,r.day,r.place,g.bpm,g.genre,s.theme FROM releases r JOIN band_styles g USING(room) JOIN band_settings s USING(room) WHERE r.room=? AND r.day IS NOT NULL AND r.room NOT IN (SELECT room FROM hidden)`,
      room,
    ).first<{ bpm: number }>();
    if (!record) return reply({ error: "Song unavailable." }, 404);
    const rows = q(
      "SELECT part FROM seats WHERE room=? AND done=1 ORDER BY seat",
      room,
    ).all<{ part: string }>().results;
    if (rows.length !== 4) return reply({ error: "Song unavailable." }, 404);
    const credits = q(
      "SELECT a.seat,a.alias,p.handle FROM artists a LEFT JOIN links l USING(room,seat) LEFT JOIN seats s ON s.room=l.room AND s.seat=l.seat LEFT JOIN profiles p ON p.uid=s.uid WHERE a.room=? ORDER BY a.seat",
      room,
    ).all().results;
    return reply({
      ...record,
      order: q("SELECT seat FROM seats WHERE room=? ORDER BY since,seat", room)
        .all<{ seat: number }>()
        .results.map((r) => r.seat),
      voting: (record as any).day === dates(Date.now()).voting,
      liked: !!q(
        "SELECT 1 FROM hearts WHERE room=? AND uid=?",
        room,
        (await auth.api.getSession({ headers: request.headers }))?.user.id ??
          null,
      ).first(),
      credits,
      parts: rows.map((x) => JSON.parse(x.part)),
    });
  }
  const session = await auth.api.getSession({ headers: request.headers });
  return reply({
    ...catalog(q, session?.user.id ?? null, params.get("day"), Date.now()),
    member: !!session,
  });
}
