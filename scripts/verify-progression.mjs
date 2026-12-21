import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true },
  appType: 'custom',
});

try {
  const [
    { LEVELS },
    { WORLDS },
    { WORDS },
    { CHARACTERS, BASE_MOVEMENT },
    { SaveStore },
    { TILE_SIZE },
  ] =
    await Promise.all([
      server.ssrLoadModule('/src/game/data/levels.ts'),
      server.ssrLoadModule('/src/game/data/worlds.ts'),
      server.ssrLoadModule('/src/game/data/words.ts'),
      server.ssrLoadModule('/src/game/data/characters.ts'),
      server.ssrLoadModule('/src/game/systems/SaveStore.ts'),
      server.ssrLoadModule('/src/game/types.ts'),
    ]);

  assert.equal(LEVELS.length, 15, 'the expanded campaign contains 15 levels');
  assert.deepEqual(
    LEVELS.map((level) => level.order),
    Array.from({ length: 15 }, (_, index) => index + 1),
    'level orders remain sequential',
  );
  assert.equal(WORLDS.length, 3, 'the hall exposes three world entrances');
  assert.equal(
    new Set(WORLDS.map((world) => world.hallDoorX)).size,
    WORLDS.length,
    'world entrances do not overlap',
  );

  const wordsById = new Map(WORDS.map((word) => [word.id, word]));
  assert.equal(new Set(LEVELS.map((level) => level.id)).size, LEVELS.length, 'level ids are unique');
  assert.equal(new Set(WORDS.map((word) => word.id)).size, WORDS.length, 'word ids are unique');
  assert.equal(WORDS.length, LEVELS.length, 'each level has one vocabulary entry');
  for (const world of WORLDS) {
    const worldLevels = LEVELS.filter((level) => level.worldId === world.id);
    assert.equal(worldLevels.length, 5, `${world.id} has five level doors`);
    assert.deepEqual(
      world.levelIds,
      worldLevels.map((level) => level.id),
      `${world.id} door data matches its levels`,
    );
  }

  const isSolid = (platform) => !platform.kind;
  const isStandable = (platform) => !platform.kind || platform.kind === 'oneway';
  const standsOn = (level, col, row) =>
    level.platforms.some(
      (platform) =>
        isStandable(platform) &&
        platform.y === row &&
        col >= platform.x &&
        col < platform.x + platform.w,
    );
  const solidAt = (level, col, row) =>
    level.platforms.some(
      (platform) =>
        isSolid(platform) &&
        col >= platform.x &&
        col < platform.x + platform.w &&
        row >= platform.y &&
        row < platform.y + platform.h,
    );

  for (const level of LEVELS) {
    const word = wordsById.get(level.wordId);
    assert.ok(word, `${level.id} has a known word`);
    assert.equal(level.letters.length, word.word.length, `${level.id} places every letter`);
    assert.deepEqual(
      [...level.letters].map((letter) => letter.index).sort((a, b) => a - b),
      Array.from({ length: word.word.length }, (_, index) => index),
      `${level.id} letter indices are complete and unique`,
    );
    assert.ok(level.door.col < level.worldWidthTiles, `${level.id} door is inside the world`);

    for (const letter of level.letters) {
      assert.ok(
        letter.col >= 0 && letter.col < level.worldWidthTiles,
        `${level.id} letter ${letter.index} is inside the world horizontally`,
      );
      assert.ok(
        letter.row >= 0 && letter.row < level.worldHeightTiles,
        `${level.id} letter ${letter.index} is inside the world vertically`,
      );
      assert.ok(
        !solidAt(level, letter.col, letter.row),
        `${level.id} letter ${letter.index} is not buried in a solid platform`,
      );
    }

    for (const checkpoint of level.checkpoints) {
      assert.ok(
        checkpoint.col >= 0 && checkpoint.col < level.worldWidthTiles,
        `${level.id} checkpoint ${checkpoint.col} is inside the world`,
      );
      assert.ok(
        standsOn(level, checkpoint.col, checkpoint.feetRow),
        `${level.id} checkpoint ${checkpoint.col},${checkpoint.feetRow} stands on a platform`,
      );
      assert.ok(
        !solidAt(level, checkpoint.col, checkpoint.feetRow - 1),
        `${level.id} checkpoint ${checkpoint.col},${checkpoint.feetRow} is not inside a wall`,
      );
    }

    assert.ok(
      standsOn(level, level.door.col, level.door.feetRow),
      `${level.id} exit door stands on a platform`,
    );
    assert.ok(
      !solidAt(level, level.door.col, level.door.feetRow - 1),
      `${level.id} exit door is not inside a wall`,
    );

    for (const hazard of level.hazards) {
      if (hazard.kind === 'spikes') {
        assert.ok(
          level.platforms.some(
            (platform) =>
              isStandable(platform) &&
              platform.y === hazard.feetRow &&
              hazard.col >= platform.x &&
              hazard.col + hazard.wTiles <= platform.x + platform.w,
          ),
          `${level.id} floor spikes are placed on a platform`,
        );
      } else {
        assert.ok(
          level.platforms.some(
            (platform) =>
              isSolid(platform) &&
              platform.x === hazard.wallCol &&
              platform.y <= hazard.startRow &&
              platform.y + platform.h >= hazard.startRow + hazard.hTiles,
          ),
          `${level.id} wall spikes have a solid mounting wall`,
        );
      }
    }

    // Checkpoints respawn the player: keep floor checkpoints at least 3 tiles
    // clear of any floor spike strip on the same surface.
    for (const checkpoint of level.checkpoints) {
      const cpX = (checkpoint.col + 0.5) * TILE_SIZE;
      for (const hazard of level.hazards) {
        if (hazard.kind !== 'spikes' || hazard.feetRow !== checkpoint.feetRow) {
          continue;
        }
        const left = hazard.col * TILE_SIZE;
        const right = (hazard.col + hazard.wTiles) * TILE_SIZE;
        const distance = cpX < left ? left - cpX : cpX > right ? cpX - right : 0;
        assert.ok(
          distance >= 3 * TILE_SIZE,
          `${level.id} checkpoint ${checkpoint.col},${checkpoint.feetRow} keeps 3 tiles from floor spikes at ${hazard.col}`,
        );
      }
    }

    for (const platform of level.platforms.filter((candidate) => candidate.kind === 'moving')) {
      const distance = platform.moveDistanceTiles ?? 4;
      const endX = platform.moveAxis === 'x' ? platform.x + distance : platform.x;
      const endY = platform.moveAxis === 'y' ? platform.y + distance : platform.y;
      assert.ok(distance > 0, `${level.id} moving platform travels`);
      assert.ok(
        platform.x >= 0 && endX + platform.w <= level.worldWidthTiles,
        `${level.id} moving platform stays inside the world horizontally`,
      );
      assert.ok(
        platform.y >= 0 && endY + platform.h <= level.worldHeightTiles,
        `${level.id} moving platform stays inside the world vertically`,
      );
    }
  }

  const verticalWorld1 = ['m1-dog', 'm1-sun', 'm1-moon', 'm1-apple'];
  for (const id of verticalWorld1) {
    const level = LEVELS.find((candidate) => candidate.id === id);
    assert.ok(level, `${id} exists`);
    assert.ok(
      level.platforms.some((platform) => platform.y <= 11),
      `${id} has a high vertical section`,
    );
    assert.ok(
      level.letters.some((letter) => letter.row <= 10),
      `${id} places a letter in the vertical section`,
    );
    assert.ok(
      level.checkpoints.some((checkpoint) => checkpoint.feetRow < 19),
      `${id} rewards the vertical route with a high checkpoint`,
    );
    for (const sign of level.signs) {
      assert.ok(
        standsOn(level, sign.col, sign.feetRow),
        `${id} sign ${sign.col},${sign.feetRow} stands on a platform`,
      );
      assert.ok(
        !solidAt(level, sign.col, sign.feetRow - 1),
        `${id} sign ${sign.col},${sign.feetRow} is not inside a wall`,
      );
    }
  }
  const apple = LEVELS.find((level) => level.id === 'm1-apple');
  assert.ok(
    apple.platforms.filter(
      (platform) => isSolid(platform) && platform.h >= 3 && platform.w <= 2,
    ).length >= 4,
    'APPLE has two tall wall shafts',
  );

  // First levels: teach double jump over safe ground before asking for it over
  // a pit, and checkpoints after each challenge so a miss retries one jump.
  const cat = LEVELS.find((level) => level.id === 'm1-cat');
  const catPractice = cat.letters.find((candidate) => candidate.col < 40 && candidate.row <= 12);
  assert.ok(catPractice, 'CAT places the first letter high enough to require a double jump');
  assert.ok(
    standsOn(cat, catPractice.col, 19) && !cat.hazards.some((hazard) => hazard.kind === 'spikes' && catPractice.col >= hazard.col && catPractice.col < hazard.col + hazard.wTiles),
    'CAT double-jump practice sits over safe ground',
  );
  assert.ok(
    cat.checkpoints.some((checkpoint) => checkpoint.col >= 60 && checkpoint.col <= 66),
    'CAT checkpoints right before the 7-tile double-jump gap',
  );
  assert.ok(
    cat.checkpoints.some((checkpoint) => checkpoint.col >= 74 && checkpoint.col <= 90),
    'CAT checkpoints after landing from the 7-tile gap',
  );

  const sun = LEVELS.find((level) => level.id === 'm1-sun');
  const sunPractice = sun.letters.find((candidate) => candidate.col < 14 && candidate.row <= 12);
  assert.ok(sunPractice, 'SUN teaches double jump with a letter over the safe starting ground');
  assert.ok(
    standsOn(sun, sunPractice.col, 19) && sunPractice.col < 14,
    'SUN double-jump practice sits over the starting ground',
  );
  assert.ok(
    sun.checkpoints.some((checkpoint) => checkpoint.feetRow === 13),
    'SUN saves progress on the middle tower platform',
  );

  const dog = LEVELS.find((level) => level.id === 'm1-dog');
  const dogFirstSpike = Math.min(...dog.hazards.filter((hazard) => hazard.kind === 'spikes').map((hazard) => hazard.col));
  const dogFirstCheckpoint = Math.min(...dog.checkpoints.map((checkpoint) => checkpoint.col));
  assert.ok(
    dog.signs.some((signEntry) => /salto corto/i.test(signEntry.text) && signEntry.col < dogFirstSpike),
    'DOG teaches variable jump height (high vs short hop) before the first spikes',
  );
  assert.ok(
    dog.signs.some((signEntry) => /tótem|totem/i.test(signEntry.text) && signEntry.col < dogFirstCheckpoint),
    'DOG introduces the checkpoint totem before the first checkpoint',
  );

  const robot = CHARACTERS.find((character) => character.id === 'robot');
  assert.ok(robot?.cannonJump, 'UNIT-7 has charged-launch data');
  assert.equal(robot.cannonJump.maxAimDegrees, 75, 'UNIT-7 can aim 15 degrees higher');
  assert.equal(robot.cannonJump.maxLaunchSpeed, 1850, '100% charge has more launch speed');

  const simulateChargedLaunch = (speed, angleDegrees) => {
    const dt = 1 / 60;
    const radians = (angleDegrees * Math.PI) / 180;
    let vx = speed * Math.cos(radians);
    let vy = -speed * Math.sin(radians);
    let x = 0;
    let y = 0;
    const airSpeed = BASE_MOVEMENT.runSpeed * robot.airSpeedMultiplier;

    for (let tick = 0; tick < 240; tick++) {
      const gravity = vy > 0 ? BASE_MOVEMENT.fallGravity : BASE_MOVEMENT.riseGravity;
      vy = Math.min(vy + gravity * dt, BASE_MOVEMENT.maxFallSpeed);
      const maxVelocityChange = BASE_MOVEMENT.airAccel * dt;
      vx += Math.sign(airSpeed - vx) * Math.min(Math.abs(airSpeed - vx), maxVelocityChange);
      x += vx * dt;
      y += vy * dt;
      if (tick > 0 && y >= 0) {
        return x;
      }
    }
    throw new Error('Charged-launch trajectory did not return to launch height');
  };

  const legacyFullChargeReach = simulateChargedLaunch(1320, 60);
  const fullChargeAngle = Math.min(
    robot.cannonJump.maxAimDegrees,
    robot.cannonJump.aimStartDegrees
      + robot.cannonJump.aimSweepDegreesPerSecond * robot.cannonJump.chargeSeconds,
  );
  assert.equal(fullChargeAngle, robot.cannonJump.maxAimDegrees, 'full charge reaches the configured aim limit');
  const newFullChargeReach = simulateChargedLaunch(robot.cannonJump.maxLaunchSpeed, fullChargeAngle);
  const safeCriticalGapTiles = Math.floor((newFullChargeReach * 0.7) / TILE_SIZE);
  assert.ok(
    newFullChargeReach > legacyFullChargeReach * 1.2,
    `100% launch reach should improve by at least 20% (${legacyFullChargeReach.toFixed(0)} -> ${newFullChargeReach.toFixed(0)} px)`,
  );

  const world3Levels = LEVELS.filter((candidate) => candidate.worldId === 'world3');
  let previousHazardCount = 0;
  let previousMovingCount = 0;
  for (const level of world3Levels) {
    const hazardCount = level.hazards.length;
    const movingCount = level.platforms.filter((platform) => platform.kind === 'moving').length;
    assert.ok(
      hazardCount >= previousHazardCount,
      `${level.id} maintains or increases the World 3 hazard challenge`,
    );
    assert.ok(
      movingCount >= previousMovingCount,
      `${level.id} maintains or increases moving-platform complexity`,
    );
    previousHazardCount = hazardCount;
    previousMovingCount = movingCount;

    const groundRuns = level.platforms
      .filter((platform) => platform.y === 19 && platform.h >= 9 && !platform.kind)
      .map((platform) => ({ start: platform.x, end: platform.x + platform.w }))
      .sort((a, b) => a.start - b.start);
    assert.ok(groundRuns.length >= 5, `${level.id} has a traversable main route`);
    assert.ok(groundRuns[0].start <= level.spawn.col, `${level.id} begins on the opening route`);
    assert.ok(groundRuns.at(-1).end > level.door.col, `${level.id} floor reaches its exit`);

    for (let index = 1; index < groundRuns.length; index++) {
      const previous = groundRuns[index - 1];
      const landing = groundRuns[index];
      const gapTiles = landing.start - previous.end;
      assert.ok(
        gapTiles > 0 && gapTiles <= safeCriticalGapTiles,
        `${level.id} robot gap ${gapTiles} tiles stays within 70% of measured full-charge reach (${safeCriticalGapTiles} tiles)`,
      );
      assert.ok(
        level.checkpoints.some((checkpoint) => checkpoint.col >= landing.start && checkpoint.col < landing.end),
        `${level.id} gives a checkpoint after each long landing`,
      );
    }
  }

  class MemoryStorage {
    values = new Map();
    getItem(key) {
      return this.values.get(key) ?? null;
    }
    setItem(key, value) {
      this.values.set(key, value);
    }
  }

  const save = new SaveStore(new MemoryStorage());
  assert.equal(save.isWorldUnlocked('world1'), true);
  assert.equal(save.isWorldUnlocked('world2'), false);
  assert.equal(save.isWorldUnlocked('world3'), false);
  for (const level of LEVELS) {
    save.recordLevelResult(level.id, level.wordId, 0, 60_000);
    if (level.order === 3) {
      assert.equal(save.isCharacterUnlocked('robot'), true, 'SUN still unlocks UNIT-7');
    }
    if (level.order === 5) {
      assert.equal(save.isWorldUnlocked('world2'), true, 'APPLE unlocks World 2');
    }
    if (level.order === 9) {
      assert.equal(save.isWorldUnlocked('world3'), false, 'World 3 stays locked before ELEPHANT');
    }
    if (level.order === 10) {
      assert.equal(save.isWorldUnlocked('world3'), true, 'ELEPHANT unlocks World 3');
    }
  }
  assert.equal(save.completedCount(), LEVELS.length);
  assert.equal(save.snapshot.unlockedLevel, LEVELS.length);

  console.log(
    `PASS: 15 ordered levels, 3 worlds, complete words/doors, floor and wall hazard mounts, and unlock progression. UNIT-7 full-charge reach ${legacyFullChargeReach.toFixed(0)} -> ${newFullChargeReach.toFixed(0)} px at ${fullChargeAngle.toFixed(0)}°; critical gaps <= ${safeCriticalGapTiles} tiles.`,
  );
} finally {
  await server.close();
}
