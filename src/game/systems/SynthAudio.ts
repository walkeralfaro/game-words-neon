/**
 * Procedural audio synthesis (D-007/D-016): every SFX and both music layers
 * are generated as 16-bit mono PCM WAV at boot, so the game still ships with
 * zero external asset files. Pure TypeScript (no Phaser/DOM imports) so the
 * exact same catalog can be checked from Node.
 */

export const AUDIO_SAMPLE_RATE = 22050;
export const MUSIC_BPM = 112;
export const MUSIC_BEATS = 32;
export const MUSIC_BEAT_SECONDS = 60 / MUSIC_BPM;
export const MUSIC_LOOP_SECONDS = MUSIC_BEATS * MUSIC_BEAT_SECONDS;
const MUSIC_SAMPLES = Math.round(MUSIC_LOOP_SECONDS * AUDIO_SAMPLE_RATE);

const TAU = Math.PI * 2;

export const SFX_KEYS = [
  'sfx-jump',
  'sfx-double-jump',
  'sfx-wall-jump',
  'sfx-land',
  'sfx-step-0',
  'sfx-step-1',
  'sfx-step-2',
  'sfx-drop',
  'sfx-wall-grip',
  'sfx-wall-slip',
  'sfx-letter',
  'sfx-checkpoint',
  'sfx-death',
  'sfx-door-locked',
  'sfx-door-open',
  'sfx-word-complete',
  'sfx-victory',
  'sfx-pause',
  'sfx-unpause',
  'sfx-toggle',
] as const;

export const MUSIC_KEYS = ['music-base', 'music-tension'] as const;

export type SfxKey = (typeof SFX_KEYS)[number];
export type MusicKey = (typeof MUSIC_KEYS)[number];
export type AudioKey = SfxKey | MusicKey;

export interface AudioClip {
  key: AudioKey;
  wav: ArrayBuffer;
  sampleRate: number;
  bits: number;
  channels: number;
  durationSec: number;
  samples: number;
  peak: number;
  rms: number;
}

type Wave = 'sine' | 'triangle' | 'square' | 'pulse' | 'saw';

interface ToneOptions {
  wave: Wave;
  freq: number;
  freqEnd?: number;
  start: number;
  dur: number;
  gain: number;
  attack?: number;
  release?: number;
  /** Exponential decay rate (1/s); 0 or omitted = sustained. */
  decay?: number;
  duty?: number;
  vibratoHz?: number;
  vibratoCents?: number;
  wrap?: boolean;
}

interface NoiseOptions {
  start: number;
  dur: number;
  gain: number;
  attack?: number;
  release?: number;
  decay?: number;
  mode?: 'white' | 'low' | 'high';
  seed?: number;
  wrap?: boolean;
}

function midi(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

function makeBuffer(samples: number): Float32Array {
  return new Float32Array(samples);
}

function sampleWave(wave: Wave, phase: number, duty: number): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'sine':
      return Math.sin(phase * TAU);
    case 'triangle':
      return 1 - 4 * Math.abs(p - 0.5);
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'pulse':
      return p < duty ? 1 : -1;
    case 'saw':
      return p * 2 - 1;
  }
}

function envelope(t: number, dur: number, attack: number, release: number, decay: number): number {
  if (t < 0 || t > dur) {
    return 0;
  }
  const a = attack > 0 ? Math.min(1, t / attack) : 1;
  const r = release > 0 && t > dur - release ? Math.max(0, (dur - t) / release) : 1;
  const d = decay > 0 ? Math.exp(-t * decay) : 1;
  return a * r * d;
}

function write(buf: Float32Array, index: number, value: number, wrap: boolean): void {
  if (wrap) {
    buf[((index % buf.length) + buf.length) % buf.length] += value;
  } else if (index >= 0 && index < buf.length) {
    buf[index] += value;
  }
}

function addTone(buf: Float32Array, opts: ToneOptions): void {
  const sr = AUDIO_SAMPLE_RATE;
  const start = opts.start;
  const dur = opts.dur;
  const from = opts.freq;
  const to = opts.freqEnd ?? opts.freq;
  const attack = opts.attack ?? 0.004;
  const release = opts.release ?? 0.02;
  const decay = opts.decay ?? 0;
  const duty = opts.duty ?? 0.25;
  const first = Math.floor(start * sr);
  const last = Math.ceil((start + dur) * sr);
  let phase = 0;
  for (let i = first; i <= last; i++) {
    const t = i / sr - start;
    if (t < 0 || t > dur) {
      continue;
    }
    const k = dur > 0 ? t / dur : 0;
    let freq = from + (to - from) * k;
    if (opts.vibratoHz && opts.vibratoCents) {
      freq *= Math.pow(2, (Math.sin(t * TAU * opts.vibratoHz) * opts.vibratoCents) / 1200);
    }
    // Integrate frequency so sweeps stay phase-continuous.
    phase += freq / sr;
    const env = envelope(t, dur, attack, release, decay);
    const value = sampleWave(opts.wave, phase, duty) * opts.gain * env;
    write(buf, i, value, opts.wrap ?? false);
  }
}

function addNoise(buf: Float32Array, opts: NoiseOptions): void {
  const sr = AUDIO_SAMPLE_RATE;
  const dur = opts.dur;
  const attack = opts.attack ?? 0.002;
  const release = opts.release ?? 0.015;
  const decay = opts.decay ?? 0;
  const mode = opts.mode ?? 'white';
  const first = Math.floor(opts.start * sr);
  const last = Math.ceil((opts.start + dur) * sr);
  let state = (opts.seed ?? 12345) >>> 0;
  let low = 0;
  let prevWhite = 0;
  for (let i = first; i <= last; i++) {
    const t = i / sr - opts.start;
    // Keep the LCG advancing over skipped samples so seeds stay stable.
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const white = (state / 0xffffffff) * 2 - 1;
    let value = white;
    if (mode === 'low') {
      low += (white - low) * 0.18;
      value = low;
    } else if (mode === 'high') {
      value = white - prevWhite * 0.9;
    }
    prevWhite = white;
    if (t < 0 || t > dur) {
      continue;
    }
    const env = envelope(t, dur, attack, release, decay);
    write(buf, i, value * opts.gain * env, opts.wrap ?? false);
  }
}

function normalize(buf: Float32Array, targetPeak: number): void {
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = Math.abs(buf[i]);
    if (v > peak) {
      peak = v;
    }
  }
  if (peak === 0) {
    return;
  }
  const gain = targetPeak / peak;
  for (let i = 0; i < buf.length; i++) {
    // Gentle soft clip guards the rare summed peak without hard edges.
    buf[i] = Math.tanh(buf[i] * gain * 1.05) / 1.05;
  }
  // tanh slightly changes the peak; rescale once so target is predictable.
  peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = Math.abs(buf[i]);
    if (v > peak) {
      peak = v;
    }
  }
  if (peak > targetPeak) {
    const trim = targetPeak / peak;
    for (let i = 0; i < buf.length; i++) {
      buf[i] *= trim;
    }
  }
}

function encodeWav(samples: Float32Array): ArrayBuffer {
  const sampleRate = AUDIO_SAMPLE_RATE;
  const bytesPerSample = 2;
  const dataBytes = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeAscii = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    const int = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    view.setInt16(44 + i * 2, int, true);
  }
  return buffer;
}

function stats(samples: Float32Array): { peak: number; rms: number } {
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    const a = Math.abs(v);
    if (a > peak) {
      peak = a;
    }
    sum += v * v;
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, samples.length)) };
}

function clip(key: AudioKey, samples: Float32Array): AudioClip {
  const s = stats(samples);
  return {
    key,
    wav: encodeWav(samples),
    sampleRate: AUDIO_SAMPLE_RATE,
    bits: 16,
    channels: 1,
    durationSec: samples.length / AUDIO_SAMPLE_RATE,
    samples: samples.length,
    peak: s.peak,
    rms: s.rms,
  };
}

// ---------------------------------------------------------------------------
// SFX
// ---------------------------------------------------------------------------
function sfx(key: SfxKey, seconds: number, targetPeak: number, draw: (buf: Float32Array) => void): AudioClip {
  const buf = makeBuffer(Math.ceil(seconds * AUDIO_SAMPLE_RATE));
  draw(buf);
  normalize(buf, targetPeak);
  return clip(key, buf);
}

function buildSfx(): AudioClip[] {
  return [
    sfx('sfx-jump', 0.17, 0.72, (b) => {
      addTone(b, { wave: 'pulse', freq: 330, freqEnd: 760, start: 0, dur: 0.15, gain: 0.55, decay: 11, duty: 0.3 });
      addTone(b, { wave: 'triangle', freq: 165, freqEnd: 380, start: 0, dur: 0.14, gain: 0.42, decay: 9 });
    }),
    sfx('sfx-double-jump', 0.2, 0.74, (b) => {
      addTone(b, { wave: 'pulse', freq: 560, freqEnd: 1240, start: 0, dur: 0.16, gain: 0.5, decay: 9, duty: 0.25 });
      addTone(b, { wave: 'sine', freq: 840, freqEnd: 1680, start: 0.02, dur: 0.14, gain: 0.34, decay: 8 });
      addNoise(b, { start: 0, dur: 0.06, gain: 0.18, mode: 'high', seed: 7, decay: 40 });
    }),
    sfx('sfx-wall-jump', 0.18, 0.72, (b) => {
      addTone(b, { wave: 'square', freq: 250, freqEnd: 620, start: 0, dur: 0.14, gain: 0.42, decay: 8 });
      addTone(b, { wave: 'triangle', freq: 180, freqEnd: 480, start: 0.02, dur: 0.13, gain: 0.4, decay: 7 });
      addNoise(b, { start: 0, dur: 0.05, gain: 0.22, mode: 'high', seed: 19, decay: 50 });
    }),
    sfx('sfx-land', 0.13, 0.58, (b) => {
      addTone(b, { wave: 'sine', freq: 150, freqEnd: 62, start: 0, dur: 0.12, gain: 0.85, decay: 16 });
      addNoise(b, { start: 0, dur: 0.07, gain: 0.36, mode: 'low', seed: 31, decay: 32 });
    }),
    sfx('sfx-step-0', 0.07, 0.32, (b) => {
      addTone(b, { wave: 'sine', freq: 135, freqEnd: 82, start: 0, dur: 0.055, gain: 0.55, decay: 34 });
      addNoise(b, { start: 0, dur: 0.04, gain: 0.32, mode: 'low', seed: 101, decay: 48 });
    }),
    sfx('sfx-step-1', 0.07, 0.3, (b) => {
      addTone(b, { wave: 'sine', freq: 118, freqEnd: 76, start: 0, dur: 0.055, gain: 0.55, decay: 34 });
      addNoise(b, { start: 0, dur: 0.04, gain: 0.34, mode: 'low', seed: 202, decay: 52 });
    }),
    sfx('sfx-step-2', 0.07, 0.31, (b) => {
      addTone(b, { wave: 'sine', freq: 148, freqEnd: 88, start: 0, dur: 0.05, gain: 0.52, decay: 36 });
      addNoise(b, { start: 0, dur: 0.04, gain: 0.3, mode: 'high', seed: 303, decay: 58 });
    }),
    sfx('sfx-drop', 0.13, 0.48, (b) => {
      addTone(b, { wave: 'triangle', freq: 300, freqEnd: 110, start: 0, dur: 0.12, gain: 0.6, decay: 12 });
      addNoise(b, { start: 0, dur: 0.05, gain: 0.18, mode: 'low', seed: 404, decay: 40 });
    }),
    sfx('sfx-wall-grip', 0.17, 0.34, (b) => {
      addNoise(b, { start: 0, dur: 0.16, gain: 0.32, attack: 0.01, release: 0.05, mode: 'high', seed: 505, decay: 10 });
      addTone(b, { wave: 'triangle', freq: 240, freqEnd: 170, start: 0, dur: 0.14, gain: 0.3, decay: 14 });
    }),
    sfx('sfx-wall-slip', 0.22, 0.4, (b) => {
      addNoise(b, { start: 0, dur: 0.2, gain: 0.42, attack: 0.015, release: 0.06, mode: 'high', seed: 606, decay: 6 });
      addTone(b, { wave: 'saw', freq: 360, freqEnd: 170, start: 0, dur: 0.2, gain: 0.22, decay: 6, vibratoHz: 28, vibratoCents: 35 });
    }),
    sfx('sfx-letter', 0.36, 0.78, (b) => {
      const notes = [84, 88, 91, 96];
      notes.forEach((note, i) => {
        const start = i * 0.055;
        addTone(b, { wave: 'pulse', freq: midi(note), start, dur: 0.2, gain: 0.42, decay: 12, duty: 0.25 });
        addTone(b, { wave: 'sine', freq: midi(note + 12), start, dur: 0.16, gain: 0.2, decay: 16 });
      });
      addNoise(b, { start: 0.02, dur: 0.16, gain: 0.1, mode: 'high', seed: 707, decay: 16 });
    }),
    sfx('sfx-checkpoint', 0.58, 0.78, (b) => {
      const notes = [72, 76, 79, 84];
      notes.forEach((note, i) => {
        const start = i * 0.085;
        addTone(b, { wave: 'triangle', freq: midi(note), start, dur: 0.36, gain: 0.5, decay: 6 });
        addTone(b, { wave: 'sine', freq: midi(note + 12), start, dur: 0.28, gain: 0.24, decay: 9 });
      });
      addTone(b, { wave: 'sine', freq: midi(96), start: 0.28, dur: 0.28, gain: 0.2, decay: 10 });
    }),
    sfx('sfx-death', 0.42, 0.68, (b) => {
      addTone(b, { wave: 'square', freq: 440, freqEnd: 70, start: 0, dur: 0.36, gain: 0.42, decay: 4 });
      addTone(b, { wave: 'saw', freq: 220, freqEnd: 45, start: 0.02, dur: 0.38, gain: 0.32, decay: 3 });
      addNoise(b, { start: 0, dur: 0.14, gain: 0.35, mode: 'low', seed: 808, decay: 14 });
    }),
    sfx('sfx-door-locked', 0.19, 0.55, (b) => {
      addTone(b, { wave: 'square', freq: 116, start: 0, dur: 0.07, gain: 0.5, decay: 6 });
      addTone(b, { wave: 'square', freq: 98, start: 0.08, dur: 0.09, gain: 0.5, decay: 6 });
      addNoise(b, { start: 0, dur: 0.06, gain: 0.18, mode: 'low', seed: 909, decay: 30 });
    }),
    sfx('sfx-door-open', 0.6, 0.74, (b) => {
      addTone(b, { wave: 'triangle', freq: 180, freqEnd: 880, start: 0, dur: 0.42, gain: 0.5, attack: 0.02, release: 0.12 });
      addTone(b, { wave: 'pulse', freq: 360, freqEnd: 1760, start: 0.06, dur: 0.36, gain: 0.28, duty: 0.2, release: 0.12 });
      addTone(b, { wave: 'sine', freq: midi(96), start: 0.3, dur: 0.28, gain: 0.26, decay: 9 });
      addTone(b, { wave: 'sine', freq: midi(103), start: 0.38, dur: 0.2, gain: 0.2, decay: 11 });
    }),
    sfx('sfx-word-complete', 0.95, 0.8, (b) => {
      const notes = [72, 76, 79, 84, 79, 84, 88, 91];
      notes.forEach((note, i) => {
        const start = i * 0.085;
        addTone(b, { wave: 'pulse', freq: midi(note), start, dur: 0.26, gain: 0.38, decay: 8, duty: 0.25 });
        addTone(b, { wave: 'triangle', freq: midi(note - 12), start, dur: 0.3, gain: 0.28, decay: 7 });
      });
      addNoise(b, { start: 0.52, dur: 0.3, gain: 0.12, mode: 'high', seed: 1010, decay: 8 });
    }),
    sfx('sfx-victory', 1.8, 0.8, (b) => {
      const phrase: Array<[number, number, number]> = [
        [0.0, 72, 0.22], [0.16, 76, 0.22], [0.32, 79, 0.24], [0.5, 84, 0.42],
        [0.98, 83, 0.2], [1.12, 84, 0.2], [1.26, 88, 0.22], [1.42, 91, 0.38],
      ];
      for (const [start, note, dur] of phrase) {
        addTone(b, { wave: 'pulse', freq: midi(note), start, dur, gain: 0.42, decay: 4, duty: 0.25 });
        addTone(b, { wave: 'triangle', freq: midi(note - 12), start, dur, gain: 0.32, decay: 3 });
      }
      addTone(b, { wave: 'triangle', freq: midi(48), start: 0.5, dur: 0.45, gain: 0.35, decay: 2 });
      addTone(b, { wave: 'triangle', freq: midi(48), start: 1.42, dur: 0.36, gain: 0.35, decay: 2 });
      addNoise(b, { start: 0.5, dur: 0.3, gain: 0.12, mode: 'high', seed: 1111, decay: 8 });
    }),
    sfx('sfx-pause', 0.09, 0.42, (b) => {
      addTone(b, { wave: 'pulse', freq: 540, freqEnd: 390, start: 0, dur: 0.08, gain: 0.7, decay: 12, duty: 0.3 });
    }),
    sfx('sfx-unpause', 0.09, 0.42, (b) => {
      addTone(b, { wave: 'pulse', freq: 390, freqEnd: 560, start: 0, dur: 0.08, gain: 0.7, decay: 12, duty: 0.3 });
    }),
    sfx('sfx-toggle', 0.08, 0.4, (b) => {
      addTone(b, { wave: 'triangle', freq: 680, freqEnd: 820, start: 0, dur: 0.07, gain: 0.7, decay: 18 });
    }),
  ];
}

// ---------------------------------------------------------------------------
// Music: two lock-step 8-bar layers at 112 BPM (exact same sample length)
// ---------------------------------------------------------------------------
const BAR = MUSIC_BEAT_SECONDS * 4;
const EIGHTH = MUSIC_BEAT_SECONDS / 2;
const SIXTEENTH = MUSIC_BEAT_SECONDS / 4;

type ChordName = 'Am' | 'F' | 'C' | 'G';

interface Chord {
  bass: number;
  pad: [number, number, number];
  arp: [number, number, number, number];
}

const CHORDS: Record<ChordName, Chord> = {
  Am: { bass: 45, pad: [57, 60, 64], arp: [69, 72, 76, 81] },
  F: { bass: 41, pad: [57, 60, 65], arp: [65, 69, 72, 77] },
  C: { bass: 48, pad: [55, 60, 64], arp: [67, 72, 76, 79] },
  G: { bass: 43, pad: [55, 59, 62], arp: [67, 71, 74, 79] },
};

const PROGRESSION: ChordName[] = ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'];

function addKick(buf: Float32Array, start: number, gain: number): void {
  addTone(buf, { wave: 'sine', freq: 132, freqEnd: 46, start, dur: 0.14, gain, attack: 0.002, release: 0.05, decay: 10, wrap: true });
  addNoise(buf, { start, dur: 0.025, gain: gain * 0.25, mode: 'high', seed: 21, decay: 60, wrap: true });
}

function addSnare(buf: Float32Array, start: number, gain: number, seed: number): void {
  addNoise(buf, { start, dur: 0.11, gain, mode: 'high', seed, decay: 26, wrap: true });
  addTone(buf, { wave: 'triangle', freq: 190, freqEnd: 150, start, dur: 0.07, gain: gain * 0.5, decay: 26, wrap: true });
}

function addHat(buf: Float32Array, start: number, gain: number, seed: number, dur = 0.035): void {
  addNoise(buf, { start, dur, gain, mode: 'high', seed, decay: 55, wrap: true });
}

function leadPattern(bar: number, notes: [number, number, number, number]): Array<[number, number, number]> {
  const patterns: Record<number, Array<[number, number, number]>> = {
    0: [[0, 1, 0.75], [0.75, 2, 0.25], [1, 3, 0.75], [2, 2, 0.5], [2.5, 1, 0.5], [3, 2, 0.75]],
    1: [[0, 3, 0.5], [0.5, 2, 0.5], [1, 1, 0.75], [2, 2, 0.5], [2.5, 3, 1]],
    2: [[0, 0, 0.5], [0.5, 1, 0.5], [1, 2, 0.5], [1.5, 3, 0.5], [2, 2, 0.75], [2.75, 1, 0.25], [3, 2, 0.75]],
    3: [[0, 3, 0.75], [0.75, 2, 0.25], [1, 1, 0.5], [1.5, 0, 0.5], [2, 1, 0.5], [2.5, 2, 0.5], [3, 3, 0.75]],
    4: [[0, 1, 0.75], [0.75, 2, 0.25], [1, 3, 0.75], [2, 2, 0.5], [2.5, 1, 0.5], [3, 2, 0.75]],
    5: [[0, 3, 0.5], [0.5, 2, 0.5], [1, 1, 0.75], [2, 2, 0.5], [2.5, 3, 1]],
    6: [[0, 0, 0.5], [0.5, 1, 0.5], [1, 2, 0.5], [1.5, 3, 0.5], [2, 2, 0.75], [2.75, 1, 0.25], [3, 2, 0.75]],
    7: [[0, 3, 0.5], [0.5, 2, 0.5], [1, 1, 1], [2, 0, 0.75], [2.75, 1, 0.25], [3, 2, 0.5], [3.5, 1, 0.5]],
  };
  return patterns[bar].map(([beat, idx, len]) => [beat, notes[idx], len]);
}

function buildMusicBase(): AudioClip {
  const buf = makeBuffer(MUSIC_SAMPLES);
  for (let bar = 0; bar < PROGRESSION.length; bar++) {
    const chord = CHORDS[PROGRESSION[bar]];
    const barStart = bar * BAR;

    // Warm pad triad + soft sub octave.
    for (const note of chord.pad) {
      addTone(buf, {
        wave: 'triangle',
        freq: midi(note),
        start: barStart,
        dur: BAR * 1.04,
        gain: 0.085,
        attack: 0.35,
        release: 0.6,
        wrap: true,
      });
      addTone(buf, {
        wave: 'sine',
        freq: midi(note - 12),
        start: barStart,
        dur: BAR * 1.04,
        gain: 0.04,
        attack: 0.45,
        release: 0.65,
        wrap: true,
      });
    }

    // Bouncing triangle bass in eighths.
    const bassPattern = [0, 0, 12, 0, 0, 7, 12, 7];
    for (let i = 0; i < 8; i++) {
      const start = barStart + i * EIGHTH;
      const note = chord.bass + bassPattern[i];
      addTone(buf, {
        wave: 'triangle',
        freq: midi(note),
        start,
        dur: EIGHTH * 0.82,
        gain: 0.3,
        attack: 0.008,
        release: 0.05,
        decay: 3.2,
        wrap: true,
      });
      addTone(buf, {
        wave: 'sine',
        freq: midi(note - 12),
        start,
        dur: EIGHTH * 0.75,
        gain: 0.16,
        attack: 0.01,
        release: 0.05,
        decay: 4.5,
        wrap: true,
      });
    }

    // Sparse chiptune lead with two wrapped echo taps.
    for (const [beat, note, len] of leadPattern(bar, chord.arp)) {
      const start = barStart + beat * MUSIC_BEAT_SECONDS;
      const dur = len * MUSIC_BEAT_SECONDS * 0.82;
      for (let tap = 0; tap < 3; tap++) {
        addTone(buf, {
          wave: tap === 0 ? 'pulse' : 'triangle',
          freq: midi(note),
          start: start + tap * EIGHTH * 1.5,
          dur: dur + tap * 0.05,
          gain: [0.15, 0.055, 0.025][tap],
          attack: 0.012,
          release: 0.06,
          decay: tap === 0 ? 4.5 : 7,
          duty: 0.25,
          vibratoHz: 5.2,
          vibratoCents: 6,
          wrap: true,
        });
      }
    }

    // Soft drums: kick on 1/3, snare on 2/4, 8th hats + offbeat shaker.
    addKick(buf, barStart, 0.44);
    addKick(buf, barStart + 2 * MUSIC_BEAT_SECONDS, 0.38);
    if (bar % 2 === 1) {
      addKick(buf, barStart + 2.5 * MUSIC_BEAT_SECONDS, 0.24);
    }
    addSnare(buf, barStart + 1 * MUSIC_BEAT_SECONDS, 0.22, 40 + bar);
    addSnare(buf, barStart + 3 * MUSIC_BEAT_SECONDS, 0.22, 60 + bar);
    for (let i = 0; i < 8; i++) {
      addHat(buf, barStart + i * EIGHTH, i % 2 === 0 ? 0.075 : 0.05, 80 + bar * 8 + i, 0.028);
      addHat(buf, barStart + i * EIGHTH + SIXTEENTH * 3, 0.035, 300 + bar * 8 + i, 0.02);
    }
    // Twinkle bell every two bars.
    if (bar % 2 === 1) {
      const bellStart = barStart + 3.5 * MUSIC_BEAT_SECONDS;
      addTone(buf, { wave: 'sine', freq: midi(chord.arp[3] + 12), start: bellStart, dur: 0.45, gain: 0.07, decay: 9, wrap: true });
      addTone(buf, { wave: 'triangle', freq: midi(chord.arp[2] + 12), start: bellStart + 0.12, dur: 0.35, gain: 0.045, decay: 11, wrap: true });
    }
  }
  normalize(buf, 0.72);
  return clip('music-base', buf);
}

function buildMusicTension(): AudioClip {
  const buf = makeBuffer(MUSIC_SAMPLES);
  for (let bar = 0; bar < PROGRESSION.length; bar++) {
    const chord = CHORDS[PROGRESSION[bar]];
    const barStart = bar * BAR;

    // Urgent 16th-note arpeggio.
    const arpPattern = [0, 1, 2, 3, 2, 1, 2, 3, 0, 2, 1, 3, 2, 3, 1, 2];
    for (let i = 0; i < 16; i++) {
      const note = chord.arp[arpPattern[i]] + (i % 8 >= 4 ? 12 : 0);
      addTone(buf, {
        wave: 'pulse',
        freq: midi(note),
        start: barStart + i * SIXTEENTH,
        dur: SIXTEENTH * 0.86,
        gain: i % 4 === 0 ? 0.16 : 0.11,
        attack: 0.004,
        release: 0.02,
        decay: 7,
        duty: 0.22,
        wrap: true,
      });
    }

    // Driving octave bass in eighths (saw + sub).
    const bassPattern = [0, 12, 0, 12, 7, 12, 0, 12];
    for (let i = 0; i < 8; i++) {
      const note = chord.bass + bassPattern[i];
      addTone(buf, {
        wave: 'saw',
        freq: midi(note),
        start: barStart + i * EIGHTH,
        dur: EIGHTH * 0.72,
        gain: 0.2,
        attack: 0.005,
        release: 0.04,
        decay: 6,
        wrap: true,
      });
      addTone(buf, {
        wave: 'square',
        freq: midi(note - 12),
        start: barStart + i * EIGHTH,
        dur: EIGHTH * 0.66,
        gain: 0.1,
        attack: 0.006,
        release: 0.04,
        decay: 8,
        wrap: true,
      });
    }

    // High sustained tension fifth with slow tremolo.
    addTone(buf, {
      wave: 'triangle',
      freq: midi(chord.arp[1] + 12),
      start: barStart,
      dur: BAR,
      gain: 0.05,
      attack: 0.25,
      release: 0.35,
      vibratoHz: 6,
      vibratoCents: 8,
      wrap: true,
    });
    addTone(buf, {
      wave: 'sine',
      freq: midi(chord.arp[3] + 12),
      start: barStart,
      dur: BAR,
      gain: 0.035,
      attack: 0.3,
      release: 0.35,
      vibratoHz: 6.5,
      vibratoCents: 10,
      wrap: true,
    });

    // Four-on-the-floor kick, snare 2/4 and 16th hats.
    for (let beat = 0; beat < 4; beat++) {
      addKick(buf, barStart + beat * MUSIC_BEAT_SECONDS, beat === 0 ? 0.42 : 0.36);
      addHat(buf, barStart + beat * MUSIC_BEAT_SECONDS, 0.07, 500 + bar * 4 + beat, 0.03);
    }
    addSnare(buf, barStart + 1 * MUSIC_BEAT_SECONDS, 0.3, 700 + bar);
    addSnare(buf, barStart + 3 * MUSIC_BEAT_SECONDS, 0.3, 800 + bar);
    addSnare(buf, barStart + 3.5 * MUSIC_BEAT_SECONDS, 0.14, 900 + bar);
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0) {
        continue;
      }
      addHat(buf, barStart + i * SIXTEENTH, i % 2 === 0 ? 0.05 : 0.032, 1000 + bar * 16 + i, 0.02);
    }
  }
  normalize(buf, 0.68);
  return clip('music-tension', buf);
}

/** Synthesizes the complete audio catalog (SFX + both music layers). */
export function buildAudioCatalog(): AudioClip[] {
  return [...buildSfx(), buildMusicBase(), buildMusicTension()];
}
