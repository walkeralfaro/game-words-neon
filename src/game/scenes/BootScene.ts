import Phaser from 'phaser';
import { createCheckpointAnimations, createPlayerAnimations, createSpikeAnimations, generateTextures } from '../systems/TextureFactory';
import { generatePixelFont, PixelText } from '../systems/PixelFont';
import { buildAudioCatalog } from '../systems/SynthAudio';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../types';

/**
 * Boot generates the procedural textures, pixel font, sprite animations and
 * the synthesized WAV audio catalog, then hands over to the game. There is
 * nothing to load from disk: the game ships with zero asset files (D-007).
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    generateTextures(this);
    generatePixelFont(this);
    createPlayerAnimations(this);
    createCheckpointAnimations(this);
    createSpikeAnimations(this);

    const sound = this.sound;
    const webAudio =
      typeof (sound as Partial<Phaser.Sound.WebAudioSoundManager>).decodeAudio === 'function'
        ? (sound as Phaser.Sound.WebAudioSoundManager)
        : null;
    if (!webAudio) {
      this.scene.start('Selector');
      return;
    }

    // Paint a loading line before the one-off synthesis/decoding tick so the
    // player never stares at an empty canvas while the WAVs are built.
    new PixelText(this, VIEW_WIDTH / 2, VIEW_HEIGHT / 2, 'CARGANDO...', {
      scale: 4,
      color: 0x9df6ff,
      outline: 0x050014,
    }).setOrigin(0.5);

    this.time.delayedCall(10, () => {
      if (!this.scene.isActive('Boot')) {
        return;
      }
      let started = false;
      let fallback: Phaser.Time.TimerEvent | null = null;
      const cleanup = (): void => {
        webAudio.off(Phaser.Sound.Events.DECODED_ALL, onDecoded);
        fallback?.remove(false);
      };
      const startGame = (): void => {
        if (started || !this.scene.isActive('Boot')) {
          return;
        }
        started = true;
        cleanup();
        this.scene.start('Selector');
      };
      const onDecoded = (): void => startGame();
      fallback = this.time.delayedCall(4000, startGame);
      webAudio.once(Phaser.Sound.Events.DECODED_ALL, onDecoded);

      // Forzar landscape y pantalla completa al primer toque del usuario
      // (los navegadores solo permiten fullscreen desde un gesto).
      this.scale.lockOrientation('landscape');
      this.scale.once(Phaser.Scale.Events.ENTER_FULLSCREEN, () => {
        this.scale.lockOrientation('landscape');
      });
      const goFullscreen = (): void => {
        if (!this.scale.isFullscreen && this.scale.fullscreen.available) {
          this.scale.startFullscreen({ navigationUI: 'hide' });
        }
      };
      this.input.once(Phaser.Input.Events.POINTER_UP, goFullscreen);

      try {
        const clips = buildAudioCatalog();
        webAudio.decodeAudio(clips.map((clip) => ({ key: clip.key, data: clip.wav })));
      } catch {
        // Audio is an enhancement: if synthesis/decoding fails, play silent.
        startGame();
      }
    });
  }
}
