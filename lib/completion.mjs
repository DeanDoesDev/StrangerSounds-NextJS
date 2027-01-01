// Separate recipient selection and provider calls so tests never send real mail.
export async function notifyCompletion(sql, room, author, base, send) {
  const recipients = sql
    .prepare(
      `
    SELECT u.email,u.id FROM seats s JOIN user u ON u.id=s.uid
    JOIN subscriptions a ON a.uid=u.id
    WHERE s.room=? AND s.done=1 AND u.emailVerified=1 AND s.uid<>?
    AND s.uid NOT IN (SELECT uid FROM blocks)
    AND s.room NOT IN (SELECT room FROM hidden)
    AND (SELECT count(*) FROM seats WHERE room=s.room AND done=1)=4
  `,
    )
    .all(room, author);
  await Promise.all(
    recipients.map(async (r) => {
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
    }),
  );
}

export async function notifyAlbums(sql, base, send) {
  const rows = sql
    .prepare(
      `SELECT s.uid,r.room,r.day,r.place,u.email FROM releases r JOIN seats s USING(room) JOIN user u ON u.id=s.uid JOIN prize_opt p ON p.uid=s.uid WHERE u.emailVerified=1 AND r.place IS NOT NULL AND r.room NOT IN (SELECT room FROM hidden) AND s.uid NOT IN(SELECT uid FROM blocks) AND NOT EXISTS(SELECT 1 FROM prize_mail m WHERE m.uid=s.uid AND m.room=r.room) ORDER BY r.day,r.room,s.uid LIMIT 80`,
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
        `Your band placed #${r.place}. Hear the full album at ${base}/discover?day=${r.day}#${room}\nTurn off album alerts in My bands.`,
        "album-" + uid + "-" + room,
      );
    } catch {
      sql
        .prepare("DELETE FROM prize_mail WHERE uid=? AND room=?")
        .run(uid, room);
    }
  }
}
