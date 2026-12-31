// Only the audio scheduler advances the clock. This range never alters the song.
export function frame(tick: number, bars: number, loop: number | null) {
  const step = loop === null ? tick % (bars * 16) : loop * 16 + (tick % 16);
  return { step, layer: Math.min(4, 1 + Math.floor(tick / (bars * 16))) };
}
