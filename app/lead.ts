// Stored Lead IDs 0–2 are the original recorded guitars. The other voices
// use the same Web Audio graph for auditioning, live sequencing and WAVs.
const voices = [
  // Harmonics above the fundamental, dynamics, articulation and pitch in cents.
  {
    name: "Trumpet",
    partials: [0.98, 0.85, 0.62, 0.48, 0.39, 0.31, 0.26, 0.18, 0.1, 0.06, 0.03],
    level: 0.235,
    attack: 0.021,
    release: 0.065,
    sustain: 0.8,
    bend: -32,
    vibrato: 9,
    rate: 5.3,
    air: 0.016,
  },
  {
    name: "Saxophone",
    partials: [0.57, 0.91, 0.32, 0.47, 0.16, 0.18, 0.1, 0.07, 0.038],
    level: 0.19,
    attack: 0.039,
    release: 0.105,
    sustain: 0.86,
    bend: -64,
    vibrato: 17,
    rate: 5,
    air: 0.038,
  },
  {
    name: "Violin",
    partials: [
      0.58, 0.33, 0.51, 0.32, 0.19, 0.27, 0.13, 0.19, 0.12, 0.05, 0.07, 0.05,
      0.03,
    ],
    level: 0.18,
    attack: 0.068,
    release: 0.14,
    sustain: 0.94,
    bend: -12,
    vibrato: 23,
    rate: 5.9,
    air: 0.026,
  },
  {
    name: "Synth",
    partials: [
      0.5, 0.333, 0.25, 0.2, 0.166, 0.143, 0.125, 0.111, 0.1, 0.091, 0.083,
      0.077, 0.071, 0.067,
    ],
    level: 0.14,
    attack: 0.008,
    release: 0.115,
    sustain: 0.74,
    bend: 0,
    vibrato: 0,
    rate: 0,
    air: 0,
  },
  {
    name: "Flute",
    partials: [0.21, 0.081, 0.028, 0.015],
    level: 0.13,
    attack: 0.034,
    release: 0.12,
    sustain: 0.85,
    bend: -21,
    vibrato: 11,
    rate: 5.4,
    air: 0.061,
  },
];
export const leadNames = [
  "Electric guitar",
  "Steel acoustic",
  "Nylon guitar",
  ...voices.map((v) => v.name),
  "Clean Fender",
  "Jazz electric",
  "Harmonica",
  "Clarinet",
  "Cello",
  "Banjo",
  "French horn",
];
const waves = new WeakMap<BaseAudioContext, Map<number, PeriodicWave>>();
const noise = new WeakMap<BaseAudioContext, AudioBuffer>();
function breath(c: BaseAudioContext) {
  let b = noise.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const x = b.getChannelData(0);
    let seed = 942;
    for (let n = 0; n < x.length; n++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      x[n] = seed / 2147483648 - 1;
    }
    noise.set(c, b);
  }
  return b;
}
export function playLead(
  c: BaseAudioContext,
  out: GainNode,
  pitch: number,
  preset: number,
  t: number,
  duration: number,
) {
  const v = voices[preset - 3];
  if (!v) return false;
  const f = 440 * 2 ** ((pitch - 69) / 12);
  const d = Math.max(0.015, duration),
    end = t + d,
    stop = end + v.release;
  const peak = t + Math.min(v.attack, d * 0.45);
  const env = c.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(v.level, peak);
  env.gain.exponentialRampToValueAtTime(
    v.level * v.sustain,
    Math.min(peak + 0.15, end),
  );
  env.gain.setValueAtTime(v.level * v.sustain, end);
  env.gain.exponentialRampToValueAtTime(0.0001, stop);
  env.connect(out);
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 0.55;
  const ceiling = c.sampleRate * 0.46;
  const cutoff = (hz: number) => Math.min(ceiling, Math.max(f * 1.4, hz));
  filter.frequency.setValueAtTime(cutoff(f * 3), t);
  filter.frequency.exponentialRampToValueAtTime(cutoff(f * 10 + 1400), peak);
  filter.frequency.exponentialRampToValueAtTime(
    cutoff(preset === 6 ? f * 2.4 + 650 : f * 6 + 850),
    Math.min(end, peak + 0.18),
  );
  filter.connect(env);
  const bank = waves.get(c) ?? new Map<number, PeriodicWave>();
  waves.set(c, bank);
  let wave = bank.get(preset);
  if (!wave) {
    const imag = Float32Array.from([0, 1, ...v.partials]);
    wave = c.createPeriodicWave(new Float32Array(imag.length), imag);
    bank.set(preset, wave);
  }
  for (const detune of preset === 6 ? [-7, 7] : [0]) {
    const osc = c.createOscillator();
    osc.setPeriodicWave(wave);
    osc.frequency.value = f;
    osc.detune.setValueAtTime(detune + v.bend, t);
    osc.detune.linearRampToValueAtTime(detune, Math.min(end, peak + 0.03));
    if (v.vibrato && d > 0.13) {
      const lfo = c.createOscillator(),
        depth = c.createGain();
      lfo.frequency.value = v.rate;
      depth.gain.setValueAtTime(0, t + 0.1);
      depth.gain.linearRampToValueAtTime(v.vibrato, Math.min(end, t + 0.38));
      lfo.connect(depth).connect(osc.detune);
      lfo.start(t);
      lfo.stop(stop);
    }
    osc.connect(filter);
    osc.start(t);
    osc.stop(stop);
  }
  if (v.air) {
    const src = c.createBufferSource(),
      band = c.createBiquadFilter(),
      air = c.createGain();
    src.buffer = breath(c);
    src.loop = true;
    band.type = "bandpass";
    band.frequency.value = Math.min(6400, 1500 + f * 2);
    band.Q.value = 0.9;
    air.gain.setValueAtTime(v.air * 4, t);
    air.gain.exponentialRampToValueAtTime(v.air, peak + 0.04);
    src.connect(band).connect(air).connect(env);
    src.start(t);
    src.stop(stop);
  }
  return true;
}
