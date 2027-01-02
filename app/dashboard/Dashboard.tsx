"use client";
import { Nav } from "../shared/Pocket";
import { Community } from "../shared/Community";
import { AlbumNotices } from "../shared/AlbumNotices";
import { DailyTheme } from "../shared/DailyTheme";
import { useEffect, useRef, useState } from "react";
import {
  AudioWaveform,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Disc3,
  Headphones,
  Music2,
  Plus,
  Shuffle,
  UserRound,
  X,
} from "lucide-react";
import { Login } from "../shared/Login";
import { call, songURL, type Item } from "../shared/bandClient";
import { songs, studioURL, message, type Entry } from "../shared/songs";
import { initial, names } from "../store";
import "./dashboard.css";

export default function Dashboard({
  name,
  email,
}: {
  name: string;
  email: string;
}) {
  const [history, setHistory] = useState<Item[] | null>(null);
  const [recent, setRecent] = useState<Entry[] | null>(null);
  const [bandError, setBandError] = useState("");
  const [songError, setSongError] = useState("");
  const [account, setAccount] = useState(false);
  const [joining, setJoining] = useState(false);
  const [creating, setCreating] = useState(false);
  const [problem, setProblem] = useState("");
  const [createError, setCreateError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const who = (name.trim() || email.split("@")[0]).split(/\s+/)[0];
  const active = history?.find((b) => !b.done && b.pool);
  const latest = history?.reduce<Item | undefined>(
    (last, b) => (!last || b.joined > last.joined ? b : last),
    undefined,
  );
  const unread =
    history?.filter((b) => b.unread && b.finished === 4).length ?? 0;

  useEffect(() => {
    let version = 0;
    function refresh() {
      const id = ++version;
      call("history")
        .then(({ history }) => {
          if (id !== version) return;
          setHistory(history);
          setBandError("");
        })
        .catch((e) => {
          if (id !== version) return;
          if (e.message === "Sign in to join.") location.replace("/");
          else setBandError("Couldn't refresh band progress.");
        });
      songs<Entry[]>("list")
        .then((rows) => {
          if (id !== version) return;
          setRecent(rows.slice(0, 3));
          setSongError("");
        })
        .catch((e) => {
          if (id === version) setSongError(message(e));
        });
    }
    refresh();
    const interval = setInterval(() => {
      if (!document.hidden) refresh();
    }, 30000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      version++;
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  async function join() {
    if (joining) return;
    setJoining(true);
    setProblem("");
    try {
      const band = await call("match");
      location.assign(songURL(band.room));
    } catch (e) {
      setProblem((e as Error).message);
      setJoining(false);
    }
  }
  function openNew() {
    setCreateError("");
    dialog.current?.showModal();
    if (input.current) {
      input.current.value = "Untitled song";
      input.current.select();
    }
  }
  async function create() {
    const title = input.current?.value.trim();
    if (creating) return;
    if (!title) return setCreateError("Give your song a name.");
    setCreating(true);
    try {
      const song = {
        ...initial,
        tracks: initial.tracks.map((t) => ({ ...t, notes: [] })),
      };
      const saved = await songs("create", { title, song });
      location.assign(studioURL(saved.id));
    } catch (e) {
      setCreating(false);
      setCreateError(message(e));
    }
  }

  return (
    <main className="hub">
      <Nav
        page="/dashboard"
        unread={unread}
        account={
          <button
            className="hubAccount"
            aria-label="Your account"
            onClick={() => setAccount(true)}
          >
            <UserRound />
            {who}
          </button>
        }
      />
      <AlbumNotices items={history} />
      <div className="daily25">
        <div>
          <h1>Hey, {who}!</h1>
          <DailyTheme />
          <div className="ctas">
            <button className="sun" onClick={join} disabled={joining}>
              <Shuffle />
              {joining
                ? "Finding a band…"
                : active
                  ? "Resume your turn"
                  : "Join a band"}
            </button>
            <button className="plain" onClick={openNew}>
              <Plus />
              New solo song
            </button>
          </div>
        </div>
        <SoundWave />
      </div>
      <div className="recordLinks">
        <a href="/discover?day=vote">Vote on yesterday’s theme ↗</a>
        <a href="/discover?day=album">Latest community album ↗</a>
      </div>
      {problem && <p role="alert">{problem}</p>}
      <div className="hubGrid hubLower">
        <section>
          <div className="hubHeading">
            <h2>Latest band</h2>
            <a href="/bands">
              My bands <ArrowRight />
            </a>
          </div>
          {bandError && (
            <p role="alert">
              {bandError} <a href="/dashboard">Retry</a>
            </p>
          )}
          {latest ? (
            <a className="hubPanel hubBand" href={songURL(latest.room)}>
              <div className="hubBetween">
                <strong>{latest.title || latest.genre}</strong>
                <b>
                  {latest.finished === 4
                    ? "Complete"
                    : latest.done
                      ? "Waiting"
                      : "Your turn"}
                </b>
              </div>
              <span>
                #{latest.room.slice(0, 6)} · {latest.bpm} BPM · You play{" "}
                {names[latest.seat].toLowerCase()}
              </span>
              <div className="hubSteps" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <i key={i} className={i < latest.finished ? "filled" : ""} />
                ))}
              </div>
              <div className="hubBetween">
                <span>{latest.finished} of 4 parts submitted</span>
                <em>
                  {latest.finished === 4
                    ? "Listen"
                    : latest.done
                      ? "View band"
                      : "Continue"}{" "}
                  <ChevronRight />
                </em>
              </div>
            </a>
          ) : (
            !bandError && (
              <div className="hubPanel hubEmpty">
                <Disc3 />
                <strong>
                  {history ? "No bands yet" : "Checking your bands…"}
                </strong>
                {history && (
                  <span>
                    Choose Join a band. Your instrument is assigned for you.
                    Come back here to resume or see who’s finished.
                  </span>
                )}
              </div>
            )
          )}
        </section>
        <section>
          <div className="hubHeading">
            <h2>Recent solo songs</h2>
            <a href="/songs">
              My songs <ArrowRight />
            </a>
          </div>
          {songError && (
            <p role="alert">
              {songError} <a href="/dashboard">Retry</a>
            </p>
          )}
          {recent?.length ? (
            <div className="hubPanel hubSongs">
              {recent.map((s) => (
                <a key={s.id} href={studioURL(s.id)}>
                  <i>
                    <Music2 />
                  </i>
                  <strong>{s.title}</strong>
                  <span>
                    {s.bars} bars · {s.bpm} BPM
                  </span>
                  <ChevronRight />
                </a>
              ))}
            </div>
          ) : (
            !songError && (
              <div className="hubPanel hubEmpty">
                <Music2 />
                <strong>
                  {recent ? "No solo songs yet" : "Opening your library…"}
                </strong>
                {recent && (
                  <span>
                    Choose New solo song to play all four instruments yourself.
                  </span>
                )}
              </div>
            )
          )}
        </section>
      </div>
      <Community />
      <div className="hubFoot">
        <a href="/solo">
          Open local draft <ArrowUpRight />
        </a>
        <a href="/credits.txt" target="_blank" rel="noreferrer">
          Sample credits <ArrowUpRight />
        </a>
      </div>
      {account && (
        <Login
          member={email}
          close={() => setAccount(false)}
          destination="/dashboard"
          signup={false}
        />
      )}
      <dialog
        ref={dialog}
        aria-labelledby="newTitle"
        onCancel={(e) => {
          if (creating) e.preventDefault();
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <div className="hubBetween">
            <h2 id="newTitle">New solo song</h2>
            <button
              type="button"
              aria-label="Cancel"
              disabled={creating}
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <label>
            Song name
            <input ref={input} required maxLength={80} autoFocus />
          </label>
          {createError && <p role="alert">{createError}</p>}
          <button className="gold" disabled={creating}>
            {creating ? "Creating…" : "Create song"} <ArrowRight />
          </button>
        </form>
      </dialog>
    </main>
  );
}

const peaks = [
  2, 5, 10, 6, 15, 23, 39, 26, 18, 9, 6, 13,
  24, 46, 66, 50, 32, 42, 21, 13, 5, 9, 19, 32,
  56, 88, 70, 98, 61, 41, 55, 33, 16, 10, 6, 17,
  29, 22, 39, 60, 43, 26, 16, 8, 13, 7, 3, 1,
];

function SoundWave() {
  return (
    <svg
      className="pArt"
      viewBox="0 0 480 240"
      stroke="var(--gold, #62afff)"
      strokeWidth="6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {peaks.map((peak, i) => (
        <line key={i} x1={5 + i * 10} x2={5 + i * 10}
          y1={120 - peak} y2={120 + peak} />
      ))}
    </svg>
  );
}
