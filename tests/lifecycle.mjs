import assert from "node:assert/strict";
import {
  catalog,
  dates,
  offsetDay,
  entryWindow,
  grace,
} from "../lib/contest.mjs";
import { daily } from "../lib/themes.mjs";
import { perform, ensureStyles } from "../db/bands.ts";
import { notifyAlbums } from "../lib/completion.mjs";
export async function lifecycle(db, sql, data) {
  const hour = 3600000;
  for (const [date, hours] of [
    ["2024-03-10", 23],
    ["2024-11-03", 25],
    ["2026-12-31", 24],
  ]) {
    const start = daily(Date.parse(offsetDay(date, -1) + "T12:00Z")).until;
    const day = dates(start);
    assert.equal(day.date, date);
    assert.equal(day.until - start, hours * hour);
    assert.equal(day.opens, start + hour);
    assert.equal(dates(day.opens - 1).acceptingVotes, false);
    assert.equal(dates(day.opens).acceptingVotes, true);
    assert.equal(dates(day.until - 1).acceptingVotes, true);
    assert.equal(dates(day.until).voting, date);
    assert.equal(dates(day.until).albumDay, day.voting);
    assert.equal(entryWindow(day.voting, day.opens - 1).late, 0);
    assert.equal(entryWindow(day.voting, day.opens).late, 1);
  }
  sql.exec(
    "CREATE TABLE IF NOT EXISTS user(id TEXT PRIMARY KEY,email TEXT,emailVerified INTEGER)",
  );
  ensureStyles(db);
  let now = Date.parse("2024-11-02T19:00Z");
  const day = dates(now),
    open = day.until + grace;
  const q = (s, ...args) => db.prepare(s).bind(...args);
  const view = (page, uid = "fan") => catalog(q, uid, page, now);
  const call = (uid, action, fields) =>
    perform(db, uid, { action, ...fields }, now);
  const vote = (uid, room, on = true) => call(uid, "vote", { room, on });
  const turn = async (id, title) => {
    const b = await call(id, "match");
    return call(id, "submit", {
      ...data(b),
      alias: id,
      title,
      credit: id === "A0",
    });
  };
  async function record(prefix, parts = 4) {
    let b;
    for (let i = 0; i < parts; i++)
      b = await turn(prefix + i, "Record " + prefix);
    return b.room;
  }
  assert.equal(view("album").tracks.length, 0);
  sql.exec("INSERT INTO profiles VALUES('A0','FirstName','',2)");
  const a = await record("A"),
    b = await record("B");
  await assert.rejects(vote("fan", a), { status: 403 });
  now = day.until - 1000;
  const c = await record("C", 3);
  const seat = await call("C3", "match");
  now += 100;
  const late = await record("D", 3);
  now = open - 1;
  // Renew the last seat by replacing an inactive player during grace.
  const fill = await call("C4", "match");
  assert.equal(fill.room, c);
  assert.notEqual(fill.lease, seat.lease);
  await call("C4", "submit", { ...data(fill), title: "Last moment" });
  await assert.rejects(vote("fan", c), { status: 403 });
  now = open;
  const after = await turn("D3", "After cutoff");
  assert.equal(after.room, late);
  assert.equal(after.day, day.date);
  assert.equal(view("today").tracks.length, 2);
  assert.equal(view("theme-" + day.date).tracks.length, 4);
  assert.equal(view("theme-" + dates(now).date).tracks.length, 0);
  assert.equal(view().tracks.length, 3);
  assert.equal(
    view().tracks.every((t) => t.theme === day.theme && t.score === null),
    true,
  );
  await assert.rejects(vote("fan", late), { status: 403 });
  await assert.rejects(vote("A2", a), { status: 403 });
  sql.prepare("INSERT INTO blocks VALUES(?,?)").run("blocked", now);
  await assert.rejects(vote("blocked", a), { status: 403 });
  await Promise.all(Array.from({ length: 12 }, () => vote("fan", a)));
  assert.equal(q("SELECT count(*) n FROM hearts WHERE room=?", a).first().n, 1);
  await vote("fan", a, false);
  assert.equal(view().tracks.find((t) => t.room === a).liked, 0);
  const first = new Set();
  for (let i = 0; i < 3; i++) {
    first.add(view().tracks[0].room);
    now += 300000;
  }
  assert.equal(first.size, 3);
  await vote("fan", a);
  await vote("fan", b);
  const end = dates(now).until;
  now = end - 1;
  await vote("last", b);
  await vote("last", a);
  assert.equal(view("album").tracks.length, 0);
  sql.exec("UPDATE profiles SET handle='Updated' WHERE uid='A0'");
  now = end;
  await assert.rejects(vote("fan", a, false), { status: 403 });
  const album = view("album");
  assert.equal(album.released, dates(now).date);
  assert.equal(album.archive[0].themeCount, 1);
  assert.equal(album.featured, album.tracks[0].room);
  assert.deepEqual(
    album.tracks.map((t) => t.score),
    [2, 2, 0],
  );
  assert.deepEqual(
    album.tracks.map((t) => t.place),
    [1, 2, 3],
  );
  assert.deepEqual(
    album.tracks.map((t) => t.room),
    q(
      "SELECT room FROM contest_dates WHERE room IN (?,?) ORDER BY draw,room",
      a,
      b,
    )
      .all()
      .results.map((r) => r.room)
      .concat(c),
  );
  assert.equal(
    album.tracks.find((t) => t.room === a).credits.find((x) => x.handle).alias,
    "@Updated",
  );
  assert.equal(
    album.tracks.every((t) => t.credits.length === 4),
    true,
  );
  assert.equal((await call("A0", "history")).history[0].award, 1);
  await call("A0", "ack", { room: a });
  assert.equal((await call("A0", "history")).history[0].award, 0);
  assert.equal((await call("A1", "history")).history[0].award, 1);
  assert.equal((await call("D3", "history")).history[0].award, 0);
  for (const id of ["A0", "A1", "A2", "A3", "D3"]) {
    q(
      "INSERT INTO user VALUES(?,?,?)",
      id,
      id + "@example.com",
      Number(id !== "A2"),
    ).run();
    if (id !== "A3") q("INSERT INTO prize_opt VALUES(?)", id).run();
  }
  const sent = [];
  let fail = true;
  const mail = () =>
    notifyAlbums(sql, "https://example.com", async (to, subject, body, id) => {
      if (to === "A0@example.com" && fail) {
        fail = false;
        throw Error("mock rejection");
      }
      sent.push({ to, body, id });
    });
  await mail();
  await mail();
  await mail();
  assert.deepEqual(sent.map((x) => x.to).sort(), [
    "A0@example.com",
    "A1@example.com",
  ]);
  assert(sent.every((x) => x.body.includes("day=" + day.date + "#" + a)));
  q("INSERT INTO hidden VALUES(?,?)", album.featured, now).run();
  assert.equal(view("album").tracks.length, 2);
  assert.equal(view("album").featured, album.tracks[1].room);
  sql.exec("DELETE FROM hidden; DELETE FROM hearts");
  now = dates(now).until;
  assert.equal(view("album").selected, day.date);
  assert.equal(view(dates(now).albumDay).tracks.length, 0);
  const single = await record("Only");
  now += hour * 24 * 5;
  const latest = view("album");
  assert.equal(latest.featured, single);
  assert.equal(latest.tracks[0].score, 0);
  assert.equal(latest.archive.length, 2);
  assert.deepEqual(
    view(day.date).tracks.map((t) => [t.room, t.place, t.score]),
    album.tracks.map((t) => [t.room, t.place, t.score]),
  );
  console.log(
    "Lifecycle passed: Vancouver DST, grace, eligibility, rotation, ties, credits, awards, mail, moderation, empty and small albums, downtime.",
  );
}
