"use client";
import { Community } from "../shared/Community";
import { AlbumNotices } from "../shared/AlbumNotices";
import { useState, useEffect } from "react";
import {
  ArrowLeft,
  AudioWaveform,
  Shuffle,
  ChevronRight,
  Disc3,
  Drum,
  Music2,
  Piano,
  Search,
  Bell,
} from "lucide-react";
import { call, songURL, type Item } from "../shared/bandClient";
import { names, colors } from "../store";
import "../dashboard/library.css";
import { songs, studioURL, message as errorText } from "../shared/songs";
type Draft = {
  lease: string;
  genre: string;
  seat: number;
  deadline: number;
  room: string;
};
import { Login } from "../shared/Login";

const filters = ["All", "Your turn", "Waiting", "Complete"];
const icons = [Drum, AudioWaveform, Piano, Music2];
const group = (item: Item) => (item.finished === 4 ? 3 : item.done ? 2 : 1);

export default function Bands() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [recovering, recoveringNow] = useState("");
  const [draftError, draftReport] = useState("");
  async function recover(lease: string) {
    recoveringNow(lease);
    draftReport("");
    try {
      const p = await songs("recover", { lease });
      location.assign(studioURL(p.id));
    } catch (e) {
      draftReport(errorText(e));
      recoveringNow("");
    }
  }
  const [login, requireLogin] = useState(false);
  const [items, list] = useState<Item[]>([]),
    [loading, busy] = useState(true),
    [joining, join] = useState(false);
  const [filter, choose] = useState(0),
    [text, search] = useState(""),
    [message, report] = useState("");
  const [mail, sub] = useState<boolean | null>(null),
    [perm, setPerm] = useState("");
  async function subscription(on?: boolean) {
    try {
      const r = await call("subscription", { on });
      if (r.available) sub(!!r.subscribed);
    } catch {
      if (on !== undefined) report("Unable to update email alerts.");
    }
  }
  useEffect(() => {
    let ok = true;
    async function refresh() {
      try {
        const { history } = await call("history");
        if (ok) {
          requireLogin(false);
          list(history);
          try {
            const expired = await songs<Draft[]>("expired");
            if (ok) setDrafts(expired);
          } catch {
            if (ok)
              draftReport("Couldn’t check expired drafts. Refresh to retry.");
          }
          report("");
        }
      } catch (e) {
        if (!ok) return;
        const m = (e as Error).message;
        if (m === "Sign in to join.") requireLogin(true);
        else report(m);
      } finally {
        if (ok) busy(false);
      }
    }
    if ("Notification" in window) setPerm(Notification.permission);
    void refresh();
    void subscription();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      ok = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  async function match() {
    join(true);
    try {
      const r = await call("match");
      location.assign(songURL(r.room));
    } catch (e) {
      report((e as Error).message);
      join(false);
    }
  }
  const visible = items.filter(
    (h) =>
      (!filter || group(h) === filter) &&
      ((h.title || "") + " " + names[h.seat] + " " + h.room.slice(0, 8))
        .toLowerCase()
        .includes(text.trim().replace(/^#/, "").toLowerCase()),
  );
  if (login)
    return (
      <Login
        signup={false}
        close={() => location.assign("/")}
        destination="/bands"
      />
    );
  return (
    <main className="collection">
      <nav style={{ flexWrap: "wrap" }}>
        <a className="brand" href="/">
          <span>
            <AudioWaveform />
          </span>
          StrangerSounds
        </a>
        <a
          href="/songs"
          style={{ marginLeft: "auto", color: "var(--gold)", fontWeight: 600 }}
        >
          My songs
        </a>
        <a href="/">
          <ArrowLeft size={16} /> Home
        </a>
        <a href="/invite">Private band +</a>
        <a href="/discover">Discover</a>
      </nav>
      <Community bands />
      <AlbumNotices items={items} />
      <div className="collectionHeading">
        <div>
          <h1>My bands</h1>
          <p>
            Four players, one turn each. Pick up a draft or listen to the
            finished song.
          </p>
        </div>
        <button disabled={loading || joining} className="sun" onClick={match}>
          <Shuffle />
          {joining
            ? "Connecting…"
            : items.some((h) => !h.done)
              ? "Resume my turn"
              : "Find a song"}
        </button>
      </div>
      {draftError && <p role="alert">{draftError}</p>}
      {drafts.length > 0 && (
        <details
          style={{
            border: "1px solid #484139",
            borderRadius: 12,
            background: "#1e1e22",
            padding: 16,
            margin: "16px 0",
          }}
        >
          <summary
            style={{ color: "var(--gold)", cursor: "pointer", fontWeight: 700 }}
          >
            Recover expired drafts ({drafts.length})
          </summary>
          <p style={{ marginTop: 10 }}>
            Save your last synced part privately within seven days of expiry.
          </p>
          {drafts.map((d) => (
            <div
              key={d.lease}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
                paddingTop: 14,
              }}
            >
              <div style={{ flex: "1 1 200px" }}>
                <b>
                  {d.genre} · {names[d.seat]}
                </b>{" "}
                · #{d.room.slice(0, 6)}
                <small>
                  Available until {new Date(d.deadline).toLocaleString()}
                </small>
              </div>
              <button
                className="sun"
                disabled={!!recovering}
                onClick={() => recover(d.lease)}
              >
                {recovering === d.lease ? "Saving…" : "Save to My songs"}
              </button>
            </div>
          ))}
        </details>
      )}
      <div className="filterBar">
        <div>
          {filters.map((f, i) => (
            <button
              key={f}
              onClick={() => choose(i)}
              aria-pressed={i === filter}
            >
              {f}{" "}
              <b>
                {i ? items.filter((h) => group(h) === i).length : items.length}
              </b>
            </button>
          ))}
        </div>
        <label>
          <Search size={16} />
          <input
            value={text}
            placeholder="Instrument or band ID"
            aria-label="Search my bands"
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      {message && <p role="alert">{message}</p>}
      {loading ? (
        <p>Loading bands…</p>
      ) : !visible.length ? (
        <div className="emptyBands">
          <Disc3 size={40} />
          <h2>{!items.length ? "No bands yet" : "No matching bands"}</h2>
          {!items.length ? (
            <p>
              Choose Find a song to get your first instrument. Drafts expire
              after 15 minutes of inactivity.
            </p>
          ) : (
            <button
              onClick={() => {
                choose(0);
                search("");
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="bandList">
          {visible.map((h) => {
            const Icon = icons[h.seat],
              done = h.finished === 4,
              colour = colors[h.seat];
            return (
              <a
                key={h.room}
                className="bandEntry"
                href={
                  h.day && h.unread
                    ? "/listen?reveal=1&id=" + h.room
                    : songURL(h.room)
                }
              >
                <span className="album" style={{ background: colour }}>
                  <Icon />
                </span>
                <div>
                  <strong style={{ overflowWrap: "anywhere" }}>
                    {!h.pool ? "Private · " : ""}
                    {h.title || "Band #" + h.room.slice(0, 8)}{" "}
                    {h.place ? " · Album #" + h.place : ""}
                  </strong>
                  <small style={{ color: colour }}>
                    {names[h.seat]} · {new Date(h.updated).toLocaleDateString()}
                  </small>
                </div>
                <div className="barStatus">
                  <small>
                    {done
                      ? h.unread
                        ? "New song"
                        : "Complete"
                      : !h.done
                        ? "Your turn"
                        : h.players > h.finished
                          ? "Someone’s composing"
                          : "Waiting for a player"}{" "}
                    · {h.finished}/4
                  </small>
                  <div>
                    {[0, 1, 2, 3].map((j) => (
                      <i
                        key={j}
                        style={{
                          background: j < h.finished ? colour : "#38393e",
                        }}
                      />
                    ))}
                  </div>
                </div>
                <span>
                  {done ? "Listen" : h.done ? "View" : "Resume"}
                  <ChevronRight size={17} />
                </span>
              </a>
            );
          })}
        </div>
      )}
      <div className="alerts">
        <Bell size={17} /> <span>Completed songs appear here.</span>
        {mail !== null && (
          <button onClick={() => subscription(!mail)}>
            {mail ? "Stop completion emails" : "Enable completion emails"}
          </button>
        )}
        {perm === "default" && (
          <button
            onClick={async () => {
              try {
                setPerm(await Notification.requestPermission());
              } catch {
                setPerm("denied");
              }
            }}
          >
            Enable browser alerts
          </button>
        )}
        {perm === "granted" && <span>Browser alerts enabled</span>}
      </div>
    </main>
  );
}
