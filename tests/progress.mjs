import assert from "node:assert/strict";
import { artistProgress } from "../lib/progress.mjs";
import { dates, offsetDay } from "../lib/contest.mjs";
import { ensureStyles } from "../db/bands.ts";

export function testProgress(sql, adapter) {
  sql.exec(
    "CREATE TABLE profiles(uid TEXT PRIMARY KEY,handle TEXT UNIQUE COLLATE NOCASE,bio TEXT,avatar INTEGER); INSERT INTO profiles VALUES('artist','Robin','',1)",
  );
  ensureStyles(adapter(sql));
  const day = "2024-03-09";
  const get = (n = 0, id = "artist") =>
    artistProgress(sql, id, dates(Date.parse(offsetDay(day, n) + "T18:00Z")));
  const exec = (s, ...args) => sql.prepare(s).run(...args);
  assert.equal(get().xp, 0);
  const seed = (
    room,
    step,
    {
      role = 0,
      on = 0,
      volume = 75,
      place = null,
      pool = 1,
      done = 1,
      credit = true,
    } = {},
  ) => {
    const d = offsetDay(day, on);
    exec(
      "INSERT INTO releases(room,day,title,place,closed) VALUES(?,?,?,?,?)",
      room,
      d,
      room,
      place,
      +!!place,
    );
    for (let i = 0; i < 4; i++) {
      exec(
        "INSERT INTO seats(room,seat,uid,pool,since,until,done,lease,part) VALUES(?,?,?,?,?,0,?,?,?)",
        room,
        i,
        i === role ? "artist" : room + i,
        pool,
        Date.parse(d),
        i === 3 ? done : 1,
        room + i,
        JSON.stringify({
          volume,
          notes: [{ step, pitch: role ? 57 : 0, length: 1 }],
        }),
      );
    }
    exec(
      "INSERT INTO artists(room,seat,alias) VALUES(?,?,'Robin')",
      room,
      role,
    );
    if (credit) exec("INSERT INTO links VALUES(?,?,?)", room, role, d);
  };
  seed("private", 0, { pool: 0 });
  seed("muted", 0, { volume: 0 });
  seed("pending", 0, { done: 0 });
  seed("anonymous", 0, { credit: false });
  assert.equal(get().xp, 0);
  assert.equal(
    artistProgress(sql, "artist", dates(Date.parse(day + "T18:00Z")), true).xp,
    15,
  );
  seed("one", 1);
  assert.equal(get().xp, 30);
  seed("copy", 1, { volume: 65 });
  assert.equal(get().xp, 55);
  seed("two", 2, { role: 1, place: 1 });
  seed("three", 3, { role: 2, place: 2 });
  seed("four", 4, { role: 3 });
  assert.deepEqual(get().breakdown, {
    submissions: 25,
    collaborations: 100,
    participation: 5,
    albums: 25,
  });
  const events = [];
  const own = artistProgress(
    sql,
    "artist",
    dates(Date.parse(day + "T18:00Z")),
    true,
    (id, at, title, detail, href, xp) => events.push({ id, xp }),
  );
  assert.equal(own.xp, 170);
  assert.equal(
    events.reduce((sum, e) => sum + e.xp, 0),
    own.xp,
  );
  assert.equal(events.filter((e) => e.id.startsWith("album:")).length, 2);
  assert.equal(events.filter((e) => e.id.startsWith("feature:")).length, 1);
  assert.equal(events.filter((e) => e.id.startsWith("part:")).length, 8);
  assert.equal(events.length, new Set(events.map((e) => e.id)).size);
  assert.equal(get().roles, 4);
  assert.equal(get().chartTopper, true);
  assert.equal(get().streak, 0);
  exec("UPDATE artist_membership SET showStreak=1");
  seed("next", 1, { on: 1 });
  assert.equal(get(1).level, 2);
  assert.equal(get(1).toward, 85);
  assert.equal(get(1).streak, 2);
  assert.equal(get(2).streak, 2);
  assert.equal(get(3).streak, 0);
  assert.equal(get(3).longest, 2);
  exec("INSERT INTO hidden VALUES('next',0)");
  assert.equal(get(1).xp, 155);
  exec("DELETE FROM hidden");
  assert.equal(get(1).xp, 185);
  for (let n = 2; n <= 7; n++) seed("more" + n, n, { on: n });
  assert.equal(get(7).counted, 12);
  assert.equal(get(7).streak, 8);
  const before = get(7);
  ensureStyles(adapter(sql));
  assert.deepEqual(get(7), before);
  for (let n = 2; n <= 100; n++)
    exec("INSERT INTO profiles VALUES(?,?,'',0)", String(n), "name" + n);
  assert.equal(get(0, "100").founder, true);
  exec("DELETE FROM profiles WHERE uid='100'");
  exec("INSERT INTO profiles VALUES('101','new','',0)");
  assert.equal(get(0, "101").founder, false);
  console.log(
    "Uncapped XP, privacy, duplicates, moderation, levels, roles, streaks, backfill and founder cutoff passed.",
  );
}
