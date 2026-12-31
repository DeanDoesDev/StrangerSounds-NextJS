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
let room;
for (let i = 0; i < 4; i++) {
  const g = await api(i, "match");
  if (!i) room = g.room;
  assert.equal(g.room, room);
  assert.equal(g.parts.length, i + 1);
  const part = {
    notes: [{ pitch: g.mine ? 57 : 0, step: 0, length: 1 }],
    preset: 0,
  };
  const f = { room, rev: g.rev, lease: g.lease, part };
  await api(i, "save", f);
  if (i > 0) assert.equal((await api(0, "read", { room })).parts.length, 1);
  const locked = await api(i, "submit", { ...f, rev: 1 });
  assert.equal(locked.finished, i + 1);
}
assert.equal((await api(0, "history")).history[0].unread, 1);
const song = await api(0, "read", { room });
assert.equal(song.parts.length, 4);
assert.equal((await api(0, "history")).history[0].unread, 0);
await api(0, "report", { room, seat: song.parts[1].seat, reason: "Spam" });
await api(0, "report", { room, seat: song.parts[0].seat, reason: "Spam" }, 403);
console.log("HTTP handoffs, reveal, inbox and report checks passed");
