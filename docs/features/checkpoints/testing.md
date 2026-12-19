# Checkpoints: testing

**Updated:** 2026-12-18 · [Design](design.md) · [Implementation](implementation.md)

## Acceptance criteria
- [x] TypeScript compiles and the production bundle builds. *(`npm run build` exit 0, 2026-12-18)*
- [x] El catálogo de texturas incluye `checkpoint-inactive`, `checkpoint-active-0` y `checkpoint-active-1` en rejilla 36×48 horneada a ×2 (72×96) y ya no existe la textura antigua `checkpoint-active` sin sufijo. *(`node /tmp/opencode/assets_verify.mjs`, 2026-12-18)*
- [x] Los tres dibujos que dan dentro de la rejilla 36×48 (0 píxeles fuera de límites), no están vacíos, su base/pedestal alcanza la fila 47 con al menos 24 píxeles encendidos en los tres estados y el inactivo usa solo tonos azul-gris apagados (sin cian, oro, magenta vivo ni blanco). *(mismo script)*
- [x] El activo usa cian neón, oro y blanco; los frames 0 y 1 difieren en el ondeo del estandarte, el farol y los destellos (entre 20 y 400 píxeles de diferencia) y el estandarte de cola de golondrina está presente a la derecha del poste. *(mismo script)*
- [x] `checkpoint-active-loop` está registrada con 2 frames (`checkpoint-active-0` 240 ms, `checkpoint-active-1` 200 ms), `repeat: -1`, y las funciones de animación son idempotentes al llamarse dos veces. *(mismo script; 16 definiciones de animación en total: 5 × 3 personajes + checkpoint)*
- [x] Integración estática: `LevelBuilder` ancla el tótem con `feetToPixel(cp.col, cp.feetRow, 48)`, usa hitbox 112×88 y halo oculto; `GameScene` reproduce el bucle al activar, muestra el halo, lanza bursts, fija el respawn y suena `sfx-checkpoint`; el runtime guarda `glow`. *(mismo script)*
- [x] El nivel CAT sigue siendo completable por los 3 personajes con los checkpoints en las columnas 37, 83 y 98 y el respawn en ellos tras muerte en el simulador de 60 Hz; el wall-slide lento constante no afecta al recorrido (pozo escalable con wall-jumps, D-017). *(`node /tmp/opencode/verify_wall_visual.mjs` + `simlib2.mjs`, 2026-12-18)*
- [ ] Ver en navegador que el tótem inactivo se lee apagado y el activo encendido con el fondo real, que la animación de ondeo se percibe a 60 fps y que el pop/halo no tapan al jugador. *(no ejecutado: sin verificación en navegador, AGENTS.md)*
- [ ] Comprobar de oído `sfx-checkpoint` junto al resto de la mezcla. *(lógica y catálogo cubiertos en Node; falta escucha real)*

## Playtest checks
1. Pasar junto al primer checkpoint (col 37): debe encenderse con pop, halo cian, partículas y sonido; volver a pisarlo no debe repetir la activación.
2. Morir en las púas y en el foso tras activar un checkpoint: debe reaparecer en el último tótem activo (no en el spawn) sin perder letras y con el tótem ya encendido.
3. Llegar al pozo (col 83) y a la zona antes de la puerta (col 98): comprobar que el segundo y tercer tótem quedan encendidos tras el wall-slide y que el respawn se actualiza en cada uno.
4. Pulsar `R`: todos los tótems deben volver a gris-azulado y el respawn al inicio.
5. Mirar los tótems en movimiento: el estandarte debe ondear en bucle y el halo latir sin distraer del salto.

## History
- 2026-12-18: criterios escritos; texturas, animación y cableado verificados con `assets_verify.mjs` y build; completabilidad CAT re-verificada en simulador 60 Hz; playtest visual/auditivo pendiente en navegador.
