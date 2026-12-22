import type { CharacterData, MovementTuning } from '../types';

  /**
   * Base tuning in tile-64 units (docs/features/movimiento-preciso/design.md):
   * calmer rhythm after the zoom-out pass: base run speed 5.94 tiles/s
   * (380 px/s; KAI x1.10, UNIT-7 x1.00, NOVA x0.90 for distinct walking
   * speeds), jump apex ~3.35 tiles at ~0.38 s (jump_tuner: height 3.5,
   * apex 0.40, tile 64, 60 Hz), falling gravity x1.8. No dash: character
   * configs select air jumps, cannon launch or jetpack alongside the shared
   * wall-jump.
   * Every level must be completable with this unmodified base (GDD pillar 5).
   */
export const BASE_MOVEMENT: MovementTuning = {
  runSpeed: 380,
  groundAccel: 5200,
  airAccel: 3600,
  groundFriction: 6800,
  airDrag: 460,
  jumpVelocity: 1120,
  riseGravity: 2800,
  fallGravity: 5040,
  jumpCutMultiplier: 0.45,
  maxFallSpeed: 1150,
  apexThreshold: 448,
  apexGravityMultiplier: 0.5,
  coyoteTime: 0.1,
  jumpBufferTime: 7 / 60,
  wallCoyoteTime: 0.12,
  // One slow, steady slide while falling against a wall. No timed phases:
  // touching the wall is enough, and the descent stays capped.
  wallSlideMaxSpeed: 180,
  // Wall jump always goes opposite the wall; the short steering lock keeps
  // that outward impulse alive if the player keeps holding into the wall.
  wallJumpX: 620,
  wallJumpY: 1040,
  wallJumpLockTime: 0.16,
  airJumpVelocityMultiplier: 0.92,
  airSpeedMultiplier: 1,
};

export const CHARACTERS: CharacterData[] = [
  {
    id: 'ninja',
    name: 'KAI',
    textureKey: 'player-ninja',
    description: 'El ninja equilibrado',
    controls: {
      selectorHint: '← → mover · ESPACIO saltar/confirmar · M sonido',
      levelHint: '← → mover · ESPACIO saltar · ↓ + salto bajar · M sonido',
      touchActionLabel: 'SALTO',
    },
    airJumps: 1,
    // Fastest walker (418 px/s): agile ninja with double jump.
    speedMultiplier: 1.1,
    jumpMultiplier: 1,
    airSpeedMultiplier: 1,
    maxFallMultiplier: 1,
    wallSlideMultiplier: 1,
  },
  {
    id: 'robot',
    name: 'UNIT-7',
    textureKey: 'player-robot',
    description: 'Impulso cargado, sin doble salto',
    controls: {
      selectorHint: '← → orientar · mantener ESPACIO y suelta al ver el ángulo',
      levelHint: '← → ORIENTAR · MANTENER ESPACIO: CARGAR · SUELTA AL VER EL ÁNGULO',
      touchActionLabel: 'CARGAR',
    },
    airJumps: 0,
    cannonJump: {
      chargeSeconds: 0.72,
      minLaunchSpeed: 620,
      maxLaunchSpeed: 1850,
      aimStartDegrees: 0,
      minAimDegrees: 0,
      maxAimDegrees: 75,
      aimSweepDegreesPerSecond: 105,
      chargeScaleX: 1.16,
      chargeScaleY: 0.84,
      launchTint: 0xffb84d,
      aimIndicator: {
        dotCount: 9,
        dotSpacing: 15,
        originOffset: 38,
        dotRadius: 3.5,
      },
      launchEffect: {
        textureKey: 'fx-spark',
        particleCount: 9,
        spread: 14,
        offset: 30,
        speed: 145,
        lifespanMs: 260,
        scale: 0.95,
      },
    },
    // Middle walker (380 px/s): heavy robot whose cannon covers distance.
    // Air steering keeps the previous absolute speed (560 px/s) so the
    // charged-launch reach and its 7-tile gaps stay unchanged.
    speedMultiplier: 1,
    jumpMultiplier: 1,
    airSpeedMultiplier: 1.47,
    maxFallMultiplier: 1,
    wallSlideMultiplier: 1,
  },
  {
    id: 'astro',
    name: 'NOVA',
    textureKey: 'player-astro',
    description: 'NOVA usa un jetpack recargable; no salta',
    controls: {
      selectorHint: '← → mover · mantener ESPACIO para usar el jetpack · M sonido',
      levelHint: '← → mover · MANTENER ESPACIO: JETPACK · EN PARED, SOLTAR PARA RECARGAR · M sonido',
      touchActionLabel: 'JETPACK',
    },
    airJumps: 0,
    jetpack: {
      fuelSeconds: 0.66,
      thrust: 7600,
      maxRiseSpeed: 540,
      wallRechargeRate: 1.5,
      exhaust: {
        textureKey: 'fx-spark',
        emissionIntervalMs: 65,
        particlesPerEmission: 2,
        horizontalSpread: 7,
        verticalOffset: 42,
        tints: [0xff9a3c, 0xffd54f],
        scaleX: 0.8,
        scaleY: 1.35,
        alpha: 0.95,
        driftX: 5,
        driftY: 20,
        endScale: 0.1,
        lifespanMs: 150,
        additive: true,
      },
    },
    // Slowest walker (342 px/s): floaty astronaut carried by the jetpack.
    speedMultiplier: 0.9,
    jumpMultiplier: 1,
    airSpeedMultiplier: 1,
    maxFallMultiplier: 0.75,
    wallSlideMultiplier: 0.65,
  },
];

export function getCharacter(id: string): CharacterData {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export function getEffectiveMovement(character: CharacterData): MovementTuning {
  return {
    ...BASE_MOVEMENT,
    runSpeed: BASE_MOVEMENT.runSpeed * character.speedMultiplier,
    airSpeedMultiplier: character.airSpeedMultiplier,
    jumpVelocity: BASE_MOVEMENT.jumpVelocity * character.jumpMultiplier,
    maxFallSpeed: BASE_MOVEMENT.maxFallSpeed * character.maxFallMultiplier,
    wallSlideMaxSpeed: BASE_MOVEMENT.wallSlideMaxSpeed * character.wallSlideMultiplier,
  };
}
