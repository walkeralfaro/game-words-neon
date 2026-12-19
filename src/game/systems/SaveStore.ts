import { LEVELS, getLevel } from '../data/levels.ts';
import { getWorld, getWorldOfLevel } from '../data/worlds.ts';
import type { WorldId } from '../types';

export const SAVE_KEY = 'wordjump.save.v1';
export const SAVE_VERSION = 1;

/** Character unlock milestones (completed level order). */
export const CHARACTER_UNLOCK_ORDER: Record<string, number> = {
  ninja: 1,
  robot: 3, // SUN
  astro: 5, // APPLE (also opens World 2)
};

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface LevelRecord {
  completed: boolean;
  stars: number;
  bestDeaths: number;
  bestTimeMs: number;
}

export interface SaveData {
  version: number;
  unlockedLevel: number;
  characterId: string;
  levels: Record<string, LevelRecord>;
  learnedWords: string[];
}

export interface LevelResult {
  stars: number;
  bestStars: number;
  improved: boolean;
  firstCompletion: boolean;
  unlockedLevelId: string | null;
  unlockedCharacterIds: string[];
}

export interface StarThresholds {
  twoStarMaxDeaths: number;
}

export const STAR_THRESHOLDS: StarThresholds = { twoStarMaxDeaths: 3 };

export function starsForDeaths(deaths: number): number {
  if (deaths === 0) {
    return 3;
  }
  return deaths <= STAR_THRESHOLDS.twoStarMaxDeaths ? 2 : 1;
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    unlockedLevel: 1,
    characterId: 'ninja',
    levels: {},
    learnedWords: [],
  };
}

const safeStorage: SaveStorage = {
  getItem(key: string): string | null {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // Private mode / storage disabled: progress still works in-session.
    }
  },
};

function knownLevelIds(): Set<string> {
  return new Set(LEVELS.map((level) => level.id));
}

function sanitizeRecord(raw: unknown): LevelRecord | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const r = raw as Partial<LevelRecord>;
  const stars = Number.isFinite(r.stars) ? Math.max(1, Math.min(3, Math.floor(r.stars as number))) : 1;
  return {
    completed: true,
    stars,
    bestDeaths: Number.isFinite(r.bestDeaths) ? Math.max(0, Math.floor(r.bestDeaths as number)) : 0,
    bestTimeMs: Number.isFinite(r.bestTimeMs) ? Math.max(0, Math.floor(r.bestTimeMs as number)) : 0,
  };
}

/** Parses untrusted localStorage JSON into a valid v1 save (no throw). */
export function parseSave(raw: string | null): SaveData {
  if (!raw) {
    return defaultSave();
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SaveData> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== SAVE_VERSION) {
      return defaultSave();
    }
    const data = defaultSave();
    if (Number.isFinite(parsed.unlockedLevel)) {
      data.unlockedLevel = Math.max(1, Math.min(LEVELS.length, Math.floor(parsed.unlockedLevel as number)));
    }
    if (typeof parsed.characterId === 'string' && CHARACTER_UNLOCK_ORDER[parsed.characterId] !== undefined) {
      data.characterId = parsed.characterId;
    }
    if (Array.isArray(parsed.learnedWords)) {
      data.learnedWords = parsed.learnedWords.filter((w): w is string => typeof w === 'string');
    }
    const known = knownLevelIds();
    if (parsed.levels && typeof parsed.levels === 'object') {
      for (const [id, value] of Object.entries(parsed.levels)) {
        if (!known.has(id)) {
          continue;
        }
        const rec = sanitizeRecord(value);
        if (rec) {
          data.levels[id] = rec;
        }
      }
    }
    // Consistency: completing a level can only raise the unlocked frontier,
    // and the selected character must be unlocked (fallback to KAI).
    for (const level of LEVELS) {
      if (data.levels[level.id]?.completed && level.order === data.unlockedLevel && data.unlockedLevel < LEVELS.length) {
        data.unlockedLevel = level.order + 1;
      }
    }
    if (!isCharacterUnlockedIn(data, data.characterId)) {
      data.characterId = 'ninja';
    }
    return data;
  } catch {
    return defaultSave();
  }
}

function levelOrder(levelId: string): number | null {
  try {
    return getLevel(levelId).order;
  } catch {
    return null;
  }
}

function isCharacterUnlockedIn(data: SaveData, characterId: string): boolean {
  const threshold = CHARACTER_UNLOCK_ORDER[characterId];
  if (threshold === undefined) {
    return false;
  }
  if (threshold <= 1) {
    return true;
  }
  const level = LEVELS.find((l) => l.order === threshold);
  return Boolean(level && data.levels[level.id]?.completed);
}

function levelAtOrder(order: number): string | null {
  return LEVELS.find((l) => l.order === order)?.id ?? null;
}

export class SaveStore {
  private data: SaveData;
  private readonly storage: SaveStorage;

  constructor(storage: SaveStorage = safeStorage) {
    this.storage = storage;
    this.data = parseSave(this.storage.getItem(SAVE_KEY));
  }

  static load(storage: SaveStorage = safeStorage): SaveStore {
    return new SaveStore(storage);
  }

  get snapshot(): SaveData {
    return this.data;
  }

  save(): void {
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Storage disabled: in-memory state remains valid for this session.
    }
  }

  reset(): void {
    this.data = defaultSave();
    this.save();
  }

  isLevelUnlocked(levelId: string): boolean {
    const order = levelOrder(levelId);
    if (order === null) {
      return false;
    }
    return Boolean(this.data.levels[levelId]?.completed) || order <= this.data.unlockedLevel;
  }

  isWorldUnlocked(worldId: WorldId): boolean {
    return this.data.unlockedLevel > getWorld(worldId).unlockAfterOrder;
  }

  isCharacterUnlocked(characterId: string): boolean {
    return isCharacterUnlockedIn(this.data, characterId);
  }

  levelRecord(levelId: string): LevelRecord | null {
    return this.data.levels[levelId] ?? null;
  }

  starsFor(levelId: string): number {
    return this.data.levels[levelId]?.stars ?? 0;
  }

  get selectedCharacterId(): string {
    return this.data.characterId;
  }

  selectCharacter(characterId: string): boolean {
    if (!this.isCharacterUnlocked(characterId)) {
      return false;
    }
    this.data.characterId = characterId;
    this.save();
    return true;
  }

  learnedWords(): string[] {
    return [...this.data.learnedWords];
  }

  completedCount(): number {
    return Object.values(this.data.levels).filter((r) => r.completed).length;
  }

  /** Records a completed level, stars (1/2/3 by deaths), unlocks and learned word. */
  recordLevelResult(levelId: string, wordId: string, deaths: number, timeMs: number): LevelResult {
    const level = getLevel(levelId);
    const safeDeaths = Math.max(0, Math.floor(deaths));
    const safeTime = Math.max(0, Math.floor(timeMs));
    const stars = starsForDeaths(safeDeaths);
    const beforeCharacters = new Set(
      Object.keys(CHARACTER_UNLOCK_ORDER).filter((id) => this.isCharacterUnlocked(id)),
    );
    const beforeUnlocked = this.data.unlockedLevel;
    const prev = this.data.levels[levelId];
    const firstCompletion = !prev?.completed;
    const bestStars = Math.max(prev?.stars ?? 0, stars);
    const improved = firstCompletion || stars > (prev?.stars ?? 0);

    this.data.levels[levelId] = {
      completed: true,
      stars: bestStars,
      bestDeaths: prev ? Math.min(prev.bestDeaths, safeDeaths) : safeDeaths,
      bestTimeMs: prev && prev.bestTimeMs > 0 ? Math.min(prev.bestTimeMs, safeTime) : safeTime,
    };
    if (!this.data.learnedWords.includes(wordId)) {
      this.data.learnedWords.push(wordId);
    }
    if (level.order === beforeUnlocked && beforeUnlocked < LEVELS.length) {
      this.data.unlockedLevel = beforeUnlocked + 1;
    }
    // Replaying an earlier level never lowers the frontier; guard in case of
    // partial/imported saves.
    this.data.unlockedLevel = Math.max(this.data.unlockedLevel, 1);

    const unlockedCharacterIds = Object.keys(CHARACTER_UNLOCK_ORDER).filter(
      (id) => !beforeCharacters.has(id) && this.isCharacterUnlocked(id),
    );
    const unlockedLevelId =
      this.data.unlockedLevel > beforeUnlocked ? levelAtOrder(this.data.unlockedLevel) : null;

    this.save();
    return { stars, bestStars, improved, firstCompletion, unlockedLevelId, unlockedCharacterIds };
  }

  /** World of a level (used by UI callers/tests). */
  worldOfLevel(levelId: string): WorldId {
    return getWorldOfLevel(levelId).id;
  }
}
