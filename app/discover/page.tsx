"use client";
import { Nav } from "../shared/Pocket";
import { useState, useEffect, useRef } from "react";
import {
  AudioWaveform,
  Disc3,
  Clock3,
  Trophy,
  Heart,
  Play,
  Square,
  Users,
  Headphones,
  ChevronDown,
  LoaderCircle,
  ArrowUpRight,
} from "lucide-react";
import { names, colors, initial, type Song } from "../store";
import { share } from "../shared/share";
import { call, songURL } from "../shared/bandClient";
import { Login } from "../shared/Login";
import * as audio from "../audio";
import "./discover.css";

type Entry = {
  room: string;
  title: string;
  genre: string;
  theme: string;
  bpm: number;
  mine: number;
  liked: number;
  place: number | null;
  score: number;
  credits: { seat: number; alias: string; handle?: string }[];
};
type Album = { day: string; themes: string; tracks: number };
type Data = {
  date: string;
  voting: string;
  selected?: string;
  member: boolean;
  theme: string;
  archive: Album[];
  tracks: Entry[];
  now: number;
  until: number;
};
const date = (d: string) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const coverColor = (theme: string) =>
  ["#62afff", "#61dbd3", "#98caff", "#97adff"][
    Array.from(theme).reduce((n, c) => n + c.charCodeAt(0), 0) % 4
  ];
function remaining(sec: number) {
  return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export default function Discover() {
  const [data, set] = useState<Data>(),
    [error, fail] = useState(""),
    [seconds, tick] = useState(0),
    [login, ask] = useState(false),
    [loading, load] = useState(""),
    [playing, play] = useState(""),
    [progress, seek] = useState(0),
    [busy, wait] = useState(""),
    [all, queue] = useState(false);
  const epoch = useRef(0);
  function stop() {
    epoch.current++;
    audio.stop(true);
    play("");
    load("");
    seek(0);
    queue(false);
  }
  useEffect(() => {
    let alive = true,
      version = 0,
      until = 0,
      next = 0;
    const param = new URLSearchParams(location.search).get("day");
    const day = param === "vote" ? "" : param || "today";
    async function refresh() {
      const id = ++version;
      try {
        const r = await fetch("/api/discover?day=" + encodeURIComponent(day), {
          cache: "no-store",
        });
        if (!r.ok) throw Error();
        const result: Data = await r.json();
        if (!alive || version !== id) return;
        until = Date.now() + result.until - result.now;
        tick(Math.ceil((until - Date.now()) / 1000));
        set(result);
        fail("");
        if (location.hash)
          requestAnimationFrame(() =>
            document
              .getElementById(location.hash.slice(1))
              ?.scrollIntoView({ block: "center" }),
          );
      } catch {
        if (alive)
          fail("Couldn’t refresh the collection. Reload to try again.");
      }
    }
    void refresh();
    const onFocus = () => {
      if (day === "today") void refresh();
    };
    window.addEventListener("focus", onFocus);
    const follow = setInterval(() => {
      if (!document.hidden) onFocus();
    }, 20000);
    const timer = setInterval(() => {
      if (!until) return;
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      tick(left);
      if (!left && Date.now() >= next) {
        next = Date.now() + 15000;
        stop();
        void refresh();
      }
    }, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
      clearInterval(follow);
      window.removeEventListener("focus", onFocus);
      epoch.current++;
      audio.stop(true);
    };
  }, []);
  async function listen(index: number, continuous = false) {
    const t = data!.tracks[index];
    const cancel = playing === t.room || loading === t.room;
    stop();
    if (cancel && !continuous) return;
    fail("");
    const id = epoch.current;
    load(t.room);
    queue(continuous);
    try {
      await audio.ready();
      const response = await fetch("/api/discover?room=" + t.room);
      if (!response.ok) throw Error();
      const raw = await response.json();
      if (id !== epoch.current) return;
      const song: Song = {
        ...initial,
        bars: 8,
        bpm: raw.bpm,
        tracks: initial.tracks.map((track, i) => ({
          ...track,
          ...raw.parts[i],
        })),
      };
      let started = false;
      await audio.start(
        (n) => {
          if (id !== epoch.current) return;
          if (started && n === 0) {
            if (continuous && index + 1 < data!.tracks.length)
              void listen(index + 1, true);
            else stop();
            return;
          }
          started = true;
          seek((n + 1) / 128);
        },
        [],
        null,
        () => song,
      );
      if (epoch.current === id) {
        load("");
        play(t.room);
      }
    } catch {
      if (epoch.current === id) {
        stop();
        fail("Couldn’t play this track. Check your connection and try again.");
      }
    }
  }
  async function vote(t: Entry) {
    if (!data?.member) {
      ask(true);
      return;
    }
    wait(t.room);
    fail("");
    try {
      await call("vote", { room: t.room, on: !t.liked });
      set(
        (old) =>
          old && {
            ...old,
            tracks: old.tracks.map((x) =>
              x.room === t.room ? { ...x, liked: +!t.liked } : x,
            ),
          },
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait("");
    }
  }
  const today = !!data && data.selected === data.date,
    voting = !!data && data.selected === data.voting,
    album = !today && !voting;
  const tracks = data?.tracks ?? [];
  const themes = [...new Set(tracks.map((t) => t.theme))];
  const theme =
    themes.length === 1
      ? themes[0]
      : themes.length > 1
        ? "Across the themes"
        : today
          ? data?.theme
          : album
            ? "Daily album"
            : "Community picks";
  return (
    <main className="discover">
      <Nav
        page="/discover"
        account={
          !data?.member ? (
            <button onClick={() => ask(true)}>Sign in</button>
          ) : null
        }
      />
      <div className="browse25">
        <a href="/discover" aria-current={today ? "page" : undefined}>
          Today
        </a>
        <a href="/discover?day=vote" aria-current={voting ? "page" : undefined}>
          Vote
        </a>
        <a href="/discover?day=album" aria-current={album ? "page" : undefined}>
          Albums
        </a>
        <a href="/feed">Song feed</a>
      </div>
      {error && (
        <p role="alert">
          {error} <a href="">Reload</a>
        </p>
      )}
      {!data ? (
        <p role="status">Opening Discover…</p>
      ) : (
        <>
          <h1>{album ? "Daily albums" : "Discover"}</h1>
          <div
            className="releaseHero"
            style={{
              backgroundColor:
                "color-mix(in srgb, " +
                coverColor(theme || "") +
                " 7%, var(--surface))",
            }}
          >
            <b>
              {album
                ? "Community top 10"
                : today
                  ? "Just finished"
                  : "Voting open"}{" "}
              {data.selected && " · " + date(data.selected)}
            </b>
            <h2>{theme}</h2>
            <p>
              {album
                ? "The most voted songs from each day, in order."
                : today
                  ? "Listen now. Voting opens tomorrow."
                  : "Vote for as many favorites as you like. The top 10 make tomorrow’s album."}
            </p>
            <div>
              {!!tracks.length && (
                <button onClick={() => (all ? stop() : void listen(0, true))}>
                  {all ? <Square /> : <Play />}
                  {all ? "Stop" : "Play all"}
                </button>
              )}
              {!album && (
                <span title="Vancouver midnight">
                  <Clock3 size={17} /> {today ? "Opens" : "Closes"} in{" "}
                  {remaining(seconds)}
                </span>
              )}
            </div>
          </div>
          <div className="releases">
            <div>
              <h3>
                {album
                  ? "Tracklist"
                  : today
                    ? "Today’s releases"
                    : "In the running"}{" "}
                · {tracks.length}
              </h3>
              {!tracks.length && (
                <div className="releaseEmpty">
                  <Headphones />
                  <h3>
                    {album
                      ? "No albums yet"
                      : today
                        ? "No songs finished yet"
                        : "No songs to vote on yet"}
                  </h3>
                  <p>
                    {album
                      ? "Albums appear after a full voting day."
                      : today
                        ? "Be part of today’s first release."
                        : "Yesterday had no new releases. Songs completed today open for voting at midnight in Vancouver."}
                  </p>
                  <a href={today ? "/multiplayer" : "/discover?day=today"}>
                    {today ? "Join a band" : "Hear today’s songs"}
                  </a>
                </div>
              )}
              {tracks.map((t, j) => (
                <div className="release" key={t.room} id={t.room}>
                  <div className="releaseLine">
                    {album && <b>#{t.place}</b>}
                    <button
                      className="spinPlay"
                      aria-label={
                        (playing === t.room ? "Stop " : "Play ") + t.title
                      }
                      onClick={() => void listen(j)}
                    >
                      {loading === t.room ? (
                        <LoaderCircle />
                      ) : playing === t.room ? (
                        <Square />
                      ) : (
                        <Play />
                      )}
                    </button>
                    <div className="trackLabel">
                      <a href={"/listen?id=" + t.room}>
                        <strong>{t.title}</strong>
                      </a>
                      <small>
                        {t.genre} · {t.bpm} BPM · {t.theme}
                      </small>
                    </div>
                    {album ? (
                      <span>
                        <Heart size={16} /> {t.score}
                      </span>
                    ) : t.mine ? (
                      <a href={songURL(t.room)} className="own25">
                        Your band
                      </a>
                    ) : voting ? (
                      <button
                        className="vote"
                        aria-pressed={!!t.liked}
                        disabled={!!busy}
                        onClick={() => void vote(t)}
                      >
                        <Heart fill={t.liked ? "currentColor" : "none"} />
                        {t.liked ? "Voted" : "Vote"}
                      </button>
                    ) : null}
                  </div>
                  {playing === t.room && <progress max={1} value={progress} />}
                  <a
                    style={{
                      float: "right",
                      fontSize: 13,
                      color: "var(--gold)",
                    }}
                    href={"/listen?id=" + t.room}
                  >
                    Watch & share
                  </a>
                  <details>
                    <summary>
                      <Users size={14} /> Credits <ChevronDown size={15} />
                    </summary>
                    <div>
                      {names.map((name, k) => (
                        <div key={name}>
                          <b style={{ color: colors[k] }}>{name}</b>
                          {t.credits
                            .filter((c) => c.seat === k)
                            .map((c) =>
                              c.handle ? (
                                <a key={k} href={"/artist?name=" + c.handle}>
                                  {c.alias}
                                </a>
                              ) : (
                                c.alias
                              ),
                            )}
                        </div>
                      ))}
                    </div>
                    <a href={songURL(t.room)}>
                      Open in studio or report <ArrowUpRight size={14} />
                    </a>
                  </details>
                </div>
              ))}
            </div>
            <aside>
              {album && tracks.length > 0 ? (
                <button
                  onClick={() =>
                    share(
                      "StrangerSounds · " + theme,
                      "/discover?day=" + data.selected,
                    )
                  }
                >
                  Share album
                </button>
              ) : null}
              <h3>
                <Disc3 /> Album archive
              </h3>
              {!data.archive.length && (
                <p>Check back after voting closes for the first daily album.</p>
              )}
              {data.archive.map((a) => (
                <a
                  className="archiveRow"
                  aria-current={data.selected === a.day ? "page" : undefined}
                  href={"/discover?day=" + a.day}
                  key={a.day}
                >
                  <i
                    style={{
                      backgroundColor: coverColor(a.themes),
                      backgroundImage:
                        "radial-gradient(circle, #211c2a 5%, transparent 6% 16%,#211c2a 17% 53%,transparent 54%)",
                    }}
                  />
                  <div>
                    {date(a.day)}
                    <small>
                      {a.themes.includes(",") ? "Mixed themes" : a.themes} ·{" "}
                      {a.tracks} tracks
                    </small>
                  </div>
                </a>
              ))}
              <h3>
                <Trophy /> How it works
              </h3>
              <p>
                Songs compete by finish date. Each band keeps its original
                prompt. Voting runs the next full Vancouver day, with one vote
                per account per other band’s song. Totals stay hidden until
                results. Ties use the band’s random ID.
              </p>
            </aside>
          </div>
        </>
      )}
      {login && (
        <Login
          signup={false}
          close={() => ask(false)}
          destination={location.pathname + location.search}
        />
      )}
    </main>
  );
}
