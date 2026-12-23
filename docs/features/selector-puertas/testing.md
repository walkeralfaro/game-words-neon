# Selector de puertas: testing

**Updated:** 2026-12-22 · [Design](design.md) · [Implementation](implementation.md)

## Acceptance criteria
- [x] El fondo del centro de control muestra profundidad en tres capas y se desplaza al caminar sin errores de consola/red. *(Brave headless vía CDP, 1408×792, misma sesión autorizada: capturas antes/después en `/tmp/opencode/parallax-before.png` y `/tmp/opencode/parallax-final.png`; hall y movimiento horizontal.)*
- [ ] Revisar legibilidad del nuevo fondo en un móvil horizontal de baja potencia. *(no probado.)*
- [x] `Boot` starts the walkable hall; hall data provides 3 world doors, 3 character pads and the word book. *(browser session 1 visually covered the original 2 doors; World 3 layout is source/build-verified only.)*
- [ ] Approaching an unlocked world/level door displays a persistent INGRESAR prompt; proximity alone does not transition, while jump/ESPACIO or the contextual touch button does.
- [ ] World room keeps 5 level doors with word + stars/locked state and exit to hall; confirm enters CAT, and pause with `P` + `Q` returns without completing. *(previous browser coverage was before D-019 and must be repeated in a future authorized playtest)*
- [x] Completing a level records save, shows 3 stars/unlocks overlay and SALTO returns to the world room with updated stars/unlocks; reloading keeps progress. *(browser session 1: complete CAT flow → save `unlockedLevel:2`, `cat` 3★, learned `cat`; reload hall `unlockedLevel:2`, `completed:1`; screenshots `m2_04_complete.png`, `m2_05_world1_star.png`)*
- [ ] Locked doors show their requirement only after confirming; they never transition.
- [ ] Character pad asks before changing the selected character; confirm selects and saves, walking away leaves the existing character selected. Touch button reads ELEGIR; confirmation does not also jump.
- [ ] Book TTS and hall exit require explicit confirmation; touch button reads LEER/SALIR.
- [x] Las salas de Mundo 1 y Mundo 3 muestran su fondo, suelo, pedestales y bulkheads propios, y el Salón/Mundo 2 conservan el centro de control y los assets legacy; sin errores de consola. *(D-036: 3 sesiones de navegador autorizadas, una por mundo — sala `world1`/`world2`/`world3`, capturas `world1-room.png`, `world2-room.png`, `world3-room.png` en `/tmp/opencode/world-visuals/`; 0 errores/excepciones en las sesiones finales; `npm run verify:world-visuals` 442 checks + `npm run build`.)*
- [x] World 2 unlock, HOUSE completion, save/reload, and the previous selector content were covered before D-019. *(browser session 2: screenshots `m2_08..m2_16`; interaction semantics themselves were not covered)*
- [x] No browser launch for D-019: project instructions require explicit authorization, and the two previously authorized sessions were used during M2.
- [x] Static wiring: `updateInteraction` focuses nearest overlap, consumes confirm jump, touch label and persistent HUD prompt are wired; enter-trigger implementation removed. *(source assertions + `npx tsc --noEmit` + `npm run build`; manual browser confirmation pending)*
- [x] Pedestal visuals use non-physics images; selector action card is centered at logical screen center, large, neon-bordered and pulsing. *(source inspection + TypeScript/build; collision/visual playtest pending)*
- [x] Progress logic unit checks: defaults, sequential unlock, stars thresholds, character/world unlocks, selection gating, persistence, replay best-record rules, corrupt/wrong-version sanitization. *(`node /tmp/opencode/save_verify.mjs`, 21 checks PASS)*
- [x] All 15 levels have sequential orders, matching world-door/word data and complete letter indices; ELEPHANT unlocks World 3, and each World 3 ground-route gap is within 70% of UNIT-7's simulated full-charge reach with a checkpoint on landing. *(`npm run verify:progression`; not a full level-playthrough simulation.)*
- [ ] Play through all five World 3 levels with UNIT-7 and inspect new wall spikes in-game. *(not run: browser verification requires explicit request under AGENTS.md.)*

## Playtest checks
1. Walk into and stand on an unlocked door without pressing jump: verify no transition; press jump/ESPACIO, then test the relabeled touch action button.
2. Approach a character pedestal: verify the question; walk away to cancel, then approach and confirm to select/save. Ensure the confirm press does not jump.
3. Confirm locked world/level doors and locked character pad; verify feedback appears only after pressing the contextual action.
4. Confirm the book and exit explicitly; verify TTS and room transition happen only after confirmation.
5. Re-run pause `Q`/SALIR and progress persistence.

## History
- 2026-12-18: criteria written and verified in M2 pass (D-018): `npm run build`, `m2_static_verify.mjs` 19 PASS, `save_verify.mjs` 21 PASS, `m2_verify.mjs` 30/30 levels; browser sessions 1-2 (2/2) with state logs and screenshots `m2_01..m2_16` in `/tmp/opencode/`, 0 console errors. Astro pad selection was not captured in session 2 due to the old pad cooldown; cooldown removed afterwards and covered by static/code check (NOVA unlock/pad code path identical to UNIT-7).
- 2026-12-18: D-019 code changes compile; browser acceptance checks for the new prompts, confirmation, touch relabel, and cancellation remain pending (no browser test run).
- 2026-12-18: D-020 makes pedestals non-colliding and adds the large center-screen action card; build passes, in-browser visual/collision test pending.
- 2026-12-18: D-028 parallax verificable en la sesión autorizada (hall, jugador caminando, 0 errores); `npm run build` pasa.
- 2026-12-18: D-029 adds the third world; automated checks verify 15 doors/levels and the ELEPHANT gate. Browser playtest remains unrequested.
- 2026-12-22: D-036 room themes verified with `npm run verify:world-visuals` (442 checks), build/regression scripts and the 3 authorized browser sessions (one room + one representative level per world); World 2 and hall visuals preserved byte-for-byte.
- 2026-12-22: D-038 parallax review included the Salón and all three world rooms in the single authorized browser session: 3 layers per room with distinct keys/alphas, far<mid<near horizontal factors, `tilePositionX`/`y` matching the scroll formula, sky 704×396×2 covering 1408×792 in garden/galaxy rooms, 0 console errors; horizon layers inside rooms now dissolve into the floor line with the shared bottom dither. (`/tmp/opencode/parallax-review/report.json`, 21 captures.)
