import Phaser from 'phaser';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../types';
import type { BackgroundThemeData } from '../types';

interface LayerRuntime {
  sprite: Phaser.GameObjects.TileSprite;
  factor: number;
  baseY: number;
}

/** Banded, ordered-dithered pixel-art night sky (indigo top -> plum horizon). */
const SKY_STOPS: Array<[number, [number, number, number]]> = [
  [0.0, [14, 9, 42]],
  [0.3, [31, 17, 82]],
  [0.55, [58, 27, 112]],
  [0.67, [112, 48, 132]],
  [0.73, [78, 33, 110]],
  [0.82, [34, 18, 64]],
  [0.92, [15, 10, 34]],
  [1.0, [10, 7, 22]],
];
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const SKY_BANDS = 9;
const SKY_LOW_W = VIEW_WIDTH / 2;
const SKY_LOW_H = VIEW_HEIGHT / 2;

function sampleSky(t: number, stops: Array<[number, [number, number, number]]>): [number, number, number] {
  const clamped = Phaser.Math.Clamp(t, 0, 1);
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    const [t0, c0] = stops[i - 1];
    if (clamped <= t1) {
      const k = (clamped - t0) / (t1 - t0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * k),
        Math.round(c0[1] + (c1[1] - c0[1]) * k),
        Math.round(c0[2] + (c1[2] - c0[2]) * k),
      ];
    }
  }
  return stops[stops.length - 1][1];
}

function ensureSkyTexture(scene: Phaser.Scene, theme: BackgroundThemeData): string {
  const key = `bg-sky-${theme.skyId ?? theme.skyColor.toString(16)}`;
  if (scene.textures.exists(key)) {
    return key;
  }
  const tex = scene.textures.createCanvas(key, SKY_LOW_W, SKY_LOW_H);
  if (!tex) {
    return key;
  }
  const ctx = tex.context;
  const image = ctx.createImageData(SKY_LOW_W, SKY_LOW_H);
  const data = image.data;
  const stops = theme.skyStops ?? SKY_STOPS;
  const bandColors: Array<[number, number, number]> = [];
  for (let i = 0; i < SKY_BANDS; i++) {
    bandColors.push(sampleSky(i / (SKY_BANDS - 1), stops));
  }
  let p = 0;
  for (let y = 0; y < SKY_LOW_H; y++) {
    const t = y / (SKY_LOW_H - 1);
    const pos = t * (SKY_BANDS - 1);
    const base = Math.floor(pos);
    const frac = pos - base;
    for (let x = 0; x < SKY_LOW_W; x++) {
      const threshold = (BAYER4[y & 3][x & 3] + 0.5) / 16;
      const idx = Math.min(SKY_BANDS - 1, base + (frac > threshold ? 1 : 0));
      const c = bandColors[idx];
      data[p++] = c[0];
      data[p++] = c[1];
      data[p++] = c[2];
      data[p++] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  tex.refresh();
  return key;
}

/**
 * Configurable pixel-art parallax background (GDD D-008): a theme is a sky
 * colour plus a list of low-res (2x baked) TileSprite layers. The sky itself
 * is generated as flat dithered bands so it is clearly lighter than the dark
 * skyline silhouettes layered in front of it.
 */
export class ParallaxBackground {
  private readonly layers: LayerRuntime[] = [];

  constructor(scene: Phaser.Scene, theme: BackgroundThemeData) {
    scene.add.rectangle(0, 0, VIEW_WIDTH, VIEW_HEIGHT, theme.skyColor, 1)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-31);

    if (theme.showSky !== false) {
      const skyKey = ensureSkyTexture(scene, theme);
      if (scene.textures.exists(skyKey)) {
        const sky = scene.add.image(0, 0, skyKey)
          .setOrigin(0, 0)
          .setScale(2)
          .setScrollFactor(0)
          .setDepth(-30);
        sky.setVertexRoundMode('fullAuto');
      }
    }

    if (theme.showMoon !== false && scene.textures.exists('moon')) {
      const moon = scene.add.image(VIEW_WIDTH - 156, 108, 'moon')
        .setScrollFactor(0)
        .setAlpha(0.95)
        .setDepth(-25);
      moon.setVertexRoundMode('fullAuto');
    }

    for (const layer of theme.layers) {
      const frame = scene.textures.get(layer.textureKey).get();
      const sprite = scene.add
        .tileSprite(0, layer.y, VIEW_WIDTH, frame.height, layer.textureKey)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setAlpha(layer.alpha)
        .setDepth(-20 + this.layers.length * 4);
      sprite.setVertexRoundMode('fullAuto');
      this.layers.push({ sprite, factor: layer.scrollFactor, baseY: layer.y });
    }

    // Atmospheric haze between the parallax and the playfield: pushes the
    // background back so bright platforms, character and letters read as the
    // foreground layer. World themes can tune colour and strength.
    scene.add
      .rectangle(0, 0, VIEW_WIDTH, VIEW_HEIGHT, theme.hazeColor ?? 0x0a0620, theme.hazeAlpha ?? 0.28)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-11);
  }

  update(cameraScrollX: number, cameraScrollY = 0): void {
    for (const layer of this.layers) {
      layer.sprite.tilePositionX = Math.round(cameraScrollX * layer.factor);
      layer.sprite.setY(Math.round(layer.baseY - cameraScrollY * layer.factor * 0.12));
    }
  }
}
