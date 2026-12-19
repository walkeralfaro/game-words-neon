import Phaser from 'phaser';
import type { SfxKey } from './SynthAudio';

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
const SFX_BASE_VOLUME = 0.62;
const UI_BASE_VOLUME = 0.55;
const MUTE_STORAGE_KEY = 'wordjump.audio.muted';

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

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.muted = this.readMuted();
    scene.sound.setMute(this.muted);

    this.onUnlocked = () => {
      if (!this.destroyed && this.started) {
        this.syncMusicPlayback();
      }
    };
    scene.sound.on(Phaser.Sound.Events.UNLOCKED, this.onUnlocked);

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    this.startMusic();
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

  /** Pauses/resumes both music layers with the pause overlay. */
  setPaused(paused: boolean): void {
    if (this.paused === paused) {
      return;
    }
    this.paused = paused;
    this.syncMusicPlayback();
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
    if (!cache.exists('music-base') || !cache.exists('music-tension')) {
      return;
    }
    try {
      // decodeAudio only exists on WebAudioSoundManager, so both loops are WebAudioSound.
      this.baseMusic = this.scene.sound.add('music-base', {
        loop: true,
        volume: 0,
      }) as Phaser.Sound.WebAudioSound;
      this.tensionMusic = this.scene.sound.add('music-tension', {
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
}
