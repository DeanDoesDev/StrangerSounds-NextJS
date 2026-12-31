import type { Song } from "../store";
import { example } from "./examples";
export type Guide = { tips: string[]; tracks: Song["tracks"] };
// Only built-in guides use these defaults. Published guides keep their chosen sounds.
const leadByGenre = new Map<string, number>([
  ["Lo-fi", 2],
  ["R&B", 4],
  ["Boom bap", 4],
  ["Reggaeton", 3],
  ["Afrobeats", 1],
  ["Indie pop", 1],
  ["Synthwave", 6],
  ["House", 6],
  ["UK garage", 6],
  ["Techno", 6],
  ["Trap", 7],
  ["Jungle", 5],
  ["Drum & bass", 6],
]);
export function guideSong(genre: string, custom?: Guide | null) {
  if (custom) return { ...custom, known: true };
  const parts = [0, 1, 2, 3].map((i) => example(genre, 120, i));
  return {
    known: parts[0].known,
    tips: parts.map((p) => p.tip),
    tracks: parts.map(({ notes, song }, i) => ({
      ...song.tracks[i],
      preset: i === 3 ? (leadByGenre.get(genre) ?? 0) : song.tracks[i].preset,
      notes: Array.from({ length: 4 }, (_, bar) =>
        notes.map((n) => ({ ...n, step: n.step + 16 * bar })),
      ).flat(),
    })),
  };
}
