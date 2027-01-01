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
  Copy,
  ClipboardPaste,
  MousePointer2,
  Undo2,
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
type Point = { pitch: number; step: number };
type Area = { from: Point; to: Point };
const tools = [
  { Icon: Undo2, label: "Undo the last edit" },
  { Icon: Copy, label: "Copy selected notes" },
  { Icon: ClipboardPaste, label: "Paste at the playhead" },
];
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
    [loop, repeat] = useState(true);
  const [selecting, mode] = useState(false);
  const [area, highlight] = useState<Area | null>(null);
  const anchor = useRef<Point | null>(null);
  const [clip, copy] = useState<Note[]>([]);
  const [help, explain] = useState("");
  const barsLesson = phase === 1,
    copying = phase === 8;
  const fixed = !barsLesson && phase !== 2;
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
  const [compact, setCompact] = useState(false);
  const [half, setHalf] = useState(0);
  useEffect(() => {
    const small = matchMedia("(max-width:600px)");
    const change = () => setCompact(small.matches);
    change();
    small.addEventListener("change", change);
    return () => small.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    setHalf(0);
  }, [phase]);
  useEffect(() => {
    if (!gesture.current && !anchor.current) setHalf(pos % 16 >= 8 ? 8 : 0);
  }, [pos]);
  const startStep = compact ? half : 0;
  const viewSteps = compact ? steps.slice(half, half + 8) : steps;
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
    if (!barsLesson) n = Math.max(0, Math.min(15, n));
    if (playing) pause();
    audio.cue(n);
    seek(n);
    repeat(looping);
    if (playing) play(n, looping);
  }
  function play(start = pos, looping = loop) {
    if (phase === 2 && !looping) {
      tell("First press Loop this bar, then Play.");
      return;
    }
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
        !barsLesson ? 0 : looping ? Math.floor(start / 16) : null,
        () => source.current,
      )
      .catch(() => {
        pause();
        warn("Couldn’t start audio. Try Play again or skip this exercise.");
      });
  }
  function toggle() {
    if (playing) pause();
    else play(phase === 0 ? 0 : pos);
  }
  function visit(i: number) {
    pause();
    gesture.current = null;
    sample.current = null;
    tell("");
    warn("");
    setPhase(i);
    highlight(null);
    anchor.current = null;
    mode(false);
    copy([]);
    explain("");
    const n = 0;
    repeat(i !== 1 && i !== 2);
    seek(n);
    audio.cue(n);
    if (i === 4 || i === 6 || i === 8) shift(4);
  }
  function inside(pitch: number, step: number, length = 1) {
    return (
      !!area &&
      pitch >= Math.min(area.from.pitch, area.to.pitch) &&
      pitch <= Math.max(area.from.pitch, area.to.pitch) &&
      step <= Math.max(area.from.step, area.to.step) &&
      step + length > Math.min(area.from.step, area.to.step)
    );
  }
  const picked = song.tracks[2].notes.filter((n) =>
    inside(n.pitch, n.step, n.length),
  );
  function collect() {
    if (!picked.length) {
      tell("Select a colored note first.");
      return;
    }
    const start = Math.min(...picked.map((n) => n.step));
    copy(picked.map((n) => ({ ...n, step: n.step - start })));
    highlight(null);
    anchor.current = null;
    if (playing) pause();
    tell("Copied. Choose a different step on the beat ruler, then Paste.");
  }
  function paste() {
    if (!clip.length) {
      tell("Copy your highlighted notes first.");
      return;
    }
    const start = area ? Math.min(area.from.step, area.to.step) : pos;
    const incoming = clip.map((n) => ({ ...n, step: n.step + start }));
    const notes = source.current.tracks[2].notes;
    if (
      incoming.some(
        (n) =>
          n.step + n.length > 16 ||
          notes.some(
            (a) =>
              a.pitch === n.pitch &&
              a.step < n.step + n.length &&
              n.step < a.step + a.length,
          ),
      )
    ) {
      tell("Choose an empty spot with enough room in Bar 1, then paste again.");
      return;
    }
    const next = structuredClone(source.current);
    next.tracks[2].notes.push(...incoming);
    source.current = next;
    update(next);
    highlight(null);
    complete();
  }
  function startArea(pitch: number, step: number) {
    if (playing) pause();
    const point = { pitch, step };
    anchor.current = point;
    highlight({ from: point, to: point });
    tell("");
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
      if (last) return;
      if (
        copying &&
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        ["c", "v"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        if (!e.repeat) {
          if (e.key.toLowerCase() === "c") collect();
          else paste();
        }
        return;
      }
      if (copying && e.key === "Escape") {
        highlight(null);
        anchor.current = null;
        mode(false);
        tell("");
      }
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
    if (copying) {
      highlight(null);
      tell("");
    }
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
      startStep +
      Math.max(
        0,
        Math.min(
          viewSteps.length - 1,
          Math.floor((viewSteps.length * (e.clientX - r.left)) / r.width),
        ),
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
  const kick = song.tracks[0].notes.some((n) => n.pitch === 0 && n.step === 0);
  const info =
    phase === 0 && kick
      ? playing
        ? "Listen for the deep thump when the beat repeats."
        : "Now press Play to hear your kick with the other drums."
      : phase === 0 && compact && half === 8 && !kick
        ? "Tap Beats 1–2 to find the outlined square."
        : phase === 3 && !playing && pos % 16 === 8
          ? "That’s beat 3. Press Play."
          : hint ||
            (copying && picked.length
              ? picked.length + " selected. Press Copy."
              : lesson.task);
  return (
    <div
      className={
        "learn" + (phase === 0 ? " firstBeat" : "") + (piano ? " keysMode" : "")
      }
    >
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
              {done ? "✓ Nice work" : last ? "Your first band" : "Try it"}
            </strong>
            {done ? lesson.result : info}
          </div>
        </div>
        {last ? (
          <div className="trainer practicePass">
            <strong>
              {done ? "1 of 4 parts submitted" : "Your practice turn"}
            </strong>
            <p>
              {done
                ? "You can start another song while the other three players take their turns."
                : "Need a break in a real band? Choose Return home, then My bands → Your turn → Resume. An inactive turn expires after 15 minutes."}
            </p>
            <button
              className="advance"
              onClick={() => (done ? reset() : complete())}
            >
              {done ? "Play again" : "Practice submitting"}
            </button>
          </div>
        ) : (
          <div className="trainer">
            <div className="controls">
              <button
                title={playing ? "Pause playback" : "Play from the playhead"}
                className={
                  "startBeat" +
                  (phase === 0 && kick && !done ? " nextBeat" : "")
                }
                onClick={toggle}
              >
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
                disabled={fixed}
                title={
                  fixed
                    ? "Practice stays on Bar 1"
                    : "Repeat only the current bar"
                }
                onClick={() => {
                  tell("");
                  jump(pos, !loop);
                }}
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
                  disabled={!barsLesson && i !== 0}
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
            {phase === 7 && (
              <div className="lessonTools">
                {tools.map(({ Icon, label }, i) => {
                  const reveal = () => {
                    explain(label);
                    if (i === 1) complete();
                  };
                  return (
                    <button
                      key={label}
                      title={label}
                      aria-label={label}
                      onPointerEnter={reveal}
                      onClick={reveal}
                      onFocus={reveal}
                    >
                      <Icon />
                    </button>
                  );
                })}
                <span role="status">
                  {help || "Hover, focus or tap an icon"}
                </span>
              </div>
            )}
            {copying && (
              <div className="lessonTools">
                <button
                  aria-pressed={selecting}
                  title="Drag to highlight notes"
                  onClick={() => {
                    mode(!selecting);
                    highlight(null);
                    tell("");
                  }}
                >
                  <MousePointer2 />
                  Select
                </button>
                <button
                  title="Copy selected notes"
                  disabled={!picked.length}
                  onClick={collect}
                >
                  <Copy />
                  Copy
                </button>
                <button
                  title="Paste at the playhead"
                  disabled={!clip.length}
                  onClick={paste}
                >
                  <ClipboardPaste />
                  Paste
                </button>
                <span>
                  {picked.length} selected · {clip.length} copied
                </span>
              </div>
            )}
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
            {compact && (
              <div className="practicePages">
                {[0, 8].map((step) => (
                  <button
                    key={step}
                    aria-pressed={step === half}
                    onClick={() => {
                      if (playing) pause();
                      setHalf(step);
                      audio.cue(offset + step);
                      seek(offset + step);
                    }}
                  >
                    {step ? "Beats 3–4" : "Beats 1–2"}
                  </button>
                ))}
              </div>
            )}
            <div className="playGrid">
              <div className="pRow">
                <span>Beat</span>
                <div
                  className="cells counts"
                  onPointerDown={(e) => {
                    if (!playing && e.button === 0) {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      if (copying) {
                        highlight(null);
                        tell(
                          clip.length
                            ? "Press Paste to place the copied notes."
                            : "",
                        );
                      }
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
                  {viewSteps.map((j) => (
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
                      if (copying && (selecting || e.shiftKey))
                        startArea(pitch, column(e));
                      else begin(pitch, column(e), e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      if (
                        copying &&
                        anchor.current &&
                        e.currentTarget.hasPointerCapture(e.pointerId)
                      ) {
                        const target = document
                          .elementFromPoint(e.clientX, e.clientY)
                          ?.closest<HTMLElement>("[data-practice-pitch]");
                        highlight({
                          from: anchor.current,
                          to: {
                            pitch: Number(
                              target?.dataset.practicePitch ?? pitch,
                            ),
                            step: column(e),
                          },
                        });
                        return;
                      }
                      const d = gesture.current;
                      if (
                        d &&
                        d.id === e.pointerId &&
                        e.currentTarget.hasPointerCapture(e.pointerId)
                      )
                        paint(d, d.start - (d.start % 16) + column(e) - offset);
                    }}
                    onLostPointerCapture={() => {
                      gesture.current = null;
                      anchor.current = null;
                    }}
                  >
                    {viewSteps.map((j) => {
                      const step = offset + j,
                        note = song.tracks[index].notes.find(
                          (n) =>
                            n.pitch === pitch &&
                            n.step <= step &&
                            n.step + n.length > step,
                        );
                      const guide =
                        !done &&
                        ((phase === 0 && !kick && pitch === 0 && j === 0) ||
                          (phase === 4 && pitch === 60 && j < 4));
                      return (
                        <button
                          key={j}
                          data-practice-pitch={pitch}
                          aria-label={label + " " + (j + 1)}
                          aria-pressed={!!note}
                          className={[
                            pos === step ? "at" : "",
                            guide ? "guide" : "",
                            copying && inside(pitch, step) ? "highlighted" : "",
                            note && note.step < step ? "connected" : "",
                          ].join(" ")}
                          onClick={(e) => {
                            if (e.detail === 0) {
                              if (copying && (selecting || e.shiftKey))
                                startArea(pitch, step);
                              else begin(pitch, step, -1);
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
        )}
        {phase === 0 && done && (
          <div className="beatReady">
            <button
              className="advance"
              onClick={() => location.assign("/multiplayer")}
            >
              Join a band <ArrowRight />
            </button>
            <button onClick={() => visit(1)}>Keep learning</button>
          </div>
        )}
        <div className="lessonFoot">
          {phase === 0 ? (
            <button onClick={() => location.assign("/solo")}>
              Solo studio
            </button>
          ) : (
            <button onClick={() => visit(phase - 1)}>
              <ArrowLeft />
              Previous
            </button>
          )}
          <span>Practice stays here. Your music is safe.</span>
          {last ? (
            <button
              className="advance"
              onClick={() => location.assign("/multiplayer")}
            >
              Join a band <ArrowRight />
            </button>
          ) : phase === 0 && done ? (
            <button onClick={() => visit(9)}>How turns work</button>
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
