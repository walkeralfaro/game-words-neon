import Phaser from 'phaser';

/**
 * Tiny 5x7 bitmap pixel font generated at boot (zero external assets, D-007).
 * Every glyph is baked as white dots (1 texture px = 1 font dot); PixelText
 * scales them by whole integers and tints them, so all UI/sign text shares the
 * same crisp pixel grid as the rest of the art.
 */
const GLYPHS: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..###', '....#', '....#', '....#', '....#', '#...#', '.###.'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '!': ['#', '#', '#', '#', '#', '.', '#'],
  '¡': ['#', '.', '#', '#', '#', '#', '#'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '¿': ['..#..', '.....', '..#..', '.#...', '#....', '#...#', '.###.'],
  '.': ['.', '.', '.', '.', '.', '.', '#'],
  ',': ['..', '..', '..', '..', '..', '.#', '#.'],
  ':': ['.', '.', '#', '.', '.', '#', '.'],
  ';': ['.', '.', '#', '.', '.', '.#', '#.'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '_': ['.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '(': ['..#', '.#.', '#..', '#..', '#..', '.#.', '..#'],
  ')': ['#..', '.#.', '..#', '..#', '..#', '.#.', '#..'],
  "'": ['#', '#', '.', '.', '.', '.', '.'],
  '"': ['#.#', '#.#', '...', '...', '...', '...', '...'],
  '×': ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  '·': ['.', '.', '.', '#', '.', '.', '.'],
  '<': ['...#', '..#.', '.#..', '#...', '.#..', '..#.', '...#'],
  '>': ['#...', '.#..', '..#.', '...#', '..#.', '.#..', '#...'],
  '←': ['.....', '..#..', '.#...', '#####', '.#...', '..#..', '.....'],
  '→': ['.....', '..#..', '...#.', '#####', '...#.', '..#..', '.....'],
  '↑': ['..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..', '..#..'],
  '↓': ['..#..', '..#..', '..#..', '..#..', '#.#.#', '.###.', '..#..'],
  '◀': ['.....', '..#..', '.##..', '###..', '.##..', '..#..', '.....'],
  '▶': ['.....', '..#..', '..##.', '..###', '..##.', '..#..', '.....'],
  '▲': ['.....', '..#..', '..#..', '.###.', '.###.', '#####', '.....'],
  '▼': ['.....', '#####', '.###.', '.###.', '..#..', '..#..', '.....'],
  '•': ['...', '...', '.#.', '###', '.#.', '...', '...'],
  '★': ['..#..', '..#..', '#####', '.###.', '.###.', '##.##', '#...#'],
};

const CHAR_HEIGHT = 7;
const LINE_GAP = 3;
const SPACE_ADVANCE = 3;

const ACCENTS: Record<string, string> = {
  Á: 'A', À: 'A', Ä: 'A', Â: 'A',
  É: 'E', È: 'E', Ë: 'E', Ê: 'E',
  Í: 'I', Ì: 'I', Ï: 'I', Î: 'I',
  Ó: 'O', Ò: 'O', Ö: 'O', Ô: 'O',
  Ú: 'U', Ù: 'U', Ü: 'U', Û: 'U',
  Ñ: 'N', Ç: 'C',
};

export function normalizeGlyphChar(ch: string): string {
  const up = ch.toUpperCase();
  return ACCENTS[up] ?? up;
}

function glyphRows(ch: string): string[] | undefined {
  return GLYPHS[normalizeGlyphChar(ch)];
}

function glyphWidth(rows: string[]): number {
  return rows.reduce((m, r) => Math.max(m, r.length), 0);
}

function bakeGlyph(scene: Phaser.Scene, key: string, mask: boolean[][], w: number, h: number): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const g = scene.make.graphics({ x: 0, y: 0 });
  g.fillStyle(0xffffff, 1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y][x]) {
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  g.generateTexture(key, w, h);
  g.destroy();
}

export function generatePixelFont(scene: Phaser.Scene): void {
  for (const [ch, rows] of Object.entries(GLYPHS)) {
    const w = glyphWidth(rows);
    const fill: boolean[][] = [];
    for (let y = 0; y < CHAR_HEIGHT; y++) {
      const row: boolean[] = [];
      for (let x = 0; x < w; x++) {
        row.push(rows[y]?.[x] === '#');
      }
      fill.push(row);
    }
    bakeGlyph(scene, `pf:${ch}`, fill, w, CHAR_HEIGHT);

    // 1-dot outline texture (8-neighbour dilation), white so it can be tinted.
    const ow = w + 2;
    const oh = CHAR_HEIGHT + 2;
    const outline: boolean[][] = [];
    for (let y = 0; y < oh; y++) {
      const row: boolean[] = [];
      for (let x = 0; x < ow; x++) {
        let hit = false;
        for (let dy = -1; dy <= 1 && !hit; dy++) {
          for (let dx = -1; dx <= 1 && !hit; dx++) {
            const sx = x - 1 + dx;
            const sy = y - 1 + dy;
            if (sy >= 0 && sy < CHAR_HEIGHT && sx >= 0 && sx < w && fill[sy][sx]) {
              hit = true;
            }
          }
        }
        row.push(hit);
      }
      outline.push(row);
    }
    bakeGlyph(scene, `pfo:${ch}`, outline, ow, oh);
  }
}

function toColorInt(value: string | number): number {
  if (typeof value === 'number') {
    return value;
  }
  const trimmed = value.trim();
  if (trimmed.startsWith('#')) {
    return parseInt(trimmed.slice(1), 16);
  }
  return Phaser.Display.Color.HexStringToColor(trimmed).color;
}

export interface PixelTextStyle {
  /** Logical pixels per font dot (whole number). Default 2. */
  scale?: number;
  color?: string | number;
  align?: 'left' | 'center' | 'right';
  outline?: string | number | null;
  background?: string | number | null;
  backgroundAlpha?: number;
  /** Padding around the text box, in font dots. Default 2. */
  padding?: number;
}

/** Drop-in pixel-art replacement for the Phaser Text calls this game needs. */
export class PixelText extends Phaser.GameObjects.Container {
  private dotSize: number;
  private colorInt: number;
  private outlineInt: number | null;
  private bgInt: number | null;
  private bgAlpha: number;
  private padDots: number;
  private align: 'left' | 'center' | 'right';
  private anchorX = 0;
  private anchorY = 0;
  private content: string;
  private fillImages: Phaser.GameObjects.Image[] = [];
  private boxWidth = 0;
  private boxHeight = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, style: PixelTextStyle = {}) {
    super(scene, x, y);
    this.dotSize = Math.max(1, Math.round(style.scale ?? 2));
    this.colorInt = toColorInt(style.color ?? '#ffffff');
    this.outlineInt = style.outline === null || style.outline === undefined ? null : toColorInt(style.outline);
    this.bgInt = style.background === null || style.background === undefined ? null : toColorInt(style.background);
    this.bgAlpha = style.backgroundAlpha ?? 0.9;
    this.padDots = style.padding ?? 2;
    this.align = style.align ?? 'left';
    this.content = text;
    scene.add.existing(this);
    this.rebuild();
  }

  get text(): string {
    return this.content;
  }

  get pixelWidth(): number {
    return this.boxWidth;
  }

  get pixelHeight(): number {
    return this.boxHeight;
  }

  setText(value: string): this {
    const next = String(value);
    if (next === this.content) {
      return this;
    }
    this.content = next;
    this.rebuild();
    return this;
  }

  setColor(value: string | number): this {
    this.colorInt = toColorInt(value);
    for (const img of this.fillImages) {
      img.setTint(this.colorInt);
    }
    return this;
  }

  setBackgroundColor(value: string | number | null): this {
    const next = value === null ? null : toColorInt(value);
    if (next === this.bgInt) {
      return this;
    }
    this.bgInt = next;
    this.rebuild();
    return this;
  }

  setAlign(align: 'left' | 'center' | 'right'): this {
    if (align === this.align) {
      return this;
    }
    this.align = align;
    this.rebuild();
    return this;
  }

  setOrigin(x = 0.5, y?: number): this {
    this.anchorX = x;
    this.anchorY = y ?? x;
    this.rebuild();
    return this;
  }

  private rebuild(): void {
    this.removeAll(true);
    this.fillImages = [];

    const lines = this.content.split('\n');
    const dot = this.dotSize;
    const normalizedLines = lines.map((line) => [...line].map(normalizeGlyphChar).join(''));

    const lineWidths: number[] = [];
    let maxDots = 0;
    for (const line of normalizedLines) {
      let w = 0;
      for (const ch of line) {
        if (ch === ' ') {
          w += SPACE_ADVANCE + 1;
          continue;
        }
        const rows = glyphRows(ch);
        w += (rows ? glyphWidth(rows) : 4) + 1;
      }
      w = Math.max(0, w - 1);
      lineWidths.push(w);
      maxDots = Math.max(maxDots, w);
    }

    this.boxWidth = maxDots * dot;
    this.boxHeight = (normalizedLines.length * CHAR_HEIGHT + Math.max(0, normalizedLines.length - 1) * LINE_GAP) * dot;

    const offX = -Math.round(this.anchorX * this.boxWidth);
    const offY = -Math.round(this.anchorY * this.boxHeight);

    if (this.bgInt !== null && this.boxWidth > 0) {
      const pad = this.padDots * dot;
      const bg = this.scene.add.rectangle(
        offX + this.boxWidth / 2,
        offY + this.boxHeight / 2,
        this.boxWidth + pad * 2,
        this.boxHeight + pad * 2,
        this.bgInt,
        this.bgAlpha,
      );
      bg.setOrigin(0.5);
      this.add(bg);
    }

    const placed: Array<{ ch: string; x: number; y: number }> = [];
    let y = offY;
    for (let i = 0; i < normalizedLines.length; i++) {
      const line = normalizedLines[i];
      const linePx = lineWidths[i] * dot;
      let x = offX;
      if (this.align === 'center') {
        x = offX + Math.round((this.boxWidth - linePx) / 2);
      } else if (this.align === 'right') {
        x = offX + (this.boxWidth - linePx);
      }
      for (const ch of line) {
        if (ch === ' ') {
          x += (SPACE_ADVANCE + 1) * dot;
          continue;
        }
        const rows = glyphRows(ch);
        if (!rows) {
          x += 4 * dot;
          continue;
        }
        placed.push({ ch, x, y });
        x += (glyphWidth(rows) + 1) * dot;
      }
      y += (CHAR_HEIGHT + LINE_GAP) * dot;
    }

    if (this.outlineInt !== null) {
      for (const p of placed) {
        const img = this.scene.add.image(p.x - dot, p.y - dot, `pfo:${p.ch}`);
        img.setOrigin(0, 0).setScale(dot).setTint(this.outlineInt);
        this.add(img);
      }
    }
    for (const p of placed) {
      const img = this.scene.add.image(p.x, p.y, `pf:${p.ch}`);
      img.setOrigin(0, 0).setScale(dot).setTint(this.colorInt);
      this.add(img);
      this.fillImages.push(img);
    }
  }
}

export function addPixelText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: PixelTextStyle = {},
): PixelText {
  return new PixelText(scene, x, y, text, style);
}
