"use client";
import { localTime } from "../shared/localTime";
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
import { Sleeve } from "./Sleeve";
import "./discover.css";

type Entry = {
  room: string;
  themeDay?: string;
  late: number;
  day: string;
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
type Album = {
  released: string;
  themeCount: number;
  day: string;
  themes: string;
  tracks: number;
};
type Data = {
  prompt?: string;
  featured?: string;
  released?: string;
  opens: number;
  acceptingVotes: boolean;
  albumDay: string;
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
  new Date(d + "T12:00:00Z").toLocaleDateString(undefined, {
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
  const voteVersion = useRef(0);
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
      const id = ++version,
        voteAtStart = voteVersion.current;
      try {
        const r = await fetch("/api/discover?day=" + encodeURIComponent(day), {
          cache: "no-store",
        });
        if (!r.ok) throw Error();
        const result: Data = await r.json();
        if (!alive || version !== id || voteAtStart !== voteVersion.current)
          return;
        const grace =
          !result.acceptingVotes &&
          (result.selected === result.voting ||
            result.tracks.some((t) => t.day === result.voting && !t.late));
        until =
          Date.now() +
          (grace && result.selected !== result.date
            ? result.opens
            : result.until) -
          result.now;
        tick(Math.ceil((until - Date.now()) / 1000));
        // Keep the order steady while listening. Only rotate on a new visit.
        set((old) => {
          if (
            !old ||
            old.selected !== result.selected ||
            (result.selected !== result.voting &&
              result.selected !== result.date) ||
            result.prompt
          )
            return result;
          const order = new Map(old.tracks.map((t, i) => [t.room, i]));
          result.tracks.sort(
            (a, b) =>
              (order.get(a.room) ?? Infinity) - (order.get(b.room) ?? Infinity),
          );
          return result;
        });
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
      if (!document.hidden) void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("online", onFocus);
    const follow = setInterval(() => {
      if (
        !document.hidden &&
        (day === "today" || day.startsWith("theme-") || day === "")
      )
        onFocus();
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
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("online", onFocus);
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
        bars: raw.bars ?? 8,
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
          seek((n + 1) / (song.bars * 16));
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
      voteVersion.current++;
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
  const prompt = data?.prompt,
    today = !prompt && !!data && data.selected === data.date,
    voting = !prompt && !!data && data.selected === data.voting,
    album = !prompt && !today && !voting;
  const tracks = data?.tracks ?? [];
  const featured = tracks.find((t) => t.room === data?.featured);
  const grace = voting && !data?.acceptingVotes;
  const total = tracks.reduce((n, t) => n + (t.score || 0), 0);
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
        <a href="/feed?tab=Saved">Favourites</a>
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
            {album && data.selected && !!tracks.length && (
              <Sleeve day={data.selected} />
            )}
            <b>
              {prompt
                ? "Daily theme"
                : album
                  ? data.released && tracks.length
                    ? (data.selected === data.albumDay
                        ? "Out today"
                        : "From the archive") +
                      " · " +
                      date(data.released)
                    : "Community albums"
                  : today
                    ? "Just finished"
                    : grace
                      ? "Finishing hour"
                      : "Voting open"}{" "}
              {data.selected && !album && " · " + date(data.selected)}
            </b>
            <h2>{theme}</h2>
            <p>
              {prompt ? (
                "Songs started on this day, even if the band finished later."
              ) : album ? (
                tracks.length ? (
                  <>
                    {tracks.length} {tracks.length === 1 ? "track" : "tracks"} ·{" "}
                    {total} {total === 1 ? "vote" : "votes"} on this record
                    <br />
                    <a href={"/discover?day=theme-" + data.selected}>
                      All songs from {date(data.selected!)} ↗
                    </a>
                  </>
                ) : (
                  "A new record drops after each day of voting."
                )
              ) : today ? (
                "Newly finished songs. Follow a theme to hear every band that played it."
              ) : grace ? (
                `Bands have until ${localTime(data.opens)} to finish. Every song gets the same voting window.`
              ) : (
                `Choose your favourites before ${localTime(data.until)}. Up to ten songs make the next record.`
              )}
            </p>
            <div>
              {today && (
                <a href={"/discover?day=theme-" + data.date}>Today’s theme ↗</a>
              )}
              {!!tracks.length && (
                <button onClick={() => (all ? stop() : void listen(0, true))}>
                  {all ? <Square /> : <Play />}
                  {all ? "Stop" : album ? "Play album" : "Play all"}
                </button>
              )}
              {!album && !prompt && (
                <span title={localTime(grace ? data.opens : data.until)}>
                  <Clock3 size={17} />{" "}
                  {today
                    ? "New theme"
                    : grace
                      ? "Voting opens"
                      : "Voting closes"}{" "}
                  in {remaining(seconds)}
                </span>
              )}
            </div>
          </div>
          {album &&
            data.selected &&
            data.selected !== data.albumDay &&
            data.archive[0]?.day === data.selected &&
            tracks.length > 0 && (
              <p className="quietDay">
                No record dropped today. You’re listening to an earlier release.
              </p>
            )}
          {featured && (
            <section className="featuredCut" aria-label="Featured song">
              <div>
                <small>
                  {featured.score ? "Community pick" : "Featured track"}
                </small>
                <a href={"/listen?id=" + featured.room}>
                  <strong>{featured.title}</strong>
                </a>
                <small>
                  {featured.credits.map((c) => c.alias).join(" · ")}
                </small>
              </div>
              <button onClick={() => void listen(tracks.indexOf(featured))}>
                {playing === featured.room ? <Square /> : <Play />}
                {playing === featured.room ? "Stop" : "Listen"}
              </button>
            </section>
          )}
          {album && tracks.length > 0 && (
            <p className="albumDate">
              Created {date(data.selected!)} · Released {date(data.released!)}
            </p>
          )}
          <div className="releases">
            <div>
              <h3>
                {prompt
                  ? "Theme collection"
                  : album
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
                    {prompt
                      ? "No songs yet"
                      : album
                        ? "No albums yet"
                        : today
                          ? "No songs finished yet"
                          : "No songs to vote on yet"}
                  </h3>
                  <p>
                    {prompt
                      ? "Check back when more bands have finished."
                      : album
                        ? "Albums appear after a full voting day."
                        : today
                          ? "Be part of today’s first release."
                          : grace
                            ? `Bands can still finish before ${localTime(data.opens)}.`
                            : "No eligible songs for this theme. Hear new releases or start a band."}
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
                        {t.genre} · {t.bpm} BPM
                        {album ? (
                          " · " + t.credits.map((c) => c.alias).join(" · ")
                        ) : voting || prompt ? null : t.themeDay ? (
                          <a href={"/discover?day=theme-" + t.themeDay}>
                            {" · "}
                            {t.theme} ↗
                          </a>
                        ) : (
                          " · " + t.theme
                        )}
                      </small>
                      {!!t.late && <small>After cutoff · Listen only</small>}
                    </div>
                    {album ? (
                      <span>
                        <Heart size={16} /> {t.score}
                      </span>
                    ) : t.mine ? (
                      <a href={songURL(t.room)} className="own25">
                        Your band
                      </a>
                    ) : t.day === data.voting &&
                      data.acceptingVotes &&
                      !t.late ? (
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
                    Watch & export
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
                      "Oddband · " + theme,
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
                  <Sleeve mini day={a.day} />
                  <div>
                    {date(a.released)}
                    <small>
                      {a.themeCount > 1 ? "Mixed themes" : a.themes} ·{" "}
                      {a.tracks} {a.tracks === 1 ? "track" : "tracks"}
                    </small>
                  </div>
                </a>
              ))}
              <h3>
                <Trophy /> How it works
              </h3>
              <p>
                Day 1 · Start a band. The theme stays with it after the theme
                changes.
              </p>
              <p>
                Day 2 · Bands get one extra hour to finish. Later songs stay
                public outside the vote. Voting opens after that hour and closes
                at the next reset. Each account can vote once per other band’s
                song and undo it before closing.
              </p>
              <p>
                Day 3 · Up to ten tracks make the album. Ballots rotate and
                scores stay hidden until release. Ties use a separate random
                draw fixed for each song. Empty days skip a release.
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
