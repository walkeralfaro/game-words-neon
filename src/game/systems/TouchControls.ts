import Phaser from 'phaser';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../types';
import type { TouchState } from '../types';
import { EMPTY_TOUCH_STATE } from './InputProvider';
import { PixelText } from './PixelFont';

/**
 * On-screen buttons for touch devices (GDD D-002). Tracks which pointer is
 * holding which button so multi-touch works. The state is read by CombinedInput
 * like any other device. The action label and optional up-aim control let
 * character-specific movement stay on the same shared input layer.
 */
export class TouchControls {
  readonly state: TouchState = { ...EMPTY_TOUCH_STATE };
  private readonly holders = new Map<number, keyof TouchState>();
  private readonly container: Phaser.GameObjects.Container;
  private jumpLabel: PixelText | null = null;
  private downButton: Phaser.GameObjects.Arc | null = null;
  private downButtonLabel: PixelText | null = null;
  private defaultActionLabel = 'SALTO';
  private contextualActionLabel: string | null = null;

  constructor(scene: Phaser.Scene, onPause?: () => void) {
    this.container = scene.add.container(0, 0).setScrollFactor(0).setDepth(900);

    const makeButton = (
      x: number,
      y: number,
      radius: number,
      color: number,
      label: string,
      action: keyof TouchState,
      labelScale = 3,
    ): void => {
      const circle = scene.add.circle(x, y, radius, color, 0.45).setStrokeStyle(3, 0xffffff, 0.8);
      const text = new PixelText(scene, x, y, label, {
        scale: labelScale,
        color: 0xffffff,
        outline: 0x0a0820,
      }).setOrigin(0.5);
      if (action === 'jump') {
        this.jumpLabel = text;
      } else if (action === 'down') {
        this.downButton = circle;
        this.downButtonLabel = text;
      }
      circle.setInteractive({ useHandCursor: true });
      circle.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
        this.holders.set(pointer.id, action);
        this.refresh();
        circle.setAlpha(0.75);
      });
      const release = (pointer: Phaser.Input.Pointer): void => {
        if (this.holders.get(pointer.id) === action) {
          this.holders.delete(pointer.id);
        }
        this.refresh();
        circle.setAlpha(0.45);
      };
      circle.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, release);
      circle.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, release);
      this.container.add([circle, text]);
    };

    makeButton(74, VIEW_HEIGHT - 76, 42, 0x1b2340, '◀', 'left');
    makeButton(178, VIEW_HEIGHT - 76, 42, 0x1b2340, '▶', 'right');
    makeButton(126, VIEW_HEIGHT - 178, 32, 0x1b2340, '▼', 'down');
    makeButton(VIEW_WIDTH - 78, VIEW_HEIGHT - 76, 46, 0x007c99, 'SALTO', 'jump', 2);

    if (onPause) {
      const pauseBg = scene.add.rectangle(VIEW_WIDTH - 14, 62, 52, 38, 0x0d0a24, 0.86)
        .setOrigin(1, 0)
        .setStrokeStyle(2, 0x00e5ff, 0.5);
      pauseBg.setInteractive({ useHandCursor: true });
      pauseBg.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, onPause);
      const pause = new PixelText(scene, VIEW_WIDTH - 40, 81, 'II', {
        scale: 2,
        color: 0xffffff,
      }).setOrigin(0.5);
      this.container.add([pauseBg, pause]);
    }

    const releasePointer = (pointer: Phaser.Input.Pointer): void => {
      if (this.holders.delete(pointer.id)) {
        this.refresh();
      }
    };
    scene.input.on(Phaser.Input.Events.POINTER_UP, releasePointer);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.input.off(Phaser.Input.Events.POINTER_UP, releasePointer);
    });

    const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const touchDevice = scene.sys.game.device.input.touch;
    this.container.setVisible(coarsePointer || touchDevice);
  }

  private refresh(): void {
    const held = new Set(this.holders.values());
    this.state.left = held.has('left');
    this.state.right = held.has('right');
    this.state.up = held.has('up');
    this.state.down = held.has('down');
    this.state.jump = held.has('jump');
  }

  setVisible(visible: boolean): void {
    this.container.setVisible(visible);
  }

  setActionLabel(label: string | null): void {
    this.contextualActionLabel = label;
    this.refreshActionLabel();
  }

  setDefaultActionLabel(label: string): void {
    this.defaultActionLabel = label;
    this.refreshActionLabel();
  }

  setDownButtonVisible(visible: boolean): void {
    this.downButton?.setVisible(visible);
    this.downButtonLabel?.setVisible(visible);
  }

  private refreshActionLabel(): void {
    if (!this.jumpLabel) {
      return;
    }
    const text = this.contextualActionLabel ?? this.defaultActionLabel;
    this.jumpLabel.setText(text).setScale(text === 'SALTO' ? 2 : 1.5);
  }
}
