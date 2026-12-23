export const TILE_SIZE = 64;
export const VIEW_WIDTH = 1408;
/** 1408x792 is exactly 16:9; at tile 64 the camera shows 22x12.375 tiles. */
export const VIEW_HEIGHT = 792;

export interface MovementTuning {
  runSpeed: number;
  groundAccel: number;
  airAccel: number;
  groundFriction: number;
  airDrag: number;
  jumpVelocity: number;
  riseGravity: number;
  fallGravity: number;
  jumpCutMultiplier: number;
  maxFallSpeed: number;
  apexThreshold: number;
  apexGravityMultiplier: number;
  coyoteTime: number;
  jumpBufferTime: number;
  wallCoyoteTime: number;
  wallSlideMaxSpeed: number;
  wallJumpX: number;
  wallJumpY: number;
  wallJumpLockTime: number;
  airJumpVelocityMultiplier: number;
  airSpeedMultiplier: number;
}

export interface CharacterData {
  id: string;
  name: string;
  textureKey: string;
  description: string;
  controls: {
    selectorHint: string;
    levelHint: string;
    touchActionLabel: string;
  };
  /** Extra midair jumps available per airtime, reset on landing. */
  airJumps: number;
  /** Presence of this config gives the character jetpack movement. */
  jetpack?: JetpackConfig;
  /** Presence of this config replaces the normal ground jump with a charged launch. */
  cannonJump?: CannonJumpConfig;
  speedMultiplier: number;
  jumpMultiplier: number;
  /** Scales horizontal steering speed while airborne (long-jump tuning). */
  airSpeedMultiplier: number;
  maxFallMultiplier: number;
  wallSlideMultiplier: number;
}

export interface JetpackConfig {
  fuelSeconds: number;
  thrust: number;
  maxRiseSpeed: number;
  wallRechargeRate: number;
  exhaust: {
    textureKey: string;
    emissionIntervalMs: number;
    particlesPerEmission: number;
    horizontalSpread: number;
    verticalOffset: number;
    tints: [number, number];
    scaleX: number;
    scaleY: number;
    alpha: number;
    driftX: number;
    driftY: number;
    endScale: number;
    lifespanMs: number;
    additive: boolean;
  };
}

export interface CannonJumpConfig {
  chargeSeconds: number;
  minLaunchSpeed: number;
  maxLaunchSpeed: number;
  aimStartDegrees: number;
  minAimDegrees: number;
  maxAimDegrees: number;
  aimSweepDegreesPerSecond: number;
  chargeScaleX: number;
  chargeScaleY: number;
  launchTint: number;
  aimIndicator: {
    dotCount: number;
    dotSpacing: number;
    originOffset: number;
    dotRadius: number;
  };
  launchEffect: {
    textureKey: string;
    particleCount: number;
    spread: number;
    offset: number;
    speed: number;
    lifespanMs: number;
    scale: number;
  };
}

export interface WordData {
  id: string;
  word: string;
  translationEs: string;
  iconId: string;
}

export type PlatformKind = 'solid' | 'oneway' | 'moving';

export interface PlatformData {
  /** Tile coordinates of the top-left corner. */
  x: number;
  y: number;
  /** Size in tiles. */
  w: number;
  h: number;
  /** Placement for wall bodies; physics and geometry stay identical to solid. */
  role?: 'wall';
  kind?: PlatformKind;
  moveAxis?: 'x' | 'y';
  /** Travel distance in tiles for moving platforms. */
  moveDistanceTiles?: number;
  /** Speed in tiles per second for moving platforms. */
  moveSpeedTilesPerSecond?: number;
}

export interface LetterData {
  /** Position of the letter inside the word; duplicates are separate entries. */
  index: number;
  col: number;
  row: number;
}

export interface CheckpointData {
  col: number;
  /** Tile row of the ground surface the checkpoint stands on. */
  feetRow: number;
}

export interface FloorSpikeHazardData {
  kind: 'spikes';
  col: number;
  /** Tile row of the surface the hazard sits on. */
  feetRow: number;
  wTiles: number;
}

export interface WallSpikeHazardData {
  kind: 'wallSpikes';
  /** Column of the solid tile that carries the spikes. */
  wallCol: number;
  /** Which vertical face of the support tile carries the spikes. */
  wallFace: 'left' | 'right';
  startRow: number;
  hTiles: number;
}

export type HazardData = FloorSpikeHazardData | WallSpikeHazardData;

export interface DoorData {
  col: number;
  feetRow: number;
}

export interface SignData {
  col: number;
  feetRow: number;
  text: string;
}

export interface ParallaxLayerData {
  textureKey: string;
  scrollFactor: number;
  y: number;
  alpha: number;
}

export interface BackgroundThemeData {
  skyColor: number;
  layers: ParallaxLayerData[];
  /** Keep the flat theme color instead of the shared outdoor sky texture. */
  showSky?: boolean;
  /** Outdoor themes show the procedural moon by default. */
  showMoon?: boolean;
  /** Optional dithered sky gradient; defaults to the shared night stops. */
  skyStops?: Array<[number, [number, number, number]]>;
  /** Cache identifier for a custom sky gradient (required with skyStops). */
  skyId?: string;
  /** Atmospheric veil between parallax and playfield; defaults to 0x0a0620. */
  hazeColor?: number;
  hazeAlpha?: number;
}

/** Per-world key palette resolved by LevelBuilder and SelectorScene. */
export interface WorldVisualTheme {
  topVariants: readonly [string, string, string];
  body: string;
  wallBody: string;
  oneway: string;
  moving: string;
  bulkhead: string;
  solidGlow: number;
  onewayGlow: number;
  movingGlow: number;
}

export type WorldId = 'world1' | 'world2' | 'world3';

export interface WorldData {
  id: WorldId;
  name: string;
  subtitle: string;
  /** Order of the level that must be completed to unlock this world (0 = open). */
  unlockAfterOrder: number;
  /** Position of this world's entrance in the walkable hall. */
  hallDoorX: number;
  levelIds: string[];
  theme: BackgroundThemeData;
  /** Background for this world's selector room (hall uses SELECTOR_THEME). */
  roomTheme: BackgroundThemeData;
}

export interface LevelData {
  id: string;
  order: number;
  worldId: WorldId;
  wordId: string;
  worldWidthTiles: number;
  worldHeightTiles: number;
  spawn: { col: number; feetRow: number };
  testSpawn?: { col: number; feetRow: number };
  platforms: PlatformData[];
  letters: LetterData[];
  checkpoints: CheckpointData[];
  hazards: HazardData[];
  door: DoorData;
  signs: SignData[];
  theme: BackgroundThemeData;
}

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  jumpReleased: boolean;
  pausePressed: boolean;
  restartPressed: boolean;
  testTeleportPressed: boolean;
  muteTogglePressed: boolean;
  exitPressed: boolean;
}

export interface TouchState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  /** Analog horizontal axis from the virtual joystick, -1..1. */
  moveX: number;
}

export function tileCenter(col: number, row: number): { x: number; y: number } {
  return { x: (col + 0.5) * TILE_SIZE, y: (row + 0.5) * TILE_SIZE };
}

export function feetToPixel(col: number, feetRow: number, halfHeight = 16): { x: number; y: number } {
  return { x: (col + 0.5) * TILE_SIZE, y: feetRow * TILE_SIZE - halfHeight };
}
