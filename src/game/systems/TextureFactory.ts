import Phaser from 'phaser';

/**
 * Pixel-art artwork generated procedurally at boot (GDD D-007/D-011):
 * no PNG files, no tilesets. World textures are drawn on a low-res grid and
 * baked at 2x (each art pixel = 2 logical px, tile = 64 px) so every edge
 * lands on whole pixels and matches the pixel font and chunky backgrounds.
 */
type DrawFn = (g: Phaser.GameObjects.Graphics) => void;

function bake(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: DrawFn,
  scale = 1,
): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const g = scene.make.graphics({ x: 0, y: 0 });
  if (scale !== 1) {
    g.scaleCanvas(scale, scale);
  }
  draw(g);
  g.generateTexture(key, Math.round(width * scale), Math.round(height * scale));
  g.destroy();
}

/**
 * Dissolves the bottom rows of a baked parallax layer into an ordered-dither
 * fade. Background layers otherwise end on a hard horizontal edge in pits
 * where the screen shows below the landscape horizon; fading them lets the
 * layer behind (or the sky gradient) show through in pixel-art steps.
 */
function fadeTextureBottom(scene: Phaser.Scene, key: string, rows: number): void {
  if (!scene.textures || typeof scene.textures.get !== 'function' || !scene.textures.exists(key)) {
    return;
  }
  const source = scene.textures.get(key).getSourceImage();
  if (typeof HTMLCanvasElement === 'undefined' || !(source instanceof HTMLCanvasElement)) {
    return;
  }
  const ctx = source.getContext('2d');
  if (!ctx) {
    return;
  }
  const w = source.width;
  const h = source.height;
  const fadeRows = Math.min(rows, h);
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  for (let y = h - fadeRows; y < h; y++) {
    const progress = (y - (h - fadeRows)) / fadeRows;
    for (let x = 0; x < w; x++) {
      // 2× baked art: use the low-res pixel grid so the dither cells match the
      // sky's checker dithering and stay periodic across the 1024px tile.
      const threshold = (BAYER4[(y >> 1) & 3][(x >> 1) & 3] + 0.5) / 16;
      if (threshold >= 1 - progress) {
        d[(y * w + x) * 4 + 3] = 0;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  (scene.textures.get(key) as unknown as Phaser.Textures.CanvasTexture).refresh();
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/**
 * Adds a crisp 1px silhouette outline around every opaque pixel of an already
 * baked texture (used on character frames so they read against the dark
 * parallax background without changing the art or the collision box).
 */
function addOutline(scene: Phaser.Scene, key: string, color: number): void {
  if (!scene.textures || typeof scene.textures.get !== 'function' || !scene.textures.exists(key)) {
    return;
  }
  const source = scene.textures.get(key).getSourceImage();
  if (typeof HTMLCanvasElement === 'undefined' || !(source instanceof HTMLCanvasElement)) {
    return;
  }
  const ctx = source.getContext('2d');
  if (!ctx) {
    return;
  }
  const w = source.width;
  const h = source.height;
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  const alphaAt = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : d[(y * w + x) * 4 + 3];
  const border: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] !== 0) {
        continue;
      }
      if (alphaAt(x - 1, y) > 0 || alphaAt(x + 1, y) > 0 || alphaAt(x, y - 1) > 0 || alphaAt(x, y + 1) > 0) {
        border.push(i);
      }
    }
  }
  const r = (color >> 16) & 0xff;
  const gC = (color >> 8) & 0xff;
  const b = color & 0xff;
  for (const i of border) {
    d[i] = r;
    d[i + 1] = gC;
    d[i + 2] = b;
    d[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  (scene.textures.get(key) as unknown as Phaser.Textures.CanvasTexture).refresh();
}

function rect(g: Phaser.GameObjects.Graphics, color: number, x: number, y: number, w: number, h: number): void {
  g.fillStyle(color, 1);
  g.fillRect(x, y, w, h);
}

/** Translucent pixel rectangle for glass/crystal and soft atmospheric shapes. */
function rectA(
  g: Phaser.GameObjects.Graphics,
  color: number,
  alpha: number,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  g.fillStyle(color, alpha);
  g.fillRect(x, y, w, h);
}

/** Crisp pixel circle (one fillRect per pixel, no antialiased canvas arcs). */
function pixelCircle(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, color: number): void {
  g.fillStyle(color, 1);
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r2) {
        g.fillRect(x, y, 1, 1);
      }
    }
  }
}

/** Rectangle with the four corner pixels removed (chunky pixel chamfer). */
function chamferRect(g: Phaser.GameObjects.Graphics, color: number, x: number, y: number, w: number, h: number): void {
  rect(g, color, x + 1, y, w - 2, h);
  rect(g, color, x, y + 1, 2, h - 2);
  rect(g, color, x + w - 2, y + 1, 2, h - 2);
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ---------------------------------------------------------------------------
// Platforms: bright neon cap + mid-blue body so they always read as the
// foreground layer against the much darker skyline.
// ---------------------------------------------------------------------------
const CAP_CYAN = 0x00e5ff;
const CAP_CYAN_HI = 0xc8fcff;
const CAP_CYAN_SHADE = 0x008fae;
const CAP_MAGENTA = 0xff2e88;
const CAP_MAGENTA_HI = 0xffc2dd;
const CAP_MAGENTA_SHADE = 0xb01a5c;
const INK = 0x050a1c;

function drawPlatformTop(g: Phaser.GameObjects.Graphics, variant: number): void {
  rect(g, 0x1c2b60, 0, 8, 32, 24);
  // Subtle panel detail (two tones only: calm, not noisy).
  if (variant === 0) {
    rect(g, 0x101a44, 15, 10, 1, 21);
    rect(g, 0x101a44, 0, 23, 32, 1);
    rect(g, 0x243a7a, 4, 12, 9, 8);
    rect(g, 0x00e5ff, 24, 14, 3, 3);
    rect(g, 0x8fa3c8, 25, 15, 1, 1);
  } else if (variant === 1) {
    rect(g, 0x101a44, 0, 13, 32, 1);
    rect(g, 0x101a44, 10, 9, 1, 4);
    rect(g, 0x243a7a, 4, 16, 10, 8);
    rect(g, 0x243a7a, 19, 19, 9, 6);
    rect(g, 0x8fa3c8, 5, 17, 2, 2);
    rect(g, 0x8fa3c8, 27, 14, 2, 2);
  } else {
    rect(g, 0x101a44, 0, 22, 32, 1);
    rect(g, 0x101a44, 4, 12, 2, 7);
    rect(g, 0x101a44, 8, 12, 2, 7);
    rect(g, 0x101a44, 12, 12, 2, 7);
    rect(g, 0xff2e88, 24, 14, 3, 3);
    rect(g, 0x243a7a, 18, 24, 10, 5);
  }
  rect(g, 0x101a44, 0, 30, 32, 2);
  // Metal cap with neon edge.
  rect(g, INK, 0, 8, 32, 1);
  rect(g, CAP_CYAN_SHADE, 0, 6, 32, 2);
  rect(g, CAP_CYAN, 0, 1, 32, 5);
  rect(g, CAP_CYAN_HI, 0, 0, 32, 1);
}

function drawPlatformOnewayTop(g: Phaser.GameObjects.Graphics): void {
  rect(g, 0x1d1538, 0, 8, 32, 24);
  rect(g, 0x2a1f52, 4, 13, 8, 2);
  rect(g, 0x2a1f52, 6, 15, 8, 2);
  rect(g, 0x8fa3c8, 4, 20, 2, 2);
  rect(g, 0x8fa3c8, 26, 20, 2, 2);
  // Magenta under-glow: one-way platforms read as floating.
  rect(g, 0x7a1a50, 0, 28, 32, 4);
  rect(g, CAP_MAGENTA, 0, 29, 32, 2);
  // Cap.
  rect(g, INK, 0, 8, 32, 1);
  rect(g, CAP_MAGENTA_SHADE, 0, 6, 32, 2);
  rect(g, CAP_MAGENTA, 0, 1, 32, 5);
  rect(g, CAP_MAGENTA_HI, 0, 0, 32, 1);
}

function drawPlatformBody(g: Phaser.GameObjects.Graphics): void {
  rect(g, 0x1c2b60, 0, 0, 32, 32);
  rect(g, 0x223570, 2, 2, 12, 10);
  rect(g, 0x223570, 18, 18, 12, 10);
  rect(g, 0x101a44, 0, 13, 32, 1);
  rect(g, 0x101a44, 15, 0, 1, 13);
  rect(g, 0x101a44, 7, 14, 1, 18);
  rect(g, 0x101a44, 23, 14, 1, 18);
  rect(g, 0x101a44, 0, 31, 32, 1);
}

function drawMovingPlatform(g: Phaser.GameObjects.Graphics): void {
  rect(g, 0x23346e, 0, 8, 32, 24);
  rect(g, 0x101a44, 0, 22, 32, 1);
  rect(g, 0xffd54f, 4, 15, 4, 4);
  rect(g, 0xffd54f, 14, 15, 4, 4);
  rect(g, 0xffd54f, 24, 15, 4, 4);
  rect(g, 0xff2e88, 0, 29, 32, 3);
  rect(g, INK, 0, 8, 32, 1);
  rect(g, CAP_CYAN_SHADE, 0, 6, 32, 2);
  rect(g, CAP_CYAN, 0, 1, 32, 5);
  rect(g, CAP_CYAN_HI, 0, 0, 32, 1);
}

// ---------------------------------------------------------------------------
// World 1 · Mi Jardín: sunlit soil, light timber, stone and leafy grass.
// ---------------------------------------------------------------------------
const GA_INK = 0x26382b;
const GA_GRASS_HI = 0xd8f3a6;
const GA_GRASS = 0x8ed27d;
const GA_GRASS_SHADE = 0x4f9b66;
const GA_LEAF = 0x3f8458;
const GA_LEAF_HI = 0x77c47a;
const GA_SOIL = 0x9c6b4a;
const GA_SOIL_HI = 0xbe895f;
const GA_SOIL_SHADE = 0x7a4e36;
const GA_SOIL_DEEP = 0x5a3828;
const GA_WOOD = 0xc89a6a;
const GA_WOOD_HI = 0xe6c08e;
const GA_WOOD_SHADE = 0x9a6f4a;
const GA_STONE = 0xd9c89f;
const GA_STONE_HI = 0xf1e4c2;
const GA_STONE_SHADE = 0xb29e78;
const GA_MORTAR = 0x6b6450;
const GA_MOSS = 0x5aa36b;
const GA_MOSS_HI = 0x9bd88f;
const GA_PINK = 0xf29bc0;
const GA_PINK_HI = 0xffe0ee;
const GA_YELLOW = 0xf7c95c;
const GA_YELLOW_HI = 0xfff1b8;
const GA_WHITE = 0xfff7e8;

function drawFlower(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  color: number,
  center: number,
): void {
  rect(g, GA_LEAF, x, y + 1, 1, 2);
  rect(g, color, x - 1, y, 3, 1);
  rect(g, color, x, y - 1, 1, 3);
  rect(g, center, x, y, 1, 1);
}

function drawGardenCap(g: Phaser.GameObjects.Graphics, variant: number): void {
  rect(g, GA_INK, 0, 8, 32, 1);
  rect(g, GA_GRASS_SHADE, 0, 6, 32, 2);
  rect(g, GA_GRASS, 0, 1, 32, 5);
  rect(g, GA_GRASS_HI, 0, 0, 32, 1);
  // Grass blades: calm, deterministic tufts by variant.
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(hash(variant * 13.7 + i * 4.3) * 30);
    rect(g, GA_GRASS_SHADE, x, 5, 1, 1);
    rect(g, GA_GRASS_HI, (x + 11) % 30, 1, 2, 1);
  }
  if (variant === 0) {
    drawFlower(g, 23, 3, GA_YELLOW, GA_YELLOW_HI);
    rect(g, GA_LEAF, 5, 4, 2, 1);
    rect(g, GA_LEAF_HI, 6, 3, 1, 1);
  } else if (variant === 1) {
    drawFlower(g, 8, 3, GA_PINK, GA_PINK_HI);
    rect(g, GA_LEAF, 25, 4, 2, 1);
    rect(g, GA_LEAF_HI, 24, 3, 1, 1);
  } else {
    drawFlower(g, 17, 3, GA_WHITE, GA_YELLOW_HI);
    rect(g, GA_LEAF, 27, 4, 2, 1);
  }
}

function drawGardenTop(g: Phaser.GameObjects.Graphics, variant: number): void {
  rect(g, GA_SOIL, 0, 8, 32, 24);
  rect(g, GA_SOIL_SHADE, 0, 8, 32, 2);
  rect(g, GA_SOIL_HI, 0, 11, 32, 1);
  rect(g, GA_SOIL_DEEP, 0, 30, 32, 2);
  if (variant === 0) {
    rect(g, GA_STONE_SHADE, 6, 20, 9, 7);
    rect(g, GA_STONE, 5, 19, 9, 7);
    rect(g, GA_STONE_HI, 5, 19, 7, 1);
    rect(g, GA_STONE_HI, 5, 20, 2, 3);
    rect(g, GA_WOOD_SHADE, 22, 13, 1, 9);
    rect(g, GA_WOOD_HI, 23, 14, 5, 2);
    rect(g, GA_SOIL_HI, 20, 25, 7, 2);
  } else if (variant === 1) {
    rect(g, GA_WOOD_SHADE, 3, 14, 16, 1);
    rect(g, GA_WOOD_HI, 4, 16, 14, 2);
    rect(g, GA_SOIL_SHADE, 6, 19, 11, 1);
    rect(g, GA_STONE_SHADE, 21, 21, 7, 6);
    rect(g, GA_STONE, 20, 20, 7, 6);
    rect(g, GA_STONE_HI, 20, 20, 5, 1);
    rect(g, GA_SOIL_HI, 4, 24, 9, 2);
    rect(g, GA_SOIL_DEEP, 18, 28, 8, 1);
  } else {
    rect(g, GA_WOOD_SHADE, 13, 12, 1, 12);
    rect(g, GA_WOOD_HI, 14, 14, 8, 2);
    rect(g, GA_STONE_SHADE, 4, 17, 7, 6);
    rect(g, GA_STONE, 3, 16, 7, 6);
    rect(g, GA_STONE_HI, 3, 16, 5, 1);
    rect(g, GA_SOIL_DEEP, 22, 16, 1, 7);
    rect(g, GA_SOIL_DEEP, 23, 22, 5, 1);
    rect(g, GA_SOIL_HI, 16, 25, 10, 2);
  }
  drawGardenCap(g, variant);
}

function drawGardenBody(g: Phaser.GameObjects.Graphics): void {
  rect(g, GA_SOIL, 0, 0, 32, 32);
  rect(g, GA_SOIL_SHADE, 0, 0, 32, 1);
  rect(g, GA_SOIL_HI, 3, 4, 9, 2);
  rect(g, GA_SOIL_SHADE, 18, 6, 9, 1);
  rect(g, GA_SOIL_SHADE, 0, 15, 32, 1);
  rect(g, GA_SOIL_HI, 11, 16, 11, 1);
  rect(g, GA_SOIL_SHADE, 8, 23, 1, 6);
  rect(g, GA_SOIL_DEEP, 0, 30, 32, 2);
  rect(g, GA_STONE_SHADE, 21, 21, 6, 5);
  rect(g, GA_STONE, 20, 20, 6, 5);
  rect(g, GA_STONE_HI, 20, 20, 4, 1);
}

function drawGardenWallBody(g: Phaser.GameObjects.Graphics): void {
  // Light stone blocks in running bond with moss and hanging ivy.
  rect(g, GA_MORTAR, 0, 0, 32, 32);
  rect(g, GA_STONE, 1, 1, 13, 8);
  rect(g, GA_STONE_HI, 1, 1, 12, 1);
  rect(g, GA_STONE_SHADE, 1, 8, 13, 1);
  rect(g, GA_STONE, 16, 1, 15, 8);
  rect(g, GA_STONE_HI, 16, 1, 13, 1);
  rect(g, GA_STONE_SHADE, 16, 8, 15, 1);

  rect(g, GA_STONE, 1, 11, 19, 9);
  rect(g, GA_STONE_HI, 1, 11, 17, 1);
  rect(g, GA_STONE_SHADE, 1, 19, 19, 1);
  rect(g, GA_STONE, 22, 11, 9, 9);
  rect(g, GA_STONE_HI, 22, 11, 7, 1);
  rect(g, GA_STONE_SHADE, 22, 19, 9, 1);

  rect(g, GA_STONE, 1, 22, 13, 8);
  rect(g, GA_STONE_HI, 1, 22, 12, 1);
  rect(g, GA_STONE_SHADE, 1, 29, 13, 1);
  rect(g, GA_STONE, 16, 22, 15, 8);
  rect(g, GA_STONE_HI, 16, 22, 13, 1);
  rect(g, GA_STONE_SHADE, 16, 29, 15, 1);

  // Moss in the mortar and an ivy vine trailing down the right side.
  rect(g, GA_MOSS, 13, 9, 4, 2);
  rect(g, GA_MOSS_HI, 14, 9, 2, 1);
  rect(g, GA_MOSS, 2, 9, 5, 1);
  rect(g, GA_MOSS, 23, 20, 5, 2);
  rect(g, GA_MOSS_HI, 24, 20, 2, 1);
  rect(g, GA_LEAF, 24, 3, 2, 12);
  rect(g, GA_LEAF_HI, 24, 3, 1, 4);
  rect(g, GA_MOSS, 26, 6, 3, 2);
  rect(g, GA_MOSS_HI, 27, 6, 2, 1);
  rect(g, GA_MOSS, 21, 11, 3, 2);
  rect(g, GA_LEAF_HI, 22, 11, 2, 1);
  rect(g, GA_MOSS, 25, 15, 3, 2);
  rect(g, GA_MOSS_HI, 26, 15, 2, 1);
  rect(g, GA_LEAF, 12, 25, 3, 2);
  rect(g, GA_LEAF_HI, 12, 25, 2, 1);
}

function drawGardenOnewayTop(g: Phaser.GameObjects.Graphics): void {
  // Floating leaf-topped timber plank (transparent beneath).
  rect(g, GA_GRASS_HI, 0, 0, 32, 1);
  rect(g, GA_GRASS, 0, 1, 32, 4);
  rect(g, GA_GRASS_SHADE, 0, 5, 32, 2);
  rect(g, GA_INK, 0, 7, 32, 1);
  rect(g, GA_WOOD, 0, 8, 32, 5);
  rect(g, GA_WOOD_HI, 2, 9, 10, 1);
  rect(g, GA_WOOD_HI, 17, 11, 9, 1);
  rect(g, GA_WOOD_SHADE, 12, 9, 1, 4);
  rect(g, GA_WOOD_SHADE, 25, 8, 1, 5);
  rect(g, GA_WOOD_SHADE, 0, 13, 32, 1);
  rect(g, GA_INK, 0, 14, 32, 1);
  // Leaf fringe and a dangling vine.
  rect(g, GA_LEAF_HI, 4, 2, 5, 1);
  rect(g, GA_LEAF, 21, 3, 5, 1);
  rect(g, GA_LEAF, 6, 15, 2, 3);
  rect(g, GA_LEAF_HI, 6, 15, 1, 2);
  rect(g, GA_LEAF, 7, 18, 1, 2);
  rect(g, GA_LEAF, 23, 15, 3, 2);
  rect(g, GA_LEAF_HI, 23, 15, 2, 1);
  rect(g, GA_MOSS, 14, 6, 2, 1);
}

function drawGardenMoving(g: Phaser.GameObjects.Graphics): void {
  // Timber lift with trailing vines and a blossom, still capped like ground.
  rect(g, GA_WOOD, 0, 8, 32, 24);
  rect(g, GA_WOOD_SHADE, 0, 8, 32, 2);
  rect(g, GA_WOOD_HI, 3, 12, 12, 2);
  rect(g, GA_WOOD_SHADE, 16, 11, 1, 9);
  rect(g, GA_WOOD_SHADE, 8, 20, 1, 8);
  rect(g, GA_WOOD_HI, 17, 18, 10, 2);
  rect(g, GA_WOOD_SHADE, 0, 24, 32, 1);
  rect(g, GA_SOIL_DEEP, 0, 30, 32, 2);
  // Vine and leaves along the body.
  rect(g, GA_LEAF, 13, 10, 2, 14);
  rect(g, GA_LEAF, 9, 14, 4, 2);
  rect(g, GA_LEAF_HI, 9, 14, 3, 1);
  rect(g, GA_MOSS, 15, 19, 4, 2);
  rect(g, GA_MOSS_HI, 16, 19, 2, 1);
  rect(g, GA_LEAF, 26, 13, 3, 2);
  rect(g, GA_LEAF_HI, 26, 13, 2, 1);
  drawFlower(g, 22, 22, GA_YELLOW, GA_YELLOW_HI);
  drawFlower(g, 6, 21, GA_PINK, GA_PINK_HI);
  drawGardenCap(g, 1);
}

function drawGardenBulkhead(g: Phaser.GameObjects.Graphics): void {
  // Garden room bulkhead: framed stone blocks with moss and ivy.
  rect(g, GA_INK, 0, 0, 32, 32);
  rect(g, GA_STONE_SHADE, 1, 1, 30, 30);
  rect(g, GA_STONE, 2, 2, 28, 28);
  rect(g, GA_STONE_HI, 2, 2, 27, 1);
  rect(g, GA_MORTAR, 2, 14, 28, 1);
  rect(g, GA_MORTAR, 15, 2, 1, 12);
  rect(g, GA_MORTAR, 15, 15, 1, 15);
  rect(g, GA_MORTAR, 7, 15, 1, 15);
  rect(g, GA_STONE_HI, 3, 4, 11, 1);
  rect(g, GA_STONE_HI, 17, 4, 11, 1);
  rect(g, GA_STONE_SHADE, 2, 28, 28, 2);
  rect(g, GA_STONE_HI, 3, 17, 3, 1);
  rect(g, GA_STONE_HI, 16, 17, 3, 1);
  rect(g, GA_MOSS, 4, 13, 9, 2);
  rect(g, GA_MOSS_HI, 6, 13, 4, 1);
  rect(g, GA_LEAF, 23, 4, 2, 11);
  rect(g, GA_LEAF_HI, 23, 4, 1, 4);
  rect(g, GA_MOSS, 25, 8, 4, 2);
  rect(g, GA_MOSS_HI, 26, 8, 2, 1);
  rect(g, GA_MOSS, 20, 13, 4, 2);
  rect(g, GA_LEAF_HI, 21, 13, 2, 1);
  rect(g, GA_MOSS, 8, 27, 5, 2);
  rect(g, GA_MOSS_HI, 9, 27, 2, 1);
}

// ---------------------------------------------------------------------------
// World 3 · Galaxia Peligrosa: dark alloy, ribbed hulls and glowing crystal.
// ---------------------------------------------------------------------------
const GX_INK = 0x080a1c;
const GX_METAL = 0x1d2448;
const GX_METAL_HI = 0x303b6a;
const GX_METAL_SHADE = 0x121634;
const GX_METAL_DEEP = 0x0b0e24;
const GX_RIB = 0x3d4a86;
const GX_RIB_HI = 0x6678bd;
const GX_CYAN = 0x38e8ff;
const GX_CYAN_HI = 0xc8fbff;
const GX_CYAN_SHADE = 0x1782a8;
const GX_VIOLET = 0x8b6cff;
const GX_VIOLET_HI = 0xd8c9ff;
const GX_VIOLET_SHADE = 0x4b35ae;
const GX_ENERGY = 0x62ffd0;

function drawCrystal(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  color: number,
  hi: number,
  shade: number,
): void {
  // 5px-wide, 9px-tall tapered crystal with tip at (x, y).
  rect(g, shade, x - 2, y + 3, 5, 6);
  rect(g, color, x - 2, y + 2, 5, 4);
  rect(g, color, x - 1, y + 1, 3, 1);
  rect(g, color, x, y, 1, 1);
  rect(g, hi, x - 1, y + 1, 1, 5);
  rect(g, hi, x - 2, y + 2, 1, 2);
}

function drawGalaxyCap(g: Phaser.GameObjects.Graphics, variant: number): void {
  rect(g, GX_INK, 0, 8, 32, 1);
  rect(g, GX_VIOLET_SHADE, 0, 6, 32, 2);
  rect(g, GX_VIOLET, 0, 4, 32, 2);
  rect(g, GX_CYAN_SHADE, 0, 3, 32, 1);
  rect(g, GX_CYAN, 0, 1, 32, 2);
  rect(g, GX_CYAN_HI, 0, 0, 32, 1);
  if (variant === 0) {
    rect(g, GX_VIOLET_HI, 5, 2, 3, 3);
    rect(g, GX_METAL_SHADE, 13, 1, 1, 5);
    rect(g, GX_VIOLET_HI, 25, 2, 3, 2);
  } else if (variant === 1) {
    rect(g, GX_METAL_SHADE, 9, 1, 1, 5);
    rect(g, GX_METAL_SHADE, 22, 1, 1, 5);
    rect(g, GX_VIOLET_HI, 14, 2, 2, 3);
    rect(g, GX_CYAN_HI, 28, 2, 2, 2);
  } else {
    rect(g, GX_METAL_SHADE, 16, 1, 1, 5);
    rect(g, GX_VIOLET_HI, 3, 2, 2, 3);
    rect(g, GX_VIOLET_HI, 20, 2, 3, 2);
    rect(g, GX_CYAN_HI, 27, 2, 2, 2);
  }
}

function drawGalaxyTop(g: Phaser.GameObjects.Graphics, variant: number): void {
  rect(g, GX_METAL, 0, 8, 32, 24);
  rect(g, GX_METAL_SHADE, 0, 8, 32, 2);
  rect(g, GX_METAL_DEEP, 0, 30, 32, 2);
  if (variant === 0) {
    rect(g, GX_METAL_DEEP, 15, 10, 1, 20);
    rect(g, GX_METAL_HI, 4, 12, 8, 5);
    rect(g, GX_RIB, 5, 13, 2, 2);
    rect(g, GX_CYAN, 23, 15, 4, 2);
    rect(g, GX_CYAN_HI, 24, 15, 2, 1);
    rect(g, GX_METAL_DEEP, 6, 24, 20, 1);
  } else if (variant === 1) {
    rect(g, GX_METAL_DEEP, 0, 13, 32, 1);
    rect(g, GX_METAL_DEEP, 10, 9, 1, 5);
    rect(g, GX_METAL_HI, 4, 16, 9, 6);
    rect(g, GX_RIB, 5, 17, 2, 2);
    rect(g, GX_VIOLET, 20, 17, 4, 2);
    rect(g, GX_VIOLET_HI, 21, 17, 2, 1);
    rect(g, GX_METAL_DEEP, 18, 23, 11, 1);
  } else {
    rect(g, GX_METAL_DEEP, 0, 22, 32, 1);
    rect(g, GX_METAL_HI, 18, 23, 10, 4);
    rect(g, GX_METAL_DEEP, 5, 11, 1, 8);
    rect(g, GX_VIOLET, 23, 24, 2, 2);
    rect(g, GX_RIB_HI, 20, 24, 2, 2);
  }
  drawGalaxyCap(g, variant);
}
function drawGalaxyBody(g: Phaser.GameObjects.Graphics): void {
  rect(g, GX_METAL, 0, 0, 32, 32);
  rect(g, GX_METAL_SHADE, 0, 0, 32, 2);
  rect(g, GX_METAL_HI, 2, 4, 12, 6);
  rect(g, GX_METAL_HI, 18, 18, 11, 8);
  rect(g, GX_METAL_DEEP, 0, 13, 32, 1);
  rect(g, GX_METAL_DEEP, 15, 2, 1, 11);
  rect(g, GX_METAL_DEEP, 8, 14, 1, 18);
  rect(g, GX_METAL_DEEP, 23, 14, 1, 18);
  rect(g, GX_METAL_DEEP, 0, 30, 32, 2);
  rect(g, GX_RIB, 4, 6, 2, 2);
  rect(g, GX_RIB_HI, 21, 21, 2, 2);
  rect(g, GX_VIOLET_SHADE, 18, 4, 6, 2);
}

function drawGalaxyWallBody(g: Phaser.GameObjects.Graphics): void {
  // Cosmic alloy wall: vertical structural ribs plus embedded crystals.
  rect(g, GX_INK, 0, 0, 32, 32);
  rect(g, GX_METAL_SHADE, 0, 0, 32, 32);
  rect(g, GX_METAL, 2, 0, 9, 32);
  rect(g, GX_METAL, 14, 0, 10, 32);
  rect(g, GX_METAL, 27, 0, 5, 32);
  // Vertical ribs.
  for (const x of [3, 12, 24]) {
    rect(g, GX_RIB, x, 0, 2, 32);
    rect(g, GX_RIB_HI, x, 0, 1, 32);
  }
  // Horizontal braces.
  rect(g, GX_METAL_DEEP, 0, 5, 32, 2);
  rect(g, GX_METAL_HI, 0, 7, 32, 1);
  rect(g, GX_METAL_DEEP, 0, 24, 32, 2);
  rect(g, GX_METAL_HI, 0, 26, 32, 1);
  rect(g, GX_METAL_DEEP, 6, 15, 18, 1);
  // Embedded crystals seated in dark sockets.
  rect(g, GX_METAL_DEEP, 14, 10, 9, 11);
  drawCrystal(g, 18, 11, GX_CYAN, GX_CYAN_HI, GX_CYAN_SHADE);
  rect(g, GX_METAL_DEEP, 7, 19, 5, 4);
  rect(g, GX_VIOLET, 9, 20, 2, 2);
  rect(g, GX_VIOLET_HI, 9, 20, 1, 1);
  rect(g, GX_METAL_DEEP, 28, 9, 3, 4);
  rect(g, GX_VIOLET, 29, 10, 2, 2);
  rect(g, GX_VIOLET_HI, 29, 10, 1, 1);
  // Small glowing rivets.
  rect(g, GX_ENERGY, 4, 29, 1, 1);
  rect(g, GX_CYAN, 15, 3, 1, 1);
}

function drawGalaxyOnewayTop(g: Phaser.GameObjects.Graphics): void {
  // Translucent crystal shelf: luminous rim, faceted glass and hanging points.
  rect(g, GX_CYAN_HI, 0, 0, 32, 1);
  rect(g, GX_CYAN, 0, 1, 32, 3);
  rect(g, GX_VIOLET, 0, 4, 32, 3);
  rectA(g, GX_VIOLET_SHADE, 0.92, 0, 7, 32, 3);
  rectA(g, GX_CYAN_SHADE, 0.72, 0, 10, 32, 3);
  rect(g, GX_VIOLET_SHADE, 0, 13, 32, 1);
  // Facet highlights.
  rectA(g, GX_CYAN_HI, 0.5, 4, 3, 2, 8);
  rectA(g, GX_CYAN_HI, 0.42, 13, 4, 1, 8);
  rectA(g, GX_CYAN_HI, 0.42, 21, 3, 2, 9);
  rectA(g, GX_VIOLET_HI, 0.55, 28, 4, 1, 7);
  // Hanging crystal tips.
  rectA(g, GX_CYAN, 0.85, 5, 14, 4, 2);
  rectA(g, GX_CYAN, 0.7, 6, 16, 2, 2);
  rectA(g, GX_CYAN, 0.55, 7, 18, 1, 1);
  rectA(g, GX_VIOLET, 0.85, 21, 14, 4, 2);
  rectA(g, GX_VIOLET, 0.7, 22, 16, 2, 3);
  rectA(g, GX_VIOLET, 0.55, 23, 19, 1, 1);
  rectA(g, GX_VIOLET_HI, 0.8, 14, 12, 2, 2);
}

function drawGalaxyMoving(g: Phaser.GameObjects.Graphics): void {
  // Alloy lift with three glowing energy cells and a thruster underside.
  rect(g, GX_METAL, 0, 8, 32, 24);
  rect(g, GX_METAL_SHADE, 0, 8, 32, 2);
  rect(g, GX_METAL_DEEP, 0, 11, 32, 1);
  rect(g, GX_METAL_DEEP, 0, 24, 32, 1);
  rect(g, GX_METAL_HI, 2, 12, 8, 2);
  rect(g, GX_METAL_HI, 22, 12, 8, 2);
  // Energy cells.
  rect(g, GX_METAL_DEEP, 4, 14, 7, 8);
  rect(g, GX_METAL_DEEP, 13, 14, 7, 8);
  rect(g, GX_METAL_DEEP, 22, 14, 7, 8);
  rect(g, GX_CYAN, 5, 15, 5, 6);
  rect(g, GX_CYAN_HI, 6, 16, 2, 2);
  rect(g, GX_VIOLET, 14, 15, 5, 6);
  rect(g, GX_VIOLET_HI, 15, 16, 2, 2);
  rect(g, GX_ENERGY, 23, 15, 5, 6);
  rect(g, GX_CYAN_HI, 24, 16, 2, 2);
  // Thruster glow on the underside.
  rect(g, GX_CYAN_SHADE, 0, 27, 32, 2);
  rect(g, GX_CYAN, 4, 29, 8, 2);
  rect(g, GX_VIOLET, 13, 29, 6, 2);
  rect(g, GX_CYAN, 20, 29, 8, 2);
  rect(g, GX_CYAN_HI, 6, 28, 3, 1);
  rect(g, GX_CYAN_HI, 22, 28, 3, 1);
  rect(g, GX_METAL_DEEP, 0, 31, 32, 1);
  drawGalaxyCap(g, 2);
}

function drawGalaxyBulkhead(g: Phaser.GameObjects.Graphics): void {
  // Galaxy room bulkhead: ribbed alloy frame around a crystal core.
  rect(g, GX_INK, 0, 0, 32, 32);
  rect(g, GX_METAL_SHADE, 1, 1, 30, 30);
  rect(g, GX_METAL, 3, 3, 26, 26);
  rect(g, GX_METAL_HI, 3, 3, 26, 1);
  rect(g, GX_RIB, 5, 4, 2, 24);
  rect(g, GX_RIB_HI, 5, 4, 1, 24);
  rect(g, GX_RIB, 25, 4, 2, 24);
  rect(g, GX_RIB_HI, 25, 4, 1, 24);
  rect(g, GX_METAL_DEEP, 7, 8, 18, 2);
  rect(g, GX_METAL_HI, 7, 10, 18, 1);
  rect(g, GX_METAL_DEEP, 7, 23, 18, 2);
  rect(g, GX_METAL_HI, 7, 25, 18, 1);
  rect(g, GX_METAL_DEEP, 9, 6, 14, 20);
  rectA(g, GX_VIOLET_SHADE, 0.5, 10, 7, 12, 18);
  rectA(g, GX_CYAN_SHADE, 0.4, 11, 7, 4, 18);
  drawCrystal(g, 16, 9, GX_CYAN, GX_CYAN_HI, GX_CYAN_SHADE);
  rect(g, GX_VIOLET, 11, 19, 2, 3);
  rect(g, GX_VIOLET_HI, 11, 19, 1, 1);
  rect(g, GX_VIOLET, 20, 15, 2, 4);
  rect(g, GX_VIOLET_HI, 20, 15, 1, 2);
  rect(g, GX_ENERGY, 8, 14, 1, 2);
  rect(g, GX_ENERGY, 23, 20, 1, 2);
}

// ---------------------------------------------------------------------------
// Hazards, checkpoint, door, collectibles, sign
// ---------------------------------------------------------------------------
function drawSpikes(g: Phaser.GameObjects.Graphics, frame = 0): void {
  const pulse = frame % 3;
  const blade = pulse === 1 ? 0xff5fa6 : 0xff2e88;
  const mid = pulse === 1 ? 0xffd0e6 : 0xff9ec7;
  const core = pulse === 1 ? 0xffffff : 0xffc2dd;
  const lamp = pulse === 0 ? 0x7a1a50 : pulse === 1 ? 0xff2e88 : 0xff9ec7;

  rect(g, 0x120c2e, 0, 18, 32, 6);
  rect(g, 0x2a1f5c, 0, 18, 32, 1);
  rect(g, 0x080516, 0, 23, 32, 1);
  rect(g, lamp, 3, 20, 2, 2);
  rect(g, lamp, 27, 20, 2, 2);
  // Traveling energy band along the laser blades.
  const bandY = 4 + pulse * 5;
  for (let i = 0; i < 4; i++) {
    const cx = i * 8 + 4;
    for (let y = 2; y <= 17; y++) {
      const half = Math.min(4, Math.floor((y - 2) / 2) + 1);
      const hotBand = Math.abs(y - bandY) <= 1;
      rect(g, hotBand ? 0xffffff : blade, cx - half, y, half * 2, 1);
      if (half >= 2) {
        const innerHalf = half - 2;
        if (innerHalf >= 1) {
          rect(g, hotBand ? core : mid, cx - innerHalf, y, innerHalf * 2, 1);
        } else {
          rect(g, core, cx - 1, y, 2, 1);
        }
      }
    }
    rect(g, 0xffffff, cx - 1, 14, 2, 2);
    // Small sparks flicker near the tip/base depending on the frame.
    if (pulse === 1) {
      rect(g, 0xffffff, cx - 4, 3, 1, 1);
      rect(g, 0xffd0e6, cx + 3, 5, 1, 1);
    } else if (pulse === 2) {
      rect(g, 0xff9ec7, cx - 3, 1, 1, 1);
      rect(g, 0xffffff, cx + 2, 10, 1, 1);
    } else {
      rect(g, 0xff5fa6, cx + 2, 3, 1, 1);
      rect(g, 0xffd0e6, cx - 3, 12, 1, 1);
    }
  }
}

/** Side-facing laser teeth with a solid hull rail at the mounting edge. */
function drawWallSpikes(g: Phaser.GameObjects.Graphics, frame = 0): void {
  const blade = frame === 1 ? 0xff5fa6 : 0xff2e88;
  const mid = frame === 1 ? 0xffd0e6 : 0xff9ec7;
  const core = frame === 1 ? 0xffffff : 0xffc2dd;
  rect(g, 0x120c2e, 0, 0, 5, 32);
  rect(g, 0x2a1f5c, 4, 0, 1, 32);

  for (let tooth = 0; tooth < 4; tooth++) {
    const centerY = tooth * 8 + 4;
    for (let x = 4; x < 24; x++) {
      const halfHeight = Math.min(4, Math.max(0, Math.ceil((23 - x) / 2.5)));
      if (halfHeight === 0) {
        continue;
      }
      const hotBand = Math.abs(x - (8 + frame * 5)) <= 1;
      rect(g, hotBand ? core : blade, x, centerY - halfHeight, 1, halfHeight * 2 + 1);
      if (halfHeight >= 2) {
        rect(g, hotBand ? 0xffffff : mid, x, centerY - 1, 1, 3);
      }
    }
    rect(g, 0xffffff, 22, centerY, 2, 1);
  }
}

function drawCheckpoint(g: Phaser.GameObjects.Graphics, active: boolean, frame = 0): void {
  const ink = active ? 0x041226 : 0x080b1e;
  const slate = active ? 0x2e4f86 : 0x263252;
  const slateHi = active ? 0x4c7fc4 : 0x3a496e;
  const steel = active ? 0xd6f6ff : 0x7e90b8;
  const steelShade = active ? 0x7fa8d8 : 0x4d5b80;
  const trim = active ? 0x00e5ff : 0x435576;
  const trimHi = active ? 0x9df6ff : 0x62769c;
  const cyan = 0x00e5ff;
  const cyanHi = 0x9df6ff;
  const magenta = active ? 0xff2e88 : 0x4a3a63;
  const magentaHi = active ? 0xff9ec7 : 0x65527d;
  const gold = active ? 0xffd54f : 0x3e4c70;
  const goldHi = active ? 0xfff3b0 : 0x586990;
  const white = 0xffffff;
  const darkCore = 0x1a2440;

  // Wide stepped pedestal (chamfered) with neon trim; its base reaches the
  // bottom row (47) so the 72x96 totem sits flush on the ground line.
  rect(g, ink, 2, 43, 32, 5);
  rect(g, ink, 4, 41, 28, 2);
  rect(g, ink, 5, 39, 26, 2);
  rect(g, slate, 4, 43, 28, 2);
  rect(g, slateHi, 5, 42, 26, 1);
  rect(g, ink, 10, 34, 16, 5);
  rect(g, slate, 11, 35, 14, 4);
  rect(g, slateHi, 12, 35, 12, 1);
  rect(g, trim, 6, 44, 24, 1);
  rect(g, trimHi, 8, 44, 8, 1);
  rect(g, trim, 12, 38, 12, 1);
  rect(g, steelShade, 5, 45, 3, 2);
  rect(g, steelShade, 28, 45, 3, 2);

  // Pole + grip band under the lantern.
  rect(g, ink, 15, 17, 6, 19);
  rect(g, steel, 17, 18, 2, 17);
  rect(g, steelShade, 18, 18, 1, 17);
  rect(g, ink, 12, 28, 12, 5);
  rect(g, slate, 13, 29, 10, 3);
  rect(g, trim, 14, 30, 8, 1);
  rect(g, trimHi, 15, 30, 3, 1);

  // Diamond beacon lantern (outer ink, trim ring, glowing core).
  const outer: Array<[number, number]> = [
    [4, 2], [5, 4], [6, 6], [7, 8], [8, 10], [9, 12], [10, 14], [11, 16],
    [12, 16], [13, 14], [14, 12], [15, 10], [16, 8], [17, 6], [18, 4], [19, 2],
  ];
  for (const [y, w] of outer) {
    rect(g, ink, 18 - w / 2, y, w, 1);
  }
  const mid: Array<[number, number]> = [
    [6, 2], [7, 4], [8, 6], [9, 8], [10, 10], [11, 12], [12, 12], [13, 10], [14, 8], [15, 6], [16, 4], [17, 2],
  ];
  for (const [y, w] of mid) {
    rect(g, trim, 18 - w / 2, y, w, 1);
  }
  const core: Array<[number, number]> = [
    [8, 2], [9, 4], [10, 6], [11, 8], [12, 8], [13, 6], [14, 4], [15, 2],
  ];
  const coreColor = active ? (frame === 1 ? 0xfffbe6 : gold) : darkCore;
  for (const [y, w] of core) {
    rect(g, coreColor, 18 - w / 2, y, w, 1);
  }
  if (active) {
    rect(g, goldHi, 15, 10, 4, 3);
    rect(g, white, 16, 10, 2, 2);
    if (frame === 1) {
      rect(g, white, 14, 11, 2, 2);
      rect(g, goldHi, 19, 9, 2, 2);
    }
    rect(g, ink, 15, 1, 6, 3);
    rect(g, frame === 1 ? white : goldHi, 17, 1, 2, 3);
    rect(g, cyan, 11, 5, 2, 2);
    rect(g, cyan, 23, 5, 2, 2);
  } else {
    rect(g, 0x223154, 16, 10, 4, 3);
    rect(g, 0x31446e, 15, 2, 2, 1);
    rect(g, 0x31446e, 19, 2, 2, 1);
  }

  // Side lamp accents on the pole ring.
  rect(g, ink, 9, 29, 4, 4);
  rect(g, active ? cyan : 0x3d4d72, 10, 30, 2, 2);
  rect(g, ink, 23, 29, 4, 4);
  rect(g, active ? magenta : 0x3d4d72, 24, 30, 2, 2);

  // Swallowtail banner on the right; active frames flutter its tail.
  const depths0 = [0, 0, 0, 0, 2, 4, 6, 8, 6, 4, 2, 0, 0, 0];
  const depths1 = [0, 0, 0, 2, 4, 6, 8, 6, 4, 2, 0, 0, 0, 0];
  const depths = active && frame === 1 ? depths1 : depths0;
  const flag = active ? cyan : 0x39466e;
  const flagHi = active ? cyanHi : 0x52628c;
  const flagShade = active ? 0x008fae : 0x2a365a;
  for (let r = 0; r < depths.length; r++) {
    const y = 15 + r;
    const w = 14 - depths[r];
    rect(g, ink, 19, y, w + 2, 1);
    if (r <= 2) {
      rect(g, flagHi, 20, y, w, 1);
    } else if (r >= 11) {
      rect(g, flagShade, 20, y, w, 1);
    } else {
      rect(g, flag, 20, y, w, 1);
    }
  }
  rect(g, active ? magenta : 0x4b3a66, 21, 27, 10, 2);
  rect(g, active ? magentaHi : 0x60507c, 22, 27, 4, 1);
  if (active) {
    const ex = frame === 1 ? 1 : 0;
    // Blocky four-point star emblem.
    rect(g, white, 25 + ex, 18, 2, 7);
    rect(g, white, 22 + ex, 20, 8, 2);
    rect(g, white, 24 + ex, 19, 4, 5);
    rect(g, cyanHi, 25 + ex, 21, 2, 1);
    rect(g, goldHi, 26 + ex, 21, 1, 1);
  } else {
    rect(g, 0x2a365a, 24, 20, 5, 5);
    rect(g, 0x4c5c86, 25, 21, 3, 3);
  }

  // Floating pixel sparkles only when lit.
  if (active) {
    const shift = frame === 1 ? 1 : 0;
    rect(g, white, 5 + shift, 8, 2, 2);
    rect(g, cyanHi, 30 - shift, 9, 2, 2);
    rect(g, goldHi, 3, 19 + shift, 2, 2);
    rect(g, cyan, 31, 21 - shift, 2, 2);
    rect(g, white, 8 + shift, 3, 2, 1);
    rect(g, goldHi, 27 - shift, 3, 2, 2);
    rect(g, cyanHi, 7, 35, 2, 2);
    rect(g, magentaHi, 30, 34, 2, 2);
    rect(g, white, 29, 39, 2, 1);
  }
}

/** 5x5 four-point sparkle baked x2 (10x10), white so it can be tinted. */
function drawSpark(g: Phaser.GameObjects.Graphics): void {
  rect(g, 0xffffff, 2, 0, 1, 5);
  rect(g, 0xffffff, 0, 2, 5, 1);
  rect(g, 0xffffff, 1, 1, 3, 3);
  rect(g, 0x9df6ff, 2, 2, 1, 1);
}

/** Soft quantized radial glow (white, alpha rings) tinted per use. */
function createGlowTexture(scene: Phaser.Scene, key: string, size: number): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) {
    return;
  }
  const ctx = tex.context;
  const image = ctx.createImageData(size, size);
  const data = image.data;
  const center = (size - 1) / 2;
  const radius = size / 2;
  let p = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - center - 0.5;
      const dy = y + 0.5 - center - 0.5;
      const d = Math.sqrt(dx * dx + dy * dy) / radius;
      // Ordered 4x4 dither at the edge of each alpha ring for pixel-art falloff.
      const dither = ((x + y * 2) & 3) / 16;
      const ring = Math.max(0, 1 - d);
      const alpha = Math.floor(Math.max(0, ring - dither * 0.35) * 5) / 5 * 0.55;
      data[p++] = 255;
      data[p++] = 255;
      data[p++] = 255;
      data[p++] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  tex.refresh();
}

function drawDoor(g: Phaser.GameObjects.Graphics, open: boolean): void {
  rect(g, INK, 0, 0, 32, 48);
  rect(g, 0x131c42, 2, 2, 28, 44);
  // Neon frame.
  rect(g, 0x00e5ff, 0, 0, 32, 2);
  rect(g, 0x00e5ff, 0, 46, 32, 2);
  rect(g, 0x00e5ff, 0, 0, 2, 48);
  rect(g, 0x00e5ff, 30, 0, 2, 48);
  rect(g, 0x9df6ff, 3, 2, 8, 1);
  rect(g, 0x9df6ff, 3, 45, 8, 1);
  // Top status lamps.
  rect(g, open ? 0x69f0ae : 0xffd54f, 11, 2, 4, 2);
  rect(g, open ? 0x69f0ae : 0xffd54f, 17, 2, 4, 2);
  // Opening.
  rect(g, 0x060a1c, 5, 5, 22, 38);
  if (open) {
    rect(g, 0x007c99, 7, 7, 18, 34);
    rect(g, 0x00c8e8, 9, 9, 14, 30);
    rect(g, 0x9df6ff, 11, 12, 10, 24);
    rect(g, 0xffffff, 13, 16, 6, 16);
  } else {
    for (let i = 0; i < 3; i++) {
      const x = 8 + i * 6;
      rect(g, 0xff2e88, x, 7, 4, 34);
      rect(g, 0xff9ec7, x + 1, 8, 1, 32);
    }
    rect(g, 0x0a0820, 12, 20, 8, 8);
    rect(g, 0xffd54f, 13, 21, 6, 6);
    rect(g, 0x0a0820, 15, 23, 2, 2);
  }
}

function drawLetterOrb(g: Phaser.GameObjects.Graphics): void {
  // 34x34 grid (baked x2 = 68x68 px): dark ink rim + bright cyan-white rim so
  // collectible letters pop clearly against both background and platforms.
  pixelCircle(g, 17, 17, 16.4, 0x160a26);
  pixelCircle(g, 17, 17, 15.4, 0x9df6ff);
  pixelCircle(g, 17, 17, 14.2, 0xffb300);
  pixelCircle(g, 17, 17, 12.9, 0xffd54f);
  pixelCircle(g, 17, 17, 10.8, 0xfff3b0);
  pixelCircle(g, 17, 17, 8.8, 0xfffbe6);
  rect(g, 0xffffff, 10, 7, 5, 2);
  rect(g, 0xffffff, 8, 9, 3, 3);
  rect(g, 0xffd54f, 3, 4, 2, 2);
  rect(g, 0xffffff, 29, 5, 2, 2);
  rect(g, 0xffd54f, 30, 27, 2, 2);
}

/** 40x40 grid (baked x2 = 80x80 px) dashed white ring, tinted additive. */
function drawLetterRing(g: Phaser.GameObjects.Graphics): void {
  g.fillStyle(0xffffff, 1);
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const dx = x + 0.5 - 20;
      const dy = y + 0.5 - 20;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= 16.2 && d <= 18.2 && ((x + y) & 3) < 3) {
        g.fillRect(x, y, 1, 1);
      }
    }
  }
}

function drawBook(g: Phaser.GameObjects.Graphics): void {
  // 20x24 grid (baked x2 = 40x48): word book collectible in the hall.
  rect(g, 0x050a1c, 2, 2, 17, 21);
  rect(g, 0xff2e88, 3, 3, 14, 19);
  rect(g, 0xff9ec7, 4, 4, 12, 2);
  rect(g, 0x00e5ff, 3, 21, 15, 2);
  rect(g, 0xf2f7ff, 16, 4, 3, 17);
  rect(g, 0xc8d8ee, 17, 5, 1, 15);
  rect(g, 0xffd54f, 7, 9, 6, 6);
  rect(g, 0xfff3b0, 9, 8, 2, 8);
  rect(g, 0xffd54f, 8, 10, 4, 1);
  rect(g, 0xffffff, 5, 5, 2, 2);
}

function drawSignPost(g: Phaser.GameObjects.Graphics): void {
  rect(g, 0x0a0f24, 9, 19, 4, 37);
  rect(g, 0x2e3d75, 10, 20, 2, 35);
  rect(g, 0x4a5c9c, 10, 20, 1, 35);
  rect(g, 0x0a0f24, 0, 0, 21, 20);
  rect(g, 0x121a3e, 1, 1, 19, 18);
  rect(g, 0x00e5ff, 1, 1, 19, 2);
  rect(g, 0x008fa8, 1, 18, 19, 1);
  rect(g, 0xff2e88, 8, 8, 5, 4);
  rect(g, 0xff9ec7, 9, 9, 2, 2);
  rect(g, 0x00e5ff, 14, 9, 3, 2);
}

function drawMoon(g: Phaser.GameObjects.Graphics): void {
  for (let y = 0; y < 28; y++) {
    for (let x = 0; x < 28; x++) {
      const dx = x + 0.5 - 14;
      const dy = y + 0.5 - 14;
      const outer = dx * dx + dy * dy <= 11.2 * 11.2;
      const cutDx = dx - 5;
      const cutDy = dy + 1.5;
      const cut = cutDx * cutDx + cutDy * cutDy <= 10.2 * 10.2;
      if (outer && !cut) {
        rect(g, 0xf5e9c8, x, y, 1, 1);
      }
    }
  }
  rect(g, 0xd8c7a0, 7, 16, 2, 2);
  rect(g, 0xd8c7a0, 9, 20, 2, 2);
}

// ---------------------------------------------------------------------------
// Playable characters: procedural poses for idle, run, jump, fall and
// wall-slide. Idle keeps the original 4 poses (neutral, inhale, blink,
// exhale); run/jump/fall/wall add frames on the same 36x40 grid.
// ---------------------------------------------------------------------------
export type CharacterPose = 'idle' | 'run' | 'jump' | 'fall' | 'wall';

function bodyBob(frame: number): number {
  return frame === 1 ? -1 : frame === 3 ? 1 : 0;
}

function drawNinja(g: Phaser.GameObjects.Graphics, pose: CharacterPose, frame: number): void {
  const idle = pose === 'idle';
  const bob = idle
    ? bodyBob(frame)
    : pose === 'run'
      ? frame === 1 || frame === 3
        ? -1
        : 0
      : pose === 'jump'
        ? -1
        : 0;
  const tail = idle
    ? frame === 1
      ? -1
      : frame === 3
        ? 1
        : 0
    : pose === 'run'
      ? frame < 2
        ? -1
        : 1
      : pose === 'jump'
        ? -2
        : pose === 'fall'
          ? 1
          : frame === 0
            ? -1
            : 1;
  const blink = idle && frame === 2;
  const outline = 0x0a0f24;
  const suit = 0x2a3a75;
  const suitHi = 0x42579b;
  const suitDark = 0x1b2755;
  const boot = 0x141c3d;
  const cyan = 0x00e5ff;
  const cyanHi = 0x9df6ff;
  const cyanShade = 0x00a9c8;
  const magenta = 0xff2e88;
  const magentaHi = 0xff9ec7;
  const skin = 0xf2c79b;
  const skinShade = 0xd9a97c;
  const dark = 0x0b1026;
  const steel = 0xd6e4ff;

  // Katana hilt over the back shoulder (drawn behind the hood).
  rect(g, outline, 4, 2 + bob, 4, 10);
  rect(g, 0x36488a, 5, 3 + bob, 2, 8);
  rect(g, cyan, 5, 5 + bob, 2, 1);
  rect(g, cyan, 5, 8 + bob, 2, 1);
  rect(g, outline, 2, 11 + bob, 8, 3);
  rect(g, steel, 3, 12 + bob, 6, 1);

  // Headband tails flutter behind the hood (kept inside the 36x40 grid).
  rect(g, outline, 0, 6 + bob + tail, 8, 4);
  rect(g, cyan, 1, 7 + bob + tail, 6, 2);
  rect(g, cyanHi, 2, 7 + bob + tail, 3, 1);
  rect(g, outline, 1, 10 + bob - tail, 7, 4);
  rect(g, cyanShade, 2, 11 + bob - tail, 5, 2);
  rect(g, cyan, 2, 11 + bob - tail, 2, 1);

  // Legs and tabi boots.
  const leg = (legX: number, legY: number, bootX: number, bootY: number, bootH = 6): void => {
    rect(g, outline, legX, legY, 7, 6);
    rect(g, suitDark, legX + 1, legY + 1, 5, 4);
    rect(g, suit, legX + 1, legY + 1, 5, 2);
    rect(g, outline, bootX, bootY, 9, bootH);
    rect(g, boot, bootX + 1, bootY + 1, 7, bootH - 2);
    rect(g, suitHi, bootX + 4, bootY + 1, 3, 2);
    rect(g, cyan, bootX + 1, bootY + bootH - 1, 7, 1);
  };
  if (idle) {
    leg(11, 29, 9, 34);
    leg(19, 29, 19, 34);
  } else if (pose === 'run') {
    if (frame === 0) {
      leg(9, 29, 6, 34);
      leg(21, 28, 21, 34);
    } else if (frame === 1) {
      leg(13, 29, 11, 34);
      leg(18, 28, 19, 34, 5);
    } else if (frame === 2) {
      leg(20, 28, 21, 34);
      leg(10, 29, 8, 34);
    } else {
      leg(18, 28, 19, 34, 5);
      leg(13, 29, 11, 34);
    }
  } else if (pose === 'jump') {
    if (frame === 0) {
      leg(11, 27, 9, 31, 5);
      leg(20, 26, 20, 30, 5);
    } else {
      leg(12, 26, 10, 30, 5);
      leg(19, 27, 19, 31, 5);
    }
  } else if (pose === 'fall') {
    if (frame === 0) {
      leg(8, 29, 5, 34);
      leg(21, 28, 21, 34);
    } else {
      leg(9, 28, 6, 33);
      leg(22, 29, 22, 34);
    }
  } else if (frame === 0) {
    leg(10, 28, 7, 33);
    leg(20, 27, 22, 31, 5);
  } else {
    leg(10, 29, 7, 34);
    leg(20, 28, 22, 32, 5);
  }

  // Arms (back arm before torso, front arm after torso).
  const armBack = (x: number, y: number, handX: number, handY: number): void => {
    chamferRect(g, outline, x, y, 6, 11);
    chamferRect(g, suitDark, x + 1, y + 1, 4, 9);
    rect(g, boot, handX, handY, 4, 3);
    rect(g, cyan, handX, handY + 2, 4, 1);
  };
  const armFront = (x: number, y: number, handX: number, handY: number): void => {
    chamferRect(g, outline, x, y, 5, 11);
    chamferRect(g, suit, x + 1, y + 1, 3, 9);
    rect(g, suitHi, x + 1, y + 1, 2, 2);
    rect(g, boot, handX, handY, 3, 3);
    rect(g, cyan, handX, handY + 2, 3, 1);
  };
  const backArmPos: [number, number, number, number] = (() => {
    if (idle || (pose === 'run' && (frame === 1 || frame === 3))) {
      return [3, 18 + bob, 4, 26 + bob];
    }
    if (pose === 'run') {
      return frame === 0 ? [6, 17 + bob, 10, 24 + bob] : [1, 20 + bob, 1, 27 + bob];
    }
    if (pose === 'jump') {
      return frame === 0 ? [3, 11 + bob, 3, 8 + bob] : [4, 12 + bob, 4, 9 + bob];
    }
    if (pose === 'fall') {
      return frame === 0 ? [0, 14, 0, 11] : [1, 15, 1, 12];
    }
    return frame === 0 ? [5, 19, 6, 26] : [5, 20, 6, 27];
  })();
  const frontArmPos: [number, number, number, number] = (() => {
    if (idle || (pose === 'run' && (frame === 1 || frame === 3))) {
      return [27, 18 + bob, 28, 26 + bob];
    }
    if (pose === 'run') {
      return frame === 0 ? [24, 19 + bob, 23, 26 + bob] : [27, 16 + bob, 29, 23 + bob];
    }
    if (pose === 'jump') {
      return frame === 0 ? [27, 11 + bob, 28, 8 + bob] : [27, 12 + bob, 28, 9 + bob];
    }
    if (pose === 'fall') {
      return frame === 0 ? [29, 14, 30, 11] : [29, 15, 30, 12];
    }
    return frame === 0 ? [29, 16, 30, 23] : [29, 17, 30, 24];
  })();
  armBack(...backArmPos);

  // Torso with gi highlight, chest emblem and magenta sash.
  chamferRect(g, outline, 7, 16 + bob, 22, 14);
  chamferRect(g, suit, 8, 17 + bob, 20, 12);
  rect(g, suitHi, 10, 18 + bob, 16, 2);
  rect(g, suitDark, 8, 20 + bob, 2, 7);
  rect(g, suitDark, 26, 20 + bob, 2, 7);
  rect(g, outline, 11, 21 + bob, 5, 4);
  rect(g, cyan, 12, 22 + bob, 3, 2);
  rect(g, cyanHi, 13, 22 + bob, 1, 1);
  rect(g, magenta, 8, 25 + bob, 20, 3);
  rect(g, magentaHi, 9, 26 + bob, 4, 1);
  rect(g, outline, 15, 24 + bob, 6, 5);
  rect(g, cyan, 16, 25 + bob, 4, 3);
  rect(g, cyanHi, 17, 26 + bob, 2, 1);
  rect(g, outline, 24, 27 + bob, 4, 6);
  rect(g, magenta, 25, 28 + bob, 2, 4);
  rect(g, magentaHi, 25, 28 + bob, 1, 1);

  armFront(...frontArmPos);

  // Hood / head.
  chamferRect(g, outline, 7, 2 + bob, 22, 16);
  chamferRect(g, suit, 8, 3 + bob, 20, 14);
  rect(g, suitHi, 11, 4 + bob, 14, 2);
  rect(g, suitDark, 8, 8 + bob, 2, 7);
  rect(g, suitDark, 26, 8 + bob, 2, 7);

  // Headband across the forehead, knot at the back.
  rect(g, outline, 8, 5 + bob, 20, 4);
  rect(g, cyan, 8, 6 + bob, 20, 2);
  rect(g, cyanHi, 10, 6 + bob, 8, 1);
  rect(g, outline, 5, 7 + bob, 4, 5);
  rect(g, cyan, 6, 8 + bob, 2, 3);
  rect(g, cyanHi, 6, 8 + bob, 1, 1);

  // Eye slit with ninja mask covering the lower face.
  rect(g, outline, 9, 9 + bob, 18, 5);
  rect(g, skin, 10, 10 + bob, 16, 3);
  rect(g, skinShade, 10, 12 + bob, 16, 1);
  if (blink) {
    rect(g, dark, 14, 11 + bob, 3, 1);
    rect(g, dark, 21, 11 + bob, 3, 1);
  } else {
    rect(g, dark, 14, 10 + bob, 3, 2);
    rect(g, 0xffffff, 14, 10 + bob, 1, 1);
    rect(g, dark, 21, 10 + bob, 3, 2);
    rect(g, 0xffffff, 21, 10 + bob, 1, 1);
  }
  rect(g, suitDark, 10, 13 + bob, 16, 3);
  rect(g, 0x222f61, 12, 13 + bob, 12, 1);
}

function drawRobot(g: Phaser.GameObjects.Graphics, pose: CharacterPose, frame: number): void {
  const idle = pose === 'idle';
  const bob = idle
    ? bodyBob(frame)
    : pose === 'run'
      ? frame === 1 || frame === 3
        ? -1
        : 0
      : pose === 'jump'
        ? -1
        : 0;
  const blink = idle && frame === 2;
  const outline = 0x0a1020;
  const metal = 0xb0bec5;
  const metalHi = 0xdbe4ea;
  const metalDark = 0x78909c;
  const cyan = 0x00e5ff;
  const magenta = 0xff2e88;

  // Legs (drawn early while grounded, over the torso while tucked/spread).
  const leg = (x: number, y: number, h = 5): void => {
    rect(g, outline, x, y, 12, h);
    rect(g, 0x37474f, x + 1, y + 1, 10, h - 2);
  };
  const drawGroundedLegs = (): void => {
    if (idle) {
      leg(10, 35);
      leg(23, 35);
    } else if (frame === 0) {
      leg(7, 35);
      leg(22, 34);
    } else if (frame === 1) {
      leg(12, 35);
      leg(20, 34);
    } else if (frame === 2) {
      leg(22, 35);
      leg(7, 34);
    } else {
      leg(20, 35);
      leg(12, 34);
    }
  };
  const drawAirLegs = (): void => {
    if (pose === 'jump') {
      if (frame === 0) {
        leg(9, 31);
        leg(21, 30);
      } else {
        leg(10, 30);
        leg(20, 31);
      }
    } else if (pose === 'fall') {
      if (frame === 0) {
        leg(6, 32);
        leg(22, 33);
      } else {
        leg(8, 33);
        leg(23, 32);
      }
    } else if (frame === 0) {
      leg(13, 31);
      leg(22, 30);
    } else {
      leg(12, 32);
      leg(23, 31);
    }
  };
  if (idle || pose === 'run') {
    drawGroundedLegs();
  }

  // Antenna (clamped at the top row when the body raises 1 px).
  const antH = 7 + bob;
  rect(g, outline, 19, 0, 4, antH);
  rect(g, 0x78909c, 20, 1, 2, antH - 2);
  rect(g, outline, 18, 0, 6, 2);
  rect(g, blink ? 0x7a2348 : 0xffd54f, 19, 0, 4, 3);

  // Side ears (kept inside the 36x40 grid: right ear ends at column 35).
  rect(g, metalDark, 3, 13 + bob, 5, 7);
  rect(g, metalDark, 31, 13 + bob, 5, 7);
  rect(g, outline, 4, 20 + bob, 3, 1);
  rect(g, outline, 32, 20 + bob, 3, 1);

  // Head.
  chamferRect(g, outline, 6, 5 + bob, 28, 19);
  chamferRect(g, metal, 7, 6 + bob, 26, 17);
  rect(g, metalHi, 9, 7 + bob, 22, 2);
  rect(g, 0x06121f, 10, 10 + bob, 20, 9);
  if (blink) {
    rect(g, cyan, 13, 14 + bob, 4, 1);
    rect(g, cyan, 23, 14 + bob, 4, 1);
  } else {
    rect(g, cyan, 13, 12 + bob, 4, 4);
    rect(g, cyan, 23, 12 + bob, 4, 4);
    rect(g, 0xffffff, 14, 12 + bob, 1, 1);
    rect(g, 0xffffff, 24, 12 + bob, 1, 1);
  }
  rect(g, magenta, 18, 17 + bob, 4, 1);

  // Torso.
  chamferRect(g, outline, 9, 23 + bob, 22, 15);
  chamferRect(g, 0x90a4ae, 10, 24 + bob, 20, 12);
  rect(g, 0x06121f, 13, 26 + bob, 14, 5);
  rect(g, cyan, 14, 27 + bob, 3, 3);
  rect(g, 0xffd54f, 18, 27 + bob, 3, 3);
  rect(g, magenta, 22, 27 + bob, 3, 3);

  if (!idle && pose !== 'run') {
    drawAirLegs();
  }

  // Side arms / shoulder blocks follow the pose.
  const arm = (x: number, y: number, w = 4, h = 8): void => {
    rect(g, metalDark, x, y, w, h);
    rect(g, metal, x, y, w, 2);
  };
  if (idle || (pose === 'run' && (frame === 1 || frame === 3))) {
    arm(6, 25 + bob, 4, 8);
    arm(30, 25 + bob, 4, 8);
  } else if (pose === 'run') {
    if (frame === 0) {
      arm(5, 23 + bob, 4, 9);
      arm(31, 25 + bob, 4, 8);
    } else {
      arm(6, 25 + bob, 4, 8);
      arm(30, 23 + bob, 4, 9);
    }
  } else if (pose === 'jump') {
    if (frame === 0) {
      arm(1, 18 + bob, 4, 9);
      arm(31, 18 + bob, 4, 9);
    } else {
      arm(2, 19 + bob, 4, 8);
      arm(30, 19 + bob, 4, 8);
    }
  } else if (pose === 'fall') {
    if (frame === 0) {
      arm(1, 22, 5, 8);
      arm(30, 22, 5, 8);
    } else {
      arm(2, 23, 5, 7);
      arm(29, 23, 5, 7);
    }
  } else if (frame === 0) {
    arm(6, 25, 4, 7);
    arm(31, 19, 5, 10);
  } else {
    arm(6, 26, 4, 7);
    arm(31, 20, 5, 10);
  }
}

function drawAstro(g: Phaser.GameObjects.Graphics, pose: CharacterPose, frame: number): void {
  const idle = pose === 'idle';
  const bob = idle
    ? bodyBob(frame)
    : pose === 'run'
      ? frame === 1 || frame === 3
        ? -1
        : 0
      : pose === 'jump'
        ? -1
        : 0;
  const blink = idle && frame === 2;
  const outline = 0x0a1020;
  const suit = 0xf5f7fa;
  const suitShade = 0xcfd8dc;
  const orange = 0xff7043;
  const orangeHi = 0xffa270;
  const visor = 0x9df6ff;
  const dark = 0x123a5c;

  // Backpack.
  rect(g, outline, 3, 17 + bob, 9, 20);
  rect(g, orange, 4, 18 + bob, 7, 18);
  rect(g, orangeHi, 5, 19 + bob, 2, 5);
  rect(g, 0xd84315, 4, 33 + bob, 4, 3);

  // Boots.
  const boot = (x: number, y: number, h = 5): void => {
    rect(g, outline, x, y, 12, h);
    rect(g, orange, x + 1, y + 1, 10, h - 2);
    rect(g, orangeHi, x + 1, y + 1, 10, 1);
  };
  const drawGroundedBoots = (): void => {
    if (idle) {
      boot(10, 35);
      boot(23, 35);
    } else if (frame === 0) {
      boot(7, 35);
      boot(22, 34);
    } else if (frame === 1) {
      boot(13, 35);
      boot(20, 34);
    } else if (frame === 2) {
      boot(22, 35);
      boot(7, 34);
    } else {
      boot(20, 35);
      boot(13, 34);
    }
  };
  const drawAirBoots = (): void => {
    if (pose === 'jump') {
      if (frame === 0) {
        boot(10, 31);
        boot(21, 30);
      } else {
        boot(11, 30);
        boot(20, 31);
      }
    } else if (pose === 'fall') {
      if (frame === 0) {
        boot(6, 32);
        boot(22, 33);
      } else {
        boot(8, 33);
        boot(23, 32);
      }
    } else if (frame === 0) {
      boot(13, 31);
      boot(22, 30);
    } else {
      boot(12, 32);
      boot(23, 31);
    }
  };
  if (idle || pose === 'run') {
    drawGroundedBoots();
  }

  // Torso.
  chamferRect(g, outline, 9, 20 + bob, 25, 17);
  chamferRect(g, suit, 10, 21 + bob, 23, 15);
  rect(g, suitShade, 11, 33 + bob, 21, 3);
  rect(g, dark, 15, 25 + bob, 13, 7);
  rect(g, 0x00e5ff, 17, 27 + bob, 3, 3);
  rect(g, 0xff2e88, 23, 27 + bob, 3, 3);

  if (!idle && pose !== 'run') {
    drawAirBoots();
  }

  // Orange shoulder/arm blocks.
  const arm = (x: number, y: number, w = 4, h = 8): void => {
    rect(g, outline, x - 1, y - 1, w + 2, h + 2);
    rect(g, orange, x, y, w, h);
    rect(g, orangeHi, x, y, w, 2);
  };
  if (idle || (pose === 'run' && (frame === 1 || frame === 3))) {
    arm(12, 22 + bob, 4, 8);
    arm(27, 22 + bob, 4, 8);
  } else if (pose === 'run') {
    if (frame === 0) {
      arm(10, 21 + bob, 4, 9);
      arm(28, 24 + bob, 4, 8);
    } else {
      arm(12, 24 + bob, 4, 8);
      arm(28, 21 + bob, 4, 9);
    }
  } else if (pose === 'jump') {
    if (frame === 0) {
      arm(8, 15 + bob, 4, 9);
      arm(27, 14 + bob, 4, 9);
    } else {
      arm(9, 16 + bob, 4, 8);
      arm(27, 15 + bob, 4, 8);
    }
  } else if (pose === 'fall') {
    if (frame === 0) {
      arm(4, 19, 5, 8);
      arm(29, 19, 5, 8);
    } else {
      arm(5, 20, 5, 7);
      arm(28, 20, 5, 7);
    }
  } else if (frame === 0) {
    arm(7, 21, 4, 8);
    arm(29, 19, 5, 10);
  } else {
    arm(7, 22, 4, 8);
    arm(29, 20, 5, 10);
  }

  // Helmet.
  chamferRect(g, outline, 8, 3 + bob, 27, 18);
  chamferRect(g, 0xffffff, 9, 4 + bob, 25, 16);
  rect(g, suitShade, 10, 17 + bob, 23, 2);
  rect(g, 0x0a2740, 10, 7 + bob, 23, 9);
  rect(g, visor, 11, 8 + bob, 21, 7);
  rect(g, 0xffffff, 12, 8 + bob, 5, 1);
  rect(g, 0xffffff, 12, 9 + bob, 2, 1);
  if (blink) {
    rect(g, dark, 15, 12 + bob, 3, 1);
    rect(g, dark, 23, 12 + bob, 3, 1);
  } else {
    rect(g, dark, 15, 11 + bob, 3, 3);
    rect(g, dark, 23, 11 + bob, 3, 3);
  }
  rect(g, 0x00b8d4, 28, 10 + bob, 2, 2);
}

// ---------------------------------------------------------------------------
// Simplified pixel-art background layers (baked at 2x for chunky pixels)
// ---------------------------------------------------------------------------
function drawStars(g: Phaser.GameObjects.Graphics): void {
  const palette = [0x8f9ed6, 0xa9b6e8, 0x6f7fbd, 0xb4a6e0];
  const count = 22;
  for (let i = 0; i < count; i++) {
    const x = 4 + Math.floor(hash(i * 3.1 + 1.7) * 504);
    const y = 4 + Math.floor(hash(i * 5.3 + 2.9) * 112);
    const big = i % 9 === 0;
    const s = big ? 2 : 1;
    rect(g, palette[i % palette.length], x, y, s, s);
    if (i === 5) {
      rect(g, 0xa9b6e8, x - 2, y, 6, 1);
      rect(g, 0xa9b6e8, x, y - 2, 1, 6);
    }
  }
}

function drawFarBackground(g: Phaser.GameObjects.Graphics): void {
  const baseY = 160;
  const backColor = 0x0e0b2a;
  const frontColor = 0x0a0822;
  const roofEdge = 0x1b1642;
  // Low-contrast windows: parallax must stay clearly behind neon platforms.
  const windowColors = [0x2a446e, 0x4a3a62, 0x6a5638, 0x6a3450];

  const back: Array<[number, number, number]> = [
    [4, 34, 62], [38, 28, 84], [70, 38, 56], [112, 26, 96], [142, 40, 70],
    [186, 30, 108], [220, 26, 80], [282, 30, 92], [316, 36, 64], [356, 28, 102],
    [388, 38, 78], [430, 30, 68], [464, 44, 88],
  ];
  const front: Array<[number, number, number, number]> = [
    [10, 42, 48, 1.3], [58, 36, 66, 2.7], [100, 48, 40, 3.1], [154, 40, 58, 4.9],
    [200, 34, 74, 5.3], [296, 44, 52, 6.1], [346, 40, 70, 7.7], [394, 36, 46, 8.3],
    [434, 52, 60, 9.1], [490, 16, 50, 10.7],
  ];

  // Back silhouette: flat dark towers, no windows (calm depth).
  for (const [x, w, h] of back) {
    rect(g, backColor, x, baseY - h, w, h);
    if (w > 34) {
      rect(g, backColor, x + Math.floor(w / 2) - 1, baseY - h - 9, 2, 9);
    }
  }

  // Tokyo-tower-like silhouette (subtle red lattice lights, not a neon cone).
  const tower = 0x120f30;
  rect(g, tower, 255, 38, 2, 28);
  for (let y = 64; y < baseY; y++) {
    const half = Math.min(17, 3 + Math.floor((y - 64) * 0.16));
    rect(g, tower, 256 - half, y, half * 2, 1);
  }
  rect(g, 0x9a3a52, 255, 40, 2, 2);
  rect(g, 0x9a3a52, 249, 76, 14, 2);
  rect(g, 0x9a3a52, 244, 104, 24, 2);
  rect(g, 0x9a3a52, 256, 66, 1, 92);

  // Front towers: sparse, muted windows.
  for (const [x, w, h, seed] of front) {
    const top = baseY - h;
    rect(g, frontColor, x, top, w, h);
    rect(g, roofEdge, x, top, w, 1);
    for (let wy = top + 6; wy < baseY - 4; wy += 7) {
      for (let wx = x + 4; wx < x + w - 4; wx += 6) {
        if (hash(seed + wx * 3.1 + wy * 7.7) < 0.13) {
          const c = windowColors[Math.floor(hash(seed * 2.3 + wx + wy * 2) * windowColors.length)];
          rect(g, c, wx, wy, 2, 2);
        }
      }
    }
  }
}

function drawNearBackground(g: Phaser.GameObjects.Graphics): void {
  const baseY = 110;
  const roofColor = 0x08061a;
  const edgeColor = 0x1b1740;
  const roofs: Array<[number, number, number]> = [
    [4, 54, 46], [66, 48, 32], [122, 66, 52], [196, 52, 36],
    [256, 64, 48], [328, 50, 32], [386, 58, 44], [448, 54, 54],
  ];
  for (const [x, w, h] of roofs) {
    const top = baseY - h;
    rect(g, roofColor, x, top, w, h);
    rect(g, edgeColor, x, top, w, 2);
    // Small rooftop vent.
    if (w > 52) {
      rect(g, roofColor, x + 10, top - 4, 8, 4);
      rect(g, edgeColor, x + 10, top - 4, 8, 1);
    }
  }
  // Two muted vertical signs (kept low-saturation so they never read as
  // interactive/interactive neon elements).
  const signs: Array<[number, number, number, number]> = [
    [131, 66, 0x14606e, 0x1a7f92],
    [398, 72, 0x6e2a55, 0x8a3668],
  ];
  for (const [x, y, c, hi] of signs) {
    rect(g, 0x05081a, x, y, 10, 24);
    rect(g, c, x + 2, y + 2, 6, 3);
    rect(g, hi, x + 2, y + 7, 6, 2);
    rect(g, c, x + 2, y + 11, 6, 2);
    rect(g, c, x + 3, y + 15, 4, 2);
    rect(g, hi, x + 2, y + 19, 6, 2);
  }
}

/** Distant wall: broad viewports put a planet and deep space behind the room. */
function drawControlRoomFar(g: Phaser.GameObjects.Graphics): void {
  rect(g, 0x08172a, 0, 0, 512, 180);
  rect(g, 0x0e2238, 0, 0, 512, 12);
  rect(g, 0x21475b, 0, 11, 512, 2);
  rect(g, 0x050e1c, 0, 166, 512, 14);
  rect(g, 0x174158, 0, 164, 512, 2);

  // Ceiling bulkhead, recessed lamps and a continuous cable channel.
  for (let x = 0; x < 512; x += 64) {
    rect(g, 0x10283d, x + 4, 2, 48, 6);
    rect(g, x % 128 === 0 ? 0x34758a : 0x172f43, x + 12, 4, 22, 1);
    rect(g, 0x081321, x + 58, 13, 3, 148);
  }
  rect(g, 0x142f44, 0, 20, 512, 3);

  // Two large viewports per tile: fewer screens, more depth and a clear view
  // beyond the hull. A subtle planet/moon gives the room a visual landmark.
  for (let bay = 0; bay < 2; bay++) {
    const x = 12 + bay * 256;
    const w = 232;
    const y = 32;
    const h = 112;
    rect(g, 0x1a3b50, x - 3, y - 4, w + 6, h + 8);
    rect(g, 0x050c19, x, y, w, h);
    rect(g, 0x061528, x + 3, y + 3, w - 6, h - 6);

    // Distant color haze and small stars, deterministic so textures stay crisp.
    rect(g, bay === 0 ? 0x0b2440 : 0x111b3a, x + 5, y + 10, w - 10, 30);
    rect(g, bay === 0 ? 0x0a1d35 : 0x201b42, x + 8, y + 48, w - 16, 24);
    for (let i = 0; i < 30; i++) {
      const sx = x + 8 + Math.floor(hash(i * 7.1 + bay * 37) * (w - 16));
      const sy = y + 8 + Math.floor(hash(i * 3.7 + bay * 19 + 12) * (h - 20));
      const color = i % 7 === 0 ? 0x82c8dc : i % 3 === 0 ? 0x3a7795 : 0x244967;
      rect(g, color, sx, sy, i % 6 === 0 ? 2 : 1, 1);
    }

    if (bay === 0) {
      // A banded gas giant behind a few passing flecks.
      pixelCircle(g, x + 174, y + 55, 24, 0x28577c);
      pixelCircle(g, x + 174, y + 55, 20, 0x3b6688);
      rect(g, 0x52748e, x + 158, y + 47, 31, 2);
      rect(g, 0x284c70, x + 157, y + 55, 34, 3);
      rect(g, 0x466b88, x + 160, y + 64, 27, 2);
      rect(g, 0x173b5a, x + 148, y + 55, 51, 1);
      rect(g, 0x173b5a, x + 149, y + 58, 49, 1);
    } else {
      // Small moon and a distant orbital marker keep the repeating bay varied.
      pixelCircle(g, x + 58, y + 47, 13, 0x634c78);
      pixelCircle(g, x + 55, y + 44, 9, 0x9b7891);
      rect(g, 0x3d6788, x + 38, y + 80, 20, 1);
      rect(g, 0x3d6788, x + 45, y + 77, 8, 1);
    }

    // Glass reflections and thick lower sill.
    rect(g, 0x2b5268, x + 7, y + 7, 58, 1);
    rect(g, 0x183a53, x + 8, y + h - 8, w - 16, 2);
    rect(g, 0x287189, x + 14, y + h + 3, 34, 2);
    rect(g, 0x102a40, x + 54, y + h + 3, 76, 2);
  }

  // Lower service wall: vents, access panels and sparse status lamps,
  // deliberately not another repeated row of displays.
  for (let x = 0; x < 512; x += 64) {
    rect(g, 0x0b1c2c, x + 8, 151, 40, 10);
    rect(g, 0x19394b, x + 8, 151, 40, 1);
    for (let vent = 0; vent < 5; vent++) {
      rect(g, 0x24495a, x + 13 + vent * 6, 155, 3, 1);
    }
    if (x % 128 === 0) {
      rect(g, 0x315c6a, x + 53, 153, 3, 3);
      rect(g, 0x744b62, x + 53, 158, 3, 2);
    }
  }
}

/** Near layer: varied service cabinets, one work console, hatch and pipework. */
function drawControlRoomNear(g: Phaser.GameObjects.Graphics): void {
  rect(g, 0x071426, 0, 0, 512, 180);
  rect(g, 0x0a1a2b, 0, 0, 512, 22);
  rect(g, 0x1e4052, 0, 20, 512, 2);
  rect(g, 0x0b1b2b, 0, 143, 512, 26);
  rect(g, 0x163449, 0, 143, 512, 3);
  rect(g, 0x246174, 0, 149, 512, 2);
  rect(g, 0x040b16, 0, 169, 512, 11);

  // Structural ribs and cable runs break up the flat monitor wall.
  for (let x = 0; x < 512; x += 64) {
    rect(g, 0x10263a, x + 4, 24, 3, 112);
    rect(g, 0x19374a, x + 8, 27, 2, 108);
    rect(g, 0x071321, x + 54, 28, 4, 108);
    rect(g, 0x18384a, x + 12, 137, 44, 2);
  }
  rect(g, 0x16374b, 0, 33, 512, 2);
  rect(g, 0x0c2031, 0, 40, 512, 3);

  for (let bay = 0; bay < 4; bay++) {
    const x = bay * 128;
    if (bay === 0) {
      // Tall maintenance locker with vents and a small cyan status strip.
      rect(g, 0x0b1d30, x + 14, 51, 88, 88);
      rect(g, 0x23465a, x + 14, 51, 88, 2);
      rect(g, 0x081625, x + 20, 58, 76, 72);
      rect(g, 0x1b394c, x + 26, 64, 30, 55);
      rect(g, 0x132d40, x + 62, 64, 28, 55);
      for (let vent = 0; vent < 7; vent++) {
        rect(g, 0x326074, x + 30, 71 + vent * 6, 21, 1);
        rect(g, 0x23495f, x + 66, 71 + vent * 6, 19, 1);
      }
      rect(g, 0x3e9397, x + 92, 62, 3, 8);
      rect(g, 0x74485d, x + 92, 75, 3, 3);
    } else if (bay === 1 || bay === 3) {
      // A single occupied station per bay: screen, broad desk and operator chair.
      rect(g, 0x0b1d30, x + 7, 91, 112, 48);
      rect(g, 0x1d4054, x + 7, 91, 112, 3);
      rect(g, 0x10283b, x + 12, 97, 102, 12);
      rect(g, 0x1c4058, x + 29, 48, 68, 44);
      rect(g, 0x03101d, x + 32, 51, 62, 37);
      rect(g, bay === 1 ? 0x103149 : 0x122d47, x + 35, 54, 56, 31);
      rect(g, 0x54a6ad, x + 39, 60, 34, 2);
      rect(g, 0x286b83, x + 39, 66, 44, 1);
      rect(g, 0x286b83, x + 39, 72, 25, 1);
      pixelCircle(g, x + 82, 76, 5, bay === 1 ? 0x39a5a2 : 0x5280a1);
      // Chair silhouette set back from the desk.
      rect(g, 0x18384a, x + 54, 111, 22, 14);
      rect(g, 0x244a5b, x + 50, 108, 30, 4);
      rect(g, 0x142e40, x + 61, 125, 5, 12);
      rect(g, 0x203c4d, x + 51, 136, 26, 2);
      for (let key = 0; key < 6; key++) {
        rect(g, key % 2 === 0 ? 0x367986 : 0x2c596b, x + 16 + key * 14, 115, 5, 2);
      }
    } else {
      // Pressure hatch and pipes instead of another bank of monitors.
      pixelCircle(g, x + 61, 91, 43, 0x102b40);
      pixelCircle(g, x + 61, 91, 36, 0x294b5c);
      pixelCircle(g, x + 61, 91, 31, 0x081827);
      rect(g, 0x357080, x + 60, 55, 2, 72);
      rect(g, 0x357080, x + 26, 90, 70, 2);
      pixelCircle(g, x + 61, 91, 5, 0x3a8890);
      rect(g, 0x173a4d, x + 8, 43, 7, 91);
      rect(g, 0x2e6070, x + 9, 43, 2, 91);
      rect(g, 0x173a4d, x + 106, 43, 7, 91);
      rect(g, 0x2e6070, x + 110, 43, 2, 91);
      for (let bolt = 0; bolt < 4; bolt++) {
        pixelCircle(g, x + 61 + (bolt % 2 === 0 ? -26 : 26), 65 + Math.floor(bolt / 2) * 52, 2, 0x6a9ca1);
      }
    }
  }

  // Low rails, floor lamps and a few cable connectors.
  for (let x = 0; x < 512; x += 32) {
    rect(g, x % 64 === 0 ? 0x275468 : 0x142f41, x + 4, 155, 18, 2);
    rect(g, x % 96 === 0 ? 0x39818a : 0x18394b, x + 11, 161, 5, 3);
  }
}

/** Semi-transparent support ribs between the windows and near workstations. */
function drawControlRoomMid(g: Phaser.GameObjects.Graphics): void {
  for (let x = 0; x < 512; x += 128) {
    rect(g, 0x0a1a2a, x + 4, 0, 7, 180);
    rect(g, 0x1b4053, x + 10, 0, 2, 180);
    rect(g, 0x0b1d30, x + 16, 4, 3, 40);
    rect(g, 0x234b5c, x + 17, 4, 1, 31);
    rect(g, 0x071321, x + 92, 0, 8, 180);
    rect(g, 0x16364a, x + 100, 0, 2, 180);
    rect(g, 0x0e2537, x + 22, 15, 70, 4);
    rect(g, 0x2d6376, x + 28, 16, 18, 1);
    rect(g, 0x081725, x + 22, 148, 70, 15);
    rect(g, 0x1d4355, x + 22, 148, 70, 2);
    for (let bolt = 0; bolt < 4; bolt++) {
      rect(g, 0x4b8490, x + 27 + bolt * 18, 154, 2, 2);
    }
  }
}

/** Repeating hull panel used by the solid edge bulkheads in selector rooms. */
function drawRoomBulkhead(g: Phaser.GameObjects.Graphics): void {
  rect(g, 0x0a1b2e, 0, 0, 32, 32);
  rect(g, 0x19364b, 0, 0, 32, 2);
  rect(g, 0x050d19, 0, 30, 32, 2);
  rect(g, 0x10283d, 2, 3, 28, 26);
  rect(g, 0x1c4053, 2, 3, 28, 1);
  rect(g, 0x071321, 5, 7, 22, 18);
  rect(g, 0x276279, 5, 7, 22, 1);
  rect(g, 0x17394d, 7, 12, 18, 2);
  rect(g, 0x163449, 7, 18, 11, 2);
  rect(g, 0x307983, 23, 11, 2, 2);
  rect(g, 0x307983, 23, 20, 2, 2);
}

// ---------------------------------------------------------------------------
// Backgrounds: World 1 garden layers and World 3 galaxy layers (512 low-res
// wide, tileable horizontally through period waves and safe margins).
// ---------------------------------------------------------------------------
function drawCloud(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number): void {
  const shade = 0xdcefe2;
  const body = 0xfbf8e8;
  const hi = 0xffffff;
  pixelCircle(g, cx, cy + 3, r, shade);
  pixelCircle(g, cx, cy, r, body);
  pixelCircle(g, cx - Math.round(r * 0.8), cy + 4, Math.round(r * 0.65), body);
  pixelCircle(g, cx + Math.round(r * 0.85), cy + 5, Math.round(r * 0.6), body);
  pixelCircle(g, cx - Math.round(r * 0.25), cy - Math.round(r * 0.25), Math.round(r * 0.5), hi);
  rect(g, shade, cx - r, cy + r - 2, r * 2, 2);
}

function drawHillBand(
  g: Phaser.GameObjects.Graphics,
  color: number,
  baseY: number,
  amp: number,
  freq1: number,
  phase1: number,
  freq2: number,
  phase2: number,
  bottom: number,
): void {
  for (let x = 0; x < 512; x++) {
    const a = ((x / 512) * Math.PI * 2);
    const y = Math.round(
      baseY - amp * Math.sin(a * freq1 + phase1) - amp * 0.38 * Math.sin(a * freq2 + phase2),
    );
    rect(g, color, x, y, 1, bottom - y);
  }
}

function drawGardenTree(g: Phaser.GameObjects.Graphics, x: number, r: number): void {
  rect(g, 0x7a6147, x - 3, 128, 6, 52);
  rect(g, 0x9a7d5c, x - 2, 128, 2, 44);
  rect(g, 0x5e4936, x + 1, 140, 2, 40);
  pixelCircle(g, x, 116, r, 0x4f9b68);
  pixelCircle(g, x - 2, 113, r - 3, 0x64b678);
  pixelCircle(g, x - 6, 106, r - 8, 0x86cf8a);
  pixelCircle(g, x + Math.floor(r * 0.55), 122, Math.floor(r * 0.6), 0x4f9b68);
  pixelCircle(g, x - Math.floor(r * 0.55), 124, Math.floor(r * 0.55), 0x64b678);
  pixelCircle(g, x - 7, 102, 4, 0xa5dfa0);
}

function drawGardenFar(g: Phaser.GameObjects.Graphics): void {
  // Warm daytime clouds over soft distant hills.
  drawCloud(g, 78, 42, 18);
  drawCloud(g, 246, 30, 14);
  drawCloud(g, 286, 38, 20);
  drawCloud(g, 420, 50, 16);
  drawHillBand(g, 0xbfdcd6, 132, 16, 2, 0.4, 3, 1.7, 180);
  drawHillBand(g, 0xa8d3be, 148, 13, 3, 2.1, 2, 0.2, 180);
  // Light patches to break up the far ridge gently.
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(hash(i * 7.3 + 1.1) * 480) + 10;
    const y = 146 + Math.floor(hash(i * 3.7 + 0.4) * 22);
    rect(g, 0xc2e5cb, x, y, 6, 2);
  }
}

function drawGardenMid(g: Phaser.GameObjects.Graphics): void {
  drawHillBand(g, 0x8acb91, 138, 16, 2, 1.2, 4, 0.6, 180);
  const trees: Array<[number, number]> = [
    [38, 23], [108, 18], [182, 25], [252, 19], [322, 24], [398, 17], [466, 22],
  ];
  for (const [x, r] of trees) {
    drawGardenTree(g, x, r);
  }
  drawHillBand(g, 0x67b27c, 160, 12, 3, 2.8, 2, 0.9, 180);
  // Rounded shrubs along the bottom edge (kept inside horizontal margins).
  for (let i = 0; i < 10; i++) {
    const x = 26 + i * 51;
    const r = 12 + Math.floor(hash(i * 5.1 + 2.2) * 6);
    pixelCircle(g, x, 174, r, 0x4f9b68);
    pixelCircle(g, x - 2, 172, r - 4, 0x6cba7c);
    pixelCircle(g, x - 4, 168, 3, 0x8cd58c);
  }
}

function drawGardenNear(g: Phaser.GameObjects.Graphics): void {
  // Playful foreground hedge with pastel blossoms; darkness stays moderate so
  // the bright platforms and characters still pop in front.
  rect(g, 0x357d59, 0, 82, 512, 28);
  const clumps: Array<[number, number]> = [
    [26, 22], [80, 28], [142, 21], [198, 27], [262, 23], [320, 29],
    [382, 22], [438, 26], [488, 20],
  ];
  for (const [x, r] of clumps) {
    pixelCircle(g, x, 108, r, 0x357d59);
  }
  for (const [x, r] of clumps) {
    pixelCircle(g, x - 2, 102, r - 5, 0x438f66);
    pixelCircle(g, x - 5, 94, Math.max(3, r - 13), 0x5cab78);
  }
  // Leaf highlights and flowers.
  for (let i = 0; i < 12; i++) {
    const x = 18 + i * 42;
    const y = 78 + Math.floor(hash(i * 4.7 + 0.8) * 16);
    rect(g, 0x7cc58b, x, y, 4, 2);
    rect(g, 0x60ad7a, x + 5, y + 2, 3, 1);
  }
  const flowers: Array<[number, number, number, number]> = [
    [45, 82, GA_PINK, GA_PINK_HI],
    [112, 86, GA_YELLOW, GA_YELLOW_HI],
    [170, 80, GA_WHITE, GA_YELLOW_HI],
    [236, 88, GA_PINK, GA_PINK_HI],
    [298, 82, GA_YELLOW, GA_YELLOW_HI],
    [356, 86, GA_WHITE, GA_YELLOW_HI],
    [420, 80, GA_PINK, GA_PINK_HI],
    [472, 88, GA_YELLOW, GA_YELLOW_HI],
  ];
  for (const [x, y, color, center] of flowers) {
    drawFlower(g, x, y, color, center);
  }
}

function drawSoftNebula(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: number,
  alpha: number,
): void {
  for (let dy = -ry; dy <= ry; dy++) {
    const k = 1 - (dy * dy) / (ry * ry);
    if (k <= 0) {
      continue;
    }
    const half = Math.round(rx * Math.sqrt(k));
    rectA(g, color, alpha * (0.45 + 0.55 * k), cx - half, cy + dy, half * 2, 1);
  }
}

function drawGalaxyFar(g: Phaser.GameObjects.Graphics): void {
  // Distant nebula veils, scattered stars and two planets.
  drawSoftNebula(g, 140, 86, 120, 46, 0x6d55d8, 0.2);
  drawSoftNebula(g, 190, 108, 90, 34, 0x2b8fc4, 0.14);
  drawSoftNebula(g, 376, 96, 124, 44, 0x7046c8, 0.18);
  drawSoftNebula(g, 330, 124, 84, 30, 0x2a86b8, 0.13);

  const starColors = [0x9fb4e8, 0xd8c9ff, 0x8ff3ff, 0xf2f4ff];
  for (let i = 0; i < 64; i++) {
    const x = 4 + Math.floor(hash(i * 3.9 + 0.7) * 504);
    const y = 4 + Math.floor(hash(i * 5.7 + 2.1) * 172);
    const big = i % 11 === 0;
    const c = starColors[i % starColors.length];
    if (big) {
      rect(g, c, x - 2, y, 5, 1);
      rect(g, c, x, y - 2, 1, 5);
      rect(g, starColors[3], x, y, 1, 1);
    } else {
      rect(g, c, x, y, 1, 1);
    }
  }

  // Small teal moon/planet on the left.
  pixelCircle(g, 76, 46, 9, 0x2d6c82);
  pixelCircle(g, 75, 44, 7, 0x3f8fa0);
  pixelCircle(g, 72, 41, 3, 0x7fd6d6);
  rect(g, 0x2d6c82, 69, 50, 12, 2);

  // Ringed violet planet on the right (kept clear of the tiling edge).
  const px = 410;
  const py = 54;
  // Back half of the rings.
  rect(g, 0x4b7e98, px - 34, py + 1, 14, 2);
  rect(g, 0x4b7e98, px + 20, py + 1, 14, 2);
  rect(g, 0x7fc0d0, px - 30, py, 10, 1);
  rect(g, 0x7fc0d0, px + 20, py, 10, 1);
  // Planet body with banding and shadow crescent.
  pixelCircle(g, px, py, 21, 0x35296f);
  pixelCircle(g, px - 1, py - 1, 19, 0x5b4cb0);
  pixelCircle(g, px - 5, py - 6, 12, 0x7a67cc);
  rect(g, 0x493b95, px - 17, py + 3, 34, 3);
  rect(g, 0x493b95, px - 13, py - 9, 28, 2);
  rect(g, 0x493b95, px - 10, py + 10, 22, 2);
  pixelCircle(g, px - 8, py - 8, 3, 0xb9a8ff);
  // Front arc of the rings.
  rect(g, 0x8ad8e2, px - 30, py + 6, 18, 2);
  rect(g, 0x8ad8e2, px + 12, py + 6, 18, 2);
  rect(g, 0x5a9eb2, px - 36, py + 8, 10, 1);
  rect(g, 0x5a9eb2, px + 26, py + 8, 10, 1);
}

function drawAlienSpire(
  g: Phaser.GameObjects.Graphics,
  x: number,
  topY: number,
  baseY: number,
  w: number,
  body: number,
  rim: number,
  accent: number,
): void {
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const ww = Math.max(3, Math.round(w * (0.22 + 0.78 * t)));
    const y0 = Math.round(topY + (baseY - topY) * t);
    const y1 = Math.round(topY + (baseY - topY) * ((i + 1) / steps));
    rect(g, body, x - Math.floor(ww / 2), y0, ww, y1 - y0);
    rect(g, rim, x - Math.floor(ww / 2), y0, 2, y1 - y0);
    rect(g, rim, x + Math.ceil(ww / 2) - 1, y0, 1, y1 - y0);
  }
  // Bulbous alien dome at the tip and a faint beacon.
  pixelCircle(g, x, topY + 4, Math.max(3, Math.round(w * 0.16)), body);
  rect(g, rim, x - 2, topY + 1, 3, 1);
  if (w > 18) {
    rect(g, accent, x + Math.floor(w * 0.12), topY + 14, 2, 2);
    rect(g, accent, x - Math.floor(w * 0.2), topY + Math.round((baseY - topY) * 0.55), 2, 3);
  }
}

function drawGalaxyAsteroid(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
  base: number,
  shade: number,
  hi: number,
  ore: number,
): void {
  pixelCircle(g, x, y + 1, r, shade);
  pixelCircle(g, x, y, r, base);
  pixelCircle(g, x - Math.round(r * 0.3), y - Math.round(r * 0.3), Math.max(2, Math.round(r * 0.55)), hi);
  rect(g, ore, x + Math.round(r * 0.25), y, 2, 2);
  rect(g, shade, x - Math.round(r * 0.2), y + Math.round(r * 0.45), Math.max(2, r), 2);
}

function drawGalaxyMid(g: Phaser.GameObjects.Graphics): void {
  // Alien rock silhouettes and floating asteroid debris.
  drawHillBand(g, 0x171d4a, 130, 15, 3, 0.5, 1, 1.9, 180);
  const spires: Array<[number, number, number, number]> = [
    [56, 76, 16, 0], [140, 58, 20, 1], [222, 84, 14, 0],
    [296, 66, 22, 1], [372, 82, 16, 0], [452, 62, 18, 1],
  ];
  for (const [x, top, w, flip] of spires) {
    drawAlienSpire(g, x, top, 166, w, 0x1c2354, 0x333f82, flip ? 0x4e7fd0 : 0x6d55d8);
  }
  // Foreground ridge of the mid layer.
  drawHillBand(g, 0x11163c, 150, 13, 2, 2.4, 5, 0.7, 180);
  // Floating rocks.
  drawGalaxyAsteroid(g, 86, 48, 12, 0x2c2d66, 0x1f2050, 0x474288, 0x3fa0b8);
  drawGalaxyAsteroid(g, 312, 38, 8, 0x2c2d66, 0x1f2050, 0x474288, 0x8b6cff);
  drawGalaxyAsteroid(g, 452, 74, 13, 0x2c2d66, 0x1f2050, 0x474288, 0x3fa0b8);
  drawGalaxyAsteroid(g, 202, 34, 5, 0x25265c, 0x191a44, 0x3a3778, 0x6d55d8);
  // Tiny violet/cyan lights on the ridge, kept low contrast.
  for (let i = 0; i < 10; i++) {
    const x = 30 + i * 49;
    const y = 150 + Math.floor(hash(i * 2.9 + 1.4) * 16);
    rect(g, i % 2 === 0 ? 0x3d6ea8 : 0x5b4aa0, x, y, 2, 2);
  }
}

function drawGalaxyNear(g: Phaser.GameObjects.Graphics): void {
  // Dark asteroid shelf with crystal outcrops framing the playfield.
  const rock = 0x0a0c26;
  const rim = 0x222a60;
  rect(g, rock, 0, 78, 512, 32);
  const lumps: Array<[number, number, number]> = [
    [30, 94, 22], [96, 98, 26], [164, 90, 20], [232, 98, 24],
    [300, 92, 22], [366, 100, 26], [432, 90, 21], [488, 96, 20],
  ];
  for (const [x, y, r] of lumps) {
    pixelCircle(g, x, y, r, rock);
  }
  for (const [x, y, r] of lumps) {
    rect(g, rim, x - r + 4, y - r + 1, Math.max(4, r), 2);
    rect(g, 0x171e4a, x - r + 8, y - r + 3, Math.max(2, r - 4), 1);
  }
  // Crystal outcrops in muted dark-cyan and dark-violet so they stay behind
  // the neon gameplay elements.
  const crystals: Array<[number, number, number, boolean]> = [
    [46, 64, 14, true], [118, 72, 18, false], [198, 68, 12, true],
    [272, 66, 16, false], [344, 74, 18, true], [418, 64, 14, false], [478, 72, 16, true],
  ];
  for (const [x, y, h, cyan] of crystals) {
    const c = cyan ? 0x24627a : 0x4a3a8e;
    const hi = cyan ? 0x3f9bb0 : 0x7560c4;
    const shade = cyan ? 0x163a52 : 0x2e2466;
    // Tall tapered shard anchored in the rock.
    rect(g, shade, x - 4, y + 4, 9, h);
    rect(g, c, x - 4, y + 2, 8, h - 2);
    rect(g, c, x - 2, y, 4, 2);
    rect(g, hi, x - 3, y + 2, 1, h - 4);
    rect(g, hi, x - 1, y, 1, 3);
    rect(g, c, x + 5, y + 8, 4, h - 4);
    rect(g, shade, x + 8, y + 10, 1, h - 6);
  }
  // Floating dark rocks.
  drawGalaxyAsteroid(g, 130, 30, 8, 0x141a40, 0x0c1030, 0x242c62, 0x2e6a82);
  drawGalaxyAsteroid(g, 412, 34, 10, 0x141a40, 0x0c1030, 0x242c62, 0x4a3a8e);
}

export function generateTextures(scene: Phaser.Scene): void {
  // World tiles (low-res grid x2 -> 64px tiles).
  bake(scene, 'room-bulkhead', 32, 32, drawRoomBulkhead, 2);
  bake(scene, 'platform', 32, 32, (g) => drawPlatformTop(g, 0), 2);
  bake(scene, 'platform-top-0', 32, 32, (g) => drawPlatformTop(g, 0), 2);
  bake(scene, 'platform-top-1', 32, 32, (g) => drawPlatformTop(g, 1), 2);
  bake(scene, 'platform-top-2', 32, 32, (g) => drawPlatformTop(g, 2), 2);
  bake(scene, 'platform-top-oneway', 32, 32, drawPlatformOnewayTop, 2);
  bake(scene, 'platform-body', 32, 32, drawPlatformBody, 2);
  bake(scene, 'platform-moving', 32, 32, drawMovingPlatform, 2);
  // World 1 garden tiles.
  bake(scene, 'garden-platform-top-0', 32, 32, (g) => drawGardenTop(g, 0), 2);
  bake(scene, 'garden-platform-top-1', 32, 32, (g) => drawGardenTop(g, 1), 2);
  bake(scene, 'garden-platform-top-2', 32, 32, (g) => drawGardenTop(g, 2), 2);
  bake(scene, 'garden-platform-body', 32, 32, drawGardenBody, 2);
  bake(scene, 'garden-wall-body', 32, 32, drawGardenWallBody, 2);
  bake(scene, 'garden-platform-top-oneway', 32, 32, drawGardenOnewayTop, 2);
  bake(scene, 'garden-platform-moving', 32, 32, drawGardenMoving, 2);
  bake(scene, 'garden-room-bulkhead', 32, 32, drawGardenBulkhead, 2);
  // World 3 galaxy tiles.
  bake(scene, 'galaxy-platform-top-0', 32, 32, (g) => drawGalaxyTop(g, 0), 2);
  bake(scene, 'galaxy-platform-top-1', 32, 32, (g) => drawGalaxyTop(g, 1), 2);
  bake(scene, 'galaxy-platform-top-2', 32, 32, (g) => drawGalaxyTop(g, 2), 2);
  bake(scene, 'galaxy-platform-body', 32, 32, drawGalaxyBody, 2);
  bake(scene, 'galaxy-wall-body', 32, 32, drawGalaxyWallBody, 2);
  bake(scene, 'galaxy-platform-top-oneway', 32, 32, drawGalaxyOnewayTop, 2);
  bake(scene, 'galaxy-platform-moving', 32, 32, drawGalaxyMoving, 2);
  bake(scene, 'galaxy-room-bulkhead', 32, 32, drawGalaxyBulkhead, 2);
  bake(scene, 'spikes-0', 32, 24, (g) => drawSpikes(g, 0), 2);
  bake(scene, 'spikes-1', 32, 24, (g) => drawSpikes(g, 1), 2);
  bake(scene, 'spikes-2', 32, 24, (g) => drawSpikes(g, 2), 2);
  bake(scene, 'spikes-wall-0', 24, 32, (g) => drawWallSpikes(g, 0), 2);
  bake(scene, 'spikes-wall-1', 24, 32, (g) => drawWallSpikes(g, 1), 2);
  bake(scene, 'spikes-wall-2', 24, 32, (g) => drawWallSpikes(g, 2), 2);
  // Checkpoint totem: inactive 72x96, two active flutter frames 72x96.
  bake(scene, 'checkpoint-inactive', 36, 48, (g) => drawCheckpoint(g, false, 0), 2);
  bake(scene, 'checkpoint-active-0', 36, 48, (g) => drawCheckpoint(g, true, 0), 2);
  bake(scene, 'checkpoint-active-1', 36, 48, (g) => drawCheckpoint(g, true, 1), 2);
  bake(scene, 'door-closed', 32, 48, (g) => drawDoor(g, false), 2);
  bake(scene, 'door-open', 32, 48, (g) => drawDoor(g, true), 2);
  bake(scene, 'letter-orb', 34, 34, drawLetterOrb, 2);
  bake(scene, 'letter-ring', 40, 40, drawLetterRing, 2);
  bake(scene, 'sign-post', 21, 56, drawSignPost, 2);
  bake(scene, 'book', 20, 24, drawBook, 2);
  bake(scene, 'moon', 28, 28, drawMoon, 2);

  // Effect sprites (tinted in LevelBuilder / GameScene).
  createGlowTexture(scene, 'glow-soft', 48);
  bake(scene, 'fx-spark', 5, 5, drawSpark, 2);

  // Playable characters: idle (base + 3 poses) + run/jump/fall/wall frames.
  const drawers: Record<string, (g: Phaser.GameObjects.Graphics, pose: CharacterPose, frame: number) => void> = {
    ninja: drawNinja,
    robot: drawRobot,
    astro: drawAstro,
  };
  const poseFrames: Array<[Exclude<CharacterPose, 'idle'>, number]> = [
    ['run', 4],
    ['jump', 2],
    ['fall', 2],
    ['wall', 2],
  ];
  for (const [id, draw] of Object.entries(drawers)) {
    const base = `player-${id}`;
    const keys = [base, `${base}-idle-1`, `${base}-idle-2`, `${base}-idle-3`];
    bake(scene, base, 36, 40, (g) => draw(g, 'idle', 0), 2);
    bake(scene, `${base}-idle-1`, 36, 40, (g) => draw(g, 'idle', 1), 2);
    bake(scene, `${base}-idle-2`, 36, 40, (g) => draw(g, 'idle', 2), 2);
    bake(scene, `${base}-idle-3`, 36, 40, (g) => draw(g, 'idle', 3), 2);
    for (const [pose, count] of poseFrames) {
      for (let frame = 0; frame < count; frame++) {
        const key = `${base}-${pose}-${frame}`;
        keys.push(key);
        bake(scene, key, 36, 40, (g) => draw(g, pose, frame), 2);
      }
    }
    // Thin light-cyan outline around the character silhouette.
    for (const key of keys) {
      addOutline(scene, key, 0x9df6ff);
    }
  }

  // Background layers (low-res grid x2 -> chunky pixels).
  bake(scene, 'bg-stars', 512, 180, drawStars, 2);
  bake(scene, 'bg-far', 512, 160, drawFarBackground, 2);
  bake(scene, 'bg-near', 512, 110, drawNearBackground, 2);
  bake(scene, 'bg-control-far', 512, 180, drawControlRoomFar, 2);
  bake(scene, 'bg-control-mid', 512, 180, drawControlRoomMid, 2);
  bake(scene, 'bg-control-near', 512, 180, drawControlRoomNear, 2);
  bake(scene, 'bg-garden-far', 512, 180, drawGardenFar, 2);
  bake(scene, 'bg-garden-mid', 512, 180, drawGardenMid, 2);
  bake(scene, 'bg-garden-near', 512, 110, drawGardenNear, 2);
  bake(scene, 'bg-galaxy-far', 512, 180, drawGalaxyFar, 2);
  bake(scene, 'bg-galaxy-mid', 512, 180, drawGalaxyMid, 2);
  bake(scene, 'bg-galaxy-near', 512, 110, drawGalaxyNear, 2);

  // Level parallax horizons dissolve into the sky instead of ending on a hard
  // horizontal line when the camera reveals the pit below the skyline. The
  // control-room layers stay crisp because they are structural walls, not a
  // horizon, and the rooms' floor always covers their lower edge.
  for (const key of ['bg-garden-far', 'bg-garden-mid', 'bg-galaxy-far', 'bg-galaxy-mid', 'bg-far']) {
    fadeTextureBottom(scene, key, 40);
  }
  for (const key of ['bg-garden-near', 'bg-galaxy-near', 'bg-near']) {
    fadeTextureBottom(scene, key, 36);
  }
}

/** Global idle/run/jump/fall/wall animations for the playable characters. */
export function createPlayerAnimations(scene: Phaser.Scene): void {
  for (const id of ['ninja', 'robot', 'astro']) {
    const base = `player-${id}`;
    const idleKey = `${base}-idle`;
    if (!scene.anims.exists(idleKey)) {
      scene.anims.create({
        key: idleKey,
        frames: [
          { key: base, duration: 640 },
          { key: `${base}-idle-1`, duration: 220 },
          { key: base, duration: 300 },
          { key: `${base}-idle-2`, duration: 140 },
          { key: base, duration: 320 },
          { key: `${base}-idle-3`, duration: 220 },
          { key: base, duration: 520 },
        ],
        repeat: -1,
      });
    }

    const runKey = `${base}-run`;
    if (!scene.anims.exists(runKey)) {
      const durations = [95, 105, 95, 105];
      scene.anims.create({
        key: runKey,
        frames: durations.map((duration, i) => ({ key: `${base}-run-${i}`, duration })),
        repeat: -1,
      });
    }

    const jumpKey = `${base}-jump`;
    if (!scene.anims.exists(jumpKey)) {
      scene.anims.create({
        key: jumpKey,
        frames: [
          { key: `${base}-jump-0`, duration: 120 },
          { key: `${base}-jump-1`, duration: 150 },
        ],
        repeat: -1,
      });
    }

    const fallKey = `${base}-fall`;
    if (!scene.anims.exists(fallKey)) {
      scene.anims.create({
        key: fallKey,
        frames: [
          { key: `${base}-fall-0`, duration: 130 },
          { key: `${base}-fall-1`, duration: 130 },
        ],
        repeat: -1,
      });
    }

    const wallKey = `${base}-wall`;
    if (!scene.anims.exists(wallKey)) {
      scene.anims.create({
        key: wallKey,
        frames: [
          { key: `${base}-wall-0`, duration: 150 },
          { key: `${base}-wall-1`, duration: 130 },
        ],
        repeat: -1,
      });
    }
  }
}

/** Three-frame pulsing laser loop for floor spike hazards. */
export function createSpikeAnimations(scene: Phaser.Scene): void {
  const key = 'spikes-loop';
  if (!scene.anims.exists(key)) {
    scene.anims.create({
      key,
      frames: [
        { key: 'spikes-0', duration: 140 },
        { key: 'spikes-1', duration: 110 },
        { key: 'spikes-2', duration: 140 },
      ],
      repeat: -1,
    });
  }
  const wallKey = 'wall-spikes-loop';
  if (!scene.anims.exists(wallKey)) {
    scene.anims.create({
      key: wallKey,
      frames: [
        { key: 'spikes-wall-0', duration: 140 },
        { key: 'spikes-wall-1', duration: 110 },
        { key: 'spikes-wall-2', duration: 140 },
      ],
      repeat: -1,
    });
  }
}

/** Two-frame flag flutter loop for activated checkpoint totems. */
export function createCheckpointAnimations(scene: Phaser.Scene): void {
  const key = 'checkpoint-active-loop';
  if (scene.anims.exists(key)) {
    return;
  }
  scene.anims.create({
    key,
    frames: [
      { key: 'checkpoint-active-0', duration: 240 },
      { key: 'checkpoint-active-1', duration: 200 },
    ],
    repeat: -1,
  });
}
