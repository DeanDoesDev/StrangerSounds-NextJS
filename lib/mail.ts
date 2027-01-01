import { sql } from "./db";
export const mailEnabled = Boolean(
  process.env.RESEND_API_KEY &&
  process.env.MAIL_FROM &&
  process.env.SS_TEST_DB !== "1",
);
export async function send(
  to: string,
  subject: string,
  text: string,
  id?: string,
) {
  if (!mailEnabled) return;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
      ...(id ? { "Idempotency-Key": id } : {}),
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [to],
      subject,
      text,
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw Error("Mail delivery failed: " + r.status);
}
export async function announce(room: string, author: string) {
  if (!mailEnabled) return;
  const recipients = sql
    .prepare(
      "SELECT u.email,u.id FROM seats s JOIN user u ON u.id=s.uid JOIN subscriptions a ON a.uid=u.id WHERE s.room=? AND u.emailVerified=1 AND s.uid<>? AND s.uid NOT IN (SELECT uid FROM blocks)",
    )
    .all(room, author);
  const base = new URL(process.env.BETTER_AUTH_URL!).origin;
  for (const r of recipients) {
    try {
      await send(
        String(r.email),
        "Your band finished a song",
        `All four parts are in. Play them in order at ${base}/multiplayer?band=${room}\n\nTo turn off these messages, open My bands and choose Stop completion emails.`,
        room + "-" + r.id,
      );
    } catch {
      console.warn(
        "Could not deliver a song alert. The in-app inbox remains available.",
      );
    }
  }
}

export async function albumMail() {
  if (!mailEnabled) return;
  const rows = sql
    .prepare(
      `SELECT s.uid,r.room,r.day,r.place,u.email FROM releases r JOIN seats s USING(room) JOIN user u ON u.id=s.uid JOIN prize_opt p ON p.uid=s.uid WHERE u.emailVerified=1 AND r.place IS NOT NULL AND r.room NOT IN (SELECT room FROM hidden) AND s.uid NOT IN(SELECT uid FROM blocks) AND NOT EXISTS(SELECT 1 FROM prize_mail m WHERE m.uid=s.uid AND m.room=r.room) ORDER BY r.day DESC LIMIT 10`,
    )
    .all();
  for (const r of rows) {
    const uid = String(r.uid),
      room = String(r.room);
    if (
      !sql
        .prepare("INSERT OR IGNORE INTO prize_mail VALUES(?,?)")
        .run(uid, room).changes
    )
      continue;
    try {
      await send(
        String(r.email),
        "Your song made the StrangerSounds album!",
        `Your band placed #${r.place}. Listen at ${new URL(process.env.BETTER_AUTH_URL!).origin}/listen?id=${room}\nTurn off album alerts in My bands.`,
        "album-" + uid + "-" + room,
      );
    } catch {
      sql
        .prepare("DELETE FROM prize_mail WHERE uid=? AND room=?")
        .run(uid, room);
    }
  }
}
