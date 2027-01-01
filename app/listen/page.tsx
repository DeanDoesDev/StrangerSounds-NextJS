"use client";
import { useEffect, useState } from "react";
import { AudioWaveform } from "lucide-react";
import { Social } from "../shared/Community";
import { call, songURL } from "../shared/bandClient";
import { initial } from "../store";
import Reel, { type Release } from "../shared/Reel";
export default function Listen() {
  const [song, set] = useState<Release>(),
    [message, fail] = useState("Opening song…");
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("id");
    if (!id) {
      fail("Missing song link.");
      return;
    }
    if (location.search.includes("reveal=1"))
      void call("read", { room: id }).catch(() => {});
    fetch("/api/discover?room=" + encodeURIComponent(id))
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        set({
          ...d,
          song: {
            bars: 8,
            bpm: d.bpm,
            tracks: initial.tracks.map((t, i) => ({ ...t, ...d.parts[i] })),
          },
        });
      })
      .catch(() => fail("This song is unavailable."));
  }, []);
  return (
    <main className="ssShow">
      <nav>
        <a href="/" className="brand">
          <span>
            <AudioWaveform />
          </span>
          StrangerSounds
        </a>
        <a href="/discover">Discover</a>
        <a href="/multiplayer">Join a band</a>
      </nav>
      {song ? (
        <>
          <Reel release={song} />
          <a href={songURL(song.room!)}>View in studio ↗</a>
          <Social room={song.room!} voting={song.voting} liked={song.liked} />
        </>
      ) : (
        message
      )}
    </main>
  );
}
