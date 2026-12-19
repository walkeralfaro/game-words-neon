# Letras de la palabra: testing

**Updated:** 2026-12-18 · [Design](design.md) · [Implementation](implementation.md)

## Acceptance criteria
- [x] TypeScript compiles and the production bundle builds. *(command: `npm run build` exit 0, 2026-12-16)*
- [x] Collecting the C pickup fills only the first HUD slot and leaves the rest empty. *(browser run 2 screenshot 02-first-letter.png, 2026-12-16)*
- [ ] Collecting C, A, T in any order fills the matching HUD slots and opens the door only after the last letter. *(gameplay path verified by 60 Hz sim 2026-12-16/2026-12-18; real browser playtest not run per AGENTS.md)*
- [x] Letter orbs are 68×68 px with matching 68×68 hitbox, scale-5 glyph and 12 px bob; 3-letter CAT collection still completes in the 60 Hz sim. *(`npm run build` + `/tmp/opencode/assets_verify.mjs (supersede a verify_assets.mjs)`, 2026-12-18)*
- [x] Letras animadas (D-016) y resaltadas (D-017): `LevelBuilder` crea halo `glow-soft`, anillo `letter-ring` giratorio/pulsante, contenedor `sparkles` con 3 `fx-spark` orbitando y tweens de vaivén ±12 px; la recogida desactiva el cuerpo estático, lanza flashes/bursts, hace pop y destruye orbe, glifo, halo, anillo y destellos. *(comprobación estática en `/tmp/opencode/verify_wall_visual.mjs`, 2026-12-18)*
- [x] El HUD rellena el hueco con aro dorado expansivo además del pop del glifo y el flash del fondo; la recogida de cada letra suena con `sfx-letter`, la animación de recogida existe y `sfx-word-complete`/`sfx-door-open` están conectados al completar. *(cableado verificado estáticamente; catálogo de audio sin cambios en D-017)*
- [x] Ver en navegador el aspecto resaltado de las letras (aro cian-blanco, anillo giratorio y halo) frente al fondo y las plataformas. *(sesión de navegador 2026-12-18, pasada D-017: captura `final_02_letter.png` en `/tmp/opencode/` junto a la letra C)*
- [ ] Dying on spikes or in a pit respawns at the last checkpoint with letters kept. *(not proven: needs browser playtest)*
- [ ] Restarting (`R`) resets the word to empty. *(not proven: needs browser playtest)*
- [ ] With TTS unavailable, completion still works silently. *(not proven: code path is try/catch-guarded but untested in a browser)*

Covered in [movimiento testing](../movimiento-preciso/testing.md): a build criterion only.

## Playtest checks
1. Collect the letters out of order (e.g. T first via the step platforms) and watch the slots.
2. Die on the spikes after collecting C; confirm C stays filled.
3. Touch the closed door: expect the "Te faltan…" hint and a shake, no completion.

## History
- 2026-12-16: criteria written; build criterion proven by `npm run build`.
- 2026-12-16: browser runs 1-2 (user limit: two launches) proved load + C-slot fill only; neither bot reached the door, so completion remains unproven.
- 2026-12-16: word centred in HUD, letters enlarged and spaced >20 tiles apart (one on screen at a time, D-011); not browser-verified (none requested).
- 2026-12-16: single browser run at 900×506 filled C and A slots (screenshots 02/03); door completion still unproven (bot did not finish the level).
- 2026-12-16 (D-013/D-014 pass): HUD/signs/overlays migrados a fuente pixel; captura de puerta/completado tomada en la sesión única de navegador. Completado jugado y recogida de las 3 letras verificados en simulador 60 Hz para los 3 personajes.
- 2026-12-18 (D-015 pass): orbe de letra 68×68 px, hitbox 68×68, glifo escala 5 y vaivén ±12 px comprobados estáticamente y con build; recogida de las 3 letras y puerta re-verificadas en simulador 60 Hz para los 3 personajes; sin sesión de navegador.
- 2026-12-18 (D-016 pass): halo, pulso, 3 destellos orbitando, pop/bursts de recogida, aro dorado en el HUD y SFX de letra/palabra/puerta verificados con `assets_verify.mjs` (63 checks), `audio_verify.mjs` y `fullrun.mjs`; sin sesión de navegador (visual/audio reales pendientes).
- 2026-12-18 (D-017 pass): orbe con aro cian-blanco, anillo discontinuo `letter-ring` giratorio/pulsante, halo reforzado y limpieza del anillo al recoger verificados con `npm run build`, comprobación estática y sesión de navegador (captura `final_02_letter.png` de la letra C en el nivel real, donde el orbe resaltado destaca frente al fondo oscuro y al halo cian de las plataformas).
