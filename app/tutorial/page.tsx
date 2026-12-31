"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  AudioWaveform,
  Check,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
} from "lucide-react";
import { initial, type Note } from "../store";
import * as audio from "../audio";
import { crossedBar, draw, lessons, nudge } from "./practice";
import "./tutorial.css";

const steps = Array.from({ length: 16 }, (_, i) => i);
function demo() {
  const song = structuredClone(initial);
  song.tracks[0].notes = [0, 16, 32, 48].flatMap((base) => [
    ...[4, 12].map((j) => ({ pitch: 1, step: base + j, length: 1 })),
    ...[0, 2, 4, 6, 8, 10, 12, 14].map((j) => ({
      pitch: 3,
      step: base + j,
      length: 1,
    })),
    ...(base ? [0, 8, base === 16 ? 10 : 14] : [8]).map((j) => ({
      pitch: 0,
      step: base + j,
      length: 1,
    })),
  ]);
  return song;
}
type Gesture = {
  pitch: number;
  start: number;
  original: Note[];
  erase: boolean;
  id: number;
};
export default function Tutorial() {
  const [phase, setPhase] = useState(0),
    [achieved, mark] = useState<number[]>([]);
  const [pos, seek] = useState(0),
    [playing, run] = useState(false),
    [loop, repeat] = useState(false);
  const [oct, shift] = useState(4),
    [hint, tell] = useState(""),
    [error, warn] = useState("");
  const [song, update] = useState(demo);
  const source = useRef(song),
    gesture = useRef<Gesture | null>(null),
    sample = useRef<number | null>(null);
  const piano = phase >= 4,
    index = piano ? 2 : 0,
    bar = Math.floor(pos / 16),
    offset = bar * 16;
  const lesson = lessons[phase],
    done = achieved.includes(phase),
    last = phase === lessons.length - 1;
  const rows = piano
    ? [7, 4, 2, 0].map((n, i) => ({
        pitch: (oct + 1) * 12 + n,
        label: ["G", "E", "D", "C"][i] + oct,
      }))
    : [
        { pitch: 0, label: "Kick" },
        { pitch: 1, label: "Snare" },
        { pitch: 3, label: "Hat" },
      ];
  function complete() {
    mark((a) => (a.includes(phase) ? a : [...a, phase]));
  }
  function pause() {
    audio.stop(false);
    run(false);
  }
  function jump(n: number, looping = loop) {
    if (playing) pause();
    audio.cue(n);
    seek(n);
    repeat(looping);
    if (playing) play(n, looping);
  }
  function play(start = pos, looping = loop) {
    warn("");
    run(true);
    audio.cue(start);
    let previous = -1;
    audio
      .start(
        (n) => {
          seek(n);
          if (
            phase === 0 &&
            (n === 0 ||
              (previous === -1 && start === 0) ||
              (!looping && n < previous)) &&
            source.current.tracks[0].notes.some(
              (a) => a.pitch === 0 && a.step === 0,
            )
          )
            complete();
          if (phase === 1 && crossedBar(previous < 0 ? start : previous, n))
            complete();
          if (phase === 2 && looping && previous > n) complete();
          if (phase === 3 && previous === -1 && start % 16 === 8) complete();
          previous = n;
        },
        [],
        looping ? Math.floor(start / 16) : null,
        () => source.current,
      )
      .catch(() => {
        pause();
        warn("Couldn’t start audio. Try Play again or skip this exercise.");
      });
  }
  function toggle() {
    if (playing) pause();
    else play();
  }
  function visit(i: number) {
    pause();
    gesture.current = null;
    sample.current = null;
    tell("");
    warn("");
    setPhase(i);
    const n = i === 2 ? 16 : i === 5 ? offset : 0;
    repeat(false);
    seek(n);
    audio.cue(n);
    if (i === 4 || i === 6) shift(4);
  }
  function reset() {
    const fresh = demo();
    source.current = fresh;
    update(fresh);
    mark([]);
    shift(4);
    visit(0);
  }
  useEffect(() => () => audio.stop(true), []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) toggle();
      }
      if (!playing && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        jump(nudge(pos, e.key === "ArrowLeft" ? -1 : 1, loop));
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function preview(pitch: number) {
    void audio
      .preview(index, pitch)
      .catch(() => warn("Audio preview unavailable."));
    if (phase === 6) {
      const a = sample.current;
      if (a !== null && Math.abs(a - pitch) === 12) {
        complete();
        tell("");
      } else
        tell(
          "Now change octave and tap " +
            rows.find((r) => r.pitch === pitch)?.label[0] +
            " again.",
        );
      sample.current = pitch;
    }
  }
  function paint(d: Gesture, end: number) {
    const notes = draw(d.original, d.pitch, d.start, end, d.erase, !piano);
    const next = {
      ...source.current,
      tracks: source.current.tracks.map((t, i) =>
        i === index ? { ...t, notes } : t,
      ),
    };
    source.current = next;
    update(next);
    if (phase === 4 && !d.erase && Math.abs(end - d.start) >= 3) complete();
    if (phase === 5 && d.erase) complete();
  }
  function begin(pitch: number, start: number, id: number) {
    const original = source.current.tracks[index].notes;
    const erase = original.some(
      (n) => n.pitch === pitch && start >= n.step && start < n.step + n.length,
    );
    gesture.current = { pitch, start, id, original, erase };
    paint(gesture.current, start);
    if (!playing && !erase)
      void audio
        .preview(index, pitch)
        .catch(() => warn("Audio preview unavailable."));
  }
  function column(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return (
      offset +
      Math.max(
        0,
        Math.min(15, Math.floor((16 * (e.clientX - r.left)) / r.width)),
      )
    );
  }
  function close() {
    location.assign(
      new URLSearchParams(location.search).get("from") === "solo"
        ? "/solo"
        : "/",
    );
  }
  const info =
    phase === 3 && !playing && pos % 16 === 8
      ? "That’s beat 3. Press Play."
      : hint || lesson.task;
  return (
    <div className={"learn" + (piano ? " keysMode" : "")}>
      <div className="learnTop">
        <button onClick={close} aria-label="Back">
          <ArrowLeft /> Exit tutorial
        </button>
        <strong>
          <AudioWaveform /> StrangerSounds
        </strong>
        <button onClick={reset}>
          <RotateCcw /> Restart
        </button>
      </div>
      <div className="course">
        <nav aria-label="Lessons">
          {lessons.map((l, i) => (
            <button
              key={l.name}
              onClick={() => visit(i)}
              aria-label={l.name}
              aria-current={phase === i ? "step" : undefined}
            >
              <i>{achieved.includes(i) ? <Check /> : i + 1}</i>
              <span>{l.name}</span>
            </button>
          ))}
        </nav>
        <div className="explain">
          <div>
            <small>
              LESSON {phase + 1} / {lessons.length}
            </small>
            <h1>{lesson.title}</h1>
            <p>{lesson.text}</p>
          </div>
          <div className="assignment" role="status">
            <strong>
              {last ? "Copying music" : done ? "✓ Nice work" : "Try it"}
            </strong>
            {done ? lesson.result : info}
          </div>
        </div>
        <div className="trainer">
          <div className="controls">
            <button className="startBeat" onClick={toggle}>
              {playing ? <Pause /> : <Play />}
              {playing ? "Pause" : "Play"}
            </button>
            <span className="position8">
              Bar {bar + 1} · Beat {1 + Math.floor((pos % 16) / 4)} · Step{" "}
              {(pos % 16) + 1}
            </span>
            <button
              className="repeatBeat"
              aria-pressed={loop}
              onClick={() => jump(pos, !loop)}
            >
              <Repeat2 />
              {loop ? "Looping bar " + (bar + 1) : "Loop this bar"}
            </button>
          </div>
          <div className="measures">
            {[0, 1, 2, 3].map((i) => (
              <button
                key={i}
                aria-pressed={bar === i}
                onClick={() => jump(i * 16)}
              >
                Bar {i + 1}
                <span>
                  <i
                    style={{
                      width:
                        (bar === i ? ((pos % 16) + 1) / 16 : 0) * 100 + "%",
                    }}
                  />
                </span>
              </button>
            ))}
          </div>
          <div className="editTitle">
            <b>{piano ? "Piano" : "Drums"}</b>
            {piano ? (
              <div>
                <button
                  aria-label="Octave down"
                  disabled={oct <= 2}
                  onClick={() => shift(oct - 1)}
                >
                  <ChevronDown />
                </button>{" "}
                Octave {oct}{" "}
                <button
                  aria-label="Octave up"
                  disabled={oct >= 6}
                  onClick={() => shift(oct + 1)}
                >
                  <ChevronUp />
                </button>
              </div>
            ) : (
              <span>4 beats × 4 steps</span>
            )}
          </div>
          <div className="playGrid">
            <div className="pRow">
              <span>Beat</span>
              <div
                className="cells counts"
                onPointerDown={(e) => {
                  if (!playing && e.button === 0) {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    jump(column(e));
                  }
                }}
                onPointerMove={(e) => {
                  if (
                    !playing &&
                    e.currentTarget.hasPointerCapture(e.pointerId)
                  )
                    jump(column(e));
                }}
              >
                {steps.map((j) => (
                  <button
                    key={j}
                    aria-label={"Step " + (j + 1)}
                    aria-current={pos === offset + j ? "step" : undefined}
                    disabled={playing}
                    onClick={(e) => {
                      if (e.detail === 0) jump(offset + j);
                    }}
                  >
                    {j % 4 ? ["", "e", "&", "a"][j % 4] : 1 + j / 4}
                  </button>
                ))}
              </div>
            </div>
            {rows.map(({ pitch, label }) => (
              <div key={pitch} className="pRow">
                <button onClick={() => preview(pitch)}>{label}</button>
                <div
                  className="cells pads8"
                  onPointerDown={(e) => {
                    if (e.button !== 0 || !e.isPrimary) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    begin(pitch, column(e), e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    const d = gesture.current;
                    if (
                      d &&
                      d.id === e.pointerId &&
                      e.currentTarget.hasPointerCapture(e.pointerId)
                    )
                      paint(d, d.start - (d.start % 16) + column(e) - offset);
                  }}
                  onLostPointerCapture={() => (gesture.current = null)}
                >
                  {steps.map((j) => {
                    const step = offset + j,
                      note = song.tracks[index].notes.find(
                        (n) =>
                          n.pitch === pitch &&
                          n.step <= step &&
                          n.step + n.length > step,
                      );
                    const guide =
                      !done &&
                      ((phase === 0 && pitch === 0 && j === 0) ||
                        (phase === 4 && pitch === 60 && j < 4));
                    return (
                      <button
                        key={j}
                        aria-label={label + " " + (j + 1)}
                        aria-pressed={!!note}
                        className={[
                          pos === step ? "at" : "",
                          guide ? "guide" : "",
                          note && note.step < step ? "connected" : "",
                        ].join(" ")}
                        onClick={(e) => {
                          if (e.detail === 0) {
                            begin(pitch, step, -1);
                            gesture.current = null;
                          }
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="underGrid">
            <span>
              {piano
                ? "Tap a note name to hear its pitch."
                : "Tap a row name to hear the sound."}
            </span>
            <div>
              <button
                disabled={playing}
                aria-label="Previous step"
                onClick={() => jump(nudge(pos, -1, loop))}
              >
                ←
              </button>
              <button
                disabled={playing}
                aria-label="Next step"
                onClick={() => jump(nudge(pos, 1, loop))}
              >
                →
              </button>
            </div>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="lessonFoot">
          <button disabled={!phase} onClick={() => visit(phase - 1)}>
            <ArrowLeft />
            Previous
          </button>
          <span>Practice stays here. Your music is safe.</span>
          {last ? (
            <button
              className="advance"
              onClick={() => location.assign("/dashboard")}
            >
              My bands <ArrowRight />
            </button>
          ) : (
            <button className="advance" onClick={() => visit(phase + 1)}>
              {done ? "Next lesson" : "Skip lesson"}
              <ArrowRight />
            </button>
          )}
        </div>
        {last && (
          <button className="toSolo" onClick={() => location.assign("/solo")}>
            Open solo studio
          </button>
        )}
      </div>
    </div>
  );
}
