import Phaser from 'phaser';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../types';
import { CREDITS, CREDITS_BADGE } from '../data/credits';
import { PixelText } from './PixelFont';
import { FullscreenToggle } from './FullscreenToggle';

/**
 * Lightweight HUD for the walkable selector rooms (hall and world rooms):
 * room title/subtitle, selected-character + progress info, controls hint,
 * character-specific charge gauge, clickable sound badge and fading message.
 */
export class RoomHud {
  private readonly scene: Phaser.Scene;
  private readonly soundBadge: Phaser.GameObjects.Rectangle;
  private readonly soundText: PixelText;
  private readonly infoText: PixelText;
  private readonly movementHint: PixelText;
  private readonly cannonGaugeBg: Phaser.GameObjects.Rectangle;
  private readonly cannonFill: Phaser.GameObjects.Rectangle;
  private readonly cannonText: PixelText;
  private readonly messageText: PixelText;
  private readonly interactionPanel: Phaser.GameObjects.Container;
  private readonly interactionGlow: Phaser.GameObjects.Rectangle;
  private readonly interactionTitle: PixelText;
  private readonly interactionDetail: PixelText;
  private messageTween: Phaser.Tweens.Tween | null = null;
  private interactionPulse: Phaser.Tweens.Tween | null = null;

  constructor(
    scene: Phaser.Scene,
    title: string,
    subtitle: string,
    onToggleSound: () => void,
  ) {
    this.scene = scene;
    const container = scene.add.container(0, 0).setScrollFactor(0).setDepth(1000);

    const titleText = new PixelText(scene, VIEW_WIDTH / 2, 26, title, {
      scale: 4,
      color: 0x00e5ff,
      outline: 0x050014,
    }).setOrigin(0.5, 0);
    const subtitleText = new PixelText(scene, VIEW_WIDTH / 2, 74, subtitle, {
      scale: 2,
      color: 0xd6f6ff,
      outline: 0x050014,
    }).setOrigin(0.5, 0);
    this.cannonGaugeBg = scene.add.rectangle(VIEW_WIDTH / 2, 134, 266, 34, 0x0d0a24, 0.94)
      .setStrokeStyle(2, 0xffb84d, 0.9)
      .setVisible(false);
    const cannonTrack = scene.add.rectangle(VIEW_WIDTH / 2, 143, 226, 8, 0x25213b, 1)
      .setStrokeStyle(1, 0xffffff, 0.75)
      .setVisible(false);
    this.cannonFill = scene.add.rectangle(VIEW_WIDTH / 2 - 112, 143, 224, 6, 0xffb84d, 1)
      .setOrigin(0, 0.5)
      .setScale(0, 1)
      .setVisible(false);
    this.cannonText = new PixelText(scene, VIEW_WIDTH / 2, 126, 'MANTEN ESPACIO', {
      scale: 2,
      color: 0xffffff,
      outline: 0x050014,
    }).setOrigin(0.5).setVisible(false);
    this.movementHint = new PixelText(
      scene,
      VIEW_WIDTH / 2,
      VIEW_HEIGHT - 12,
      '← → mover · ESPACIO saltar/confirmar · M sonido',
      {
        scale: 2,
        color: 0xd6f6ff,
        background: 0x0b081e,
        backgroundAlpha: 0.82,
        padding: 2,
      },
    ).setOrigin(0.5, 1);

    this.soundBadge = scene.add
      .rectangle(14, 14, 164, 34, 0x0d0a24, 0.88)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0x00e5ff, 0.6)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    this.soundBadge.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => onToggleSound());
    this.soundText = new PixelText(scene, 30, 31, 'SONIDO: ON', {
      scale: 2,
      color: 0xd6f6ff,
    }).setOrigin(0, 0.5);

    new FullscreenToggle(scene, container, 186, 14);

    this.infoText = new PixelText(scene, 14, 54, '', {
      scale: 2,
      color: 0xffffff,
      background: 0x0d0a24,
      backgroundAlpha: 0.86,
      padding: 2,
    }).setOrigin(0, 0);

    const creditText = new PixelText(scene, VIEW_WIDTH - 24, 31, CREDITS_BADGE, {
      scale: 2,
      color: 0xd6f6ff,
    }).setOrigin(1, 0.5);
    const creditBadge = scene.add
      .rectangle(VIEW_WIDTH - 14, 14, creditText.pixelWidth + 20, 34, 0x0d0a24, 0.82)
      .setOrigin(1, 0)
      .setStrokeStyle(2, 0x00e5ff, 0.45)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    creditBadge.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      window.open(CREDITS.siteUrl, '_blank', 'noopener,noreferrer');
    });

    this.messageText = new PixelText(scene, VIEW_WIDTH / 2, 174, '', {
      scale: 3,
      color: 0xfff3c4,
      background: 0x0b081e,
      backgroundAlpha: 0.9,
      padding: 2,
      outline: 0x050014,
      align: 'center',
    }).setOrigin(0.5).setAlpha(0);
    this.interactionPanel = scene.add.container(0, 0)
      .setScrollFactor(0)
      .setDepth(1090)
      .setVisible(false);
    this.interactionGlow = scene.add.rectangle(VIEW_WIDTH / 2, VIEW_HEIGHT / 2, 684, 164, 0x00e5ff, 0.2);
    const panel = scene.add.rectangle(VIEW_WIDTH / 2, VIEW_HEIGHT / 2, 660, 140, 0x090a24, 0.98)
      .setStrokeStyle(4, 0x00e5ff, 1);
    const innerBorder = scene.add.rectangle(VIEW_WIDTH / 2, VIEW_HEIGHT / 2, 642, 122, 0x090a24, 0)
      .setStrokeStyle(2, 0x9df6ff, 0.6);
    this.interactionTitle = new PixelText(scene, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 25, '', {
      scale: 4,
      color: '#ffffff',
      outline: 0x050014,
      align: 'center',
    }).setOrigin(0.5);
    this.interactionDetail = new PixelText(scene, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 28, '', {
      scale: 2,
      color: '#9df6ff',
      outline: 0x050014,
      align: 'center',
    }).setOrigin(0.5);
    this.interactionPanel.add([
      this.interactionGlow,
      panel,
      innerBorder,
      this.interactionTitle,
      this.interactionDetail,
    ]);

    container.add([
      titleText,
      subtitleText,
      this.cannonGaugeBg,
      cannonTrack,
      this.cannonFill,
      this.cannonText,
      this.movementHint,
      this.soundBadge,
      this.soundText,
      this.infoText,
      creditBadge,
      creditText,
    ]);
    // Message stays on the scene display list (not the fixed container) so
    // its world-less screen coordinates are always readable.
    this.messageText.setScrollFactor(0).setDepth(1100);
  }

  setSoundMuted(muted: boolean): void {
    this.soundText.setText(muted ? 'SONIDO: OFF' : 'SONIDO: ON').setColor(muted ? '#ff8fb5' : '#d6f6ff');
    this.soundBadge.setStrokeStyle(2, muted ? 0xff2e88 : 0x00e5ff, muted ? 0.9 : 0.6);
  }

  setMovementHint(text: string): void {
    this.movementHint.setText(text);
  }

  setCannonJumpMode(enabled: boolean): void {
    this.cannonGaugeBg.setVisible(enabled);
    this.cannonFill.setVisible(enabled);
    this.cannonText.setVisible(enabled);
  }

  setCannonCharge(
    chargeSeconds: number,
    maxChargeSeconds: number,
    charging: boolean,
    aimAngleDegrees: number,
  ): void {
    if (maxChargeSeconds <= 0) {
      return;
    }
    const ratio = Phaser.Math.Clamp(chargeSeconds / maxChargeSeconds, 0, 1);
    const percent = Math.floor(ratio * 100);
    const color = ratio >= 1 ? 0xffd54f : 0xffb84d;
    this.cannonFill.setScale(ratio, 1).setFillStyle(color, 1);
    this.cannonText
      .setText(charging ? `CARGANDO ${percent}% ${Math.round(aimAngleDegrees)}°` : 'MANTEN ESPACIO')
      .setColor(ratio >= 1 ? '#fff0a6' : '#ffffff');
    this.cannonGaugeBg.setStrokeStyle(2, color, 0.9);
  }

  setInfo(text: string): void {
    this.infoText.setText(text);
  }

  setInteractionPrompt(title: string, detail: string): void {
    if (!title) {
      if (this.interactionPanel.visible) {
        this.interactionPulse?.remove();
        this.interactionPulse = null;
        this.scene.tweens.killTweensOf(this.interactionPanel);
        this.interactionPanel.setVisible(false).setAlpha(1).setScale(1);
      }
      this.interactionTitle.setText('');
      this.interactionDetail.setText('');
      return;
    }
    if (title === this.interactionTitle.text && detail === this.interactionDetail.text) {
      return;
    }
    this.interactionTitle.setText(title);
    this.interactionDetail.setText(detail);
    if (!this.interactionPanel.visible) {
      this.interactionPanel.setVisible(true).setAlpha(0).setScale(0.96);
      this.scene.tweens.add({
        targets: this.interactionPanel,
        alpha: 1,
        scale: 1,
        duration: 150,
        ease: 'Back.Out',
      });
      this.interactionPulse = this.scene.tweens.add({
        targets: this.interactionGlow,
        alpha: { from: 0.14, to: 0.32 },
        duration: 620,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  showMessage(text: string, holdMs = 1500): void {
    this.messageText.setText(text).setAlpha(1);
    if (this.messageTween) {
      this.messageTween.remove();
    }
    this.messageTween = this.scene.tweens.add({
      targets: this.messageText,
      alpha: 0,
      duration: 450,
      delay: holdMs,
      ease: 'Linear',
    });
  }
}
