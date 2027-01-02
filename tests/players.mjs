import assert from "node:assert/strict";
const url = "http://localhost:3145";
let cookies = [];
const post = async (i, path, body, status = 200) => {
  const res = await fetch(url + "/api/" + path, {
    method: "POST",
    headers: {
      origin: url,
      "Content-Type": "application/json",
      cookie: cookies[i] || "",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (res.status !== status)
    throw Error([i, path, res.status, text.slice(0, 240)].join(" "));
  if (res.headers.getSetCookie().length)
    cookies[i] = res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
  return text ? JSON.parse(text) : null;
};
const api = (i, action, data = {}, status) =>
  post(i, "bands", { action, ...data }, status);
const notices = async (i) =>
  (
    await fetch(url + "/api/notifications?all=1", {
      headers: { cookie: cookies[i] || "" },
    })
  ).json();
assert.equal(await notices(9), null);
await post(9, "notifications", { ids: [] }, 401);
await api(9, "match", {}, 401);
const rand = crypto.randomUUID();
for (let i = 0; i < 4; i++) {
  const cred = {
    name: "Player",
    email: "player" + i + rand + "@example.com",
    password: crypto.randomUUID(),
  };
  if (i === 3) await new Promise((resolve) => setTimeout(resolve, 12500));
  await post(i, "auth/sign-up/email", cred);
  if (i === 0) {
    await post(i, "auth/sign-out", {});
    await api(i, "match", {}, 401);
    await post(i, "auth/sign-in/email", cred);
  }
}
console.log("4 signups, login, logout and unauthorized requests passed");
await post(
  1,
  "artist",
  { handle: "example", bio: "https://spam.example", avatar: 1 },
  400,
);
const profile = { handle: "Strummer", bio: "Hello!", avatar: 4 };
await post(0, "artist", profile);
await post(1, "artist", { ...profile, handle: "strummer" }, 409);
await post(2, "artist", { ...profile, handle: "x@" }, 400);
const db = new DatabaseSync("data/temporary-test.sqlite");
const finishedParts = [];
assert.equal(new Set(cookies).size, 4);
async function raceSubmit(i, fields) {
  const attempts = await Promise.all(
    [1, 2].map(async (hint) => {
      const r = await fetch(url + "/api/bands", {
        method: "POST",
        headers: {
          origin: url,
          "Content-Type": "application/json",
          cookie: cookies[i],
        },
        body: JSON.stringify({ ...fields, action: "submit", hint }),
      });
      return { status: r.status, data: await r.json(), hint };
    }),
  );
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409]);
  const success = attempts.find((r) => r.status === 200);
  assert.equal(
    db
      .prepare("SELECT hint FROM directions WHERE room=? AND seat=?")
      .get(room, success.data.mine).hint,
    success.hint,
  );
  return success.data;
}
let room;
for (let i = 0; i < 4; i++) {
  if (i === 1 || i === 2) {
    const temp = await api(3, "match");
    assert.equal(temp.room, room);
    const original = {
      room,
      lease: temp.lease,
      rev: temp.rev,
      part: {
        preset: temp.sounds[temp.mine],
        notes: [{ pitch: temp.mine ? 48 : 1, step: 5, length: 1 }],
      },
    };
    const draft = await api(3, "save", original);
    await api(3, "leave", original, 409);
    if (i === 1) await api(3, "leave", { ...original, rev: draft.rev });
    else
      db.prepare("UPDATE seats SET until=? WHERE lease=?").run(
        Date.now() - 1,
        temp.lease,
      );
    await api(3, "submit", { ...original, rev: draft.rev }, 410);
    const replacement = await api(i, "match");
    assert.equal(replacement.room, room);
    assert.equal(replacement.parts.at(-1).notes.length, 0);
    await api(3, "renew", original, 410);
    await api(3, "read", { room, lease: temp.lease }, 410);
  }
  const g = await api(i, "match");
  assert.deepEqual(g.parts.slice(0, i), finishedParts);
  if (!i) room = g.room;
  assert.equal(g.room, room);
  assert.equal(g.parts.length, i + 1);
  assert.equal(g.credits.length, i);
  if (i) {
    const linked = g.credits.find((c) => c.handle === "Strummer");
    assert.equal(linked.avatar, 4);
    assert(!JSON.stringify(g.credits).includes("@example.com"));
  }
  const part = {
    notes: [{ pitch: g.mine ? 57 : 0, step: 0, length: 1 }],
    preset: g.sounds[g.mine],
  };
  const f = { room, rev: g.rev, lease: g.lease, part };
  const nonce = crypto.randomUUID();
  await api(i, "save", { ...f, nonce });
  const reload = await api(i, "read", { room, lease: g.lease });
  assert.equal(reload.rev, 1);
  assert.equal(reload.receipt, nonce);
  assert.deepEqual(reload.parts.at(-1).notes, part.notes);
  await api(i, "save", f, 409);
  assert.equal((await api(i, "history")).history[0].unread, 0);
  if (i > 0) assert.equal((await api(0, "read", { room })).parts.length, 1);
  if (i === 1) {
    const practice = await post(0, "songs", { action: "practice", room });
    const copy = await post(0, "songs", { action: "read", id: practice.id });
    assert.equal(copy.song.tracks.filter((t) => t.notes.length).length, 1);
    assert.equal(copy.song.tracks[g.mine].notes.length, 0);
    await post(1, "songs", { action: "practice", room }, 404);
    await post(1, "songs", { action: "read", id: practice.id }, 404);
    await post(0, "songs", { action: "remix", room }, 404);
    assert.equal((await fetch(url + "/api/cover?id=" + room)).status, 404);
  }
  if (i === 3)
    await api(i, "submit", { ...f, rev: 1, title: "www.spam.example" }, 400);
  const locked = await raceSubmit(i, {
    ...f,
    rev: 1,
    credit: i === 0,
    alias: "Artist " + i,
    title: "Night " + i,
  });
  const inbox = await notices(i);
  assert.equal(inbox.xp, 5);
  assert.equal(inbox.items.filter((x) => x.id === "part:" + room).length, 1);
  assert.equal(inbox.unread, i === 3 ? 2 : 1);
  if (i === 3) {
    const first = await notices(0);
    assert.equal(first.xp, 30);
    assert.equal(first.unread, 3);
    assert.equal(
      first.items.reduce((sum, row) => sum + row.xp, 0),
      first.xp,
    );
    const body = { ids: first.items.map((x) => x.id) };
    await post(0, "notifications", body);
    await post(0, "notifications", body);
    assert.equal((await notices(0)).unread, 0);
    assert.equal((await notices(1)).unread, 2);
  }
  finishedParts.push(locked.parts.at(-1));
  assert.deepEqual(locked.parts, finishedParts);
  const feed = await (await fetch(url + "/api/discover?day=today")).json();
  assert.equal(feed.tracks.length, i === 3 ? 1 : 0);
  if (i === 3) {
    assert.equal(locked.reveal, true);
    const collection = await (
      await fetch(url + "/api/discover?day=theme-" + feed.tracks[0].themeDay)
    ).json();
    assert.equal(collection.tracks.length, 1);
    assert.equal(collection.tracks[0].theme, g.theme);
    assert.equal(collection.tracks[0].room, room);
    assert.equal(feed.tracks[0].title, "Night 3");
    assert.equal(feed.tracks[0].credits.length, 4);
    assert(!JSON.stringify(feed).includes("@example.com"));
    assert(!JSON.stringify(feed).includes(g.lease));
    await api(i, "vote", { room, on: true }, 403);
    await api(9, "vote", { room, on: true }, 401);
    const preview = await (
      await fetch(url + "/api/discover?room=" + room)
    ).json();
    assert.equal(preview.parts.length, 4);
    const social = await (
      await fetch(url + "/api/community?room=" + room)
    ).json();
    assert.equal(social.mine, -1);
    assert.equal(
      (await (await fetch(url + "/api/community")).json()).tracks.length,
      1,
    );
    await api(0, "favorite", { room, on: true });
    await api(1, "applaud", { room, seat: g.mine, kind: 1 });
    assert.equal(preview.credits.find((c) => c.handle)?.alias, "@Strummer");
    const artist = await (
      await fetch(url + "/api/artist?name=strummer")
    ).json();
    assert.equal(artist.songs.length, 1);
    assert.equal(artist.streak, 0);
    assert.equal(artist.artist.showStreak, false);
    assert.equal(artist.progress.xp, 30);
    const progress = async () =>
      (await fetch(url + "/api/artist?name=strummer")).json();
    await post(0, "artist", {
      ...profile,
      showStreak: true,
      xp: 100000,
      level: 800,
    });
    const enabled = await progress();
    assert.equal(enabled.streak, 1);
    assert.equal(enabled.progress.xp, 30);
    assert.equal(enabled.progress.level, 1);
    await post(0, "artist", { ...profile, showStreak: false });
    assert.deepEqual((await progress()).progress, artist.progress);
    await post(0, "artist", { ...profile, showStreak: 1 }, 400);
    assert(!JSON.stringify(artist).includes("@example.com"));
    assert.equal(artist.songs[0].votes, null);
  }
  assert.equal(locked.finished, i + 1);
}
for (let i = 0; i < 4; i++) {
  assert.equal((await api(i, "history")).history[0].unread, Number(i !== 3));
}
for (const i of [1, 2]) {
  assert.equal((await api(i, "read", { room, deferSeen: true })).reveal, true);
  assert.equal((await api(i, "history")).history[0].unread, 1);
  assert.equal((await api(i, "read", { room })).reveal, true);
  assert.equal((await api(i, "read", { room })).reveal, undefined);
  assert.equal((await api(i, "history")).history[0].unread, 0);
}
assert.equal((await api(0, "history")).history[0].unread, 1);
const remix = await post(0, "songs", { action: "remix", room });
const remixed = await post(0, "songs", { action: "read", id: remix.id });
assert.equal(remixed.source.room, room);
assert.match(remixed.source.label, /Night 3/);
assert.equal(remixed.song.tracks.filter((t) => t.notes.length).length, 4);
remixed.song.tracks[0].notes = [];
await post(0, "songs", { action: "save", ...remix, song: remixed.song });
assert.ok(
  (await (await fetch(url + "/api/discover?room=" + room)).json()).parts[0]
    .notes.length,
);
await post(0, "songs", { action: "practice", room }, 404);
await post(9, "songs", { action: "feedback", body: "Hi" }, 401);
for (let i = 0; i < 6; i++)
  await post(
    0,
    "songs",
    { action: "feedback", body: "Great!" },
    i === 5 ? 429 : 200,
  );
await post(
  0,
  "songs",
  { action: "incident", body: "error on /solo?user=private" },
  400,
);
await post(0, "songs", { action: "incident", body: "error on /solo" });
const card = await fetch(url + "/api/cover?id=" + room);
assert.equal(card.headers.get("content-type"), "image/png");
assert.ok((await card.arrayBuffer()).byteLength > 5000);
assert.match(
  await (await fetch(url + "/listen?id=" + room)).text(),
  /og:image/,
);
const ms = [];
for (let j = 0; j < 5; j++)
  await Promise.all(
    Array.from({ length: 20 }, async (_, i) => {
      const start = performance.now();
      const res = await fetch(
        url +
          (i % 2
            ? "/api/discover?room=" + room
            : "/api/community?room=" + room),
      );
      assert.ok(res.ok);
      await res.json();
      ms.push(performance.now() - start);
    }),
  );
console.log(
  "Private practice, remix isolation, monitoring, share card and 100 local reads passed. p95 ms",
  Math.round(ms.sort((a, b) => a - b)[94]),
);
const song = await api(0, "read", { room });
assert.equal(song.parts.length, 4);
assert.equal((await api(0, "history")).history[0].unread, 0);
await api(0, "report", { room, seat: song.parts[1].seat, reason: "Spam" });
await api(0, "report", { room, seat: song.parts[0].seat, reason: "Spam" }, 403);
console.log("HTTP handoffs, reveal, inbox and report checks passed");
// Every screen is independently addressable. Old My Bands bookmarks remain valid.
for (const path of [
  "/",
  "/solo",
  "/tutorial",
  "/bands",
  "/multiplayer",
  "/multiplayer?band=" + room,
  "/admin",
]) {
  const response = await fetch(url + path, { redirect: "manual" });
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get("content-type"), /text\/html/);
  const html = await response.text();
  if (path === "/tutorial") assert.match(html, /Place a kick/);
  if (path === "/bands") assert.match(html, /My bands/);
  if (path !== "/") assert.ok(!html.includes("Try the 30-second tutorial"));
}
assert.equal((await fetch(url + "/dashboard")).url, url + "/");
const home = await fetch(url + "/", { headers: { cookie: cookies[0] } });
assert.equal(home.url, url + "/dashboard");
assert.match(await home.text(), /New solo song/);
const history = (await api(0, "history")).history[0];
assert.equal(history.genre, song.genre);
assert.equal(history.bpm, song.bpm);
assert.ok(history.joined > 0);
console.log(
  "Home, solo, tutorial, dashboard, multiplayer, song and admin routes passed.",
);
import { DatabaseSync } from "node:sqlite";
import { writeFileSync, rmSync } from "node:fs";

const player = (i) =>
  db
    .prepare("select id,email from user where email=?")
    .get("player" + i + rand + "@example.com");
const owner = player(0).id,
  target = player(1);
// Verify opt-in routing and stable provider deduplication keys without sending mail.
const { notifyCompletion } = await import("../lib/completion.mjs");
db.exec(
  "SAVEPOINT mailtest; UPDATE user SET emailVerified=1; INSERT OR IGNORE INTO subscriptions SELECT id FROM user",
);
try {
  const collect = async () => {
    const sent = [];
    await notifyCompletion(
      db,
      room,
      player(3).id,
      url,
      async (to, subject, text, key) => {
        assert.ok(text.includes("/multiplayer?band=" + room));
        sent.push([to, key]);
      },
    );
    return sent.sort();
  };
  assert.deepEqual(
    await collect(),
    [0, 1, 2].map((i) => [player(i).email, room + "-" + player(i).id]).sort(),
  );
  db.prepare("DELETE FROM subscriptions WHERE uid=?").run(player(0).id);
  db.prepare("UPDATE user SET emailVerified=0 WHERE id=?").run(player(1).id);
  db.prepare("INSERT INTO blocks VALUES(?,?)").run(player(2).id, Date.now());
  assert.deepEqual(await collect(), []);
} finally {
  db.exec("ROLLBACK TO mailtest; RELEASE mailtest");
}
console.log(
  "Completion recipient routing and provider keys passed with test transport",
);
const adm = (action, id, fields = {}, status = 200) =>
  post(0, "admin", { action, id, ...fields }, status);
await post(9, "admin", { action: "overview" }, 401);
await adm("overview", null, {}, 403);
db.prepare("INSERT INTO studio_admin VALUES(?)").run(owner);
const catalog = await adm("genres");
assert(
  catalog.every((g) => g.pools.length === 4 && g.pools.every((p) => p.length)),
);
const publish = {
  name: "Palette test",
  create: true,
  rev: 0,
  bpms: [98],
  tips: Array(4).fill("Test tip"),
  tracks: [0, 1, 2, 3].map((i) => ({
    preset: 0,
    volume: 75,
    notes: [{ pitch: i ? 48 : 1, step: 0, length: 1 }],
  })),
};
for (const pools of [
  [[], [0], [0], [0]],
  [[13], [0], [0], [0]],
  [[0], [0], [0], [0, 0]],
])
  await adm("saveGenre", null, { ...publish, pools }, 400);
const pools = [[3], [5], [6], [9]];
await adm("saveGenre", null, { ...publish, pools });
assert.deepEqual(
  (await adm("genres")).find((g) => g.name === publish.name).pools,
  pools,
);
const today = await (await fetch(url + "/api/daily")).json();
assert(today.theme && today.until > today.now);
await post(2, "admin", { action: "backup", confirm: "BACKUP" }, 403);
await post(2, "admin", { action: "block", id: owner }, 403);
const snapshot = await adm("overview");
assert.equal(snapshot.users.length, 4);
assert.equal(snapshot.reports.length, 1);
assert.ok(!isNaN(new Date(snapshot.users[0].joined)));
assert.equal(snapshot.tracks.length, 4);
assert.equal((await adm("parts", room)).length, 4);
await adm("resolve", room, { reporter: owner });
assert.ok((await adm("overview")).reports[0].reviewed);
await adm("reopen", room, { reporter: owner });
await adm("hide", room);
await post(0, "songs", { action: "remix", room }, 404);
assert.equal((await fetch(url + "/api/cover?id=" + room)).status, 404);
assert.equal(
  (await post(0, "songs", { action: "read", id: remix.id })).source.label,
  "Original unavailable",
);
assert.ok((await adm("overview")).feedback.length >= 6);
assert.equal((await fetch(url + "/api/discover?room=" + room)).status, 404);
assert.equal(
  (await (await fetch(url + "/api/discover?day=today")).json()).tracks.length,
  0,
);
await api(2, "read", { room }, 404);
await adm("restore", room);
await adm("rename", target.id, { name: "Updated" });
await adm("block", owner, {}, 409);
await adm("delete", owner, { confirm: player(0).email }, 409);
await adm("delete", target.id, { confirm: "wrong" }, 409);
const current = await api(1, "match");
const draft = (await adm("overview")).tracks.find((t) => !t.done);
await adm("release", current.room, { uid: target.id, until: draft.until }, 409);
await adm("block", target.id);
await api(1, "history", {}, 403);
await adm("unblock", target.id);
assert.equal((await api(1, "history")).history.length, 1);
await adm("backup", null, {}, 400);
const download = await fetch(url + "/api/admin", {
  method: "POST",
  headers: {
    origin: url,
    "Content-Type": "application/json",
    cookie: cookies[0],
  },
  body: JSON.stringify({ action: "backup", confirm: "BACKUP" }),
});
assert.equal(download.status, 200);
const file = "data/test-" + rand + ".sqlite";
writeFileSync(file, new Uint8Array(await download.arrayBuffer()));
const copy = new DatabaseSync(file, { readOnly: true });
assert.equal(
  copy.prepare("PRAGMA integrity_check").get().integrity_check,
  "ok",
);
assert.equal(copy.prepare("SELECT count(*) AS n FROM user").get().n, 4);
copy.close();
for (const ext of ["", "-wal", "-shm"]) rmSync(file + ext, { force: true });
await adm("delete", target.id, { confirm: target.email });
await api(1, "history", {}, 401);
assert.equal((await api(3, "read", { room })).parts.length, 4);
assert.equal((await adm("overview")).users.length, 3);
db.exec("DELETE FROM studio_admin");
await adm("overview", null, {}, 403);
db.close();
console.log(
  "Admin access, moderation, protected users, backup integrity, deletion, replay and revocation passed.",
);
