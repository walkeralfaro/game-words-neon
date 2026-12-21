import Phaser from 'phaser';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../types';
import type { CharacterData, WordData } from '../types';
import { PixelText } from './PixelFont';
import { FullscreenToggle } from './FullscreenToggle';

interface Slot {
  bg: Phaser.GameObjects.Rectangle;
  text: PixelText;
  cx: number;
  cy: number;
}

/**
 * Independent pixel HUD (GDD D-008) for the 1408x792 view: the word panel is
 * centred at the top of the screen (sized from the word, so ELEPHANT widens
 * it instead of clipping), the character-specific movement gauge hangs under
 * the word, deaths/time sit top-right and the controls hint at the bottom.
 * It only receives state through its public methods; it never reads level
 * internals. No dash gauge: dash was removed from the moveset.
 */
export class Hud {
  private readonly scene: Phaser.Scene;
  private readonly word: WordData;
  private readonly container: Phaser.GameObjects.Container;
  private readonly slots: Slot[] = [];
  private readonly statsText: PixelText;
  private readonly jumpDot: Phaser.GameObjects.Arc;
  private readonly jumpText: PixelText;
  private readonly jumpGaugeBg: Phaser.GameObjects.Rectangle;
  private readonly jetpackGaugeBg: Phaser.GameObjects.Rectangle;
  private readonly jetpackFill: Phaser.GameObjects.Rectangle;
  private readonly jetpackText: PixelText;
  private readonly cannonGaugeBg: Phaser.GameObjects.Rectangle;
  private readonly cannonFill: Phaser.GameObjects.Rectangle;
  private readonly cannonText: PixelText;
  private readonly soundBadge: Phaser.GameObjects.Rectangle;
  private readonly soundText: PixelText;
  private readonly jetpackMode: boolean;
  private readonly cannonJumpMode: boolean;
  private lastDoubleJumpAvailable: boolean | null = null;
  private lastStatsKey = '';

  constructor(
    scene: Phaser.Scene,
    word: WordData,
    onToggleSound: () => void,
    character: CharacterData,
    levelLabel = '',
  ) {
    this.scene = scene;
    this.word = word;
    this.jetpackMode = character.jetpack !== undefined;
    this.cannonJumpMode = character.cannonJump !== undefined;
    const container = scene.add.container(0, 0).setScrollFactor(0).setDepth(1000);
    this.container = container;

    const slotW = 48;
    const slotH = 52;
    const slotStep = 56;
    const slotsWidth = (word.word.length - 1) * slotStep + slotW;
    const panelWidth = slotsWidth + 56;
    const panelX = (VIEW_WIDTH - panelWidth) / 2;
    const panelY = 14;
    const panelHeight = 96;

    const panel = scene.add.rectangle(panelX, panelY, panelWidth, panelHeight, 0x0d0a24, 0.94)
      .setOrigin(0, 0)
      .setStrokeStyle(3, 0x00e5ff, 0.95);
    container.add(panel);
    const panelInner = scene.add.rectangle(panelX + 6, panelY + 6, panelWidth - 12, panelHeight - 12, 0x0d0a24, 0)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0x007c99, 0.6);
    container.add(panelInner);

    const slotY = panelY + 12;
    for (let i = 0; i < word.word.length; i++) {
      const x = panelX + 28 + i * slotStep;
      const bg = scene.add.rectangle(x, slotY, slotW, slotH, 0x171436, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(3, 0xff2e88, 0.95);
      const cx = x + slotW / 2;
      const cy = slotY + slotH / 2;
      const text = new PixelText(scene, cx, cy, '_', {
        scale: 3,
        color: 0x6b7da3,
      }).setOrigin(0.5);
      container.add([bg, text]);
      this.slots.push({ bg, text, cx, cy });
    }

    const translation = new PixelText(scene, VIEW_WIDTH / 2, panelY + 82, `${word.word} = ${word.translationEs}`, {
      scale: 2,
      color: 0x9df6ff,
    }).setOrigin(0.5);
    container.add(translation);

    // Double-jump charge hangs centred under the word panel on its own dark pill.
    const gaugesY = panelY + panelHeight + 22;
    this.jumpGaugeBg = scene.add.rectangle(VIEW_WIDTH / 2, gaugesY, 196, 30, 0x0d0a24, 0.84)
      .setStrokeStyle(2, 0x00e5ff, 0.5);
    container.add(this.jumpGaugeBg);
    this.jumpDot = scene.add.circle(VIEW_WIDTH / 2 - 64, gaugesY, 10, 0xff2e88)
      .setStrokeStyle(3, 0xffffff, 0.95);
    this.jumpText = new PixelText(scene, VIEW_WIDTH / 2 - 44, gaugesY, 'SALTO x2', {
      scale: 2,
      color: 0xffffff,
    }).setOrigin(0, 0.5);
    container.add([this.jumpDot, this.jumpText]);

    this.jetpackGaugeBg = scene.add.rectangle(VIEW_WIDTH / 2, gaugesY, 286, 46, 0x0d0a24, 0.96)
      .setStrokeStyle(3, 0xff9a3c, 0.95)
      .setVisible(this.jetpackMode);
    const jetpackTrack = scene.add.rectangle(VIEW_WIDTH / 2, gaugesY + 11, 244, 12, 0x25213b, 1)
      .setStrokeStyle(2, 0xffffff, 0.75)
      .setVisible(this.jetpackMode);
    this.jetpackFill = scene.add.rectangle(VIEW_WIDTH / 2 - 120, gaugesY + 11, 240, 8, 0xff9a3c, 1)
      .setOrigin(0, 0.5)
      .setVisible(this.jetpackMode);
    this.jetpackText = new PixelText(scene, VIEW_WIDTH / 2, gaugesY - 7, 'JETPACK 100%', {
      scale: 2,
      color: 0xffffff,
      outline: 0x050014,
    }).setOrigin(0.5).setVisible(this.jetpackMode);
    container.add([this.jetpackGaugeBg, jetpackTrack, this.jetpackFill, this.jetpackText]);
    this.cannonGaugeBg = scene.add.rectangle(VIEW_WIDTH / 2, gaugesY, 286, 46, 0x0d0a24, 0.96)
      .setStrokeStyle(3, 0xffb84d, 0.95)
      .setVisible(this.cannonJumpMode);
    const cannonTrack = scene.add.rectangle(VIEW_WIDTH / 2, gaugesY + 11, 244, 12, 0x25213b, 1)
      .setStrokeStyle(2, 0xffffff, 0.75)
      .setVisible(this.cannonJumpMode);
    this.cannonFill = scene.add.rectangle(VIEW_WIDTH / 2 - 120, gaugesY + 11, 240, 8, 0xffb84d, 1)
      .setOrigin(0, 0.5)
      .setScale(0, 1)
      .setVisible(this.cannonJumpMode);
    this.cannonText = new PixelText(scene, VIEW_WIDTH / 2, gaugesY - 7, 'MANTEN ESPACIO', {
      scale: 2,
      color: 0xffffff,
      outline: 0x050014,
    }).setOrigin(0.5).setVisible(this.cannonJumpMode);
    container.add([this.cannonGaugeBg, cannonTrack, this.cannonFill, this.cannonText]);
    this.jumpGaugeBg.setVisible(!this.jetpackMode && !this.cannonJumpMode);
    this.jumpDot.setVisible(!this.jetpackMode && !this.cannonJumpMode);
    this.jumpText.setVisible(!this.jetpackMode && !this.cannonJumpMode);

    const hint = new PixelText(
      scene,
      VIEW_WIDTH / 2,
      VIEW_HEIGHT - 10,
      character.controls.levelHint,
      {
        scale: 2,
        color: 0xd6f6ff,
        background: 0x0b081e,
        backgroundAlpha: 0.82,
        padding: 2,
      },
    ).setOrigin(0.5, 1);
    container.add(hint);

    // Click/tap sound badge (keyboard M also toggles it).
    this.soundBadge = scene.add.rectangle(14, 14, 164, 34, 0x0d0a24, 0.88)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0x00e5ff, 0.6)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    this.soundBadge.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => onToggleSound());
    this.soundText = new PixelText(scene, 30, 31, 'SONIDO: ON', {
      scale: 2,
      color: 0xd6f6ff,
    }).setOrigin(0, 0.5);
    container.add([this.soundBadge, this.soundText]);
    new FullscreenToggle(scene, container, 186, 14);

    this.statsText = new PixelText(scene, VIEW_WIDTH - 14, 14, '', {
      scale: 2,
      color: 0xffffff,
      background: 0x0d0a24,
      backgroundAlpha: 0.86,
      padding: 2,
    }).setOrigin(1, 0);
    container.add(this.statsText);

    if (levelLabel) {
      const levelText = new PixelText(scene, 14, 56, levelLabel, {
        scale: 2,
        color: 0x9df6ff,
        background: 0x0d0a24,
        backgroundAlpha: 0.86,
        padding: 2,
      }).setOrigin(0, 0);
      container.add(levelText);
    }
  }

  setSoundMuted(muted: boolean): void {
    this.soundText.setText(muted ? 'SONIDO: OFF' : 'SONIDO: ON').setColor(muted ? '#ff8fb5' : '#d6f6ff');
    this.soundBadge.setStrokeStyle(2, muted ? 0xff2e88 : 0x00e5ff, muted ? 0.9 : 0.6);
  }

  setLetter(index: number): void {
    const slot = this.slots[index];
    if (!slot) {
      return;
    }
    slot.bg.setFillStyle(0xffd54f, 1).setStrokeStyle(3, 0xffffff, 1);
    slot.text.setText(this.word.word[index]).setColor('#3a2200');
    this.scene.tweens.killTweensOf(slot.text);
    slot.text.setScale(1);
    this.scene.tweens.add({
      targets: slot.text,
      scaleX: 1.45,
      scaleY: 1.45,
      duration: 110,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
    this.scene.tweens.add({
      targets: slot.bg,
      alpha: 0.55,
      duration: 90,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
    // Golden ring pops out of the filled slot so the HUD echoes the orb pickup.
    const ring = this.scene.add
      .rectangle(slot.cx, slot.cy, 44, 48)
      .setStrokeStyle(3, 0xffd54f, 1)
      .setAlpha(0.95);
    this.container.add(ring);
    this.scene.tweens.add({
      targets: ring,
      scaleX: 1.45,
      scaleY: 1.45,
      alpha: 0,
      duration: 270,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  setWordComplete(): void {
    for (let i = 0; i < this.word.word.length; i++) {
      this.setLetter(i);
    }
  }

  setDoubleJumpAvailable(available: boolean): void {
    if (this.jetpackMode || this.cannonJumpMode || available === this.lastDoubleJumpAvailable) {
      return;
    }
    this.lastDoubleJumpAvailable = available;
    this.jumpDot.setFillStyle(available ? 0xff2e88 : 0x37474f, 1);
    this.jumpText.setAlpha(available ? 1 : 0.55);
  }

  setCannonCharge(
    chargeSeconds: number,
    maxChargeSeconds: number,
    charging: boolean,
    aimAngleDegrees: number,
  ): void {
    if (!this.cannonJumpMode || maxChargeSeconds <= 0) {
      return;
    }
    const ratio = Phaser.Math.Clamp(chargeSeconds / maxChargeSeconds, 0, 1);
    const percent = Math.floor(ratio * 100);
    const color = ratio >= 1 ? 0xffd54f : 0xffb84d;
    this.cannonFill.setScale(ratio, 1).setFillStyle(color, 1);
    this.cannonText
      .setText(charging ? `CARGANDO ${percent}% ${Math.round(aimAngleDegrees)}°` : 'MANTEN ESPACIO')
      .setColor(ratio >= 1 ? '#fff0a6' : '#ffffff');
    this.cannonGaugeBg.setStrokeStyle(3, color, 0.95);
  }

  setJetpackStatus(
    fuelSeconds: number,
    capacitySeconds: number,
    active: boolean,
    recharging: boolean,
  ): void {
    if (!this.jetpackMode || capacitySeconds <= 0) {
      return;
    }
    const ratio = Phaser.Math.Clamp(fuelSeconds / capacitySeconds, 0, 1);
    const percent = Math.ceil(ratio * 100);
    const color = ratio > 0.5 ? 0xff9a3c : ratio > 0.2 ? 0xffd54f : 0xff2e88;
    this.jetpackFill.setScale(ratio, 1).setFillStyle(color, 1);
    this.jetpackText
      .setText(`${active ? 'JETPACK' : recharging ? 'RECARGA PARED' : 'TANQUE'} ${percent}%`)
      .setColor(ratio <= 0.2 ? '#ff8fb5' : '#ffffff');
    this.jetpackGaugeBg.setStrokeStyle(3, color, 0.95);
  }

  setStats(deaths: number, elapsedSeconds: number): void {
    const key = `${deaths}|${Math.floor(elapsedSeconds)}`;
    if (key === this.lastStatsKey) {
      return;
    }
    this.lastStatsKey = key;
    const mm = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
    const ss = String(Math.floor(elapsedSeconds % 60)).padStart(2, '0');
    this.statsText.setText(`Muertes: ${deaths}   Tiempo: ${mm}:${ss}`);
  }
}
