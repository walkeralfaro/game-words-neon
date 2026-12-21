import Phaser from 'phaser';
import { getEffectiveMovement } from '../data/characters';
import type { CharacterData, InputSnapshot, MovementTuning } from '../types';

const NEVER = 999;
const BODY_W = 52;
const BODY_H = 72;
const BODY_FOOT_INSET = 4;
const STEP_INTERVAL = 0.23;
const DOUBLE_JUMP_SPIN_TIME = 0.28;
const LAND_SQUASH_TIME = 0.1;
const WALL_SLIDE_LEAN = 0.09;
type WallSlideState = 'none' | 'sliding';

/**
 * Precise platformer movement (docs/features/movimiento-preciso/design.md):
 * coyote + buffer windows, variable jump height with apex hang, per-character
 * air-jump counts or a charged ground launch, steady wall-slide and directional
 * wall-jump.
 *
 * The physics body lives on the invisible Player sprite and always keeps its
 * fixed 52x72 box and scale 1. All squash/stretch, lean and spin transforms are
 * applied to a decoupled visual sprite, so visuals can never resize or shift
 * the Arcade body (which caused floor clipping and wall-contact jitter).
 *
 * Wall contact while airborne and falling caps descent at `wallSlideMaxSpeed`
 * until the player leaves the wall, lands or wall-jumps. NOVA can recharge by
 * releasing the jetpack while sliding and peel away by thrusting while steering
 * away from the wall; this never triggers the platform jump resolver. A buffered jump
 * resolves actual wall contact first (always away from that wall), then
 * ground/coyote, wall coyote and air jump. A short steering lock after a wall
 * jump ignores input pushing back into the wall so the outward impulse always
 * carries the player away.
 */
export class Player extends Phaser.GameObjects.Sprite {
  character: CharacterData;
  tuning: MovementTuning;

  private readonly visual: Phaser.GameObjects.Sprite;
  private readonly wallObjects = new Set<Phaser.GameObjects.GameObject>();

  private timeSinceGround = NEVER;
  private timeSincePress = NEVER;
  private timeSinceWall = NEVER;
  private lastWallDir = 1;
  private wasOnFloor = false;
  private facing = 1;
  private wallJumpLockLeft = 0;
  private squashTimeLeft = 0;
  private spinTimeLeft = 0;
  private airJumpsLeft = 0;
  private cannonChargeElapsed = 0;
  private cannonCharging = false;
  private cannonAimAngle = 0;
  private cannonAimSweepDirection = 1;
  private wallSlideState: WallSlideState = 'none';
  private animTime = 0;
  private stepTimer = 0;
  private stepIndex = 0;
  private lastAirVy = 0;
  private jetpackFuel = 0;
  private jetpackActive = false;
  private jetpackRecharging = false;

  controlEnabled = true;

  constructor(scene: Phaser.Scene, x: number, y: number, character: CharacterData) {
    super(scene, x, y, character.textureKey);
    this.character = character;
    this.tuning = getEffectiveMovement(character);
    this.airJumpsLeft = character.airJumps;
    this.jetpackFuel = this.jetpackFuelCapacity;
    this.cannonAimAngle = character.cannonJump?.aimStartDegrees ?? 0;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Single source of truth for movement: an invisible, never-scaled body.
    this.setVisible(false);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(BODY_W, BODY_H, false);
    body.setOffset((this.width - BODY_W) / 2, this.height - BODY_H - BODY_FOOT_INSET);
    body.setMaxVelocity(2600, 2200);
    body.setAllowGravity(false);
    body.setCollideWorldBounds(false);

    // Purely cosmetic sprite that follows the body (animations, flip, lean,
    // squash and spin never touch the physics body).
    // Keep the default `safeAuto` vertex rounding: fullAuto snaps each vertex
    // of the scaled/rotated sprite every frame and makes run/wall-slide/spin
    // transforms flicker instead of moving smoothly.
    this.visual = scene.add.sprite(x, y, character.textureKey).setDepth(10);
  }

  get airJumpAvailable(): boolean {
    return !this.usesJetpack && this.airJumpsLeft > 0;
  }

  get usesJetpack(): boolean {
    return this.character.jetpack !== undefined;
  }

  get usesCannonJump(): boolean {
    return this.character.cannonJump !== undefined;
  }

  get cannonIsCharging(): boolean {
    return this.cannonCharging;
  }

  get cannonChargeRatio(): number {
    const chargeSeconds = this.character.cannonJump?.chargeSeconds ?? 0;
    if (chargeSeconds <= 0) {
      return 0;
    }
    const ratio = Phaser.Math.Clamp(this.cannonChargeElapsed / chargeSeconds, 0, 1);
    // The HUD and launch power agree on "full" despite sub-pixel/time-step rounding.
    return ratio >= 0.995 ? 1 : ratio;
  }

  get cannonChargeSeconds(): number {
    return this.cannonChargeRatio * this.cannonMaxChargeSeconds;
  }

  get cannonMaxChargeSeconds(): number {
    return this.character.cannonJump?.chargeSeconds ?? 0;
  }

  get cannonAimAngleDegrees(): number {
    return this.cannonAimAngle;
  }

  get cannonAimDirection(): { x: number; y: number } {
    const radians = Phaser.Math.DegToRad(this.cannonAimAngle);
    return {
      x: Math.cos(radians) * this.facing,
      y: -Math.sin(radians),
    };
  }

  get jetpackFuelCapacity(): number {
    return this.character.jetpack?.fuelSeconds ?? 0;
  }

  get jetpackFuelRemaining(): number {
    return this.jetpackFuel;
  }

  get jetpackIsActive(): boolean {
    return this.jetpackActive;
  }

  get jetpackIsRecharging(): boolean {
    return this.jetpackRecharging;
  }

  get wallSlidePhase(): WallSlideState {
    return this.wallSlideState;
  }

  get currentAnim(): string {
    return this.visual.anims.isPlaying ? this.visual.anims.getName() : 'none';
  }

  /** Switches character cosmetics and data-driven movement at runtime. */
  setCharacter(character: CharacterData): void {
    this.character = character;
    this.tuning = getEffectiveMovement(character);
    this.jetpackFuel = this.jetpackFuelCapacity;
    this.jetpackActive = false;
    this.jetpackRecharging = false;
    this.cannonCharging = false;
    this.cannonChargeElapsed = 0;
    this.cannonAimAngle = character.cannonJump?.aimStartDegrees ?? 0;
    this.cannonAimSweepDirection = 1;
    this.timeSincePress = NEVER;
    this.timeSinceWall = NEVER;
    this.airJumpsLeft = character.airJumps;
    this.wallJumpLockLeft = 0;
    this.wallSlideState = 'none';
    this.visual.setTexture(character.textureKey);
    this.visual.anims.stop();
  }

  /**
   * Registers the solid walls used by the geometric wall probe. One-way
   * platforms are intentionally excluded (they are not walls); moving
   * platforms count as walls.
   */
  setWallSources(
    platforms: Phaser.Physics.Arcade.StaticGroup,
    movingPlatforms: Phaser.GameObjects.Image[],
  ): void {
    this.wallObjects.clear();
    for (const child of platforms.getChildren()) {
      this.wallObjects.add(child);
    }
    for (const platform of movingPlatforms) {
      this.wallObjects.add(platform);
    }
  }

  resetAt(x: number, y: number): void {
    this.setPosition(x, y);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.reset(x, y);
    body.setVelocity(0, 0);

    this.timeSinceGround = 0;
    this.timeSincePress = NEVER;
    this.timeSinceWall = NEVER;
    this.airJumpsLeft = this.character.airJumps;
    this.cannonCharging = false;
    this.cannonChargeElapsed = 0;
    this.cannonAimAngle = this.character.cannonJump?.aimStartDegrees ?? 0;
    this.cannonAimSweepDirection = 1;
    this.jetpackFuel = this.jetpackFuelCapacity;
    this.jetpackActive = false;
    this.jetpackRecharging = false;
    this.wallJumpLockLeft = 0;
    this.wallSlideState = 'none';
    this.squashTimeLeft = 0;
    this.spinTimeLeft = 0;
    this.stepTimer = 0;
    this.stepIndex = 0;
    this.lastAirVy = 0;
    this.wasOnFloor = false;

    this.resetVisual(x, y);
  }

  setControlEnabled(enabled: boolean): void {
    this.controlEnabled = enabled;
    if (!enabled) {
      (this.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      this.wallJumpLockLeft = 0;
      this.jetpackActive = false;
      this.jetpackRecharging = false;
      this.cannonCharging = false;
      this.cannonChargeElapsed = 0;
      this.spinTimeLeft = 0;
      this.stepTimer = 0;
      this.resetVisual(this.visual.x, this.visual.y);
    }
  }

  step(dtMs: number, input: InputSnapshot): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const t = this.tuning;
    const dt = Math.min(dtMs, 100) / 1000;

    this.animTime += dt;
    this.timeSinceGround += dt;
    this.timeSincePress += dt;
    this.timeSinceWall += dt;

    if (!this.controlEnabled) {
      body.setVelocity(0, 0);
      return;
    }

    const onFloor = body.blocked.down;
    if (onFloor && body.velocity.y >= 0) {
      this.timeSinceGround = 0;
      this.airJumpsLeft = this.character.airJumps;
      if (this.usesJetpack) {
        // Landing refills the full tank immediately.
        this.jetpackFuel = this.jetpackFuelCapacity;
      }
    }
    if (onFloor && !this.wasOnFloor && this.lastAirVy > 250) {
      this.squashTimeLeft = LAND_SQUASH_TIME;
      this.emit('land', this.lastAirVy);
    }
    if (onFloor) {
      this.lastAirVy = 0;
    }
    this.wasOnFloor = onFloor;

    // Wall contact from the previous physics step. `touching` keeps a flush
    // contact reliable even when the body is no longer pushing sideways.
    const wallDir = this.wallContactDir(body, input);
    if (wallDir !== 0 && !onFloor) {
      this.timeSinceWall = 0;
      this.lastWallDir = wallDir;
    }

    if (input.jumpPressed && !this.usesJetpack && !this.usesCannonJump) {
      this.timeSincePress = 0;
    }

    const wallSlidingBeforeThrust = !onFloor && wallDir !== 0 && body.velocity.y > 0;
    const jetpackActive = this.usesJetpack && this.updateJetpack(input, dt, wallSlidingBeforeThrust);
    const jump = this.usesJetpack
      ? { vy: body.velocity.y, jumped: false }
      : this.usesCannonJump
        ? this.resolveCannonJump(body, input, onFloor, wallDir, dt)
        : this.resolveJump(body, input, onFloor, wallDir);
    let vy = jump.vy;

    // Gravity + apex hang.
    if (!jump.jumped) {
      let gravity = vy > 0 ? t.fallGravity : t.riseGravity;
      if (input.jumpHeld && Math.abs(vy) < t.apexThreshold) {
        gravity *= t.apexGravityMultiplier;
      }
      vy = Math.min(vy + gravity * dt, t.maxFallSpeed);
    }
    if (jetpackActive) {
      const jetpack = this.character.jetpack;
      if (jetpack) {
        vy = Math.max(vy - jetpack.thrust * dt, -jetpack.maxRiseSpeed);
      }
    }

    // Steady slow wall slide while airborne, touching a wall and falling.
    const wallSliding = !onFloor && wallDir !== 0 && vy > 0;
    if (wallSliding) {
      if (this.wallSlideState !== 'sliding') {
        this.wallSlideState = 'sliding';
        this.emit('wallSlide');
      }
      vy = Math.min(vy, t.wallSlideMaxSpeed);
    } else if (this.wallSlideState !== 'none') {
      this.wallSlideState = 'none';
      this.emit('wallSlideEnd');
    }

    // Horizontal control: standard characters cannot steer while wall-sliding.
    // NOVA can hold the jetpack and steer away to peel off without a wall-jump.
    let vx: number;
    if (jump.vx !== undefined) {
      vx = jump.vx;
    } else {
      const { vx: resolvedVx, moveX } = this.resolveHorizontal(body, input, onFloor, dt, wallSliding);
      vx = resolvedVx;
      if (moveX !== 0) {
        this.facing = moveX > 0 ? 1 : -1;
      }
    }

    if (body.blocked.up && vy < 0) {
      vy = 0;
    }
    if (!onFloor) {
      this.lastAirVy = vy;
    }

    this.updateFootsteps(onFloor, vx, dt);

    body.setVelocity(vx, vy);
    this.updateVisual(body, onFloor, dt);
  }

  private resolveHorizontal(
    body: Phaser.Physics.Arcade.Body,
    input: InputSnapshot,
    onFloor: boolean,
    dt: number,
    wallSliding: boolean,
  ): { vx: number; moveX: number } {
    const t = this.tuning;
    const lockLeft = this.wallJumpLockLeft;
    if (this.wallJumpLockLeft > 0) {
      this.wallJumpLockLeft -= dt;
    }
    // Ignore direction input while sliding on a wall, and during the short
    // wall-jump lock for input pushing back into the wall.
    let moveX = input.moveX;
    const jetpackPeelingAway =
      wallSliding && this.usesJetpack && this.jetpackActive && moveX * this.lastWallDir < -0.2;
    if ((wallSliding && !jetpackPeelingAway) || (lockLeft > 0 && moveX * this.lastWallDir > 0.2)) {
      moveX = 0;
    }

    let vx: number;
    if (moveX !== 0) {
      const accel = onFloor ? t.groundAccel : t.airAccel;
      const targetSpeed = t.runSpeed * (onFloor ? 1 : t.airSpeedMultiplier);
      vx = approach(body.velocity.x, moveX * targetSpeed, accel * dt);
    } else {
      const drag = onFloor ? t.groundFriction : t.airDrag;
      vx = approach(body.velocity.x, 0, drag * dt);
    }
    return { vx, moveX };
  }

  private resolveJump(
    body: Phaser.Physics.Arcade.Body,
    input: InputSnapshot,
    onFloor: boolean,
    wallDir: number,
  ): { vx?: number; vy: number; jumped: boolean } {
    const t = this.tuning;
    let vy = body.velocity.y;
    if (input.jumpReleased && vy < 0) {
      vy *= t.jumpCutMultiplier;
    }

    if (this.timeSincePress > t.jumpBufferTime) {
      return { vy, jumped: false };
    }

    // 1. Actual wall contact: always launches away from that wall.
    if (!onFloor && wallDir !== 0) {
      const wallJump = this.startWallJump(wallDir);
      return { ...wallJump, jumped: true };
    }

    // 2. Ground / coyote jump.
    if (this.timeSinceGround <= t.coyoteTime) {
      vy = -t.jumpVelocity;
      if (!input.jumpHeld) {
        vy *= t.jumpCutMultiplier;
      }
      this.timeSincePress = NEVER;
      this.timeSinceGround = NEVER;
      this.emit('jump');
      return { vy, jumped: true };
    }

    // 3. Wall coyote: just left a wall.
    if (!onFloor && this.timeSinceWall <= t.wallCoyoteTime) {
      const wallJump = this.startWallJump(this.lastWallDir);
      return { ...wallJump, jumped: true };
    }

    // 4. Double jump: once per airtime, weaker, with a flip.
    if (this.airJumpsLeft > 0) {
      vy = -t.jumpVelocity * t.airJumpVelocityMultiplier;
      if (!input.jumpHeld) {
        vy *= t.jumpCutMultiplier;
      }
      this.airJumpsLeft -= 1;
      this.timeSincePress = NEVER;
      this.spinTimeLeft = DOUBLE_JUMP_SPIN_TIME;
      this.emit('airJump');
      return { vy, jumped: true };
    }

    return { vy, jumped: false };
  }

  private resolveCannonJump(
    body: Phaser.Physics.Arcade.Body,
    input: InputSnapshot,
    onFloor: boolean,
    wallDir: number,
    dt: number,
  ): { vx?: number; vy: number; jumped: boolean } {
    const cannon = this.character.cannonJump;
    if (!cannon) {
      return { vy: body.velocity.y, jumped: false };
    }

    if (input.moveX !== 0) {
      this.facing = input.moveX > 0 ? 1 : -1;
    }
    if (this.cannonCharging) {
      if (input.jumpHeld) {
        this.cannonChargeElapsed = Math.min(
          cannon.chargeSeconds,
          this.cannonChargeElapsed + dt,
        );
        if (!input.jumpReleased) {
          this.advanceCannonAim(cannon, dt);
        }
      }
      if (input.jumpReleased || !input.jumpHeld) {
        const chargeRatio = this.cannonChargeRatio;
        const aim = this.cannonAimDirection;
        const speed = Phaser.Math.Linear(cannon.minLaunchSpeed, cannon.maxLaunchSpeed, chargeRatio);
        const vx = aim.x * speed;
        const vy = aim.y * speed;

        this.cannonCharging = false;
        this.cannonChargeElapsed = 0;
        this.timeSincePress = NEVER;
        this.timeSinceGround = NEVER;
        this.emit('cannonLaunch', chargeRatio, vx, vy);
        return { vx, vy, jumped: true };
      }
      return { vx: 0, vy: 0, jumped: true };
    }

    if (input.jumpPressed) {
      this.timeSincePress = 0;
    }

    // The wall-jump remains available in contact or its short coyote window.
    if (!onFloor && this.timeSincePress <= this.tuning.jumpBufferTime) {
      if (wallDir !== 0) {
        const wallJump = this.startWallJump(wallDir);
        return { ...wallJump, jumped: true };
      }
      if (this.timeSinceWall <= this.tuning.wallCoyoteTime) {
        const wallJump = this.startWallJump(this.lastWallDir);
        return { ...wallJump, jumped: true };
      }
    }

    // Ground contact starts the charge; it never creates a midair launch.
    if (onFloor && this.timeSincePress <= this.tuning.jumpBufferTime && input.jumpHeld) {
      this.cannonCharging = true;
      this.cannonChargeElapsed = 0;
      this.cannonAimAngle = Phaser.Math.Clamp(
        cannon.aimStartDegrees,
        cannon.minAimDegrees,
        cannon.maxAimDegrees,
      );
      this.cannonAimSweepDirection = 1;
      this.timeSincePress = NEVER;
      this.emit('cannonChargeStart');
      return { vx: 0, vy: 0, jumped: true };
    }

    return { vy: body.velocity.y, jumped: false };
  }

  private advanceCannonAim(cannon: NonNullable<CharacterData['cannonJump']>, dt: number): void {
    const next = this.cannonAimAngle
      + this.cannonAimSweepDirection * cannon.aimSweepDegreesPerSecond * dt;
    if (next >= cannon.maxAimDegrees) {
      this.cannonAimAngle = cannon.maxAimDegrees;
      this.cannonAimSweepDirection = -1;
    } else if (next <= cannon.minAimDegrees) {
      this.cannonAimAngle = cannon.minAimDegrees;
      this.cannonAimSweepDirection = 1;
    } else {
      this.cannonAimAngle = next;
    }
  }

  private updateJetpack(input: InputSnapshot, dt: number, wallSliding: boolean): boolean {
    const jetpack = this.character.jetpack;
    if (!jetpack) {
      this.jetpackRecharging = false;
      this.jetpackActive = false;
      return false;
    }
    const active = input.jumpHeld && this.jetpackFuel > 0;
    this.jetpackRecharging = wallSliding && !input.jumpHeld && this.jetpackFuel < this.jetpackFuelCapacity;
    if (active) {
      this.jetpackFuel = Math.max(0, this.jetpackFuel - dt);
      if (!this.jetpackActive) {
        this.emit('jetpackStart');
      }
    } else {
      if (this.jetpackActive) {
        this.emit('jetpackStop');
      }
      if (this.jetpackRecharging) {
        this.jetpackFuel = Math.min(
          this.jetpackFuelCapacity,
          this.jetpackFuel + dt * jetpack.wallRechargeRate,
        );
      }
    }
    this.jetpackActive = active;
    return active;
  }

  /**
   * Geometric wall probe independent of physics collision flags. Arcade only
   * sets `blocked`/`touching` while the body actually moves into the wall, so
   * flag-based detection dropped contact when cancelling horizontal velocity
   * or releasing input (stuck wall / no slide). A thin probe on each side
   * detects a solid wall whenever the body is flush against it.
   */
  private probeWall(body: Phaser.Physics.Arcade.Body, dir: -1 | 1): boolean {
    const PROBE_WIDTH = 4;
    const INSET_X = 1;
    const INSET_Y = 6;
    const x = dir < 0 ? body.left - PROBE_WIDTH + INSET_X : body.right - INSET_X;
    const y = body.top + INSET_Y;
    const h = body.height - INSET_Y * 2;
    const hits = this.scene.physics.overlapRect(x, y, PROBE_WIDTH, h, true, true);
    for (const hit of hits) {
      const obj = hit.gameObject;
      if (obj && this.wallObjects.has(obj)) {
        return true;
      }
    }
    return false;
  }

  private wallContactDir(body: Phaser.Physics.Arcade.Body, input: InputSnapshot): number {
    let left: boolean;
    let right: boolean;
    if (this.wallObjects.size > 0) {
      left = this.probeWall(body, -1);
      right = this.probeWall(body, 1);
    } else {
      left = body.blocked.left || body.touching.left;
      right = body.blocked.right || body.touching.right;
    }
    if (left && right) {
      if (this.wallSlideState !== 'sliding') {
        if (input.moveX < -0.2) {
          return -1;
        }
        if (input.moveX > 0.2) {
          return 1;
        }
      }
      return this.lastWallDir;
    }
    if (left) {
      return -1;
    }
    return right ? 1 : 0;
  }

  /** Launches the player away from the wall (always horizontally opposite). */
  private startWallJump(wallDir: number): { vx: number; vy: number } {
    const t = this.tuning;
    const away = -wallDir;
    this.facing = away;
    this.lastWallDir = wallDir;
    this.wallJumpLockLeft = t.wallJumpLockTime;
    this.timeSincePress = NEVER;
    this.timeSinceWall = NEVER;
    this.wallSlideState = 'none';
    this.emit('wallJump', away);
    return { vx: away * t.wallJumpX * t.airSpeedMultiplier, vy: -t.wallJumpY };
  }

  private updateFootsteps(onFloor: boolean, vx: number, dt: number): void {
    if (!onFloor || Math.abs(vx) <= 140) {
      this.stepTimer = 0;
      return;
    }
    this.stepTimer -= dt;
    if (this.stepTimer <= 0) {
      this.stepTimer = STEP_INTERVAL;
      this.emit('footstep', this.stepIndex % 3);
      this.stepIndex += 1;
    }
  }

  private resetVisual(x: number, y: number): void {
    this.visual.setPosition(x, y);
    this.visual.setRotation(0);
    this.visual.setScale(1, 1);
    this.visual.anims.stop();
    this.visual.setTexture(this.character.textureKey);
  }

  private updateVisual(body: Phaser.Physics.Arcade.Body, onFloor: boolean, dt: number): void {
    const visual = this.visual;
    visual.setPosition(body.center.x, body.center.y);

    if (this.spinTimeLeft > 0) {
      // Double-jump flip.
      this.spinTimeLeft -= dt;
      visual.setRotation(visual.rotation + this.facing * dt * 20);
      if (this.spinTimeLeft <= 0) {
        visual.setRotation(0);
      }
    } else {
      const lean = this.wallSlideState === 'sliding' ? WALL_SLIDE_LEAN : 0;
      visual.setRotation(-this.lastWallDir * lean);
    }
    visual.setFlipX(this.facing < 0);

    this.updatePoseAnimation(body, onFloor);

    let scaleX = 1;
    let scaleY = 1;
    if (this.squashTimeLeft > 0) {
      this.squashTimeLeft -= dt;
      scaleX = 1.14;
      scaleY = 0.82;
    } else if (this.cannonCharging) {
      const config = this.character.cannonJump;
      const ratio = this.cannonChargeRatio;
      scaleX = Phaser.Math.Linear(1, config?.chargeScaleX ?? 1, ratio);
      scaleY = Phaser.Math.Linear(1, config?.chargeScaleY ?? 1, ratio);
    } else if (this.wallSlideState === 'sliding') {
      scaleX = 0.94;
      scaleY = 1.07;
    } else if (onFloor && Math.abs(body.velocity.x) > 30) {
      scaleY = 1 + Math.sin(this.animTime * 18) * 0.045;
      scaleX = 2 - scaleY;
    }
    visual.setScale(scaleX, scaleY);
  }

  private updatePoseAnimation(body: Phaser.Physics.Arcade.Body, onFloor: boolean): void {
    const base = this.character.textureKey;
    let animKey: string;
    if (this.wallSlideState !== 'none') {
      animKey = `${base}-wall`;
    } else if (!onFloor) {
      animKey = body.velocity.y < -20 ? `${base}-jump` : `${base}-fall`;
    } else if (Math.abs(body.velocity.x) > 35) {
      animKey = `${base}-run`;
    } else {
      animKey = `${base}-idle`;
    }

    const visual = this.visual;
    if (this.scene.anims.exists(animKey)) {
      if (!(visual.anims.isPlaying && visual.anims.getName() === animKey)) {
        visual.play(animKey, true);
      }
    } else if (visual.anims.isPlaying) {
      visual.anims.stop();
      visual.setTexture(base);
    }
  }
}

function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) {
    return Math.min(value + maxDelta, target);
  }
  return Math.max(value - maxDelta, target);
}
