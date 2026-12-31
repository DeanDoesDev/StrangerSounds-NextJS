const cache = new Map<string, Promise<AudioBuffer | null>>();
const loaded = new Map<string, AudioBuffer>();
function sample(i: number, p: number) {
  const root =
    i === 0
      ? p
      : i === 1
        ? Math.min(73, Math.max(25, 25 + 3 * Math.round((p - 25) / 3)))
        : Math.min(101, Math.max(37, 37 + 4 * Math.round((p - 37) / 4)));
  return {
    root,
    url: "/sounds/" + ["d", "b", "p"][i] + root + (i ? ".mp3" : ".wav"),
  };
}
export async function preload(
  c: BaseAudioContext,
  i: number,
  p: number,
  k: number,
) {
  if (i > 2 || k !== 0) return;
  const { url } = sample(i, p);
  if (!cache.has(url))
    cache.set(
      url,
      (async () => {
        try {
          const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
          if (!res.ok) throw Error();
          const buffer = await c.decodeAudioData(await res.arrayBuffer());
          const samples = buffer.getChannelData(0);
          let peak = 0;
          for (const x of samples) peak = Math.max(peak, Math.abs(x));
          const gain = Math.min(55, 0.83 / Math.max(peak, 0.001));
          for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
            const a = buffer.getChannelData(ch);
            for (let j = 0; j < a.length; j++) a[j] *= gain;
          }
          loaded.set(url, buffer);
          return buffer;
        } catch {
          cache.delete(url);
          return null;
        }
      })(),
    );
  return cache.get(url);
}
export function sampled(
  c: BaseAudioContext,
  out: GainNode,
  i: number,
  p: number,
  k: number,
  t: number,
  d: number,
) {
  if (k !== 0 || i > 2) return false;
  const { url, root } = sample(i, p),
    buffer = loaded.get(url);
  if (!buffer) {
    void preload(c, i, p, k);
    return false;
  }
  const source = c.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = i
    ? 2 ** ((p - root) / 12)
    : ({ 5: 0.79, 15: 1.35 } as Record<number, number>)[p] || 1;
  const g = c.createGain();
  g.gain.value =
    i === 1
      ? 0.77
      : i === 2
        ? 0.46
        : [
            0.95, 0.64, 0.55, 0.33, 0.31, 0.2, 0.63, 0.63, 0.68, 0.36, 0.33,
            0.28, 0.3, 0.28, 0.27, 0.24,
          ][p];
  source.connect(g).connect(out);
  source.start(t, i === 1 ? 0.026 : 0);
  if (i) {
    g.gain.setTargetAtTime(0, t + d, i === 2 ? 0.055 : 0.022);
    source.stop(t + d + 0.35);
  }
  return true;
}
