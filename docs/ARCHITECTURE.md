# Word Jump — Architecture

**Updated:** 2026-12-18 · [GDD](GDD.md)

## 1. Stack
| | |
|---|---|
| Engine / framework | Phaser 4.3.0, Arcade Physics (`fixedStep: false`, one step per rendered frame so high-refresh mobile displays stay in sync with camera/visuals) |
| Language | TypeScript (strict, `verbatimModuleSyntax`, `erasableSyntaxOnly`) |
| Build / bundler | Vite 8 (`npm run dev`, `npm run build` = `tsc && vite build`) |
| Key libraries | Phaser only; voice via browser `speechSynthesis`; audio playback via Web Audio API managed by Phaser |

## 2. Structure
```
BootScene (generates textures + pixel font + animations, synthesizes and decodes the 22-clip WAV catalog)
  → SelectorScene (room: 'hall' | 'world' + worldId)  ← M2 walkable Kirby selector
      hall: world doors + character podium + word book
      world: 5 level doors + stars + exit to hall
  → GameScene (one LevelData by levelId)
      completed overlay (stars/unlocks) → SelectorScene world room
      pause overlay → Q/button exits to world room
SelectorScene and GameScene each own a GameAudio instance bound to the scene lifecycle (destroyed on SHUTDOWN)
```
`BootScene` shows `CARGANDO...` while `buildAudioCatalog()` runs and decodes through `WebAudioSoundManager.decodeAudio`, waiting for `DECODED_ALL` (4 s fallback). Without WebAudio it starts `SelectorScene` directly and the game runs silent.
`SelectorScene` reuses the same `Player`, `CombinedInput`, `TouchControls`, `GameAudio` and `ParallaxBackground` as levels, but in a single-screen room with a tile floor, no hazards and no death. Door/pad/book interaction zones only focus the nearest object (`updateInteraction`); a persistent prompt appears and a fresh jump/action press confirms it. TouchControls relabels its jump button contextually, and confirmation is consumed rather than also jumping. Character prompts ask before selecting; walking away cancels. Locked doors shake + `sfx-door-locked` + message after confirmation. `GameScene` owns run state (deaths, timer, collected letters, respawn, active checkpoints) and persists results through `SaveStore` in `localStorage`.

## 3. Module map
| Module | Responsibility | Used by |
|---|---|---|
| `src/game/types.ts` | `LevelData`, `CharacterData`, `WordData`, `MovementTuning`, `InputSnapshot` (incl. `muteTogglePressed`), tile helpers | all features |
| `src/game/data/characters.ts` | `BASE_MOVEMENT` + 3 character configs, movement modes (platform/charged launch/jetpack), and per-character air steering; `getEffectiveMovement` | movimiento, personajes |
| `src/game/data/words.ts` | The 15 words (EN, ES translation, icon id) | letras, selector |
| `src/game/data/worlds.ts` | `WORLDS` (3 worlds × 5 level ids + unlock order, hall door position and parallax themes), `SELECTOR_THEME`, `getWorld`, `getWorldOfLevel` | selector, levels, save |
| `src/game/data/levels.ts` | 15 ordered levels across 3 worlds (CAT…GALAXY) with spawn, platforms, letters, checkpoints, floor/wall laser spikes, exit door, signs; `LEVELS`, `getLevel`, `getLevelsByWorld` | all scenes |
| `src/game/systems/SaveStore.ts` | Versioned `localStorage` save (`wordjump.save.v1`): `unlockedLevel`, `characterId`, per-level results, `learnedWords`; star rule 3/2/1 by deaths; unlock thresholds (UNIT-7 after SUN, NOVA/World 2 after APPLE, World 3 after ELEPHANT); `parseSave` sanitization and `recordLevelResult`/`selectCharacter` | SelectorScene, GameScene, save tests |
| `src/game/systems/RoomHud.ts` | Selector room HUD: title/subtitle, character+stars+levels info, clickable sound badge, large pulsing central neon interaction card and fading feedback line | SelectorScene |
| `src/game/scenes/SelectorScene.ts` | Walkable hall and world rooms: solid floor + non-colliding visual pedestals, world doors, 3 character pads with idle previews and confirmed runtime selection (`Player.setCharacter`), word book/TTS cycling, 5 level doors with stars/locked labels, exit door, nearest-context central action card, jump-to-confirm (consumed), fade transitions, locked feedback, room audio | hall, world rooms |
| `src/game/scenes/BootScene.ts` | Bakes all textures, pixel font and global animations; builds and decodes the WAV audio catalog with `DECODED_ALL` + 4 s fallback; starts `SelectorScene` | game/scene |
| `src/game/systems/TextureFactory.ts` | Every texture baked with `Graphics.generateTexture` at boot (incl. checkpoint, floor/wall laser spikes, `book`, effects, character poses and selector-room layers), plus `addOutline` and global character/checkpoint/spike animations | all (D-007, D-017, D-018, D-028, D-029) |
| `src/game/systems/PixelFont.ts` | Procedural 5×7 bitmap font (`generatePixelFont`) and `PixelText` container used by HUD/signs/overlays | todas |
| `src/game/systems/SynthAudio.ts` | Pure TypeScript procedural audio catalog (no Phaser/DOM imports): 20 SFX + 2 phase-locked music loops as 16-bit mono PCM WAV 22050 Hz; `buildAudioCatalog()` | BootScene (audio), Node checks |
| `src/game/systems/GameAudio.ts` | Audio front-end: music loops (adaptive base/tension mix), TTS ducking, pause/resume, persisted master mute, `playSfx`, cleanup on `SHUTDOWN` | GameScene, Hud (mute toggle) |
| `src/game/systems/LevelBuilder.ts` | Spawns platforms (with additive cyan/magenta halo behind at depth 1)/letters (glow + rotating `letter-ring` + orbiting sparkles)/checkpoints (hidden halo, 112×88 trigger)/hazards/door/signs from `LevelData`; runtime structs `LetterRuntime` (incl. `ring`) and `CheckpointRuntime` | game/scene |
| `src/game/systems/BackgroundFactory.ts` | Configurable parallax layers from theme data plus a depth −11 dark atmospheric haze (alpha 0.28) separating background from the foreground playfield | game/scene |
| `src/game/systems/InputProvider.ts` | Keyboard+gamepad+touch → one `InputSnapshot`, central edge detection (incl. `M` → `muteTogglePressed`) | movimiento, audio |
| `src/game/systems/TouchControls.ts` | Multi-touch joystick flotante (mitad inferior izquierda, solo eje X) + botón de acción alimentando la misma capa de acciones | controles |
| `src/game/systems/Hud.ts` | Word slots, translation, level label, deaths/timer, double-jump gauge or NOVA Jetpack tank meter with wall-recharge state, clickable sound badge and control hint | letras, hud, audio |
| `src/game/objects/Player.ts` | Movement controller (coyote/buffer/configured air jumps/wall-slide/wall-jump), UNIT-7 charged ballistic launch and NOVA finite Jetpack with wall-slide recharge/peel-off; fixed Arcade body, decoupled visual sprite, geometric `probeWall` | movimiento, audio/fx |
| `src/game/systems/JetpackExhaust.ts` | Shared character-configured jetpack exhaust effect for selector and levels | selector, movimiento, fx |
| `src/game/systems/CannonJumpEffects.ts` | Shared character-configured recoil burst for charged launches | selector, movimiento, fx |
| `src/game/systems/CannonJumpAimIndicator.ts` | Shared dotted aim preview synchronized with charged-launch direction | selector, movimiento, HUD |
| `src/game/scenes/GameScene.ts` | Runs levels: NOVA tank/recharge feedback, shared exhaust, Player events → SFX/particles, letter/checkpoint/hazard logic, pause/restart/exit, TTS + ducking, completion overlay/save | everything |
| `src/mobileGate.ts` | Touch-only HTML entry gate (`#mobile-gate`): `(pointer: coarse)`/`maxTouchPoints` detection, `touch-device`, fullscreen request in the button gesture with `screen.orientation.lock('landscape')` (overrides device auto-rotate), two-step fallback and `fullscreen-fallback`, `fullscreenchange` → `is-fullscreen`/overlay return copy | `src/main.ts` |
| `src/main.ts` | Initializes the mobile gate and registers `[BootScene, SelectorScene, GameScene]` on the Phaser game (1408×792, pixelArt, Arcade `fixedStep: false`) | entry |

## 4. Cross-cutting conventions
- **Config and tuning:** tunables live in `data/characters.ts` (`BASE_MOVEMENT`, per-character multipliers), in `SynthAudio.ts` (sample rate, BPM, keys) and in `GameAudio.ts` (mix/trim constants); scenes never hard-code speeds or positions (D-008).
- **Data / content:** levels, words, characters and background themes are TypeScript data objects in `src/game/data/`.
- **Persistence:** `SaveStore` persists progress in `localStorage` under `wordjump.save.v1` (`version: 1, unlockedLevel, characterId, levels, learnedWords`). Sequential unlock 1→15; completed levels remain replayable and keep best stars/deaths/time; stars: 1★ >3 deaths, 2★ 1..3 deaths, 3★ 0 deaths; characters: KAI always, UNIT-7 after SUN (order 3), NOVA after APPLE (order 5); World 2 after APPLE and World 3 after ELEPHANT (order 10). `parseSave` sanitizes untrusted JSON and falls back to defaults on corrupt/wrong-version data; storage access is wrapped in `try/catch` so private mode still works in-session. The audio preference remains separate under `wordjump.audio.muted`.
- **Rendering / UI layering:** 1408×792 logical, `pixelArt: true`, Scale `FIT`, tile 64 px (camera shows 22×12.375 tiles, no camera zoom, so HUD/touch stay `scrollFactor: 0` containers on the main camera). Canvas CSS uses `image-rendering: pixelated` so the browser compositor does not blur the pixel art at non-integer FIT scales on high-DPR mobile screens. The player visual keeps the default `safeAuto` vertex rounding (never `fullAuto`, which snaps each vertex of scaled/rotated transforms every frame and causes flicker). In Phaser 4, interactive children of those fixed containers must also call `setScrollFactor(0)` themselves: hit-testing reads each child's own scroll factor, and `Container.setScrollFactor(x, y, true)` skips inherited mixin properties during construction. Foreground hierarchy (D-017): sky (-31/-30) → moon (-25) → parallax layers (-20/-16/-12) → dark haze (-11) → platform halos (1) → platforms/hazards/door (2-5) → letter ring/letters (5-8) → character (10). World/background textures are baked at 2× from a low-res pixel grid (characters 36×40 → 72×80 with a 1 px `0x9df6ff` silhouette outline; letter orb 34×34 → 68×68 with a 68×68 hitbox and bright rim, plus `letter-ring` 40×40 → 80×80; checkpoint totem 36×48 → 72×96 with a 112×88 static trigger; `fx-spark` 5×5 → 10×10; `glow-soft` canvas 48×48); all UI and sign text uses the procedural 5×7 `PixelText` font.
- **Animations:** global animations registered once in Boot and selected by state: per character `player-<id>-idle` (7 frames, 4 unique poses, 2360 ms), `-run` (4 frames, 400 ms), `-jump` (2, 270 ms), `-fall` (2, 260 ms), `-wall` (2, 280 ms); checkpoint `checkpoint-active-loop` (2 frames, 240/200 ms). Two-frame double-jump spin, squash/stretch and wall-slide lean remain code-driven transforms on top of the animations.
- **Feedback / particles:** gameplay scenes own lightweight additive tweens/particles built from `fx-spark` and `glow-soft` (`burst`, `spawnDust`, `flashGlow`); `JetpackExhaust` is shared by `SelectorScene` and `GameScene`, using each character's jetpack data. `Player` never creates particles or plays audio directly.
- **Audio:** zero audio files. `SynthAudio.buildAudioCatalog()` generates 22 PCM WAV clips (16-bit mono 22050 Hz) at boot; `BootScene` decodes them into `cache.audio`; `GameAudio` adds the two looping music layers (`music-base`, `music-tension`, 32 beats @112 BPM = 378000 samples = 17.142857 s each) and plays one-shot SFX via `scene.sound.play`. Missing WebAudio/cache degrades to silence. TTS (`speechSynthesis`, en-US) is emitted from `GameScene.speak()` with a duck window on the music; TTS is independent of the master mute.
- **Input:** scenes read only `InputSnapshot` from `CombinedInput`; devices never leak into gameplay code. `M` toggles master mute (edge-detected) and the HUD badge triggers the same `toggleSound()` path.
- **Assets:** zero files. All textures are baked once in Boot by `TextureFactory`; all audio WAVs are synthesized in memory; voice uses browser `speechSynthesis`.

## 7. Testing and tooling
- `npm run build` — typecheck + production build (tsc 7 + Vite 8).
- `npm run dev` — Vite dev server; manual playtest (browser verification only when explicitly requested, per AGENTS.md).
- `npm run verify:progression` — validates 15-level ordering, world/word/letter data, platform bounds/overlaps, hazard mounts, World 2/3 and character unlocks, compares UNIT-7's 60 Hz full-charge reach against World 3 main-route gaps (with checkpoints on landing islands), and enforces the first-six-level rules: one-tile walls resting on surfaces, sparse checkpoints separated ≥12 tiles and clear of spikes, and per-blueprint invariants (D-034).
- `npm run verify:mobile-gate` — validates the mobile gate HTML/CSS contract plus desktop-hidden, touch fallback (missing/rejected Fullscreen API), fullscreen success/orientation-lock rejection and exit/re-entry behavior with a DOM stub; also guards `scrollFactor(0)` on interactive HUD/touch children. Manual browser checklist at `docs/features/mobile-gate/checklist.md`.
- Legacy scripts in `/tmp/opencode/`: `save_verify.mjs` (SaveStore rules), `m2_static_verify.mjs` (scene wiring), and `verify_wall_visual.mjs` + `simlib2.mjs` (wall-slide/wall-jump/visual regression harness).
- Debug keys in GameScene: `T` teleport to/from the technical annex (only levels with `testSpawn`), `R` restart, `ESC`/`P` pause, `Q` exit to world room (also SALIR button in pause), `M` mute, `SALTO`/Space to leave completion overlay. Selector rooms reuse arrows/WASD, Space/Z/K jump and `M` mute.
- Browser dev state (`import.meta.env.DEV`): `window.render_game_to_text()` reports `scene` (`selector`/`game`), and for selector `room`, `worldId`, player position/anim, `characterId`/`characterName`, `unlockedLevel`, `completed`, `learnedWords`, `audioMuted`; for game `levelId`, `levelOrder`, `worldId`, `characterId`, `phase`, `deaths`, `collected`, `wordComplete`, `airJumpAvailable`, `wallSlideState` (`none`/`sliding`), `playerAnim`, `onFloor`, `onWall`, player position/velocity, `audioMuted`, `inTestZone`, `unlockedLevel`, `learnedWords`.

## 9. Open questions and tech risks
- D-029/D-030 are verified with `npm run verify:progression` and `npm run build`; World 3 has not been played in a browser or completed with the live controller. Historical M2 simulation (10 levels × 3 characters) predates NOVA's current jetpack and does not cover the new content. Remaining risks include all-character completion, moving-platform feel, wall-spike visual/trigger alignment, audio playback/mix/TTS ducking and GPU frame pacing; browser testing was not requested.
- Boot synthesis blocks the main thread for ~1.3 s in Node (hidden behind `CARGANDO...` before the 10 ms delayed call); revisit if it grows noticeably on low-end devices or if more layers/clips are added.
- The Phaser bundle dominates the JS chunk (~1.67 MB minified, ~451 kB gzip); build warns that it exceeds Vite's 500 kB minified chunk guideline, revisit only if code-splitting is needed.
