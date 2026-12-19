# Letras de la palabra: implementation

**Updated:** 2026-12-18 · [Design](design.md) · [Testing](testing.md) · [Architecture](../../ARCHITECTURE.md)

## Approach
`LevelBuilder` recorre `LevelData.letters` y crea un `LetterRuntime` por entrada (las letras repetidas son entradas separadas con su propio `index` dentro de la palabra). Cada runtime agrupa el orbe físico (`Arcade.Image` estático con textura `letter-orb` 68×68), el glifo `PixelText` escala 5, un halo `glow-soft`, un anillo discontinuo giratorio `letter-ring` y un contenedor `sparkles` con 3 `fx-spark` orbitando. Un conjunto de tweens en bucle da vaivén, pulso, halo, giro de anillo y giro de destellos sin mover la hitbox estática. `GameScene` detecta el overlap, marca `collected`, lanza la animación de recogida (`animateLetterPickup`), rellena el hueco del HUD, emite `sfx-letter` y, si procede, habla la letra o completa la palabra.

## Code map
| File / module | Role in this feature |
|---|---|
| `src/game/systems/LevelBuilder.ts` | Crea `LetterRuntime` (`image`, `text`, `glow`, `ring`, `sparkles`, `collected`), halo dorado, anillo giratorio, 3 destellos orbitando, tweens de vaivén/pulso/halo/anillo/giro, hitbox estática 68×68; crea también la puerta y su estado abierto/cerrado |
| `src/game/systems/Hud.ts` | Huecos de la palabra, traducción, muertes/tiempo, indicador de doble salto y badge de sonido; `setLetter(index)` rellena el hueco con pop del glifo, flash del fondo y aro dorado expansivo |
| `src/game/scenes/GameScene.ts` | Overlap jugador↔letras, `collectLetter(index)`, `animateLetterPickup(runtime)`, recuento, apertura de puerta, flashes/bursts, `sfx-letter`/`sfx-word-complete`/`sfx-door-open`, voz TTS, overlay de victoria |
| `src/game/systems/TextureFactory.ts` | Texturas `letter-orb` (34×34 @2× → 68×68, con borde oscuro + aro cian-blanco), `letter-ring` (40×40 @2× → 80×80, anillo discontinuo blanco para tintar), `glow-soft` (canvas 48×48), `fx-spark` (5×5 @2× → 10×10) |
| `src/game/data/words.ts` | Contenido de las palabras (EN/ES/icono) para los 15 niveles |

## Data and config
- **Orbe:** `letter-orb` dibujado en rejilla 34×34 y horneado ×2 → 68×68 px con borde oscuro `0x160a26` (r 16,4), aro cian-blanco `0x9df6ff` (r 15,4) y capas doradas (14,2/12,9/10,8/8,8); cuerpo estático `setSize(68, 68)`; glifo `PixelText` escala 5, color `0x2a1436`, origen 0.5, depth 7. El orbe está en depth 6, el anillo `letter-ring` (depth 5, tinte `0x9df6ff`, blend ADD, alpha 0.85) y el halo detrás en depth 3 (tinte `0xffd54f`, blend ADD, alpha 0.55); los destellos en depth 8. El cuerpo estático no sigue el vaivén: la hitbox queda fija en el centro del tile (los 68×68 px).
- **Animación ambiental (tweens en bucle):**
  - Vaivén: `[img, text, sparkles, glow, ring]` a `y − 12` en 950 ms, `Sine.easeInOut`, yoyo, `repeat: -1`.
  - Pulso: `img` a escala 1,07 en 780 ms, `Sine.easeInOut`, yoyo, `repeat: -1`.
  - Halo: `glow` de alpha 0,55 a 0,82 y escala 2,4 → 2,75 en 1080 ms, `Sine.easeInOut`, yoyo, `repeat: -1`.
  - Anillo: `ring` gira −360° en 5200 ms (`Linear`, `repeat: -1`) y pulsa alpha 0,85 ↔ 0,45 y escala 1 ↔ 1,14 en 1080 ms (`Sine.easeInOut`, yoyo, `repeat: -1`).
  - Destellos: `sparkles` gira 360° en 3200 ms, `Linear`, `repeat: -1`; 3 chispas a radio 40 px, escalas 1,15/0,85/0,85 y tintes `0xfff3b0`/`0x9df6ff`/`0xfff3b0`.
- **Recogida (`GameScene.collectLetter` + `animateLetterPickup`):**
  1. Busca el runtime con `index` y `!collected`; si no existe, sale (protege de doble overlap).
  2. Marca `collected`, incrementa `collectedCount`, desactiva el cuerpo estático (`enable = false`) y mata los tweens de `[image, text, glow, ring, sparkles]`.
  3. Feedback: `flashGlow` dorado (0,7→3,4; 300 ms) y cian (0,4→2,6; 240 ms); `burst` de 10 chispas doradas y 6 cian; pop de `[image, text]` a escala 1,5 y alpha 0 en 180 ms y luego `destroy()`; halo, anillo y destellos a alpha 0 en 150 ms y luego `destroy()`.
  4. HUD (`hud.setLetter(index)`): fondo del hueco a dorado `0xffd54f` con trazo blanco, glifo con la letra en `#3a2200`, pop de escala 1,45 en 110 ms (yoyo), flash de alpha del fondo y aro dorado `44×48` que crece a 1,45 y se desvanece en 270 ms.
  5. Audio: `sfx-letter`; si la letra es nueva en el intento (`spokenLetters`), se pronuncia con TTS (que aplica ducking a la música).
  6. Si `collectedCount` alcanza la longitud de la palabra: `wordComplete = true`, `hud.setWordComplete()`, puerta abierta, mensaje `¡PALABRA! = traducción`, flash de cámara dorado, `sfx-word-complete`, `sfx-door-open` a los 260 ms y la palabra hablada dos veces.
- **Puerta:** `DoorRuntime.setOpen(open)` cambia textura (`door-open`/`door-closed`), etiqueta (`¡Entra!`/`?`) y color. Tocar la puerta cerrada sin palabra completa muestra `Te faltan N letras` con throttle de 2,5 s, sacude la puerta y suena `sfx-door-locked`.
- **Persistencia:** ninguna en M1 — reiniciar (`R`) descarta las letras del intento, según la regla 5 de diseño.

## Deviations from design
- El icono del HUD es provisional: M1 reutiliza la textura del gato generada en vez de un juego de iconos por palabra (los iconos llegan con el contenido de M2/M3).
- Cada letra distinta se pronuncia una vez por intento (el diseño lo dejaba abierto); la palabra completa se pronuncia dos veces al completarla. Toda la voz va envuelta en `try/catch` para que la falta de TTS nunca rompa el juego.
- El aro dorado del hueco se añade al contenedor del HUD (depth 1000, `scrollFactor: 0`) y se destruye al terminar su tween; no forma parte del layout permanente.

## History
- 2026-12-16: M1 greybox code (CAT level); build passes, gameplay pending playtest.
- 2026-12-18: letter orb enlarged to 68×68 px with matching hitbox and scale-5 glyph (D-015).
- 2026-12-18: D-016 adds halo + pulsing + 3 orbiting sparkles, animated pickup pop/bursts, HUD golden ring pop and `sfx-letter`/`sfx-word-complete`/`sfx-door-open` wiring.
- 2026-12-18: D-017 highlights letters with cyan-white orb rim, baked `letter-ring` (80×80 dashed ring) rotating + pulsing, stronger halo, and ring cleanup on pickup; background muted with haze and platforms get additive halos for clear collectible foreground hierarchy.
