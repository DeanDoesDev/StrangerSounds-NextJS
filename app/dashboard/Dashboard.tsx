"use client";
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

function InstrumentArt({ record = false }: { record?: boolean }) {
  return record ? (
    <svg className="hubArt" viewBox="0 0 220 200" aria-hidden="true">
      <g transform="translate(132 114) rotate(-24)">
        <circle r="99" fill="#d18a2d" cy="7" />
        <circle r="99" fill="#17181c" />
        {Array.from({ length: 17 }, (_, i) => (
          <circle key={i} r={36 + i * 3.5} stroke="#39383a" fill="none" />
        ))}
        <path
          d="M-30 -91L-8 -30L11 -29L43 -86Q5 -102 -30 -91M30 91L8 30L-11 29L-43 86Q-5 102 30 91"
          fill="#fff"
          opacity=".14"
        />
        <circle r="33" fill="#ff764e" />
        <circle r="27" fill="none" stroke="#201d22" />
        <path d="M-21 -7H21M-21 7H21" stroke="#201d22" strokeWidth="2" />
        <circle r="4" fill="#19191c" />
      </g>
      <path
        d="M41 30v30M26 45h30M75 9v16M67 17h16"
        stroke="#312231"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  ) : (
    <svg className="hubArt" viewBox="0 0 220 200" aria-hidden="true">
      <g transform="translate(7 86) rotate(-22)">
        <rect y="8" width="232" height="142" rx="14" fill="#67549c" />
        <rect width="232" height="142" rx="14" fill="#222028" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(${24 + i * 27} 23)`}>
            <circle r="9" fill="#514956" />
            <path
              d="M0 0v-7"
              stroke="#fcce76"
              strokeWidth="2"
              transform={`rotate(${i * 46 - 60})`}
            />
          </g>
        ))}
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={139 + i * 19}
            y="16"
            width="14"
            height="14"
            rx="3"
            fill={i === 2 ? "#ffbe55" : "#bdabfa"}
          />
        ))}
        {Array.from({ length: 10 }, (_, i) => (
          <rect
            key={i}
            x={11 + i * 21}
            y="43"
            width="19"
            height="87"
            rx="3"
            fill="#faf6e9"
          />
        ))}
        {[1, 2, 4, 5, 6, 8, 9].map((i) => (
          <rect
            key={i}
            x={4 + i * 21}
            y="42"
            width="12"
            height="51"
            rx="3"
            fill="#201e27"
          />
        ))}
      </g>
    </svg>
  );
}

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
    return () => {
      version++;
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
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
      <nav aria-label="Main">
        <a className="brand" href="/dashboard">
          <span>
            <AudioWaveform />
          </span>
          StrangerSounds
        </a>
        <div className="hubLinks">
          <a href="/dashboard" aria-current="page">
            Dashboard
          </a>
          <a href="/discover">Discover</a>
          <a href="/discover?day=album">Albums</a>
          <a href="/bands">My bands {unread > 0 && <b>{unread}</b>}</a>
          <a href="/songs">My songs</a>
          <a href="/artist">Profile</a>
        </div>
        <button
          className="hubAccount"
          aria-label="Your account"
          onClick={() => setAccount(true)}
        >
          <UserRound />
          {who}
        </button>
      </nav>
      <div className="hubTitle">
        <h1>
          Welcome back, <span>{who}.</span>
        </h1>
        <a href="/invite">Private band +</a>
        <a href="/tutorial">
          How to play <ArrowUpRight />
        </a>
      </div>
      <DailyTheme />
      <Community />
      <AlbumNotices items={history} />
      <div className="hubGrid">
        <button className="hubCard" onClick={join} disabled={joining}>
          <InstrumentArt record />
          <Shuffle />
          <strong>
            {joining
              ? "Finding a band…"
              : active
                ? "Resume your turn"
                : "Join a band"}
          </strong>
          <span>
            {active
              ? names[active.seat] + " · " + active.genre
              : "Four players, one song"}
          </span>
          <i>
            <ArrowRight />
          </i>
        </button>
        <button className="hubCard soloCard" onClick={openNew}>
          <InstrumentArt />
          <Headphones />
          <strong>New solo song</strong>
          <span>Start with a blank project</span>
          <i>
            <Plus />
          </i>
        </button>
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
                    Join a band to get your instrument and track each turn here.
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
                    Your three most recently edited songs will appear here.
                  </span>
                )}
              </div>
            )
          )}
        </section>
      </div>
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
