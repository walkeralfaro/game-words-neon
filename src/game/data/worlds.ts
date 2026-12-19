import type { BackgroundThemeData, WorldData, WorldId } from '../types';

const WORLD1_THEME: BackgroundThemeData = {
  skyColor: 0x1f1152,
  layers: [
    { textureKey: 'bg-stars', scrollFactor: 0.06, y: 0, alpha: 0.85 },
    { textureKey: 'bg-far', scrollFactor: 0.22, y: 190, alpha: 1 },
    { textureKey: 'bg-near', scrollFactor: 0.42, y: 310, alpha: 1 },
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
  skyColor: 0x08112f,
  layers: [
    { textureKey: 'bg-stars', scrollFactor: 0.06, y: 0, alpha: 0.88 },
    { textureKey: 'bg-far', scrollFactor: 0.22, y: 190, alpha: 1 },
    { textureKey: 'bg-near', scrollFactor: 0.42, y: 310, alpha: 1 },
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
  },
  {
    id: 'world2',
    name: 'MUNDO 2',
    subtitle: 'MI CIUDAD',
    unlockAfterOrder: 5,
    hallDoorX: 1248,
    levelIds: ['m2-house', 'm2-water', 'm2-friend', 'm2-school', 'm2-elephant'],
    theme: WORLD2_THEME,
  },
  {
    id: 'world3',
    name: 'MUNDO 3',
    subtitle: 'GALAXIA PELIGROSA',
    unlockAfterOrder: 10,
    hallDoorX: 736,
    levelIds: ['m3-rocket', 'm3-bridge', 'm3-planet', 'm3-robot', 'm3-galaxy'],
    theme: WORLD3_THEME,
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
