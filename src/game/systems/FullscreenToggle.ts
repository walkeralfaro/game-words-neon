import Phaser from 'phaser';
import { PixelText } from './PixelFont';

const BUTTON_WIDTH = 236;
const BUTTON_HEIGHT = 34;

/**
 * Mobile-only fullscreen toggle badge. Browser fullscreen needs a user
 * gesture, and on touch screens it only counts when the touch ends, so the
 * request runs inside a pointer-up handler. Hidden on desktop and where the
 * browser has no element fullscreen (e.g. iPhone Safari).
 */
export class FullscreenToggle {
  private readonly scene: Phaser.Scene;
  private readonly badge: Phaser.GameObjects.Rectangle;
  private readonly label: PixelText;
  private readonly refresh: () => void;

  constructor(
    scene: Phaser.Scene,
    container: Phaser.GameObjects.Container,
    x: number,
    y: number,
  ) {
    this.scene = scene;
    const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const touchDevice = scene.sys.game.device.input.touch;
    const visible = (coarsePointer || touchDevice) && scene.scale.fullscreen.available;

    this.badge = scene.add
      .rectangle(x, y, BUTTON_WIDTH, BUTTON_HEIGHT, 0x0d0a24, 0.88)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0x00e5ff, 0.6)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    this.badge.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.toggle());
    this.label = new PixelText(scene, x + BUTTON_WIDTH / 2, y + BUTTON_HEIGHT / 2, 'PANTALLA COMPLETA', {
      scale: 2,
      color: 0xd6f6ff,
    }).setOrigin(0.5);

    this.badge.setVisible(visible);
    this.label.setVisible(visible);
    container.add([this.badge, this.label]);

    this.refresh = () => {
      const fullscreen = scene.scale.isFullscreen;
      this.label
        .setText(fullscreen ? 'SALIR PANTALLA' : 'PANTALLA COMPLETA')
        .setColor(fullscreen ? '#ffd54f' : '#d6f6ff');
      this.badge.setStrokeStyle(2, fullscreen ? 0xffd54f : 0x00e5ff, fullscreen ? 0.9 : 0.6);
    };
    scene.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, this.refresh);
    scene.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, this.refresh);
    scene.scale.on(Phaser.Scale.Events.FULLSCREEN_FAILED, this.refresh);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, this.refresh);
      scene.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, this.refresh);
      scene.scale.off(Phaser.Scale.Events.FULLSCREEN_FAILED, this.refresh);
    });
    this.refresh();
  }

  private toggle(): void {
    const scale = this.scene.scale;
    if (!scale.fullscreen.available) {
      return;
    }
    if (scale.isFullscreen) {
      scale.stopFullscreen();
    } else {
      scale.startFullscreen({ navigationUI: 'hide' });
    }
  }
}
