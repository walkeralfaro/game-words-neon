# Selector de puertas: implementation

**Updated:** 2026-12-22 · [Design](design.md) · [Testing](testing.md) · [Architecture](../../ARCHITECTURE.md)

## Approach
`SelectorScene` (`src/game/scenes/SelectorScene.ts`, scene key `'Selector'`) handles both the hall (`room: 'hall'`) and each world room (`room: 'world', worldId`) with one walkable room template: 22-tile tile floor at row 11 (y=704), fixed camera at 1408×792, the shared `Player` (no hazards/death), `CombinedInput`, `TouchControls` (no pause button), `GameAudio` (base music intensity 0) and `RoomHud`. A continuous ceiling and side bulkheads close the room so the Player cannot leave the playable area. The Salón and World 2 room share the procedural robot-control-room spaceship parallax (`SELECTOR_THEME`, `HALL_VISUALS`): far/mid/near layers show space through viewports, hull supports and varied technical furniture. World 1 and World 3 rooms use their world's `roomTheme` (garden or galaxy parallax with the same sky stops and own haze) and `getWorldVisuals(world.id)` for floor, pedestals and room bulkhead tiles. Layers shift at separate rates relative to the Player's displacement. Character pedestals are decorative `Image`s, not Arcade static bodies. Content is data-driven from `WORLDS` and `LEVELS`; `SaveStore.load()` reads progress in `create()`. AABBs are proximity zones only: `updateInteraction()` finds the closest overlapping target and asks `RoomHud` to show a large pulsing neon card in the screen center. A fresh jump press confirms the action; that press is consumed so it cannot also make the Player jump. `TouchControls.setActionLabel()` changes the tactile jump button to `ENTRAR`, `ELEGIR`, `LEER`, or `SALIR`. Character prompts ask for confirmation; walking away cancels. Door transitions fade out 170 ms and start the target scene at 180 ms; locked doors tween ±4 px and play `sfx-door-locked` + message only after confirmation.

## Code map
| File / module | Role in this feature |
|---|---|
| `src/game/scenes/SelectorScene.ts` | Hall/world room builds, solid floor/walls/ceiling + decorative non-colliding pedestals, proximity interaction focus/prompts, doors, confirmed character pads (`player.setCharacter`), confirmed book TTS cycle, transitions, debug `render_game_to_text` |
| `src/game/data/worlds.ts` | `WORLDS` (names, levelIds, level `theme`, selector `roomTheme`), `SELECTOR_THEME`, `getWorld`, `getWorldOfLevel` |
| `src/game/data/worldVisuals.ts` | Per-world room/provider tile keys and glow palette (`getWorldVisuals`); Salón/Mundo 2 keep `HALL_VISUALS` |
| `src/game/data/levels.ts` | 15 levels ordered 1..15 across 3 worlds, with platforms, letters, checkpoints, floor/wall spikes, doors and signs |
| `src/game/systems/SaveStore.ts` | Load/save/sanitize progress; unlock rules; records results; selects characters; learned words |
| `src/game/systems/RoomHud.ts` | Title/subtitle, info line (`KAI ★0/30 N0/10`), sound badge, pulsing central neon action card, fading feedback message |
| `src/game/systems/TextureFactory.ts` | Procedural `book`, legacy `room-bulkhead` and control-room parallax textures, plus `garden-room-bulkhead`/`galaxy-room-bulkhead` and the garden/galaxy room background layers (horizon layers share the D-038 bottom dither fade) |
| `src/game/systems/BackgroundFactory.ts` | Builds the configurable multi-layer parallax, including selector-room themes |
| `src/game/scenes/GameScene.ts` | Receives `{levelId, characterId}`, records completion, completion overlay, pause exit to world room |
| `src/game/systems/Hud.ts` | Optional `NIVEL N` label under sound badge |
| `src/game/systems/InputProvider.ts` | Adds `Q` → `exitPressed` for pause/completion exit |
| `src/game/systems/TouchControls.ts` | Contextually relabels the jump control while focused on a room interaction; optional `onPause` (rooms render no pause button) |
| `src/game/objects/Player.ts` | `setCharacter()` switches sprite/tuning at runtime (hall podium) |

## Data and config
- **Hall layout:** world doors are data-positioned at x=256 (Mundo 1), x=1248 (Mundo 2) and x=736 (Mundo 3), door y=656; labels at y=542, locked hint at y=510; character pedestals at x=576/896/1088 (tiles row 10, two tiles wide), preview sprites idle at y=600, labels y=500/status y=474; book at x=416 y=590 (bobbing tween), status y=474, proximity zone 100×170 at y=610.
- **World room layout:** exit door `SALON` at x=72; 5 level doors at x=272/534/796/1058/1320, y=656; word labels y=542, stars or `BLOQUEADO` y=512; door visuals `door-open` (available/completed) or `door-closed` (locked) with additive `glow-soft` cyan/magenta.
- **Persistence & unlock messages:** each `WorldData.unlockAfterOrder` controls its door: World 1 is open, World 2 requires `unlockedLevel > 5` (APPLE), World 3 requires `unlockedLevel > 10` (ELEPHANT); character thresholds remain `robot: 3`, `astro: 5`.
- **Transition:** `transitionToScene(key, data)` sets `transitioning`, disables player control, plays `sfx-door-open`, fades out, `scene.start(key, data)`; hall→world starts `Selector` with `{room:'world', worldId}`, level door starts `Game` with `{levelId, characterId: save.selectedCharacterId}`, pause/completion return starts `Selector` with `{room:'world', worldId: getWorldOfLevel(levelId).id}`.
- **Audio:** rooms reuse `GameAudio` (base loop), `sfx-step-*`, `sfx-jump`, `sfx-double-jump`, `sfx-wall-jump`, `sfx-land`, `sfx-wall-grip`, `sfx-wall-slip`, `sfx-door-open`, `sfx-door-locked`, `sfx-toggle`, `sfx-letter`; book uses `speechSynthesis` en-US and `audio.duck`.

## Deviations from design
- Word book cycles learned words one per confirmed interaction (with counter) instead of showing a full list overlay; see design Open questions.
- D-019: room targets are confirmed with a fresh jump press; the contextual touchscreen action uses the same physical button as jump and is relabeled while focused. For character pads, the prompt itself is the confirmation question; confirming selects, walking away declines.
- D-020: the center action card is 660×140 at logical (704,396), with a dark plate, cyan inner/outer borders and animated glow. Podium images have no Arcade bodies or collision masks.
- Star shortcut pickup in SCHOOL remains deferred. The 15-level campaign includes moving and one-way platforms, animated floor spikes, and World 3 wall spikes; automated progression checks cover World 3's authored route gaps and hazard mounts.

## History
- 2026-12-18: M2 implementation (D-018) — hall/world rooms, walkable Player, doors, character podium, word book, stars, locked feedback, transitions, pause exit, SaveStore integration.
- 2026-12-18: D-019 — replaced enter-to-activate zones with nearest-target contextual prompts and jump-to-confirm; tactile jump label changes to the current action; character selection now asks and can be declined by walking away.
- 2026-12-18: Selector rooms — added solid hull bounds and a shared robot-control-room spaceship parallax.
- 2026-12-18: D-028 — added space viewports, hull supports, varied service furniture and player-relative movement across the selector room's parallax layers.
- 2026-12-18: D-029 — added data-driven World 3 entrance and ELEPHANT completion gate; campaign now routes 15 level doors through three world rooms.
- 2026-12-22: D-035 — room-specific procedural music (hall + 3 worlds) with crossfade and level fade-out.
- 2026-12-22: D-036 — world rooms use `world.roomTheme` and `getWorldVisuals(world.id)`; World 1 garden and World 3 galaxy rooms get own parallax/tiles/glow while the hall and World 2 keep the control-room look.
