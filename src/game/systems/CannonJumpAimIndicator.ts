import Phaser from 'phaser';
import type { Player } from '../objects/Player';

/** Dotted, shared aim preview for the charged launch in selector and levels. */
export class CannonJumpAimIndicator {
  private readonly dots: Phaser.GameObjects.Arc[] = [];

  constructor(scene: Phaser.Scene) {
    this.dots = Array.from({ length: 12 }, () =>
      scene.add.circle(0, 0, 3, 0xffb84d, 0.9)
        .setDepth(11)
        .setVisible(false),
    );
  }

  update(player: Player): void {
    const config = player.character.cannonJump;
    const visible = Boolean(config && player.cannonIsCharging);
    for (const dot of this.dots) {
      dot.setVisible(visible);
    }
    if (!config || !visible) {
      return;
    }

    const body = player.body as Phaser.Physics.Arcade.Body;
    const direction = player.cannonAimDirection;
    const strength = 0.45 + player.cannonChargeRatio * 0.55;
    const { dotCount, dotSpacing, originOffset, dotRadius } = config.aimIndicator;

    this.dots.forEach((dot, index) => {
      if (index >= dotCount) {
        dot.setVisible(false);
        return;
      }
      const distance = originOffset + index * dotSpacing;
      const taper = 1 - index * 0.045;
      dot
        .setPosition(
          body.center.x + direction.x * distance,
          body.center.y + direction.y * distance,
        )
        .setRadius(dotRadius * taper)
        .setFillStyle(config.launchTint, 0.9 * strength * taper)
        .setVisible(true);
    });
  }
}
