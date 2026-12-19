import Phaser from 'phaser';
import type { Player } from '../objects/Player';

/** Shared launch burst for the charged cannon jump in every Player scene. */
export class CannonJumpEffects {
  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  play(player: Player, chargeRatio: number, velocityX: number, velocityY: number): void {
    const config = player.character.cannonJump;
    if (!config) {
      return;
    }

    const effect = config.launchEffect;
    const speed = Math.hypot(velocityX, velocityY) || 1;
    const recoilX = -velocityX / speed;
    const recoilY = -velocityY / speed;
    const strength = Phaser.Math.Clamp(chargeRatio, 0, 1);

    for (let i = 0; i < effect.particleCount; i++) {
      const x = player.x + recoilX * effect.offset
        + Phaser.Math.FloatBetween(-effect.spread, effect.spread);
      const y = player.y + 24 + recoilY * effect.offset
        + Phaser.Math.FloatBetween(-effect.spread, effect.spread);
      const spark = this.scene.add.image(x, y, effect.textureKey)
        .setDepth(9)
        .setTint(config.launchTint)
        .setScale(effect.scale * (0.75 + strength * 0.35))
        .setAlpha(0.95)
        .setBlendMode(Phaser.BlendModes.ADD);

      this.scene.tweens.add({
        targets: spark,
        x: x + recoilX * effect.speed * (0.65 + strength * 0.35)
          + Phaser.Math.FloatBetween(-effect.spread, effect.spread),
        y: y + recoilY * effect.speed * (0.65 + strength * 0.35)
          + Phaser.Math.FloatBetween(-effect.spread, effect.spread),
        scale: 0,
        alpha: 0,
        duration: effect.lifespanMs,
        ease: 'Quad.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
  }
}
