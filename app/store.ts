import { bassBanks, pianoBanks } from "../lib/keyBanks.mjs";
import { kitNames } from "../lib/drumKits.mjs";
import { leadNames } from "./lead";
import { create } from "zustand";
export const drums = [
  "Kick",
  "Snare",
  "Clap",
  "Closed hat",
  "Open hat",
  "Pedal hat",
  "High tom",
  "Mid tom",
  "Floor tom",
  "Rimshot",
  "Crash",
  "Ride",
  "Ride bell",
  "Shaker",
  "Cowbell",
  "Tambourine",
];
export const names = ["Drums", "Bass", "Piano", "Lead"];
export const colors = ["#ffbe55", "#5cdebc", "#b59aff", "#ff858e"];
export const presets = [
  kitNames,
  ["Electric bass", "Fuzz bass", "Deep sub", ...bassBanks.map((b) => b.name)],
  [
    "Upright piano",
    "Glass piano",
    "Mellow keys",
    ...pianoBanks.map((b) => b.name),
  ],
  leadNames,
];
export type Note = {
  lag?: number;
  velocity?: number;
  step: number;
  pitch: number;
  length: number;
};
export type Song = {
  bars: number;
  bpm: number;
  tracks: {
    linked?: boolean;
    notes: Note[];
    preset: number;
    roundRobin?: boolean;
    swing?: number;
    reverb?: number;
    delay?: number;
    volume: number;
    mute: boolean;
    solo: boolean;
  }[];
};
const beat = [
  [0, 6, 8, 11],
  [4, 12],
  [12],
  [0, 2, 4, 6, 8, 10, 12, 14],
  [15],
  [],
  [],
  [],
  [],
  [3, 10],
  [],
  [],
  [],
  [1, 5, 9, 13],
  [],
  [],
];
export const initial: Song = {
  bars: 4,
  bpm: 120,
  tracks: names.map((_, i) => ({
    preset: i === 0 ? 3 : 0,
    volume: 75,
    mute: false,
    solo: false,
    notes: i
      ? []
      : beat.flatMap((steps, pitch) =>
          steps.flatMap((step) =>
            Array.from({ length: 4 }, (_, i) => ({
              step: step + i * 16,
              pitch,
              length: 1,
            })),
          ),
        ),
  })),
};
type State = {
  song: Song;
  back: Song[];
  forward: Song[];
  edit: (fn: (s: Song) => void, record?: boolean) => void;
  undo: (redo?: boolean) => void;
};
export const useStudio = create<State>((set) => ({
  song: initial,
  back: [],
  forward: [],
  edit: (fn, record = true) =>
    set((s) => {
      const song = structuredClone(s.song);
      fn(song);
      return {
        song,
        back: record ? [...s.back.slice(-99), s.song] : s.back,
        forward: [],
      };
    }),
  undo: (redo = false) =>
    set((s) => {
      const a = redo ? s.forward : s.back,
        b = redo ? s.back : s.forward;
      if (!a.length) return s;
      const left = a.slice(0, -1),
        right = [...b, s.song];
      return {
        song: a[a.length - 1],
        back: redo ? right : left,
        forward: redo ? left : right,
      };
    }),
}));
export const key = "stranger-studio-v1";
export const current = () => useStudio.getState().song;
export function audible(s: Song, i: number) {
  return (
    !s.tracks[i].mute && (!s.tracks.some((t) => t.solo) || s.tracks[i].solo)
  );
}
