import { takeCount } from "../lib/drumKits.mjs";
import { frame } from "./transport";
import { preload, sampled } from "./samples";
import * as Tone from "tone";
import { audible, current, Song } from "./store";

// ─── Audio settings ─────────────────────────────

const MIX = {
  pan: [0, 0, -0.25, 0.25],
  reverb: [0.08, 0.03, 0.22, 0.18],
  reverbDuration: 1.6,
  reverbDecay: 3.2,
  reverbVolume: 0.55,
  exportTail: 2,
  masterVolume: 0.85,
};

// Generate a stereo room impulse response.
// Seeded randomness keeps the room sound consistent
// between live playback and offline exports.

function createImpulse(c: BaseAudioContext) {
  const length = Math.floor(c.sampleRate * MIX.reverbDuration);

  const buffer = c.createBuffer(2, length, c.sampleRate);

  let seed = 123456;

  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;

    return seed / 4294967296;
  }

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);

    for (let j = 0; j < length; j++) {
      const progress = j / length;

      const decay = Math.pow(1 - progress, MIX.reverbDecay);

      const attack = Math.min(1, j / (c.sampleRate * 0.008));

      data[j] = (random() * 2 - 1) * decay * attack;
    }
  }

  return buffer;
}

// ─── Shared audio renderer ──────────────────────

class Rack {
  buses: GainNode[];
  hat?: GainNode;
  // Separate counters keep a snare or cymbal from advancing the kick.
  takes = new Map<number, number>();

  master: DynamicsCompressorNode;
  masterGain: GainNode;
  reverb: ConvolverNode;
  reverbReturn: GainNode;

  panners: StereoPannerNode[] = [];
  sends: GainNode[] = [];
  echoes: GainNode[] = [];
  delay: DelayNode;

  constructor(public c: BaseAudioContext) {
    // Master output.

    this.master = c.createDynamicsCompressor();

    this.master.threshold.value = -9;
    this.master.ratio.value = 8;
    this.master.knee.value = 12;
    this.master.attack.value = 0.003;
    this.master.release.value = 0.18;

    this.masterGain = c.createGain();
    this.masterGain.gain.value = MIX.masterVolume;

    this.master.connect(this.masterGain).connect(c.destination);

    // Shared stereo room reverb.

    this.reverb = c.createConvolver();
    this.reverb.buffer = createImpulse(c);

    this.reverbReturn = c.createGain();
    this.reverbReturn.gain.value = MIX.reverbVolume;

    // Remove muddy low frequencies from the reverb.

    const lowCut = c.createBiquadFilter();

    lowCut.type = "highpass";
    lowCut.frequency.value = 180;
    lowCut.Q.value = 0.707;

    // Soften harsh high frequencies in the room.

    const highCut = c.createBiquadFilter();

    highCut.type = "lowpass";
    highCut.frequency.value = 6500;
    highCut.Q.value = 0.707;

    this.reverb
      .connect(lowCut)
      .connect(highCut)
      .connect(this.reverbReturn)
      .connect(this.master);

    this.delay = c.createDelay(2);
    const feedback = c.createGain();
    feedback.gain.value = 0.27;
    this.delay.connect(feedback).connect(this.delay);
    this.delay.connect(this.master);
    // Individual instrument channels.

    this.buses = Array.from({ length: 4 }, (_, i) => {
      const g = c.createGain();

      const pan = c.createStereoPanner();
      pan.pan.value = MIX.pan[i];

      const send = c.createGain();
      send.gain.value = MIX.reverb[i];

      // Dry signal.
      g.connect(pan).connect(this.master);

      // Wet signal.
      pan.connect(send).connect(this.reverb);

      const echo = c.createGain();
      echo.gain.value = 0;
      pan.connect(echo).connect(this.delay);
      this.echoes.push(echo);
      this.panners.push(pan);
      this.sends.push(send);

      return g;
    });
  }

  mix(s: Song, immediate = false) {
    this.delay.delayTime.value = 45 / s.bpm;
    this.buses.forEach((b, i) => {
      this.sends[i].gain.value =
        (s.tracks[i].reverb ?? MIX.reverb[i] * 100) / 100;
      this.echoes[i].gain.value = (s.tracks[i].delay ?? 0) / 155;
      const volume = audible(s, i) ? s.tracks[i].volume / 100 : 0;

      if (immediate) {
        b.gain.setValueAtTime(volume, this.c.currentTime);
      } else {
        b.gain.setTargetAtTime(volume, this.c.currentTime, 0.005);
      }
    });
  }

  dispose() {
    this.buses.forEach((b) => b.disconnect());

    this.panners.forEach((p) => p.disconnect());
    this.sends.forEach((s) => s.disconnect());

    this.delay.disconnect();
    this.echoes.forEach((g) => g.disconnect());
    this.reverb.disconnect();
    this.reverbReturn.disconnect();

    this.master.disconnect();
    this.masterGain.disconnect();

    this.hat = undefined;
  }

  play(
    i: number,
    p: number,
    t: number,
    dur: number,
    k: number,
    roundRobin = false,
    velocity = 100,
  ) {
    const c = this.c;
    const out = c.createGain();

    const dynamic = c.createGain();
    dynamic.gain.value = velocity / 100;
    out.connect(dynamic).connect(this.buses[i]);

    // Hi-hat choking.

    if (!i && k !== 7 && p >= 3 && p <= 5) {
      this.hat?.gain.setTargetAtTime(0, t, 0.004);

      this.hat = out;
    }

    // Prefer recorded samples, including Meta.

    let take = 0;
    if (!i && roundRobin) {
      const key = k * 16 + p;
      take = this.takes.get(key) ?? 0;
      this.takes.set(key, (take + 1) % takeCount(k, p));
    }
    if (!sampled(c, out, i, p, k, t, dur, take)) {
      out.disconnect();
      dynamic.disconnect();
    }
  }

  step(s: Song, n: number, t: number, pickup = false) {
    s.tracks.forEach((track, i) =>
      track.notes.forEach((a) => {
        if (a.step === n || (pickup && a.step < n && a.step + a.length > n)) {
          this.play(
            i,
            a.pitch,
            t +
              (n % 2 ? (track.swing ?? 0) : 0) * 0.003 * (15 / s.bpm) +
              (a.lag ?? 0) / 1000,
            (Math.min(a.step + a.length - n, s.bars * 16 - n) * 15) / s.bpm,
            track.preset,
            track.roundRobin,
            a.velocity,
          );
        }
      }),
    );
  }
}

// ─── Live playback ──────────────────────────────

let rack: Rack | undefined;
export function outputLevel() {
  try {
    const value = Number(localStorage.getItem("ss.monitor") ?? 100);
    if (Number.isFinite(value)) return Math.min(100, Math.max(0, value));
  } catch {}
  return 100;
}
export function monitor(value: number) {
  try {
    localStorage.setItem("ss.monitor", String(value));
  } catch {}
  if (rack)
    rack.masterGain.gain.setTargetAtTime(
      (MIX.masterVolume * value) / 100,
      rack.c.currentTime,
      0.015,
    );
}
let resumeTick = 0;
let event: number | undefined;
let epoch = 0;

export async function ready() {
  await Tone.start();

  if (!rack) {
    rack = new Rack(Tone.getContext().rawContext as AudioContext);

    monitor(outputLevel());
    rack.mix(current(), true);

    sync();
  }

  return rack;
}

export function sync() {
  if (rack) {
    if (Tone.getTransport().state === "started") {
      const c = rack.c;
      current().tracks.forEach((track, i) => {
        for (const pitch of new Set(track.notes.map((n) => n.pitch)))
          void preload(c, i, pitch, track.preset, track.roundRobin);
      });
    }
    rack.mix(current());

    Tone.getTransport().bpm.value = current().bpm;
  }
}

export async function preview(i: number, p: number, duration = 0.24) {
  const r = await ready();

  const { preset, roundRobin } = current().tracks[i];

  if (!(await preload(r.c, i, p, preset, roundRobin)))
    throw Error("Recording unavailable");

  // The rack may have been disposed while loading.
  if (rack !== r || current().tracks[i].preset !== preset) return;

  r.play(i, p, r.c.currentTime, duration, preset, roundRobin);
}

let previewId = 0;
export async function previewSound(i: number, k: number) {
  const id = ++previewId,
    r = await ready();
  const parts =
    i === 0
      ? [0, 3, 1, 3]
      : [0, 1, 2].map((j) => [0, 36, 60, 65][i] + [0, 4, 7][j]);
  const sounds = await Promise.all(
    parts.map((p) => preload(r.c, i, p, k, false)),
  );
  if (sounds.some((b) => !b)) throw Error("Sample unavailable");
  if (rack !== r || id !== previewId) return;
  const start = r.c.currentTime;
  parts.forEach((p, j) => r.play(i, p, start + j * 0.16, 0.21, k));
}
export function cue(step: number) {
  resumeTick = step;
}

export async function start(
  draw: (n: number, layer: number) => void,
  order: number[] = [],
  loop: number | null = null,
  readSong: () => Song = current,
  click: () => boolean = () => false,
) {
  const id = ++epoch;

  const r = await ready();

  await loadSong(r.c, readSong());

  if (id !== epoch) return;

  const clock = Tone.getTransport();

  r.mix(readSong(), true);
  clock.bpm.value = readSong().bpm;

  if (event !== undefined) {
    clock.stop();
    clock.clear(event);
    event = undefined;
  }

  r.takes.clear();
  let tick = resumeTick;
  let pickup = true;

  event = clock.scheduleRepeat((time) => {
    const s = readSong();
    const scheduled = tick++;

    const { step: n, layer: pass } = frame(scheduled, s.bars, loop);

    if (click() && n % 4 === 0) {
      const osc = r.c.createOscillator(),
        gain = r.c.createGain();
      osc.frequency.value = n % 16 === 0 ? 1500 : 960;
      gain.gain.setValueAtTime(0.12, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
      osc.connect(gain).connect(r.master);
      osc.start(time);
      osc.stop(time + 0.07);
    }
    const layer = order.length
      ? Math.min(4, 1 + Math.floor(scheduled / 32))
      : 0;

    r.step(
      layer && layer < 4
        ? {
            ...s,
            tracks: s.tracks.map((t, i) =>
              order.indexOf(i) < layer ? t : { ...t, notes: [] },
            ),
          }
        : s,
      n,
      time,
      pickup,
    );

    pickup = false;

    Tone.getDraw().schedule(() => {
      if (id === epoch) {
        resumeTick = scheduled + 1;
        draw(n, layer);
      }
    }, time);
  }, "16n");

  clock.start();
}

export function stop(reset: boolean) {
  epoch++;

  if (event !== undefined) {
    const clock = Tone.getTransport();

    clock.stop();
    clock.clear(event);

    event = undefined;
  }

  if (reset) {
    resumeTick = 0;
  }

  rack?.dispose();
  rack = undefined;
}

async function loadSong(c: BaseAudioContext, s: Song) {
  const sounds = await Promise.all(
    s.tracks.flatMap((track, i) =>
      [...new Set(track.notes.map((n) => n.pitch))].map((pitch) =>
        preload(c, i, pitch, track.preset, track.roundRobin),
      ),
    ),
  );
  if (sounds.some((b) => !b))
    throw Error(
      "A recording could not load. Check your connection and try again.",
    );
}

// ─── Stereo WAV export ──────────────────────────

export async function renderWav(s: Song, revealOrder?: number[]) {
  const rate = 44100;
  const channels = 2;

  const steps = s.bars * 16;
  const dt = 15 / s.bpm;

  // Extra time for instrument releases and reverb.

  const duration =
    steps * dt +
    Math.max(
      MIX.exportTail,
      ...s.tracks[0].notes.map((n) =>
        s.tracks[0].preset > 0 && [10, 11, 12].includes(n.pitch)
          ? [6, 4.6, 4][n.pitch - 10] - (steps - n.step) * dt
          : 0,
      ),
    );

  const ctx = new OfflineAudioContext(
    channels,
    Math.ceil(rate * duration),
    rate,
  );

  const r = new Rack(ctx);

  await loadSong(ctx, s);

  r.mix(s, true);
  // Fade each channel before its effects sends. The regular mix stays untouched.
  revealOrder?.forEach((seat, index) => {
    const gain = r.buses[seat].gain;
    const level = audible(s, seat) ? s.tracks[seat].volume / 100 : 0;
    const entry = index * 32 * dt;
    gain.cancelScheduledValues(0);
    gain.setValueAtTime(0, 0);
    gain.setValueAtTime(level * 0.18, entry);
    gain.linearRampToValueAtTime(level, entry + 16 * dt);
  });

  for (let j = 0; j < steps; j++) {
    r.step(s, j, j * dt);
  }

  const rendered = await ctx.startRendering();

  const left = rendered.getChannelData(0);
  const right = rendered.getChannelData(1);

  const frames = rendered.length;

  // Protect against clipping without boosting
  // quiet songs or changing their dynamics.

  let peak = 0;

  for (let j = 0; j < frames; j++) {
    peak = Math.max(peak, Math.abs(left[j]), Math.abs(right[j]));
  }

  const gain = peak > 0.98 ? 0.98 / peak : 1;

  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;

  const blockAlign = channels * bytesPerSample;

  const dataSize = frames * blockAlign;

  const bytes = new ArrayBuffer(44 + dataSize);

  const view = new DataView(bytes);

  function label(n: number, x: string) {
    for (let j = 0; j < x.length; j++) {
      view.setUint8(n + j, x.charCodeAt(j));
    }
  }

  // Standard PCM WAV header.

  label(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);

  label(8, "WAVE");
  label(12, "fmt ");

  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);

  view.setUint32(24, rate, true);

  view.setUint32(28, rate * blockAlign, true);

  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  label(36, "data");

  view.setUint32(40, dataSize, true);

  function pcm(value: number) {
    const v = Math.max(-1, Math.min(1, value * gain));

    return Math.round(v < 0 ? v * 32768 : v * 32767);
  }

  // Interleave left and right audio samples.

  for (let j = 0; j < frames; j++) {
    const offset = 44 + j * blockAlign;

    view.setInt16(offset, pcm(left[j]), true);

    view.setInt16(offset + 2, pcm(right[j]), true);
  }

  r.dispose();

  return new Blob([bytes], { type: "audio/wav" });
}

export async function exportWav() {
  const blob = await renderWav(current());

  const a = document.createElement("a");

  a.href = URL.createObjectURL(blob);
  a.download = "StrangerSounds.wav";

  a.click();

  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
