"use client";
import { useState, useMemo } from "react";
import type { Band } from "./bandClient";
import { VideoPopup } from "./Reel";
import { names, type Song } from "../store";
export default function SoloReel({
  sourceCredits,
  song,
  title,
  close,
  band,
}: {
  band?: Band;
  sourceCredits?: { seat: number; alias: string }[];
  song: Song;
  title: string;
  close: () => void;
}) {
  const [artist, set] = useState("Solo"),
    [name, rename] = useState(title);
  const data = useMemo(
    () => ({
      song,
      order: band?.parts.map((p) => p.seat),
      title: name.trim() || title,
      genre:
        band?.genre ||
        (sourceCredits ? "Remix by " + (artist.trim() || "Solo") : "Solo"),
      theme: band?.theme || "",
      credits:
        band?.credits ??
        names.map((_, seat) => ({
          seat,
          alias:
            sourceCredits?.find((c) => c.seat === seat)?.alias ||
            artist.trim() ||
            "Solo",
        })),
    }),
    [song, name, title, artist, band, sourceCredits],
  );
  return (
    <VideoPopup
      release={data}
      close={close}
      privacy={
        band && !band.pool
          ? "Private band · Check with your bandmates before sharing."
          : undefined
      }
    >
      {!band ? (
        <div className="ovNames">
          <label>
            Video title
            <input
              value={name}
              maxLength={64}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <label>
            {sourceCredits ? "Remixed by" : "Artist"}
            <input
              value={artist}
              maxLength={28}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        </div>
      ) : undefined}
    </VideoPopup>
  );
}
