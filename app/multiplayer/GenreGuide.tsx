"use client";
import {
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  AudioWaveform,
  ChevronDown,
  Drum,
  Music2,
  Piano,
  Play,
  Square,
  X,
} from "lucide-react";
import type { Band } from "../shared/bandClient";
import { colors, names, presets } from "../store";
import { renderWav } from "../audio";
import { guideSong, type Guide } from "./guideSong";
import "./genre.css";

const FULL = names.length;
const icons = [Drum, AudioWaveform, Piano, Music2];
export default function GenreGuide({
  band,
  selected,
  pause,
}: {
  band: Band;
  selected: number;
  pause: () => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, show] = useState<"intro" | "tip" | null>(null);
  const [index, choose] = useState(0);
  const [guide, load] = useState<Guide | null>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (view !== "tip") return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    let alive = true;
    fetch("/api/bands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "guide", room: band.room }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const data = await res.json();
        if (alive) load(data.guide);
      })
      .catch(() => {
        if (alive) {
          fail(true);
          load(null);
        }
      })
      .finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [view, band.room]);
  const assigned = band.mine >= 0 ? band.mine : selected;
  const key = "ss:started:" + band.room + ":" + band.mine + ":" + band.lease;
  const intro = view === "intro";
  const Icon = icons[intro ? assigned : index];
  useLayoutEffect(() => {
    if (band.mine < 0 || band.locked) return;
    try {
      if (localStorage.getItem(key)) return;
    } catch {}
    show("intro");
  }, [key, band.mine, band.locked]);

  function dismiss() {
    if (intro) {
      try {
        localStorage.setItem(key, "1");
      } catch {}
    }
    show(null);
    trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    const box = dialog.current;
    if (!view || !box) return;
    box.showModal();
    function place() {
      if (!box || intro || !trigger.current) return;
      const r = trigger.current.getBoundingClientRect();
      const left = Math.max(
        10,
        Math.min(innerWidth - box.offsetWidth - 10, r.left),
      );
      const below = r.bottom + 10;
      const top =
        below + box.offsetHeight <= innerHeight - 10
          ? below
          : Math.max(10, r.top - box.offsetHeight - 10);
      box.style.left = left + "px";
      box.style.top = top + "px";
      box.style.transformOrigin =
        r.left + r.width / 2 - left + "px " + (top < r.top ? "bottom" : "top");
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(box);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      box.close();
    };
  }, [view, intro]);

  return (
    <>
      <button
        ref={trigger}
        className="genreTrigger"
        aria-haspopup="dialog"
        aria-expanded={view === "tip"}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={() => {
          load(undefined);
          fail(false);
          choose(assigned);
          show("tip");
        }}
      >
        <span>GENRE</span> {band.genre} <b>· {band.bpm} BPM</b>
        <ChevronDown size={15} />
      </button>
      {view && (
        <dialog
          ref={dialog}
          aria-labelledby="genreTitle"
          className={"genreDialog " + (intro ? "genreIntro" : "genreTip")}
          style={
            {
              "--part": colors[intro ? assigned : index] ?? "var(--gold)",
            } as CSSProperties
          }
          onCancel={(e) => {
            e.preventDefault();
            dismiss();
          }}
          onKeyDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            if (intro || e.target !== e.currentTarget) return;
            const r = e.currentTarget.getBoundingClientRect();
            if (
              e.clientX < r.left ||
              e.clientX > r.right ||
              e.clientY < r.top ||
              e.clientY > r.bottom
            )
              dismiss();
          }}
        >
          {intro ? (
            <>
              <div className="genreKicker">
                YOUR TURN · {band.finished + 1} OF 4
              </div>
              <p>
                {band.finished === 0
                  ? "You’re starting this song. No parts submitted yet."
                  : band.finished === 1
                    ? "1 player has finished their part."
                    : band.finished + " players have finished their parts."}
              </p>
              <div className="genreIcon">
                <Icon size={40} />
              </div>
              <h2 id="genreTitle">
                You’re on <em>{names[assigned]}</em>
              </h2>
              {band.sounds && (
                <strong className="assignedVoice">
                  {presets[assigned][band.sounds[assigned]]}
                </strong>
              )}
              {band.theme && (
                <div className="songPrompt" style={{ textAlign: "center" }}>
                  Song theme
                  <strong style={{ display: "block" }}>{band.theme}</strong>
                </div>
              )}
              <div className="genreMeta">
                {band.genre} <span>·</span> {band.bpm} BPM <span>·</span>{" "}
                {band.bars} bars
              </div>
              <p>
                {band.bars === 8 &&
                  "Bars 5–8 repeat your first four until you customize them. "}
                {!band.sounds &&
                  assigned === 3 &&
                  "Use the sound menu beside Lead roll to choose your instrument. "}
                Tap the genre badge in the editor for a playing tip and a short
                example.
              </p>
              <button className="genreAction" onClick={dismiss}>
                Start <Play size={16} fill="currentColor" />
              </button>
            </>
          ) : (
            <>
              <button
                className="genreClose"
                aria-label="Close genre guide"
                onClick={dismiss}
              >
                <X size={17} />
              </button>
              <div className="genreKicker">PLAYING GUIDE · {band.bpm} BPM</div>
              <h2 id="genreTitle">{band.genre}</h2>
              {band.theme && (
                <div className="songPrompt">
                  Song theme · <strong>{band.theme}</strong>
                </div>
              )}
              <div className="genreParts">
                {[...names, "Full band"].map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={index === i}
                    onClick={() => choose(i)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              {failed && (
                <p role="alert">
                  Couldn’t load the latest guide. Showing the built-in example.
                </p>
              )}
              {guide === undefined ? (
                <p role="status">Loading example…</p>
              ) : (
                <ExamplePlayer
                  guide={guide}
                  key={index}
                  band={band}
                  index={index}
                  pause={pause}
                />
              )}
            </>
          )}
        </dialog>
      )}
    </>
  );
}

function ExamplePlayer({
  guide,
  band,
  index,
  pause,
}: {
  band: Band;
  guide: Guide | null;
  index: number;
  pause: () => void;
}) {
  const full = index === FULL;
  const { tip, song, known, lanes } = useMemo(() => {
    const data = guideSong(band.genre, guide);
    const lanes = data.tracks
      .map(({ notes }, i) => ({
        i,
        notes,
        pitches: [...new Set(notes.map((n) => n.pitch))].sort((a, b) => b - a),
      }))
      .filter((l) => full || l.i === index);
    const song = {
      bars: 4,
      bpm: band.bpm,
      tracks: data.tracks.map((t, i) => ({
        ...t,
        preset: band.sounds?.[i] ?? t.preset,
        mute: !full && i !== index,
        solo: false,
        notes: full || i === index ? t.notes : [],
      })),
    };
    return { song, lanes, tip: data.tips[index], known: data.known };
  }, [guide, band.genre, band.bpm, band.sounds, full, index]);
  const [state, set] = useState<"idle" | "loading" | "playing" | "error">(
    "idle",
  );
  const [step, seek] = useState(-1);
  const active = useRef<AudioContext | null>(null);
  const frame = useRef(0);
  const cache = useRef<AudioBuffer | null>(null);
  function release() {
    cancelAnimationFrame(frame.current);
    const ctx = active.current;
    active.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
  }
  useLayoutEffect(() => release, []);
  useEffect(() => {
    function hide() {
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  function stop() {
    release();
    set("idle");
    seek(-1);
  }
  async function play() {
    if (active.current) {
      stop();
      return;
    }
    pause();
    set("loading");
    let ctx: AudioContext | undefined;
    try {
      ctx = new AudioContext();
      active.current = ctx;
      await ctx.resume();
      if (active.current !== ctx) return;
      if (!cache.current) {
        const wave = await renderWav(song);
        if (active.current !== ctx) return;
        cache.current = await ctx.decodeAudioData(await wave.arrayBuffer());
      }
      if (active.current !== ctx) return;
      const clock = ctx;
      const src = clock.createBufferSource();
      src.buffer = cache.current;
      const gain = clock.createGain();
      src.connect(gain).connect(clock.destination);
      src.onended = () => {
        if (active.current === clock) stop();
      };
      const start = clock.currentTime;
      // Keep a short release, then fade instead of waiting for the WAV export tail.
      const end = start + (240 * song.bars) / band.bpm;
      gain.gain.setValueAtTime(1, end);
      gain.gain.linearRampToValueAtTime(0, end + 0.28);
      src.start(start);
      src.stop(end + 0.3);
      set("playing");
      const tick = () => {
        if (active.current !== clock) return;
        const n = Math.floor(((clock.currentTime - start) * band.bpm) / 15);
        seek(n < song.bars * 16 ? n : -1);
        if (n < song.bars * 16) frame.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      if (ctx && active.current !== ctx) return;
      release();
      set("error");
    }
  }
  const column = step % 16;
  const startStep = Math.max(0, Math.floor(step / 16)) * 16;
  const busy = state === "loading" || state === "playing";
  return (
    <>
      {full ? (
        <div className="mixSummary">
          <span>{known ? "All four parts" : "Freestyle mix"}</span>
          <span>Bar {step < 0 ? 1 : Math.floor(step / 16) + 1} / 4</span>
        </div>
      ) : (
        <p>
          {index === 3 && (
            <strong style={{ color: colors[3] }}>
              {presets[3][song.tracks[3].preset]} ·{" "}
            </strong>
          )}
          {!known && "Freestyle tip · "}
          {tip}
        </p>
      )}
      <div className={full ? "mixStack" : undefined}>
        {lanes.map(({ i, pitches, notes }) => (
          <div
            className={full ? "mixLane" : undefined}
            key={i}
            style={{ "--part": colors[i] } as CSSProperties}
          >
            {full && <b>{names[i]}</b>}
            <div className="genreRoll" aria-hidden="true">
              {Array.from({ length: 16 }, (_, j) => (
                <span key={j} className={column === j ? "lit" : ""} />
              ))}
              {notes
                .filter((n) => n.step >= startStep && n.step < startStep + 16)
                .map((n) => (
                  <i
                    key={n.step + "-" + n.pitch}
                    style={{
                      left: (n.step - startStep) * 6.25 + "%",
                      width: "calc(" + n.length * 6.25 + "% - 2px)",
                      top:
                        ((pitches.indexOf(n.pitch) + 0.5) * 100) /
                          pitches.length +
                        "%",
                      opacity:
                        step >= n.step && step < n.step + n.length ? 1 : 0.68,
                      height: full
                        ? Math.min(5, 32 / pitches.length) + "px"
                        : undefined,
                    }}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>
      <button className="genreAction" onClick={play}>
        {busy ? (
          <Square size={14} fill="currentColor" />
        ) : (
          <Play size={15} fill="currentColor" />
        )}
        {state === "loading"
          ? "Cancel loading"
          : busy
            ? "Stop example"
            : full
              ? "Play full band"
              : "Play " + names[index].toLowerCase() + " example"}
      </button>
      <div className="genreFoot" role="status">
        {state === "error"
          ? "Audio unavailable. Tap play to retry."
          : full
            ? "4 bars · Preview only"
            : "Bar " + (startStep / 16 + 1) + " / 4 · Preview only"}
      </div>
    </>
  );
}
