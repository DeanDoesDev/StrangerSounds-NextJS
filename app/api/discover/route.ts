import { auth } from "../../../lib/auth";
import { db } from "../../../lib/db";
import { ensureStyles } from "../../../db/bands";
import { catalog } from "../../../lib/contest.mjs";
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
    const record = q(
      `SELECT g.bpm FROM releases r JOIN band_styles g USING(room) WHERE r.room=? AND r.day IS NOT NULL AND r.room NOT IN (SELECT room FROM hidden)`,
      room,
    ).first<{ bpm: number }>();
    if (!record) return reply({ error: "Song unavailable." }, 404);
    const rows = q(
      "SELECT part FROM seats WHERE room=? AND done=1 ORDER BY seat",
      room,
    ).all<{ part: string }>().results;
    if (rows.length !== 4) return reply({ error: "Song unavailable." }, 404);
    return reply({ ...record, parts: rows.map((x) => JSON.parse(x.part)) });
  }
  const session = await auth.api.getSession({ headers: request.headers });
  return reply({
    ...catalog(q, session?.user.id ?? null, params.get("day"), Date.now()),
    member: !!session,
  });
}
