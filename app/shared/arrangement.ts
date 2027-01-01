import type { Song } from "../store";

// Four two-bar entrances, then the original arrangement from the beginning.
export function staged<T extends { song: Song; order?: number[] }>(r: T) {
  const length = r.song.bars * 16;
  return {
    ...r,
    song: {
      ...r.song,
      bars: r.song.bars + 8,
      tracks: r.song.tracks.map((t, i) => {
        const first = (r.order?.indexOf(i) ?? i) * 32;
        const intro = [];
        for (let start = first; start < 128; start += 32) {
          // For a sparse entrance, feature a populated phrase instead of silence.
          let offset = start % length;
          if (
            t.notes.length &&
            !t.notes.some((n) => n.step >= offset && n.step < offset + 32)
          ) {
            offset =
              Math.floor(Math.min(...t.notes.map((n) => n.step)) / 32) * 32;
          }
          for (const n of t.notes) {
            if (n.step < offset || n.step >= offset + Math.min(length, 32))
              continue;
            const step = start + n.step - offset;
            intro.push({
              ...n,
              step,
              length: Math.min(n.length, start + 32 - step),
            });
            if (length === 16)
              intro.push({
                ...n,
                step: step + 16,
                length: Math.min(n.length, 16 - (n.step % 16)),
              });
          }
        }
        return {
          ...t,
          notes: [
            ...intro,
            ...t.notes.map((n) => ({ ...n, step: n.step + 128 })),
          ],
        };
      }),
    },
  };
}
