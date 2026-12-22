import Phaser from 'phaser';
import type { InputSnapshot, TouchState } from '../types';

type Key = Phaser.Input.Keyboard.Key;

interface PreviousState {
  jump: boolean;
  pause: boolean;
  restart: boolean;
  teleport: boolean;
  mute: boolean;
  exit: boolean;
}

const STICK_DEADZONE = 0.25;

export const EMPTY_TOUCH_STATE: TouchState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  moveX: 0,
};

/**
 * Single action layer for keyboard + gamepad + touch (GDD D-002).
 * Scene code only ever sees InputSnapshot; edge detection (pressed/released)
 * is centralised here by comparing held state between polls.
 */
export class CombinedInput {
  private readonly keys: Record<string, Key>;
  private readonly getTouchState: () => TouchState;
  private prev: PreviousState = { jump: false, pause: false, restart: false, teleport: false, mute: false, exit: false };

  constructor(scene: Phaser.Scene, getTouchState: () => TouchState) {
    const kb = scene.input.keyboard;
    if (!kb) {
      throw new Error('Keyboard input is not enabled');
    }
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      left: kb.addKey(K.A),
      right: kb.addKey(K.D),
      up: kb.addKey(K.W),
      down: kb.addKey(K.S),
      leftArrow: kb.addKey(K.LEFT),
      rightArrow: kb.addKey(K.RIGHT),
      upArrow: kb.addKey(K.UP),
      downArrow: kb.addKey(K.DOWN),
      jumpSpace: kb.addKey(K.SPACE),
      jumpZ: kb.addKey(K.Z),
      jumpK: kb.addKey(K.K),
      pauseEsc: kb.addKey(K.ESC),
      pauseP: kb.addKey(K.P),
      restartR: kb.addKey(K.R),
      teleportT: kb.addKey(K.T),
      muteM: kb.addKey(K.M),
      exitQ: kb.addKey(K.Q),
    };
    this.getTouchState = getTouchState;
  }

  poll(scene: Phaser.Scene): InputSnapshot {
    const k = this.keys;
    const touch = this.getTouchState();
    const pad = scene.input.gamepad?.pad1 ?? null;

    const padAxisX = pad ? Phaser.Math.Clamp(pad.leftStick.x, -1, 1) : 0;
    const padAxisY = pad ? Phaser.Math.Clamp(pad.leftStick.y, -1, 1) : 0;
    const padLeft = pad ? pad.left || padAxisX < -STICK_DEADZONE : false;
    const padRight = pad ? pad.right || padAxisX > STICK_DEADZONE : false;
    const padUp = pad ? pad.up || padAxisY < -STICK_DEADZONE : false;
    const padDown = pad ? pad.down || padAxisY > STICK_DEADZONE : false;

    let moveX = 0;
    if (k.left.isDown || k.leftArrow.isDown || touch.left || padLeft) {
      moveX -= 1;
    }
    if (k.right.isDown || k.rightArrow.isDown || touch.right || padRight) {
      moveX += 1;
    }
    if (Math.abs(touch.moveX) > Math.abs(moveX)) {
      moveX = touch.moveX;
    }
    if (Math.abs(padAxisX) > Math.abs(moveX)) {
      moveX = padAxisX;
    }

    let moveY = 0;
    if (k.up.isDown || k.upArrow.isDown || touch.up || padUp) {
      moveY -= 1;
    }
    if (k.down.isDown || k.downArrow.isDown || touch.down || padDown) {
      moveY += 1;
    }
    if (Math.abs(padAxisY) > Math.abs(moveY)) {
      moveY = padAxisY;
    }

    const jumpHeld =
      k.jumpSpace.isDown || k.jumpZ.isDown || k.jumpK.isDown || touch.jump || (pad?.A ?? false);
    // Standard-mapping Start button is index 9; the Phaser 4 typings expose
    // no named property for it on Gamepad.
    const pauseHeld =
      k.pauseEsc.isDown || k.pauseP.isDown || (pad?.isButtonDown(9) ?? false);

    const snapshot: InputSnapshot = {
      moveX: Phaser.Math.Clamp(moveX, -1, 1),
      moveY: Phaser.Math.Clamp(moveY, -1, 1),
      jumpHeld,
      jumpPressed: jumpHeld && !this.prev.jump,
      jumpReleased: !jumpHeld && this.prev.jump,
      pausePressed: pauseHeld && !this.prev.pause,
      restartPressed: k.restartR.isDown && !this.prev.restart,
      testTeleportPressed: k.teleportT.isDown && !this.prev.teleport,
      muteTogglePressed: k.muteM.isDown && !this.prev.mute,
      exitPressed: k.exitQ.isDown && !this.prev.exit,
    };

    this.prev = {
      jump: jumpHeld,
      pause: pauseHeld,
      restart: k.restartR.isDown,
      teleport: k.teleportT.isDown,
      mute: k.muteM.isDown,
      exit: k.exitQ.isDown,
    };
    return snapshot;
  }
}
