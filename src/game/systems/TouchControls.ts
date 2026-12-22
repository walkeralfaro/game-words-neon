import Phaser from 'phaser';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../types';
import type { TouchState } from '../types';
import { EMPTY_TOUCH_STATE } from './InputProvider';
import { PixelText } from './PixelFont';

/** Touch in the lower-left half of the view summons the dynamic joystick. */
const JOYSTICK_ZONE_MAX_X = VIEW_WIDTH / 2;
const JOYSTICK_ZONE_MIN_Y = VIEW_HEIGHT / 2;
const JOYSTICK_BASE_RADIUS = 80;
const JOYSTICK_KNOB_RADIUS = 34;
/** Maximum horizontal travel of the knob, also the axis denominator. */
const JOYSTICK_TRAVEL = 64;
const JOYSTICK_DEADZONE = 0.15;
const JOYSTICK_EDGE_MARGIN = 8;

/**
 * On-screen controls for touch devices (GDD D-002). The left half of the
 * lower screen is a floating horizontal joystick (Roblox style): it appears
 * where the finger lands and only drives left/right. The action button stays
 * fixed on the right and every control tracks its own pointer so multi-touch
 * (move + jump) works. The state is read by CombinedInput like any other
 * device. The action label lets character-specific movement stay on the same
 * shared input layer.
 */
export class TouchControls {
  readonly state: TouchState = { ...EMPTY_TOUCH_STATE };
  private readonly holders = new Map<number, keyof TouchState>();
  private readonly container: Phaser.GameObjects.Container;
  private readonly joystick: Phaser.GameObjects.Container;
  private readonly joystickKnob: Phaser.GameObjects.Arc;
  private joystickPointerId: number | null = null;
  private joystickBaseX = 0;
  private joystickBaseY = 0;
  private joystickAxis = 0;
  private jumpLabel: PixelText | null = null;
  private defaultActionLabel = 'SALTO';
  private contextualActionLabel: string | null = null;

  constructor(scene: Phaser.Scene, onPause?: () => void) {
    this.container = scene.add.container(0, 0).setScrollFactor(0).setDepth(900);

    // Floating horizontal joystick. Hidden until a touch lands in its zone.
    this.joystick = scene.add.container(0, 0).setScrollFactor(0).setVisible(false);
    const joystickBase = scene.add
      .circle(0, 0, JOYSTICK_BASE_RADIUS, 0x1b2340, 0.35)
      .setStrokeStyle(3, 0x00e5ff, 0.65)
      .setScrollFactor(0);
    const leftHint = new PixelText(scene, -(JOYSTICK_BASE_RADIUS - 22), 0, '◀', {
      scale: 2,
      color: 0xffffff,
    })
      .setOrigin(0.5)
      .setAlpha(0.55)
      .setScrollFactor(0);
    const rightHint = new PixelText(scene, JOYSTICK_BASE_RADIUS - 22, 0, '▶', {
      scale: 2,
      color: 0xffffff,
    })
      .setOrigin(0.5)
      .setAlpha(0.55)
      .setScrollFactor(0);
    this.joystickKnob = scene.add
      .circle(0, 0, JOYSTICK_KNOB_RADIUS, 0x007c99, 0.8)
      .setStrokeStyle(3, 0xffffff, 0.9)
      .setScrollFactor(0);
    this.joystick.add([joystickBase, leftHint, rightHint, this.joystickKnob]);
    this.container.add(this.joystick);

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
      }
      circle.setInteractive({ useHandCursor: true });
      // Phaser 4 hit-tests container children with their own scrollFactor;
      // keep it at 0 or camera scroll offsets the touch target from the button.
      circle.setScrollFactor(0);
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

    makeButton(VIEW_WIDTH - 130, VIEW_HEIGHT - 120, 68, 0x007c99, 'SALTO', 'jump', 2);

    if (onPause) {
      const pauseBg = scene.add.rectangle(VIEW_WIDTH - 14, 62, 52, 38, 0x0d0a24, 0.86)
        .setOrigin(1, 0)
        .setStrokeStyle(2, 0x00e5ff, 0.5)
        .setScrollFactor(0);
      pauseBg.setInteractive({ useHandCursor: true });
      pauseBg.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, onPause);
      const pause = new PixelText(scene, VIEW_WIDTH - 40, 81, 'II', {
        scale: 2,
        color: 0xffffff,
      }).setOrigin(0.5);
      this.container.add([pauseBg, pause]);
    }

    const pressPointer = (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]): void => {
      // Interactive buttons (jump, HUD badges, pause) keep their own pointer.
      if (currentlyOver.length > 0 || this.joystickPointerId !== null || !this.container.visible) {
        return;
      }
      if (pointer.x > JOYSTICK_ZONE_MAX_X || pointer.y < JOYSTICK_ZONE_MIN_Y) {
        return;
      }
      this.joystickPointerId = pointer.id;
      this.joystickBaseX = Phaser.Math.Clamp(
        pointer.x,
        JOYSTICK_BASE_RADIUS + JOYSTICK_EDGE_MARGIN,
        VIEW_WIDTH - JOYSTICK_BASE_RADIUS - JOYSTICK_EDGE_MARGIN,
      );
      this.joystickBaseY = Phaser.Math.Clamp(
        pointer.y,
        JOYSTICK_BASE_RADIUS + JOYSTICK_EDGE_MARGIN,
        VIEW_HEIGHT - JOYSTICK_BASE_RADIUS - JOYSTICK_EDGE_MARGIN,
      );
      this.joystick.setPosition(this.joystickBaseX, this.joystickBaseY).setVisible(true);
      this.updateJoystick(pointer.x);
    };

    const movePointer = (pointer: Phaser.Input.Pointer): void => {
      if (pointer.id === this.joystickPointerId) {
        this.updateJoystick(pointer.x);
      }
    };

    const releasePointer = (pointer: Phaser.Input.Pointer): void => {
      if (pointer.id === this.joystickPointerId) {
        this.releaseJoystick();
      }
      if (this.holders.delete(pointer.id)) {
        this.refresh();
      }
    };

    scene.input.on(Phaser.Input.Events.POINTER_DOWN, pressPointer);
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, movePointer);
    scene.input.on(Phaser.Input.Events.POINTER_UP, releasePointer);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, releasePointer);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.input.off(Phaser.Input.Events.POINTER_DOWN, pressPointer);
      scene.input.off(Phaser.Input.Events.POINTER_MOVE, movePointer);
      scene.input.off(Phaser.Input.Events.POINTER_UP, releasePointer);
      scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, releasePointer);
    });

    const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const touchDevice = scene.sys.game.device.input.touch;
    this.container.setVisible(coarsePointer || touchDevice);
  }

  private updateJoystick(pointerX: number): void {
    const dx = Phaser.Math.Clamp(pointerX - this.joystickBaseX, -JOYSTICK_TRAVEL, JOYSTICK_TRAVEL);
    // Horizontal only: the finger's vertical travel is ignored.
    this.joystickKnob.setX(dx);
    const raw = dx / JOYSTICK_TRAVEL;
    const magnitude = Math.abs(raw);
    if (magnitude <= JOYSTICK_DEADZONE) {
      this.joystickAxis = 0;
    } else {
      const scaled = Math.min((magnitude - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE), 1);
      this.joystickAxis = Math.sign(raw) * scaled;
    }
    this.refresh();
  }

  private releaseJoystick(): void {
    this.joystickPointerId = null;
    this.joystickAxis = 0;
    this.joystickKnob.setX(0);
    this.joystick.setVisible(false);
    this.refresh();
  }

  private refresh(): void {
    const held = new Set(this.holders.values());
    this.state.left = held.has('left');
    this.state.right = held.has('right');
    this.state.up = held.has('up');
    this.state.down = held.has('down');
    this.state.jump = held.has('jump');
    this.state.moveX = this.joystickAxis;
  }

  setVisible(visible: boolean): void {
    this.container.setVisible(visible);
    if (!visible) {
      this.holders.clear();
      this.releaseJoystick();
    }
  }

  setActionLabel(label: string | null): void {
    this.contextualActionLabel = label;
    this.refreshActionLabel();
  }

  setDefaultActionLabel(label: string): void {
    this.defaultActionLabel = label;
    this.refreshActionLabel();
  }

  setDownButtonVisible(_visible: boolean): void {
    // El botón de abajo se eliminó (no se usa); se mantiene el método como
    // no-op para no romper las llamadas de las escenas.
  }

  private refreshActionLabel(): void {
    if (!this.jumpLabel) {
      return;
    }
    const text = this.contextualActionLabel ?? this.defaultActionLabel;
    this.jumpLabel.setText(text).setScale(text === 'SALTO' ? 2 : 1.5);
  }
}
