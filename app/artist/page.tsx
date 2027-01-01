"use client";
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
import { names, colors } from "../store";
import { share } from "../shared/share";
import "../shared/show.css";
type Artist = { handle: string; avatar: number; bio: string };
type Stats = {
  artist: Artist;
  own: boolean;
  longest: number;
  streak: number;
  songs: {
    room: string;
    title: string;
    day: string;
    place: number;
    seat: number;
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
    [draft, change] = useState({ handle: "", avatar: 0, bio: "" }),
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
  const nav = (
    <nav>
      <a href="/" className="brand">
        <span>
          <AudioWaveform />
        </span>
        StrangerSounds
      </a>
      <a href="/discover">Discover</a>
      <a href="/dashboard">Dashboard</a>
    </nav>
  );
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
      <div className="artistHero">
        {portrait(a.avatar)}
        <div>
          <h1>@{a.handle}</h1>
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
                "↗"
              )}
            </a>
          ))}
          <h2 id="achievements">Achievements</h2>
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
        </div>
        <div>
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
