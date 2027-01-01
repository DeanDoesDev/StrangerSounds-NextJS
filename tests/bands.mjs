import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { daily, themeAt } from "../lib/themes.mjs";
import { validPools, defaultSounds } from "../lib/genreSounds.mjs";
import { perform, ensureStyles } from "../db/bands.ts";
const sql = new DatabaseSync(":memory:");
sql.exec(readFileSync("db/0000_lame_spectrum.sql", "utf8"));
sql.exec(readFileSync("db/community.sql", "utf8"));
function adapter(sql) {
  return {
    prepare(query) {
      return {
        bind(...args) {
          const s = sql.prepare(query);
          return {
            first: () => s.get(...args),
            all: () => ({ results: s.all(...args) }),
            run: () => ({ meta: s.run(...args) }),
          };
        },
      };
    },
    batch(statements) {
      sql.exec("BEGIN");
      try {
        const r = statements.map((s) => s.all());
        sql.exec("COMMIT");
        return r;
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
const db = adapter(sql);
let now = 1000000;
const call = (id, action, data = {}) =>
  perform(db, String(id), { ...data, action }, now);
const data = (g) => ({
  room: g.room,
  rev: g.rev,
  lease: g.lease,
  part: {
    preset: g.sounds[g.mine],
    notes: [{ pitch: g.mine ? 45 : 1, step: 2, length: 1 }],
  },
});
const a = await call(1, "match"),
  { room } = a;
assert.equal((await call(1, "match")).mine, a.mine);
const settings = sql.prepare("SELECT genre,pools FROM genre_sounds").all();
assert.equal(settings.length, 18);
for (const g of settings) {
  assert(validPools(JSON.parse(g.pools)));
  assert.deepEqual(JSON.parse(g.pools), defaultSounds(g.genre));
}
assert.equal(a.theme, themeAt(now));
const previousSettings = sql
  .prepare("SELECT theme,sounds FROM band_settings WHERE room=?")
  .get(room);
sql
  .prepare("UPDATE band_settings SET theme=? WHERE room=?")
  .run("Slow and sad · " + a.theme, room);
ensureStyles(adapter(sql));
assert.deepEqual(
  sql.prepare("SELECT theme,sounds FROM band_settings WHERE room=?").get(room),
  previousSettings,
);
assert.equal(
  sql.prepare("SELECT themeDay FROM public_starts WHERE room=?").get(room)
    .themeDay,
  daily(now).date,
);
console.log(
  "Legacy labels removed without changing the prompt, sounds or band date.",
);
assert(a.sounds.every((id, i) => defaultSounds(a.genre)[i].includes(id)));
assert.equal(a.parts[0].preset, a.sounds[a.mine]);
const tampered = data(a);
tampered.part.preset = (tampered.part.preset + 1) % 8;
await assert.rejects(call(1, "save", tampered), /assigned/);
await assert.rejects(call(1, "submit", tampered), /assigned/);
const forced = [[5], [5], [6], [9]];
sql.prepare("UPDATE genre_sounds SET pools=?").run(JSON.stringify(forced));
await assert.rejects(call(2, "join", { room }));
await assert.rejects(call(2, "create"));
await assert.rejects(call(2, "save", data(a)));
await assert.rejects(
  call(1, "submit", { ...data(a), part: { notes: [], preset: 0 } }),
);
const edit = await call(1, "save", data(a));
await assert.rejects(call(1, "save", data(a)));
const other = await call(2, "match");
assert.notEqual(other.room, room);
assert.deepEqual(other.sounds, [5, 5, 6, 9]);
assert.equal(other.parts[0].preset, other.sounds[other.mine]);
await call(2, "leave", other);
await call(1, "submit", data(edit));
await assert.rejects(call(1, "save", data(edit)));
now += 60000;
const solo = await call(1, "match");
assert.equal(solo.theme, a.theme);
assert.notEqual(solo.room, room);
const b = await call(2, "match");
assert.equal(b.room, room);
assert.deepEqual(b.sounds, a.sounds);
assert.equal(b.theme, a.theme);
assert.equal(b.parts.find((p) => p.seat === b.mine).preset, b.sounds[b.mine]);
assert.equal(b.parts.length, 2);
assert.equal(b.parts[0].notes.length, 1);
const draft = await call(2, "save", data(b));
assert.equal((await call(1, "read", { room })).parts.length, 1);
await call(2, "submit", data(draft));
assert.equal((await call(1, "read", { room })).parts.length, 1);
const temp = await call(3, "match");
now += 16 * 60 * 1000;
await assert.rejects(call(3, "save", data(temp)));
const c = await call(4, "match");
assert.equal(c.room, room);
assert.deepEqual(c.sounds, a.sounds);
assert.equal(c.parts.length, 3);
await call(4, "submit", data(c));
assert.equal((await call(2, "read", { room })).parts.length, 2);
await assert.rejects(call(99, "read", { room }));
const d = await call(5, "match");
await call(5, "submit", data(d));
const song = await call(1, "read", { room });
assert.deepEqual(
  song.parts.map((p) => p.seat),
  [a.mine, b.mine, c.mine, d.mine],
);
assert.equal(new Set(song.parts.map((p) => p.seat)).size, 4);
assert(song.parts.every((p) => p.preset === a.sounds[p.seat]));
assert.equal(song.theme, a.theme);
for (const noon of [
  "2026-03-08T18:00Z",
  "2026-11-01T18:00Z",
  "2026-12-31T18:00Z",
]) {
  const day = daily(Date.parse(noon));
  assert.equal(themeAt(day.until - 1), day.theme);
  assert.notEqual(themeAt(day.until), day.theme);
  assert.equal(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Vancouver",
      hour: "2-digit",
      minute: "2-digit",
    }).format(day.until),
    "00:00",
  );
}
console.log(
  "Daily rollover, genre palettes, assignment persistence and tamper checks passed.",
);
assert.equal((await call(1, "history")).history[0].finished, 4);
assert.equal((await call(99, "read", { room })).finished, 4);
console.log(
  "Passed handoffs, no repeats, isolation, stale edits, expiry, locking, replay order and history.",
);
import { frame } from "../app/transport.ts";
for (let tick = 0; tick < 256; tick++) {
  assert.equal(frame(tick, 4, null).step, tick % 64);
  assert.equal(frame(tick, 4, null).layer, 1 + Math.floor(tick / 64));
  for (let i = 0; i < 4; i++)
    assert.equal(frame(tick, 4, i).step, i * 16 + (tick % 16));
}
const insert = sql.prepare(
  "INSERT INTO seats(room,uid,seat,pool,since,until,done,lease) VALUES(?, '101',3,0,?,0,1,'test')",
);
for (let i = 0; i < 90; i++) insert.run("test" + i, now + i);
assert.equal((await call(101, "history")).history.length, 90);
assert.equal((await call(99, "history")).history.length, 0);
console.log("Passed full history, account separation and four-bar transport.");

import { catalog } from "../lib/contest.mjs";
const query = (s, ...args) => db.prepare(s).bind(...args);
const browse = (day) => catalog(query, "99", day, now);
assert.equal(browse("today").tracks.length, 1);
assert.equal(browse("today").tracks[0].credits.length, 4);
const rooms = [room];
for (let j = 1; j <= 11; j++) {
  for (let k = 0; k < 4; k++) {
    const player = 200 + j * 4 + k;
    const turn = await call(player, "match");
    if (!k) rooms.push(turn.room);
    if (k === 3)
      await assert.rejects(
        call(player, "submit", { ...data(turn), title: "a".repeat(65) }),
      );
    const locked = await call(player, "submit", {
      ...data(turn),
      alias: "Player " + k,
      title: "Track " + j + " take " + k,
    });
    assert.equal(locked.title, k === 3 ? "Track " + j + " take 3" : null);
  }
}
const vote = (uid, room, on = true) => call(uid, "vote", { room, on });
await assert.rejects(vote(99, room));
now = daily(now).until;
assert.equal(browse().tracks.length, 12);
await assert.rejects(vote(99, room), /opens/);
now += 3600000;
await assert.rejects(vote(1, room));
await vote(99, room);
await vote(99, room);
assert.equal(browse().tracks.find((x) => x.room === room).liked, 1);
await vote(99, room, false);
assert.equal(browse().tracks.find((x) => x.room === room).liked, 0);
for (let i = 0; i < 12; i++)
  for (let v = 0; v < 12 - i; v++) await vote(500 + v, rooms[i]);
sql.prepare("INSERT INTO hidden VALUES(?,?)").run(rooms[1], now);
await assert.rejects(vote(99, rooms[1]));
now = daily(now).until;
await assert.rejects(vote(99, room));
const winner = (await call(1, "history")).history[0];
assert.equal(winner.place, 1);
assert.equal(winner.award, 1);
await call(99, "ack", { room });
assert.equal((await call(1, "history")).history[0].award, 1);
await call(1, "ack", { room });
assert.equal((await call(1, "history")).history[0].award, 0);
assert.equal((await call(2, "history")).history[0].award, 1);
const album = browse("album");
assert.equal(album.tracks.length, 10);
assert.deepEqual(
  album.tracks.map((t) => t.score),
  [12, 10, 9, 8, 7, 6, 5, 4, 3, 2],
);
assert.equal(album.tracks[1].credits.length, 4);
sql.prepare("DELETE FROM hidden WHERE room=?").run(rooms[1]);
now += 86400000 * 4;
assert.deepEqual(browse(album.selected).tracks, album.tracks);
console.log(
  "Release privacy, credits, voting window, album snapshot, moderation and notices passed.",
);

const secret = await call(1080, "private");
assert(secret.invite && !secret.pool && !secret.competition);
const privateRoom = secret.room;
await assert.rejects(
  call(1081, "invite", { token: secret.invite }),
  /another player/i,
);
await assert.rejects(
  call(1081, "invite", { token: privateRoom }),
  /invitation/i,
);
assert.notEqual((await call(1082, "match")).room, privateRoom);
for (let i = 0; i < 4; i++) {
  const turn = await call(1080 + i, "invite", { token: secret.invite });
  assert.equal(turn.room, privateRoom);
  const f = data(turn);
  f.part.volume = 55;
  f.part.reverb = 17;
  f.part.delay = 21;
  f.part.notes[0].velocity = 65;
  const locked = await call(1080 + i, "submit", {
    ...f,
    title: "Private demo",
    alias: "Guest",
  });
  assert.equal(locked.finished, i + 1);
}
const finalPrivate = await call(1080, "read", { room: privateRoom });
assert.equal(finalPrivate.credits.length, 4);
assert.equal(finalPrivate.title, "Private demo");
assert.equal(finalPrivate.parts[2].notes[0].velocity, 65);
assert.equal(finalPrivate.parts[2].delay, 21);
await assert.rejects(call(1090, "read", { room: privateRoom }));
assert.equal(
  sql.prepare("SELECT * FROM releases WHERE room=?").get(privateRoom),
  undefined,
);
assert(!browse("today").tracks.some((t) => t.room === privateRoom));
console.log("Private invites, sequential turns, mix and note velocity passed");

await call(99, "favorite", { room, on: true });
await call(99, "favorite", { room, on: true });
assert.equal(sql.prepare("SELECT count(*) n FROM favorites").get().n, 1);
await assert.rejects(call(1, "applaud", { room, seat: a.mine, kind: 0 }));
await call(99, "applaud", { room, seat: a.mine, kind: 1 });
await assert.rejects(call(99, "reunite", { room }));
await assert.rejects(call(99, "favorite", { room: privateRoom, on: true }));
for (const id of [1, 2, 4]) await call(id, "reunite", { room });
const reunion = await call(5, "reunite", { room });
assert(reunion.invite);
await assert.rejects(call(999, "invite", { token: reunion.invite }));
for (const id of [2000, 2001, 2002]) {
  const turn = await call(id, "match");
  if (id > 2000) assert.equal(turn.hint, 1);
  await call(id, "submit", { ...data(turn), hint: 1 });
}
const rescue = await call(2010, "match", { rescue: true });
assert.equal(rescue.finished, 3);
const take = data(rescue);
take.part.swing = 42;
take.part.notes[0].lag = 3;
const result = await call(2010, "submit", take);
assert.equal(result.parts.find((p) => p.seat === rescue.mine).swing, 42);
console.log(
  "Favorites, reactions, reunions, rescue turns, hints and swing passed.",
);

const { repairPublicReleases } = await import("../db/bands.ts");
const completed = rescue.room;
sql
  .prepare("UPDATE releases SET day=NULL,title='Recovered' WHERE room=?")
  .run(completed);
assert(!browse("today").tracks.some((t) => t.room === completed));
repairPublicReleases(db);
assert.equal(
  browse("today").tracks.find((t) => t.room === completed).title,
  "Recovered",
);
sql.prepare("DELETE FROM releases WHERE room=?").run(completed);
repairPublicReleases(db);
repairPublicReleases(db);
assert.equal(
  browse("today").tracks.filter((t) => t.room === completed).length,
  1,
);
assert.equal(
  sql.prepare("SELECT 1 FROM releases WHERE room=?").get(privateRoom),
  undefined,
);
assert.equal(
  (await call(1080, "read", { room: privateRoom })).credits.every(
    (x) => !x.handle && x.avatar == null,
  ),
  true,
);
console.log("Missing release repair and private credits passed.");

{
  // Concurrency, stale clients and midnight handoffs. Use a new day and no active drafts.
  now = daily(now).until + 60000;
  const started = daily(now);
  const seed = await call("Alice", "match");
  const firstWrite = data(seed);
  const race = await Promise.allSettled(
    [1, 2].map((hint) =>
      call("Alice", "submit", {
        ...firstWrite,
        hint,
        alias: "Take " + hint,
        part: {
          ...firstWrite.part,
          notes: [{ ...firstWrite.part.notes[0], step: hint }],
        },
      }),
    ),
  );
  assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(race.find((x) => x.status === "rejected").reason.status, 409);
  const winner = race.findIndex((x) => x.status === "fulfilled") + 1;
  assert.equal((await call("Alice", "history")).history[0].unread, 0);
  const second = await call("Bob", "match");
  assert.equal(second.room, seed.room);
  assert.equal(second.hint, winner);
  assert.equal(second.credits[0].alias, "Take " + winner);
  assert.equal(second.parts[0].notes[0].step, winner);
  const saved = await call("Bob", "save", { ...data(second), nonce: "first" });
  assert.equal(
    (await call("Bob", "read", { room: seed.room })).receipt,
    "first",
  );
  await assert.rejects(call("Bob", "leave", data(second)), { status: 409 });
  assert.equal((await call("Bob", "match")).rev, saved.rev);
  await call("Bob", "leave", data(saved));
  const replay = await call("Bob", "match");
  assert.notEqual(replay.lease, saved.lease);
  assert.equal(replay.receipt, undefined);
  assert.deepEqual(replay.parts.at(-1).notes, []);
  for (const action of ["save", "submit", "renew", "leave", "read"])
    await assert.rejects(call("Bob", action, data(saved)), { status: 410 });
  await call("Bob", "submit", data(replay));
  const third = await call("Carla", "match");
  await call("Carla", "submit", data(third));
  const inactive = await call("Dan", "match");
  const abandoned = await call("Dan", "save", data(inactive));
  const alternate = await call("Alice", "match");
  assert.notEqual(alternate.room, seed.room);
  await call("Alice", "submit", data(alternate));
  now = started.until + 10;
  for (const action of ["renew", "submit", "leave", "save", "read"])
    await assert.rejects(call("Dan", action, data(abandoned)), { status: 410 });
  const replacement = await call("Eve", "match");
  assert.equal(replacement.finished, 3);
  assert.equal(replacement.room, seed.room);
  assert.equal(replacement.mine, inactive.mine);
  assert.deepEqual(replacement.parts.at(-1).notes, []);
  assert.equal(replacement.theme, started.theme);
  assert.equal((await call("Frank", "match")).room, alternate.room);
  await assert.rejects(call("Dan", "submit", data(abandoned)), { status: 410 });
  sql.prepare("DELETE FROM releases WHERE room=?").run(seed.room);
  const final = await call("Eve", "submit", {
    ...data(replacement),
    title: "Midnight",
  });
  assert.deepEqual(final.parts.slice(0, 3), replacement.parts.slice(0, 3));
  assert.equal(final.day, started.date);
  assert.equal(final.theme, started.theme);
  assert.equal(
    browse("today").tracks.filter((x) => x.room === seed.room).length,
    1,
  );
  assert.deepEqual(
    browse("theme-" + started.date).tracks.map((x) => x.room),
    [seed.room],
  );
  assert.equal(browse("theme-" + daily(now).date).tracks.length, 0);
  assert.equal((await call("Dan", "history")).history.length, 0);
  for (const user of ["Alice", "Bob", "Carla", "Eve"])
    assert.equal(
      (await call(user, "history")).history.find((x) => x.room === seed.room)
        .unread,
      1,
    );
  sql.prepare("INSERT INTO hidden VALUES(?,?)").run(alternate.room, now);
  assert.notEqual((await call("Frank", "match")).room, alternate.room);
  console.log(
    "Atomic hint and credit winner, stale leases, fullest first, replacement, midnight prompt and release repair passed.",
  );
}

// Two tabs racing to join must share the same seat. A simultaneous second
// player must get another room rather than a parallel editing slot.
{
  const [a, b, c] = await Promise.all(
    ["multi", "multi", "peer"].map((id) => call(id, "match")),
  );
  assert.equal(a.lease, b.lease);
  assert.equal(a.room, b.room);
  assert.notEqual(a.room, c.room);
  const competing = await Promise.allSettled(
    [20, 80].map((volume) =>
      call("multi", "save", {
        ...data(a),
        nonce: String(volume),
        part: { ...data(a).part, volume },
      }),
    ),
  );
  assert.equal(competing.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    competing.find((r) => r.status === "rejected").reason.status,
    409,
  );
  const updated = await call("multi", "read", { room: a.room });
  assert.equal(updated.rev, 1);
  assert.equal(updated.receipt, String(updated.parts.at(-1).volume));
  assert.equal(
    sql
      .prepare("SELECT count(*) n FROM seats WHERE room=? AND done=0")
      .get(a.room).n,
    1,
  );
  console.log(
    "Concurrent joins, one editor and one winning draft revision passed.",
  );
}

// Run the complete calendar on an isolated connection using the same adapter.
{
  const { lifecycle } = await import("./lifecycle.mjs");
  const fresh = new DatabaseSync(":memory:");
  fresh.exec(readFileSync("db/0000_lame_spectrum.sql", "utf8"));
  fresh.exec(readFileSync("db/community.sql", "utf8"));
  await lifecycle(adapter(fresh), fresh, data);
  fresh.close();
}

{
  const { testProgress } = await import("./progress.mjs");
  const fresh = new DatabaseSync(":memory:");
  fresh.exec(readFileSync("db/0000_lame_spectrum.sql", "utf8"));
  fresh.exec(readFileSync("db/community.sql", "utf8"));
  testProgress(fresh, adapter);
  fresh.close();
}
