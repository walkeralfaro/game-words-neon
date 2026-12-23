import Phaser from 'phaser';
import type { LevelMusicKey, RoomMusicKey, SfxKey } from './SynthAudio';
import type { WorldId } from '../types';

/**
 * Game audio front-end (GDD D-016, docs/features/audio/*):
 * - Phaser's single Sound Manager handles autoplay unlock, mute and looping.
 * - Buses: music base / music tension / SFX / UI are expressed as code-level
 *   gains here; master mute is the `M` key or the HUD badge.
 * - Music layers are two lock-step loops. The tension layer fades in near
 *   hazards or while wall-sliding; both duck under TTS voice and pause with
 *   the pause overlay.
 * - Every clip is synthesized + decoded into the audio cache at boot
 *   (`SynthAudio.ts`), so a missing cache (HTML5/NoAudio fallback) degrades
 *   to silence instead of breaking play.
 */
const MUSIC_BASE_VOLUME = 0.36;
const MUSIC_TENSION_VOLUME = 0.28;
const MUSIC_DUCK_FACTOR = 0.4;
/** Selection-room loops sit under the level mix as calm background. */
const ROOM_MUSIC_VOLUME = 0.24;
const ROOM_FADE_SECONDS = 0.8;
const SFX_BASE_VOLUME = 0.62;
const UI_BASE_VOLUME = 0.55;
const MUTE_STORAGE_KEY = 'wordjump.audio.muted';

export const ROOM_MUSIC_BY_ROOM = {
  hall: 'music-room-hall',
  world1: 'music-room-world1',
  world2: 'music-room-world2',
  world3: 'music-room-world3',
} as const satisfies Record<string, RoomMusicKey>;

export interface LevelMusicTracks {
  base: LevelMusicKey;
  tension: LevelMusicKey;
}

/** Adaptive level theme per world; World 2 keeps the legacy city loop keys. */
export const LEVEL_MUSIC_BY_WORLD = {
  world1: { base: 'music-level-world1-base', tension: 'music-level-world1-tension' },
  world2: { base: 'music-base', tension: 'music-tension' },
  world3: { base: 'music-level-world3-base', tension: 'music-level-world3-tension' },
} as const satisfies Record<WorldId, LevelMusicTracks>;

export interface GameAudioOptions {
  /** Selection rooms: play a calm looping track instead of the level layers. */
  roomMusic?: RoomMusicKey;
  /** Level scenes: pick the adaptive base/tension pair for the level's world. */
  worldId?: WorldId;
}

interface RoomTrack {
  key: RoomMusicKey;
  sound: Phaser.Sound.WebAudioSound;
  mix: number;
  appliedVolume: number;
}

interface RoomMusicState {
  active: RoomTrack | null;
  fading: RoomTrack[];
}

// One shared room-music state per scene Sound Manager so a track keeps
// playing across SelectorScene restarts and can crossfade into the next room.
const roomMusicStates = new WeakMap<Phaser.Sound.BaseSoundManager, RoomMusicState>();

function getRoomMusicState(scene: Phaser.Scene): RoomMusicState {
  let state = roomMusicStates.get(scene.sound);
  if (!state) {
    state = { active: null, fading: [] };
    roomMusicStates.set(scene.sound, state);
  }
  return state;
}

/** Per-clip trim so the procedural SFX sit together without clipping. */
const SFX_TRIM: Partial<Record<SfxKey, number>> = {
  'sfx-step-0': 0.5,
  'sfx-step-1': 0.5,
  'sfx-step-2': 0.5,
  'sfx-land': 0.72,
  'sfx-wall-grip': 0.5,
  'sfx-wall-slip': 0.62,
  'sfx-pause': 0.75,
  'sfx-unpause': 0.75,
  'sfx-toggle': 0.8,
};

const UI_SFX: ReadonlySet<SfxKey> = new Set(['sfx-pause', 'sfx-unpause', 'sfx-toggle']);

export interface SfxOptions {
  volume?: number;
  rate?: number;
  detune?: number;
}

export class GameAudio {
  private readonly scene: Phaser.Scene;
  private readonly onUnlocked: () => void;
  private baseMusic: Phaser.Sound.WebAudioSound | null = null;
  private tensionMusic: Phaser.Sound.WebAudioSound | null = null;
  private started = false;
  private paused = false;
  private destroyed = false;
  private muted = false;
  private duckUntil = 0;
  private duckMix = 1;
  private duckTarget = 1;
  private tensionMix = 0;
  private tensionTarget = 0;
  private lastVolumeKey = '';
  private readonly roomMusicKey: RoomMusicKey | null;
  private readonly roomState: RoomMusicState;
  private readonly levelMusic: LevelMusicTracks;

  constructor(scene: Phaser.Scene, options: GameAudioOptions = {}) {
    this.scene = scene;
    this.roomState = getRoomMusicState(scene);
    this.roomMusicKey = options.roomMusic ?? null;
    this.levelMusic = LEVEL_MUSIC_BY_WORLD[options.worldId ?? 'world2'];
    this.muted = this.readMuted();
    scene.sound.setMute(this.muted);

    this.onUnlocked = () => {
      if (this.destroyed) {
        return;
      }
      if (this.started) {
        this.syncMusicPlayback();
      }
      this.syncRoomPlayback();
    };
    scene.sound.on(Phaser.Sound.Events.UNLOCKED, this.onUnlocked);

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    if (this.roomMusicKey) {
      this.startRoomMusic(this.roomMusicKey);
    } else {
      this.fadeOutRoomMusic();
      this.startMusic();
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /** Toggles master mute (music + SFX); TTS voice stays independent. */
  toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playSfx('sfx-toggle');
    }
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.scene.sound.setMute(muted);
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // Private mode / storage disabled: the toggle still works in-session.
    }
  }

  /**
   * One-shot SFX. `rate` defaults to 1; pass small variations for footsteps.
   */
  playSfx(key: SfxKey, options: SfxOptions = {}): void {
    if (this.muted || this.destroyed) {
      return;
    }
    if (!this.scene.cache.audio.exists(key)) {
      return;
    }
    const trim = SFX_TRIM[key] ?? (UI_SFX.has(key) ? UI_BASE_VOLUME / SFX_BASE_VOLUME : 1);
    const volume = Phaser.Math.Clamp((options.volume ?? 1) * trim * SFX_BASE_VOLUME, 0, 1);
    const rate = Phaser.Math.Clamp(options.rate ?? 1, 0.5, 2);
    this.scene.sound.play(key, {
      volume,
      rate,
      detune: options.detune ?? 0,
    });
  }

  /** Tension layer target, 0 (calm) to 1 (hazards / wall-slide / shaft). */
  setIntensity(value: number): void {
    this.tensionTarget = Phaser.Math.Clamp(value, 0, 1);
  }

  /** Lowers music under TTS speech and restores it automatically. */
  duck(durationMs: number): void {
    const now = this.scene.time.now;
    this.duckUntil = Math.max(this.duckUntil, now + Math.max(0, durationMs));
    this.duckTarget = MUSIC_DUCK_FACTOR;
  }

  /** Pauses/resumes music with the pause overlay. */
  setPaused(paused: boolean): void {
    if (this.paused === paused) {
      return;
    }
    this.paused = paused;
    this.syncMusicPlayback();
    this.syncRoomPlayback();
  }

  /** Smoothed mix update; call once per frame from GameScene.update. */
  update(deltaMs: number): void {
    if (this.destroyed || this.paused) {
      return;
    }
    const dt = Math.min(deltaMs, 100) / 1000;
    if (this.scene.time.now >= this.duckUntil) {
      this.duckTarget = 1;
    }
    const kDuck = 1 - Math.exp(-dt * 8);
    this.duckMix += (this.duckTarget - this.duckMix) * kDuck;
    const kTension = 1 - Math.exp(-dt * 3.5);
    this.tensionMix += (this.tensionTarget - this.tensionMix) * kTension;
    this.updateRoomMusic(dt);
    this.applyMusicVolumes();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.scene.sound.off(Phaser.Sound.Events.UNLOCKED, this.onUnlocked);
    for (const sound of [this.baseMusic, this.tensionMusic]) {
      if (!sound) {
        continue;
      }
      try {
        sound.stop();
        sound.destroy();
      } catch {
        // Scene shutdown can race with manager teardown; nothing left to free.
      }
    }
    this.baseMusic = null;
    this.tensionMusic = null;
    // Room loops are shared across SelectorScene restarts: do not stop them
    // here. The next scene either adopts the same track or crossfades it out
    // (level scenes call fadeOutRoomMusic in their constructor).
  }

  private readMuted(): boolean {
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private startMusic(): void {
    const cache = this.scene.cache.audio;
    const baseKey = this.levelMusic.base;
    const tensionKey = this.levelMusic.tension;
    if (!cache.exists(baseKey) || !cache.exists(tensionKey)) {
      return;
    }
    try {
      // decodeAudio only exists on WebAudioSoundManager, so both loops are WebAudioSound.
      this.baseMusic = this.scene.sound.add(baseKey, {
        loop: true,
        volume: 0,
      }) as Phaser.Sound.WebAudioSound;
      this.tensionMusic = this.scene.sound.add(tensionKey, {
        loop: true,
        volume: 0,
      }) as Phaser.Sound.WebAudioSound;
    } catch {
      this.baseMusic = null;
      this.tensionMusic = null;
      return;
    }
    this.started = true;
    this.applyMusicVolumes();
    this.syncMusicPlayback();
  }

  /** Starts/resumes loops only after Web Audio is unlocked and not paused. */
  private syncMusicPlayback(): void {
    if (!this.baseMusic || !this.tensionMusic || this.destroyed) {
      return;
    }
    const locked = this.scene.sound.locked;
    if (locked || this.paused) {
      for (const sound of [this.baseMusic, this.tensionMusic]) {
        if (sound.isPlaying && !sound.isPaused) {
          sound.pause();
        }
      }
      return;
    }
    for (const sound of [this.baseMusic, this.tensionMusic]) {
      if (sound.isPlaying) {
        continue;
      }
      if (sound.isPaused) {
        sound.resume();
      } else {
        // Starting both in the same tick keeps the two layers phase-locked.
        sound.play();
      }
    }
  }

  private applyMusicVolumes(): void {
    if (!this.baseMusic || !this.tensionMusic) {
      return;
    }
    const base = MUSIC_BASE_VOLUME * (1 - 0.15 * this.tensionMix) * this.duckMix;
    const tension = MUSIC_TENSION_VOLUME * this.tensionMix * this.duckMix;
    const key = `${base.toFixed(3)}|${tension.toFixed(3)}`;
    if (key === this.lastVolumeKey) {
      return;
    }
    this.lastVolumeKey = key;
    this.baseMusic.setVolume(base);
    this.tensionMusic.setVolume(tension);
  }

  /** Starts a selection-room loop, crossfading from the previous room if needed. */
  private startRoomMusic(key: RoomMusicKey): void {
    const state = this.roomState;
    if (state.active?.key === key) {
      // Same room after a Selector restart: keep the loop running seamlessly.
      this.syncRoomPlayback();
      this.applyRoomVolumes();
      return;
    }
    if (!this.scene.cache.audio.exists(key)) {
      return;
    }
    if (state.active) {
      state.fading.push(state.active);
      state.active = null;
    }
    try {
      const sound = this.scene.sound.add(key, {
        loop: true,
        volume: 0,
      }) as Phaser.Sound.WebAudioSound;
      state.active = { key, sound, mix: 0, appliedVolume: -1 };
      this.applyRoomVolumes();
      this.syncRoomPlayback();
    } catch {
      state.active = null;
    }
  }

  /** Level scenes fade any lingering room loop out while level music starts. */
  private fadeOutRoomMusic(): void {
    if (this.roomState.active) {
      this.roomState.fading.push(this.roomState.active);
      this.roomState.active = null;
    }
  }

  private syncRoomPlayback(): void {
    if (this.destroyed) {
      return;
    }
    const state = this.roomState;
    const pausedByState = this.scene.sound.locked || this.paused;
    // Fading tracks share the pause/lock state too, so a quick pause during
    // the level-entry fade cannot leave a residue loop playing forever.
    const tracks = state.active ? [state.active, ...state.fading] : state.fading;
    for (const track of tracks) {
      const sound = track.sound;
      if (pausedByState) {
        if (sound.isPlaying && !sound.isPaused) {
          sound.pause();
        }
        continue;
      }
      if (track !== state.active) {
        if (sound.isPaused) {
          sound.resume();
        }
        continue;
      }
      if (sound.isPlaying) {
        continue;
      }
      if (sound.isPaused) {
        sound.resume();
      } else {
        sound.play();
      }
    }
  }

  private updateRoomMusic(dt: number): void {
    const state = this.roomState;
    const step = dt / ROOM_FADE_SECONDS;
    if (state.active) {
      state.active.mix = Math.min(1, state.active.mix + step);
    }
    for (let i = state.fading.length - 1; i >= 0; i--) {
      const track = state.fading[i];
      track.mix = Math.max(0, track.mix - step);
      if (track.mix <= 0) {
        this.disposeRoomTrack(track);
        state.fading.splice(i, 1);
      }
    }
    this.applyRoomVolumes();
  }

  private applyRoomVolumes(): void {
    const state = this.roomState;
    const apply = (track: RoomTrack, volume: number): void => {
      const clamped = Phaser.Math.Clamp(volume, 0, 1);
      if (Math.abs(clamped - track.appliedVolume) < 0.001) {
        return;
      }
      track.appliedVolume = clamped;
      try {
        track.sound.setVolume(clamped);
      } catch {
        // Manager teardown can race with a fade; nothing left to adjust.
      }
    };
    if (state.active) {
      apply(state.active, ROOM_MUSIC_VOLUME * state.active.mix * this.duckMix);
    }
    for (const track of state.fading) {
      apply(track, ROOM_MUSIC_VOLUME * track.mix);
    }
  }

  private disposeRoomTrack(track: RoomTrack): void {
    try {
      track.sound.stop();
      track.sound.destroy();
    } catch {
      // Sound manager already torn down.
    }
  }
}
