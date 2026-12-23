import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  AUDIO_SAMPLE_RATE,
  LEVEL_MUSIC_KEYS,
  MUSIC_BEATS,
  MUSIC_BPM,
  MUSIC_KEYS,
  ROOM_MUSIC_KEYS,
  ROOM_MUSIC_SAMPLE_RATE,
  SFX_KEYS,
  WORLD1_LEVEL_BEATS,
  WORLD1_LEVEL_BPM,
  WORLD3_LEVEL_BEATS,
  WORLD3_LEVEL_BPM,
  buildAudioCatalog,
} from '../src/game/systems/SynthAudio.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
let checks = 0;
function check(condition, message) {
  assert.ok(condition, message);
  checks++;
}
function eq(actual, expected, message) {
  assert.deepEqual(actual, expected, message);
  checks++;
}
function near(actual, expected, eps, message) {
  assert.ok(Math.abs(actual - expected) <= eps, `${message} (got ${actual}, expected ${expected} ± ${eps})`);
  checks++;
}
function ascii(view, offset, length) {
  let out = '';
  for (let i = 0; i < length; i++) out += String.fromCharCode(view.getUint8(offset + i));
  return out;
}

// ---------------------------------------------------------------------------
// 1. Procedural catalog: keys, WAV headers, levels, loop seams.
// ---------------------------------------------------------------------------
const catalog = buildAudioCatalog();
const byKey = new Map(catalog.map((clip) => [clip.key, clip]));
eq(catalog.length, 30, 'catalog should have 30 clips');
eq(byKey.size, catalog.length, 'catalog keys should be unique');
eq(SFX_KEYS.length, 20, '20 SFX keys');
eq(SFX_KEYS.filter((key) => byKey.has(key)).length, 20, 'all SFX keys synthesized');
eq(LEVEL_MUSIC_KEYS.length, 6, '6 level layers (2 per world)');
eq(MUSIC_KEYS.length, 10, '6 level layers + 4 room loops');
eq(ROOM_MUSIC_KEYS.length, 4, '4 room loop keys');
eq(
  [...LEVEL_MUSIC_KEYS],
  [
    'music-base',
    'music-tension',
    'music-level-world1-base',
    'music-level-world1-tension',
    'music-level-world3-base',
    'music-level-world3-tension',
  ],
  'level music key order',
);
eq([...MUSIC_KEYS], [...LEVEL_MUSIC_KEYS, ...ROOM_MUSIC_KEYS], 'music key order');

const LEVEL_EXPECTED = {
  'music-base': { worldId: 'world2', bpm: MUSIC_BPM, beats: MUSIC_BEATS, samples: 378000 },
  'music-tension': { worldId: 'world2', bpm: MUSIC_BPM, beats: MUSIC_BEATS, samples: 378000 },
  'music-level-world1-base': {
    worldId: 'world1',
    bpm: WORLD1_LEVEL_BPM,
    beats: WORLD1_LEVEL_BEATS,
    samples: 320727,
  },
  'music-level-world1-tension': {
    worldId: 'world1',
    bpm: WORLD1_LEVEL_BPM,
    beats: WORLD1_LEVEL_BEATS,
    samples: 320727,
  },
  'music-level-world3-base': {
    worldId: 'world3',
    bpm: WORLD3_LEVEL_BPM,
    beats: WORLD3_LEVEL_BEATS,
    samples: 330750,
  },
  'music-level-world3-tension': {
    worldId: 'world3',
    bpm: WORLD3_LEVEL_BPM,
    beats: WORLD3_LEVEL_BEATS,
    samples: 330750,
  },
};

const ROOM_EXPECTED = {
  'music-room-hall': { bpm: 66, samples: 160364 },
  'music-room-world1': { bpm: 72, samples: 147000 },
  'music-room-world2': { bpm: 74, samples: 143027 },
  'music-room-world3': { bpm: 60, samples: 176400 },
};

for (const clip of catalog) {
  const view = new DataView(clip.wav);
  eq(ascii(view, 0, 4), 'RIFF', `${clip.key} RIFF`);
  eq(ascii(view, 8, 4), 'WAVE', `${clip.key} WAVE`);
  eq(ascii(view, 12, 4), 'fmt ', `${clip.key} fmt `);
  eq(ascii(view, 36, 4), 'data', `${clip.key} data`);
  eq(view.getUint16(20, true), 1, `${clip.key} PCM`);
  eq(view.getUint16(22, true), 1, `${clip.key} mono`);
  eq(view.getUint16(34, true), 16, `${clip.key} 16-bit`);
  eq(view.getUint32(24, true), clip.sampleRate, `${clip.key} sample rate in header`);
  eq(view.getUint32(40, true), clip.samples * 2, `${clip.key} data size`);
  eq(view.getUint32(40, true), clip.wav.byteLength - 44, `${clip.key} exact WAV size`);
  near(clip.durationSec, clip.samples / clip.sampleRate, 1e-9, `${clip.key} duration`);
  check(clip.peak <= 0.98, `${clip.key} peak ${clip.peak} <= 0.98`);
  check(clip.rms > 0.03, `${clip.key} rms ${clip.rms} > 0.03`);

  if (clip.key.startsWith('sfx-')) {
    eq(clip.sampleRate, AUDIO_SAMPLE_RATE, `${clip.key} SFX rate`);
    check(clip.durationSec <= 2, `${clip.key} duration <= 2s`);
  } else if (LEVEL_MUSIC_KEYS.includes(clip.key)) {
    const expected = LEVEL_EXPECTED[clip.key];
    check(Boolean(expected), `${clip.key} is a known level track`);
    eq(clip.sampleRate, AUDIO_SAMPLE_RATE, `${clip.key} level music rate`);
    eq(
      clip.samples,
      Math.round(expected.beats * (60 / expected.bpm) * AUDIO_SAMPLE_RATE),
      `${clip.key} exact loop samples from ${expected.beats} beats @ ${expected.bpm} BPM`,
    );
    eq(clip.samples, expected.samples, `${clip.key} expected sample count`);
    near(clip.durationSec, expected.samples / AUDIO_SAMPLE_RATE, 1e-9, `${clip.key} loop duration`);
    const edgeStart = Math.abs(view.getInt16(44, true) / 32768);
    const edgeEnd = Math.abs(view.getInt16(clip.wav.byteLength - 2, true) / 32768);
    check(
      edgeStart < 0.05 && edgeEnd < 0.05,
      `${clip.key} loop seam edges near zero (${edgeStart.toFixed(3)} / ${edgeEnd.toFixed(3)})`,
    );
    check(clip.durationSec >= 14 && clip.durationSec <= 18, `${clip.key} level loop duration 14-18s`);
  } else {
    const expected = ROOM_EXPECTED[clip.key];
    check(Boolean(expected), `${clip.key} is a known room track`);
    eq(clip.sampleRate, ROOM_MUSIC_SAMPLE_RATE, `${clip.key} room rate 11025`);
    eq(clip.samples, expected.samples, `${clip.key} exact 4-bar samples`);
    near(clip.durationSec, 4 * 4 * (60 / expected.bpm), 1e-4, `${clip.key} 4 bars at ${expected.bpm} BPM`);
    const edgeStart = Math.abs(view.getInt16(44, true) / 32768);
    const edgeEnd = Math.abs(view.getInt16(clip.wav.byteLength - 2, true) / 32768);
    check(edgeStart < 0.08 && edgeEnd < 0.08, `${clip.key} loop seam edges near zero (${edgeStart.toFixed(3)} / ${edgeEnd.toFixed(3)})`);
    check(clip.durationSec >= 12 && clip.durationSec <= 17, `${clip.key} duration 12-17s`);
  }
}

for (const [baseKey, tensionKey] of [
  ['music-base', 'music-tension'],
  ['music-level-world1-base', 'music-level-world1-tension'],
  ['music-level-world3-base', 'music-level-world3-tension'],
]) {
  eq(byKey.get(baseKey).samples, byKey.get(tensionKey).samples, `${baseKey}/${tensionKey} stay phase-locked`);
}
const levelFingerprints = new Set(
  LEVEL_MUSIC_KEYS.map((key) => createHash('sha256').update(new Uint8Array(byKey.get(key).wav, 44)).digest('hex')),
);
eq(levelFingerprints.size, LEVEL_MUSIC_KEYS.length, 'all 6 level music layers are waveform-distinct');
const world1Fingerprint = createHash('sha256')
  .update(new Uint8Array(byKey.get('music-level-world1-base').wav, 44))
  .digest('hex');
const world3Fingerprint = createHash('sha256')
  .update(new Uint8Array(byKey.get('music-level-world3-base').wav, 44))
  .digest('hex');
check(world1Fingerprint !== world3Fingerprint, 'World 1 and World 3 base themes differ');
check(
  world1Fingerprint !== createHash('sha256').update(new Uint8Array(byKey.get('music-base').wav, 44)).digest('hex'),
  'World 1 base differs from the World 2 legacy loop',
);
check(
  world3Fingerprint !== createHash('sha256').update(new Uint8Array(byKey.get('music-base').wav, 44)).digest('hex'),
  'World 3 base differs from the World 2 legacy loop',
);

// ---------------------------------------------------------------------------
// 2. Static wiring and mix constants.
// ---------------------------------------------------------------------------
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const gameAudioSrc = read('src/game/systems/GameAudio.ts');
const selectorSrc = read('src/game/scenes/SelectorScene.ts');
const gameSrc = read('src/game/scenes/GameScene.ts');
const bootSrc = read('src/game/scenes/BootScene.ts');

check(gameAudioSrc.includes('const MUSIC_BASE_VOLUME = 0.36;'), 'level music base volume unchanged (0.36)');
check(gameAudioSrc.includes('const ROOM_MUSIC_VOLUME = 0.24;'), 'room volume 0.24 below level music');
check(gameAudioSrc.includes('const ROOM_FADE_SECONDS = 0.8;'), '0.8 s room crossfade');
check(selectorSrc.includes('roomMusic: ROOM_MUSIC_BY_ROOM[this.mode === \'world\' ? this.worldId : \'hall\']'), 'Selector chooses hall/world room track');
check(selectorSrc.includes('this.audio.update(delta);'), 'Selector updates audio each frame');
check(gameAudioSrc.includes('export const LEVEL_MUSIC_BY_WORLD = {'), 'per-world level music mapping is exported');
check(gameAudioSrc.includes("world2: { base: 'music-base', tension: 'music-tension' }"), 'World 2 keeps the legacy level loop keys');
check(gameSrc.includes('new GameAudio(this, { worldId: level.worldId });'), 'level scene creates audio for the level world');
check(!gameSrc.includes('roomMusic:'), 'level scene never requests room music');
check(bootSrc.includes('buildAudioCatalog()'), 'BootScene synthesizes catalog');
check(bootSrc.includes('decodeAudio('), 'BootScene decodes catalog through WebAudio');

// ---------------------------------------------------------------------------
// 3. GameAudio behavior with a minimal Phaser mock and fake sound manager.
// ---------------------------------------------------------------------------
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wordjump-audio-'));
try {
  const mockPhaserPath = path.join(tempDir, 'mock-phaser.mjs');
  fs.writeFileSync(
    mockPhaserPath,
    `const Phaser = {
  Math: { Clamp: (v, min, max) => Math.min(max, Math.max(min, v)) },
  Sound: { Events: { UNLOCKED: 'unlocked' } },
  Scenes: { Events: { SHUTDOWN: 'shutdown' } },
};
export default Phaser;
`,
  );
  const gameAudioCopy = path.join(tempDir, 'GameAudio.ts');
  fs.writeFileSync(
    gameAudioCopy,
    gameAudioSrc
      .replace("import Phaser from 'phaser';", "import Phaser from './mock-phaser.mjs';")
      .replace("import type { LevelMusicKey, RoomMusicKey, SfxKey } from './SynthAudio';", '')
      .replace("import type { WorldId } from '../types';", ''),
  );
  const { GameAudio, LEVEL_MUSIC_BY_WORLD, ROOM_MUSIC_BY_ROOM } = await import(pathToFileURL(gameAudioCopy).href);
  eq(LEVEL_MUSIC_BY_WORLD, {
    world1: { base: 'music-level-world1-base', tension: 'music-level-world1-tension' },
    world2: { base: 'music-base', tension: 'music-tension' },
    world3: { base: 'music-level-world3-base', tension: 'music-level-world3-tension' },
  }, 'world -> level track pair mapping');
  eq(ROOM_MUSIC_BY_ROOM, {
    hall: 'music-room-hall',
    world1: 'music-room-world1',
    world2: 'music-room-world2',
    world3: 'music-room-world3',
  }, 'room -> track mapping');

  const storage = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
    },
  };

  class FakeSound {
    constructor(manager, key, config) {
      this.manager = manager;
      this.key = key;
      this.loop = Boolean(config?.loop);
      this.volume = config?.volume ?? 1;
      this.isPlaying = false;
      this.isPaused = false;
      this.stopped = false;
      this.destroyed = false;
      this.playCount = 0;
      this.resumeCount = 0;
      this.pauseCount = 0;
    }
    play() {
      this.isPlaying = true;
      this.isPaused = false;
      this.playCount++;
    }
    pause() {
      this.isPlaying = false;
      this.isPaused = true;
      this.pauseCount++;
    }
    resume() {
      this.isPlaying = true;
      this.isPaused = false;
      this.resumeCount++;
    }
    stop() {
      this.isPlaying = false;
      this.isPaused = false;
      this.stopped = true;
    }
    destroy() {
      this.destroyed = true;
      this.isPlaying = false;
      this.isPaused = false;
      const index = this.manager.sounds.indexOf(this);
      if (index >= 0) this.manager.sounds.splice(index, 1);
    }
    setVolume(volume) {
      this.volume = volume;
    }
  }

  class FakeManager {
    constructor() {
      this.sounds = [];
      this.locked = true;
      this.muted = false;
      this.listeners = new Map();
    }
    add(key, config) {
      const sound = new FakeSound(this, key, config);
      this.sounds.push(sound);
      return sound;
    }
    play(key, config) {
      const sound = this.add(key, config);
      sound.play();
      return sound;
    }
    setMute(muted) {
      this.muted = muted;
    }
    on(event, fn) {
      if (!this.listeners.has(event)) this.listeners.set(event, new Set());
      this.listeners.get(event).add(fn);
    }
    off(event, fn) {
      this.listeners.get(event)?.delete(fn);
    }
    emit(event) {
      for (const fn of [...(this.listeners.get(event) ?? [])]) fn();
    }
    unlock() {
      this.locked = false;
      this.emit('unlocked');
    }
    count(key) {
      return this.sounds.filter((sound) => sound.key === key).length;
    }
    find(key) {
      return this.sounds.find((sound) => sound.key === key);
    }
  }

  function makeScene(manager, now = 0) {
    const eventListeners = new Map();
    const scene = {
      sound: manager,
      time: { now },
      cache: { audio: { exists: (key) => byKey.has(key) } },
      events: {
        once(event, fn) {
          eventListeners.set(event, fn);
        },
        shutdown() {
          eventListeners.get('shutdown')?.();
        },
      },
      step(ms = 16) {
        scene.time.now += ms;
        return ms;
      },
    };
    return scene;
  }

  // Selector hall: waits for UNLOCKED, then fades in to 0.24.
  const manager = new FakeManager();
  const hallScene = makeScene(manager);
  const hallAudio = new GameAudio(hallScene, { roomMusic: ROOM_MUSIC_BY_ROOM.hall });
  const hallTrack = manager.find('music-room-hall');
  check(Boolean(hallTrack), 'hall track added to sound manager');
  check(hallTrack.loop === true, 'room loop is looping');
  eq(hallTrack.playCount, 0, 'locked audio does not start before gesture');
  manager.unlock();
  eq(hallTrack.playCount, 1, 'UNLOCKED starts room loop');
  eq(manager.count('music-base'), 0, 'selector does not create level music layers');
  eq(manager.count('music-tension'), 0, 'selector does not create tension layer');
  for (let i = 0; i < 60; i++) hallAudio.update(hallScene.step());
  near(hallTrack.volume, 0.24, 0.002, 'hall fades in to room volume 0.24');
  eq(manager.muted, false, 'mute reads default false');

  // Same room after SelectorScene restart adopts the running track.
  hallScene.events.shutdown();
  const sameHallScene = makeScene(manager, 1000);
  const sameHallAudio = new GameAudio(sameHallScene, { roomMusic: ROOM_MUSIC_BY_ROOM.hall });
  eq(manager.count('music-room-hall'), 1, 'same room restart does not duplicate loop');
  eq(hallTrack.playCount, 1, 'same room restart does not restart the loop');
  eq(hallTrack.stopped, false, 'same room keeps previous loop alive');
  near(hallTrack.volume, 0.24, 0.002, 'same room keeps volume');

  // Switching to world1 crossfades old out and new in over ~0.8 s.
  sameHallScene.events.shutdown();
  const worldScene = makeScene(manager, 2000);
  const worldAudio = new GameAudio(worldScene, { roomMusic: ROOM_MUSIC_BY_ROOM.world1 });
  const worldTrack = manager.find('music-room-world1');
  check(Boolean(worldTrack), 'world1 track added on room switch');
  eq(manager.count('music-room-hall'), 1, 'old hall track still fading');
  eq(worldTrack.playCount, 1, 'new room track starts immediately');
  near(worldTrack.volume, 0, 0.002, 'new track starts from silence');
  let elapsed = 0;
  while (elapsed < 400) {
    worldAudio.update(worldScene.step(16));
    elapsed += 16;
  }
  check(hallTrack.volume > 0.05 && hallTrack.volume < 0.17, `mid crossfade old volume (${hallTrack.volume.toFixed(3)})`);
  check(worldTrack.volume > 0.07 && worldTrack.volume < 0.17, `mid crossfade new volume (${worldTrack.volume.toFixed(3)})`);
  while (elapsed < 900) {
    worldAudio.update(worldScene.step(16));
    elapsed += 16;
  }
  check(hallTrack.destroyed && hallTrack.stopped, 'old room track stopped and destroyed after fade');
  eq(manager.count('music-room-hall'), 0, 'old room track removed from manager');
  near(worldTrack.volume, 0.24, 0.002, 'world1 reaches room volume');
  eq(worldTrack.volume, 0.24, 'world1 exact room volume');

  // Mute persists and mutes the shared manager.
  const mutedResult = worldAudio.toggleMute();
  eq(mutedResult, true, 'toggleMute returns new muted state');
  eq(manager.muted, true, 'global manager muted');
  eq(storage.get('wordjump.audio.muted'), '1', 'mute stored in localStorage');
  eq(worldTrack.isPlaying, true, 'mute does not pause loop, manager silences it');
  eq(worldAudio.toggleMute(), false, 'toggleMute unmutes');
  eq(manager.muted, false, 'global manager unmuted');
  eq(storage.get('wordjump.audio.muted'), '0', 'unmute stored in localStorage');

  // TTS duck lowers the active room loop and recovers.
  worldAudio.duck(1200);
  for (let i = 0; i < 30; i++) worldAudio.update(worldScene.step(16));
  check(worldTrack.volume < 0.19 && worldTrack.volume > 0.09, `room loop ducked during TTS (${worldTrack.volume.toFixed(3)})`);
  for (let i = 0; i < 80; i++) worldAudio.update(worldScene.step(16));
  near(worldTrack.volume, 0.24, 0.003, 'room loop recovers after duck window');

  // Pause freezes active loop; resume continues without restarting.
  const playsBeforePause = worldTrack.playCount;
  worldAudio.setPaused(true);
  check(!worldTrack.isPlaying && worldTrack.isPaused, 'pause pauses room loop');
  worldAudio.update(worldScene.step(16));
  worldAudio.setPaused(false);
  check(worldTrack.isPlaying && !worldTrack.isPaused, 'resume resumes room loop');
  eq(worldTrack.playCount, playsBeforePause, 'resume does not restart room loop');

  // Entering a level fades the room loop out while level layers start.
  worldScene.events.shutdown();
  const levelScene = makeScene(manager, 4000);
  const levelAudio = new GameAudio(levelScene);
  const base = manager.find('music-base');
  const tension = manager.find('music-tension');
  check(Boolean(base) && Boolean(tension), 'level scene creates both level layers');
  check(base.isPlaying && tension.isPlaying, 'level layers start on create');
  eq(levelAudio.isMuted, false, 'level audio reads persisted unmuted state');
  check(manager.count('music-room-world1') === 1 && manager.find('music-room-world1') === worldTrack, 'room loop still fading at level start');
  // Quick pause during entry fade must still fade/dispose the residue on resume,
  // and pausing pauses the fading track as well.
  levelAudio.setPaused(true);
  check(worldTrack.isPaused && !worldTrack.isPlaying, 'pause during level-entry fade pauses fading room track');
  levelAudio.setPaused(false);
  check(worldTrack.isPlaying, 'resume during level-entry fade resumes fading room track');
  let levelElapsed = 0;
  while (levelElapsed < 1000) {
    levelAudio.update(levelScene.step(16));
    levelElapsed += 16;
  }
  check(worldTrack.destroyed, 'lingering room loop disposed after level-entry fade');
  eq(manager.count('music-room-world1'), 0, 'no room loop remains in level');
  near(base.volume, 0.36, 0.001, 'level base music volume unchanged');
  eq(tension.volume, 0, 'level tension layer silent at intensity 0');

  // Level adaptive mix, ducking and pause still behave as before.
  levelAudio.setIntensity(1);
  for (let i = 0; i < 150; i++) levelAudio.update(levelScene.step(16));
  near(base.volume, 0.36 * (1 - 0.15), 0.002, 'level base yields 15% at full tension');
  near(tension.volume, 0.28, 0.002, 'level tension layer reaches 0.28');
  levelAudio.duck(1000);
  for (let i = 0; i < 30; i++) levelAudio.update(levelScene.step(16));
  check(
    base.volume < 0.36 * 0.85 * 0.55 && tension.volume < 0.28 * 0.6,
    `level layers duck under TTS (${base.volume.toFixed(3)} / ${tension.volume.toFixed(3)})`,
  );
  for (let i = 0; i < 120; i++) levelAudio.update(levelScene.step(16));
  near(base.volume, 0.36 * (1 - 0.15), 0.002, 'level base recovers after duck window');
  near(tension.volume, 0.28, 0.002, 'level tension recovers after duck window');
  levelAudio.setPaused(true);
  check(base.isPaused && tension.isPaused, 'level pause pauses both layers');
  levelAudio.setPaused(false);
  check(base.isPlaying && tension.isPlaying, 'level resume resumes both layers');
  eq(base.playCount, 1, 'level resume does not restart base layer');

  // Muted state persists into newly created audio.
  levelAudio.setMuted(true);
  const nextLevelScene = makeScene(manager, 5000);
  const nextLevelAudio = new GameAudio(nextLevelScene);
  eq(nextLevelAudio.isMuted, true, 'new GameAudio reads muted localStorage');
  eq(manager.muted, true, 'new GameAudio applies mute to manager');
  nextLevelScene.events.shutdown();
  levelScene.events.shutdown();

  // Locked level scene starts both layers together on UNLOCKED.
  const lockedManager = new FakeManager();
  const lockedScene = makeScene(lockedManager, 0);
  const lockedAudio = new GameAudio(lockedScene);
  const lockedBase = lockedManager.find('music-base');
  const lockedTension = lockedManager.find('music-tension');
  eq(lockedBase.playCount, 0, 'locked level base does not start');
  eq(lockedTension.playCount, 0, 'locked level tension does not start');
  lockedManager.unlock();
  eq(lockedBase.playCount, 1, 'unlock starts base layer');
  eq(lockedTension.playCount, 1, 'unlock starts tension layer');
  lockedAudio.destroy();

  // Explicit World 2 selection keeps the legacy city loop keys.
  const world2Manager = new FakeManager();
  const world2Scene = makeScene(world2Manager, 6000);
  const world2Audio = new GameAudio(world2Scene, { worldId: 'world2' });
  eq(world2Manager.count('music-base'), 1, 'world2 creates legacy base loop');
  eq(world2Manager.count('music-tension'), 1, 'world2 creates legacy tension loop');
  eq(world2Manager.count('music-level-world1-base'), 0, 'world2 creates no world1 loop');
  eq(world2Manager.count('music-level-world3-base'), 0, 'world2 creates no world3 loop');
  world2Manager.unlock();
  eq(world2Manager.find('music-base').isPlaying, true, 'world2 legacy base plays after unlock');
  world2Scene.events.shutdown();
  eq(world2Manager.count('music-base'), 0, 'world2 shutdown frees legacy base');
  eq(world2Manager.count('music-tension'), 0, 'world2 shutdown frees legacy tension');
  void world2Audio;

  // World 1 and World 3 each create only their own phase-locked theme pair.
  storage.set('wordjump.audio.muted', '0');
  for (const [worldId, expectedBase, expectedTension] of [
    ['world1', 'music-level-world1-base', 'music-level-world1-tension'],
    ['world3', 'music-level-world3-base', 'music-level-world3-tension'],
  ]) {
    const worldManager = new FakeManager();
    const worldLevelScene = makeScene(worldManager, 7000);
    const worldLevelAudio = new GameAudio(worldLevelScene, { worldId });
    eq(worldManager.count(expectedBase), 1, `${worldId} creates its own base loop`);
    eq(worldManager.count(expectedTension), 1, `${worldId} creates its own tension loop`);
    eq(worldManager.count('music-base'), 0, `${worldId} does not create legacy base`);
    eq(worldManager.count('music-tension'), 0, `${worldId} does not create legacy tension`);
    for (const roomKey of ROOM_MUSIC_KEYS) {
      eq(worldManager.count(roomKey), 0, `${worldId} does not create room loop ${roomKey}`);
    }
    const wBase = worldManager.find(expectedBase);
    const wTension = worldManager.find(expectedTension);
    check(wBase.loop === true && wTension.loop === true, `${worldId} layers loop`);
    eq(wBase.playCount, 0, `${worldId} base waits for unlock`);
    eq(wTension.playCount, 0, `${worldId} tension waits for unlock`);
    worldManager.unlock();
    eq(wBase.playCount, 1, `${worldId} base starts on unlock`);
    eq(wTension.playCount, 1, `${worldId} tension starts on unlock`);
    check(wBase.isPlaying && wTension.isPlaying, `${worldId} layers start together`);
    worldLevelAudio.setIntensity(1);
    for (let i = 0; i < 160; i++) worldLevelAudio.update(worldLevelScene.step(16));
    near(wBase.volume, 0.36 * (1 - 0.15), 0.002, `${worldId} base yields 15% at full tension`);
    near(wTension.volume, 0.28, 0.002, `${worldId} tension reaches 0.28`);
    worldLevelAudio.duck(1000);
    for (let i = 0; i < 30; i++) worldLevelAudio.update(worldLevelScene.step(16));
    check(
      wBase.volume < 0.36 * 0.85 * 0.55 && wTension.volume < 0.28 * 0.6,
      `${worldId} layers duck under TTS (${wBase.volume.toFixed(3)} / ${wTension.volume.toFixed(3)})`,
    );
    for (let i = 0; i < 120; i++) worldLevelAudio.update(worldLevelScene.step(16));
    near(wBase.volume, 0.36 * (1 - 0.15), 0.002, `${worldId} base recovers after duck`);
    near(wTension.volume, 0.28, 0.002, `${worldId} tension recovers after duck`);
    worldLevelAudio.setPaused(true);
    check(wBase.isPaused && wTension.isPaused, `${worldId} pause pauses both layers`);
    worldLevelAudio.setPaused(false);
    check(wBase.isPlaying && wTension.isPlaying, `${worldId} resume resumes both layers`);
    eq(wBase.playCount, 1, `${worldId} resume does not restart base layer`);
    worldLevelScene.events.shutdown();
    eq(worldManager.count(expectedBase), 0, `${worldId} shutdown destroys base loop`);
    eq(worldManager.count(expectedTension), 0, `${worldId} shutdown destroys tension loop`);
  }
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}

console.log(`PASS: ${checks} audio catalogue, room-music and level-music checks.`);
