"use client";
import { useState, useEffect } from "react";
import { reactions } from "../../lib/community.mjs";
import { call, songURL } from "./bandClient";
import { names } from "../store";
import "./community.css";
type Room = {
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
    window.addEventListener("focus", update);
    const id = setInterval(update, 30000);
    return () => {
      live = false;
      clearInterval(id);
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
  function read() {
    return fetch("/api/community?room=" + room)
      .then((r) => r.json())
      .then((x) => {
        if (!x.unavailable) set(x);
      });
  }
  useEffect(() => {
    void read().catch(() => fail("Couldn’t load reactions."));
  }, [room]);
  async function act(action: string, fields = {}) {
    wait(true);
    fail("");
    try {
      const r = await call(action, { room, ...fields });
      if (action === "reunite" && r.room) {
        location.assign(songURL(r.room));
        return;
      }
      if (action === "vote") vote(!heart);
      await read();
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
        {d.member ? (
          <>
            <button
              disabled={pending}
              onClick={() => act("favorite", { on: !d.saved })}
            >
              {d.saved ? "✓ Saved" : "＋ Save record"}
            </button>
            {voting && d.mine === -1 && (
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
      <details className="pulse25">
        <summary>
          Community activity{" "}
          {s.rescue > 0 ? "· " + s.rescue + " ready to finish" : ""}
        </summary>
        <div className="rail23">
          <a href="/feed">Song feed</a>
          <a href="/feed?tab=Saved">Record shelf</a>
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
