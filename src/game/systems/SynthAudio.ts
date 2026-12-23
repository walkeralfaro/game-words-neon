/**
 * Procedural audio synthesis (D-007/D-016/D-037): every SFX, both per-world
 * adaptive level themes and the four room loops are generated as 16-bit mono
 * PCM WAV at boot, so the game still ships with zero external asset files.
 * Pure TypeScript (no Phaser/DOM imports) so the exact same catalog can be
 * checked from Node.
 */

export const AUDIO_SAMPLE_RATE = 22050;
/** Calm room loops are low-pass in nature; 11 kHz halves boot synthesis cost. */
export const ROOM_MUSIC_SAMPLE_RATE = 11025;
export const MUSIC_BPM = 112;
export const MUSIC_BEATS = 32;
export const MUSIC_BEAT_SECONDS = 60 / MUSIC_BPM;
export const MUSIC_LOOP_SECONDS = MUSIC_BEATS * MUSIC_BEAT_SECONDS;
const MUSIC_SAMPLES = Math.round(MUSIC_LOOP_SECONDS * AUDIO_SAMPLE_RATE);
/** Per-world adaptive level themes (world 2 keeps the legacy 112 BPM city loop). */
export const WORLD1_LEVEL_BPM = 132;
export const WORLD1_LEVEL_BEATS = 32;
export const WORLD3_LEVEL_BPM = 96;
export const WORLD3_LEVEL_BEATS = 24;
const WORLD1_LEVEL_SAMPLES = Math.round(WORLD1_LEVEL_BEATS * (60 / WORLD1_LEVEL_BPM) * AUDIO_SAMPLE_RATE);
const WORLD3_LEVEL_SAMPLES = Math.round(WORLD3_LEVEL_BEATS * (60 / WORLD3_LEVEL_BPM) * AUDIO_SAMPLE_RATE);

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

export const LEVEL_MUSIC_KEYS = [
  'music-base',
  'music-tension',
  'music-level-world1-base',
  'music-level-world1-tension',
  'music-level-world3-base',
  'music-level-world3-tension',
] as const;

export const ROOM_MUSIC_KEYS = [
  'music-room-hall',
  'music-room-world1',
  'music-room-world2',
  'music-room-world3',
] as const;

export const MUSIC_KEYS = [...LEVEL_MUSIC_KEYS, ...ROOM_MUSIC_KEYS] as const;

export type SfxKey = (typeof SFX_KEYS)[number];
export type LevelMusicKey = (typeof LEVEL_MUSIC_KEYS)[number];
export type RoomMusicKey = (typeof ROOM_MUSIC_KEYS)[number];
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
  sampleRate?: number;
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
  sampleRate?: number;
}

function midi(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

function makeBuffer(samples: number): Float32Array {
  return new Float32Array(samples);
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
  const sr = opts.sampleRate ?? AUDIO_SAMPLE_RATE;
  const start = opts.start;
  const dur = opts.dur;
  const from = opts.freq;
  const to = opts.freqEnd ?? opts.freq;
  const attack = opts.attack ?? 0.004;
  const release = opts.release ?? 0.02;
  const decay = opts.decay ?? 0;
  const duty = opts.duty ?? 0.25;
  const wave = opts.wave;
  const gain = opts.gain;
  const wrap = opts.wrap ?? false;
  const vibHz = opts.vibratoHz ?? 0;
  const vibCents = opts.vibratoCents ?? 0;
  // 2^(x) for tiny cent ratios is linear enough and avoids a Math.pow per sample.
  const vibRadiansPerSec = TAU * vibHz;
  const vibDepth = (vibCents / 1200) * Math.LN2;
  const sweep = to - from;
  const invDur = dur > 0 ? 1 / dur : 0;
  const first = Math.floor(start * sr);
  const last = Math.ceil((start + dur) * sr);
  const len = buf.length;
  const releaseStart = dur - release;
  let phase = 0;
  for (let i = first; i <= last; i++) {
    const t = i / sr - start;
    if (t < 0 || t > dur) {
      continue;
    }
    let freq = from + sweep * (t * invDur);
    if (vibHz !== 0 && vibCents !== 0) {
      freq *= 1 + Math.sin(t * vibRadiansPerSec) * vibDepth;
    }
    // Integrate frequency so sweeps stay phase-continuous.
    phase += freq / sr;
    let env = attack > 0 && t < attack ? t / attack : 1;
    if (release > 0 && t > releaseStart) {
      env *= Math.max(0, (dur - t) / release);
    }
    if (decay > 0) {
      env *= Math.exp(-t * decay);
    }
    const p = phase - Math.floor(phase);
    let sample: number;
    switch (wave) {
      case 'sine':
        sample = Math.sin(phase * TAU);
        break;
      case 'triangle':
        sample = 1 - 4 * Math.abs(p - 0.5);
        break;
      case 'square':
        sample = p < 0.5 ? 1 : -1;
        break;
      case 'pulse':
        sample = p < duty ? 1 : -1;
        break;
      case 'saw':
        sample = p * 2 - 1;
        break;
    }
    const value = sample * gain * env;
    if (wrap) {
      buf[((i % len) + len) % len] += value;
    } else if (i >= 0 && i < len) {
      buf[i] += value;
    }
  }
}

function addNoise(buf: Float32Array, opts: NoiseOptions): void {
  const sr = opts.sampleRate ?? AUDIO_SAMPLE_RATE;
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

function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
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

function clip(key: AudioKey, samples: Float32Array, sampleRate = AUDIO_SAMPLE_RATE): AudioClip {
  const s = stats(samples);
  return {
    key,
    wav: encodeWav(samples, sampleRate),
    sampleRate,
    bits: 16,
    channels: 1,
    durationSec: samples.length / sampleRate,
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

// ---------------------------------------------------------------------------
// Per-world adaptive level music. Each world gets its own phase-locked
// base + tension pair: World 1 (bright D-major garden, 132 BPM), World 2
// (legacy A-minor city loop above at 112 BPM) and World 3 (deep E-minor
// galaxy, 96 BPM, 6 bars). The tension layer fades in with the same mix rules.
// ---------------------------------------------------------------------------
interface LevelChord {
  bass: number;
  pad: number[];
  arp: [number, number, number, number];
}

const W1_BEAT = 60 / WORLD1_LEVEL_BPM;
const W1_BAR = W1_BEAT * 4;
const W1_EIGHTH = W1_BEAT / 2;
const W1_SIXTEENTH = W1_BEAT / 4;

const W1_CHORDS: Record<'D' | 'Bm' | 'G' | 'A', LevelChord> = {
  D: { bass: 38, pad: [54, 57, 62], arp: [62, 66, 69, 74] },
  Bm: { bass: 35, pad: [54, 57, 59], arp: [59, 62, 66, 71] },
  G: { bass: 43, pad: [55, 59, 62], arp: [55, 59, 62, 67] },
  A: { bass: 45, pad: [52, 57, 61], arp: [57, 61, 64, 69] },
};

const W1_PROGRESSION: Array<'D' | 'Bm' | 'G' | 'A'> = ['D', 'D', 'Bm', 'G', 'D', 'A', 'Bm', 'G'];

function buildLevelWorld1Base(): AudioClip {
  const buf = makeBuffer(WORLD1_LEVEL_SAMPLES);
  const marimbaIdx = [0, 1, 2, 1, 3, 2, 1, 2];
  const bassPattern = [0, 0, 7, 0, 0, 7, 12, 7];
  for (let bar = 0; bar < W1_PROGRESSION.length; bar++) {
    const chord = W1_CHORDS[W1_PROGRESSION[bar]];
    const barStart = bar * W1_BAR;

    // Warm sunlit pad with soft sub.
    for (const note of chord.pad) {
      addTone(buf, {
        wave: 'triangle',
        freq: midi(note),
        start: barStart,
        dur: W1_BAR * 0.98,
        gain: 0.065,
        attack: 0.18,
        release: 0.4,
        decay: 0.45,
        vibratoHz: 0.2,
        vibratoCents: 2,
        wrap: true,
      });
    }
    addTone(buf, {
      wave: 'sine',
      freq: midi(chord.bass - 12),
      start: barStart,
      dur: W1_BAR * 0.96,
      gain: 0.035,
      attack: 0.25,
      release: 0.45,
      wrap: true,
    });

    // Bouncy triangle bass in eighths.
    for (let i = 0; i < 8; i++) {
      const note = chord.bass + bassPattern[i];
      addTone(buf, {
        wave: 'triangle',
        freq: midi(note),
        start: barStart + i * W1_EIGHTH,
        dur: W1_EIGHTH * 0.8,
        gain: 0.23,
        attack: 0.008,
        release: 0.06,
        decay: 3.8,
        wrap: true,
      });
      addTone(buf, {
        wave: 'sine',
        freq: midi(note - 12),
        start: barStart + i * W1_EIGHTH,
        dur: W1_EIGHTH * 0.72,
        gain: 0.11,
        attack: 0.01,
        release: 0.06,
        decay: 4.5,
        wrap: true,
      });
    }

    // Bright marimba arpeggio.
    for (let i = 0; i < 8; i++) {
      const note = chord.arp[marimbaIdx[i]] + (bar % 2 === 1 && i === 4 ? 12 : 0);
      addTone(buf, {
        wave: 'triangle',
        freq: midi(note),
        start: barStart + i * W1_EIGHTH,
        dur: W1_EIGHTH * 0.85,
        gain: 0.16,
        attack: 0.004,
        release: 0.07,
        decay: 6,
        wrap: true,
      });
      addTone(buf, {
        wave: 'sine',
        freq: midi(note + 12),
        start: barStart + i * W1_EIGHTH,
        dur: W1_EIGHTH * 0.7,
        gain: 0.04,
        attack: 0.004,
        release: 0.05,
        decay: 8,
        wrap: true,
      });
    }

    // Cheerful pulse lead on alternate bars with a soft echo.
    if (bar % 2 === 1) {
      const phrase: Array<[number, number, number]> = [
        [0, 2, 1.25],
        [1.25, 3, 0.75],
        [2, 1, 1.0],
        [3, 2, 0.8],
      ];
      for (const [beat, idx, len] of phrase) {
        for (let tap = 0; tap < 2; tap++) {
          addTone(buf, {
            wave: tap === 0 ? 'pulse' : 'triangle',
            freq: midi(chord.arp[idx] + 12),
            start: barStart + beat * W1_BEAT + tap * W1_EIGHTH,
            dur: len * W1_BEAT * 0.72,
            gain: tap === 0 ? 0.095 : 0.035,
            attack: 0.01,
            release: 0.06,
            decay: tap === 0 ? 5.5 : 7,
            duty: 0.28,
            vibratoHz: 5.4,
            vibratoCents: 5,
            wrap: true,
          });
        }
      }
    }

    // Playful light percussion.
    addKick(buf, barStart, 0.34);
    addKick(buf, barStart + 2 * W1_BEAT, 0.3);
    if (bar % 2 === 1) {
      addKick(buf, barStart + 2.5 * W1_BEAT, 0.16);
    }
    addSnare(buf, barStart + 1 * W1_BEAT, 0.17, 140 + bar);
    addSnare(buf, barStart + 3 * W1_BEAT, 0.17, 170 + bar);
    for (let i = 0; i < 8; i++) {
      addHat(buf, barStart + i * W1_EIGHTH, i % 2 === 0 ? 0.052 : 0.036, 1200 + bar * 8 + i, 0.026);
      addTone(buf, {
        wave: 'triangle',
        freq: 990,
        start: barStart + i * W1_EIGHTH + W1_SIXTEENTH * 2,
        dur: 0.035,
        gain: 0.032,
        attack: 0.002,
        release: 0.02,
        decay: 28,
        wrap: true,
      });
    }
    if (bar % 2 === 1) {
      addTone(buf, {
        wave: 'sine',
        freq: midi(chord.arp[3] + 24),
        start: barStart + 3.5 * W1_BEAT,
        dur: 0.35,
        gain: 0.05,
        attack: 0.004,
        release: 0.2,
        decay: 11,
        wrap: true,
      });
    }
  }
  normalize(buf, 0.7);
  return clip('music-level-world1-base', buf);
}

function buildLevelWorld1Tension(): AudioClip {
  const buf = makeBuffer(WORLD1_LEVEL_SAMPLES);
  const arpPattern = [0, 1, 2, 3, 2, 1, 2, 3, 0, 2, 1, 3, 2, 3, 1, 2];
  const bassPattern = [0, 12, 7, 12, 0, 7, 12, 7];
  for (let bar = 0; bar < W1_PROGRESSION.length; bar++) {
    const chord = W1_CHORDS[W1_PROGRESSION[bar]];
    const barStart = bar * W1_BAR;

    // Busy 16th marimba/pulse chase.
    for (let i = 0; i < 16; i++) {
      const note = chord.arp[arpPattern[i]] + (i % 8 >= 4 ? 12 : 0);
      addTone(buf, {
        wave: i % 4 === 0 ? 'pulse' : 'triangle',
        freq: midi(note),
        start: barStart + i * W1_SIXTEENTH,
        dur: W1_SIXTEENTH * 0.8,
        gain: i % 4 === 0 ? 0.13 : 0.085,
        attack: 0.005,
        release: 0.03,
        decay: 8,
        duty: 0.25,
        wrap: true,
      });
    }

    // Driving bass in eighths (saw + sub square).
    for (let i = 0; i < 8; i++) {
      const note = chord.bass + bassPattern[i];
      addTone(buf, {
        wave: 'saw',
        freq: midi(note),
        start: barStart + i * W1_EIGHTH,
        dur: W1_EIGHTH * 0.68,
        gain: 0.17,
        attack: 0.006,
        release: 0.04,
        decay: 6.5,
        wrap: true,
      });
      addTone(buf, {
        wave: 'square',
        freq: midi(note - 12),
        start: barStart + i * W1_EIGHTH,
        dur: W1_EIGHTH * 0.62,
        gain: 0.085,
        attack: 0.006,
        release: 0.04,
        decay: 8,
        wrap: true,
      });
    }

    // Bright sustained fifth.
    addTone(buf, {
      wave: 'triangle',
      freq: midi(chord.arp[1] + 12),
      start: barStart,
      dur: W1_BAR * 0.98,
      gain: 0.042,
      attack: 0.18,
      release: 0.3,
      vibratoHz: 6,
      vibratoCents: 8,
      wrap: true,
    });

    // Tighter percussion.
    for (let beat = 0; beat < 4; beat++) {
      addKick(buf, barStart + beat * W1_BEAT, beat === 0 ? 0.38 : 0.32);
    }
    addSnare(buf, barStart + 1 * W1_BEAT, 0.24, 1400 + bar);
    addSnare(buf, barStart + 3 * W1_BEAT, 0.24, 1500 + bar);
    addSnare(buf, barStart + 3.5 * W1_BEAT, 0.11, 1600 + bar);
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0) {
        continue;
      }
      addHat(buf, barStart + i * W1_SIXTEENTH, i % 2 === 0 ? 0.045 : 0.03, 1800 + bar * 16 + i, 0.02);
    }
  }
  normalize(buf, 0.66);
  return clip('music-level-world1-tension', buf);
}

const W3_BEAT = 60 / WORLD3_LEVEL_BPM;
const W3_BAR = W3_BEAT * 4;
const W3_EIGHTH = W3_BEAT / 2;
const W3_SIXTEENTH = W3_BEAT / 4;

const W3_CHORDS: Record<'Em' | 'C' | 'D' | 'Bm' | 'Am' | 'B7', LevelChord> = {
  Em: { bass: 40, pad: [52, 55, 59, 64], arp: [64, 67, 71, 76] },
  C: { bass: 36, pad: [48, 52, 55, 59], arp: [60, 64, 67, 71] },
  D: { bass: 38, pad: [50, 54, 57, 62], arp: [62, 66, 69, 74] },
  Bm: { bass: 35, pad: [47, 50, 54, 59], arp: [59, 62, 66, 71] },
  Am: { bass: 45, pad: [57, 60, 64, 67], arp: [69, 72, 76, 79] },
  B7: { bass: 35, pad: [54, 57, 59, 63], arp: [59, 63, 66, 71] },
};

const W3_PROGRESSION: Array<'Em' | 'C' | 'D' | 'Bm' | 'Am' | 'B7'> = ['Em', 'C', 'D', 'Bm', 'Am', 'B7'];

function buildLevelWorld3Base(): AudioClip {
  const buf = makeBuffer(WORLD3_LEVEL_SAMPLES);
  const glassPattern = [0, 2, 1, 3, 3, 1, 2, 0];
  for (let bar = 0; bar < W3_PROGRESSION.length; bar++) {
    const chord = W3_CHORDS[W3_PROGRESSION[bar]];
    const barStart = bar * W3_BAR;

    // Deep drone: root octave + fifth with slow envelopes.
    addTone(buf, {
      wave: 'sine',
      freq: midi(chord.bass - 12),
      start: barStart,
      dur: W3_BAR * 1.02,
      gain: 0.13,
      attack: 0.45,
      release: 0.65,
      vibratoHz: 0.18,
      vibratoCents: 4,
      wrap: true,
    });
    addTone(buf, {
      wave: 'sine',
      freq: midi(chord.bass),
      start: barStart,
      dur: W3_BAR * 1.0,
      gain: 0.075,
      attack: 0.4,
      release: 0.6,
      vibratoHz: 0.16,
      vibratoCents: 3,
      wrap: true,
    });
    addTone(buf, {
      wave: 'sine',
      freq: midi(chord.bass + 7),
      start: barStart,
      dur: W3_BAR * 0.98,
      gain: 0.032,
      attack: 0.5,
      release: 0.65,
      wrap: true,
    });

    // Wide ethereal pad with a glassy upper octave.
    for (const note of chord.pad) {
      addTone(buf, {
        wave: 'sine',
        freq: midi(note),
        start: barStart,
        dur: W3_BAR * 0.98,
        gain: 0.052,
        attack: 0.42,
        release: 0.62,
        vibratoHz: 0.22,
        vibratoCents: 4,
        wrap: true,
      });
      addTone(buf, {
        wave: 'triangle',
        freq: midi(note + 12),
        start: barStart,
        dur: W3_BAR * 0.94,
        gain: 0.017,
        attack: 0.5,
        release: 0.65,
        wrap: true,
      });
    }

    // Glassy eighth-note arpeggio with sparse echo.
    for (let i = 0; i < 8; i++) {
      const note = chord.arp[glassPattern[i]] + 12;
      addTone(buf, {
        wave: 'triangle',
        freq: midi(note),
        start: barStart + i * W3_EIGHTH,
        dur: W3_EIGHTH * 0.9,
        gain: 0.09,
        attack: 0.006,
        release: 0.12,
        decay: 4.5,
        wrap: true,
      });
      addTone(buf, {
        wave: 'sine',
        freq: midi(note),
        start: barStart + i * W3_EIGHTH + W3_EIGHTH * 1.5,
        dur: W3_EIGHTH * 0.8,
        gain: 0.028,
        attack: 0.01,
        release: 0.15,
        decay: 6,
        wrap: true,
      });
    }

    // Soft sub pulses.
    addTone(buf, {
      wave: 'sine',
      freq: midi(chord.bass),
      start: barStart,
      dur: W3_BEAT * 1.25,
      gain: 0.17,
      attack: 0.02,
      release: 0.18,
      decay: 1.8,
      wrap: true,
    });
    addTone(buf, {
      wave: 'triangle',
      freq: midi(chord.bass + 12),
      start: barStart + 2.5 * W3_BEAT,
      dur: W3_BEAT * 0.9,
      gain: 0.075,
      attack: 0.02,
      release: 0.15,
      decay: 3.2,
      wrap: true,
    });

    // Distant heartbeat percussion.
    addKick(buf, barStart, 0.24);
    addKick(buf, barStart + 2 * W3_BEAT, 0.21);
    for (const beat of [1, 3]) {
      addNoise(buf, {
        start: barStart + beat * W3_BEAT,
        dur: 0.12,
        gain: 0.055,
        mode: 'high',
        seed: 2600 + bar * 8 + beat,
        decay: 28,
        wrap: true,
      });
    }
    for (const off of [0.5, 1.5, 2.5, 3.5]) {
      addHat(buf, barStart + off * W3_BEAT, 0.024, 2900 + bar * 8 + Math.round(off * 2), 0.03);
    }
    if (bar % 2 === 1) {
      addTone(buf, {
        wave: 'sine',
        freq: midi(chord.arp[3] + 24),
        start: barStart + 3.5 * W3_BEAT,
        dur: 0.45,
        gain: 0.045,
        attack: 0.01,
        release: 0.25,
        decay: 9,
        wrap: true,
      });
    }
  }
  normalize(buf, 0.68);
  return clip('music-level-world3-base', buf);
}

function buildLevelWorld3Tension(): AudioClip {
  const buf = makeBuffer(WORLD3_LEVEL_SAMPLES);
  const arpPattern = [0, 1, 2, 3, 2, 1, 2, 3, 0, 2, 1, 3, 2, 3, 1, 2];
  const bassPattern = [0, 12, 0, 7, 12, 0, 7, 12];
  for (let bar = 0; bar < W3_PROGRESSION.length; bar++) {
    const chord = W3_CHORDS[W3_PROGRESSION[bar]];
    const barStart = bar * W3_BAR;

    // Urgent dark 16th pulse arpeggio.
    for (let i = 0; i < 16; i++) {
      const note = chord.arp[arpPattern[i]] + 12 + (i % 8 >= 4 ? 12 : 0);
      addTone(buf, {
        wave: 'pulse',
        freq: midi(note),
        start: barStart + i * W3_SIXTEENTH,
        dur: W3_SIXTEENTH * 0.82,
        gain: i % 4 === 0 ? 0.115 : 0.075,
        attack: 0.004,
        release: 0.025,
        decay: 8.5,
        duty: 0.2,
        wrap: true,
      });
    }

    // Saw/square bass drive in eighths.
    for (let i = 0; i < 8; i++) {
      const note = chord.bass + bassPattern[i];
      addTone(buf, {
        wave: 'saw',
        freq: midi(note),
        start: barStart + i * W3_EIGHTH,
        dur: W3_EIGHTH * 0.72,
        gain: 0.18,
        attack: 0.006,
        release: 0.04,
        decay: 6,
        wrap: true,
      });
      addTone(buf, {
        wave: 'square',
        freq: midi(note - 12),
        start: barStart + i * W3_EIGHTH,
        dur: W3_EIGHTH * 0.65,
        gain: 0.09,
        attack: 0.006,
        release: 0.04,
        decay: 8,
        wrap: true,
      });
    }

    // High tension fifth with slow tremolo.
    addTone(buf, {
      wave: 'triangle',
      freq: midi(chord.arp[1] + 12),
      start: barStart,
      dur: W3_BAR * 0.98,
      gain: 0.048,
      attack: 0.2,
      release: 0.3,
      vibratoHz: 6,
      vibratoCents: 9,
      wrap: true,
    });
    addTone(buf, {
      wave: 'sine',
      freq: midi(chord.arp[3] + 12),
      start: barStart,
      dur: W3_BAR * 0.96,
      gain: 0.03,
      attack: 0.25,
      release: 0.32,
      vibratoHz: 6.5,
      vibratoCents: 11,
      wrap: true,
    });

    // Driving space percussion.
    for (let beat = 0; beat < 4; beat++) {
      addKick(buf, barStart + beat * W3_BEAT, beat === 0 ? 0.35 : 0.3);
    }
    addSnare(buf, barStart + 1 * W3_BEAT, 0.25, 3100 + bar);
    addSnare(buf, barStart + 3 * W3_BEAT, 0.25, 3200 + bar);
    addSnare(buf, barStart + 3.5 * W3_BEAT, 0.12, 3300 + bar);
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0) {
        continue;
      }
      addHat(buf, barStart + i * W3_SIXTEENTH, i % 2 === 0 ? 0.04 : 0.026, 3400 + bar * 16 + i, 0.02);
    }
    addNoise(buf, {
      start: barStart,
      dur: W3_BAR,
      gain: 0.018,
      mode: 'low',
      seed: 3700 + bar,
      decay: 0.6,
      wrap: true,
    });
  }
  normalize(buf, 0.66);
  return clip('music-level-world3-tension', buf);
}

// ---------------------------------------------------------------------------
// Room music: four calm, seamless loops for the selection rooms.
// Each track has its own tempo, key and palette; no harsh percussion, long
// soft attacks/releases and wrapped echoes/tails so the loop point is smooth.
// ---------------------------------------------------------------------------
const ROOM_BARS = 4;
const ROOM_SR = ROOM_MUSIC_SAMPLE_RATE;

interface RoomChord {
  bass: number;
  pad: number[];
}

function roomBarSeconds(bpm: number): number {
  return (60 / bpm) * 4;
}

function roomLoopSamples(bpm: number): number {
  return Math.round(ROOM_BARS * roomBarSeconds(bpm) * ROOM_SR);
}

function addRoomPad(
  buf: Float32Array,
  note: number,
  start: number,
  dur: number,
  gain: number,
  wave: Wave,
  attack: number,
  release: number,
  vibratoCents = 3,
): void {
  addTone(buf, {
    wave,
    freq: midi(note),
    start,
    dur,
    gain,
    attack,
    release,
    vibratoHz: 0.16,
    vibratoCents,
    wrap: true,
    sampleRate: ROOM_SR,
  });
}

function addRoomBass(buf: Float32Array, note: number, start: number, dur: number, gain: number): void {
  addTone(buf, {
    wave: 'sine',
    freq: midi(note),
    start,
    dur,
    gain,
    attack: 0.22,
    release: 0.5,
    decay: 1.1,
    wrap: true,
    sampleRate: ROOM_SR,
  });
  addTone(buf, {
    wave: 'triangle',
    freq: midi(note),
    start,
    dur: dur * 0.82,
    gain: gain * 0.34,
    attack: 0.18,
    release: 0.45,
    decay: 1.8,
    wrap: true,
    sampleRate: ROOM_SR,
  });
}

interface RoomPluckOptions {
  taps?: number;
  tapSpacing?: number;
  gain?: number;
  decay?: number;
  wave?: Wave;
  shimmer?: number;
}

function addRoomPluck(
  buf: Float32Array,
  note: number,
  start: number,
  dur: number,
  options: RoomPluckOptions = {},
): void {
  const taps = options.taps ?? 3;
  const spacing = options.tapSpacing ?? 0.38;
  const gain = options.gain ?? 0.09;
  const decay = options.decay ?? 2.6;
  const wave = options.wave ?? 'sine';
  for (let tap = 0; tap < taps; tap++) {
    addTone(buf, {
      wave: tap === 0 ? wave : 'sine',
      freq: midi(note),
      start: start + tap * spacing,
      dur: dur + tap * 0.25,
      gain: gain * (tap === 0 ? 1 : tap === 1 ? 0.38 : 0.16),
      attack: 0.015,
      release: 0.2,
      decay: tap === 0 ? decay : decay + 1,
      vibratoHz: 4.4,
      vibratoCents: 3,
      wrap: true,
      sampleRate: ROOM_SR,
    });
  }
  if (options.shimmer) {
    addTone(buf, {
      wave: 'sine',
      freq: midi(note + 12),
      start,
      dur: dur * 0.8,
      gain: options.shimmer,
      attack: 0.01,
      release: 0.25,
      decay: decay + 0.8,
      wrap: true,
      sampleRate: ROOM_SR,
    });
  }
}

function roomNoise(buf: Float32Array, start: number, dur: number, gain: number, attack: number, release: number, seed: number): void {
  addNoise(buf, {
    start,
    dur,
    gain,
    attack,
    release,
    mode: 'low',
    seed,
    wrap: true,
    sampleRate: ROOM_SR,
  });
}

/** Salón de Palabras: neutral, warm F-major ambient pads with sparse bells. */
function buildRoomHall(): AudioClip {
  const bpm = 66;
  const beat = 60 / bpm;
  const bar = roomBarSeconds(bpm);
  const buf = makeBuffer(roomLoopSamples(bpm));
  const progression: RoomChord[] = [
    { bass: 41, pad: [57, 60, 64, 67] }, // Fmaj9
    { bass: 36, pad: [55, 59, 64, 67] }, // Cmaj7 add9
    { bass: 38, pad: [53, 57, 60, 64] }, // Dm9
    { bass: 34, pad: [53, 57, 62, 65] }, // Bbmaj7
  ];
  for (let b = 0; b < ROOM_BARS; b++) {
    const chord = progression[b];
    const start = b * bar;
    for (const note of chord.pad) {
      addRoomPad(buf, note, start, bar * 1.06, 0.065, 'sine', 1.0, 1.25, 3);
      addRoomPad(buf, note, start, bar * 1.06, 0.02, 'triangle', 1.3, 1.4, 2);
    }
    addRoomPad(buf, chord.bass, start, bar * 0.98, 0.15, 'sine', 0.42, 0.95, 2);
    addRoomPad(buf, chord.bass - 12, start, bar * 0.98, 0.075, 'sine', 0.6, 1.1, 2);
    addRoomPad(buf, chord.pad[3] + 12, start + beat * 2, beat * 3.0, 0.026, 'sine', 0.9, 1.4, 5);
  }

  // Sparse F-major pentatonic bell phrase (absolute beats, note, beats long).
  const motif: Array<[number, number, number]> = [
    [1.5, 72, 1.5], [3, 69, 2], [6, 77, 1.5], [7.5, 74, 2],
    [10, 72, 1.5], [11.5, 67, 2], [14, 69, 2.5],
  ];
  for (const [absBeat, note, lenBeats] of motif) {
    addRoomPluck(buf, note, absBeat * beat, lenBeats * beat * 0.9, {
      taps: 3,
      tapSpacing: beat * 1.5,
      gain: 0.11,
      decay: 2.2,
      shimmer: 0.028,
    });
  }
  // Airy low-noise swells across each half of the loop.
  roomNoise(buf, 0, bar * 2, 0.032, 1.6, 2.0, 1101);
  roomNoise(buf, bar * 2, bar * 2, 0.028, 1.8, 2.0, 1102);
  normalize(buf, 0.62);
  return clip('music-room-hall', buf, ROOM_SR);
}

/** Mundo 1 · Mi Jardín: warm C-major marimba/pentatonic melody and soft pads. */
function buildRoomWorld1(): AudioClip {
  const bpm = 72;
  const beat = 60 / bpm;
  const bar = roomBarSeconds(bpm);
  const buf = makeBuffer(roomLoopSamples(bpm));
  const progression: RoomChord[] = [
    { bass: 36, pad: [52, 55, 59, 62] }, // Cmaj9
    { bass: 43, pad: [55, 59, 62, 64] }, // G6
    { bass: 45, pad: [52, 55, 60, 64] }, // Am7
    { bass: 41, pad: [53, 57, 60, 64] }, // Fmaj7
  ];
  for (let b = 0; b < ROOM_BARS; b++) {
    const chord = progression[b];
    const start = b * bar;
    for (const note of chord.pad) {
      addRoomPad(buf, note, start, bar * 1.05, 0.06, 'triangle', 0.7, 1.0, 2.5);
      addRoomPad(buf, note - 12, start, bar * 1.05, 0.03, 'sine', 0.8, 1.1, 2);
    }
    // Gentle bass pulse on 1 and "and of 2".
    addRoomBass(buf, chord.bass, start, beat * 1.9, 0.16);
    addRoomBass(buf, chord.bass + (b % 2 === 0 ? 7 : 12), start + beat * 2.5, beat * 1.2, 0.11);
  }

  // Marimba-like C-major pentatonic phrase.
  const melody: Array<[number, number, number]> = [
    [0.5, 76, 1.0], [1.5, 79, 1.0], [2.5, 81, 1.4],
    [4.5, 79, 1.0], [5.5, 76, 1.4],
    [8.5, 74, 1.0], [9.5, 76, 1.0], [10.5, 72, 1.6],
    [12.5, 69, 1.0], [13.5, 72, 1.4],
  ];
  for (const [absBeat, note, lenBeats] of melody) {
    addRoomPluck(buf, note, absBeat * beat, lenBeats * beat, {
      taps: 2,
      tapSpacing: beat * 0.75,
      gain: 0.12,
      decay: 3.4,
      wave: 'triangle',
      shimmer: 0.022,
    });
  }
  // Tiny bird-like chirps once per two bars, kept quiet.
  for (const absBeat of [7.25, 15.25]) {
    addTone(buf, {
      wave: 'sine',
      freq: midi(88),
      freqEnd: midi(91),
      start: absBeat * beat,
      dur: 0.16,
      gain: 0.03,
      attack: 0.01,
      release: 0.06,
      decay: 8,
      wrap: true,
      sampleRate: ROOM_SR,
    });
    addTone(buf, {
      wave: 'sine',
      freq: midi(91),
      freqEnd: midi(88),
      start: absBeat * beat + 0.2,
      dur: 0.14,
      gain: 0.02,
      attack: 0.01,
      release: 0.06,
      decay: 9,
      wrap: true,
      sampleRate: ROOM_SR,
    });
  }
  roomNoise(buf, 0, bar * 2, 0.024, 1.4, 1.8, 1201);
  roomNoise(buf, bar * 2, bar * 2, 0.022, 1.6, 1.8, 1202);
  normalize(buf, 0.64);
  return clip('music-room-world1', buf, ROOM_SR);
}

/** Mundo 2 · Mi Ciudad: mellow lo-fi Rhodes chords, soft boom-bap and lead. */
function buildRoomWorld2(): AudioClip {
  const bpm = 74;
  const beat = 60 / bpm;
  const bar = roomBarSeconds(bpm);
  const buf = makeBuffer(roomLoopSamples(bpm));
  const progression: RoomChord[] = [
    { bass: 38, pad: [57, 60, 64, 65] }, // Dm9
    { bass: 34, pad: [57, 62, 65, 69] }, // Bbmaj7
    { bass: 43, pad: [58, 62, 65, 69] }, // Gm9
    { bass: 45, pad: [55, 60, 64, 69] }, // Am7
  ];
  const addRhodes = (notes: number[], start: number, dur: number, gain: number): void => {
    for (const note of notes) {
      addTone(buf, {
        wave: 'sine',
        freq: midi(note),
        start,
        dur,
        gain,
        attack: 0.018,
        release: 0.35,
        decay: 1.15,
        vibratoHz: 4.2,
        vibratoCents: 3,
        wrap: true,
        sampleRate: ROOM_SR,
      });
      addTone(buf, {
        wave: 'triangle',
        freq: midi(note),
        start,
        dur: dur * 0.9,
        gain: gain * 0.34,
        attack: 0.025,
        release: 0.3,
        decay: 1.8,
        wrap: true,
        sampleRate: ROOM_SR,
      });
    }
  };
  for (let b = 0; b < ROOM_BARS; b++) {
    const chord = progression[b];
    const start = b * bar;
    // Laid-back two-chord stab per bar.
    addRhodes(chord.pad, start, beat * 2.2, 0.064);
    addRhodes(chord.pad, start + beat * 2.5, beat * 1.25, 0.044);

    // Soft bass: root on 1, root/fifth pickup near beat 3.
    addRoomBass(buf, chord.bass, start, beat * 1.9, 0.17);
    addRoomBass(buf, chord.bass + (b % 2 === 0 ? 7 : 0), start + beat * 2.5, beat * 1.15, 0.12);

    // Very soft lo-fi thump + brushed backbeat + quiet offbeat hats.
    addTone(buf, { wave: 'sine', freq: 108, freqEnd: 48, start, dur: 0.16, gain: 0.13, attack: 0.004, release: 0.06, decay: 14, wrap: true, sampleRate: ROOM_SR });
    addTone(buf, { wave: 'sine', freq: 100, freqEnd: 46, start: start + beat * 2.5, dur: 0.14, gain: 0.09, attack: 0.004, release: 0.05, decay: 16, wrap: true, sampleRate: ROOM_SR });
    for (const backbeat of [1, 3]) {
      addNoise(buf, {
        start: start + backbeat * beat,
        dur: 0.11,
        gain: 0.032,
        attack: 0.015,
        release: 0.06,
        decay: 22,
        mode: 'low',
        seed: 2300 + b * 8 + backbeat,
        wrap: true,
        sampleRate: ROOM_SR,
      });
    }
    for (const off of [0.5, 1.5, 2.5, 3.5]) {
      addNoise(buf, {
        start: start + off * beat,
        dur: 0.03,
        gain: 0.014,
        attack: 0.004,
        release: 0.015,
        decay: 40,
        mode: 'high',
        seed: 2500 + b * 8 + Math.round(off * 2),
        wrap: true,
        sampleRate: ROOM_SR,
      });
    }
  }

  // Sparse D-minor pentatonic electric-piano lead with echoes.
  const lead: Array<[number, number, number]> = [
    [1.5, 79, 1.2], [3.25, 77, 1.0], [5.5, 74, 1.5], [7, 72, 1.2],
    [9.5, 81, 1.0], [11, 79, 1.4], [13.5, 77, 1.0], [15.25, 74, 1.6],
  ];
  for (const [absBeat, note, lenBeats] of lead) {
    addRoomPluck(buf, note, absBeat * beat, lenBeats * beat, {
      taps: 2,
      tapSpacing: beat * 0.75,
      gain: 0.08,
      decay: 2.3,
      wave: 'triangle',
    });
  }
  normalize(buf, 0.62);
  return clip('music-room-world2', buf, ROOM_SR);
}

/** Mundo 3 · Galaxia Peligrosa: slow ethereal E-minor drones, pads and chimes. */
function buildRoomWorld3(): AudioClip {
  const bpm = 60;
  const beat = 60 / bpm;
  const bar = roomBarSeconds(bpm);
  const buf = makeBuffer(roomLoopSamples(bpm));
  const progression: RoomChord[] = [
    { bass: 40, pad: [59, 62, 64, 67] }, // Em9 (open)
    { bass: 36, pad: [55, 59, 62, 64] }, // Cmaj9
    { bass: 33, pad: [57, 60, 64, 71] }, // Am9
    { bass: 35, pad: [54, 57, 62, 64] }, // Bm11
  ];
  for (let b = 0; b < ROOM_BARS; b++) {
    const chord = progression[b];
    const start = b * bar;
    // Deep drone: root, octave and open fifth with very slow envelopes.
    addRoomPad(buf, chord.bass - 12, start, bar * 1.08, 0.13, 'sine', 1.6, 2.0, 4);
    addRoomPad(buf, chord.bass, start, bar * 1.06, 0.075, 'sine', 1.5, 1.9, 3);
    addRoomPad(buf, chord.bass + 7, start, bar * 1.06, 0.032, 'sine', 1.7, 2.0, 5);
    for (const note of chord.pad) {
      addRoomPad(buf, note, start, bar * 1.06, 0.05, 'sine', 1.5, 1.9, 4);
      addRoomPad(buf, note + 12, start, bar * 1.05, 0.018, 'triangle', 1.7, 2.0, 3);
    }
  }

  // High E-minor pentatonic chimes drifting across the loop.
  const chimes: Array<[number, number, number]> = [
    [1, 76, 2], [3.5, 83, 1.8], [6, 88, 2], [9.5, 81, 1.8],
    [12, 86, 2], [15.5, 79, 1.8],
  ];
  for (const [absBeat, note, lenBeats] of chimes) {
    addRoomPluck(buf, note, absBeat * beat, lenBeats * beat, {
      taps: 3,
      tapSpacing: beat * 1.5,
      gain: 0.08,
      decay: 2.1,
      shimmer: 0.024,
    });
  }
  // Two tiny shooting-star glides.
  for (const absBeat of [7.5, 14.5]) {
    addTone(buf, {
      wave: 'sine',
      freq: midi(84),
      freqEnd: midi(91),
      start: absBeat * beat,
      dur: 0.55,
      gain: 0.03,
      attack: 0.04,
      release: 0.25,
      decay: 3.5,
      wrap: true,
      sampleRate: ROOM_SR,
    });
  }
  // Slow nebula-like low-noise sweeps.
  roomNoise(buf, 0, bar * 2, 0.032, 2.0, 2.2, 1301);
  roomNoise(buf, bar * 2, bar * 2, 0.028, 2.2, 2.2, 1302);
  normalize(buf, 0.58);
  return clip('music-room-world3', buf, ROOM_SR);
}

/** Synthesizes the complete audio catalog (SFX + level layers + room loops). */
export function buildAudioCatalog(): AudioClip[] {
  return [
    ...buildSfx(),
    buildMusicBase(),
    buildMusicTension(),
    buildLevelWorld1Base(),
    buildLevelWorld1Tension(),
    buildLevelWorld3Base(),
    buildLevelWorld3Tension(),
    buildRoomHall(),
    buildRoomWorld1(),
    buildRoomWorld2(),
    buildRoomWorld3(),
  ];
}
