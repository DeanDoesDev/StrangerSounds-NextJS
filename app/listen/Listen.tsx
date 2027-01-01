"use client";
import { Nav } from "../shared/Pocket";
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
    fetch("/api/discover?room=" + encodeURIComponent(id))
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        if (new URLSearchParams(location.search).get("reveal") === "1")
          void call("read", { room: id }).catch(() => {});
        set({
          ...d,
          song: {
            bars: d.bars ?? 8,
            bpm: d.bpm,
            tracks: initial.tracks.map((t, i) => ({ ...t, ...d.parts[i] })),
          },
        });
      })
      .catch(() => fail("This song is unavailable."));
  }, []);
  return (
    <main className="ssShow">
      <Nav page="/listen" />
      {song ? (
        <>
          <Reel release={song} />
          <div className="ssButtons">
            <a href={songURL(song.room!)}>View in studio</a>
            <a href="/multiplayer">Play again</a>
          </div>
          <Social room={song.room!} voting={song.voting} liked={song.liked} />
        </>
      ) : (
        message
      )}
    </main>
  );
}
