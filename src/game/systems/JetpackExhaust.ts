import Phaser from 'phaser';
import type { Player } from '../objects/Player';
import type { JetpackConfig } from '../types';

/** Shared, data-driven jetpack trail used wherever the controllable Player appears. */
export class JetpackExhaust {
  private elapsedMs = 0;
  private currentConfig: JetpackConfig | undefined;
  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  update(delta: number, player: Player): void {
    const config = player.character.jetpack;
    if (!config || !player.jetpackIsActive) {
      this.elapsedMs = 0;
      this.currentConfig = config;
      return;
    }

    if (config !== this.currentConfig) {
      this.currentConfig = config;
      this.elapsedMs = 0;
    }

    this.elapsedMs -= delta;
    if (this.elapsedMs > 0) {
      return;
    }
    this.elapsedMs = config.exhaust.emissionIntervalMs;

    for (let i = 0; i < config.exhaust.particlesPerEmission; i++) {
      const exhaust = config.exhaust;
      const flame = this.scene.add
        .image(
          player.x + Phaser.Math.FloatBetween(-exhaust.horizontalSpread, exhaust.horizontalSpread),
          player.y + exhaust.verticalOffset,
          exhaust.textureKey,
        )
        .setDepth(9)
        .setTint(exhaust.tints[i % exhaust.tints.length])
        .setScale(exhaust.scaleX, exhaust.scaleY)
        .setAlpha(exhaust.alpha);

      if (exhaust.additive) {
        flame.setBlendMode(Phaser.BlendModes.ADD);
      }

      this.scene.tweens.add({
        targets: flame,
        x: flame.x + Phaser.Math.FloatBetween(-exhaust.driftX, exhaust.driftX),
        y: flame.y + exhaust.driftY,
        scale: exhaust.endScale,
        alpha: 0,
        duration: exhaust.lifespanMs,
        ease: 'Quad.easeOut',
        onComplete: () => flame.destroy(),
      });
    }
  }
}
