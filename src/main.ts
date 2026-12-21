import Phaser from 'phaser';
import { BootScene } from './game/scenes/BootScene';
import { SelectorScene } from './game/scenes/SelectorScene';
import { GameScene } from './game/scenes/GameScene';
import { VIEW_HEIGHT, VIEW_WIDTH } from './game/types';
import { initMobileGate } from './mobileGate';
import './style.css';

initMobileGate();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: VIEW_WIDTH,
  height: VIEW_HEIGHT,
  parent: 'app',
  backgroundColor: '#150331',
  pixelArt: true,
  scale: {
    parent: 'app',
    mode: Phaser.Scale.FIT,
    expandParent: true,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: VIEW_WIDTH,
    height: VIEW_HEIGHT,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
      // Step once per rendered frame. With fixedStep at 60 Hz, 90/120 Hz
      // phone displays move the body on some frames and not others while the
      // camera and visual update every frame, which reads as vibration.
      fixedStep: false,
    },
  },
  input: {
    gamepad: true,
    activePointers: 3,
  },
  fps: {
    target: 60,
  },
  scene: [BootScene, SelectorScene, GameScene],
});

if (import.meta.env.DEV) {
  (window as unknown as { __game?: Phaser.Game }).__game = game;
}
