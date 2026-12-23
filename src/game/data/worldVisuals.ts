import type { WorldId, WorldVisualTheme } from '../types';

/**
 * Legacy neon-city palette: shared by all World 2 levels and by the hall.
 * Wall bodies intentionally reuse the platform body so World 2 stays identical.
 */
export const HALL_VISUALS: WorldVisualTheme = {
  topVariants: ['platform-top-0', 'platform-top-1', 'platform-top-2'],
  body: 'platform-body',
  wallBody: 'platform-body',
  oneway: 'platform-top-oneway',
  moving: 'platform-moving',
  bulkhead: 'room-bulkhead',
  solidGlow: 0x00e5ff,
  onewayGlow: 0xff2e88,
  movingGlow: 0x00e5ff,
};

export const WORLD_VISUALS: Record<WorldId, WorldVisualTheme> = {
  world1: {
    topVariants: [
      'garden-platform-top-0',
      'garden-platform-top-1',
      'garden-platform-top-2',
    ],
    body: 'garden-platform-body',
    wallBody: 'garden-wall-body',
    oneway: 'garden-platform-top-oneway',
    moving: 'garden-platform-moving',
    bulkhead: 'garden-room-bulkhead',
    solidGlow: 0x9be38b,
    onewayGlow: 0xffc857,
    movingGlow: 0x7fe8e0,
  },
  world2: HALL_VISUALS,
  world3: {
    topVariants: [
      'galaxy-platform-top-0',
      'galaxy-platform-top-1',
      'galaxy-platform-top-2',
    ],
    body: 'galaxy-platform-body',
    wallBody: 'galaxy-wall-body',
    oneway: 'galaxy-platform-top-oneway',
    moving: 'galaxy-platform-moving',
    bulkhead: 'galaxy-room-bulkhead',
    solidGlow: 0x8b6cff,
    onewayGlow: 0x38e8ff,
    movingGlow: 0x62ffd0,
  },
};

export function getWorldVisuals(id: WorldId): WorldVisualTheme {
  return WORLD_VISUALS[id];
}
