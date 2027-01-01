"use client";
import { useState, useMemo, useEffect } from "react";
import type { Band } from "./bandClient";
import Reel from "./Reel";
import { names, type Song } from "../store";
export default function SoloReel({
  song,
  title,
  close,
  band,
}: {
  band?: Band;
  song: Song;
  title: string;
  close: () => void;
}) {
  const [artist, set] = useState("Solo"),
    [name, rename] = useState(title);
  useEffect(() => {
    const guard = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", guard, true);
    return () => window.removeEventListener("keydown", guard, true);
  }, [close]);
  const data = useMemo(
    () => ({
      song,
      order: band?.parts.map((p) => p.seat),
      title: name.trim() || title,
      genre: band?.genre || "Solo",
      theme: band?.theme || "",
      credits:
        band?.credits ??
        names.map((_, seat) => ({ seat, alias: artist.trim() || "Solo" })),
    }),
    [song, name, title, artist, band],
  );
  return (
    <div
      className="veil"
      style={{
        overflowY: "auto",
        display: "block",
        background: "var(--night)",
        zIndex: 2000,
      }}
    >
      <div className="ssShow clip25">
        <nav>
          <button onClick={close}>← Studio</button>
          {band ? (
            <span>
              Private band · Check with your bandmates before sharing.
            </span>
          ) : (
            <>
              <label>
                Video title
                <input
                  value={name}
                  maxLength={64}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
              <label>
                Artist
                <input
                  value={artist}
                  maxLength={28}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
            </>
          )}
        </nav>
        <Reel release={data} />
      </div>
    </div>
  );
}
