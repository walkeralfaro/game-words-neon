import type { CheckpointData, HazardData, LetterData, LevelData, PlatformData, SignData, WorldId } from '../types';
import { getWorld } from './worlds.ts';

const W1 = getWorld('world1').theme;
const W2 = getWorld('world2').theme;
const W3 = getWorld('world3').theme;

const GROUND_ROW = 19;
const ground = (x: number, w: number): PlatformData => ({ x, y: GROUND_ROW, w, h: 9 });
const oneway = (x: number, y: number, w: number): PlatformData => ({ x, y, w, h: 1, kind: 'oneway' });
const solid = (x: number, y: number, w: number, h: number): PlatformData => ({ x, y, w, h });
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
const spikes = (col: number, wTiles = 2): HazardData => ({ kind: 'spikes', col, feetRow: GROUND_ROW, wTiles });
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
  worldWidthTiles: 168,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  testSpawn: { col: 121, feetRow: 19 },
  theme: W1,
  platforms: [
    ground(0, 14),
    ground(17, 15),
    ground(35, 15),
    oneway(46, 16, 3),
    ground(53, 14),
    oneway(56, 16, 3),
    ground(74, 37),
    solid(79, 8, 2, 9),
    solid(85, 8, 2, 11),
    oneway(87, 8, 6),
    // Technical annex (press T to teleport).
    ground(120, 18),
    solid(128, 7, 2, 10),
    solid(134, 7, 2, 10),
    ground(145, 20),
  ],
  // La C flota a 7 tiles del suelo sobre el tramo seguro tras el cartel de
  // doble salto: el jugador lo practica sin pozo ni pinchos debajo. 4,8 tiles
  // de subida quedan fuera de un salto simple (4,1) y dentro del doble (7,7).
  letters: [letter(0, 27, 12), letter(1, 47, 15), letter(2, 90, 7)],
  // Checkpoints antes y después de cada pincho/hueco: fallar el hueco de 7
  // tiles solo repite el propio salto, no la zona anterior.
  checkpoints: [cp(18), cp(37), cp(55), cp(65), cp(83), cp(98)],
  hazards: [spikes(43), spikes(59)],
  door: { col: 104, feetRow: 19 },
  signs: [
    sign(3, 'Corre y salta\nbusca las letras'),
    sign(23, 'Pulsa SALTO otra vez\nen el aire: doble salto'),
    sign(39, '¡Cuidado con\nel láser!'),
    sign(62, 'Hueco grande:\nsalta y doble salto'),
    sign(76, 'Salta de pared\nen pared'),
    sign(100, 'La puerta se abre al\ncompletar la palabra'),
  ],
};

const DOG_LEVEL: LevelData = {
  id: 'm1-dog',
  order: 2,
  worldId: 'world1',
  wordId: 'dog',
  worldWidthTiles: 80,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W1,
  platforms: [
    ground(0, 16),
    // Suelo continuo para aprender el salto alto antes del pozo.
    ground(16, 20),
    ground(36, 14),
    // Pozo de pared: el muro izquierdo deja dos filas libres para entrar y
    // el derecho cierra el paso; se sube saltando de pared en pared.
    solid(40, 10, 1, 7),
    solid(44, 11, 1, 9),
    oneway(24, 16, 4),
    oneway(45, 11, 5),
    oneway(51, 14, 4),
    ground(52, 28),
  ],
  letters: [letter(0, 26, 15), letter(1, 47, 10), letter(2, 58, 17)],
  checkpoints: [cp(12), cp(30), cp(37), cpAt(49, 11), cp(57)],
  hazards: [spikes(18, 2), spikes(64, 2)],
  door: { col: 72, feetRow: 19 },
  // Enseñanza en orden de uso: salto variable antes del primer pincho,
  // tótem antes del primer checkpoint (col 12) y pared antes del pozo (col 40).
  signs: [
    sign(3, 'Mantén SALTO: salto alto\nSuéltalo: salto corto'),
    sign(8, 'Toca el tótem azul:\nguarda tu avance'),
    sign(32, 'Sube el pozo saltando\nentre las paredes'),
  ],
};

const SUN_LEVEL: LevelData = {
  id: 'm1-sun',
  order: 3,
  worldId: 'world1',
  wordId: 'sun',
  worldWidthTiles: 84,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W1,
  platforms: [
    ground(0, 14),
    // Torre del sol: zigzag vertical sobre el vacío. La plataforma de la fila 8
    // está cinco tiles por encima de la anterior y la de la fila 4 cuatro más:
    // ambas obligan a usar el doble salto.
    oneway(16, 16, 4),
    oneway(22, 13, 4),
    oneway(18, 8, 6),
    oneway(14, 4, 24),
    // Descenso escalonado por el lado derecho hasta el suelo.
    oneway(38, 7, 4),
    oneway(42, 10, 4),
    oneway(46, 13, 4),
    ground(46, 38),
  ],
  // La S flota sobre el tramo inicial seguro para aprender el doble salto
  // antes de arriesgarlo sobre el vacío de la torre; la torre guarda checkpoint
  // en la plataforma intermedia (fila 13) para no repetir toda la subida.
  letters: [letter(0, 8, 12), letter(1, 21, 7), letter(2, 20, 3)],
  checkpoints: [cp(11), cpAt(23, 13), cpAt(19, 8), cpAt(30, 4), cpAt(40, 7), cp(54)],
  hazards: [spikes(58, 2), spikes(68, 2)],
  door: { col: 76, feetRow: 19 },
  signs: [
    sign(5, 'Pulsa SALTO en el aire\npara el doble salto'),
    sign(52, 'Baja por las plataformas\ny sigue la luz'),
  ],
};

const MOON_LEVEL: LevelData = {
  id: 'm1-moon',
  order: 4,
  worldId: 'world1',
  wordId: 'moon',
  worldWidthTiles: 84,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W1,
  platforms: [
    ground(0, 18),
    // Puente móvil sobre el cráter: se espera en el borde y se salta cuando
    // la plataforma pasa cerca.
    moving(20, 17, 3, 'x', 7, 2.5),
    ground(30, 16),
    // Acantilado que solo se cruza con el elevador móvil.
    solid(46, 11, 2, 8),
    moving(40, 11, 3, 'y', 5, 2.5),
    ground(48, 26),
  ],
  letters: [letter(0, 8, 17), letter(1, 36, 17), letter(2, 47, 10), letter(3, 60, 17)],
  checkpoints: [cp(15), cp(33), cpAt(46, 11), cp(50), cp(62)],
  hazards: [spikes(44, 2), spikes(66, 2)],
  door: { col: 70, feetRow: 19 },
  signs: [
    sign(3, 'Las plataformas móviles\ntambién te llevan'),
    sign(12, 'Espera la plataforma\ny salta a su lado'),
    sign(37, 'Sube con la plataforma\nhasta la cima'),
  ],
};

const APPLE_LEVEL: LevelData = {
  id: 'm1-apple',
  order: 5,
  worldId: 'world1',
  wordId: 'apple',
  worldWidthTiles: 100,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W1,
  platforms: [
    ground(0, 18),
    oneway(20, 16, 3),
    ground(24, 16),
    // Pozo 1: muro izquierdo abierto por abajo para entrar; el derecho cierra
    // el paso. La salida alta lleva al segundo puente.
    solid(34, 10, 1, 7),
    solid(38, 11, 1, 9),
    oneway(39, 11, 6),
    oneway(48, 11, 6),
    // Pozo 2 sobre una base sólida: el muro derecho tiene pinchos en la cara
    // interior para obligar a saltar desde el muro izquierdo.
    solid(54, 11, 5, 1),
    solid(54, 5, 1, 3),
    solid(58, 6, 1, 6),
    oneway(59, 6, 6),
    // Descenso escalonado sobre el vacío hasta el suelo final.
    oneway(64, 10, 4),
    oneway(68, 14, 4),
    ground(70, 30),
  ],
  letters: [
    letter(0, 5, 17),
    letter(1, 41, 10),
    letter(2, 50, 10),
    letter(3, 61, 5),
    letter(4, 80, 17),
  ],
  checkpoints: [cp(26), cpAt(43, 11), cpAt(63, 6), cp(74)],
  hazards: [
    spikes(9, 2),
    spikes(30, 2),
    spikes(84, 2),
    wallSpikes(38, 'right', 12, 3),
    wallSpikes(58, 'left', 8, 2),
  ],
  door: { col: 90, feetRow: 19 },
  signs: [
    sign(3, 'Salta los pinchos\ny busca la letra A'),
    sign(27, 'Pulsa SALTO junto a la pared\npara saltar lejos de ella'),
    signAt(52, 11, 'Cruza el puente y sube\nel segundo pozo'),
    sign(74, 'Casi lo tienes:\nbusca la última letra'),
  ],
};

const HOUSE_LEVEL: LevelData = {
  id: 'm2-house',
  order: 6,
  worldId: 'world2',
  wordId: 'house',
  worldWidthTiles: 160,
  worldHeightTiles: 28,
  spawn: { col: 2, feetRow: 19 },
  theme: W2,
  platforms: [
    ground(0, 16),
    ground(23, 20),
    ground(46, 36),
    solid(53, 8, 2, 9),
    solid(59, 8, 2, 11),
    oneway(61, 8, 6),
    ground(89, 22),
    ground(114, 42),
  ],
  letters: [letter(0, 8, 17), letter(1, 30, 17), letter(2, 64, 7), letter(3, 95, 17), letter(4, 130, 17)],
  checkpoints: [cp(25), cp(49), cp(91), cp(116)],
  hazards: [spikes(36, 2), spikes(100, 2), spikes(138, 2)],
  door: { col: 150, feetRow: 19 },
  signs: [
    sign(3, 'Doble salto y salto en pared\npara llegar mas alto'),
    sign(47, 'Sube el pozo saltando\nentre las paredes'),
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
    solid(34, 15, 1, 5),
    solid(74, 15, 1, 5),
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
    solid(34, 15, 1, 5),
    solid(65, 14, 1, 6),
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
    solid(35, 15, 1, 5),
    solid(69, 15, 1, 5),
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
    solid(37, 15, 1, 5),
    solid(71, 14, 1, 6),
    solid(105, 15, 1, 5),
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
    solid(35, 15, 1, 5),
    solid(67, 14, 1, 6),
    solid(99, 15, 1, 5),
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
