import Phaser from 'phaser';
import { getWorldVisuals } from '../data/worldVisuals';
import { TILE_SIZE, feetToPixel, tileCenter } from '../types';
import type { LevelData, WordData } from '../types';
import { ParallaxBackground } from './BackgroundFactory';
import { PixelText } from './PixelFont';

export interface LetterRuntime {
  index: number;
  char: string;
  image: Phaser.Physics.Arcade.Image;
  text: PixelText;
  glow: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Image;
  sparkles: Phaser.GameObjects.Container;
  collected: boolean;
}

export interface CheckpointRuntime {
  image: Phaser.Physics.Arcade.Sprite;
  glow: Phaser.GameObjects.Image;
  respawn: { x: number; y: number };
  active: boolean;
}

export interface DoorRuntime {
  image: Phaser.GameObjects.Image;
  label: PixelText;
  setOpen: (open: boolean) => void;
}

export interface MovingPlatformMotion {
  axis: 'x' | 'y';
  min: number;
  max: number;
  speed: number;
  dir: 1 | -1;
  glow: Phaser.GameObjects.Image;
}

export interface BuiltLevel {
  background: ParallaxBackground;
  platforms: Phaser.Physics.Arcade.StaticGroup;
  onewayPlatforms: Phaser.Physics.Arcade.StaticGroup;
  movingPlatforms: Phaser.Physics.Arcade.Image[];
  letters: LetterRuntime[];
  lettersGroup: Phaser.Physics.Arcade.StaticGroup;
  checkpoints: CheckpointRuntime[];
  checkpointsGroup: Phaser.Physics.Arcade.StaticGroup;
  hazardsGroup: Phaser.Physics.Arcade.StaticGroup;
  door: DoorRuntime;
  doorImage: Phaser.GameObjects.Image;
}

/**
 * Advances the ping-pong motion of every moving platform: reverses direction
 * when the platform reaches either end of its track (the physics body keeps
 * moving by its velocity, so collisions stay step-accurate) and keeps the
 * cosmetic glow attached.
 */
export function updateMovingPlatforms(platforms: Phaser.Physics.Arcade.Image[]): void {
  for (const img of platforms) {
    const motion = img.getData('motion') as MovingPlatformMotion | undefined;
    if (!motion) {
      continue;
    }
    const body = img.body as Phaser.Physics.Arcade.Body;
    const pos = motion.axis === 'x' ? img.x : img.y;
    if (motion.dir > 0 && pos >= motion.max) {
      motion.dir = -1;
    } else if (motion.dir < 0 && pos <= motion.min) {
      motion.dir = 1;
    }
    if (motion.axis === 'x') {
      body.setVelocity(motion.dir * motion.speed, 0);
    } else {
      body.setVelocity(0, motion.dir * motion.speed);
    }
    motion.glow.setPosition(img.x, img.y);
  }
}

/**
 * Spawns every entity of a level from its LevelData (GDD D-008).
 * Scenes never place platforms, letters or hazards by hand.
 */
export function buildLevel(scene: Phaser.Scene, level: LevelData, word: WordData): BuiltLevel {
  const background = new ParallaxBackground(scene, level.theme);
  const visuals = getWorldVisuals(level.worldId);

  // Platforms ---------------------------------------------------------------
  const platforms = scene.physics.add.staticGroup();
  const onewayPlatforms = scene.physics.add.staticGroup();
  const movingPlatforms: Phaser.Physics.Arcade.Image[] = [];

  for (const p of level.platforms) {
    const w = p.w * TILE_SIZE;
    const h = p.h * TILE_SIZE;
    const cx = (p.x + p.w / 2) * TILE_SIZE;
    const cy = (p.y + p.h / 2) * TILE_SIZE;
    const glowTint =
      p.kind === 'oneway' ? visuals.onewayGlow : p.kind === 'moving' ? visuals.movingGlow : visuals.solidGlow;

    // Soft additive halo behind the platform: clearly separates the bright
    // foreground platforms from the muted parallax background (visual only,
    // depth 1 below the collision tiles at depth 2).
    const glow = scene.add
      .image(cx, cy, 'glow-soft')
      .setDisplaySize(w + 56, h + 56)
      .setTint(glowTint)
      .setAlpha(0.2)
      .setDepth(1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVertexRoundMode('fullAuto');

    if (p.kind === 'moving') {
      // Moved by Arcade velocity (not a position tween + directControl): the
      // fixed-step world then sees the real platform velocity every step, so
      // riders are carried smoothly instead of receiving spiky impulses when a
      // slow frame moves the tween several physics steps at once.
      const axis: 'x' | 'y' = p.moveAxis === 'y' ? 'y' : 'x';
      const speed = (p.moveSpeedTilesPerSecond ?? 2) * TILE_SIZE;
      const img = scene.physics.add.image(cx, cy, visuals.moving);
      img.setDisplaySize(w, h).setImmovable(true);
      const movingBody = img.body as Phaser.Physics.Arcade.Body;
      movingBody.setAllowGravity(false);
      // Horizontal friction carries riders on the bridge; vertical contact
      // separation carries riders on the lift.
      movingBody.setFriction(1, 1);
      img.setDepth(2).setVertexRoundMode('fullAuto');
      const dist = (p.moveDistanceTiles ?? 4) * TILE_SIZE;
      const start = axis === 'x' ? cx : cy;
      const motion: MovingPlatformMotion = {
        axis,
        min: start,
        max: start + dist,
        speed,
        dir: 1,
        glow,
      };
      img.setData('motion', motion);
      movingBody.setVelocity(axis === 'x' ? speed : 0, axis === 'y' ? speed : 0);
      movingPlatforms.push(img);
    } else {
      const isOneway = p.kind === 'oneway';
      const group = isOneway ? onewayPlatforms : platforms;
      // One static image per tile so the bright pixel cap keeps a constant
      // thickness and panel detail never stretches at any platform size.
      for (let ty = p.y; ty < p.y + p.h; ty++) {
        for (let tx = p.x; tx < p.x + p.w; tx++) {
          const isTop = ty === p.y;
          let key: string;
          if (isOneway) {
            key = visuals.oneway;
          } else if (p.role === 'wall') {
            key = visuals.wallBody;
          } else if (isTop) {
            key = visuals.topVariants[Math.abs(tx * 7 + ty * 13) % visuals.topVariants.length];
          } else {
            key = visuals.body;
          }
          const img = group.create(
            (tx + 0.5) * TILE_SIZE,
            (ty + 0.5) * TILE_SIZE,
            key,
          ) as Phaser.Physics.Arcade.Image;
          img.setDepth(2).setVertexRoundMode('fullAuto');
          if (isOneway) {
            const body = img.body as Phaser.Physics.Arcade.StaticBody;
            body.checkCollision.down = false;
            body.checkCollision.left = false;
            body.checkCollision.right = false;
          }
        }
      }
    }
  }

  // Letters ------------------------------------------------------------------
  const lettersGroup = scene.physics.add.staticGroup();
  const letters: LetterRuntime[] = [];
  for (const letter of level.letters) {
    const char = word.word[letter.index];
    if (!char) {
      throw new Error(`Level ${level.id}: letter index ${letter.index} is outside word ${word.word}`);
    }
    const { x, y } = tileCenter(letter.col, letter.row);
    // Soft gold halo behind the orb (tinted glow texture, additive).
    const glow = scene.add
      .image(x, y, 'glow-soft')
      .setScale(2.4)
      .setTint(0xffd54f)
      .setAlpha(0.55)
      .setDepth(3)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVertexRoundMode('fullAuto');
    // Rotating dashed ring marks letters as collectible/interactive.
    const ring = scene.add
      .image(x, y, 'letter-ring')
      .setTint(0x9df6ff)
      .setAlpha(0.85)
      .setDepth(5)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVertexRoundMode('fullAuto');
    const img = lettersGroup.create(x, y, 'letter-orb') as Phaser.Physics.Arcade.Image;
    img.setDepth(6).setData('letterIndex', letter.index).setVertexRoundMode('fullAuto');
    // Hit area stays 68x68 even while the visual gently pulses.
    (img.body as Phaser.Physics.Arcade.StaticBody).setSize(68, 68);
    const text = new PixelText(scene, x, y, char, {
      scale: 5,
      color: 0x2a1436,
    }).setOrigin(0.5).setDepth(7);
    // Three orbiting sparkles on a slowly spinning container.
    const sparkles = scene.add.container(x, y).setDepth(8);
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2;
      const spark = scene.add
        .image(Math.cos(a) * 40, Math.sin(a) * 40, 'fx-spark')
        .setScale(s === 0 ? 1.15 : 0.85)
        .setTint(s === 1 ? 0x9df6ff : 0xfff3b0);
      sparkles.add(spark);
    }
    scene.tweens.add({ targets: sparkles, angle: 360, duration: 3200, ease: 'Linear', repeat: -1 });
    scene.tweens.add({ targets: ring, angle: -360, duration: 5200, ease: 'Linear', repeat: -1 });
    scene.tweens.add({
      targets: [img, text, sparkles, glow, ring],
      y: y - 12,
      duration: 950,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
    scene.tweens.add({
      targets: img,
      scaleX: 1.07,
      scaleY: 1.07,
      duration: 780,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
    scene.tweens.add({
      targets: glow,
      alpha: 0.82,
      scaleX: 2.75,
      scaleY: 2.75,
      duration: 1080,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
    scene.tweens.add({
      targets: ring,
      alpha: 0.45,
      scaleX: 1.14,
      scaleY: 1.14,
      duration: 1080,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
    letters.push({ index: letter.index, char, image: img, text, glow, ring, sparkles, collected: false });
  }

  // Checkpoints ---------------------------------------------------------------
  const checkpointsGroup = scene.physics.add.staticGroup();
  const checkpoints: CheckpointRuntime[] = [];
  for (const cp of level.checkpoints) {
    // Totem texture is 72x96 (36x48 grid x2), so its center sits 48 px above feet.
    const imgCenter = feetToPixel(cp.col, cp.feetRow, 48);
    const respawn = feetToPixel(cp.col, cp.feetRow, 36);
    const glow = scene.add
      .image(imgCenter.x, imgCenter.y - 26, 'glow-soft')
      .setScale(2.8)
      .setTint(0x00e5ff)
      .setAlpha(0)
      .setVisible(false)
      .setDepth(3)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVertexRoundMode('fullAuto');
    const img = checkpointsGroup.create(imgCenter.x, imgCenter.y, 'checkpoint-inactive') as Phaser.Physics.Arcade.Sprite;
    img.setDepth(5).setVertexRoundMode('fullAuto');
    // Generous trigger zone so a checkpoint is never skipped mid-landing.
    (img.body as Phaser.Physics.Arcade.StaticBody).setSize(112, 88);
    const runtime: CheckpointRuntime = { image: img, glow, respawn, active: false };
    img.setData('checkpoint', runtime);
    checkpoints.push(runtime);
  }

  // Hazards -------------------------------------------------------------------
  const hazardsGroup = scene.physics.add.staticGroup();
  for (const hazard of level.hazards) {
    if (hazard.kind === 'spikes') {
      for (let i = 0; i < hazard.wTiles; i++) {
        const x = (hazard.col + i + 0.5) * TILE_SIZE;
        const y = hazard.feetRow * TILE_SIZE - 24;
        const img = hazardsGroup.create(x, y, 'spikes-0') as Phaser.Physics.Arcade.Sprite;
        img.setDepth(5).setVertexRoundMode('fullAuto');
        if (scene.anims.exists('spikes-loop')) {
          img.play('spikes-loop', true);
        }
      }
    } else if (hazard.kind === 'wallSpikes') {
      for (let i = 0; i < hazard.hTiles; i++) {
        const x =
          hazard.wallFace === 'right'
            ? (hazard.wallCol + 1) * TILE_SIZE + 24
            : hazard.wallCol * TILE_SIZE - 24;
        const y = (hazard.startRow + i + 0.5) * TILE_SIZE;
        const img = hazardsGroup.create(x, y, 'spikes-wall-0') as Phaser.Physics.Arcade.Sprite;
        img.setFlipX(hazard.wallFace === 'left').setDepth(5).setVertexRoundMode('fullAuto');
        if (scene.anims.exists('wall-spikes-loop')) {
          img.play('wall-spikes-loop', true);
        }
      }
    }
  }

  // Exit door ------------------------------------------------------------------
  const doorFeet = feetToPixel(level.door.col, level.door.feetRow, 48);
  const doorImage = scene.physics.add.staticImage(doorFeet.x, doorFeet.y, 'door-closed');
  doorImage.setDepth(4).setVertexRoundMode('fullAuto');
  const doorLabel = new PixelText(scene, doorFeet.x, doorFeet.y - 78, '?', {
    scale: 3,
    color: 0x9df6ff,
    background: 0x0d0a24,
    backgroundAlpha: 0.85,
  }).setOrigin(0.5).setDepth(6);
  const door: DoorRuntime = {
    image: doorImage,
    label: doorLabel,
    setOpen(open: boolean) {
      doorImage.setTexture(open ? 'door-open' : 'door-closed');
      doorLabel.setText(open ? '¡Entra!' : '?');
      doorLabel.setColor(open ? '#aefcff' : '#9df6ff');
    },
  };

  // Signs (teaching without a manual, design doc rule): a pixel post on the
  // ground and pixel text floating above it with a dark outline, high enough
  // that it never covers the player or the platform being taught.
  for (const sign of level.signs) {
    const ground = feetToPixel(sign.col, sign.feetRow, 0);
    scene.add.image(ground.x, ground.y - 56, 'sign-post').setDepth(3).setVertexRoundMode('fullAuto');
    new PixelText(scene, ground.x, ground.y - 126, sign.text, {
      scale: 3,
      color: 0xd9fbff,
      outline: 0x050014,
      align: 'center',
      padding: 1,
    }).setOrigin(0.5, 1).setDepth(6);
  }

  return {
    background,
    platforms,
    onewayPlatforms,
    movingPlatforms,
    letters,
    lettersGroup,
    checkpoints,
    checkpointsGroup,
    hazardsGroup,
    door,
    doorImage,
  };
}
