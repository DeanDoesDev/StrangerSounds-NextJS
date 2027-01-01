import { auth } from "../../../lib/auth";
import { db } from "../../../lib/db";
import { ensureStyles } from "../../../db/bands";
import { after } from "next/server";
import { mailEnabled, albumMail } from "../../../lib/mail";
import {
  catalog,
  settle,
  dates,
  publicTrack,
  creditList,
} from "../../../lib/contest.mjs";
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
  if (mailEnabled) after(() => albumMail());
  if (room) {
    const phase = dates(Date.now());
    settle(q, phase.voting);
    const record = q(
      `SELECT r.title,r.room,r.day,r.place,r.closed,${creditList} credits,g.bpm,g.genre,s.theme FROM releases r JOIN band_styles g USING(room) JOIN band_settings s USING(room) WHERE r.room=? AND ${publicTrack}`,
      room,
    ).first<{ bpm: number; day: string; closed: number; credits: string }>();
    if (!record) return reply({ error: "Song unavailable." }, 404);
    const rows = q(
      "SELECT part FROM seats WHERE room=? AND done=1 ORDER BY seat",
      room,
    ).all<{ part: string }>().results;
    if (rows.length !== 4) return reply({ error: "Song unavailable." }, 404);
    const credits = JSON.parse(record.credits);
    return reply({
      ...record,
      bars: q("SELECT 1 FROM eight_bar_rooms WHERE room=?", room).first()
        ? 8
        : 4,
      order: q("SELECT seat FROM seats WHERE room=? ORDER BY since,seat", room)
        .all<{ seat: number }>()
        .results.map((r) => r.seat),
      voting:
        phase.acceptingVotes && !record.closed && record.day === phase.voting,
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
  const day = params.get("day");
  if (day && !["today", "vote", "album"].includes(day)) {
    const key = day.replace(/^theme-/, "");
    const stamp = Date.parse(key + "T12:00:00Z");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(key) ||
      !Number.isFinite(stamp) ||
      new Date(stamp).toISOString().slice(0, 10) !== key
    )
      return reply({ error: "Invalid collection date." }, 400);
  }
  return reply({
    ...catalog(
      q,
      session?.user.id ?? null,
      day === "vote" ? null : day,
      Date.now(),
    ),
    member: !!session,
  });
}
