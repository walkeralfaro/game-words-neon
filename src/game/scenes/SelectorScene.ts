import Phaser from 'phaser';
import { CHARACTERS, getCharacter } from '../data/characters';
import { LEVELS, getLevel } from '../data/levels';
import { getWord } from '../data/words';
import { SELECTOR_THEME, WORLDS, getWorld } from '../data/worlds';
import { HALL_VISUALS, getWorldVisuals } from '../data/worldVisuals';
import type { CharacterData, InputSnapshot, LevelData, WorldData, WorldId, WorldVisualTheme } from '../types';
import { Player } from '../objects/Player';
import { CombinedInput } from '../systems/InputProvider';
import { TouchControls } from '../systems/TouchControls';
import { GameAudio, ROOM_MUSIC_BY_ROOM } from '../systems/GameAudio';
import { ParallaxBackground } from '../systems/BackgroundFactory';
import { RoomHud } from '../systems/RoomHud';
import { JetpackExhaust } from '../systems/JetpackExhaust';
import { CannonJumpEffects } from '../systems/CannonJumpEffects';
import { CannonJumpAimIndicator } from '../systems/CannonJumpAimIndicator';
import { SaveStore } from '../systems/SaveStore';
import { PixelText } from '../systems/PixelFont';
import { TILE_SIZE, VIEW_HEIGHT, VIEW_WIDTH, feetToPixel } from '../types';

interface SelectorInitData {
  room?: 'hall' | 'world';
  worldId?: WorldId;
}

interface PadRuntime {
  character: CharacterData;
  sprite: Phaser.GameObjects.Sprite;
  glow: Phaser.GameObjects.Image;
  label: PixelText;
  status: PixelText;
}

interface DoorRuntime {
  baseX: number;
  image: Phaser.GameObjects.Image;
}

interface InteractionRuntime {
  x: number;
  y: number;
  l: number;
  r: number;
  t: number;
  b: number;
  getTitle: () => string;
  getPrompt: () => string;
  getButtonLabel: () => string;
  onConfirm: () => void;
}

type WindowWithState = Window & { render_game_to_text?: () => string };

const FLOOR_ROW = 11;
const FLOOR_TOP = FLOOR_ROW * TILE_SIZE;
const STEP_SFX = ['sfx-step-0', 'sfx-step-1', 'sfx-step-2'] as const;
const HALL_PAD_X = [576, 896, 1088];
const WORLD_DOOR_X = [272, 534, 796, 1058, 1320];

/**
 * Walkable Kirby-style selector (GDD D-005/D-008, docs/features/selector-puertas):
 * one scene renders both the hall (world doors, character podium, word book)
 * and each world room (5 level doors + exit) as a screen-sized room played
 * with the same Player controller but no hazards or death.
 */
export class SelectorScene extends Phaser.Scene {
  private mode: 'hall' | 'world' = 'hall';
  private worldId: WorldId = 'world1';

  private save!: SaveStore;
  private player!: Player;
  private audio!: GameAudio;
  private inputProvider!: CombinedInput;
  private touchControls!: TouchControls;
  private hud!: RoomHud;
  private background!: ParallaxBackground;
  private jetpackExhaust!: JetpackExhaust;
  private cannonJumpEffects!: CannonJumpEffects;
  private cannonJumpAimIndicator!: CannonJumpAimIndicator;
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private visuals: WorldVisualTheme = HALL_VISUALS;
  private backgroundAnchor = { x: 0, y: 0 };

  private transitioning = false;
  private bookIndex = 0;
  private pads: PadRuntime[] = [];
  private doors: DoorRuntime[] = [];
  private interactions: InteractionRuntime[] = [];
  private activeInteraction: InteractionRuntime | null = null;
  private bookStatus: PixelText | null = null;

  constructor() {
    super('Selector');
  }

  init(data: SelectorInitData): void {
    this.mode = data.room ?? 'hall';
    this.worldId = data.worldId ?? 'world1';
    this.transitioning = false;
    this.bookIndex = 0;
    this.pads = [];
    this.doors = [];
    this.interactions = [];
    this.activeInteraction = null;
    this.bookStatus = null;
  }

  create(): void {
    this.save = SaveStore.load();
    const world = this.mode === 'world' ? getWorld(this.worldId) : null;
    const theme = world ? world.roomTheme : SELECTOR_THEME;
    this.visuals = world ? getWorldVisuals(world.id) : HALL_VISUALS;

    this.physics.world.setBounds(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.physics.world.setBoundsCollision(true, true, true, false);

    this.background = new ParallaxBackground(this, theme);
    this.background.update(0, 0);
    this.cameras.main.setBackgroundColor(theme.skyColor);
    this.cameras.main.roundPixels = true;
    this.cameras.main.fadeIn(220);

    this.solids = this.physics.add.staticGroup();
    this.buildRoomBounds();
    this.buildFloor();

    const spawn = feetToPixel(2, FLOOR_ROW, 36);
    this.backgroundAnchor = { ...spawn };
    const character = getCharacter(this.save.selectedCharacterId);
    this.player = new Player(this, spawn.x, spawn.y, character);
    this.jetpackExhaust = new JetpackExhaust(this);
    this.cannonJumpEffects = new CannonJumpEffects(this);
    this.cannonJumpAimIndicator = new CannonJumpAimIndicator(this);
    this.physics.add.collider(this.player, this.solids);

    this.audio = new GameAudio(this, {
      roomMusic: ROOM_MUSIC_BY_ROOM[this.mode === 'world' ? this.worldId : 'hall'],
    });
    this.audio.setIntensity(0);
    this.bindPlayerAudio();
    this.touchControls = new TouchControls(this);
    this.touchControls.setDefaultActionLabel(character.controls.touchActionLabel);
    this.touchControls.setDownButtonVisible(!this.player.usesCannonJump);
    this.inputProvider = new CombinedInput(this, () => this.touchControls.state);

    const title = world ? `${world.name} · ${world.subtitle}` : 'SALON DE PALABRAS';
    const subtitle = world
      ? 'Acercate a una puerta y pulsa SALTO para ingresar'
      : 'Acercate a un lugar y pulsa SALTO para interactuar';
    this.hud = new RoomHud(this, title, subtitle, () => this.toggleSound());
    this.hud.setSoundMuted(this.audio.isMuted);
    this.hud.setMovementHint(character.controls.selectorHint);
    this.hud.setCannonJumpMode(this.player.usesCannonJump);

    if (world) {
      this.buildWorldRoom(world);
    } else {
      this.buildHall();
    }
    this.player.setWallSources(this.solids, []);
    this.refreshHudInfo();

    if (import.meta.env.DEV) {
      const win = window as WindowWithState;
      win.render_game_to_text = () =>
        JSON.stringify({
          scene: 'selector',
          room: this.mode,
          worldId: this.mode === 'world' ? this.worldId : null,
          playerX: Math.round(this.player.x),
          playerY: Math.round(this.player.y),
          playerAnim: this.player.currentAnim,
          characterId: this.save.selectedCharacterId,
          characterName: getCharacter(this.save.selectedCharacterId).name,
          cannonCharging: this.player.cannonIsCharging,
          cannonCharge: Number(this.player.cannonChargeRatio.toFixed(2)),
          cannonAimDegrees: Math.round(this.player.cannonAimAngleDegrees),
          cannonAimVector: this.player.cannonAimDirection,
          interactionPrompt: this.activeInteraction?.getPrompt() ?? null,
          interactionAction: this.activeInteraction?.getButtonLabel() ?? null,
          unlockedLevel: this.save.snapshot.unlockedLevel,
          completed: this.save.completedCount(),
          learnedWords: this.save.learnedWords(),
          audioMuted: this.audio.isMuted,
        });
    }
  }

  update(_time: number, delta: number): void {
    if (!this.player || !this.inputProvider) {
      return;
    }
    const polledInput = this.inputProvider.poll(this);
    if (polledInput.muteTogglePressed) {
      this.toggleSound();
    }
    const input = this.updateInteraction(polledInput);
    if (this.transitioning) {
      this.player.step(delta, { ...input, moveX: 0, jumpPressed: false, jumpHeld: false, jumpReleased: false });
    } else {
      this.player.step(delta, input);
    }
    this.cannonJumpAimIndicator.update(this.player);
    this.hud.setCannonCharge(
      this.player.cannonChargeSeconds,
      this.player.cannonMaxChargeSeconds,
      this.player.cannonIsCharging,
      this.player.cannonAimAngleDegrees,
    );
    this.jetpackExhaust.update(delta, this.player);
    this.background.update(
      this.player.x - this.backgroundAnchor.x,
      this.player.y - this.backgroundAnchor.y,
    );
    this.audio.update(delta);
    this.audio.setIntensity(0);
  }

  private updateInteraction(input: InputSnapshot): InputSnapshot {
    const px = this.player.x;
    const py = this.player.y;
    const HALF_W = 26;
    const HALF_H = 36;
    const l = px - HALF_W;
    const r = px + HALF_W;
    const t = py - HALF_H;
    const b = py + HALF_H;
    let nearest: InteractionRuntime | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const interaction of this.interactions) {
      const overlaps = r > interaction.l && l < interaction.r && b > interaction.t && t < interaction.b;
      if (!overlaps) {
        continue;
      }
      const distance = Phaser.Math.Distance.Between(px, py, interaction.x, interaction.y);
      if (distance < nearestDistance) {
        nearest = interaction;
        nearestDistance = distance;
      }
    }

    if (nearest !== this.activeInteraction) {
      this.activeInteraction = nearest;
    }
    this.hud.setInteractionPrompt(nearest ? nearest.getTitle() : '', nearest ? nearest.getPrompt() : '');
    this.touchControls.setActionLabel(nearest ? nearest.getButtonLabel() : null);

    if (nearest && input.jumpPressed && !this.transitioning) {
      nearest.onConfirm();
      // The confirm press must not also make the Player jump.
      return { ...input, jumpHeld: false, jumpPressed: false, jumpReleased: false };
    }
    return input;
  }

  /** Close the fixed selector arena: ceiling and side bulkheads stop leaving the room. */
  private buildRoomBounds(): void {
    const columns = VIEW_WIDTH / TILE_SIZE;

    // Ceiling row, continuous across the entire room.
    for (let col = 0; col < columns; col++) {
      const tile = this.solids.create(
        (col + 0.5) * TILE_SIZE,
        TILE_SIZE / 2,
        this.visuals.bulkhead,
      ) as Phaser.Physics.Arcade.Image;
      tile.setDepth(2).setVertexRoundMode('fullAuto');
    }

    // Narrow side bulkheads leave the nearby exit/world doors reachable.
    for (let row = 1; row < FLOOR_ROW; row++) {
      for (const col of [0, columns - 1]) {
        const tile = this.solids.create(
          col === 0 ? TILE_SIZE / 4 : VIEW_WIDTH - TILE_SIZE / 4,
          (row + 0.5) * TILE_SIZE,
          this.visuals.bulkhead,
        ) as Phaser.Physics.Arcade.Image;
        tile.setScale(0.5, 1).refreshBody().setDepth(2).setVertexRoundMode('fullAuto');
      }
    }
  }

  private buildFloor(): void {
    const topVariants = this.visuals.topVariants;
    for (let row = FLOOR_ROW; row <= FLOOR_ROW + 1; row++) {
      for (let col = 0; col < VIEW_WIDTH / TILE_SIZE; col++) {
        const key = row === FLOOR_ROW ? topVariants[col % topVariants.length] : this.visuals.body;
        const img = this.solids.create(
          (col + 0.5) * TILE_SIZE,
          (row + 0.5) * TILE_SIZE,
          key,
        ) as Phaser.Physics.Arcade.Image;
        img.setDepth(2).setVertexRoundMode('fullAuto');
      }
    }
  }

  private buildPedestal(col: number): void {
    for (let i = 0; i < 2; i++) {
      const img = this.add.image(
        (col + i + 0.5) * TILE_SIZE,
        (FLOOR_ROW - 1 + 0.5) * TILE_SIZE,
        this.visuals.topVariants[i],
      );
      img.setDepth(2).setVertexRoundMode('fullAuto');
    }
  }

  private addInteraction(
    x: number,
    y: number,
    w: number,
    h: number,
    getTitle: () => string,
    getPrompt: () => string,
    getButtonLabel: () => string,
    onConfirm: () => void,
  ): void {
    this.interactions.push({
      x,
      y,
      l: x - w / 2,
      r: x + w / 2,
      t: y - h / 2,
      b: y + h / 2,
      getTitle,
      getPrompt,
      getButtonLabel,
      onConfirm,
    });
  }

  private addDoorVisual(x: number, y: number, texture: string, unlocked: boolean): DoorRuntime {
    const glow = this.add
      .image(x, y - 8, 'glow-soft')
      .setScale(1.7)
      .setTint(unlocked ? 0x00e5ff : 0xff2e88)
      .setAlpha(unlocked ? 0.3 : 0.18)
      .setDepth(3)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVertexRoundMode('fullAuto');
    const image = this.add.image(x, y, texture).setDepth(4).setVertexRoundMode('fullAuto');
    glow.setPosition(x, y - 8);
    return { baseX: x, image };
  }

  private buildHall(): void {
    // World doors.
    for (const world of WORLDS) {
      const unlocked = this.save.isWorldUnlocked(world.id);
      const x = world.hallDoorX;
      const y = 656;
      const door = this.addDoorVisual(x, y, unlocked ? 'door-open' : 'door-closed', unlocked);
      this.doors.push(door);
      new PixelText(this, x, 542, `${world.name}\n${world.subtitle}`, {
        scale: 2,
        color: unlocked ? '#9df6ff' : '#ff8fb5',
        align: 'center',
        outline: 0x050014,
      }).setOrigin(0.5).setDepth(6);
      if (!unlocked) {
        new PixelText(this, x, 510, `COMPLETA ${this.unlockWordForOrder(world.unlockAfterOrder)}`, {
          scale: 2,
          color: '#ffd54f',
          outline: 0x050014,
        }).setOrigin(0.5).setDepth(6);
      }
      this.addInteraction(
        x,
        y,
        82,
        112,
        () => `INGRESAR A ${world.name}`,
        () => 'PULSA SALTO / ESPACIO PARA CONFIRMAR',
        () => 'ENTRAR',
        () => this.onWorldDoor(world, door),
      );
    }

    // Character podium: 3 pedestals with idle previews.
    CHARACTERS.forEach((character, index) => {
      const x = HALL_PAD_X[index] ?? 640 + index * 192;
      const col = Math.round(x / TILE_SIZE) - 1;
      this.buildPedestal(col);
      const glow = this.add
        .image(x, 598, 'glow-soft')
        .setScale(1.5)
        .setTint(0x00e5ff)
        .setAlpha(0.22)
        .setDepth(3)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVertexRoundMode('fullAuto');
      const sprite = this.add
        .sprite(x, FLOOR_TOP - TILE_SIZE - 40, character.textureKey)
        .setDepth(4)
        .setVertexRoundMode('fullAuto');
      const idleKey = `${character.textureKey}-idle`;
      if (this.anims.exists(idleKey)) {
        sprite.play(idleKey, true);
      }
      const label = new PixelText(this, x, 500, character.name, {
        scale: 2,
        color: '#d6f6ff',
        outline: 0x050014,
      }).setOrigin(0.5).setDepth(6);
      const status = new PixelText(this, x, 474, '', {
        scale: 2,
        color: '#9df6ff',
        outline: 0x050014,
      }).setOrigin(0.5).setDepth(6);
      const pad: PadRuntime = { character, sprite, glow, label, status };
      this.pads.push(pad);
      this.addInteraction(
        x,
        586,
        116,
        136,
        () => this.characterBannerTitle(pad),
        () => this.characterPrompt(pad),
        () => this.characterButtonLabel(pad),
        () => this.onCharacterPad(pad),
      );
    });

    // Word book (clear of the spawn point and the World 1 door trigger).
    const bookX = 416;
    const bookGlow = this.add
      .image(bookX, 590, 'glow-soft')
      .setScale(1.4)
      .setTint(0xffd54f)
      .setAlpha(0.32)
      .setDepth(4)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVertexRoundMode('fullAuto');
    const book = this.add.image(bookX, 590, 'book').setDepth(5).setVertexRoundMode('fullAuto');
    this.tweens.add({
      targets: [book, bookGlow],
      y: 584,
      duration: 950,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
    new PixelText(this, bookX, 500, 'LIBRO DE PALABRAS', {
      scale: 2,
      color: '#ffd54f',
      outline: 0x050014,
    }).setOrigin(0.5).setDepth(6);
    this.bookStatus = new PixelText(this, bookX, 474, '', {
      scale: 2,
      color: '#d6f6ff',
      outline: 0x050014,
    }).setOrigin(0.5).setDepth(6);
    this.addInteraction(
      bookX,
      610,
      100,
      170,
      () => 'LEER PALABRA',
      () => 'PULSA SALTO / ESPACIO PARA OIRLA',
      () => 'LEER',
      () => this.onBook(),
    );
    this.refreshHallVisuals();
  }

  private buildWorldRoom(world: WorldData): void {
    // Exit door back to the hall.
    const exitX = 72;
    const exitDoor = this.addDoorVisual(exitX, 656, 'door-open', true);
    exitDoor.image.setTint(0xffd54f);
    new PixelText(this, exitX, 542, 'SALON', {
      scale: 2,
      color: '#ffd54f',
      outline: 0x050014,
    }).setOrigin(0.5).setDepth(6);
    this.addInteraction(
      exitX,
      656,
      76,
      112,
      () => 'VOLVER AL SALON',
      () => 'PULSA SALTO / ESPACIO PARA REGRESAR',
      () => 'SALIR',
      () => this.exitToHall(),
    );

    world.levelIds.forEach((levelId, index) => {
      const level = getLevel(levelId);
      const word = getWord(level.wordId);
      const unlocked = this.save.isLevelUnlocked(levelId);
      const x = WORLD_DOOR_X[index] ?? 272 + index * 262;
      const y = 656;
      const door = this.addDoorVisual(x, y, unlocked ? 'door-open' : 'door-closed', unlocked);
      this.doors.push(door);
      new PixelText(this, x, 542, word.word, {
        scale: 2,
        color: unlocked ? '#9df6ff' : '#ff8fb5',
        outline: 0x050014,
      }).setOrigin(0.5).setDepth(6);
      if (unlocked) {
        const stars = this.save.starsFor(levelId);
        for (let s = 0; s < 3; s++) {
          new PixelText(this, x - 26 + s * 26, 512, '★', {
            scale: 2,
            color: s < stars ? '#ffd54f' : '#3a3a5c',
            outline: 0x050014,
          }).setOrigin(0.5).setDepth(6);
        }
      } else {
        new PixelText(this, x, 512, 'BLOQUEADO', {
          scale: 2,
          color: '#ff8fb5',
          outline: 0x050014,
        }).setOrigin(0.5).setDepth(6);
      }
      this.addInteraction(
        x,
        y,
        84,
        112,
        () => `INGRESAR A ${word.word}`,
        () => 'PULSA SALTO / ESPACIO PARA CONFIRMAR',
        () => 'ENTRAR',
        () => this.onLevelDoor(level, door),
      );
    });
  }

  private refreshHallVisuals(): void {
    for (const pad of this.pads) {
      const unlocked = this.save.isCharacterUnlocked(pad.character.id);
      const selected = this.save.selectedCharacterId === pad.character.id;
      pad.sprite.setTint(unlocked ? (selected ? 0xffffff : 0xcfd8ff) : 0x555a78);
      pad.sprite.setAlpha(unlocked ? 1 : 0.72);
      pad.glow.setVisible(unlocked).setTint(selected ? 0xffd54f : 0x00e5ff).setAlpha(selected ? 0.55 : 0.22);
      pad.label.setColor(unlocked ? (selected ? '#ffd54f' : '#d6f6ff') : '#8a8fae');
      pad.status
        .setText(!unlocked ? 'BLOQUEADO' : selected ? 'ACTUAL' : 'ACERCATE')
        .setColor(!unlocked ? '#ff8fb5' : selected ? '#ffd54f' : '#9df6ff');
    }
    if (this.bookStatus) {
      const learned = this.save.learnedWords();
      this.bookStatus.setText(`Aprendidas: ${learned.length}/${LEVELS.length}`);
    }
  }

  private refreshHudInfo(): void {
    const character = getCharacter(this.save.selectedCharacterId);
    let totalStars = 0;
    for (const level of LEVELS) {
      totalStars += this.save.starsFor(level.id);
    }
    this.hud.setInfo(
      `${character.name} ★${totalStars}/${LEVELS.length * 3} N${this.save.completedCount()}/${LEVELS.length}`,
    );
  }

  private onWorldDoor(world: WorldData, door: DoorRuntime): void {
    if (this.transitioning) {
      return;
    }
    if (!this.save.isWorldUnlocked(world.id)) {
      this.shakeDoor(door);
      this.audio.playSfx('sfx-door-locked');
      const unlockWord = this.unlockWordForOrder(world.unlockAfterOrder);
      this.hud.showMessage(`Completa ${unlockWord} para abrir\nel ${world.name}`);
      return;
    }
    this.transitionToScene('Selector', { room: 'world', worldId: world.id });
  }

  private onCharacterPad(pad: PadRuntime): void {
    if (this.transitioning) {
      return;
    }
    if (!this.save.isCharacterUnlocked(pad.character.id)) {
      this.audio.playSfx('sfx-door-locked');
      this.tweens.killTweensOf(pad.sprite);
      const baseX = pad.sprite.x;
      this.tweens.add({
        targets: pad.sprite,
        x: baseX + 4,
        duration: 40,
        yoyo: true,
        repeat: 3,
        onComplete: () => pad.sprite.setX(baseX),
      });
      this.hud.showMessage(
        `Completa ${this.unlockWordForCharacter(pad.character.id)} para\ndesbloquear a ${pad.character.name}`,
      );
      return;
    }
    if (this.save.selectedCharacterId === pad.character.id) {
      this.hud.showMessage(`${pad.character.name} ya esta elegido`);
      return;
    }
    this.save.selectCharacter(pad.character.id);
    this.player.setCharacter(pad.character);
    this.touchControls.setDefaultActionLabel(this.player.character.controls.touchActionLabel);
    this.hud.setMovementHint(this.player.character.controls.selectorHint);
    this.hud.setCannonJumpMode(this.player.usesCannonJump);
    this.touchControls.setDownButtonVisible(!this.player.usesCannonJump);
    this.audio.playSfx('sfx-toggle');
    this.refreshHallVisuals();
    this.refreshHudInfo();
    this.hud.showMessage(`¡${pad.character.name} elegido!`);
  }

  private characterPrompt(pad: PadRuntime): string {
    if (!this.save.isCharacterUnlocked(pad.character.id)) {
      return 'PULSA SALTO PARA VER EL REQUISITO';
    }
    if (this.save.selectedCharacterId === pad.character.id) {
      return pad.character.description.toUpperCase();
    }
    return `${pad.character.description.toUpperCase()}\nPULSA SALTO PARA CONFIRMAR\nALEJATE PARA CANCELAR`;
  }

  private characterBannerTitle(pad: PadRuntime): string {
    if (!this.save.isCharacterUnlocked(pad.character.id)) {
      return `${pad.character.name} BLOQUEADO`;
    }
    if (this.save.selectedCharacterId === pad.character.id) {
      return `${pad.character.name} YA ELEGIDO`;
    }
    return `¿ELEGIR A ${pad.character.name}?`;
  }

  private characterButtonLabel(pad: PadRuntime): string {
    if (!this.save.isCharacterUnlocked(pad.character.id)) {
      return 'VER';
    }
    return this.save.selectedCharacterId === pad.character.id ? 'OK' : 'ELEGIR';
  }

  private onBook(): void {
    if (this.transitioning) {
      return;
    }
    const learned = this.save.learnedWords();
    if (learned.length === 0) {
      this.audio.playSfx('sfx-toggle');
      this.hud.showMessage('Aun no has aprendido palabras');
      return;
    }
    const index = this.bookIndex % learned.length;
    const word = getWord(learned[index]);
    this.bookIndex = (index + 1) % learned.length;
    this.audio.playSfx('sfx-letter');
    this.hud.showMessage(`${word.word} = ${word.translationEs}   (${index + 1}/${learned.length})`, 1900);
    this.speakWord(word.word);
  }

  private onLevelDoor(level: LevelData, door: DoorRuntime): void {
    if (this.transitioning) {
      return;
    }
    if (!this.save.isLevelUnlocked(level.id)) {
      this.shakeDoor(door);
      this.audio.playSfx('sfx-door-locked');
      const previous = LEVELS.find((l) => l.order === level.order - 1);
      const prevWord = previous ? getWord(previous.wordId).word : '';
      this.hud.showMessage(`Completa ${prevWord} para abrir\n${getWord(level.wordId).word}`);
      return;
    }
    this.transitionToScene('Game', {
      levelId: level.id,
      characterId: this.save.selectedCharacterId,
    });
  }

  private exitToHall(): void {
    this.transitionToScene('Selector', { room: 'hall' });
  }

  private transitionToScene(key: string, data: Record<string, unknown>): void {
    if (this.transitioning) {
      return;
    }
    this.transitioning = true;
    this.player.setControlEnabled(false);
    this.audio.playSfx('sfx-door-open');
    this.cameras.main.fadeOut(170, 10, 8, 32);
    this.time.delayedCall(180, () => {
      this.scene.start(key, data);
    });
  }

  private shakeDoor(door: DoorRuntime): void {
    this.tweens.killTweensOf(door.image);
    door.image.setX(door.baseX);
    this.tweens.add({
      targets: door.image,
      x: door.baseX + 4,
      duration: 40,
      yoyo: true,
      repeat: 3,
      onComplete: () => door.image.setX(door.baseX),
    });
  }

  private unlockWordForCharacter(characterId: string): string {
    const thresholds: Record<string, number> = { robot: 3, astro: 5 };
    return this.unlockWordForOrder(thresholds[characterId] ?? 1);
  }

  private unlockWordForOrder(order: number): string {
    const level = LEVELS.find((l) => l.order === order);
    return level ? getWord(level.wordId).word.toUpperCase() : '';
  }

  private toggleSound(): void {
    const muted = this.audio.toggleMute();
    this.hud.setSoundMuted(muted);
  }

  private bindPlayerAudio(): void {
    this.player.on('footstep', (index: number) => {
      const i = Phaser.Math.Clamp(Math.floor(Number(index) || 0), 0, STEP_SFX.length - 1);
      this.audio.playSfx(STEP_SFX[i], { rate: 0.94 + i * 0.045, volume: 0.85 });
    });
    this.player.on('jump', () => this.audio.playSfx('sfx-jump'));
    this.player.on('airJump', () => this.audio.playSfx('sfx-double-jump'));
    this.player.on('wallJump', () => this.audio.playSfx('sfx-wall-jump'));
    this.player.on('cannonLaunch', (chargeRatio: number, velocityX: number, velocityY: number) => {
      this.audio.playSfx('sfx-wall-jump', { rate: 0.82 + chargeRatio * 0.28 });
      this.cannonJumpEffects.play(this.player, chargeRatio, velocityX, velocityY);
    });
    this.player.on('land', (impactSpeed: number) => {
      const strength = Phaser.Math.Clamp(Number(impactSpeed) / 1100, 0.35, 1);
      this.audio.playSfx('sfx-land', { volume: 0.55 + 0.45 * strength, rate: 0.94 + 0.1 * strength });
    });
    this.player.on('wallSlide', () => this.audio.playSfx('sfx-wall-grip'));
    this.player.on('wallSlideEnd', () => this.audio.playSfx('sfx-wall-slip', { volume: 0.55 }));
  }

  private speakWord(text: string): void {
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
      // Voice is an optional aid; the room keeps working without it.
    }
  }
}
