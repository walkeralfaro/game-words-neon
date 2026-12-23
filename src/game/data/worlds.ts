import type { BackgroundThemeData, WorldData, WorldId } from '../types';

const WORLD1_THEME: BackgroundThemeData = {
  skyColor: 0x74bde5,
  skyId: 'garden',
  skyStops: [
    [0.0, [92, 173, 224]],
    [0.24, [134, 202, 234]],
    [0.48, [190, 228, 224]],
    [0.64, [232, 240, 198]],
    [0.76, [249, 225, 172]],
    [0.88, [212, 228, 178]],
    [1.0, [164, 205, 165]],
  ],
  showMoon: false,
  hazeColor: 0x16382a,
  hazeAlpha: 0.14,
  layers: [
    { textureKey: 'bg-garden-far', scrollFactor: 0.06, y: 40, alpha: 1 },
    { textureKey: 'bg-garden-mid', scrollFactor: 0.22, y: 190, alpha: 1 },
    { textureKey: 'bg-garden-near', scrollFactor: 0.42, y: 310, alpha: 1 },
  ],
};

const WORLD1_ROOM_THEME: BackgroundThemeData = {
  skyColor: 0x74bde5,
  skyId: 'garden',
  skyStops: WORLD1_THEME.skyStops,
  showMoon: false,
  hazeColor: 0x16382a,
  hazeAlpha: 0.12,
  layers: [
    { textureKey: 'bg-garden-far', scrollFactor: 0.035, y: 60, alpha: 1 },
    { textureKey: 'bg-garden-mid', scrollFactor: 0.1, y: 270, alpha: 1 },
    { textureKey: 'bg-garden-near', scrollFactor: 0.18, y: 490, alpha: 1 },
  ],
};

const WORLD2_THEME: BackgroundThemeData = {
  skyColor: 0x0c1a44,
  layers: [
    { textureKey: 'bg-stars', scrollFactor: 0.06, y: 0, alpha: 0.8 },
    { textureKey: 'bg-far', scrollFactor: 0.22, y: 190, alpha: 1 },
    { textureKey: 'bg-near', scrollFactor: 0.42, y: 310, alpha: 1 },
  ],
};

const WORLD3_THEME: BackgroundThemeData = {
  skyColor: 0x080b22,
  skyId: 'galaxy',
  skyStops: [
    [0.0, [6, 9, 28]],
    [0.22, [10, 19, 46]],
    [0.42, [18, 38, 74]],
    [0.58, [40, 34, 98]],
    [0.7, [72, 46, 124]],
    [0.82, [37, 72, 112]],
    [0.93, [15, 24, 56]],
    [1.0, [7, 9, 26]],
  ],
  showMoon: false,
  hazeColor: 0x050818,
  hazeAlpha: 0.26,
  layers: [
    { textureKey: 'bg-galaxy-far', scrollFactor: 0.06, y: 24, alpha: 1 },
    { textureKey: 'bg-galaxy-mid', scrollFactor: 0.22, y: 190, alpha: 1 },
    { textureKey: 'bg-galaxy-near', scrollFactor: 0.42, y: 310, alpha: 1 },
  ],
};

const WORLD3_ROOM_THEME: BackgroundThemeData = {
  skyColor: 0x080b22,
  skyId: 'galaxy',
  skyStops: WORLD3_THEME.skyStops,
  showMoon: false,
  hazeColor: 0x050818,
  hazeAlpha: 0.22,
  layers: [
    { textureKey: 'bg-galaxy-far', scrollFactor: 0.035, y: 60, alpha: 1 },
    { textureKey: 'bg-galaxy-mid', scrollFactor: 0.1, y: 280, alpha: 1 },
    { textureKey: 'bg-galaxy-near', scrollFactor: 0.18, y: 490, alpha: 1 },
  ],
};

export const SELECTOR_THEME: BackgroundThemeData = {
  skyColor: 0x071426,
  showSky: false,
  showMoon: false,
  layers: [
    { textureKey: 'bg-control-far', scrollFactor: 0.035, y: 8, alpha: 1 },
    { textureKey: 'bg-control-mid', scrollFactor: 0.12, y: 8, alpha: 0.82 },
    { textureKey: 'bg-control-near', scrollFactor: 0.24, y: 334, alpha: 1 },
  ],
};

export const WORLDS: WorldData[] = [
  {
    id: 'world1',
    name: 'MUNDO 1',
    subtitle: 'MI JARDIN',
    unlockAfterOrder: 0,
    hallDoorX: 256,
    levelIds: ['m1-cat', 'm1-dog', 'm1-sun', 'm1-moon', 'm1-apple'],
    theme: WORLD1_THEME,
    roomTheme: WORLD1_ROOM_THEME,
  },
  {
    id: 'world2',
    name: 'MUNDO 2',
    subtitle: 'MI CIUDAD',
    unlockAfterOrder: 5,
    hallDoorX: 1248,
    levelIds: ['m2-house', 'm2-water', 'm2-friend', 'm2-school', 'm2-elephant'],
    theme: WORLD2_THEME,
    roomTheme: SELECTOR_THEME,
  },
  {
    id: 'world3',
    name: 'MUNDO 3',
    subtitle: 'GALAXIA PELIGROSA',
    unlockAfterOrder: 10,
    hallDoorX: 736,
    levelIds: ['m3-rocket', 'm3-bridge', 'm3-planet', 'm3-robot', 'm3-galaxy'],
    theme: WORLD3_THEME,
    roomTheme: WORLD3_ROOM_THEME,
  },
];

export function getWorld(id: WorldId): WorldData {
  const world = WORLDS.find((w) => w.id === id);
  if (!world) {
    throw new Error(`Unknown world id: ${id}`);
  }
  return world;
}

export function getWorldOfLevel(levelId: string): WorldData {
  const world = WORLDS.find((w) => w.levelIds.includes(levelId));
  if (!world) {
    throw new Error(`No world contains level: ${levelId}`);
  }
  return world;
}
