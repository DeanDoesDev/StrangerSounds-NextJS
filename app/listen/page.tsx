"use client";
import { useEffect, useState } from "react";
import { AudioWaveform } from "lucide-react";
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
      {song ? <Reel release={song} /> : message}
    </main>
  );
}
