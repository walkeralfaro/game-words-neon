# Selector de puertas (salón tipo Kirby)

**Status:** done · **Updated:** 2026-12-22 · [GDD](../../GDD.md) · [Implementation](implementation.md) · [Testing](testing.md)

El menú no es una lista: es un lugar caminable. Al acercarse a una puerta aparece una indicación y el niño pulsa SALTO para confirmar; el personaje nunca se cambia solo por tocar un pedestal (pilar 2, D-005).

## Rules
1. Salón de una pantalla caminable con el mismo `Player`: puertas a tres mundos, podio de 3 personajes y libro de palabras aprendidas. Acercarse enfoca una interacción; pulsar SALTO/ESPACIO la confirma. Mundo 1 está abierto; Mundo 2 se abre al completar APPLE (orden 5) y Mundo 3 al completar ELEPHANT (orden 10).
2. Sala de mundo de una pantalla caminable: 5 puertas con la palabra destino y 3 estrellas por nivel (1★ completar, 2★ ≤3 muertes, 3★ 0 muertes); puerta de salida (`SALON`) vuelve al salón.
3. La zona AABB de una puerta no entra automáticamente. Al acercarse muestra `PULSA SALTO PARA INGRESAR`; la acción confirmada inicia el fade y `sfx-door-open`. En táctil, el botón habitual de salto cambia su etiqueta a `ENTRAR`. Sin foco, SALTO sigue siendo salto normal.
4. Desbloqueo secuencial global 1→15 (D-010/D-029): en cada sala están abiertas las puertas completadas (rebipables) y la del siguiente nivel sin completar; las demás están bloqueadas. Mundo 2 abre al completar APPLE (nivel 5) y Mundo 3 al completar ELEPHANT (nivel 10). Puerta bloqueada: se sacude, suena `sfx-door-locked` y un cartel dice qué falta.
5. Personajes: KAI desde el inicio; UNIT-7 se desbloquea completando SUN (nivel 3) y NOVA completando APPLE (nivel 5). El podio son 3 pedestales visuales, sin cuerpo Arcade ni colisión. Al acercarse a un personaje desbloqueado, un cartel grande y centrado pregunta `¿ELEGIR A ...?`; SALTO confirma, alejarse cancela. La selección se guarda en `wordjump.save.v1`. En táctil, el botón muestra `ELEGIR`. Un pedestal bloqueado solo muestra su requisito cuando se confirma.
6. El libro de palabras y la salida de la sala también requieren confirmación; acercarse no reproduce TTS ni cambia de sala. El botón táctil cambia a `LEER` o `SALIR`.
7. Dentro del salón/salas no hay peligros ni muerte; el mismo controlador de movimiento se reutiliza sin daño. `M` o el badge silencian el audio. Cada sala tiene su música relajante procedural propia (Salón, Mundo 1, Mundo 2 y Mundo 3) con crossfade de 0,8 s al cambiar de sala; al entrar en un nivel se desvanece y suena la música de nivel.
8. Al completar un nivel se vuelve a la sala de su mundo (SALTO en el overlay) con su puerta actualizada (estrellas y siguientes desbloqueos). La pausa del nivel añade `Q` o botón `SALIR A LA SALA` para volver a la sala del mundo sin completar; `R` reinicia.

## Numbers
| Name | Value | Unit | What to watch in playtests |
|---|---|---|---|
| Resolución lógica de las salas | 1408×792 | px (16:9, pixelart D-015) | Que todo se lea en móvil en horizontal |
| Suelo de sala | fila 11 (y=704), 22 tiles de ancho | tiles / px | Que el personaje y los labels no se solapen |
| Puertas de mundo (salón) | x=256, 736 y 1248 | px | Que se distingan abiertas (cian) y bloqueadas (magenta) |
| Pedestales de personaje | x=576, 896 y 1088 (2 tiles de ancho, 1 de alto) | px | Que saltar a cada pedestal sea cómodo |
| Cartel contextual | centro (704, 396), 660×140 + brillo pulsante | px | Que «INGRESAR» / «¿ELEGIR?» destaque y se lea de inmediato |
| Libro de palabras | x=416, zona 100×170 | px | Que TTS solo ocurra al confirmar |
| Puertas de nivel (sala) | x=272, 534, 796, 1058, 1320; salida x=72 | px | Que 5 palabras + SALON se lean sin cortarse |
| Estrellas por nivel | 1★ completar; 2★ ≤3 muertes; 3★ 0 muertes | — | Que se entienda cómo ganar la siguiente estrella |
| Desbloqueo personajes | UNIT-7 tras orden 3 (SUN); NOVA tras orden 5 (APPLE) | orden | Que el mensaje del pedestal diga el nivel exacto |
| Campaña | 3 mundos × 5 niveles = 15 | niveles/puertas | Que cada mundo tenga cinco destinos y respete el bloqueo |
| Transición de puerta | fadeOut 170 ms + cambio de escena a 180 ms | ms | Que no se sienta lenta ni corte el ritmo |

## Edge cases
- Cambiar de personaje a mitad de un nivel: no permitido; solo en el podio del salón (el personaje elegido se pasa a `GameScene`).
- Reentrar en un nivel completado: permitido; conserva la mejor estrella/muertes/tiempo si no se mejora.
- Sin guardado previo: el salón arranca con Mundo 1, nivel 1 desbloqueado, KAI seleccionado y 0 palabras aprendidas.
- Guardado corrupto o versión desconocida: `SaveStore` cae a los valores por defecto sin romper la escena.
- Estar sobre una puerta/pedestal/libro sin pulsar acción nunca debe cambiar de escena/personaje ni reproducir TTS.
- Confirmar una puerta bloqueada sacude la puerta y muestra el requisito; no cambia de escena.
- Una pulsación de confirmación no debe ejecutar también salto. Alejarse del pedestal cancela la pregunta sin cambiar la selección.
- Los pedestales no deben separar ni sostener el cuerpo físico; solo suelo, techo y paredes de contención colisionan. El jugador no debe poder salir de la habitación.
- Las salas de puertas del Salón y de Mundo 2 conservan el fondo parallax de centro de control robótico futurista dentro de una nave: ventanales con estrellas/planetas al fondo, estructura del casco en capa media y mobiliario técnico variado en primer plano; las capas se desplazan sutilmente al caminar. La sala de Mundo 1 usa un jardín pastel diurno (colinas, árboles, arbustos y flores en parallax) y la de Mundo 3 un espacio profundo (nebulosa violeta/cian, planetas, asteroides y siluetas alienígenas), cada una con suelo, pedestales y bulkheads en su paleta (`world.roomTheme` + `getWorldVisuals(world.id)`); el Salón mantiene `SELECTOR_THEME`/`HALL_VISUALS` (D-036).
- El cartel central debe tener fondo oscuro, borde neón animado y texto grande, no una línea amarilla pequeña.
- El jugador sigue pudiendo moverse por las salas con teclado/gamepad/táctil (los botones táctiles de movimiento/salto funcionan; no hay botón de pausa en salas).

## Open questions
- [ASSUMPTION] El libro de palabras muestra una palabra aprendida por confirmación en orden de aprendizaje (con TTS y contador `n/total`); si se quiere una lista visual completa con selección, valorar en M3.
- [ASSUMPTION] Los atajos con estrella recolectable de SCHOOL y las sierras/enemigo patrulla quedan para M3 (M2 usa solo peligros actuales).

## History
- 2026-12-16: designed.
- 2026-12-16: desbloqueo secuencial global 1→10 confirmado (D-010) y resolución 1280×720 pixelart (D-009).
- 2026-12-18: resolución lógica actualizada a 1408×792 (D-015).
- 2026-12-18: puerta bloqueada conectada a `sfx-door-locked` y apertura a `sfx-door-open` (D-016).
- 2026-12-18: M2 implementado (D-018): salón y salas caminables con `Player`, 2 mundos × 5 niveles, podio de personajes con desbloqueo, libro de palabras, puertas con estrellas, pausa con salida a la sala y guardado persistente.
- 2026-12-18: D-019 reemplaza el ingreso/selección por contacto con acciones explícitas y prompt persistente; confirmar personaje o alejarse para cancelar.
- 2026-12-18: D-020: pedestales visuales sin colisión y cartel neón grande/pulsante centrado en pantalla.
- 2026-12-18: D-028: parallax del centro de control ampliado con vistas espaciales, soportes del casco y mobiliario técnico diverso; responde al movimiento del jugador.
- 2026-12-18: D-029: tercer mundo en x=736, gated por ELEPHANT; tres puertas de mundo en el salón.
- 2026-12-18: D-029: tercer mundo y cinco niveles nuevos; su puerta del salón se desbloquea al completar ELEPHANT.
- 2026-12-22: D-035: música relajante propia en las 4 salas del selector con crossfade de 0,8 s y fade-out al entrar en un nivel.
- 2026-12-22: D-036: fondo y paleta propios de las salas de Mundo 1 (jardín pastel) y Mundo 3 (galaxia); Salón y Mundo 2 conservan el centro de control y los assets legacy.
