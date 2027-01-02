"use client";
import { More } from "./Pocket";
import Reveal, { PlayerCredit } from "./Reveal";
import Palette from "./Palette";
import SoloReel from "./SoloReel";
import { hasTakes, worldRows } from "../../lib/drumKits.mjs";
import type { Band } from "./bandClient";
import type { ReactNode } from "react";
import { useState, useRef, useEffect, CSSProperties } from "react";
import {
  Drum,
  Music2,
  Piano,
  AudioWaveform,
  Play,
  Pause,
  Square,
  Download,
  Video,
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
  CaseSensitive,
  MousePointer2,
  Pencil,
} from "lucide-react";
import { useStudio, colors, names, drums, presets, Note, Song } from "../store";
import * as audio from "../audio";
const icons = [Drum, AudioWaveform, Piano, Music2];
const accent = (i: number) => ({ "--accent": colors[i] }) as CSSProperties;
const pitchName = (p: number) =>
  ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][p % 12] +
  (Math.floor(p / 12) - 1);
type Selection = {
  idx: number;
  bar: number;
  start: number;
  end: number;
  low: number;
  high: number;
};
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
type EditorProps = {
  onHome?: () => void;
  soloTitle?: string;
  sourceCredits?: { seat: number; alias: string }[];
  idx: number;
  select: (i: number) => void;
  panel: ReactNode | ((pause: () => void) => ReactNode);
  toast?: ReactNode;
  modal?: ReactNode;
  band?: Band;
  loading?: boolean;
  fixedBars?: boolean;
  saved?: boolean;
  saveStatus?: string;
};
export default function Editor({
  onHome,
  soloTitle,
  sourceCredits,
  idx,
  select,
  panel,
  toast,
  modal,
  band,
  loading = false,
  fixedBars = false,
  saved = false,
  saveStatus,
}: EditorProps) {
  const [celebrate, party] = useState(false);
  useEffect(() => {
    if (band?.reveal && band.finished === 4) {
      audio.stop(true);
      run(false);
      party(true);
    }
  }, [band?.room, band?.reveal, band?.finished]);
  const { song, edit, back, forward, undo } = useStudio();
  const [velocity, setVelocity] = useState(100),
    [metro, toggleMetro] = useState(false),
    [reel, showReel] = useState(false);
  const clicks = useRef(false);
  const [bar, setBar] = useState(0),
    [pos, seek] = useState(-1),
    [playing, run] = useState(false);
  const [ghost, show] = useState(true),
    [clip, copy] = useState<{
      idx: number;
      notes: Note[];
      section?: boolean;
    }>();
  const clipboardRef = useRef<typeof clip>(undefined);
  const [selectMode, setSelectMode] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const selecting = useRef<Selection | null>(null);
  const [showNoteNames, setShowNoteNames] = useState(true);
  const [oct, shift] = useState(() =>
      [0, 24, 48, 60].map((base, i) => {
        if (!fixedBars || !i || !song.tracks[i].notes.length) return 0;
        const lowest = Math.min(...song.tracks[i].notes.map((n) => n.pitch));
        return (Math.min(96, Math.floor(lowest / 12) * 12) - base) / 12;
      }),
    ),
    [busy, wait] = useState(false),
    [msg, say] = useState("");
  const drag = useRef<{
    step: number;
    pitch: number;
    erase: boolean;
    last: number;
  } | null>(null);
  const resize = useRef<{
    id: number;
    track: number;
    pitch: number;
    start: number;
    x: number;
    original: number;
    last: number;
    width: number;
    limit: number;
    recorded: boolean;
  } | null>(null);
  const other = !!band && (band.locked || band.mine !== idx || loading);
  const linked =
    !!band && !other && song.bars === 8 && !!song.tracks[idx].linked;
  const mirror = linked && bar >= 4;
  const locked = other || mirror;
  const [mixer, setMixer] = useState(false);
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState(false);
  const [pageSize, setPageSize] = useState(8);
  const [pageStep, setPageStep] = useState(0);
  const [pan, setPan] = useState(false);
  const [focusGrid, setFocusGrid] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const displayColumns = phone ? pageSize : 16;
  const firstStep = phone
    ? Math.floor(pageStep / displayColumns) * displayColumns
    : 0;
  const visibleSteps = Array.from(
    { length: displayColumns },
    (_, j) => firstStep + j,
  );
  const scrolling = phone && (pan || locked);
  useEffect(() => {
    const query = matchMedia(
      navigator.maxTouchPoints > 0
        ? "(max-width:1024px)"
        : "(max-width:760px), (pointer:coarse) and (max-width:1024px)",
    );
    const detect = () => {
      setPhone(query.matches);
      setPan(false);
      setFocusGrid(false);
    };
    detect();
    query.addEventListener("change", detect);
    return () => query.removeEventListener("change", detect);
  }, []);
  useEffect(() => {
    if (
      phone &&
      playing &&
      pos >= 0 &&
      !drag.current &&
      !resize.current &&
      !selecting.current &&
      !moving.current
    )
      setPageStep(pos % 16);
  }, [phone, playing, pos]);
  useEffect(() => {
    if (!phone) return;
    setPan(false);
    const el = grid.current;
    if (!el) return;
    const existing = el.querySelector<HTMLElement>(".lit");
    el.scrollTop = existing
      ? Math.max(
          0,
          existing.getBoundingClientRect().top -
            el.getBoundingClientRect().top -
            el.clientHeight * 0.4,
        )
      : idx
        ? (el.scrollHeight - el.clientHeight) / 2
        : 0;
  }, [phone, idx]);
  function showGrid() {
    if (focusGrid && selectMode) setEditing(true);
    setFocusGrid((v) => !v);
    requestAnimationFrame(() =>
      grid.current?.closest("section")?.scrollIntoView({ block: "start" }),
    );
  }
  function columnAt(el: HTMLElement, x: number) {
    const r = el.getBoundingClientRect();
    return (
      firstStep +
      Math.max(
        0,
        Math.min(
          displayColumns - 1,
          Math.floor((displayColumns * (x - r.left)) / r.width),
        ),
      )
    );
  }
  const tabList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = tabList.current,
      tab = list?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (list && tab) {
      const r = tab.getBoundingClientRect(),
        parent = list.getBoundingClientRect();
      if (r.right > parent.right) list.scrollLeft += r.right - parent.right;
      else if (r.left < parent.left) list.scrollLeft -= parent.left - r.left;
    }
  }, [bar, song.bars]);
  useEffect(() => {
    halt();
    setSelection(null);
  }, [song.bars]);
  const track = song.tracks[idx],
    offset = bar * 16,
    base = [0, 24, 48, 60][idx] + 12 * oct[idx];
  const drumNames = track.preset === 7 ? worldRows : drums;
  const rows = Array.from({ length: idx ? 25 : 16 }, (_, j) =>
    idx ? base + 24 - j : j,
  );
  const change = (fn: (t: Song["tracks"][number]) => void, record = true) =>
    !locked &&
    edit((s) => {
      const t = s.tracks[idx];
      fn(t);
      if (t.linked && band && s.bars === 8) {
        const first = t.notes.filter((n) => n.step < 64);
        t.notes = [
          ...first,
          ...first.map((n) => ({ ...n, step: n.step + 64 })),
        ];
      }
    }, record);

  function resizeSong(bars: number) {
    const end = bars * 16;
    if (
      song.tracks.some((t) => t.notes.some((n) => n.step + n.length > end)) &&
      !window.confirm(
        "Shortening this song removes notes after bar " +
          bars +
          " across all instruments. Continue?",
      )
    )
      return;
    edit((s) => {
      s.bars = bars;
      for (const t of s.tracks)
        t.notes = t.notes
          .filter((n) => n.step < end)
          .map((n) => ({ ...n, length: Math.min(n.length, end - n.step) }));
    });
  }
  function duplicateBar(to = bar + 1) {
    const next = to * 16;
    if (locked || to === bar || to >= (linked ? 4 : song.bars)) return;
    const source = track.notes.filter(
      (n) => n.step < offset + 16 && n.step + n.length > offset,
    );
    if (!source.length) {
      say("This bar is empty");
      return;
    }
    if (
      track.notes.some((n) => n.step < next + 16 && n.step + n.length > next) &&
      !window.confirm("Replace " + names[idx] + " in bar " + (to + 1) + "?")
    )
      return;
    change((t) => {
      const keep = t.notes.flatMap((n) => {
        if (n.step >= next + 16 || n.step + n.length <= next) return [n];
        const pieces: Note[] = [];
        if (n.step < next) pieces.push({ ...n, length: next - n.step });
        if (n.step + n.length > next + 16)
          pieces.push({
            ...n,
            step: next + 16,
            length: n.step + n.length - next - 16,
          });
        return pieces;
      });
      t.notes = [
        ...keep,
        ...source.map((n) => ({
          ...n,
          step: Math.max(n.step, offset) - offset + next,
          length:
            Math.min(n.step + n.length, offset + 16) - Math.max(n.step, offset),
        })),
      ];
    });
    pickBar(to);
  }
  useEffect(() => {
    const unsub = useStudio.subscribe(({ song }) => {
      audio.sync();
      setBar((n) => Math.min(n, song.bars - 1));
    });
    const release = () => {
      resize.current = null;
      drag.current = null;
      selecting.current = null;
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
  function halt(reset = true) {
    audio.stop(reset);
    run(false);
    if (reset) {
      setLoop(null);
      seek(-1);
      setBar(0);
    }
  }
  function openVideo() {
    halt();
    party(false);
    showReel(true);
  }
  function toggle() {
    if (playing) return halt(false);
    launch(loop);
  }
  function launch(range: number | null) {
    run(true);
    audio
      .start(
        (n) => {
          seek(n);
          setBar(Math.floor(n / 16));
        },
        [],
        range,
        undefined,
        () => clicks.current,
      )
      .catch(() => {
        halt();
        say("Audio unavailable. Try reopening in Chrome.");
      });
  }
  function reposition(n: number, range: number | null) {
    if (playing) audio.stop(false);
    setLoop(range);
    setBar(Math.floor(n / 16));
    seek(n);
    audio.cue(n);
    if (playing) launch(range);
  }
  function pickBar(j: number) {
    setPageStep(0);
    reposition(j * 16, loop === null ? null : j);
  }
  function scrub(e: React.PointerEvent<HTMLDivElement>) {
    if (playing) return;
    const j = columnAt(e.currentTarget, e.clientX);
    reposition(offset + j, loop);
  }
  useEffect(() => {
    setSelection(null);
    selecting.current = null;
  }, [idx, bar, locked]);
  const activeSelection =
    selection?.idx === idx && selection.bar === bar ? selection : null;
  const isSelected = (a: Note) =>
    !!activeSelection &&
    a.pitch >= activeSelection.low &&
    a.pitch <= activeSelection.high &&
    a.step <= activeSelection.end &&
    a.step + a.length > activeSelection.start;
  const selectedNotes = track.notes.filter(isSelected);
  const [more, expand] = useState(false),
    [browser, browse] = useState(false),
    [zoom, scale] = useState(100),
    [height, tall] = useState(32),
    [stride, snap] = useState(1),
    [human, feel] = useState(35),
    [hidden, hide] = useState<number[]>([]),
    [prefs, loaded] = useState(false),
    [dest, target] = useState(1),
    [theme, tint] = useState("Classic");
  const taps = useRef<number[]>([]);
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem("ss:editor23") || "{}");
      scale(p.zoom || 100);
      tall(p.height || 32);
      snap(p.stride || 1);
      show(p.ghost ?? true);
      hide(p.hidden || []);
      setShowNoteNames(p.labels ?? true);
      tint(p.theme || "Classic");
    } catch {}
    loaded(true);
  }, []);
  useEffect(() => {
    if (prefs)
      try {
        localStorage.setItem(
          "ss:editor23",
          JSON.stringify({
            zoom,
            height,
            stride,
            ghost,
            hidden,
            labels: showNoteNames,
            theme,
          }),
        );
      } catch {}
  }, [prefs, zoom, height, stride, ghost, hidden, showNoteNames, theme]);
  function tap() {
    const now = performance.now();
    const list = (taps.current = [
      ...taps.current.filter((v) => now - v < 4500),
      now,
    ].slice(-5));
    if (list.length > 1) {
      const bpm = Math.round((60000 * (list.length - 1)) / (now - list[0]));
      if (bpm >= 50 && bpm <= 220) edit((s) => (s.bpm = bpm));
    }
  }
  function humanize() {
    if (locked) return;
    change((t) => {
      for (const n of t.notes.filter(activeSelection ? isSelected : inside)) {
        n.velocity = Math.min(
          100,
          Math.max(
            1,
            Math.round(
              (n.velocity ?? 100) + (Math.random() - 0.65) * human * 0.42,
            ),
          ),
        );
        n.lag = Math.round(Math.random() * human * 0.21);
      }
    });
    say("Humanized · Undo to restore");
  }
  const moving = useRef(false);
  function lift(e: React.PointerEvent, note: Note, step: number) {
    if (locked) return;
    e.preventDefault();
    moving.current = true;
    const x = e.clientX,
      y = e.clientY,
      copy = e.shiftKey,
      group = isSelected(note) ? selectedNotes : [note];
    let moved = false,
      tiles: HTMLElement[] = [],
      next: Note[] = [];
    const clear = () => {
      tiles.forEach((el) => el.classList.remove("drop23"));
      tiles = [];
    };
    function motion(ev: PointerEvent) {
      if (ev.pointerId !== e.pointerId) return;
      if (!moved && Math.hypot(ev.clientX - x, ev.clientY - y) < 5) return;
      moved = true;
      clear();
      next = [];
      const tile = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest<HTMLElement>("[data-note-step]");
      if (!tile) return;
      const ds =
        Math.round((Number(tile.dataset.noteStep) - step) / stride) * stride;
      const dp = Number(tile.dataset.notePitch) - note.pitch;
      const shifted = group.map((n) => ({
        ...n,
        step: n.step + ds,
        pitch: n.pitch + dp,
      }));
      const rest = track.notes.filter((n) => copy || !group.includes(n));
      if (
        shifted.some(
          (n) =>
            n.step < offset ||
            n.step + n.length > offset + 16 ||
            !rows.includes(n.pitch) ||
            rest.some(
              (a) =>
                a.pitch === n.pitch &&
                a.step < n.step + n.length &&
                n.step < a.step + a.length,
            ),
        )
      )
        return;
      next = shifted;
      for (const n of next)
        for (let j = 0; j < n.length; j++) {
          const el = document.querySelector<HTMLElement>(
            '[data-note-step="' +
              (n.step + j) +
              '"][data-note-pitch="' +
              n.pitch +
              '"]',
          );
          if (el) {
            tiles.push(el);
            el.classList.add("drop23");
          }
        }
    }
    function end(ev: PointerEvent) {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener("pointermove", motion);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      clear();
      moving.current = false;
      if (
        ev.type === "pointercancel" ||
        useStudio.getState().song.tracks[idx].notes !== track.notes
      )
        return;
      if (!moved) {
        if (copy || isSelected(note)) {
          beginSelection(note.pitch, step);
          selecting.current = null;
          return;
        }
        change((t) => {
          t.notes = t.notes.filter(
            (a) => a.step !== note.step || a.pitch !== note.pitch,
          );
        });
        setSelection(null);
        return;
      }
      if (!next.length) {
        say("Drop inside the bar on empty space");
        return;
      }
      change((t) => {
        t.notes = [
          ...track.notes.filter((a) => copy || !group.includes(a)),
          ...next,
        ];
      });
      setSelection({
        idx,
        bar,
        start: Math.min(...next.map((n) => n.step)),
        end: Math.max(...next.map((n) => n.step + n.length - 1)),
        low: Math.min(...next.map((n) => n.pitch)),
        high: Math.max(...next.map((n) => n.pitch)),
      });
    }
    window.addEventListener("pointermove", motion);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  function beginSelection(pitch: number, step: number) {
    if (locked) return;
    drag.current = null;
    const next = { idx, bar, start: step, end: step, low: pitch, high: pitch };
    selecting.current = next;
    setSelection(next);
  }
  function extendSelection(e: React.PointerEvent<HTMLDivElement>) {
    const anchor = selecting.current;
    if (!anchor || anchor.idx !== idx || anchor.bar !== bar) return;
    const cell = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-note-step]");
    if (!cell || !e.currentTarget.contains(cell)) return;
    const step = Number(cell.dataset.noteStep);
    const pitch = Number(cell.dataset.notePitch);
    setSelection({
      ...anchor,
      start: Math.min(anchor.start, step),
      end: Math.max(anchor.start, step),
      low: Math.min(anchor.low, pitch),
      high: Math.max(anchor.low, pitch),
    });
  }
  function clearNotes() {
    if (locked) return;
    if (activeSelection) {
      if (selectedNotes.length)
        change((t) => {
          t.notes = t.notes.filter((a) => !isSelected(a));
        });
      setSelection(null);
      say(`${selectedNotes.length} notes deleted`);
    } else {
      change((t) => {
        t.notes = t.notes.filter((a) => !inside(a));
      });
      say("Bar cleared · Undo to restore");
    }
  }
  const inside = (a: Note) => a.step >= offset && a.step < offset + 16;
  function duplicate() {
    if (locked) return;
    const notes = activeSelection ? selectedNotes : track.notes.filter(inside);
    if (!notes.length) {
      say("No notes to copy");
      return;
    }
    const origin = activeSelection
      ? Math.min(...notes.map((a) => a.step))
      : offset;
    const next = {
      idx,
      section: !!activeSelection,
      notes: notes.map((a) => ({ ...a, step: a.step - origin })),
    };
    clipboardRef.current = next;
    copy(next);
    setSelection(null);
    selecting.current = null;
    say(
      activeSelection
        ? "Tap a destination on the ruler, then Paste"
        : "Bar copied · Choose a bar, then Paste",
    );
  }
  function paste() {
    if (locked) return;
    const data = clipboardRef.current;
    if (!data || data.idx !== idx) {
      say("Copy notes from this instrument first");
      return;
    }
    const origin = data.section
      ? (activeSelection?.start ??
        (pos >= offset + firstStep && pos < offset + firstStep + displayColumns
          ? pos
          : offset + firstStep))
      : offset;
    const end = linked ? 64 : song.bars * 16;
    const incoming = data.notes
      .map((a) => ({
        ...a,
        step: origin + a.step,
        length: Math.min(
          a.length,
          end - origin - a.step,
          band || fixedBars ? 16 - ((origin + a.step) % 16) : Infinity,
        ),
      }))
      .filter((a) => a.length > 0);
    if (!incoming.length) {
      say("No room to paste notes here");
      return;
    }
    change((t) => {
      t.notes = [
        ...t.notes.filter(
          (a) =>
            (data.section || !inside(a)) &&
            !incoming.some(
              (b) =>
                a.pitch === b.pitch &&
                a.step < b.step + b.length &&
                b.step < a.step + a.length,
            ),
        ),
        ...incoming,
      ];
    });
    setSelection(null);
    selecting.current = null;
    say(
      `${incoming.length} notes pasted · Bar ${Math.floor(origin / 16) + 1}, step ${(origin % 16) + 1}`,
    );
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (celebrate || modal || loading || reel || browser) return;
      if (
        (e.target as HTMLElement)?.closest(
          "input, select, textarea, [contenteditable=true]",
        )
      )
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
      if (e.key === "Escape") {
        setSelection(null);
        selecting.current = null;
        return;
      }
      if (
        activeSelection &&
        ["Delete", "Backspace"].includes(e.key) &&
        !locked
      ) {
        e.preventDefault();
        clearNotes();
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === "y") {
          e.preventDefault();
          if (!other) undo(true);
        }
        if (k === "z") {
          e.preventDefault();
          if (!other) undo(e.shiftKey);
        }
        if (k === "a" && !locked) {
          e.preventDefault();
          setSelection({
            idx,
            bar,
            start: offset,
            end: offset + 15,
            low: 0,
            high: 127,
          });
        }
        if (k === "c" && !locked) {
          e.preventDefault();
          duplicate();
        }
        if (k === "v" && !locked) {
          e.preventDefault();
          paste();
        }
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  function grabEnd(e: React.PointerEvent<HTMLButtonElement>, note: Note) {
    const row = e.currentTarget.parentElement!;
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const boundary = (Math.floor(note.step / 16) + 1) * 16;
    // Never overwrite the next note on this pitch. Preserve existing cross-bar pastes.
    const limit = track.notes.reduce(
      (end, n) =>
        n.pitch === note.pitch && n.step > note.step
          ? Math.min(end, n.step)
          : end,
      Math.max(boundary, note.step + note.length),
    );
    resize.current = {
      id: e.pointerId,
      track: idx,
      pitch: note.pitch,
      start: note.step,
      x: e.clientX,
      original: note.length,
      last: note.length,
      width: (row.getBoundingClientRect().width + gap) / displayColumns,
      limit: limit - note.step,
      recorded: false,
    };
    drag.current = null;
    selecting.current = null;
  }
  function resizeTo(e: React.PointerEvent<HTMLDivElement>) {
    const d = resize.current;
    if (!d || locked || d.track !== idx || d.id !== e.pointerId) return;
    const length = Math.min(
      d.limit,
      Math.max(1, d.original + Math.round((e.clientX - d.x) / d.width)),
    );
    if (length === d.last) return;
    change((t) => {
      const note = t.notes.find(
        (n) => n.pitch === d.pitch && n.step === d.start,
      );
      if (note) note.length = length;
    }, !d.recorded);
    d.last = length;
    d.recorded = true;
  }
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
      else t.notes.push({ pitch, step, length: 1, velocity });
    });
    if (!found && !playing)
      void audio
        .preview(idx, pitch)
        .catch(() => say("Could not load sound. Try again."));
  }
  function move(step: number) {
    step -= step % stride;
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
          t.notes.push({
            pitch: d.pitch,
            step: low,
            length: high - low + 1,
            velocity,
          });
        else
          for (let j = low; j <= high; j += stride)
            t.notes.push({ pitch: d.pitch, step: j, length: 1, velocity });
      }
    }, false);
    d.last = step;
  }

  const playingStep = pos - offset;
  const position = pos < 0 ? offset : pos;
  return (
    <main
      data-mix-open={mixer || undefined}
      data-edit-open={editing || undefined}
      data-phone={phone || undefined}
      data-focus-grid={(phone && focusGrid) || undefined}
      data-tone={theme}
      style={accent(idx)}
    >
      <header>
        <a
          className="brand"
          href="/"
          aria-label="Oddband home"
          title="Home"
          style={{ textDecoration: "none" }}
          onClick={(event) => {
            if (!onHome || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (!loading) onHome();
          }}
        >
          <span>
            <AudioWaveform size={24} strokeWidth={2.8} />
          </span>
          Oddband
        </a>
        <div className="transport">
          <button
            title="Stop and rewind"
            onClick={() => {
              halt();
              setPageStep(0);
            }}
          >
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
              inputMode="numeric"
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
            {fixedBars ? (
              "Example studio"
            ) : band ? (
              band.locked ? (
                "Listening"
              ) : (
                "Band mode"
              )
            ) : saveStatus ? (
              saveStatus
            ) : saved ? (
              <>
                <Check size={15} /> Saved locally
              </>
            ) : (
              "Session only"
            )}
          </small>
          {!fixedBars && (
            <>
              {" "}
              <button
                aria-expanded={more}
                onClick={() => expand(!more)}
                aria-pressed={more}
              >
                Tools
              </button>
              <button onClick={() => browse(true)}>Sounds</button>
            </>
          )}
          <More label="Export">
            {" "}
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
            {(soloTitle || band?.finished === 4) && (
              <button onClick={openVideo}>Export video</button>
            )}
          </More>{" "}
        </div>
      </header>
      {typeof panel === "function"
        ? panel(() => {
            if (playing) halt(false);
          })
        : panel}
      {reel && (
        <SoloReel
          sourceCredits={sourceCredits}
          band={band}
          song={song}
          title={band?.title || soloTitle || "Solo"}
          close={() => showReel(false)}
        />
      )}
      {browser && (
        <Palette
          idx={idx}
          preset={track.preset}
          close={() => browse(false)}
          pick={
            locked || band?.sounds
              ? undefined
              : (id) => {
                  change((t) => {
                    t.preset = id;
                    if (!idx && !hasTakes(id)) delete t.roundRobin;
                  });
                  browse(false);
                }
          }
        />
      )}
      {more && (
        <div className="mix22 extra23">
          <div className="fx25">
            <label title="Studio playback on this device. Does not change exports.">
              Master
              <input
                aria-label="Master volume"
                type="range"
                min={0}
                max={100}
                defaultValue={audio.outputLevel()}
                onChange={(e) => audio.monitor(+e.target.value)}
              />
            </label>{" "}
            <button
              aria-pressed={metro}
              onClick={() => {
                clicks.current = !metro;
                toggleMetro(!metro);
              }}
            >
              Metronome {metro ? "on" : "off"}
            </button>
            <label title="Select notes with Shift + drag to change their velocity, or set the velocity of new notes.">
              Velocity{" "}
              {selectedNotes.length
                ? "(" + selectedNotes.length + " selected)"
                : "· new"}
              <input
                type="range"
                min={1}
                max={100}
                disabled={locked}
                value={
                  selectedNotes[0]?.velocity ??
                  (selectedNotes.length ? 100 : velocity)
                }
                onChange={(e) => {
                  const v = +e.target.value;
                  if (!selectedNotes.length) setVelocity(v);
                  else
                    change((t) =>
                      t.notes
                        .filter(isSelected)
                        .forEach((n) => (n.velocity = v)),
                    );
                }}
              />
              {selectedNotes[0]?.velocity ??
                (selectedNotes.length ? 100 : velocity)}
            </label>
            {(["reverb", "delay"] as const).map((key) => {
              const value =
                track[key] ?? (key === "delay" ? 0 : [8, 3, 12, 18][idx]);
              return (
                <label key={key}>
                  {key === "delay" ? "Echo" : "Room"}
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={locked}
                    value={value}
                    onChange={(e) =>
                      change((t) => {
                        t[key] = +e.target.value;
                      })
                    }
                  />
                  {value}
                </label>
              );
            })}
          </div>
          <label>
            Grid
            <select
              aria-label="Grid resolution"
              value={stride}
              onChange={(e) => snap(+e.target.value)}
            >
              {[1, 2, 4].map((s) => (
                <option key={s} value={s}>
                  1/{16 / s}
                </option>
              ))}
            </select>
          </label>
          {!phone && (
            <label>
              Width
              <input
                type="range"
                min="70"
                max="230"
                value={zoom}
                onChange={(e) => scale(+e.target.value)}
              />
            </label>
          )}
          <label>
            Height
            <input
              type="range"
              min="21"
              max="62"
              value={height}
              onChange={(e) => tall(+e.target.value)}
            />
          </label>
          <label>
            Swing
            <input
              type="range"
              disabled={locked}
              min={0}
              max={100}
              value={track.swing || 0}
              onChange={(e) => change((t) => (t.swing = +e.target.value))}
            />
            {track.swing || 0}%
          </label>
          <label>
            Feel
            <input
              type="range"
              min="0"
              max="100"
              value={human}
              onChange={(e) => feel(+e.target.value)}
            />
            {human}%
          </label>
          <button
            disabled={locked}
            onClick={humanize}
            title="Vary timing and velocity. Round robin is available separately on supported kits."
          >
            Humanize {activeSelection ? "selection" : "bar"}
          </button>
          <button
            disabled={locked}
            onClick={() =>
              change((t) => {
                t.notes = t.notes.filter((n) => !inside(n));
              })
            }
          >
            Clear bar
          </button>
          <button
            disabled={locked}
            onClick={() => {
              if (window.confirm("Clear all " + names[idx] + " notes?"))
                change((t) => (t.notes = []));
            }}
          >
            Clear instrument
          </button>
          <label>
            Copy to
            <select value={dest} onChange={(e) => target(+e.target.value)}>
              {Array.from({ length: linked ? 4 : song.bars }, (_, i) => (
                <option key={i} value={i}>
                  Bar {i + 1}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={
              locked || dest === bar || dest >= (linked ? 4 : song.bars)
            }
            onClick={() => duplicateBar(dest)}
          >
            Copy bar
          </button>
          {!band && <button onClick={tap}>Tap tempo</button>}
          <button
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen();
              else if (document.documentElement.requestFullscreen)
                void document.documentElement
                  .requestFullscreen()
                  .catch(() => say("Fullscreen unavailable"));
              else say("Fullscreen unavailable");
            }}
          >
            Fullscreen
          </button>
          <label>
            Theme
            <select value={theme} onChange={(e) => tint(e.target.value)}>
              {["Classic", "Ocean", "Berry"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <span>Ghost tracks</span>
          {names.map(
            (s, i) =>
              i !== idx && (
                <button
                  key={s}
                  aria-pressed={!hidden.includes(i) && ghost}
                  onClick={() => {
                    show(true);
                    hide(
                      hidden.includes(i)
                        ? hidden.filter((j) => j !== i)
                        : [...hidden, i],
                    );
                  }}
                >
                  {s}
                </button>
              ),
          )}
          <span className="help25">
            Drag notes to move · Shift + drag notes to duplicate · Select mode
            or Shift + drag empty space to highlight · Right-click to erase
          </span>
        </div>
      )}
      {toast}
      {modal}
      {celebrate && band?.finished === 4 && (
        <Reveal
          title={band.title || "Song complete"}
          published={!!band.day}
          room={band.room}
          credits={band.credits}
          close={() => party(false)}
          song={song}
          order={band.parts.map((p) => p.seat)}
          exportVideo={openVideo}
        />
      )}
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
                  aria-pressed={idx === i}
                  onClick={() => {
                    drag.current = null;
                    if (phone) setSelectMode(false);
                    select(i);
                  }}
                >
                  <span>
                    <Icon size={22} />
                  </span>
                  <strong>
                    {names[i]}
                    {phone && (t.mute || t.solo) && (
                      <b className="mixState">{t.mute ? "M" : "S"}</b>
                    )}
                    {band?.parts.find((p) => p.seat === i)?.done && (
                      <Check
                        size={13}
                        className="done25"
                        aria-label="Submitted"
                      />
                    )}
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
                      {phone
                        ? mode === "mute"
                          ? "Mute"
                          : "Solo"
                        : mode[0].toUpperCase()}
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
                  <button
                    className="box"
                    onClick={() => {
                      halt();
                      party(true);
                    }}
                  >
                    ▶ Reveal song
                  </button>
                  <button className="box gold" onClick={openVideo}>
                    <Video size={16} /> Export video
                  </button>
                </div>
              ) : band.waiting ? (
                "Another player is finishing their turn."
              ) : band.locked ? (
                "Your part is locked. Later contributions stay hidden until the fourth player submits."
              ) : mirror ? (
                "This bar repeats bar " +
                (bar - 3) +
                ". Customize to edit it independently."
              ) : other ? (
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
          {other && band && (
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
          {band && <PlayerCredit band={band} seat={idx} />}
          <div className="tools">
            <h1>{idx ? names[idx] + " roll" : "Drum sequencer"}</h1>
            {band?.sounds ? (
              <span
                className="box preset"
                title="Your band's genre determines the assigned sound. Solo mode lets you choose."
              >
                <LockKeyhole size={15} /> {presets[idx][band.sounds[idx]]}
              </span>
            ) : (
              <label className="box preset">
                <span />
                {presets[idx][track.preset]}
                <ChevronDown />
                <select
                  aria-label="Sound preset"
                  disabled={locked}
                  value={track.preset}
                  onChange={(e) => {
                    const choice = Number(e.target.value);
                    change((t) => {
                      t.preset = choice;
                      if (idx === 0 && !hasTakes(choice)) delete t.roundRobin;
                    });
                    if (!playing && !locked)
                      void audio
                        .preview(
                          idx,
                          idx === 0 ? 0 : idx === 1 ? 36 : idx === 2 ? 60 : 69,
                          idx === 3 ? 0.24 : 0.7,
                        )
                        .catch(() => say("Could not preview this sound."));
                  }}
                >
                  {presets[idx].map((item, j) => (
                    <option key={item} value={j}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {phone && (
              <>
                <button
                  className="box phoneMix"
                  title="Volume, mute, solo and kit variations"
                  aria-expanded={mixer}
                  aria-pressed={mixer}
                  onClick={() => setMixer((v) => !v)}
                >
                  Mix
                </button>
                {!other && (
                  <button
                    className="box phoneEdit"
                    title="Undo, redo, select, copy, paste and clear"
                    aria-expanded={editing}
                    aria-pressed={editing}
                    onClick={() => {
                      if (editing) {
                        setSelectMode(false);
                        setSelection(null);
                      }
                      setEditing((v) => !v);
                    }}
                  >
                    Edit
                  </button>
                )}
              </>
            )}
            {idx === 0 && hasTakes(track.preset) && (
              <label
                className="takeToggle"
                title="Cycle through alternate recordings of the same drum. Leave off for identical hits."
              >
                <input
                  type="checkbox"
                  checked={track.roundRobin === true}
                  disabled={locked}
                  onChange={(e) => {
                    const enabled = e.currentTarget.checked;
                    change((t) => {
                      t.roundRobin = enabled;
                    });
                  }}
                />
                Round robin
              </label>
            )}
            <div className="buttons">
              <button
                title="Undo"
                disabled={other || !back.length}
                onClick={() => undo()}
              >
                <Undo2 />
              </button>
              <button
                title="Redo"
                disabled={other || !forward.length}
                onClick={() => undo(true)}
              >
                <Redo2 />
              </button>
              <em />
              <button
                title={
                  selectMode ? "Draw mode" : "Select mode (or Shift + drag)"
                }
                aria-label="Select mode"
                aria-pressed={selectMode}
                disabled={locked}
                onClick={() => {
                  setPan(false);
                  setSelectMode((v) => !v);
                  setSelection(null);
                }}
                style={
                  selectMode
                    ? { color: "var(--accent)", background: "#ffffff18" }
                    : undefined
                }
              >
                {selectMode ? <MousePointer2 /> : <Pencil />}
              </button>
              <button
                title={
                  activeSelection ? "Copy selected notes" : "Copy track bar"
                }
                disabled={locked}
                onClick={duplicate}
              >
                <Copy />
              </button>
              <button
                title={
                  clip?.section
                    ? "Paste at selection or playhead"
                    : "Paste track bar"
                }
                disabled={locked || idx !== clip?.idx || !clip.notes.length}
                onClick={paste}
              >
                <ClipboardPaste />
              </button>
              <button
                title={
                  activeSelection ? "Delete selected notes" : "Clear track bar"
                }
                disabled={locked}
                onClick={clearNotes}
              >
                <Trash2 />
              </button>
            </div>
          </div>
          {linked && (
            <div className="readNotice">
              <Repeat2 size={16} />
              <strong>Bars 5–8 repeat bars 1–4</strong>
              <button
                onClick={() => {
                  edit((s) => {
                    s.tracks[idx].linked = false;
                  });
                  if (bar < 4) pickBar(bar + 4);
                }}
              >
                Customize second half
              </button>
            </div>
          )}
          <div className="timeline">
            {!band && !fixedBars && (
              <label className="box">
                {song.bars} bars <ChevronDown size={15} />
                <select
                  aria-label="Song length"
                  value={song.bars}
                  onChange={(e) => resizeSong(Number(e.target.value))}
                >
                  {[1, 2, 4, 6, 8, 12, 16, 24, 32].map((n) => (
                    <option key={n} value={n}>
                      {n} bars
                    </option>
                  ))}
                </select>
              </label>
            )}
            {song.bars > 8 && (
              <label className="box">
                Jump to bar {bar + 1}
                <ChevronDown size={15} />
                <select
                  aria-label="Jump to bar"
                  value={bar}
                  onChange={(e) => pickBar(Number(e.target.value))}
                >
                  {Array.from({ length: song.bars }, (_, n) => (
                    <option key={n} value={n}>
                      Bar {n + 1}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!other && (
              <button
                className="box"
                disabled={locked || bar + 1 >= (linked ? 4 : song.bars)}
                data-duplicate=""
                title="Copy this instrument into the next bar"
                onClick={() => duplicateBar()}
              >
                <Copy size={15} />
                Duplicate bar
              </button>
            )}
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
            <div
              className="tabs"
              data-many={song.bars > 4}
              ref={tabList}
              style={{ maxWidth: "100%", minWidth: 0 }}
            >
              {Array.from({ length: song.bars }, (_, j) => (
                <button
                  key={j}
                  aria-label={
                    "Bar " +
                    (j + 1) +
                    (linked && j >= 4 ? ", repeats bar " + (j - 3) : "")
                  }
                  aria-pressed={bar === j}
                  onClick={() => pickBar(j)}
                >
                  <span className="barName25">Bar </span>
                  {j + 1}
                  {linked && j >= 4 ? (
                    <span className="repeat25"> ↻</span>
                  ) : null}
                </button>
              ))}
            </div>
            <button
              className="ghost"
              title="Ghost notes"
              aria-label="Ghost notes"
              aria-pressed={ghost}
              onClick={() => show(!ghost)}
            >
              {ghost ? <Eye /> : <EyeOff />}
              <span className="ghostName25">Ghost notes</span>
            </button>
            {idx !== 0 && (
              <button
                className="ghost"
                aria-pressed={showNoteNames}
                title={showNoteNames ? "Hide note names" : "Show note names"}
                onClick={() => setShowNoteNames((prev) => !prev)}
              >
                <CaseSensitive />
                <span className="ghostName25">Note names</span>
              </button>
            )}
          </div>
          {phone && (
            <div className="phoneGridTools">
              <div>
                <button
                  aria-label={playing ? "Pause grid" : "Play grid"}
                  onClick={() => toggle()}
                  className="phonePlay"
                >
                  {playing ? <Pause /> : <Play />}
                </button>
                <button
                  disabled={locked}
                  aria-pressed={scrolling}
                  onClick={() => {
                    setPan(!pan);
                    setSelectMode(false);
                    setSelection(null);
                  }}
                >
                  {locked ? "Locked" : pan ? "Draw" : "Scroll"}
                </button>
                <label>
                  <select
                    aria-label="Grid zoom"
                    value={pageSize}
                    onChange={(e) => setPageSize(+e.target.value)}
                  >
                    <option value={4}>4 steps</option>
                    <option value={8}>8 steps</option>
                    <option value={16}>Full bar</option>
                  </select>
                </label>
                <button aria-pressed={focusGrid} onClick={showGrid}>
                  {focusGrid ? "Exit focus" : "Focus"}
                </button>
              </div>
              {displayColumns < 16 && (
                <div className="phonePages">
                  {Array.from({ length: 16 / displayColumns }, (_, page) => (
                    <button
                      key={page}
                      aria-pressed={firstStep === page * displayColumns}
                      onClick={() => setPageStep(page * displayColumns)}
                    >
                      {displayColumns === 8
                        ? "Beats " + (page ? "3–4" : "1–2")
                        : "Beat " + (page + 1)}
                    </button>
                  ))}
                </div>
              )}
              <small>
                {locked
                  ? "Listen only · Swipe to explore"
                  : pan
                    ? "Swipe to scroll · Tap Draw to edit"
                    : selectMode
                      ? selectedNotes.length + " selected · Drag across notes"
                      : idx
                        ? "Tap to draw or erase · Drag for length"
                        : "Tap a pad · Drag across to repeat"}
              </small>
            </div>
          )}
          <div
            className="scroller"
            ref={grid}
            data-pan={scrolling || undefined}
          >
            <div
              className={"gridwrap " + (idx ? "pitched" : "")}
              onPointerMove={extendSelection}
              style={
                {
                  touchAction: !phone && selectMode ? "none" : undefined,
                  "--columns": displayColumns,
                  width: phone ? "100%" : zoom + "%",
                  minWidth: phone ? 0 : Math.round(6.4 * zoom),
                  "--row23": (phone ? Math.max(height, 42) : height) + "px",
                } as CSSProperties
              }
            >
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
                      <span className="octaveText">Octave</span>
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
                  {visibleSteps.map((j) => (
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
                    !hidden.includes(i) &&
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
                          {visibleSteps.map((j) => (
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
                  i === idx || !ghost || hidden.includes(i)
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
                      aria-label={idx ? pitchName(p) : drumNames[p]}
                      onClick={() =>
                        audio
                          .preview(idx, p)
                          .catch(() => say("Could not load sound. Try again."))
                      }
                    >
                      {idx ? (
                        showNoteNames ? (
                          pitchName(p)
                        ) : null
                      ) : (
                        <>
                          <DrumIcon p={p} />
                          {drumNames[p]}
                        </>
                      )}
                    </button>
                    <div
                      className="steps"
                      onPointerMove={(e) => {
                        if (selecting.current || moving.current) return;
                        if (resize.current) {
                          resizeTo(e);
                          return;
                        }
                        move(offset + columnAt(e.currentTarget, e.clientX));
                      }}
                    >
                      {visibleSteps.map((j) => {
                        const step = j + offset,
                          note = track.notes.find(
                            (a) =>
                              a.pitch === p &&
                              step >= a.step &&
                              step < a.step + a.length,
                          );
                        const handle =
                          !!idx &&
                          !locked &&
                          !selectMode &&
                          note &&
                          step === note.step + note.length - 1;
                        return (
                          <button
                            key={j}
                            aria-label={
                              (idx ? pitchName(p) : drumNames[p]) +
                              " step " +
                              (j + 1)
                            }
                            onContextMenu={(e) => e.preventDefault()}
                            data-note-step={step}
                            title={
                              handle
                                ? "Drag the right edge to resize · Click the note to delete"
                                : undefined
                            }
                            data-note-pitch={p}
                            aria-pressed={!!note}
                            style={{
                              position: "relative",
                              opacity: note?.velocity
                                ? 0.4 + note.velocity * 0.006
                                : 1,
                              ...(note && isSelected(note)
                                ? {
                                    outline: "2px solid white",
                                    outlineOffset: "-2px",
                                  }
                                : activeSelection &&
                                    p >= activeSelection.low &&
                                    p <= activeSelection.high &&
                                    step >= activeSelection.start &&
                                    step <= activeSelection.end
                                  ? {
                                      boxShadow:
                                        "inset 0 0 0 1px var(--accent)",
                                      backgroundColor: "#ffffff18",
                                    }
                                  : {}),
                            }}
                            className={
                              (playingStep === j ? "current " : "") +
                              (note ? "lit " : "") +
                              (note && note.step < step ? "joined" : "")
                            }
                            disabled={locked}
                            onPointerDown={(e) => {
                              if (locked || scrolling) return;
                              if (e.button === 2) {
                                e.preventDefault();
                                if (note)
                                  change((t) => {
                                    t.notes = t.notes.filter(
                                      (n) =>
                                        n.pitch !== p || n.step !== note.step,
                                    );
                                  });
                                return;
                              }
                              if (e.button !== 0 || !e.isPrimary) return;
                              e.currentTarget.parentElement!.setPointerCapture(
                                e.pointerId,
                              );
                              if (
                                note &&
                                (!selectMode || isSelected(note)) &&
                                (!(e.target as HTMLElement).closest(
                                  "[data-resize]",
                                ) ||
                                  e.shiftKey)
                              ) {
                                lift(e, note, step);
                                return;
                              }
                              if (selectMode || e.shiftKey) {
                                e.preventDefault();
                                e.currentTarget.focus({ preventScroll: true });
                                beginSelection(p, step);
                              } else if (
                                handle &&
                                note &&
                                (e.target as HTMLElement).closest(
                                  "[data-resize]",
                                )
                              ) {
                                e.preventDefault();
                                grabEnd(e, note);
                              } else {
                                setSelection(null);
                                const at = step - (step % stride);
                                if (
                                  !track.notes.some(
                                    (n) =>
                                      n.pitch === p &&
                                      n.step <= at &&
                                      n.step + n.length > at,
                                  )
                                )
                                  down(p, at);
                              }
                            }}
                            onClick={(e) => {
                              if (e.detail === 0) {
                                if (selectMode || e.shiftKey) {
                                  beginSelection(p, step);
                                  selecting.current = null;
                                } else {
                                  setSelection(null);
                                  down(p, step);
                                  drag.current = null;
                                }
                              }
                            }}
                          >
                            {handle && (
                              <span
                                data-resize=""
                                aria-hidden="true"
                                style={{
                                  position: "absolute",
                                  right: 0,
                                  top: 0,
                                  bottom: 0,
                                  width: phone
                                    ? "min(37%,19px)"
                                    : "min(36%,13px)",
                                  cursor: "ew-resize",
                                  display: "grid",
                                  placeItems: "center",
                                  touchAction: "none",
                                }}
                              >
                                <span
                                  style={{
                                    borderRadius: 3,
                                    width: 3,
                                    height: "62%",
                                    background: "#11131b99",
                                    pointerEvents: "none",
                                  }}
                                />
                              </span>
                            )}
                            {other
                              .filter(
                                (a) =>
                                  step >= a.step && step < a.step + a.length,
                              )
                              .map((a, l) => (
                                <i
                                  key={l}
                                  style={{
                                    background: colors[a.i],
                                    inset: 3,
                                    opacity: 0.38,
                                    pointerEvents: "none",
                                    height: "auto",
                                    width: "auto",
                                  }}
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
              {phone
                ? "Swipe the labels to scroll"
                : playing
                  ? "Pause to seek"
                  : "Click or drag the beat ruler to seek"}
            </span>
            <span>
              {activeSelection
                ? `${selectedNotes.length} notes selected · Esc to clear`
                : selectMode
                  ? "Drag to select · Click a destination to paste"
                  : idx
                    ? "Drag right edge to resize · Shift + drag to select"
                    : "Drag to paint · Shift + drag to select"}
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
