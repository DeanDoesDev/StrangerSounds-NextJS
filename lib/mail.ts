import { notifyCompletion, notifyAlbums } from "./completion.mjs";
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
  await notifyCompletion(
    sql,
    room,
    author,
    new URL(process.env.BETTER_AUTH_URL!).origin,
    send,
  );
}

export async function albumMail() {
  if (!mailEnabled) return;
  await notifyAlbums(sql, new URL(process.env.BETTER_AUTH_URL!).origin, send);
}
