"use client";
import { useState, useMemo, useEffect, useRef } from "react";
import type { Band } from "./bandClient";
import Reel from "./Reel";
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
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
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
    <dialog
      ref={dialog}
      aria-label="Video export"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100dvh",
        maxWidth: "none",
        maxHeight: "none",
        margin: 0,
        border: 0,
        padding: 0,
        color: "var(--paper)",
        background: "var(--night)",
        overflowY: "auto",
      }}
    >
      <div className="ssShow clip25">
        <nav>
          <button onClick={close}>← Studio</button>
          {band ? (
            <span>
              {band.pool
                ? "Finished song · All four artists credited"
                : "Private band · Check with your bandmates before sharing."}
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
                {sourceCredits ? "Remixed by" : "Artist"}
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
    </dialog>
  );
}
