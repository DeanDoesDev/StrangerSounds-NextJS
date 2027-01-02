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
import "./progress.css";
import type { artistProgress } from "../../lib/progress.mjs";
type Artist = {
  look: number;
  shelf: boolean;
  showStreak: boolean;
  handle: string;
  avatar: number;
  bio: string;
};
type Stats = {
  artist: Artist;
  progress: ReturnType<typeof artistProgress>;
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
function PartStatus({ progress: g }: { progress: Stats["progress"] }) {
  const part = g.lastPart;
  if (!part && g.xp) return null;
  const status: Record<string, string> = {
    waiting:
      "+5 XP earned · " +
      part?.finished +
      "/4 parts in. Earn another 20 XP when the song is complete.",
    unlinked:
      "+5 XP earned privately. Link your profile next time for the completion bonus.",
    private: "+5 XP earned privately for your part in an invite-only band.",
    silent:
      "This track was silent. Add notes and turn up the volume to earn XP.",
    unavailable:
      "+5 XP earned. This song doesn’t qualify for a completion bonus.",
    counted: "+5 XP for submitting and +20 XP for finishing the song together.",
  };
  return (
    <div className="xpStatus">
      <b>
        {part
          ? "Latest part · " + ["Drums", "Bass", "Piano", "Lead"][part.seat]
          : "Your first 5 XP"}
      </b>
      <span>
        {part
          ? status[part.reason]
          : "Submit an audible part in any band to earn 5 XP right away."}
      </span>
      {part?.reason === "waiting" && <a href="/bands">My bands →</a>}
    </div>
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
      showStreak: false,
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
          <label className="streakOption">
            <input
              type="checkbox"
              checked={draft.showStreak}
              onChange={(e) =>
                change({ ...draft, showStreak: e.target.checked })
              }
            />
            <span>
              Show my daily streak on my profile
              <small>Optional. Taking a break never costs XP.</small>
            </span>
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
  const { artist: a, songs, streak, progress: g } = data;
  const wins = songs.filter((s) => s.place),
    likes = songs.reduce((v, s) => v + (s.votes || 0), 0);
  const genres = Array.from(new Set(songs.map((s) => s.genre)))
    .map((g) => [g, songs.filter((s) => s.genre === g).length] as const)
    .sort((a, b) => b[1] - a[1]);
  const roles = names.map(
    (n) => songs.filter((s) => names[s.seat] === n).length,
  );
  const badges = [
    ["First Single", "Release your first credited band song", g.counted >= 1],
    ["Debut Album", "Get a song on a daily album", g.albumCount >= 1],
    [
      "Jack of All Trades",
      "Release a song in each role · " + g.roles + "/4",
      g.roles === 4,
    ],
    [
      "Recording Artist",
      "Earn collaboration XP on 10 songs · " + Math.min(g.counted, 10) + "/10",
      g.counted >= 10,
    ],
    ["Chart Topper", "Take first place on a daily album", g.chartTopper],
    [
      "Founding Member",
      "Be among the first 100 artist profiles and release a credited song",
      g.founder && g.counted > 0,
    ],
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
    ...(a.showStreak
      ? [["Hot streak", "Play 7 days in a row", data.longest >= 7] as const]
      : []),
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
                backgroundColor:
                  "color-mix(in srgb, " +
                  colors[a.look] +
                  " 8%, var(--surface))",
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
            <button onClick={() => share("@" + a.handle + " on Oddband", path)}>
              <Share2 /> Share
            </button>
          </div>
        </div>
      </div>
      <section className="artistProgress" aria-label="Artist progress">
        <div className="progressTop">
          <strong>Level {g.level}</strong>
          <span>{g.xp.toLocaleString()} total XP</span>
          <small>
            {g.levelSize - g.toward} XP to level {g.level + 1}
          </small>
        </div>
        <progress
          aria-label={"Progress toward level " + (g.level + 1)}
          max={g.levelSize}
          value={g.toward}
        />
        {data.own && <PartStatus progress={g} />}
        <div className="progressBottom">
          <details>
            <summary>How to earn XP</summary>
            <ul className="xpRates">
              <li>
                <b>+5 XP</b>
                <span>
                  Every audible part you submit, including private bands
                </span>
              </li>
              <li>
                <b>+20 XP</b>
                <span>
                  Every finished public song with your audible part credited to
                  your profile
                </span>
              </li>
              <li>
                <b>+5 XP</b>
                <span>
                  Once per submission day with a qualifying finished song
                </span>
              </li>
              <li>
                <b>+25 XP</b>
                <span>
                  Once per daily album featuring your qualifying songs
                </span>
              </li>
            </ul>
            <p>
              No limit on parts or songs. The daily bonus resets with the theme.
              Public totals only include credited, finished public songs.
            </p>
            {g.xp > 0 && (
              <p>
                Earned so far · {g.breakdown.submissions} XP from parts ·{" "}
                {g.breakdown.collaborations} XP from finished songs ·{" "}
                {g.breakdown.participation} XP from daily bonuses ·{" "}
                {g.breakdown.albums} XP from albums
              </p>
            )}
          </details>
          <a
            href="#achievements"
            onClick={() =>
              document.getElementById("achievements")?.setAttribute("open", "")
            }
          >
            <Trophy size={15} />
            {badges.filter((b) => b[2]).length} / {badges.length} achievements
          </a>
        </div>
        {a.showStreak && (
          <p className="streakLine">
            {streak
              ? streak + " day" + (streak === 1 ? "" : "s") + " in a row"
              : "No current streak"}{" "}
            · Best {data.longest} {data.longest === 1 ? "day" : "days"}
          </p>
        )}
      </section>
      <div className="artistStats">
        {[
          ["Public songs", songs.length],
          ["Final votes", likes],
          ["Album features", wins.length],
          ["Days played", g.activeDays],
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
                className="ssRow artistBadge"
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
        </div>
      </div>
    </main>
  );
}
