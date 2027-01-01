import { keyboardBank, bassBanks, pianoBanks } from "../lib/keyBanks.mjs";
import { takeCount } from "../lib/drumKits.mjs";

import { leadRoots, synthLoops } from "./leadBank";
// Presets 0..2 keep their existing recordings and IDs.
const bankFor: Record<number, string> = {
  3: "trumpet",
  4: "sax",
  5: "violin",
  6: "synth",
  7: "flute",
  8: "clean",
  9: "jazz",
};
type Sample = {
  bank?: string;
  keys?: boolean;
  root: number;
  url: string;
  meta?: boolean;
};

type Manifest = Record<string, number[]>;

const cache = new Map<string, Promise<AudioBuffer | null>>();
const loaded = new Map<string, AudioBuffer>();

let manifest: Manifest | null = null;
let manifestRequest: Promise<void> | null = null;

const guitarRoots = [
  [37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84],
  [38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64, 66, 68, 70, 72, 74],
  [
    35, 38, 40, 42, 44, 45, 47, 49, 50, 52, 54, 55, 57, 59, 61, 63, 64, 66, 68,
    69, 71, 73, 74, 76, 78, 79, 80, 81, 82,
  ],
];

async function loadManifest() {
  if (manifest) return;

  if (!manifestRequest) {
    manifestRequest = (async () => {
      try {
        const res = await fetch("/sounds/meta/manifest.json");

        if (!res.ok) throw new Error("Manifest unavailable");

        manifest = await res.json();
      } catch (error) {
        console.warn("Meta samples unavailable:", error);
      }
    })().finally(() => {
      manifestRequest = null;
    });
  }

  await manifestRequest;
}

function nearest(p: number, roots: number[]) {
  return roots.reduce((a, b) => (Math.abs(p - a) <= Math.abs(p - b) ? a : b));
}

function metaFolder(i: number, k: number) {
  if (i === 1 && k === 0) return "bass";
  if (i === 2 && k === 0) return "piano";
  if (i === 3 && k === 1) return "steel";
  if (i === 3 && k === 2) return "nylon";

  return null;
}

// Keep the IDs in old projects and genre pools. The two hybrid kits
// combine acoustic cymbals with machine hits from our recorded kits.
function sample(i: number, p: number, k: number, take = 0): Sample {
  if (i === 0 && k > 0) {
    const kit =
      k === 1
        ? [0, 1, 2, 9].includes(p)
          ? 10
          : [10, 11, 12].includes(p)
            ? 4
            : 5
        : k === 2
          ? [0, 1, 2, 9].includes(p)
            ? 6
            : 8
          : k;
    return { root: p, url: `/sounds/kits/${kit}-${p}-${take}.mp3` };
  }
  if (i === 3 && k >= 10) {
    const root = nearest(p, [40, 48, 56, 64, 72, 80]);
    return {
      root,
      keys: true,
      url:
        "/sounds/keys/" +
        ["harmonica", "clarinet", "cello", "banjo", "french-horn"][k - 10] +
        "/" +
        root +
        ".mp3",
    };
  }
  const variant =
    i === 1
      ? ["", "fuzz-stack", "velvet"][k]
      : i === 2
        ? ["", "bright", "soft"][k]
        : "";
  const keys = variant
    ? (i === 1 ? bassBanks : pianoBanks).find((b) => b.folder === variant)
    : keyboardBank(i, k);
  if (keys) {
    const root = nearest(p, keys.roots);
    return { root, keys: true, url: `/sounds/keys/${keys.folder}/${root}.mp3` };
  }
  if (i === 3 && bankFor[k]) {
    const bank = bankFor[k],
      root = nearest(p, leadRoots[bank]);
    return {
      root,
      bank,
      url:
        "/sounds/lead/" +
        bank +
        "/" +
        root +
        (bank === "synth" ? ".wav" : ".mp3"),
    };
  }
  const folder = metaFolder(i, k);

  if (folder && manifest?.[folder]?.length) {
    const root = nearest(p, manifest[folder]);

    return {
      root,
      url: `/sounds/meta/${folder}/${root}.ogg`,
      meta: true,
    };
  }

  return legacySample(i, p, k);
}

function legacySample(i: number, p: number, k: number): Sample {
  if (i === 3) {
    const root = nearest(p, guitarRoots[k]);

    return {
      root,
      url: `/sounds/g${k}-${root}.mp3`,
    };
  }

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

async function loadBuffer(c: BaseAudioContext, info: Sample) {
  const { url } = info;

  if (loaded.has(url)) {
    return loaded.get(url)!;
  }

  if (!cache.has(url)) {
    cache.set(
      url,
      (async () => {
        try {
          const res = await fetch(url, {
            signal: AbortSignal.timeout?.(10000),
          });

          if (!res.ok) throw new Error(`HTTP ${res.status}`);

          const buffer = await c.decodeAudioData(await res.arrayBuffer());

          let peak = 0;

          for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
            const data = buffer.getChannelData(ch);

            for (const value of data) {
              peak = Math.max(peak, Math.abs(value));
            }
          }

          // Avoid amplifying quiet background noise excessively.
          const gain =
            info.keys || info.bank || url.startsWith("/sounds/kits/")
              ? 1
              : Math.min(info.meta ? 4 : 55, 0.83 / Math.max(peak, 0.001));

          for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
            const data = buffer.getChannelData(ch);

            for (let j = 0; j < data.length; j++) {
              data[j] *= gain;
            }
          }

          loaded.set(url, buffer);

          return buffer;
        } catch (error) {
          console.warn("Sample failed:", url, error);
          return null;
        } finally {
          cache.delete(url);
        }
      })(),
    );
  }

  return cache.get(url)!;
}

export async function preload(
  c: BaseAudioContext,
  i: number,
  p: number,
  k: number,
  roundRobin = false,
) {
  if (metaFolder(i, k)) {
    await loadManifest();
  }

  if (i === 0 && roundRobin && takeCount(k, p) > 1) {
    const hits = await Promise.all(
      Array.from({ length: takeCount(k, p) }, (_, n) =>
        loadBuffer(c, sample(i, p, k, n)),
      ),
    );
    return hits[0];
  }
  const info = sample(i, p, k);
  const buffer = await loadBuffer(c, info);

  if (!buffer && info.meta) {
    return loadBuffer(c, legacySample(i, p, k));
  }

  return buffer;
}

export function sampled(
  c: BaseAudioContext,
  out: GainNode,
  i: number,
  p: number,
  k: number,
  t: number,
  d: number,
  take = 0,
) {
  let info = sample(i, p, k, take);
  let buffer = loaded.get(info.url);

  if (!buffer && take) {
    void preload(c, i, p, k, true);
    info = sample(i, p, k);
    buffer = loaded.get(info.url);
  }
  if (!buffer && info.meta) {
    info = legacySample(i, p, k);
    buffer = loaded.get(info.url);
  }

  if (!buffer) {
    void preload(c, i, p, k);

    return false;
  }

  const source = c.createBufferSource();
  source.buffer = buffer;

  source.playbackRate.value = i
    ? 2 ** ((p - info.root) / 12)
    : k > 0
      ? k === 1
        ? 0.94
        : k === 2
          ? 0.89
          : 1
      : ({ 5: 0.79, 15: 1.35 } as Record<number, number>)[p] || 1;

  const g = c.createGain();

  if (info.bank === "synth") {
    const [start, end] = synthLoops[info.root];
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = end;
  }
  const volume = info.bank
    ? 0.73
    : i === 3
      ? 0.56
      : i === 1
        ? 0.77
        : i === 2
          ? 0.46
          : [
              0.95, 0.64, 0.55, 0.33, 0.31, 0.2, 0.63, 0.63, 0.68, 0.36, 0.33,
              0.28, 0.3, 0.28, 0.27, 0.24,
            ][p];

  g.gain.setValueAtTime(volume, t);

  // Retain different articulations when presets share a source recording.
  if ((i === 1 || i === 2) && (k === 1 || k === 2)) {
    const filter = c.createBiquadFilter();
    filter.type = i === 2 && k === 1 ? "highshelf" : "lowpass";
    filter.frequency.value =
      i === 1 ? (k === 1 ? 1150 : 155) : k === 1 ? 2400 : 1550;
    filter.Q.value = 0.55;
    filter.gain.value = 5;
    source.connect(filter).connect(g);
  } else source.connect(g);
  g.connect(out);

  // Meta samples retain their natural recorded attack.
  const offset =
    info.keys || info.meta || info.bank
      ? 0
      : i === 3
        ? k === 1
          ? 0.044
          : 0.024
        : i === 1
          ? 0.026
          : 0;

  source.start(t, Math.min(offset, buffer.duration / 2));

  if (i) {
    const release = i === 2 ? 0.09 : i === 3 ? 0.065 : 0.035;

    g.gain.setTargetAtTime(0, t + d, release);

    source.stop(t + d + release * 7);
  }

  source.onended = () => {
    source.disconnect();
    g.disconnect();
    out.disconnect();
  };

  return true;
}
