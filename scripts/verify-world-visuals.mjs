import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { LEVELS } from '../src/game/data/levels.ts';
import { WORLDS, SELECTOR_THEME, getWorld } from '../src/game/data/worlds.ts';
import { HALL_VISUALS, WORLD_VISUALS, getWorldVisuals } from '../src/game/data/worldVisuals.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let checks = 0;
function check(condition, message) {
  assert.ok(condition, message);
  checks++;
}
function eq(actual, expected, message) {
  assert.deepEqual(actual, expected, message);
  checks++;
}

const textureSrc = read('src/game/systems/TextureFactory.ts');
const backgroundSrc = read('src/game/systems/BackgroundFactory.ts');
const levelBuilderSrc = read('src/game/systems/LevelBuilder.ts');
const selectorSrc = read('src/game/scenes/SelectorScene.ts');
const worldsSrc = read('src/game/data/worlds.ts');
const levelsSrc = read('src/game/data/levels.ts');

// ---------------------------------------------------------------------------
// 1. Legacy themes and palettes stay byte-for-byte identical for World 2
//    and the Salón de Palabras.
// ---------------------------------------------------------------------------
eq(
  SELECTOR_THEME,
  {
    skyColor: 0x071426,
    showSky: false,
    showMoon: false,
    layers: [
      { textureKey: 'bg-control-far', scrollFactor: 0.035, y: 8, alpha: 1 },
      { textureKey: 'bg-control-mid', scrollFactor: 0.12, y: 8, alpha: 0.82 },
      { textureKey: 'bg-control-near', scrollFactor: 0.24, y: 334, alpha: 1 },
    ],
  },
  'SELECTOR_THEME keeps the exact control-room layers and flags',
);

eq(
  HALL_VISUALS,
  {
    topVariants: ['platform-top-0', 'platform-top-1', 'platform-top-2'],
    body: 'platform-body',
    wallBody: 'platform-body',
    oneway: 'platform-top-oneway',
    moving: 'platform-moving',
    bulkhead: 'room-bulkhead',
    solidGlow: 0x00e5ff,
    onewayGlow: 0xff2e88,
    movingGlow: 0x00e5ff,
  },
  'hall and World 2 keep the legacy neon-city asset keys and glow colours',
);

const world2 = getWorld('world2');
eq(
  world2.theme,
  {
    skyColor: 0x0c1a44,
    layers: [
      { textureKey: 'bg-stars', scrollFactor: 0.06, y: 0, alpha: 0.8 },
      { textureKey: 'bg-far', scrollFactor: 0.22, y: 190, alpha: 1 },
      { textureKey: 'bg-near', scrollFactor: 0.42, y: 310, alpha: 1 },
    ],
  },
  'World 2 level theme keeps the exact legacy sky and parallax layers',
);
check(world2.roomTheme === SELECTOR_THEME, 'World 2 selector room reuses SELECTOR_THEME (control room)');
check(WORLD_VISUALS.world2 === HALL_VISUALS, 'World 2 resolves to the hall legacy visual palette');
check(getWorldVisuals('world2') === HALL_VISUALS, 'getWorldVisuals(world2) returns the legacy palette');

// ---------------------------------------------------------------------------
// 2. World 1 (garden) and World 3 (galaxy) background themes.
// ---------------------------------------------------------------------------
const world1 = getWorld('world1');
const world3 = getWorld('world3');
check(world1.theme.skyId === 'garden' && world3.theme.skyId === 'galaxy', 'custom sky cache ids per world');

for (const [world, prefix, label] of [
  [world1, 'garden', 'World 1'],
  [world3, 'galaxy', 'World 3'],
]) {
  const theme = world.theme;
  check(Array.isArray(theme.skyStops) && theme.skyStops.length >= 5, `${label} sky uses a multi-stop gradient`);
  check(theme.skyStops[0][0] === 0 && theme.skyStops[theme.skyStops.length - 1][0] === 1, `${label} sky stops span 0..1`);
  for (let i = 1; i < theme.skyStops.length; i++) {
    check(theme.skyStops[i][0] > theme.skyStops[i - 1][0], `${label} sky stops are ordered`);
  }
  check(theme.showMoon === false, `${label} hides the shared moon`);
  check(typeof theme.hazeColor === 'number', `${label} sets its own haze colour`);
  check(theme.hazeAlpha > 0 && theme.hazeAlpha < 0.3, `${label} haze stays subtle`);
  eq(
    theme.layers.map((layer) => layer.textureKey),
    [`bg-${prefix}-far`, `bg-${prefix}-mid`, `bg-${prefix}-near`],
    `${label} parallax uses three dedicated ${prefix} layers`,
  );
  check(
    theme.layers[0].scrollFactor < theme.layers[1].scrollFactor &&
      theme.layers[1].scrollFactor < theme.layers[2].scrollFactor,
    `${label} parallax speeds increase with depth`,
  );
  for (const layer of theme.layers) {
    check(layer.alpha >= 0 && layer.alpha <= 1, `${label} layer ${layer.textureKey} alpha in range`);
  }

  const room = world.roomTheme;
  check(room.skyId === prefix, `${label} room reuses the ${prefix} sky`);
  eq(
    room.layers.map((layer) => layer.textureKey),
    [`bg-${prefix}-far`, `bg-${prefix}-mid`, `bg-${prefix}-near`],
    `${label} room shows the ${prefix} room parallax layers`,
  );
  check(
    room.layers[0].scrollFactor < room.layers[1].scrollFactor &&
      room.layers[1].scrollFactor < room.layers[2].scrollFactor,
    `${label} room parallax speeds increase with depth`,
  );
}

const gardenTop = world1.theme.skyStops[0][1];
const gardenHorizon = world1.theme.skyStops[Math.floor(world1.theme.skyStops.length * 0.76)][1];
const galaxyTop = world3.theme.skyStops[0][1];
const avg = (c) => (c[0] + c[1] + c[2]) / 3;
check(avg(gardenTop) > 140, 'World 1 sky opens bright pastel daylight');
check(avg(gardenHorizon) > 170, 'World 1 horizon sits in warm bright range');
check(avg(galaxyTop) < 30, 'World 3 sky opens in deep space dark');
check(world3.theme.skyStops.some(([, c]) => c[2] > c[0] + 35), 'World 3 sky casts a cyan-blue nebula band');
check(world3.theme.skyStops.some(([, c]) => c[0] > c[1] + 15), 'World 3 sky casts a violet nebula band');
check(world1.theme.hazeColor !== world3.theme.hazeColor, 'World 1/3 hazes use different colours');
check(world1.theme.hazeColor !== 0x0a0620 && world3.theme.hazeColor !== 0x0a0620, 'World 1/3 override default haze');
check(
  world1.theme.layers[0].textureKey !== world2.theme.layers[0].textureKey &&
    world3.theme.layers[0].textureKey !== world2.theme.layers[0].textureKey,
  'World 1/3 never reuse legacy bg-stars/bg-far/bg-near',
);
check(world1.theme.layers[0].textureKey !== world3.theme.layers[0].textureKey, 'World 1 and World 3 layers differ');

// ---------------------------------------------------------------------------
// 3. World visual palettes: dedicated material keys and wall bodies.
// ---------------------------------------------------------------------------
for (const [id, prefix] of [
  ['world1', 'garden'],
  ['world3', 'galaxy'],
]) {
  const visuals = WORLD_VISUALS[id];
  check(visuals !== HALL_VISUALS, `${id} has a dedicated palette`);
  eq(visuals.topVariants.length, 3, `${id} has three top variants`);
  check(new Set(visuals.topVariants).size === 3, `${id} top variants are unique`);
  const keys = [
    ...visuals.topVariants,
    visuals.body,
    visuals.wallBody,
    visuals.oneway,
    visuals.moving,
    visuals.bulkhead,
  ];
  check(new Set(keys).size === keys.length, `${id} texture keys are all unique`);
  for (const key of keys) {
    check(key.startsWith(`${prefix}-`), `${id} key ${key} lives in the ${prefix} namespace`);
    check(textureSrc.includes(`bake(scene, '${key}'`), `${id} bakes texture ${key}`);
  }
  check(visuals.wallBody !== visuals.body, `${id} wall body is its own vertical material`);
  check(!visuals.wallBody.includes('oneway') && !visuals.wallBody.includes('moving'), `${id} wall body is a static wall tile`);
  check(visuals.oneway !== visuals.body && visuals.moving !== visuals.body, `${id} one-way/moving keys differ from solid body`);
  const glows = [visuals.solidGlow, visuals.onewayGlow, visuals.movingGlow];
  check(new Set(glows).size === 3, `${id} halo palette has three distinct glow colours`);
  for (const glow of glows) {
    check(glow !== 0x00e5ff && glow !== 0xff2e88, `${id} halo overrides legacy neon colours`);
  }
  check(textureSrc.includes(getWorldVisuals(id).bulkhead), `${id} selector room bulkhead texture is baked`);
}

check(
  WORLD_VISUALS.world1.body !== WORLD_VISUALS.world3.body &&
    WORLD_VISUALS.world1.wallBody !== WORLD_VISUALS.world3.wallBody,
  'World 1 and World 3 platform/wall textures differ',
);
const world1Keys = Object.values(WORLD_VISUALS.world1).flatMap((v) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []));
const world3Keys = Object.values(WORLD_VISUALS.world3).flatMap((v) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []));
check(world1Keys.every((key) => !world3Keys.includes(key)), 'World 1 and World 3 palettes share no texture keys');
check(
  world1Keys.every((key) => !HALL_VISUALS.topVariants.includes(key) && key !== HALL_VISUALS.bulkhead),
  'World 1 keys never collide with legacy keys',
);
check(
  world3Keys.every((key) => !HALL_VISUALS.topVariants.includes(key) && key !== HALL_VISUALS.bulkhead),
  'World 3 keys never collide with legacy keys',
);

// ---------------------------------------------------------------------------
// 4. Procedural texture generation: new art plus unchanged legacy catalog.
// ---------------------------------------------------------------------------
for (const theme of [world1.theme, world1.roomTheme, world2.theme, world3.theme, world3.roomTheme, SELECTOR_THEME]) {
  for (const layer of theme.layers) {
    check(textureSrc.includes(`bake(scene, '${layer.textureKey}'`), `background layer ${layer.textureKey} is baked`);
  }
}

for (const legacy of [
  'room-bulkhead',
  'platform',
  'platform-top-0',
  'platform-top-1',
  'platform-top-2',
  'platform-top-oneway',
  'platform-body',
  'platform-moving',
  'bg-stars',
  'bg-far',
  'bg-near',
  'bg-control-far',
  'bg-control-mid',
  'bg-control-near',
]) {
  check(
    textureSrc.includes(`bake(scene, '${legacy}'`),
    `legacy texture ${legacy} is still baked for World 2 / hall`,
  );
}
for (const shared of [
  'spikes-0',
  'spikes-wall-0',
  'checkpoint-inactive',
  'checkpoint-active-0',
  'door-closed',
  'door-open',
  'letter-orb',
  'letter-ring',
  'sign-post',
  'book',
  'moon',
  'fx-spark',
  'glow-soft',
  'ninja: drawNinja',
  'robot: drawRobot',
  'astro: drawAstro',
]) {
  check(textureSrc.includes(shared), `shared asset ${shared} is still generated untouched`);
}

// Garden art requirements.
check(textureSrc.includes('function drawGardenTop'), 'garden top platforms are procedural');
check(textureSrc.includes('function drawGardenWallBody'), 'garden walls draw their own stone body');
check(textureSrc.includes('function drawGardenOnewayTop'), 'garden one-way platform is procedural');
check(textureSrc.includes('function drawGardenMoving'), 'garden moving platform is procedural');
check(textureSrc.includes('function drawGardenBulkhead'), 'garden selector bulkhead is procedural');
check(textureSrc.includes('function drawFlower'), 'garden flowers are drawn procedurally');
check(
  textureSrc.includes('const GA_GRASS') &&
    textureSrc.includes('const GA_SOIL') &&
    textureSrc.includes('const GA_WOOD') &&
    textureSrc.includes('const GA_STONE') &&
    textureSrc.includes('const GA_MOSS') &&
    textureSrc.includes('const GA_PINK') &&
    textureSrc.includes('const GA_YELLOW'),
  'garden palette covers grass, earth, timber, stone, moss and flowers',
);
check(textureSrc.includes('function drawGardenFar') && textureSrc.includes('function drawGardenMid') && textureSrc.includes('function drawGardenNear'), 'garden parallax layers draw hills, trees, bushes and flowers');
check(
  !/pixelCircle\(g,\s*(?:0x[0-9a-fA-F]+|shade|body|hi|rock|base)\b/.test(textureSrc),
  'pixelCircle callers pass coordinates before the colour',
);

// Galaxy art requirements.
check(textureSrc.includes('function drawGalaxyTop'), 'galaxy top platforms are procedural');
check(textureSrc.includes('function drawGalaxyWallBody'), 'galaxy walls draw ribbed alloy with crystals');
check(textureSrc.includes('function drawGalaxyOnewayTop'), 'galaxy one-way platform is procedural');
check(textureSrc.includes('function drawGalaxyMoving'), 'galaxy moving platform is procedural');
check(textureSrc.includes('function drawGalaxyBulkhead'), 'galaxy selector bulkhead is procedural');
check(textureSrc.includes('function drawCrystal'), 'galaxy crystals are drawn procedurally');
check(textureSrc.includes('function rectA'), 'translucent crystal rectangles are supported');
check(
  textureSrc.includes('const GX_METAL') &&
    textureSrc.includes('const GX_RIB') &&
    textureSrc.includes('const GX_CYAN') &&
    textureSrc.includes('const GX_VIOLET') &&
    textureSrc.includes('GX_ENERGY'),
  'galaxy palette covers dark alloy, ribs, cyan/violet crystal and energy cells',
);
const galaxyOnewaySource = textureSrc.slice(
  textureSrc.indexOf('function drawGalaxyOnewayTop'),
  textureSrc.indexOf('function drawGalaxyMoving'),
);
check(galaxyOnewaySource.includes('rectA('), 'galaxy one-way crystal shelf uses translucency');
check(/rectA\([^)]*,\s*0\.[0-9]+/.test(galaxyOnewaySource), 'galaxy crystal shelf alpha is actually below 1');
check(textureSrc.includes('function drawGalaxyFar') && textureSrc.includes('function drawGalaxyMid') && textureSrc.includes('function drawGalaxyNear'), 'galaxy parallax layers draw nebula, planets, asteroids and alien silhouettes');
check(textureSrc.includes('drawAlienSpire') && textureSrc.includes('drawGalaxyAsteroid') && textureSrc.includes('drawSoftNebula'), 'galaxy layer helpers cover alien spires, asteroids and nebula clouds');
const gardenOnewaySource = textureSrc.slice(
  textureSrc.indexOf('function drawGardenOnewayTop'),
  textureSrc.indexOf('function drawGardenMoving'),
);
check(!gardenOnewaySource.includes('0, 0, 32, 32'), 'garden one-way plank does not fill the whole tile');
const galaxyOnewayBody = galaxyOnewaySource.slice(galaxyOnewaySource.indexOf('rect(g, GX_VIOLET_SHADE, 0, 13'));
check(!galaxyOnewayBody.includes('32, 32'), 'galaxy crystal shelf keeps transparent space below the slab');

// No external art/audio files were introduced.
const assetFiles = [];
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(png|jpe?g|webp|gif|mp3|ogg|wav)$/i.test(entry.name)) assetFiles.push(full);
  }
}
walk(path.join(ROOT, 'src'));
walk(path.join(ROOT, 'public'));
eq(assetFiles, [], 'no raster/audio asset files exist in src/public (art stays procedural)');

// ---------------------------------------------------------------------------
// 5. Background, LevelBuilder and SelectorScene wiring.
// ---------------------------------------------------------------------------
check(backgroundSrc.includes('theme.skyStops ?? SKY_STOPS'), 'BackgroundFactory accepts per-theme sky stops and preserves the default');
check(backgroundSrc.includes('theme.skyId ?? theme.skyColor.toString(16)'), 'per-theme sky cache key falls back to legacy skyColor');
check(backgroundSrc.includes('theme.hazeColor ?? 0x0a0620'), 'haze defaults to the legacy colour');
check(backgroundSrc.includes('theme.hazeAlpha ?? 0.28'), 'haze defaults to the legacy strength');
check(backgroundSrc.includes('theme.showSky !== false') && backgroundSrc.includes('theme.showMoon !== false'), 'showSky/showMoon defaults stay identical');
check(backgroundSrc.includes('const SKY_STOPS'), 'default night sky stops remain in BackgroundFactory');

check(levelBuilderSrc.includes('getWorldVisuals(level.worldId)'), 'LevelBuilder resolves visuals from level.worldId');
check(levelBuilderSrc.includes("p.role === 'wall'") && levelBuilderSrc.includes('visuals.wallBody'), 'LevelBuilder renders walls with the wall body tile');
const keyChoice = levelBuilderSrc.slice(
  levelBuilderSrc.indexOf('let key: string;'),
  levelBuilderSrc.indexOf('const img = group.create('),
);
check(
  keyChoice.indexOf("p.role === 'wall'") < keyChoice.indexOf('if (isTop)'),
  'walls keep the vertical body on every tile instead of borrowing the platform cap',
);
check(levelBuilderSrc.includes('visuals.topVariants') && levelBuilderSrc.includes('visuals.oneway') && levelBuilderSrc.includes('visuals.moving') && levelBuilderSrc.includes('visuals.body'), 'LevelBuilder uses every world visual tile key');
check(levelBuilderSrc.includes('visuals.onewayGlow') && levelBuilderSrc.includes('visuals.movingGlow') && levelBuilderSrc.includes('visuals.solidGlow'), 'platform halos use the world glow palette');
const platformSection = levelBuilderSrc.slice(
  levelBuilderSrc.indexOf('// Platforms'),
  levelBuilderSrc.indexOf('// Letters'),
);
check(!platformSection.includes('0x00e5ff') && !platformSection.includes('0xff2e88'), 'platform halos no longer hardcode legacy neon colours');
check(!platformSection.includes("'platform-top-0'") && !platformSection.includes("'platform-body'"), 'platform tiles no longer hardcode legacy keys');
check((levelBuilderSrc.match(/role/g) ?? []).length === 1, 'role is used only to select the wall texture (no collision effect)');

check(selectorSrc.includes('world ? world.roomTheme : SELECTOR_THEME'), 'SelectorScene picks the world room theme');
check(selectorSrc.includes('this.visuals = world ? getWorldVisuals(world.id) : HALL_VISUALS'), 'SelectorScene picks per-world visuals while keeping hall legacy');
check(selectorSrc.includes('this.visuals.bulkhead') && selectorSrc.includes('this.visuals.topVariants') && selectorSrc.includes('this.visuals.body'), 'selector room tiles come from the active palette');
check(!selectorSrc.includes("'room-bulkhead'") && !selectorSrc.includes("'platform-top-0'"), 'SelectorScene no longer hardcodes legacy room tiles');
check(!selectorSrc.includes('platform-top-1') && !selectorSrc.includes('platform-body'), 'SelectorScene floor/pedestals fully use palette keys');

check(worldsSrc.includes('roomTheme: SELECTOR_THEME'), 'World 2 selector room theme is wired to SELECTOR_THEME');
check(levelsSrc.includes('role: \'wall\''), 'level wall helpers carry the wall render role');

// ---------------------------------------------------------------------------
// 6. Level coverage: every wall in World 1/3 is marked, geometry untouched.
// ---------------------------------------------------------------------------
eq(LEVELS.length, 15, 'all 15 levels remain present');
check(world1.levelIds.length === 5 && world2.levelIds.length === 5 && world3.levelIds.length === 5, '5 levels per world');

for (const level of LEVELS) {
  const world = getWorld(level.worldId);
  check(level.theme === world.theme, `${level.id} uses its world theme`);
  check(world.levelIds.includes(level.id), `${level.id} belongs to ${level.worldId}`);
  const solids = level.platforms.filter((p) => p.kind !== 'oneway' && p.kind !== 'moving');
  for (const p of solids) {
    const geometricWall = p.y + p.h < level.worldHeightTiles;
    if (level.worldId === 'world1' || level.worldId === 'world3') {
      if (geometricWall) {
        check(p.role === 'wall', `${level.id} wall at ${p.x},${p.y} is marked role=wall`);
        eq(p.w, 1, `${level.id} wall at ${p.x},${p.y} keeps one-tile geometry`);
        check(p.h >= 2, `${level.id} wall at ${p.x},${p.y} keeps full height`);
      } else {
        check(p.role !== 'wall', `${level.id} floor at ${p.x},${p.y} is not rendered as a wall`);
      }
    }
    if (p.role === 'wall') {
      check(geometricWall, `${level.id} role=wall platform at ${p.x},${p.y} is genuinely a wall`);
      eq(p.w, 1, `${level.id} role=wall platform keeps one-tile width`);
    }
  }
}

// World 2 keeps identical output even where wall roles exist.
for (const levelId of world2.levelIds) {
  const level = LEVELS.find((l) => l.id === levelId);
  const visuals = getWorldVisuals(level.worldId);
  check(visuals.wallBody === visuals.body, `${level.id} renders any wall with the same legacy body texture`);
}

// Representative level for each world in the browser sessions exercises all
// tile roles (wall, one-way, moving and wall-mounted hazards).
for (const [id, wallCount] of [
  ['m1-apple', 2],
  ['m2-house', 2],
  ['m3-galaxy', 3],
]) {
  const level = LEVELS.find((l) => l.id === id);
  check(Boolean(level), `${id} representative level exists`);
  eq(level.platforms.filter((p) => p.role === 'wall').length, wallCount, `${id} has ${wallCount} marked walls`);
  check(level.platforms.some((p) => p.kind === 'oneway'), `${id} exercises one-way platforms`);
  check(level.platforms.some((p) => p.kind === 'moving'), `${id} exercises moving platforms`);
  check(level.hazards.some((h) => h.kind === 'wallSpikes'), `${id} exercises wall-mounted hazards`);
  check(level.hazards.some((h) => h.kind === 'spikes'), `${id} exercises floor hazards`);
}

// World 3 walls rely on their own vertical body, not the top cap.
check(
  WORLD_VISUALS.world3.wallBody === 'galaxy-wall-body' && WORLD_VISUALS.world3.wallBody !== WORLD_VISUALS.world3.topVariants[0],
  'World 3 walls draw the vertical alloy body rather than platform caps',
);
check(
  WORLD_VISUALS.world1.wallBody === 'garden-wall-body' && WORLD_VISUALS.world1.wallBody !== WORLD_VISUALS.world1.topVariants[0],
  'World 1 walls draw the vertical stone body rather than platform caps',
);
// Both worlds still keep the dedicated top cap for platform surfaces.
for (const id of ['world1', 'world3']) {
  check(WORLD_VISUALS[id].topVariants.every((key) => key.includes('platform-top')), `${id} keeps a capped top surface`);
}

// ---------------------------------------------------------------------------
// 7. Parallax polish: seamless legacy city tiles and horizon dither fade.
// ---------------------------------------------------------------------------
check(textureSrc.includes('function fadeTextureBottom'), 'TextureFactory fades horizon layer bottoms with an ordered dither');
check(
  textureSrc.includes(
    "for (const key of ['bg-garden-far', 'bg-garden-mid', 'bg-galaxy-far', 'bg-galaxy-mid', 'bg-far'])",
  ),
  'far/mid horizons receive the 40px bottom dither fade',
);
check(
  textureSrc.includes("for (const key of ['bg-garden-near', 'bg-galaxy-near', 'bg-near'])"),
  'near horizons receive the 36px bottom dither fade',
);
check(
  textureSrc.includes('[4, 34, 62], [38, 28, 84]'),
  'legacy bg-far left tower keeps a transparent tile margin (seamless horizontal wrap)',
);
check(
  textureSrc.includes('[434, 52, 60, 9.1], [490, 16, 50, 10.7]'),
  'legacy bg-far right towers stay inside the tile width (seamless horizontal wrap)',
);
check(
  textureSrc.includes('[4, 54, 46], [66, 48, 32]'),
  'legacy bg-near left roof keeps a transparent tile margin (seamless horizontal wrap)',
);
check(
  textureSrc.includes('[386, 58, 44], [448, 54, 54]'),
  'legacy bg-near right roof stays inside the tile width (seamless horizontal wrap)',
);
check(
  backgroundSrc.includes('layer.sprite.tilePositionX = Math.round(cameraScrollX * layer.factor)') &&
    backgroundSrc.includes('layer.sprite.setY(Math.round(layer.baseY - cameraScrollY * layer.factor * 0.12))'),
  'BackgroundFactory updates both horizontal tiling and vertical parallax per layer',
);

console.log(
  `PASS: ${checks} world-visual checks: per-world themes, procedural tile/background keys, wall roles, halo palettes, parallax polish and legacy World 2 / hall preservation.`,
);
