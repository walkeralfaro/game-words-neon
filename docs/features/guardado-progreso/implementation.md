# Guardado y progreso: implementation

**Updated:** 2026-12-18 · [Design](design.md) · [Testing](testing.md) · [Architecture](../../ARCHITECTURE.md)

## Approach
`src/game/systems/SaveStore.ts` is a small typed wrapper around `localStorage` with injectable `SaveStorage` (tests use in-memory storage). `SaveStore.load()` parses and sanitizes `wordjump.save.v1` via `parseSave()`, falling back to `defaultSave()`. Mutations (`recordLevelResult`, `selectCharacter`, `reset`) write immediately with `try/catch`. `GameScene` calls `recordLevelResult(levelId, wordId, deaths, elapsedMs)` on completion; `SelectorScene` reads unlock/stars/records for doors, pads and the book, and calls `selectCharacter` on unlocked pads. `main.ts`/`BootScene` do not read the save; each scene reloads it on create/init so transitions pick up latest data.

## Data and config
- **Schema:** `{ version: 1, unlockedLevel: 1..15, characterId: string, levels: Record<levelId, { completed: true, stars: 1..3, bestDeaths, bestTimeMs }>, learnedWords: string[] }`.
- **Star thresholds:** `starsForDeaths(deaths)`: 0 → 3; 1..3 → 2; >3 → 1 (`STAR_THRESHOLDS.twoStarMaxDeaths = 3`).
- **Unlock rules:** `CHARACTER_UNLOCK_ORDER = { ninja: 1, robot: 3, astro: 5 }`; `WorldData.unlockAfterOrder` drives world gates (World 1: 0, World 2: 5, World 3: 10). Robot requires SUN; NOVA and World 2 require APPLE; World 3 requires ELEPHANT.
- **Result:** `recordLevelResult` returns `{ stars, bestStars, improved, firstCompletion, unlockedLevelId, unlockedCharacterIds }` used by the GameScene completion overlay.
- **Sanitization:** rejects non-object/wrong version; clamps unlockedLevel 1..15 (the current `LEVELS.length`); filters known level ids; clamps stars 1..3; drops unknown learned word types; resets locked selected character to KAI; raises frontier if needed.
- **Storage failures:** get/set wrapped; session works in memory if storage is unavailable.

## History
- 2026-12-18: implemented `SaveStore` + `parseSave` + `defaultSave` + unit checks (D-018).
