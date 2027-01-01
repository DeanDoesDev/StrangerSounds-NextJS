// Local, disposable four-player session. Node 24. Never targets studio.sqlite.
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { perform, ensureStyles } from "../db/bands.ts";
import { daily } from "../lib/themes.mjs";
import { defaultSounds } from "../lib/genreSounds.mjs";
const url = "http://localhost:3146";
Object.assign(process.env, {
  SS_TEST_DB: "1",
  SS_DEMO_DB: "1",
  BETTER_AUTH_SECRET: randomBytes(40).toString("hex"),
  BETTER_AUTH_URL: url,
  RESEND_API_KEY: "",
  MAIL_FROM: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
});
await import("./setup.mjs");
const { db, sql } = await import("../lib/db.ts");
assert.match(sql.location(), /[/\\]demo36\.sqlite$/);
ensureStyles(db);
const today = daily();
const songs = [
  {
    title: "Paper Moons",
    genre: "Lo-fi",
    bpm: 80,
    sounds: [6, 7, 5, 9],
    roots: [38, 34, 41, 36, 38, 34, 31, 33],
    minor: [0, 4, 6],
    lead: [
      [0, 69, 3],
      [4, 72, 2],
      [7, 76, 4],
      [13, 74, 2],
    ],
    reply: [
      [2, 65, 3],
      [6, 69, 2],
      [10, 67, 5],
    ],
  },
  {
    title: "Cardboard Disco",
    genre: "Funk",
    bpm: 112,
    sounds: [3, 5, 6, 8],
    roots: [40, 40, 33, 35, 40, 43, 33, 35],
    minor: [0, 1, 4],
    lead: [
      [2, 67, 1],
      [3, 69, 1],
      [6, 71, 2],
      [10, 74, 1],
      [12, 71, 2],
    ],
    reply: [
      [0, 76, 2],
      [3, 74, 1],
      [5, 71, 1],
      [8, 69, 2],
      [14, 67, 1],
    ],
  },
  {
    title: "Tail Lights",
    genre: "Synthwave",
    bpm: 108,
    sounds: [1, 2, 7, 6],
    roots: [33, 41, 36, 43, 33, 41, 38, 40],
    minor: [0, 4, 6],
    lead: [
      [0, 76, 5],
      [6, 72, 2],
      [8, 71, 3],
      [12, 69, 4],
    ],
    reply: [
      [0, 69, 2],
      [4, 72, 3],
      [8, 76, 2],
      [11, 79, 4],
    ],
  },
];
function compose(s, k) {
  const tracks = s.sounds.map((preset, i) => ({
    preset,
    notes: [],
    linked: false,
    volume: [78, 69, 49, 54][i],
    reverb: [6, 2, 16, 21][i],
    delay: i === 3 ? 10 : 0,
  }));
  for (let b = 0; b < 8; b++) {
    const add = (i, step, pitch, length = 1, velocity = 85) =>
      tracks[i].notes.push({ pitch, step: b * 16 + step, length, velocity });
    const root = s.roots[b],
      third = s.minor.includes(b) ? 3 : 4;
    const chord = [
      root + 24,
      root + 24 + third,
      root + 31,
      root + 34 + (s.minor.includes(b) ? 0 : 1),
    ];
    const hits = (pitch, steps, vol) =>
      steps.forEach((x) => add(0, x, pitch, 1, vol));
    hits(
      0,
      [
        [0, 7, 10],
        [0, 3, 6, 10, 14],
        [0, 4, 8, 12],
      ][k],
      94,
    );
    hits(k === 2 ? 2 : 1, [4, 12], 88);
    hits(3, k === 1 ? [0, 2, 5, 6, 8, 10, 13] : [0, 2, 4, 6, 8, 10, 12], 55);
    hits(4, [14], 62);
    if (b === 3 || b === 7) hits(7, [13, 15], 67);
    if (b === 4) hits(10, [0], 49);
    const bass = [
      [
        [0, 0, 6],
        [7, 7, 2],
        [10, 12, 3],
      ],
      [
        [0, 0, 2],
        [3, 12, 1],
        [6, 7, 2],
        [10, 0, 2],
        [13, 12, 1],
        [15, 7, 1],
      ],
      Array.from({ length: 8 }, (_, i) => [2 * i, i % 2 ? 12 : 0, 2]),
    ][k];
    for (const [at, offset, len] of bass) add(1, at, root + offset, len, 91);
    if (k === 2)
      for (let j = 0; j < 8; j++)
        add(2, j * 2, chord[[0, 2, 1, 2][j % 4]], 2, 66);
    else
      for (const [at, len] of k === 0
        ? [
            [0, 7],
            [9, 5],
          ]
        : [
            [2, 1],
            [5, 1],
            [9, 2],
            [14, 1],
          ])
        for (const note of chord) add(2, at, note, len, 66);
    if (b === 7) {
      add(3, 0, chord[2], 5);
      add(3, 6, chord[1], 3);
      add(3, 10, chord[0], 6);
    } else
      for (const [at, n, len] of b % 2 ? s.reply : s.lead)
        add(3, at, n + (b === 4 ? 12 : 0), len, 77);
  }
  return tracks;
}
const actors = ["June", "Milo", "Rae", "Sol"];
for (const [k, s] of songs.entries()) {
  if (
    sql
      .prepare("SELECT 1 FROM releases WHERE title=? AND day=?")
      .get(s.title, today.date)
  )
    continue;
  const tracks = compose(s, k);
  const genre = sql
    .prepare("SELECT bpms FROM band_genres WHERE name=?")
    .get(s.genre);
  assert(JSON.parse(genre.bpms).includes(s.bpm));
  assert(s.sounds.every((p, i) => defaultSounds(s.genre)[i].includes(p)));
  let room;
  for (let j = 0; j < 4; j++) {
    const uid = "demo36-" + actors[j];
    const g = await perform(db, uid, { action: "match" });
    if (j === 0) {
      assert.equal(
        g.finished,
        0,
        "Demo has an unfinished room. Use a fresh demo database.",
      );
      room = g.room;
      // Freeze test instrumentation in this new empty room before the first edit.
      sql
        .prepare("UPDATE band_styles SET genre=?,bpm=? WHERE room=?")
        .run(s.genre, s.bpm, room);
      sql
        .prepare("UPDATE band_settings SET sounds=? WHERE room=?")
        .run(JSON.stringify(s.sounds), room);
      sql
        .prepare("UPDATE seats SET part=? WHERE room=? AND done=0 AND lease=?")
        .run(
          JSON.stringify({ notes: [], preset: s.sounds[g.mine] }),
          room,
          g.lease,
        );
    }
    assert.equal(room, g.room);
    const args = { room, lease: g.lease, part: tracks[g.mine] };
    const draft = await perform(db, uid, {
      action: "save",
      rev: g.rev,
      ...args,
    });
    const done = await perform(db, uid, {
      action: "submit",
      ...args,
      rev: draft.rev,
      alias: actors[j],
      title: s.title,
    });
    assert.equal(done.finished, j + 1);
    assert.equal(done.theme, today.theme);
    assert.equal(
      !!sql.prepare("SELECT day FROM releases WHERE room=?").get(room).day,
      j === 3,
    );
  }
  console.log(s.title, room);
}
sql.close();
console.log(today.date, today.theme);
if (!process.argv.includes("--seed-only")) {
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      existsSync(".next/BUILD_ID") ? "start" : "dev",
      "-H",
      "127.0.0.1",
      "-p",
      "3146",
    ],
    { stdio: "inherit" },
  );
  server.on("exit", (code) => {
    process.exitCode = code ?? 0;
  });
  console.log("Open " + url + "/feed or " + url + "/discover");
}
