"use client";
import { useBand } from "./bands";
import { useState, useRef, useEffect, CSSProperties } from "react";
import {
  Drum,
  Guitar,
  Piano,
  AudioWaveform,
  Play,
  Pause,
  Square,
  Download,
  Undo2,
  Redo2,
  Copy,
  ClipboardPaste,
  Trash2,
  Eye,
  EyeOff,
  Check,
  Repeat2,
  LockKeyhole,
  Volume2,
  ChevronDown,
  SlidersHorizontal,
  Headphones,
  ChevronUp,
} from "lucide-react";
import {
  useStudio,
  current,
  colors,
  names,
  drums,
  key,
  presets,
  Note,
  Song,
} from "./store";
import * as audio from "./audio";
const icons = [Drum, AudioWaveform, Piano, Guitar];
const accent = (i: number) => ({ "--accent": colors[i] }) as CSSProperties;
const pitchName = (p: number) =>
  ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][p % 12] +
  (Math.floor(p / 12) - 1);
const pad = (n: number) => String(n).padStart(2, "0");
function Wave({ i }: { i: number }) {
  return (
    <svg className="wave" viewBox="0 0 88 30" aria-hidden>
      {Array.from({ length: 30 }, (_, j) => {
        const y = Math.round(
          Math.abs(Math.cos(j * 0.72 + i) * Math.sin(j * 0.23 + i + 1)) * 12 +
            1,
        );
        return (
          <path
            key={j}
            d={"M" + (1 + j * 3) + " " + (15 - y) + "v" + 2 * y}
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}
function DrumIcon({ p }: { p: number }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {p === 0 ? (
        <>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="5" />
          <path d="M5 16l-2 5m16-5 2 5" />
        </>
      ) : p === 2 ? (
        <path d="M5 11l6 6m-3-8 6 6m-3-8 6 6m-3-8 6 6q3 4-2 9t-10 0L3 15q-2-4 2-4M3 7 1 5m5 0L5 2m4 2V1" />
      ) : [3, 4, 5, 10, 11, 12].includes(p) ? (
        <>
          <path d="M12 3v18m-4 0 4-4 4 4M2 9q10-5 20 0Z" />
          {p < 6 && <path d={"M2 " + [11, 15, 12][p - 3] + "h20"} />}
        </>
      ) : p === 13 ? (
        <path d="M3 16 16 3l5 5-13 13zM6 13l5 5m2-12 5 5" />
      ) : p === 14 ? (
        <path d="M7 5h10l4 14H3zM5 16h14M10 5V2h4v3" />
      ) : (
        <>
          <ellipse cx="12" cy="8" rx="9" ry="4" />
          <path d="M3 8v7c0 6 18 6 18 0V8M8 12v6m8-6v6" />
        </>
      )}
    </svg>
  );
}
export default function Studio() {
  const { song, edit, back, forward, undo } = useStudio();
  const [idx, select] = useState(0),
    [bar, setBar] = useState(0),
    [pos, seek] = useState(-1),
    [playing, run] = useState(false);
  const [ghost, show] = useState(true),
    [clip, copy] = useState<{ idx: number; notes: Note[] }>(),
    [saved, save] = useState(false);
  const [oct, shift] = useState([0, 0, 0, 0]),
    [busy, wait] = useState(false),
    [msg, say] = useState("");
  const drag = useRef<{
    step: number;
    pitch: number;
    erase: boolean;
    last: number;
  } | null>(null);
  const { active, band, panel, modal, loading, welcome, toast } = useBand(
    select,
    halt,
  );
  const locked = !!band && (band.locked || band.mine !== idx || loading);
  const track = song.tracks[idx],
    offset = bar * 16,
    base = [0, 24, 48, 60][idx] + 12 * oct[idx];
  const rows = Array.from({ length: idx ? 25 : 16 }, (_, j) =>
    idx ? base + 24 - j : j,
  );
  const change = (fn: (t: Song["tracks"][number]) => void, record = true) =>
    !locked && edit((s) => fn(s.tracks[idx]), record);
  useEffect(() => {
    try {
      const data = localStorage.getItem(key);
      if (data) {
        const song: Song = JSON.parse(data);
        // Retain the full original for legacy eight-bar projects.
        if (song.bars > 4 && !localStorage.getItem(key + "-legacy"))
          localStorage.setItem(key + "-legacy", data);
        song.bars = Math.max(4, song.bars);
        useStudio.setState({ song });
      }
      save(true);
    } catch {}
    const unsub = useStudio.subscribe(({ song }) => {
      audio.sync();
      setBar((n) => Math.min(n, song.bars - 1));
      try {
        if (active.current) return;
        localStorage.setItem(key, JSON.stringify(song));
        save(true);
      } catch {
        save(false);
      }
    });
    const release = () => {
      drag.current = null;
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      unsub();
      audio.stop(true);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, []);
  useEffect(() => {
    if (msg) {
      const id = setTimeout(() => say(""), 2200);
      return () => clearTimeout(id);
    }
  }, [msg]);
  const [loop, setLoop] = useState<number | null>(null);
  const [layer, setLayer] = useState(0);
  const order = useRef<number[]>([]);
  function halt(reset = true) {
    audio.stop(reset);
    run(false);
    if (reset) {
      setLoop(null);
      setLayer(0);
      order.current = [];
      seek(-1);
      setBar(0);
    }
  }
  function toggle(reveal = false) {
    if (reveal && band?.finished === 4) {
      halt();
      order.current = band.parts.map((p) => p.seat);
      edit(
        (s) =>
          s.tracks.forEach((t) => {
            t.mute = false;
            t.solo = false;
          }),
        false,
      );
    } else if (playing) return halt(false);
    launch(reveal ? null : loop);
  }
  function launch(range: number | null) {
    run(true);
    audio
      .start(
        (n, layer) => {
          setLayer(layer);
          seek(n);
          setBar(Math.floor(n / 16));
        },
        order.current,
        range,
      )
      .catch(() => {
        halt();
        say("Audio unavailable. Try reopening in Chrome.");
      });
  }
  function reposition(n: number, range: number | null) {
    if (playing) audio.stop(false);
    order.current = [];
    setLayer(0);
    setLoop(range);
    setBar(Math.floor(n / 16));
    seek(n);
    audio.cue(n);
    if (playing) launch(range);
  }
  function pickBar(j: number) {
    reposition(j * 16, loop === null ? null : j);
  }
  function scrub(e: React.PointerEvent<HTMLDivElement>) {
    if (playing) return;
    const r = e.currentTarget.getBoundingClientRect();
    const j = Math.max(
      0,
      Math.min(15, Math.floor((16 * (e.clientX - r.left)) / r.width)),
    );
    reposition(offset + j, loop);
  }
  const inside = (a: Note) => a.step >= offset && a.step < offset + 16;
  function duplicate() {
    copy({
      idx,
      notes: track.notes
        .filter(inside)
        .map((a) => ({ ...a, step: a.step - offset })),
    });
    say(names[idx] + " bar copied");
  }
  function paste() {
    if (clip?.idx === idx)
      change(
        (t) =>
          (t.notes = [
            ...t.notes.filter((a) => !inside(a)),
            ...clip.notes.map((a) => ({ ...a, step: a.step + offset })),
          ]),
      );
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (modal || loading || welcome) return;
      if (["INPUT", "SELECT"].includes((e.target as HTMLElement).tagName))
        return;
      if (
        !playing &&
        ["ArrowLeft", "ArrowRight"].includes(e.key) &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        e.preventDefault();
        const base = loop === null ? 0 : loop * 16;
        const end = loop === null ? song.bars * 16 - 1 : base + 15;
        reposition(
          Math.max(
            base,
            Math.min(
              end,
              (pos < 0 ? offset : pos) + (e.key === "ArrowLeft" ? -1 : 1),
            ),
          ),
          loop,
        );
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) toggle();
      }
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === "z") {
          e.preventDefault();
          if (!locked) undo(e.shiftKey);
        }
        if (k === "c") duplicate();
        if (k === "v") paste();
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  function down(pitch: number, step: number) {
    if (locked) return;
    const found = track.notes.find(
      (a) => a.pitch === pitch && step >= a.step && step < a.step + a.length,
    );
    drag.current = { pitch, step, erase: !!found, last: step };
    change((t) => {
      if (found)
        t.notes = t.notes.filter(
          (a) => a.pitch !== pitch || a.step !== found.step,
        );
      else t.notes.push({ pitch, step, length: 1 });
    });
    if (!found && !playing) audio.preview(idx, pitch);
  }
  function move(step: number) {
    const d = drag.current;
    if (!d || step === d.last || step < offset || step >= offset + 16) return;
    const low = Math.min(d.step, step),
      high = Math.max(d.step, step);
    change((t) => {
      t.notes = t.notes.filter(
        (a) => a.pitch !== d.pitch || a.step > high || a.step + a.length <= low,
      );
      if (!d.erase) {
        if (idx)
          t.notes.push({ pitch: d.pitch, step: low, length: high - low + 1 });
        else
          for (let j = low; j <= high; j++)
            t.notes.push({ pitch: d.pitch, step: j, length: 1 });
      }
    }, false);
    d.last = step;
  }
  if (welcome) return welcome;
  const playingStep = pos - offset;
  const position = pos < 0 ? offset : pos;
  return (
    <main style={accent(idx)}>
      <header>
        <div className="brand">
          <span>
            <AudioWaveform size={24} strokeWidth={2.8} />
          </span>
          StrangerSounds
        </div>
        <div className="transport">
          <button title="Stop and rewind" onClick={() => halt()}>
            <Square size={15} fill="currentColor" />
          </button>
          <button
            className="play"
            title={playing ? "Pause" : "Play"}
            onClick={() => toggle()}
          >
            {playing ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>
          <div className="count">
            {pad(1 + Math.floor(position / 16))}
            <i>.</i>
            {pad(1 + Math.floor((position % 16) / 4))}
            <i>.</i>
            {pad((position % 4) + 1)}
          </div>
          <label className="bpm">
            <input
              aria-label="Tempo"
              disabled={!!band}
              type="number"
              min={50}
              max={220}
              key={song.bpm}
              defaultValue={song.bpm}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              onBlur={(e) => {
                e.target.value = String(
                  Math.min(220, Math.max(50, +e.target.value)),
                );
                edit((s) => (s.bpm = +e.target.value));
              }}
            />{" "}
            BPM
          </label>
          <span className="meter">4/4</span>
        </div>
        <div className="actions">
          <small>
            {band ? (
              band.locked ? (
                "Listening"
              ) : (
                "Band mode"
              )
            ) : saved ? (
              <>
                <Check size={15} /> Saved locally
              </>
            ) : (
              "Session only"
            )}
          </small>
          <button
            className="box export"
            disabled={busy}
            onClick={async () => {
              wait(true);
              try {
                await audio.exportWav();
              } catch {
                say("Could not export WAV");
              } finally {
                wait(false);
              }
            }}
          >
            <Download />
            {busy ? "Rendering…" : "Export WAV"}
          </button>
        </div>
      </header>
      {panel}
      {toast}
      {modal}
      <div className="workspace">
        <aside>
          <div className="section">
            <SlidersHorizontal /> Mixer <b>04</b>
          </div>
          {song.tracks.map((t, i) => {
            const Icon = icons[i];
            return (
              <article
                key={i}
                className={idx === i ? "selected" : ""}
                style={accent(i)}
              >
                <button
                  className="track"
                  onClick={() => {
                    drag.current = null;
                    select(i);
                  }}
                >
                  <span>
                    <Icon size={22} />
                  </span>
                  <strong>
                    {names[i]}
                    {band && (band.locked || i !== band.mine) && (
                      <LockKeyhole
                        className="trackLock"
                        aria-label="Read only"
                      />
                    )}
                    <small>{presets[i][t.preset]}</small>
                  </strong>
                  <Wave i={i} />
                </button>
                <div className="mix">
                  {(["mute", "solo"] as const).map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={t[mode]}
                      title={mode + " " + names[i]}
                      onClick={() =>
                        edit((s) => (s.tracks[i][mode] = !t[mode]))
                      }
                    >
                      {mode[0].toUpperCase()}
                    </button>
                  ))}
                  <Volume2 />
                  <input
                    aria-label={names[i] + " volume"}
                    type="range"
                    min="0"
                    max="100"
                    value={t.volume}
                    style={{
                      background:
                        "linear-gradient(to right,var(--accent) " +
                        t.volume +
                        "%, #3c4049 0)",
                    }}
                    onChange={(e) =>
                      edit((s) => (s.tracks[i].volume = +e.target.value), false)
                    }
                  />
                  <small>{t.volume}</small>
                </div>
              </article>
            );
          })}
          <div className="headphones">
            <Headphones /> Headphones recommended
          </div>
        </aside>
        <section className={locked ? "readonly" : ""}>
          {band && (
            <div className="partinfo">
              {band.finished === 4 ? (
                <div className="reveal">
                  <button className="box" onClick={() => toggle(true)}>
                    ▶ Play in order
                  </button>
                  {band.parts.map((p, i) => (
                    <span
                      key={p.seat}
                      style={{
                        color: colors[p.seat],
                        opacity: layer && i >= layer ? 0.4 : 1,
                      }}
                    >
                      {i + 1}. {names[p.seat]}
                    </span>
                  ))}
                  {layer > 0 && (
                    <button className="box" onClick={() => halt()}>
                      End reveal
                    </button>
                  )}
                </div>
              ) : band.waiting ? (
                "Another player is finishing their turn."
              ) : band.locked ? (
                "Your part is locked. Later contributions stay hidden until the fourth player submits."
              ) : locked ? (
                "Listening to " +
                names[idx] +
                " · Select " +
                names[band.mine] +
                " to edit your part."
              ) : (
                "You’re on " +
                names[idx] +
                ". Only you hear your draft. Submit when you’re ready."
              )}
            </div>
          )}
          {locked && band && (
            <div className="readNotice" role="status">
              <LockKeyhole size={18} />
              <strong>View only</strong>
              <span>
                {band.locked
                  ? "Submitted tracks are locked."
                  : names[idx] + " belongs to another player."}
              </span>
              {!band.locked && (
                <button onClick={() => select(band.mine)}>
                  Edit my {names[band.mine]}
                </button>
              )}
            </div>
          )}
          <div className="tools">
            <h1>{idx ? names[idx] + " roll" : "Drum sequencer"}</h1>
            <label className="box preset">
              <span />
              {presets[idx][track.preset]}
              <ChevronDown />
              <select
                aria-label="Sound preset"
                disabled={locked}
                value={track.preset}
                onChange={(e) => change((t) => (t.preset = +e.target.value))}
              >
                {presets[idx].map((item, j) => (
                  <option key={item} value={j}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <div className="buttons">
              <button
                title="Undo"
                disabled={locked || !back.length}
                onClick={() => undo()}
              >
                <Undo2 />
              </button>
              <button
                title="Redo"
                disabled={locked || !forward.length}
                onClick={() => undo(true)}
              >
                <Redo2 />
              </button>
              <em />
              <button
                title="Copy track bar"
                disabled={locked}
                onClick={duplicate}
              >
                <Copy />
              </button>
              <button
                title="Paste track bar"
                disabled={locked || idx !== clip?.idx}
                onClick={paste}
              >
                <ClipboardPaste />
              </button>
              <button
                title="Clear track bar"
                disabled={locked}
                onClick={() =>
                  change((t) => (t.notes = t.notes.filter((a) => !inside(a))))
                }
              >
                <Trash2 />
              </button>
            </div>
          </div>
          <div className="timeline">
            <button
              className="box loopButton"
              aria-pressed={loop !== null}
              title="Repeat just the current bar. Export always includes the full song."
              onClick={() =>
                reposition(pos < 0 ? offset : pos, loop === null ? bar : null)
              }
            >
              <Repeat2 />
              {loop === null ? "Loop this bar" : "Looping bar " + (loop + 1)}
            </button>
            <div className="tabs">
              {Array.from({ length: song.bars }, (_, j) => (
                <button
                  key={j}
                  aria-pressed={bar === j}
                  onClick={() => pickBar(j)}
                >
                  Bar {j + 1}
                </button>
              ))}
            </div>
            <button
              className="ghost"
              aria-pressed={ghost}
              onClick={() => show(!ghost)}
            >
              {ghost ? <Eye /> : <EyeOff />}Ghost notes
            </button>
          </div>
          <div className="scroller">
            <div className={"gridwrap " + (idx ? "pitched" : "")}>
              <div className="line ruler">
                <div className="label">
                  {idx ? (
                    <>
                      {[-1, 1].map((n) => (
                        <button
                          key={n}
                          title={"Octave " + (n === 1 ? "up" : "down")}
                          disabled={base + n * 12 < 12 || base + n * 12 > 96}
                          onClick={() =>
                            shift((o) =>
                              o.map((x, i) => (idx === i ? x + n : x)),
                            )
                          }
                        >
                          {n === 1 ? <ChevronUp /> : <ChevronDown />}
                        </button>
                      ))}
                      Octave
                    </>
                  ) : (
                    "SOUND"
                  )}
                </div>
                <div
                  className="steps scrub"
                  title={
                    playing
                      ? "Pause to move the playhead"
                      : "Click or drag to move the playhead"
                  }
                  onPointerDown={(e) => {
                    if (e.button === 0 && !playing) {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      scrub(e);
                    }
                  }}
                  onPointerMove={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId))
                      scrub(e);
                  }}
                >
                  {Array.from({ length: 16 }, (_, j) => (
                    <button
                      type="button"
                      disabled={playing}
                      onClick={() => reposition(offset + j, loop)}
                      aria-label={`Bar ${bar + 1} step ${j + 1}`}
                      aria-current={j === playingStep ? "step" : undefined}
                      className={j === playingStep ? "current" : ""}
                      key={j}
                    >
                      {j % 4
                        ? ["", "e", "&", "a"][j % 4]
                        : 1 + Math.floor(j / 4)}
                    </button>
                  ))}
                </div>
              </div>
              {ghost &&
                song.tracks.map(
                  (t, i) =>
                    i !== idx &&
                    t.notes.some(inside) && (
                      <div
                        className="line hint"
                        key={"ref" + i}
                        style={accent(i)}
                      >
                        <div className="label">
                          <Eye />
                          {i === 0 ? "Kick" : names[i]}
                        </div>
                        <div className="steps">
                          {Array.from({ length: 16 }, (_, j) => (
                            <span
                              key={j}
                              style={{
                                background: t.notes.some(
                                  (a) =>
                                    (i !== 0 || a.pitch === 0) &&
                                    a.step <= offset + j &&
                                    a.step + a.length > offset + j,
                                )
                                  ? "var(--accent)"
                                  : "#2c3039",
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    ),
                )}
              {rows.map((p) => {
                const other = song.tracks.flatMap((t, i) =>
                  i === idx || !ghost
                    ? []
                    : t.notes
                        .filter((a) => inside(a) && idx && i && a.pitch === p)
                        .map((a) => ({ ...a, i })),
                );
                return (
                  <div
                    key={p}
                    className={
                      "line " +
                      (idx && pitchName(p).includes("♯") ? "sharp" : "")
                    }
                  >
                    <button
                      className="label"
                      onClick={() => audio.preview(idx, p)}
                    >
                      {idx ? (
                        pitchName(p)
                      ) : (
                        <>
                          <DrumIcon p={p} />
                          {drums[p]}
                        </>
                      )}
                    </button>
                    <div
                      className="steps"
                      onPointerMove={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        move(
                          offset +
                            Math.floor((16 * (e.clientX - r.left)) / r.width),
                        );
                      }}
                    >
                      {Array.from({ length: 16 }, (_, j) => {
                        const step = j + offset,
                          note = track.notes.find(
                            (a) =>
                              a.pitch === p &&
                              step >= a.step &&
                              step < a.step + a.length,
                          );
                        return (
                          <button
                            key={j}
                            aria-label={
                              (idx ? pitchName(p) : drums[p]) +
                              " step " +
                              (j + 1)
                            }
                            aria-pressed={!!note}
                            className={
                              (playingStep === j ? "current " : "") +
                              (note ? "lit " : "") +
                              (note && note.step < step ? "joined" : "")
                            }
                            disabled={locked}
                            onPointerDown={(e) => {
                              if (e.button !== 0) return;
                              e.currentTarget.parentElement!.setPointerCapture(
                                e.pointerId,
                              );
                              down(p, step);
                            }}
                            onClick={(e) => {
                              if (e.detail === 0) {
                                down(p, step);
                                drag.current = null;
                              }
                            }}
                          >
                            {other
                              .filter(
                                (a) =>
                                  step >= a.step && step < a.step + a.length,
                              )
                              .map((a, l) => (
                                <i
                                  key={l}
                                  style={{ background: colors[a.i] }}
                                />
                              ))}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <footer>
            <span>
              {playing
                ? "Pause to seek"
                : "Click or drag the beat ruler to seek"}
            </span>
            <span>
              {idx
                ? "Drag to draw a note · Tap to erase"
                : "Tap to toggle · Drag to paint"}
            </span>
            <span>
              <kbd>Space</kbd> Play / pause
            </span>
            <span>1/16 grid</span>
          </footer>
        </section>
      </div>
      {msg && <output>{msg}</output>}
    </main>
  );
}
