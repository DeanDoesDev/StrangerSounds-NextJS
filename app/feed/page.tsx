"use client";
import { Nav } from "../shared/Pocket";
import { useState, useEffect, useRef } from "react";
import Reel, { type Release } from "../shared/Reel";
import { initial } from "../store";
import { Social, useCommunity } from "../shared/Community";
import { AudioWaveform } from "lucide-react";
import { share } from "../shared/share";
const tabs = [
  "Recent",
  "Saved",
  "Random",
  "All-time",
  "Hidden gems",
  "Collaborators",
  "Weekly",
  "Monthly",
  "Yearly",
];
function bucket(themeDay: string, tab: string) {
  // Group picks by the public album release, including month and year boundaries.
  const day = new Date(Date.parse(themeDay + "T00:00:00Z") + 2 * 86400000)
    .toISOString()
    .slice(0, 10);
  if (tab === "Weekly") {
    const d = new Date(day + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  }
  return day.slice(0, tab === "Monthly" ? 7 : 4);
}
export default function Feed() {
  const d = useCommunity(),
    [tab, choose] = useState("Recent"),
    [genre, filter] = useState(""),
    [i, select] = useState(0),
    [song, set] = useState<Release>(),
    [error, fail] = useState(""),
    [period, change] = useState(""),
    [seed, shuffle] = useState(0);
  const y = useRef(0);
  useEffect(() => {
    const params = new URLSearchParams(location.search),
      t = params.get("tab");
    if (t && tabs.includes(t)) choose(t);
    change(params.get("period") || "");
    shuffle(Math.random());
  }, []);
  const ranks = tabs.slice(6).includes(tab);
  const entries = d?.tracks || [];
  const periods = Array.from(
    new Set(entries.filter((t) => t.place).map((t) => bucket(t.day, tab))),
  )
    .sort()
    .reverse();
  const group = periods.includes(period) ? period : periods[0];
  let tracks = entries.filter((t) => !genre || genre === t.genre);
  if (tab === "Saved") tracks = tracks.filter((t) => t.saved);
  if (tab === "Collaborators") tracks = tracks.filter((t) => t.familiar);
  if (tab === "Hidden gems")
    tracks = tracks.filter((t) => t.score !== null && t.score < 5);
  if (ranks)
    tracks = tracks.filter((t) => t.place && bucket(t.day, tab) === group);
  if (ranks || tab === "All-time")
    tracks = tracks
      .filter((t) => t.score !== null)
      .sort((a, b) => b.score - a.score || a.room.localeCompare(b.room))
      .slice(0, ranks ? 10 : undefined);
  if (tab === "Random")
    tracks.sort(
      (a, b) =>
        Math.sin(parseInt(a.room, 16) * seed) -
        Math.sin(parseInt(b.room, 16) * seed),
    );
  const pos = i % Math.max(1, tracks.length),
    track = tracks[pos],
    id = track?.room;
  function move(delta: number) {
    if (tracks.length) select((pos + delta + tracks.length) % tracks.length);
  }
  useEffect(() => {
    let alive = true;
    set(undefined);
    fail("");
    if (id)
      fetch("/api/discover?room=" + id)
        .then(async (r) => {
          if (!r.ok) throw Error();
          const a = await r.json();
          if (alive)
            set({
              ...a,
              song: {
                bars: a.bars ?? 8,
                bpm: a.bpm,
                tracks: initial.tracks.map((t, j) => ({ ...t, ...a.parts[j] })),
              },
            });
        })
        .catch(() => {
          if (alive) fail("Song unavailable. Try the next one.");
        });
    return () => {
      alive = false;
    };
  }, [id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("select,input,button")) return;
      if (["ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        move(e.key === "ArrowDown" ? 1 : -1);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <main className="ssShow feed23">
      <Nav page="/feed" />
      <div className="rail23">
        <select
          aria-label="Collection"
          value={tab}
          onChange={(e) => {
            choose(e.target.value);
            select(0);
            change("");
            shuffle(Math.random());
          }}
        >
          {tabs.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select
          aria-label="Genre"
          value={genre}
          onChange={(e) => {
            filter(e.target.value);
            select(0);
          }}
        >
          <option value="">All genres</option>
          {Array.from(new Set(entries.map((t) => t.genre))).map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        {ranks && periods.length > 0 && (
          <>
            <select
              aria-label="Period"
              onChange={(e) => {
                change(e.target.value);
                select(0);
              }}
              value={group}
            >
              {periods.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              onClick={() =>
                share(tab + " top 10", "/feed?tab=" + tab + "&period=" + group)
              }
            >
              Share chart
            </button>
          </>
        )}
        {tracks.length > 1 && (
          <div className="pager25">
            <button aria-label="Previous song" onClick={() => move(-1)}>
              ↑
            </button>
            {pos + 1} / {tracks.length}
            <button aria-label="Next song" onClick={() => move(1)}>
              ↓
            </button>
          </div>
        )}
      </div>
      {ranks && periods.length > 0 && (
        <p>
          Daily album picks ranked by final votes for this{" "}
          {tab === "Weekly"
            ? "week starting Monday"
            : tab === "Monthly"
              ? "month"
              : "year"}
          .
        </p>
      )}
      {!d ? (
        "Loading feed…"
      ) : !track ? (
        <p>
          {ranks && !periods.length
            ? "Charts will appear once the first daily album is ready."
            : !d.member
              ? "Sign in on Discover to see personal collections."
              : tab === "Saved"
                ? "Use Save record on a song to keep it here."
                : tab === "Collaborators"
                  ? "Songs by musicians you’ve played with will appear here."
                  : "No songs here yet. Try Recent or join a band."}
        </p>
      ) : (
        error ||
        (!song || song.room !== id ? (
          "Loading song…"
        ) : (
          <div
            key={id}
            onTouchStart={(e) => {
              y.current = e.touches[0].clientY;
            }}
            onTouchEnd={(e) => {
              if (!(e.target as HTMLElement).matches("canvas")) return;
              const diff = y.current - e.changedTouches[0].clientY;
              if (Math.abs(diff) > 48) move(Math.sign(diff));
            }}
          >
            <Reel release={song} />
            <Social
              room={id}
              voting={track.day === d.voting}
              liked={!!track.liked}
            />
            <a href={"/listen?id=" + id}>Open song</a>
          </div>
        ))
      )}
    </main>
  );
}
