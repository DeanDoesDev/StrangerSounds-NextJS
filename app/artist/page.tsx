"use client";
import { Nav } from "../shared/Pocket";
import { useEffect, useState } from "react";
import {
  AudioWaveform,
  Trophy,
  Share2,
  Disc3,
  Headphones,
  Drum,
  Music2,
  Piano,
  Radio,
  Lock,
} from "lucide-react";
import { Login } from "../shared/Login";
import { names, colors, presets } from "../store";
import { share } from "../shared/share";
import "../shared/show.css";
type Artist = {
  look: number;
  shelf: boolean;
  handle: string;
  avatar: number;
  bio: string;
};
type Stats = {
  artist: Artist;
  unique: number;
  repeat: boolean;
  solo: boolean;
  genreCount: number;
  partners: { handle: string; n: number }[];
  records: { title: string; room: string }[];
  combos?: { title: string; score: number; sounds: string; room: string };
  own: boolean;
  longest: number;
  streak: number;
  songs: {
    room: string;
    title: string;
    day: string;
    place: number;
    seat: number;
    preset: number;
    cheers: number;
    rescue: number;
    genre: string;
    votes: number | null;
  }[];
};
const icons = [Headphones, Drum, Music2, Piano, Radio, Disc3];
function portrait(n: number) {
  const Icon = icons[n % 6];
  return (
    <i style={{ background: colors[Math.floor(n / 6)] }}>
      <Icon />
    </i>
  );
}
export default function ArtistPage() {
  const [data, set] = useState<Stats>(),
    [editing, edit] = useState(false),
    [draft, change] = useState({
      handle: "",
      avatar: 0,
      bio: "",
      look: 0,
      shelf: false,
    }),
    [error, fail] = useState(""),
    [login, ask] = useState(false),
    [busy, wait] = useState(false);
  useEffect(() => {
    fetch("/api/artist" + location.search)
      .then(async (r) => {
        if (r.status === 401) return ask(true);
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        if (d.create) return edit(true);
        set(d);
        change(d.artist);
        if (location.hash === "#achievements")
          requestAnimationFrame(() =>
            document.getElementById("achievements")?.scrollIntoView(),
          );
      })
      .catch((e) => fail(e.message));
  }, []);
  const nav = <Nav page="/artist" />;
  if (login)
    return (
      <Login
        signup={false}
        destination="/artist"
        close={() => location.assign("/")}
      />
    );
  if (editing)
    return (
      <main className="ssShow">
        {nav}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            try {
              const r = await fetch("/api/artist", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(draft),
              });
              if (!r.ok) throw Error((await r.json()).error);
              location.assign("/artist");
            } catch (e) {
              fail((e as Error).message);
              wait(false);
            }
          }}
        >
          <h1>Your artist profile</h1>
          <p>
            Choose a public name and avatar. Tick the profile box when
            submitting a part to add that song to your discography. Changing
            your username updates linked credits and your profile URL.
          </p>
          <label>
            Username
            <input
              required
              pattern="[a-zA-Z0-9_]{3,22}"
              maxLength={22}
              value={draft.handle}
              placeholder="3–22 letters, numbers or underscores"
              onChange={(e) => change({ ...draft, handle: e.target.value })}
            />
          </label>
          <label>
            Bio
            <input
              value={draft.bio}
              maxLength={160}
              placeholder="What do you play?"
              onChange={(e) => change({ ...draft, bio: e.target.value })}
            />
          </label>
          <label>
            Artist style
            <select
              style={{
                display: "block",
                background: "#292930",
                padding: 12,
                width: "100%",
              }}
              value={draft.look}
              onChange={(e) => change({ ...draft, look: +e.target.value })}
            >
              {[
                "Classic",
                "Mint · First take",
                "Orchid · Session player",
                "Rose · Headliner",
              ].map((name, i) => (
                <option
                  value={i}
                  key={name}
                  disabled={(data?.songs.length || 0) < [0, 1, 5, 10][i]}
                >
                  {name} · {[0, 1, 5, 10][i]} songs
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "flex", gap: 8, marginTop: 16 }}>
            <input
              style={{ width: "auto", margin: 0 }}
              type="checkbox"
              checked={draft.shelf}
              onChange={(e) => change({ ...draft, shelf: e.target.checked })}
            />{" "}
            Show saved records on my public profile
          </label>
          <div className="portraits">
            {Array.from({ length: 24 }, (_, i) => (
              <button
                type="button"
                key={i}
                aria-label={"Avatar " + (i + 1)}
                aria-pressed={draft.avatar === i}
                onClick={() => change({ ...draft, avatar: i })}
              >
                {portrait(i)}
              </button>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="sun" disabled={busy}>
            Save profile
          </button>
        </form>
      </main>
    );
  if (!data)
    return (
      <main className="ssShow">
        {nav}
        {error || "Opening profile…"}
      </main>
    );
  const { artist: a, songs, streak } = data;
  const wins = songs.filter((s) => s.place),
    likes = songs.reduce((v, s) => v + (s.votes || 0), 0);
  const genres = Array.from(new Set(songs.map((s) => s.genre)))
    .map((g) => [g, songs.filter((s) => s.genre === g).length] as const)
    .sort((a, b) => b[1] - a[1]);
  const roles = names.map(
    (n) => songs.filter((s) => names[s.seat] === n).length,
  );
  const badges = [
    ["Genre tourist", "Explore 10 genres", genres.length >= 10],
    ["Bass addict", "Finish 25 basslines", roles[1] >= 25],
    [
      "Platinum record",
      "100 votes on one song",
      songs.some((s) => (s.votes || 0) >= 100),
    ],
    [
      "Session musician",
      "Play with 100 different strangers",
      data.unique >= 100,
    ],
    ["Encore", "Collaborate with someone twice", data.repeat],
    ["Vinyl collector", "Make 10 albums", wins.length >= 10],
    ["World tour", "Explore every genre", genres.length >= data.genreCount],
    [
      "The comeback",
      "Place after ten consecutive misses",
      songs.some(
        (s, i) =>
          s.place &&
          songs.slice(i + 1, i + 11).filter((t) => !t.place && t.votes !== null)
            .length === 10,
      ),
    ],
    ["Closer", "Finish a rescue song", songs.some((s) => s.rescue)],
    ...(data.own
      ? [
          [
            "One man band",
            "Save a solo song with all four parts",
            data.solo,
          ] as const,
        ]
      : []),
    ["First take", "Finish a song", songs.length > 0],
    ["Hot streak", "Play 7 days in a row", data.longest >= 7],
    ["On the record", "Make a daily album", !!wins.length],
    ["All-rounder", "Play all four roles", roles.every(Boolean)],
    ["Chart topper", "Finish first", wins.some((s) => s.place === 1)],
    ["Crowd favorite", "Collect 100 votes", likes >= 100],
  ] as const;
  const path = "/artist?name=" + a.handle;
  return (
    <main className="ssShow">
      {nav}
      <div
        className="artistHero"
        style={
          a.look
            ? {
                border: "2px solid " + colors[a.look],
                color: colors[a.look],
                backgroundImage:
                  "linear-gradient(95deg,#19171ff0,#15151b66),url(/album-art/" +
                  (a.look + 2) +
                  ".webp)",
              }
            : {}
        }
      >
        {portrait(a.avatar)}
        <div>
          <h1>@{a.handle}</h1>
          {a.look > 0 && (
            <b>{["", "First take", "Session player", "Headliner"][a.look]}</b>
          )}
          <p>{a.bio}</p>
          <div className="ssButtons">
            {data.own && (
              <button onClick={() => edit(true)}>Edit profile</button>
            )}
            <button
              onClick={() => share("@" + a.handle + " on StrangerSounds", path)}
            >
              <Share2 /> Share
            </button>
          </div>
        </div>
      </div>
      <div className="artistStats">
        {[
          ["Public songs", songs.length],
          ["Final votes", likes],
          ["Album features", wins.length],
          ["Day streak", streak],
        ].map(([name, v]) => (
          <div key={name}>
            <small>{name}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <div className="ssCols">
        <div>
          <h2>Discography</h2>
          {!songs.length && (
            <p>
              No linked releases yet. Private sessions, solo tracks and
              anonymous parts stay off this page.
            </p>
          )}
          {songs.map((s) => (
            <a key={s.room} className="ssRow" href={"/listen?id=" + s.room}>
              <Disc3 style={{ color: colors[s.seat] }} />
              <div>
                <b>{s.title}</b>
                <small>
                  {s.genre} · {names[s.seat]} · {s.day}
                </small>
              </div>
              {s.place ? (
                <strong>#{s.place}</strong>
              ) : s.votes !== null ? (
                s.votes + " ♥"
              ) : (
                "›"
              )}
            </a>
          ))}
          <details
            id="achievements"
            className="pulse25"
            open={
              typeof window !== "undefined" && location.hash === "#achievements"
            }
          >
            <summary>
              Achievements · {badges.filter((b) => b[2]).length}/{badges.length}
            </summary>
            <p>Share any unlocked badge.</p>
            {badges.map(([name, info, on]) => (
              <button
                className="ssRow"
                key={name}
                disabled={!on}
                onClick={() =>
                  share(
                    "@" + a.handle + " unlocked " + name + " · " + info,
                    path + "#achievements",
                  )
                }
              >
                {on ? <Trophy /> : <Lock />}
                <div>
                  {name}
                  <small>{info}</small>
                </div>
                {on && <Share2 />}
              </button>
            ))}
          </details>
        </div>
        <div>
          <h2>Musical passport</h2>
          <p>
            {genres.length} / {data.genreCount} genres · {data.unique}{" "}
            collaborators · {songs.reduce((n, s) => n + s.cheers, 0)} reactions
          </p>
          {names.map((name, i) => (
            <details key={i}>
              <summary
                style={{ padding: 10, cursor: "pointer", color: colors[i] }}
              >
                {name} ·{" "}
                {
                  new Set(
                    songs.filter((s) => s.seat === i).map((s) => s.preset),
                  ).size
                }{" "}
                / {presets[i].length}
              </summary>
              {presets[i].map((v, j) => (
                <small key={v}>
                  {songs.some((s) => s.seat === i && s.preset === j)
                    ? "✓"
                    : "○"}{" "}
                  {v}
                </small>
              ))}
            </details>
          ))}
          {data.partners.length > 0 && (
            <>
              <h2>Collaborators</h2>
              {data.partners.map((p) => (
                <a
                  className="ssRow"
                  key={p.handle}
                  href={"/artist?name=" + p.handle}
                >
                  @{p.handle} · {p.n} songs
                </a>
              ))}
            </>
          )}
          {data.combos && (
            <>
              <h2>Top collaboration</h2>
              <a className="ssRow" href={"/listen?id=" + data.combos.room}>
                <div>
                  {data.combos.title} · {data.combos.score} votes
                  <small>
                    {JSON.parse(data.combos.sounds)
                      .map((v: number, j: number) => presets[j][v])
                      .join(" · ")}
                  </small>
                </div>
              </a>
            </>
          )}
          {data.records.length > 0 && (
            <>
              <h2>Record shelf</h2>
              {data.records.map((t) => (
                <a className="ssRow" href={"/listen?id=" + t.room} key={t.room}>
                  <Disc3 />
                  {t.title}
                </a>
              ))}
            </>
          )}
          <h2>Instruments</h2>
          {roles.map((n, i) => (
            <div className="ssRow" key={i}>
              <span style={{ color: colors[i] }}>{names[i]}</span>
              <meter min={0} max={songs.length || 1} value={n} />
              {n}
            </div>
          ))}
          <h2>Genres</h2>
          {genres.map(([g, n]) => (
            <div className="ssRow" key={g}>
              <div>{g}</div>
              {n}
            </div>
          ))}
          <p>
            Best streak · {data.longest} days. Streaks count days with a
            profile-linked submission, using Vancouver time.
          </p>
        </div>
      </div>
    </main>
  );
}
