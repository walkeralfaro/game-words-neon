import Phaser from 'phaser';
import { getLevel } from '../data/levels';
import { getWorldOfLevel } from '../data/worlds';
import { getCharacter } from '../data/characters';
import { getWord } from '../data/words';
import { Player } from '../objects/Player';
import { CombinedInput } from '../systems/InputProvider';
import { Hud } from '../systems/Hud';
import { TouchControls } from '../systems/TouchControls';
import { GameAudio } from '../systems/GameAudio';
import { SaveStore } from '../systems/SaveStore';
import { buildLevel, updateMovingPlatforms } from '../systems/LevelBuilder';
import { JetpackExhaust } from '../systems/JetpackExhaust';
import { CannonJumpEffects } from '../systems/CannonJumpEffects';
import { CannonJumpAimIndicator } from '../systems/CannonJumpAimIndicator';
import type { BuiltLevel, CheckpointRuntime, LetterRuntime } from '../systems/LevelBuilder';
import type { SfxKey } from '../systems/SynthAudio';
import { PixelText } from '../systems/PixelFont';
import { CREDITS_FULL } from '../data/credits';
import { TILE_SIZE, VIEW_HEIGHT, VIEW_WIDTH, feetToPixel } from '../types';
import type { LevelData, WordData } from '../types';

interface SceneInitData {
  levelId?: string;
  level?: LevelData;
  characterId?: string;
}

interface HazardPoint {
  x: number;
  y: number;
}

interface BurstOptions {
  speed?: number;
  life?: number;
  scale?: number;
  texture?: string;
  gravity?: number;
  additive?: boolean;
}

type WindowWithGameState = Window & { render_game_to_text?: () => string };

const STEP_SFX: readonly SfxKey[] = ['sfx-step-0', 'sfx-step-1', 'sfx-step-2'];
const TENSION_HAZARD_RADIUS = 300;

/**
 * M1 scene: runs one data-driven level (CAT + technical annex).
 * The Kirby hall selector, saves and the other characters' levels land in
 * later milestones; everything here is built from data so they can reuse it.
 *
 * Presentation feedback (audio + particles + pickup/checkpoint animations)
 * lives here and in Player events; gameplay physics is untouched.
 */
export class GameScene extends Phaser.Scene {
  private levelData: LevelData = getLevel('m1-cat');
  private characterId = 'ninja';
  private save!: SaveStore;

  private player!: Player;
  private built!: BuiltLevel;
  private hud!: Hud;
  private audio!: GameAudio;
  private inputProvider!: CombinedInput;
  private touchControls!: TouchControls;
  private jetpackExhaust!: JetpackExhaust;
  private cannonJumpEffects!: CannonJumpEffects;
  private cannonJumpAimIndicator!: CannonJumpAimIndicator;
  private hazardPoints: HazardPoint[] = [];

  private word!: WordData;
  private respawnPoint = { x: 0, y: 0 };
  private deaths = 0;
  private elapsedMs = 0;
  private collectedCount = 0;
  private wordComplete = false;
  private completed = false;
  private paused = false;
  private invulnerableUntil = 0;
  private doorHintUntil = 0;
  private dropThroughUntil = 0;
  private camSnap = true;
  private readonly spokenLetters = new Set<string>();

  private messageText!: PixelText;
  private pauseOverlay!: Phaser.GameObjects.Container;
  private completeOverlay!: Phaser.GameObjects.Container;
  private completeTitle!: PixelText;
  private completeSubtitle!: PixelText;
  private completeStats!: PixelText;
  private completeStars: PixelText[] = [];
  private completeReadyAt = 0;

  constructor() {
    super('Game');
  }

  init(data: SceneInitData): void {
    this.save = SaveStore.load();
    this.levelData = data.level ?? getLevel(data.levelId ?? 'm1-cat');
    const requested = data.characterId ?? this.save.selectedCharacterId;
    this.characterId = this.save.isCharacterUnlocked(requested) ? requested : 'ninja';
    this.deaths = 0;
    this.elapsedMs = 0;
    this.collectedCount = 0;
    this.wordComplete = false;
    this.completed = false;
    this.paused = false;
    this.completeReadyAt = 0;
    this.invulnerableUntil = 0;
    this.doorHintUntil = 0;
    this.dropThroughUntil = 0;
    this.camSnap = true;
    this.spokenLetters.clear();
  }

  create(): void {
    const level = this.levelData;
    this.word = getWord(level.wordId);
    const worldWidth = level.worldWidthTiles * TILE_SIZE;
    const worldHeight = level.worldHeightTiles * TILE_SIZE;

    this.physics.world.setBounds(0, 0, worldWidth, worldHeight);
    this.physics.world.setBoundsCollision(true, true, true, false);

    this.built = buildLevel(this, level, this.word);
    this.hazardPoints = this.built.hazardsGroup.getChildren().map((child) => {
      const img = child as Phaser.GameObjects.Image;
      return { x: img.x, y: img.y };
    });

    const spawn = feetToPixel(level.spawn.col, level.spawn.feetRow, 36);
    this.respawnPoint = { ...spawn };
    this.player = new Player(this, spawn.x, spawn.y, getCharacter(this.characterId));
    this.jetpackExhaust = new JetpackExhaust(this);
    this.cannonJumpEffects = new CannonJumpEffects(this);
    this.cannonJumpAimIndicator = new CannonJumpAimIndicator(this);
    this.player.setWallSources(this.built.platforms, this.built.movingPlatforms);

    const cam = this.cameras.main;
    cam.setBackgroundColor(level.theme.skyColor);
    cam.setBounds(0, 0, worldWidth, worldHeight);
    cam.roundPixels = true;
    this.snapCamera();
    cam.fadeIn(250);

    this.physics.add.collider(this.player, this.built.platforms);
    this.physics.add.collider(
      this.player,
      this.built.onewayPlatforms,
      undefined,
      () => this.time.now >= this.dropThroughUntil,
    );
    if (this.built.movingPlatforms.length > 0) {
      this.physics.add.collider(this.player, this.built.movingPlatforms);
    }

    this.physics.add.overlap(this.player, this.built.lettersGroup, (_player, obj) => {
      const image = obj as Phaser.Physics.Arcade.Image;
      this.collectLetter(image.getData('letterIndex') as number);
    });
    this.physics.add.overlap(this.player, this.built.checkpointsGroup, (_player, obj) => {
      const image = obj as Phaser.Physics.Arcade.Image;
      const checkpoint = image.getData('checkpoint') as CheckpointRuntime | undefined;
      if (checkpoint && !checkpoint.active) {
        this.activateCheckpoint(checkpoint);
      }
    });
    this.physics.add.overlap(this.player, this.built.hazardsGroup, () => {
      this.killPlayer();
    });
    this.physics.add.overlap(this.player, this.built.doorImage, () => {
      if (this.completed) {
        return;
      }
      if (this.wordComplete) {
        this.completeLevel();
      } else if (this.time.now > this.doorHintUntil) {
        this.doorHintUntil = this.time.now + 2500;
        const missing = this.word.word.length - this.collectedCount;
        this.showMessage(`Te faltan ${missing} ${missing === 1 ? 'letra' : 'letras'}`);
        this.audio.playSfx('sfx-door-locked');
        this.tweens.add({ targets: this.built.door.image, x: this.built.door.image.x + 4, duration: 40, yoyo: true, repeat: 3 });
      }
    });

    this.audio = new GameAudio(this, { worldId: level.worldId });
    this.bindPlayerFeedback();

    this.hud = new Hud(
      this,
      this.word,
      () => this.toggleSound(),
      this.player.character,
      `NIVEL ${level.order}`,
    );
    this.hud.setSoundMuted(this.audio.isMuted);

    if (import.meta.env.DEV) {
      const win = window as WindowWithGameState;
      win.render_game_to_text = () =>
        JSON.stringify({
          scene: 'game',
          levelId: this.levelData.id,
          levelOrder: this.levelData.order,
          worldId: this.levelData.worldId,
          characterId: this.characterId,
          phase: this.completed ? 'completed' : this.paused ? 'paused' : 'playing',
          deaths: this.deaths,
          collected: this.collectedCount,
          wordComplete: this.wordComplete,
          airJumpAvailable: this.player.airJumpAvailable,
          cannonCharging: this.player.cannonIsCharging,
          cannonCharge: Number(this.player.cannonChargeRatio.toFixed(2)),
          cannonAimDegrees: Math.round(this.player.cannonAimAngleDegrees),
          cannonAimVector: this.player.cannonAimDirection,
          jetpackActive: this.player.jetpackIsActive,
          jetpackRecharging: this.player.jetpackIsRecharging,
          jetpackFuel: Number(this.player.jetpackFuelRemaining.toFixed(2)),
          jetpackFuelCapacity: this.player.jetpackFuelCapacity,
          wallSlideState: this.player.wallSlidePhase,
          playerAnim: this.player.currentAnim,
          onFloor: (this.player.body as Phaser.Physics.Arcade.Body).blocked.down,
          onWall:
            (this.player.body as Phaser.Physics.Arcade.Body).blocked.left ||
            (this.player.body as Phaser.Physics.Arcade.Body).blocked.right,
          playerX: Math.round(this.player.x),
          playerY: Math.round(this.player.y),
          playerVX: Math.round((this.player.body as Phaser.Physics.Arcade.Body).velocity.x),
          playerVY: Math.round((this.player.body as Phaser.Physics.Arcade.Body).velocity.y),
          audioMuted: this.audio.isMuted,
          inTestZone: this.player.x >= 120 * TILE_SIZE,
          unlockedLevel: this.save.snapshot.unlockedLevel,
          learnedWords: this.save.learnedWords(),
        });
    }

    this.touchControls = new TouchControls(this, () => this.togglePause());
    this.touchControls.setDefaultActionLabel(this.player.character.controls.touchActionLabel);
    this.touchControls.setDownButtonVisible(!this.player.usesCannonJump);
    this.inputProvider = new CombinedInput(this, () => this.touchControls.state);

    this.messageText = new PixelText(this, VIEW_WIDTH / 2, 196, '', {
      scale: 3,
      color: 0xfff3c4,
      background: 0x0b081e,
      backgroundAlpha: 0.9,
      padding: 2,
      outline: 0x050014,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1100).setAlpha(0);

    this.pauseOverlay = this.makeOverlay('PAUSA', 'ESC o P para seguir\nQ salir a la sala  ·  R reiniciar');
    const exitButton = this.add
      .rectangle(VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 86, 240, 48, 0x0d0a24, 0.92)
      .setStrokeStyle(2, 0xff2e88, 0.9)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    exitButton.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      if (this.paused) {
        this.exitToWorldRoom();
      }
    });
    const exitLabel = new PixelText(this, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 86, 'SALIR A LA SALA', {
      scale: 2,
      color: 0xffd6e6,
    }).setOrigin(0.5);
    this.pauseOverlay.add([exitButton, exitLabel]);

    this.completeOverlay = this.add.container(0, 0).setScrollFactor(0).setDepth(1200);
    const completeBg = this.add.rectangle(0, 0, VIEW_WIDTH, VIEW_HEIGHT, 0x0a0820, 0.88).setOrigin(0, 0);
    this.completeTitle = new PixelText(this, VIEW_WIDTH / 2, 158, '¡NIVEL COMPLETADO!', {
      scale: 5,
      color: 0x00e5ff,
      outline: 0x050014,
    }).setOrigin(0.5);
    this.completeSubtitle = new PixelText(this, VIEW_WIDTH / 2, 238, '', {
      scale: 3,
      color: 0xffd54f,
      align: 'center',
      outline: 0x050014,
    }).setOrigin(0.5);
    this.completeStars = [0, 1, 2].map((i) =>
      new PixelText(this, VIEW_WIDTH / 2 + (i - 1) * 84, 322, '★', {
        scale: 5,
        color: 0x3a3a5c,
        outline: 0x050014,
      }).setOrigin(0.5),
    );
    this.completeStats = new PixelText(this, VIEW_WIDTH / 2, 448, '', {
      scale: 2,
      color: 0xffffff,
      align: 'center',
      outline: 0x050014,
    }).setOrigin(0.5);
    const completeFooter = new PixelText(
      this,
      VIEW_WIDTH / 2,
      610,
      'Pulsa SALTO para volver a la sala\nR para repetir  ·  Q salir',
      {
        scale: 2,
        color: 0xd6f6ff,
        align: 'center',
        outline: 0x050014,
      },
    ).setOrigin(0.5);
    this.completeOverlay.add([
      completeBg,
      this.completeTitle,
      this.completeSubtitle,
      ...this.completeStars,
      this.completeStats,
      completeFooter,
    ]);
    this.completeOverlay.setVisible(false);
  }

  update(time: number, delta: number): void {
    if (!this.player) {
      return;
    }
    if (this.built.movingPlatforms.length > 0) {
      updateMovingPlatforms(this.built.movingPlatforms);
    }
    let input = this.inputProvider.poll(this);

    if (input.muteTogglePressed) {
      this.toggleSound();
    }
    if (input.pausePressed && !this.completed) {
      this.togglePause();
      return;
    }
    if (input.restartPressed) {
      this.scene.restart({ levelId: this.levelData.id, characterId: this.characterId });
      return;
    }
    if (input.exitPressed && (this.paused || this.completed)) {
      this.exitToWorldRoom();
      return;
    }
    if (this.paused) {
      return;
    }
    if (this.completed) {
      if (this.time.now >= this.completeReadyAt && (input.jumpPressed || input.exitPressed)) {
        this.exitToWorldRoom();
        return;
      }
      this.audio.update(delta);
      return;
    }
    if (input.testTeleportPressed) {
      this.teleportToTestZone();
    }

    // Down + jump while standing drops through one-way platforms instead
    // of jumping (the one-way collider process callback honours the window).
    const playerBody = this.player.body as Phaser.Physics.Arcade.Body;
    if (
      !this.player.usesCannonJump &&
      input.moveY > 0.5 &&
      input.jumpPressed &&
      playerBody.blocked.down
    ) {
      this.dropThroughUntil = time + 280;
      input = { ...input, jumpPressed: false, jumpHeld: false };
      this.audio.playSfx('sfx-drop');
      this.spawnDust(this.player.x, this.player.y + 36, 4);
    }

    this.elapsedMs += delta;
    this.player.step(delta, input);
    this.cannonJumpAimIndicator.update(this.player);
    this.jetpackExhaust.update(delta, this.player);
    this.updateCamera(delta);
    this.built.background.update(this.cameras.main.scrollX, this.cameras.main.scrollY);
    if (this.player.usesJetpack) {
      this.hud.setJetpackStatus(
        this.player.jetpackFuelRemaining,
        this.player.jetpackFuelCapacity,
        this.player.jetpackIsActive,
        this.player.jetpackIsRecharging,
      );
    } else if (this.player.usesCannonJump) {
      this.hud.setCannonCharge(
        this.player.cannonChargeSeconds,
        this.player.cannonMaxChargeSeconds,
        this.player.cannonIsCharging,
        this.player.cannonAimAngleDegrees,
      );
    } else {
      this.hud.setDoubleJumpAvailable(this.player.airJumpAvailable);
    }
    this.hud.setStats(this.deaths, this.elapsedMs / 1000);

    if (this.player.y > this.levelData.worldHeightTiles * TILE_SIZE + 80) {
      this.killPlayer();
    }

    this.audio.setIntensity(this.computeMusicIntensity());
    this.audio.update(delta);
  }

  private bindPlayerFeedback(): void {
    this.player.on('footstep', (index: number) => {
      const i = Phaser.Math.Clamp(Math.floor(Number(index) || 0), 0, STEP_SFX.length - 1);
      this.audio.playSfx(STEP_SFX[i], { rate: 0.94 + i * 0.045, volume: 0.85 });
      this.spawnDust(this.player.x, this.player.y + 34, 2);
    });
    this.player.on('jump', () => {
      this.audio.playSfx('sfx-jump');
      this.spawnDust(this.player.x, this.player.y + 34, 4);
    });
    this.player.on('airJump', () => {
      this.audio.playSfx('sfx-double-jump');
      this.flashGlow(this.player.x, this.player.y, 0xff9ec7, 0.5, 2.2, 220);
      this.burst(this.player.x, this.player.y, 0xff9ec7, 8, { speed: 130, life: 0.4, scale: 1.05 });
      this.burst(this.player.x, this.player.y, 0x9df6ff, 4, { speed: 95, life: 0.36, scale: 0.9 });
    });
    this.player.on('wallJump', () => {
      this.audio.playSfx('sfx-wall-jump');
      this.flashGlow(this.player.x, this.player.y, 0x00e5ff, 0.5, 2.0, 220);
      this.burst(this.player.x, this.player.y, 0x00e5ff, 7, { speed: 135, life: 0.4, scale: 1 });
      this.burst(this.player.x, this.player.y, 0xffd54f, 4, { speed: 100, life: 0.36, scale: 0.9 });
    });
    this.player.on('cannonLaunch', (chargeRatio: number, velocityX: number, velocityY: number) => {
      const strength = Phaser.Math.Clamp(Number(chargeRatio) || 0, 0, 1);
      this.audio.playSfx('sfx-wall-jump', {
        rate: 0.82 + strength * 0.28,
        volume: 0.7 + strength * 0.3,
      });
      this.cannonJumpEffects.play(this.player, strength, velocityX, velocityY);
    });
    this.player.on('land', (impactSpeed: number) => {
      const strength = Phaser.Math.Clamp(Number(impactSpeed) / 1100, 0.35, 1);
      this.audio.playSfx('sfx-land', { volume: 0.55 + 0.45 * strength, rate: 0.94 + 0.1 * strength });
      this.spawnDust(this.player.x, this.player.y + 35, 4 + Math.round(4 * strength));
      if (strength > 0.6) {
        this.flashGlow(this.player.x, this.player.y + 30, 0xd6e4ff, 0.35, 1.6, 190);
      }
    });
    this.player.on('wallSlide', () => {
      this.audio.playSfx('sfx-wall-grip');
      this.burst(this.player.x, this.player.y, 0x00e5ff, 4, { speed: 70, life: 0.3, scale: 0.85 });
    });
    this.player.on('wallSlideEnd', () => {
      this.audio.playSfx('sfx-wall-slip', { volume: 0.55 });
      this.burst(this.player.x, this.player.y + 12, 0xffd54f, 4, { speed: 80, life: 0.28, scale: 0.85 });
    });
  }

  private computeMusicIntensity(): number {
    let intensity = 0;
    if (this.player.wallSlidePhase !== 'none') {
      intensity = 0.72;
    }
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (body.velocity.y > 900) {
      intensity = Math.max(intensity, 0.5);
    }
    const radiusSq = TENSION_HAZARD_RADIUS * TENSION_HAZARD_RADIUS;
    for (const hazard of this.hazardPoints) {
      const dx = this.player.x - hazard.x;
      const dy = this.player.y - hazard.y;
      if (dx * dx + dy * dy <= radiusSq) {
        intensity = 1;
        break;
      }
    }
    return intensity;
  }

  private toggleSound(): void {
    const muted = this.audio.toggleMute();
    this.hud.setSoundMuted(muted);
  }

  /** Small burst of additive pixel sparks tweened outward; no physics cost. */
  private burst(x: number, y: number, tint: number, count: number, options: BurstOptions = {}): void {
    const speed = options.speed ?? 115;
    const life = options.life ?? 0.45;
    const baseScale = options.scale ?? 1;
    const additive = options.additive ?? true;
    const gravity = options.gravity ?? 0;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Phaser.Math.FloatBetween(-0.28, 0.28);
      const distance = speed * life * Phaser.Math.FloatBetween(0.55, 1.1);
      const particleLife = life * Phaser.Math.FloatBetween(0.8, 1.2);
      const spark = this.add
        .image(x + Phaser.Math.FloatBetween(-3, 3), y + Phaser.Math.FloatBetween(-3, 3), options.texture ?? 'fx-spark')
        .setDepth(9)
        .setTint(tint)
        .setScale(baseScale * Phaser.Math.FloatBetween(0.7, 1.2))
        .setAlpha(0.95);
      if (additive) {
        spark.setBlendMode(Phaser.BlendModes.ADD);
      }
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance + gravity * particleLife * particleLife,
        scale: baseScale * 0.15,
        alpha: 0,
        angle: Phaser.Math.FloatBetween(-180, 180),
        duration: particleLife * 1000,
        ease: 'Quad.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
  }

  private spawnDust(x: number, y: number, count: number): void {
    this.burst(x, y, 0xd6e4ff, count, {
      speed: 42,
      life: 0.3,
      scale: 0.95,
      additive: false,
    });
  }

  /** Expanding soft glow used for impacts, double jumps and pickups. */
  private flashGlow(x: number, y: number, tint: number, fromScale: number, toScale: number, durationMs: number): void {
    const glow = this.add
      .image(x, y, 'glow-soft')
      .setDepth(9)
      .setTint(tint)
      .setScale(fromScale)
      .setAlpha(0.85)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: glow,
      scale: toScale,
      alpha: 0,
      duration: durationMs,
      ease: 'Quad.easeOut',
      onComplete: () => glow.destroy(),
    });
  }

  private cameraTarget(): { x: number; y: number } {
    const maxX = Math.max(0, this.levelData.worldWidthTiles * TILE_SIZE - VIEW_WIDTH);
    const maxY = Math.max(0, this.levelData.worldHeightTiles * TILE_SIZE - VIEW_HEIGHT);
    return {
      x: Phaser.Math.Clamp(this.player.x - VIEW_WIDTH * 0.42, 0, maxX),
      y: Phaser.Math.Clamp(this.player.y - VIEW_HEIGHT * 0.6, 0, maxY),
    };
  }

  private snapCamera(): void {
    const target = this.cameraTarget();
    this.cameras.main.scrollX = target.x;
    this.cameras.main.scrollY = target.y;
  }

  private updateCamera(deltaMs: number): void {
    if (this.camSnap) {
      this.snapCamera();
      this.camSnap = false;
      return;
    }
    const target = this.cameraTarget();
    const dt = Math.min(deltaMs, 50) / 1000;
    const kx = 1 - Math.exp(-dt * 7);
    const ky = 1 - Math.exp(-dt * 5.5);
    const cam = this.cameras.main;
    cam.scrollX += (target.x - cam.scrollX) * kx;
    cam.scrollY += (target.y - cam.scrollY) * ky;
  }

  private collectLetter(index: number): void {
    const runtime = this.built.letters.find((l) => l.index === index && !l.collected);
    if (!runtime) {
      return;
    }
    runtime.collected = true;
    this.collectedCount += 1;
    this.animateLetterPickup(runtime);
    this.hud.setLetter(index);
    this.audio.playSfx('sfx-letter');

    if (!this.spokenLetters.has(runtime.char)) {
      this.spokenLetters.add(runtime.char);
      this.speak(runtime.char);
    }

    if (this.collectedCount >= this.word.word.length && !this.wordComplete) {
      this.wordComplete = true;
      this.hud.setWordComplete();
      this.built.door.setOpen(true);
      this.showMessage(`¡${this.word.word}! = ${this.word.translationEs}`);
      this.cameras.main.flash(220, 255, 213, 79);
      this.audio.playSfx('sfx-word-complete');
      this.time.delayedCall(260, () => {
        if (!this.completed) {
          this.audio.playSfx('sfx-door-open');
        }
      });
      this.speak(`${this.word.word}! ${this.word.word}!`);
    }
  }

  /** Disables the pickup body, pops the orb/letter/sparkles, then destroys them. */
  private animateLetterPickup(runtime: LetterRuntime): void {
    const { image, text, glow, ring, sparkles } = runtime;
    const x = image.x;
    const y = image.y;
    (image.body as Phaser.Physics.Arcade.StaticBody).enable = false;
    this.tweens.killTweensOf([image, text, glow, ring, sparkles]);

    this.flashGlow(x, y, 0xffd54f, 0.7, 3.4, 300);
    this.flashGlow(x, y, 0x9df6ff, 0.4, 2.6, 240);
    this.burst(x, y, 0xffd54f, 10, { speed: 150, life: 0.5, scale: 1.1 });
    this.burst(x, y, 0x9df6ff, 6, { speed: 110, life: 0.45, scale: 1 });

    this.tweens.add({
      targets: [image, text],
      scaleX: 1.5,
      scaleY: 1.5,
      alpha: 0,
      duration: 180,
      ease: 'Quad.easeIn',
      onComplete: () => {
        image.destroy();
        text.destroy();
      },
    });
    this.tweens.add({
      targets: [glow, ring, sparkles],
      alpha: 0,
      duration: 150,
      ease: 'Linear',
      onComplete: () => {
        glow.destroy();
        ring.destroy();
        sparkles.destroy();
      },
    });
  }

  private activateCheckpoint(runtime: CheckpointRuntime): void {
    runtime.active = true;
    const image = runtime.image;
    if (this.anims.exists('checkpoint-active-loop')) {
      image.play('checkpoint-active-loop', true);
    } else {
      image.setTexture('checkpoint-active-0');
    }
    // Pop on activation (body stays static; scaling is purely visual).
    image.setScale(1);
    this.tweens.add({
      targets: image,
      scaleX: 1.14,
      scaleY: 1.14,
      duration: 130,
      yoyo: true,
      ease: 'Quad.easeOut',
    });

    const glow = runtime.glow;
    glow.setVisible(true).setAlpha(0).setScale(1.8);
    this.tweens.add({
      targets: glow,
      alpha: 0.72,
      scaleX: 2.9,
      scaleY: 2.9,
      duration: 950,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });

    const cx = image.x;
    const cy = image.y - 24;
    this.flashGlow(cx, cy, 0xffd54f, 0.9, 3.4, 320);
    this.flashGlow(cx, cy, 0x00e5ff, 0.6, 2.8, 280);
    this.burst(cx, cy, 0xffd54f, 10, { speed: 130, life: 0.55, scale: 1.05 });
    this.burst(cx, cy, 0x00e5ff, 8, { speed: 105, life: 0.5, scale: 1 });

    this.respawnPoint = { ...runtime.respawn };
    this.showMessage('¡Checkpoint!');
    this.audio.playSfx('sfx-checkpoint');
  }

  private killPlayer(): void {
    if (this.time.now < this.invulnerableUntil || this.completed || this.paused) {
      return;
    }
    this.deaths += 1;
    this.invulnerableUntil = this.time.now + 700;
    this.cameras.main.flash(140, 255, 82, 82);
    this.cameras.main.shake(90, 0.006);
    this.audio.playSfx('sfx-death');
    this.burst(this.player.x, this.player.y, 0xff2e88, 10, { speed: 150, life: 0.5, scale: 1.05 });
    this.burst(this.player.x, this.player.y, 0x9df6ff, 8, { speed: 120, life: 0.45, scale: 1 });
    this.camSnap = true;
    this.player.resetAt(this.respawnPoint.x, this.respawnPoint.y);
    this.hud.setStats(this.deaths, this.elapsedMs / 1000);
  }

  private completeLevel(): void {
    if (this.completed) {
      return;
    }
    this.completed = true;
    this.completeReadyAt = this.time.now + 450;
    this.player.setControlEnabled(false);
    this.audio.setIntensity(0);
    this.audio.playSfx('sfx-victory');

    const result = this.save.recordLevelResult(
      this.levelData.id,
      this.word.id,
      this.deaths,
      this.elapsedMs,
    );
    const seconds = Math.floor(this.elapsedMs / 1000);
    const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
    const ss = String(seconds % 60).padStart(2, '0');
    this.completeTitle.setText('¡NIVEL COMPLETADO!');
    this.completeSubtitle.setText(`${this.word.word} = ${this.word.translationEs}`);
    this.completeStars.forEach((star, i) => {
      const earned = i < result.bestStars;
      star.setColor(earned ? '#ffd54f' : '#3a3a5c');
      star.setScale(1);
      if (earned) {
        this.tweens.add({
          targets: star,
          scaleX: 1.35,
          scaleY: 1.35,
          duration: 160,
          delay: 180 + i * 150,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
      }
    });
    const lines = [
      `Muertes: ${this.deaths}   Tiempo: ${mm}:${ss}`,
      `Estrellas de este intento: ${result.stars}/3`,
    ];
    if (result.unlockedCharacterIds.length > 0) {
      const names = result.unlockedCharacterIds.map((id) => getCharacter(id).name).join(', ');
      lines.push(`¡Personaje desbloqueado: ${names}!`);
    }
    if (result.unlockedLevelId) {
      const unlockedWord = getWord(getLevel(result.unlockedLevelId).wordId).word;
      lines.push(`¡Nuevo nivel desbloqueado: ${unlockedWord}!`);
    }
    this.completeStats.setText(lines.join('\n'));
    this.completeOverlay.setVisible(true);
    this.cameras.main.flash(200, 255, 255, 255);

    const px = this.player.x;
    const py = this.player.y;
    this.flashGlow(px, py, 0xffd54f, 0.9, 3.8, 380);
    this.burst(px, py, 0xffd54f, 14, { speed: 170, life: 0.7, scale: 1.15, gravity: 160 });
    this.burst(px, py, 0x00e5ff, 10, { speed: 140, life: 0.65, scale: 1.05, gravity: 140 });
    this.time.delayedCall(220, () => {
      if (this.completed) {
        this.burst(px - 64, py - 40, 0xff9ec7, 10, { speed: 120, life: 0.6, scale: 1.05, gravity: 150 });
      }
    });
    this.time.delayedCall(420, () => {
      if (this.completed) {
        this.burst(px + 64, py - 40, 0x9df6ff, 10, { speed: 120, life: 0.6, scale: 1.05, gravity: 150 });
      }
    });
  }

  private togglePause(): void {
    if (this.completed) {
      return;
    }
    this.paused = !this.paused;
    this.pauseOverlay.setVisible(this.paused);
    this.audio.setPaused(this.paused);
    if (this.paused) {
      this.physics.world.pause();
      this.player.setControlEnabled(false);
      this.cannonJumpAimIndicator.update(this.player);
      this.audio.playSfx('sfx-pause');
    } else {
      this.physics.world.resume();
      this.player.setControlEnabled(true);
      this.audio.playSfx('sfx-unpause');
    }
  }

  private exitToWorldRoom(): void {
    const world = getWorldOfLevel(this.levelData.id);
    this.audio.setPaused(false);
    this.physics.world.resume();
    this.scene.start('Selector', { room: 'world', worldId: world.id });
  }

  private teleportToTestZone(): void {
    const level = this.levelData;
    if (!level.testSpawn) {
      return;
    }
    const annexStartX = 120 * TILE_SIZE;
    const target = this.player.x < annexStartX
      ? level.testSpawn
      : level.spawn;
    if (this.completed) {
      this.completed = false;
      this.completeOverlay.setVisible(false);
      this.player.setControlEnabled(true);
    }
    const point = feetToPixel(target.col, target.feetRow, 36);
    this.respawnPoint = { ...point };
    this.player.resetAt(point.x, point.y);
    this.camSnap = true;
    this.showMessage(this.player.x < annexStartX ? 'Zona principal' : 'Zona técnica');
  }

  private showMessage(text: string): void {
    this.messageText.setText(text).setAlpha(1);
    this.tweens.killTweensOf(this.messageText);
    this.tweens.add({
      targets: this.messageText,
      alpha: 0,
      duration: 500,
      delay: 1400,
      ease: 'Linear',
    });
  }

  private speak(text: string): void {
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 0.85;
      synth.cancel();
      this.audio.duck(Phaser.Math.Clamp(text.length * 85 + 900, 1300, 4800));
      synth.speak(utterance);
    } catch {
      // Voice is an aid, never a requirement: the game runs fine without it.
    }
  }

  private makeOverlay(title: string, subtitle: string): Phaser.GameObjects.Container {
    const container = this.add.container(0, 0).setScrollFactor(0).setDepth(1200);
    const bg = this.add.rectangle(0, 0, VIEW_WIDTH, VIEW_HEIGHT, 0x0a0820, 0.86).setOrigin(0, 0);
    const titleText = new PixelText(this, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 70, title, {
      scale: 6,
      color: 0x00e5ff,
      outline: 0x050014,
    }).setOrigin(0.5).setDepth(1201);
    const subtitleText = new PixelText(this, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 6, subtitle, {
      scale: 3,
      color: 0xffffff,
      align: 'center',
      outline: 0x050014,
    }).setOrigin(0.5).setDepth(1201);
    const creditText = new PixelText(this, VIEW_WIDTH / 2, VIEW_HEIGHT - 34, CREDITS_FULL, {
      scale: 2,
      color: 0xd6f6ff,
      align: 'center',
    }).setOrigin(0.5).setDepth(1201).setAlpha(0.85);
    container.add([bg, titleText, subtitleText, creditText]);
    container.setVisible(false);
    return container;
  }
}
