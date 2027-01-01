"use client";
import { useEffect, useRef, useState } from "react";
import {
  Headphones,
  Drum,
  Music2,
  Piano,
  Radio,
  Disc3,
  UserRound,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { colors, names } from "../store";
import type { Band } from "./bandClient";
import "./reveal.css";

export function PlayerCredit({ band, seat }: { band: Band; seat: number }) {
  const credit = band.credits.find((c) => c.seat === seat);
  if (!credit) return null;
  const n = credit.avatar;
  const Icon =
    n == null
      ? UserRound
      : ([Headphones, Drum, Music2, Piano, Radio, Disc3][n % 6] ?? UserRound);
  return (
    <div className="credit24">
      <i
        style={{
          background: n == null ? "#aaaeb9" : colors[Math.floor(n / 6)],
        }}
      >
        <Icon />
      </i>
      <div>
        <small>{names[seat]} by</small>
        {credit.handle ? (
          <a
            href={"/artist?name=" + encodeURIComponent(credit.handle)}
            target="_blank"
            rel="noopener"
          >
            {credit.alias} ↗
          </a>
        ) : (
          <strong>{credit.alias}</strong>
        )}
      </div>
    </div>
  );
}

// Short two-hit brass and sparkle effect, synthesized on the reveal gesture.
function tada() {
  try {
    const c = new AudioContext();
    const close = () => {
      void c.close().catch(() => {});
    };
    window.setTimeout(close, 1800);
    void c
      .resume()
      .then(() => {
        if (c.state !== "running") return;
        const t = c.currentTime + 0.015;
        for (const [offset, freq, duration, level] of [
          [0, 392, 0.135, 0.065],
          [0.145, 523.25, 0.63, 0.055],
          [0.145, 659.25, 0.61, 0.045],
          [0.145, 784, 0.65, 0.038],
          [0.23, 1568, 0.51, 0.02],
          [0.31, 2093, 0.5, 0.016],
        ]) {
          const osc = c.createOscillator(),
            g = c.createGain(),
            at = t + offset;
          osc.type = freq > 1000 ? "sine" : "triangle";
          osc.frequency.setValueAtTime(freq * 0.93, at);
          osc.frequency.exponentialRampToValueAtTime(freq, at + 0.035);
          g.gain.setValueAtTime(0.0001, at);
          g.gain.linearRampToValueAtTime(level, at + 0.018);
          g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
          osc.connect(g).connect(c.destination);
          osc.start(at);
          osc.stop(at + duration + 0.01);
        }
      })
      .catch(() => {});
  } catch {}
}
export default function Reveal({
  title,
  credits,
  finished = 4,
  play,
  close,
  published = false,
}: {
  title: string;
  credits: { alias: string; seat: number }[];
  finished?: number;
  play?: () => void;
  close: () => void;
  published?: boolean;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [silent, mute] = useState(false),
    [opened, open] = useState(false);
  const complete = finished === 4;
  useEffect(() => {
    const el = box.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!opened) return;
    const timer = setTimeout(
      () => {
        close();
        play?.();
      },
      silent ? 300 : 900,
    );
    return () => clearTimeout(timer);
  }, [opened]);
  return (
    <dialog
      ref={box}
      aria-labelledby="headline24"
      className={"party24" + (opened ? " pop24" : "")}
      onCancel={(e) => {
        e.preventDefault();
        if (!opened) close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="confetti24" aria-hidden>
        {Array.from({ length: 36 }, (_, i) => (
          <b
            key={i}
            style={{
              left: ((i * 37) % 100) + "%",
              background: colors[i % 4],
              animationDelay: (i % 9) * 0.045 + "s",
              animationDuration: 1.1 + (i % 6) * 0.2 + "s",
            }}
          />
        ))}
      </div>
      <div className="stamp24">
        {complete
          ? "ALL FOUR PARTS ARE IN"
          : "PART " + finished + " OF 4 · LOCKED"}
      </div>
      <div className="disc24" aria-hidden>
        <Disc3 />
      </div>
      <h2 id="headline24">
        {complete ? (opened ? title : "Your band did it!") : "Your part is in!"}
      </h2>
      {complete ? (
        <>
          <p>{opened ? "Here comes the full band…" : title}</p>
          <div className="lineup24">
            {credits.map((c) => (
              <div key={c.seat}>
                <small style={{ color: colors[c.seat] }}>{names[c.seat]}</small>
                {c.alias}
              </div>
            ))}
          </div>
          {published && <p>Published on Discover</p>}
          <div className="play24">
            <button
              className="cta24"
              disabled={opened}
              onClick={() => {
                if (!silent) tada();
                open(true);
              }}
            >
              <Play fill="currentColor" />
              Reveal song
            </button>
            <button
              disabled={opened}
              aria-label="Mute celebration sound"
              aria-pressed={silent}
              onClick={() => mute(!silent)}
            >
              {silent ? <VolumeX /> : <Volume2 />}
            </button>
          </div>
        </>
      ) : (
        <p>
          {4 - finished === 1
            ? "One more player to go."
            : 4 - finished + " more players to go."}{" "}
          Find the finished song in My bands.
        </p>
      )}
      <button
        className={complete ? "" : "cta24"}
        disabled={opened}
        onClick={close}
      >
        Explore the song further
      </button>
      <button
        className="home24"
        disabled={opened}
        onClick={() => location.assign("/dashboard")}
      >
        Go home
      </button>
    </dialog>
  );
}
