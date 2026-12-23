import type { CheckpointData, HazardData, LetterData, LevelData, PlatformData, SignData, WorldId } from '../types';
import { getWorld } from './worlds.ts';

const W1 = getWorld('world1').theme;
const W2 = getWorld('world2').theme;
const W3 = getWorld('world3').theme;

const GROUND_ROW = 19;
const WORLD_BOTTOM_ROW = 28;
const PIT_FLOOR_ROW = 21;
/** All walls share one tile so wall-jumps and silhouettes read consistently. */
const WALL_WIDTH = 1;
const ground = (x: number, w: number): PlatformData => ({ x, y: GROUND_ROW, w, h: 9 });
const oneway = (x: number, y: number, w: number): PlatformData => ({ x, y, w, h: 1, kind: 'oneway' });
const solid = (x: number, y: number, w: number, h: number): PlatformData => ({ x, y, w, h });
/** Raised terrain is anchored to the bottom of the world, never floating. */
const terrain = (x: number, topRow: number, w: number): PlatformData =>
  solid(x, topRow, w, WORLD_BOTTOM_ROW - topRow);
/** A one-tile wall whose base rests exactly on the surface at `feetRow`. */
const wall = (col: number, topRow: number, feetRow: number = GROUND_ROW): PlatformData => ({
  ...solid(col, topRow, WALL_WIDTH, feetRow - topRow),
  role: 'wall',
});
/** A one-tile wall span with an arbitrary height (marks the wall render role). */
const wallSpan = (col: number, topRow: number, height: number): PlatformData => ({
  ...solid(col, topRow, WALL_WIDTH, height),
  role: 'wall',
});
/** Floor of a spike pit, two rows below the main walkable surface. */
const pitFloor = (col: number, w: number): PlatformData =>
  solid(col, PIT_FLOOR_ROW, w, WORLD_BOTTOM_ROW - PIT_FLOOR_ROW);
const moving = (
  x: number,
  y: number,
  w: number,
  k: 'x' | 'y',
  distance: number,
  speed = 2,
): PlatformData => ({
  x,
  y,
  w,
  h: 1,
  kind: 'moving',
  moveAxis: k,
  moveDistanceTiles: distance,
  moveSpeedTilesPerSecond: speed,
});
const spikesAt = (col: number, wTiles: number, feetRow: number): HazardData => ({
  kind: 'spikes',
  col,
  feetRow,
  wTiles,
});
const spikes = (col: number, wTiles = 2): HazardData => spikesAt(col, wTiles, GROUND_ROW);
const pitSpikes = (col: number, wTiles: number): HazardData =>
  spikesAt(col, wTiles, PIT_FLOOR_ROW);
const wallSpikes = (
  wallCol: number,
  wallFace: 'left' | 'right',
  startRow: number,
  hTiles: number,
): HazardData => ({ kind: 'wallSpikes', wallCol, wallFace, startRow, hTiles });
const cp = (col: number): CheckpointData => ({ col, feetRow: GROUND_ROW });
const cpAt = (col: number, feetRow: number): CheckpointData => ({ col, feetRow });
const letter = (index: number, col: number, row: number): LetterData => ({ index, col, row });
const sign = (col: number, text: string): SignData => ({ col, feetRow: GROUND_ROW, text });
const signAt = (col: number, feetRow: number, text: string): SignData => ({ col, feetRow, text });

/**
 * Neon-night Word Jump levels (tile = 64 px, view = 22x12.375 tiles at
 * 1408x792). Fifteen data-driven levels across three worlds (docs/GDD.md):
 * World 1 teaches the word loop (CAT..APPLE), World 2 combines the moveset
 * (HOUSE..ELEPHANT), and World 3 adds longer routes and wall lasers
 * (ROCKET..GALAXY).
 */
export const CAT_LEVEL: LevelData = {
  id: 'm1-cat',
  order: 1,
  worldId: 'world1',
  wordId: 'cat',
  worldWidthTiles: 72,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 17 },
  theme: W1,
  platforms: [
    // Plano 1 «Intro & Basic Jumps»: salida elevada, escalón, dos fosos
    // (2 y 3 tiles), zona segura con tótem y escalera con pinchos hasta la meta.
    terrain(0, 17, 9),
    ground(9, 9),
    pitFloor(18, 2),
    ground(20, 5),
    pitFloor(25, 3),
    ground(28, 13),
    terrain(41, 18, 8),
    terrain(49, 17, 8),
    terrain(57, 15, 10),
  ],
  // La C exige doble salto sobre el suelo seguro de salida (4,8 tiles de
  // subida); A corona el segundo foso y T espera sobre la terraza final.
  letters: [letter(0, 14, 12), letter(1, 26, 16), letter(2, 61, 12)],
  checkpoints: [cpAt(33, 19)],
  hazards: [
    pitSpikes(18, 2),
    pitSpikes(25, 3),
    spikesAt(44, 2, 18),
    spikesAt(52, 2, 17),
  ],
  door: { col: 64, feetRow: 15 },
  signs: [
    signAt(4, 17, 'Corre y salta\nbusca las letras'),
    sign(11, 'Pulsa SALTO otra vez\nen el aire: doble salto'),
    sign(30, 'Tótem azul:\nguarda tu avance'),
    sign(36, 'Salta los escalones\nentre los pinchos'),
  ],
};

const DOG_LEVEL: LevelData = {
  id: 'm1-dog',
  order: 2,
  worldId: 'world1',
  wordId: 'dog',
  worldWidthTiles: 74,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W1,
  platforms: [
    // Variante del plano 1: dos fosos de 2 y 3 tiles, escalones con pinchos
    // y un último salto de 3 tiles hasta la terraza de meta.
    ground(0, 14),
    pitFloor(14, 2),
    ground(16, 8),
    pitFloor(24, 3),
    ground(27, 16),
    terrain(43, 18, 7),
    terrain(50, 17, 7),
    pitFloor(57, 3),
    terrain(60, 17, 11),
  ],
  letters: [letter(0, 19, 16), letter(1, 58, 13), letter(2, 64, 14)],
  checkpoints: [cpAt(31, 19), cpAt(53, 17)],
  hazards: [
    pitSpikes(14, 2),
    pitSpikes(24, 3),
    spikesAt(45, 2, 18),
    pitSpikes(57, 3),
  ],
  door: { col: 67, feetRow: 17 },
  // Enseñanza en orden de uso: salto variable antes del primer pincho y
  // tótem antes del primer checkpoint.
  signs: [
    sign(4, 'Mantén SALTO: salto alto\nSuéltalo: salto corto'),
    sign(8, 'Toca el tótem azul:\nguarda tu avance'),
    sign(39, 'Sube los escalones\ny salta el foso'),
  ],
};

const SUN_LEVEL: LevelData = {
  id: 'm1-sun',
  order: 3,
  worldId: 'world1',
  wordId: 'sun',
  worldWidthTiles: 78,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W1,
  platforms: [
    // Plano 2 «Wall-Jump Chimneys»: foso, chimenea de paredes de 1 tile
    // (muro bajo de entrada y muro alto), salida a una plataforma con tótem,
    // descenso por plataformas flotantes y tramo final de pinchos + muro.
    ground(0, 12),
    pitFloor(12, 3),
    ground(15, 17),
    wall(27, 16, 19),
    wall(31, 10, 19),
    oneway(22, 11, 7),
    oneway(34, 11, 4),
    oneway(39, 14, 4),
    ground(32, 18),
    pitFloor(50, 3),
    ground(53, 8),
    wall(60, 14, 19),
    pitFloor(61, 3),
    terrain(64, 15, 12),
  ],
  // La S se practica con doble salto sobre el suelo inicial; U flota dentro
  // de la chimenea y N espera en la isla previa al muro final.
  letters: [letter(0, 8, 12), letter(1, 29, 12), letter(2, 58, 17)],
  checkpoints: [cpAt(25, 11), cpAt(56, 19)],
  hazards: [
    pitSpikes(12, 3),
    wallSpikes(31, 'right', 14, 2),
    pitSpikes(50, 3),
    pitSpikes(61, 3),
  ],
  door: { col: 70, feetRow: 15 },
  signs: [
    sign(4, 'Pulsa SALTO en el aire\npara el doble salto'),
    sign(17, 'Sube la chimenea\nsaltando en las paredes'),
    sign(34, 'Baja por las plataformas\ny sigue la luz'),
  ],
};

const MOON_LEVEL: LevelData = {
  id: 'm1-moon',
  order: 4,
  worldId: 'world1',
  wordId: 'moon',
  worldWidthTiles: 88,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W1,
  platforms: [
    // Variante del plano 2 con puente móvil sobre un cráter de pinchos,
    // chimenea de paredes de 1 tile y descenso por plataformas flotantes.
    ground(0, 14),
    pitFloor(14, 2),
    ground(16, 8),
    pitFloor(24, 9),
    moving(24, 17, 3, 'x', 6, 2.2),
    ground(33, 19),
    wall(47, 16, 19),
    wall(51, 10, 19),
    oneway(42, 11, 7),
    oneway(53, 11, 4),
    oneway(58, 14, 4),
    ground(58, 26),
  ],
  letters: [letter(0, 8, 17), letter(1, 20, 17), letter(2, 49, 13), letter(3, 65, 17)],
  checkpoints: [cpAt(37, 19), cpAt(62, 19)],
  hazards: [
    pitSpikes(14, 2),
    pitSpikes(25, 8),
    spikes(70, 2),
  ],
  door: { col: 79, feetRow: 19 },
  signs: [
    sign(3, 'Las plataformas móviles\ntambién te llevan'),
    sign(18, 'Espera la plataforma\ny salta a su lado'),
    sign(41, 'Sube la chimenea\nsaltando en las paredes'),
    sign(62, 'Salta los pinchos\ny busca la puerta'),
  ],
};

const APPLE_LEVEL: LevelData = {
  id: 'm1-apple',
  order: 5,
  worldId: 'world1',
  wordId: 'apple',
  worldWidthTiles: 108,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 17 },
  theme: W1,
  platforms: [
    // Plano 3 «Momentum & Rotating Saws»: campo de pinchos con plataformas
    // flotantes, pilar central de wall-kick (muro de 1 tile sobre base),
    // plataforma móvil de timing y muro final hacia la meta elevada.
    terrain(0, 17, 8),
    ground(8, 10),
    pitFloor(18, 10),
    oneway(19, 17, 3),
    oneway(23, 15, 3),
    ground(28, 16),
    pitFloor(44, 5),
    terrain(49, 17, 3),
    wall(50, 13, 17),
    pitFloor(52, 4),
    oneway(45, 16, 3),
    oneway(52, 16, 3),
    ground(56, 14),
    pitFloor(70, 12),
    oneway(71, 17, 3),
    moving(74, 16, 3, 'x', 4, 2.2),
    terrain(82, 17, 8),
    wall(89, 13, 17),
    pitFloor(90, 3),
    terrain(93, 14, 13),
  ],
  letters: [
    letter(0, 5, 14),
    letter(1, 24, 13),
    letter(2, 50, 11),
    letter(3, 77, 13),
    letter(4, 98, 12),
  ],
  checkpoints: [cpAt(31, 19), cpAt(59, 19), cpAt(85, 17)],
  hazards: [
    pitSpikes(18, 10),
    pitSpikes(44, 5),
    pitSpikes(52, 4),
    pitSpikes(70, 12),
    wallSpikes(89, 'right', 14, 2),
    pitSpikes(90, 3),
  ],
  door: { col: 102, feetRow: 14 },
  signs: [
    signAt(3, 17, 'Salta los pinchos\ny busca las letras'),
    sign(11, 'Salta en la pared\npara impulsarte'),
    sign(42, 'El pilar es tu impulso:\nsalta en su pared'),
    sign(64, 'Plataforma móvil:\nespera y salta'),
    signAt(83, 17, 'Casi lo tienes:\nsalta a la meta'),
  ],
};

const HOUSE_LEVEL: LevelData = {
  id: 'm2-house',
  order: 6,
  worldId: 'world2',
  wordId: 'house',
  worldWidthTiles: 140,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W2,
  platforms: [
    // Versión larga del plano 3: dos fosos iniciales, pilar de wall-kick,
    // campo de pinchos con plataforma móvil y muro final a la meta elevada.
    ground(0, 16),
    pitFloor(16, 3),
    ground(19, 8),
    pitFloor(27, 3),
    ground(30, 18),
    pitFloor(48, 5),
    terrain(53, 17, 3),
    wall(54, 13, 17),
    pitFloor(56, 6),
    oneway(49, 16, 3),
    oneway(56, 15, 3),
    oneway(60, 16, 3),
    ground(63, 16),
    pitFloor(79, 16),
    oneway(80, 17, 3),
    moving(84, 16, 3, 'x', 5, 2.4),
    oneway(92, 15, 3),
    ground(95, 24),
    wall(118, 14, 19),
    pitFloor(119, 3),
    terrain(122, 15, 16),
  ],
  letters: [
    letter(0, 8, 17),
    letter(1, 22, 17),
    letter(2, 54, 11),
    letter(3, 93, 13),
    letter(4, 130, 12),
  ],
  checkpoints: [cpAt(34, 19), cpAt(67, 19), cpAt(111, 19)],
  hazards: [
    pitSpikes(16, 3),
    pitSpikes(27, 3),
    pitSpikes(48, 5),
    pitSpikes(56, 6),
    pitSpikes(79, 16),
    spikesAt(105, 2, 19),
    wallSpikes(118, 'right', 15, 2),
    pitSpikes(119, 3),
  ],
  door: { col: 132, feetRow: 15 },
  signs: [
    sign(3, 'Doble salto y salto en pared\npara llegar mas alto'),
    sign(13, 'Los fosos tienen pinchos:\nsalta con impulso'),
    sign(37, 'El pilar es tu trampolín:\nsalta en su pared'),
    sign(70, 'Plataforma móvil:\nespera y salta'),
    sign(100, 'Salta los pinchos\ny sube a la meta'),
  ],
};

const WATER_LEVEL: LevelData = {
  id: 'm2-water',
  order: 7,
  worldId: 'world2',
  wordId: 'water',
  worldWidthTiles: 155,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W2,
  platforms: [
    ground(0, 14),
    ground(21, 16),
    moving(28, 14, 2, 'y', 4, 2),
    ground(40, 24),
    ground(71, 24),
    ground(98, 50),
  ],
  letters: [letter(0, 8, 17), letter(1, 30, 13), letter(2, 46, 17), letter(3, 57, 17), letter(4, 110, 17)],
  checkpoints: [cp(23), cp(42), cp(73), cp(100)],
  hazards: [spikes(49, 2), spikes(86, 2), spikes(120, 2)],
  door: { col: 142, feetRow: 19 },
  signs: [
    sign(3, 'La plataforma vertical\nsube y baja'),
    sign(43, 'Salta alto para\nla letra A'),
  ],
};

const FRIEND_LEVEL: LevelData = {
  id: 'm2-friend',
  order: 8,
  worldId: 'world2',
  wordId: 'friend',
  worldWidthTiles: 165,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W2,
  platforms: [
    ground(0, 18),
    ground(21, 22),
    ground(50, 24),
    oneway(52, 16, 4),
    ground(77, 26),
    oneway(84, 16, 5),
    ground(110, 50),
  ],
  letters: [
    letter(0, 7, 17),
    letter(1, 25, 17),
    letter(2, 53, 15),
    letter(3, 58, 17),
    letter(4, 86, 15),
    letter(5, 120, 17),
  ],
  checkpoints: [cp(23), cp(50), cp(79), cp(112)],
  hazards: [spikes(31, 2), spikes(66, 2), spikes(96, 2), spikes(140, 2)],
  door: { col: 154, feetRow: 19 },
  signs: [
    sign(3, 'Explora rutas distintas\npara encontrar las letras'),
    sign(57, 'Hueco de 7: doble salto'),
  ],
};

const SCHOOL_LEVEL: LevelData = {
  id: 'm2-school',
  order: 9,
  worldId: 'world2',
  wordId: 'school',
  worldWidthTiles: 190,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W2,
  platforms: [
    ground(0, 14),
    ground(17, 18),
    ground(42, 30),
    solid(49, 8, 2, 9),
    solid(55, 8, 2, 11),
    oneway(57, 8, 6),
    ground(79, 24),
    ground(106, 26),
    ground(139, 48),
  ],
  letters: [
    letter(0, 6, 17),
    letter(1, 32, 17),
    letter(2, 60, 7),
    letter(3, 88, 17),
    letter(4, 118, 17),
    letter(5, 160, 17),
  ],
  checkpoints: [cp(18), cp(45), cp(81), cp(108), cp(142)],
  hazards: [spikes(24, 2), spikes(95, 2), spikes(122, 2), spikes(166, 2)],
  door: { col: 180, feetRow: 19 },
  signs: [
    sign(3, 'Nivel largo: combina\ntodos los saltos'),
    sign(46, 'Sube el pozo\ny sigue adelante'),
  ],
};

const ELEPHANT_LEVEL: LevelData = {
  id: 'm2-elephant',
  order: 10,
  worldId: 'world2',
  wordId: 'elephant',
  worldWidthTiles: 210,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W2,
  platforms: [
    ground(0, 14),
    ground(17, 18),
    ground(42, 32),
    solid(49, 8, 2, 9),
    solid(55, 8, 2, 11),
    oneway(57, 8, 6),
    ground(77, 24),
    moving(101, 17, 2, 'x', 5, 2.5),
    ground(108, 22),
    ground(133, 26),
    moving(146, 15, 2, 'y', 4, 2),
    ground(166, 38),
  ],
  letters: [
    letter(0, 6, 17),
    letter(1, 32, 17),
    letter(2, 60, 7),
    letter(3, 84, 17),
    letter(4, 114, 17),
    letter(5, 142, 17),
    letter(6, 176, 17),
    letter(7, 188, 17),
  ],
  checkpoints: [cp(18), cp(45), cp(79), cp(110), cp(135)],
  hazards: [spikes(24, 2), spikes(92, 2), spikes(120, 2), spikes(150, 2), spikes(182, 2)],
  door: { col: 198, feetRow: 19 },
  signs: [
    sign(3, '¡Nivel final!\n8 letras te esperan'),
    sign(133, 'Casi lo tienes:\n¡sigue adelante!'),
  ],
};

const ROCKET_LEVEL: LevelData = {
  id: 'm3-rocket',
  order: 11,
  worldId: 'world3',
  wordId: 'rocket',
  worldWidthTiles: 152,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W3,
  platforms: [
    ground(0, 16),
    ground(21, 12),
    ground(39, 12),
    ground(57, 13),
    ground(77, 13),
    ground(97, 55),
    wallSpan(34, 15, 5),
    wallSpan(74, 15, 5),
    oneway(44, 15, 4),
  ],
  letters: [
    letter(0, 7, 17),
    letter(1, 24, 17),
    letter(2, 42, 17),
    letter(3, 61, 17),
    letter(4, 80, 17),
    letter(5, 113, 17),
  ],
  checkpoints: [cp(22), cp(40), cp(58), cp(78), cp(98)],
  hazards: [
    spikes(28),
    spikes(46),
    spikes(63),
    spikes(83),
    wallSpikes(34, 'right', 17, 2),
    wallSpikes(74, 'left', 17, 2),
  ],
  door: { col: 143, feetRow: 19 },
  signs: [
    sign(3, 'UNIT-7: carga al 100 %\ny apunta hacia delante'),
    sign(34, 'Primer muro: despega\ncon el propulsor cargado'),
    sign(96, 'Buen trabajo:\nlas rutas ya son mas largas'),
  ],
};

const BRIDGE_LEVEL: LevelData = {
  id: 'm3-bridge',
  order: 12,
  worldId: 'world3',
  wordId: 'bridge',
  worldWidthTiles: 150,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W3,
  platforms: [
    ground(0, 15),
    ground(20, 10),
    moving(31, 16, 2, 'y', 3, 1.8),
    ground(36, 10),
    ground(52, 10),
    ground(68, 10),
    ground(84, 63),
    wallSpan(34, 15, 5),
    wallSpan(65, 14, 6),
    oneway(45, 15, 4),
    oneway(76, 15, 4),
  ],
  letters: [
    letter(0, 5, 17),
    letter(1, 24, 17),
    letter(2, 39, 17),
    letter(3, 55, 17),
    letter(4, 72, 17),
    letter(5, 111, 17),
  ],
  checkpoints: [cp(21), cp(37), cp(53), cp(69), cp(85)],
  hazards: [
    spikes(27),
    spikes(43),
    spikes(59),
    spikes(75),
    spikes(101),
    wallSpikes(34, 'right', 17, 2),
    wallSpikes(65, 'left', 17, 3),
  ],
  door: { col: 141, feetRow: 19 },
  signs: [
    sign(3, 'Islas estrechas:\nprepara cada lanzamiento'),
    sign(49, 'Las paredes tambien\npueden tener pinchos'),
    sign(84, 'Un puente movil ayuda,\npero no es obligatorio'),
  ],
};

const PLANET_LEVEL: LevelData = {
  id: 'm3-planet',
  order: 13,
  worldId: 'world3',
  wordId: 'planet',
  worldWidthTiles: 152,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W3,
  platforms: [
    ground(0, 15),
    ground(21, 11),
    ground(38, 11),
    ground(55, 11),
    ground(72, 11),
    ground(89, 60),
    wallSpan(35, 15, 5),
    wallSpan(69, 15, 5),
    oneway(29, 15, 4),
    oneway(48, 14, 4),
    oneway(82, 15, 4),
    moving(64, 15, 2, 'y', 3, 2.2),
  ],
  letters: [
    letter(0, 6, 17),
    letter(1, 24, 17),
    letter(2, 41, 17),
    letter(3, 58, 17),
    letter(4, 75, 17),
    letter(5, 113, 17),
  ],
  checkpoints: [cp(22), cp(39), cp(56), cp(73), cp(90)],
  hazards: [
    spikes(27),
    spikes(44),
    spikes(61),
    spikes(78),
    spikes(103),
    wallSpikes(35, 'left', 17, 2),
    wallSpikes(69, 'right', 17, 2),
  ],
  door: { col: 143, feetRow: 19 },
  signs: [
    sign(3, 'Combina altura y distancia\npara encontrar PLANET'),
    sign(54, 'No todas las letras\nestan en el suelo'),
    sign(89, 'Descansa en el checkpoint\nantes del siguiente salto'),
  ],
};

const ROBOT_LEVEL: LevelData = {
  id: 'm3-robot',
  order: 14,
  worldId: 'world3',
  wordId: 'robot',
  worldWidthTiles: 152,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W3,
  platforms: [
    ground(0, 16),
    ground(22, 11),
    ground(39, 11),
    ground(56, 11),
    ground(73, 11),
    ground(90, 11),
    ground(107, 38),
    wallSpan(37, 15, 5),
    wallSpan(71, 14, 6),
    wallSpan(105, 15, 5),
    moving(33, 16, 2, 'x', 3, 2.8),
    moving(87, 16, 2, 'y', 3, 2.2),
    oneway(48, 15, 4),
    oneway(99, 15, 4),
  ],
  letters: [
    letter(0, 6, 17),
    letter(1, 24, 17),
    letter(2, 49, 17),
    letter(3, 76, 17),
    letter(4, 119, 17),
  ],
  checkpoints: [cp(23), cp(40), cp(57), cp(74), cp(91), cp(108)],
  hazards: [
    spikes(28),
    spikes(44),
    spikes(61),
    spikes(78),
    spikes(96),
    spikes(128),
    wallSpikes(37, 'right', 17, 2),
    wallSpikes(71, 'left', 17, 3),
    wallSpikes(105, 'right', 17, 2),
  ],
  door: { col: 143, feetRow: 19 },
  signs: [
    sign(3, 'Dosifica la carga:\nno todos los saltos son iguales'),
    sign(55, 'Pinchos abajo y al lado:\nusa las zonas seguras'),
    sign(107, 'Ultimo tramo:\nencadena saltos cargados'),
  ],
};

const GALAXY_LEVEL: LevelData = {
  id: 'm3-galaxy',
  order: 15,
  worldId: 'world3',
  wordId: 'galaxy',
  worldWidthTiles: 160,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W3,
  platforms: [
    ground(0, 15),
    ground(21, 11),
    ground(37, 10),
    ground(53, 10),
    ground(69, 10),
    ground(85, 10),
    ground(101, 59),
    wallSpan(35, 15, 5),
    wallSpan(67, 14, 6),
    wallSpan(99, 15, 5),
    moving(49, 16, 2, 'x', 3, 3.2),
    moving(81, 16, 2, 'y', 3, 2.5),
    oneway(44, 15, 4),
    oneway(92, 15, 4),
  ],
  letters: [
    letter(0, 5, 17),
    letter(1, 24, 17),
    letter(2, 41, 17),
    letter(3, 58, 17),
    letter(4, 75, 17),
    letter(5, 119, 17),
  ],
  checkpoints: [cp(22), cp(38), cp(54), cp(70), cp(86), cp(102)],
  hazards: [
    spikes(26),
    spikes(42),
    spikes(58),
    spikes(74),
    spikes(90),
    spikes(115),
    spikes(132),
    wallSpikes(35, 'left', 17, 2),
    wallSpikes(67, 'right', 17, 3),
    wallSpikes(99, 'left', 17, 2),
  ],
  door: { col: 151, feetRow: 19 },
  signs: [
    sign(3, 'Reto final: domina\nel impulso de UNIT-7'),
    sign(53, 'Checkpoint activado:\ncruza el corredor laser'),
    sign(101, 'Ultima isla:\n¡encuentra GALAXY y escapa!'),
  ],
};

export const LEVELS: LevelData[] = [
  CAT_LEVEL,
  DOG_LEVEL,
  SUN_LEVEL,
  MOON_LEVEL,
  APPLE_LEVEL,
  HOUSE_LEVEL,
  WATER_LEVEL,
  FRIEND_LEVEL,
  SCHOOL_LEVEL,
  ELEPHANT_LEVEL,
  ROCKET_LEVEL,
  BRIDGE_LEVEL,
  PLANET_LEVEL,
  ROBOT_LEVEL,
  GALAXY_LEVEL,
];

export function getLevel(id: string): LevelData {
  const level = LEVELS.find((l) => l.id === id);
  if (!level) {
    throw new Error(`Unknown level id: ${id}`);
  }
  return level;
}

export function getLevelsByWorld(worldId: WorldId): LevelData[] {
  return LEVELS.filter((l) => l.worldId === worldId).sort((a, b) => a.order - b.order);
}

export type { WorldId };
