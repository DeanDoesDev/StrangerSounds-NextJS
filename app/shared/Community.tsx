"use client";
import { CopySong } from "./Beta";
import { useState, useEffect } from "react";
import { reactions } from "../../lib/community.mjs";
import { call, songURL } from "./bandClient";
import { names } from "../store";
import "./community.css";
type Room = {
  voting: boolean;
  liked: boolean;
  refreshIn: number;
  mine: number;
  saved: boolean;
  member: boolean;
  request?: { voted: number; total: number };
  votes: { seat: number; kind: number; selected: number; total: number }[];
};
type Entry = {
  room: string;
  title: string;
  day: string;
  genre: string;
  place: number;
  score: number;
  saved: number;
  liked: number;
  mine: number;
  familiar: number;
};
export type Library = {
  member: boolean;
  voting: string;
  today: string;
  tracks: Entry[];
  mail: boolean;
  subscribed: boolean;
  typical: number;
  stats: { waiting: number; composing: number; rescue: number };
  reunions: {
    room: string;
    title: string;
    total: number;
    voted: number;
    token?: string;
  }[];
};
export function useCommunity() {
  const [data, set] = useState<Library>();
  useEffect(() => {
    let live = true;
    function update() {
      fetch("/api/community", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (live && d) set(d);
        })
        .catch(() => {});
    }
    update();
    window.addEventListener("ss-favourites", update);
    window.addEventListener("focus", update);
    const id = setInterval(update, 30000);
    return () => {
      live = false;
      clearInterval(id);
      window.removeEventListener("ss-favourites", update);
      window.removeEventListener("focus", update);
    };
  }, []);
  return data;
}
export function Social({
  room,
  voting = false,
  liked = false,
}: {
  room: string;
  voting?: boolean;
  liked?: boolean;
}) {
  const [d, set] = useState<Room>(),
    [error, fail] = useState(""),
    [pending, wait] = useState(false),
    [heart, vote] = useState(liked);
  const [revision, renew] = useState(0);
  useEffect(() => {
    let alive = true,
      version = 0,
      timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      const request = ++version;
      try {
        const r = await fetch("/api/community?room=" + room, {
          cache: "no-store",
        });
        const x = await r.json();
        if (!alive || version !== request) return;
        if (!r.ok || x.unavailable) throw Error();
        set(x);
        vote(x.liked);
        clearTimeout(timer);
        timer = setTimeout(refresh, Math.max(500, x.refreshIn + 100));
      } catch {
        if (alive && version === request) fail("Couldn’t load reactions.");
      }
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [room, revision]);
  async function act(action: string, fields = {}) {
    wait(true);
    fail("");
    try {
      const r = await call(action, { room, ...fields });
      if (action === "reunite" && r.room) {
        location.assign(songURL(r.room));
        return;
      }
      if (action === "favorite")
        window.dispatchEvent(new Event("ss-favourites"));
      if (action === "vote") vote(!heart);
      renew((n) => n + 1);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (!d) return <p>{error}</p>;
  return (
    <div className="club23">
      <div className="rail23">
        {d.member && <CopySong room={room} />}
        {d.member ? (
          <>
            <button
              disabled={pending}
              onClick={() => act("favorite", { on: !d.saved })}
            >
              {d.saved ? "★ Saved" : "☆ Favourite"}
            </button>
            {d.voting && d.mine === -1 && (
              <button
                disabled={pending}
                onClick={() => act("vote", { on: !heart })}
              >
                {heart ? "♥ Voted" : "♡ Vote"}
              </button>
            )}
            {d.request &&
              (d.request.total === 4 ? (
                <a href="/bands">Reunion ready</a>
              ) : (
                <button
                  disabled={pending || !!d.request.voted}
                  onClick={() => act("reunite")}
                >
                  Play together again · {d.request.total}/4
                </button>
              ))}
          </>
        ) : (
          <a href="/discover">Sign in on Discover to vote and save</a>
        )}
      </div>
      <details>
        <summary>
          Player reactions · {d.votes.reduce((n, v) => n + v.total, 0)}
        </summary>
        {names.map((name, i) => (
          <div key={i}>
            <b>{name}</b>
            <div className="rail23">
              {reactions.map((label, k) => {
                const v = d.votes.find((v) => v.seat === i && v.kind === k);
                return (
                  <button
                    aria-pressed={!!v?.selected}
                    disabled={pending || !d.member || d.mine === i}
                    key={k}
                    onClick={() =>
                      act("applaud", { seat: i, kind: v?.selected ? -1 : k })
                    }
                  >
                    {label} {v?.total || ""}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </details>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function Community({ bands = false }: { bands?: boolean }) {
  const d = useCommunity(),
    [error, fail] = useState(""),
    [pending, wait] = useState(false);
  async function act(action: string, fields: object) {
    wait(true);
    try {
      const r = await call(action, fields);
      if (r.room) location.assign(songURL(r.room));
      else location.reload();
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  if (!d) return null;
  const s = d.stats;
  return (
    <div className="club23">
      <details className="pulse25" open={!!(bands && s.rescue)}>
        <summary>
          Community activity{" "}
          {s.rescue > 0 ? "· " + s.rescue + " ready to finish" : ""}
        </summary>
        <div className="rail23">
          <a href="/feed">Song feed</a>
          <a href="/feed?tab=Saved">Favourites</a>
          {s.rescue > 0 && (
            <button
              disabled={pending}
              title="Finish a band that needs its fourth musician, or resume your current turn"
              onClick={() => act("match", { rescue: true })}
            >
              Finish a song · {s.rescue} waiting
            </button>
          )}
          {s.composing > 0 && <span>{s.composing} active turns</span>}
          {s.waiting > 0 && <span>{s.waiting} bands waiting</span>}
          {!!d.tracks.filter((t) => t.day === d.today).length && (
            <span>
              {d.tracks.filter((t) => t.day === d.today).length} finished today
            </span>
          )}
          {d.typical > 0 && (
            <span>
              Typical handoff to finish ·{" "}
              {Math.max(1, Math.round(d.typical / 60000))} min
            </span>
          )}
          {bands && d.mail && (
            <button
              disabled={pending}
              onClick={() => act("prizeMail", { on: !d.subscribed })}
            >
              {d.subscribed ? "Stop album emails" : "Email me about album wins"}
            </button>
          )}
        </div>
      </details>
      {d.reunions.map((r) => (
        <div className="rail23" key={r.room}>
          <b>
            {r.title} · Reunion {r.total}/4
          </b>
          {r.token ? (
            <a href={"/invite?key=" + r.token}>Open private reunion</a>
          ) : r.voted ? (
            <span>Waiting for the others</span>
          ) : (
            <button
              disabled={pending}
              onClick={() => act("reunite", { room: r.room })}
            >
              Count me in
            </button>
          )}
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
