import { frame } from "./transport";
import { preload, sampled } from "./samples";
import * as Tone from "tone";
import { audible, current, Song } from "./store";

// The same voice renderer drives live playback and offline WAV export.
class Rack {
  noise: AudioBuffer;
  buses: GainNode[];
  hat?: GainNode;
  constructor(public c: BaseAudioContext) {
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const master = c.createDynamicsCompressor();
    master.threshold.value = -9;
    master.ratio.value = 8;
    master.connect(c.destination);
    this.buses = current().tracks.map(() => {
      const g = c.createGain();
      g.connect(master);
      return g;
    });
  }
  mix(s: Song) {
    this.buses.forEach((b, i) =>
      b.gain.setTargetAtTime(
        audible(s, i) ? s.tracks[i].volume / 100 : 0,
        this.c.currentTime,
        0.005,
      ),
    );
  }
  play(i: number, p: number, t: number, dur: number, k: number) {
    const c = this.c,
      out = c.createGain();
    out.connect(this.buses[i]);
    if (!i && p >= 3 && p <= 5) {
      this.hat?.gain.setTargetAtTime(0, t, 0.004);
      this.hat = out;
    }
    if (sampled(c, out, i, p, k, t, dur)) return;
    const voice = (
      type: OscillatorType | "noise",
      hz: number,
      vol: number,
      d: number,
      end = hz,
      offset = 0,
      attack = 0.003,
    ) => {
      const start = t + offset,
        g = c.createGain();
      g.connect(out);
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(vol, start + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, start + d + 0.04);
      if (type === "noise") {
        const n = c.createBufferSource(),
          f = c.createBiquadFilter();
        f.type = "highpass";
        f.frequency.value = hz;
        n.buffer = this.noise;
        n.connect(f).connect(g);
        n.start(start, Math.random() * 0.45);
        n.stop(start + d + 0.05);
      } else {
        const o = c.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(hz, start);
        o.frequency.exponentialRampToValueAtTime(end, start + 0.06);
        o.connect(g);
        o.start(start);
        o.stop(start + d + 0.05);
      }
    };
    if (!i) {
      const tune = [1, 0.84, 1.14][k],
        tail = [1, 1.5, 0.72][k];
      const hiss = (hz: number, v: number, d: number, delay = 0) =>
        voice("noise", hz * tune, v, d * tail, hz, delay);
      const hit = (hz: number, v: number, d: number, bend = 1) =>
        voice("sine", hz * tune * bend, v, d * tail, hz * tune);

      switch (p) {
        case 0:
          hit(48, 0.93, 0.49, 3.6);
          hiss(1700, 0.13, 0.012);
          break;
        case 1:
          hit(175, 0.38, 0.22, 1.4);
          hiss(1100, 0.5, 0.29);
          break;
        case 2:
          for (let j = 0; j < 4; j++)
            hiss(820, 0.27, j === 3 ? 0.25 : 0.018, j * 0.012);
          break;
        case 3:
        case 4:
        case 5:
          hiss(7100, 0.28, [0.09, 0.68, 0.055][p - 3]);
          break;
        case 6:
        case 7:
        case 8:
          hit([211, 146, 94][p - 6], 0.62, 0.46, 1.38);
          hiss(800, 0.09, 0.06);
          break;
        case 9:
          hit(470, 0.38, 0.056);
          hit(1720, 0.16, 0.04);
          break;
        case 10:
        case 11:
        case 12:
          hiss(4500, p === 10 ? 0.38 : 0.1, p === 10 ? 0.96 : 0.54);
          for (const f of [1, 1.41, 2.32, 3.05])
            hit(f * [1520, 2180, 875][p - 10], p === 12 ? 0.1 : 0.043, 0.76);
          break;
        case 13:
          hiss(4900, 0.14, 0.13, 0.018);
          break;
        case 14:
          voice("square", 544, 0.102, 0.22);
          voice("square", 805, 0.093, 0.24);
          break;
        case 15:
          hiss(5100, 0.24, 0.32);
          hit(6740, 0.08, 0.27);
          hiss(5900, 0.18, 0.21, 0.046);
      }
      return;
    }
    const f = 440 * 2 ** ((p - 69) / 12),
      d = dur + 0.09;
    out.gain.setTargetAtTime(0, t + dur, 0.018);
    if (i === 1) {
      voice(
        k === 1 ? "sawtooth" : k === 2 ? "sine" : "triangle",
        f,
        k === 1 ? 0.22 : 0.49,
        d * 3,
      );
      voice("sine", f * 2, k === 2 ? 0.08 : 0.22, d * 1.4);
      voice("sine", f * 4, 0.085, 0.12);
    } else if (i === 2) {
      voice("sine", f, 0.24, d * 2);
      voice("sine", f * 2.004, 0.11, d);
      voice("sine", f * [3, 5, 1.005][k], 0.085, k === 2 ? d : 0.34);
      voice("sine", f * 6, 0.04, 0.07);
    } else {
      // Plucked fallback while a new guitar sample loads.
      voice("triangle", f, 0.28, d * 1.6);
      voice("sine", 2 * f, 0.14, d);
      voice("sine", 3 * f, 0.06, 0.16);
      voice("noise", 1700, 0.028, 0.018);
    }
  }
  step(s: Song, n: number, t: number, pickup = false) {
    s.tracks.forEach((track, i) =>
      track.notes.forEach((a) => {
        if (a.step === n || (pickup && a.step < n && a.step + a.length > n))
          this.play(
            i,
            a.pitch,
            t,
            (Math.min(a.step + a.length - n, s.bars * 16 - n) * 15) / s.bpm,
            track.preset,
          );
      }),
    );
  }
}
let rack: Rack | undefined,
  resumeTick = 0,
  event: number | undefined,
  epoch = 0;
export async function ready() {
  await Tone.start();
  if (!rack) {
    rack = new Rack(Tone.getContext().rawContext as AudioContext);
    sync();
  }
  return rack;
}
export function sync() {
  if (rack) {
    rack.mix(current());
    Tone.getTransport().bpm.value = current().bpm;
  }
}
export async function preview(i: number, p: number) {
  const r = await ready();
  await preload(r.c, i, p, current().tracks[i].preset);
  r.play(i, p, r.c.currentTime, 0.24, current().tracks[i].preset);
}
export function cue(step: number) {
  resumeTick = step;
}
export async function start(
  draw: (n: number, layer: number) => void,
  order: number[] = [],
  loop: number | null = null,
) {
  const id = ++epoch,
    r = await ready();
  await loadSong(r.c, current());
  if (id !== epoch) return;
  const clock = Tone.getTransport();
  let tick = resumeTick,
    pickup = true;
  event = clock.scheduleRepeat((time) => {
    const s = current(),
      scheduled = tick++;
    const { step: n, layer: pass } = frame(scheduled, s.bars, loop);
    const layer = order.length ? pass : 0;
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
  if (reset) resumeTick = 0;
  rack?.buses.forEach((b) => b.disconnect());
  rack = undefined;
}
async function loadSong(c: BaseAudioContext, s: Song) {
  await Promise.all(
    s.tracks.flatMap((track, i) =>
      track.notes.map((n) => preload(c, i, n.pitch, track.preset)),
    ),
  );
}
export async function renderWav(s: Song) {
  const rate = 44100,
    steps = s.bars * 16,
    dt = 15 / s.bpm;
  const ctx = new OfflineAudioContext(1, Math.round(rate * steps * dt), rate),
    r = new Rack(ctx);
  await loadSong(ctx, s);
  r.mix(s);
  for (let j = 0; j < steps; j++) r.step(s, j, j * dt);
  const samples = (await ctx.startRendering()).getChannelData(0);
  const bytes = new ArrayBuffer(44 + samples.length * 2),
    view = new DataView(bytes);
  function label(n: number, x: string) {
    for (let j = 0; j < x.length; j++) view.setUint8(n + j, x.charCodeAt(j));
  }
  label(0, "RIFF");
  label(8, "WAVEfmt ");
  label(36, "data");
  for (const [pos, v] of [
    [4, bytes.byteLength - 8],
    [16, 16],
    [24, rate],
    [28, rate * 2],
    [40, bytes.byteLength - 44],
  ])
    view.setUint32(pos, v, true);
  for (const [pos, v] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    view.setUint16(pos, v, true);
  samples.forEach((v, j) =>
    view.setInt16(44 + j * 2, 32767 * Math.max(-1, Math.min(1, v)), true),
  );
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
