"use client";
import { share } from "./share";
import { CopySong } from "./Beta";
import { staged } from "./arrangement";
import { renderWav } from "../audio";
import type { Song } from "../store";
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
  song,
  order = [0, 1, 2, 3],
  close,
  exportVideo,
  published = false,
  room,
  inviteOnly = false,
}: {
  title: string;
  credits: { alias: string; seat: number }[];
  finished?: number;
  song?: Song;
  order?: number[];
  close: () => void;
  exportVideo?: () => void;
  published?: boolean;
  room?: string;
  inviteOnly?: boolean;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const context = useRef<AudioContext | null>(null);
  const frame = useRef(0);
  const skip = useRef(() => {});
  const [silent, mute] = useState(false);
  const [phase, set] = useState<
    "ready" | "loading" | "playing" | "paused" | "done" | "error"
  >("ready");
  const [beat, seek] = useState(0);
  const complete = finished === 4;
  const active = phase === "playing" || phase === "paused";
  const count = Math.min(4, 1 + Math.floor(beat / 32));
  function stop() {
    cancelAnimationFrame(frame.current);
    const c = context.current;
    context.current = null;
    if (c) void c.close().catch(() => {});
  }
  useEffect(() => {
    const el = box.current!;
    el.showModal();
    return () => {
      stop();
      el.close();
    };
  }, []);
  async function start() {
    if (!song || context.current) return;
    set("loading");
    seek(0);
    let c: AudioContext | undefined;
    try {
      c = new AudioContext();
      context.current = c;
      const clock = c;
      await clock.resume();
      if (context.current !== clock) return;
      if (!silent && phase === "ready") tada();
      const mix = {
        ...song,
        tracks: song.tracks.map((t) => ({ ...t, mute: false, solo: false })),
      };
      const show = staged({ song: mix, order });
      const wav = await renderWav(show.song, order);
      if (context.current !== clock) return;
      const buffer = await clock.decodeAudioData(await wav.arrayBuffer());
      if (context.current !== clock) return;
      const dt = 15 / song.bpm;
      let source: AudioBufferSourceNode | undefined;
      function play(offset: number) {
        cancelAnimationFrame(frame.current);
        if (source) {
          source.onended = null;
          source.stop();
        }
        source = clock.createBufferSource();
        source.buffer = buffer;
        source.connect(clock.destination);
        source.onended = () => {
          if (context.current !== clock) return;
          stop();
          set("done");
        };
        const base = clock.currentTime;
        source.start(base, offset * dt);
        set("playing");
        function tick() {
          if (context.current !== clock) return;
          seek(Math.floor(offset + (clock.currentTime - base) / dt));
          frame.current = requestAnimationFrame(tick);
        }
        tick();
      }
      skip.current = () => play(128);
      play(0);
    } catch {
      if (c && context.current !== c) return;
      stop();
      set("error");
    }
  }
  async function pause() {
    const c = context.current;
    if (!c) return;
    if (phase === "paused") await c.resume();
    else await c.suspend();
    if (c === context.current)
      set(c.state === "running" ? "playing" : "paused");
  }
  return (
    <dialog
      ref={box}
      aria-labelledby="headline24"
      className={"party24" + (active ? " pop24" : "")}
      onCancel={(e) => {
        e.preventDefault();
        close();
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
          ? published
            ? "PUBLISHED ON DISCOVER"
            : "ALL FOUR PARTS ARE IN"
          : "PART " + finished + " OF 4 · LOCKED"}
      </div>
      <div
        className="disc24"
        aria-hidden
        style={{
          animationPlayState: phase === "paused" ? "paused" : "running",
        }}
      >
        <Disc3 />
      </div>
      <h2 id="headline24">{complete ? title : "Your part is in!"}</h2>
      {complete ? (
        <>
          <p role="status">
            {phase === "loading"
              ? "Preparing your mix…"
              : phase === "error"
                ? "Couldn’t load the audio. Try again."
                : phase === "done"
                  ? "That’s the full band!"
                  : active
                    ? beat >= 128
                      ? "Full song"
                      : count +
                        " of 4 · " +
                        names[order[count - 1]] +
                        " joins in"
                    : "Hear each part fade in, then listen to the full song."}
          </p>
          <div className="lineup24">
            {order.map((seat, i) => (
              <div
                key={seat}
                style={{
                  opacity: active && i >= count ? 0.4 : 1,
                  borderColor:
                    active && i < count ? colors[seat] : "transparent",
                }}
              >
                <small style={{ color: colors[seat] }}>
                  {i + 1} · {names[seat]}
                </small>
                {credits.find((c) => c.seat === seat)?.alias || "Anonymous"}
              </div>
            ))}
          </div>
          {active && song && (
            <progress
              aria-label="Reveal progress"
              value={beat}
              max={128 + song.bars * 16}
            />
          )}
          <div className="play24">
            {active ? (
              <>
                <button className="cta24" onClick={pause}>
                  {phase === "paused" ? "Resume" : "Pause"}
                </button>
                {beat < 128 && phase === "playing" && (
                  <button className="skip29" onClick={() => skip.current()}>
                    Skip to full song
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  className="cta24"
                  disabled={phase === "loading"}
                  onClick={start}
                >
                  <Play fill="currentColor" />
                  {phase === "done"
                    ? "Replay reveal"
                    : phase === "loading"
                      ? "Loading…"
                      : "Reveal song"}
                </button>
                {phase === "ready" && (
                  <button
                    aria-label="Mute celebration sound"
                    title="Mute celebration sound"
                    aria-pressed={silent}
                    onClick={() => mute(!silent)}
                  >
                    {silent ? <VolumeX /> : <Volume2 />}
                  </button>
                )}
              </>
            )}
          </div>
          {exportVideo && <button onClick={exportVideo}>Export video</button>}
        </>
      ) : (
        <p>
          {finished === 3 ? "One part left." : 4 - finished + " parts left."}{" "}
          {inviteOnly
            ? "Pass your invite link to the next player."
            : "The next player can add their part now. You can leave."}{" "}
          When all four finish, look for the number beside <b>My bands</b>. Open{" "}
          <b>Complete</b> to hear the song.
        </p>
      )}
      {!active && (
        <div className="next34">
          {!complete && (
            <button className="cta24" onClick={() => location.assign("/bands")}>
              My bands
            </button>
          )}
          {complete && published && room && (
            <button
              onClick={() =>
                void share(title, "/listen?id=" + encodeURIComponent(room))
              }
            >
              Share
            </button>
          )}
          <button onClick={() => location.assign("/multiplayer")}>
            Play again
          </button>
        </div>
      )}
      {!complete && !inviteOnly && room && <CopySong practice room={room} />}
      <button className={complete ? "" : "home24"} onClick={close}>
        {active
          ? "Close reveal"
          : complete
            ? "Explore song"
            : inviteOnly
              ? "Back to invite link"
              : "View my part"}
      </button>
      <button className="home24" onClick={() => location.assign("/dashboard")}>
        Go home
      </button>
    </dialog>
  );
}
