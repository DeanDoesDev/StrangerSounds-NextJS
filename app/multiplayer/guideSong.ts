import type { Song } from "../store";
import { example } from "./examples";
export type Guide = { tips: string[]; tracks: Song["tracks"] };
export function guideSong(genre: string, custom?: Guide | null) {
  if (custom) return { ...custom, known: true };
  const parts = [0, 1, 2, 3].map((i) => example(genre, 120, i));
  return {
    known: parts[0].known,
    tips: parts.map((p) => p.tip),
    tracks: parts.map(({ notes, song }, i) => ({
      ...song.tracks[i],
      notes: Array.from({ length: 4 }, (_, bar) =>
        notes.map((n) => ({ ...n, step: n.step + 16 * bar })),
      ).flat(),
    })),
  };
}
