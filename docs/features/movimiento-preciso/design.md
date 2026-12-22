# Movimiento preciso

**Status:** in progress · **Updated:** 2026-12-19 · [GDD](../../GDD.md) · [Implementation](implementation.md) · [Testing](testing.md)

Correr, saltar, doble salto, wall-slide y wall-jump tipo Meat Boy/Celeste con respuesta al tick, para que un niño de 8-11 años sienta control total (pilar 1). Sirve igual en niveles y en el salón de puertas.

## Rules
1. La física corre en el tick fijo de Arcade (60 Hz); coyote (0,10 s) y buffer (7/60 s) se acumulan como segundos por paso para comportarse igual en pantallas de 120 Hz.
2. Una pulsación de salto en personajes de plataforma se resuelve en este orden: pared → suelo/coyote → coyote de pared → salto aéreo si la configuración del personaje aún tiene cargas. KAI tiene 1 salto aéreo (×0,92); UNIT-7 tiene 0. Las cargas se renuevan al tocar suelo.
3. Soltar salto mientras sube corta la subida (salto variable); pulsar justo antes de aterrizar salta al aterrizar (buffer).
4. Sin dash. KAI usa doble salto y salto en paredes; UNIT-7 carga un impulso balístico en el suelo y se lanza al soltar SALTO, sin disparo aéreo ni doble salto, y conserva wall-jump. NOVA reemplaza todos los saltos (suelo/aire/pared) por un jetpack configurado en sus datos: mantener SALTO aplica empuje vertical hasta agotar un tanque de 0,66 s, que se recarga completo al apoyar en suelo.
5. Wall-slide lento constante (D-017): mientras el jugador está en el aire, en contacto con una pared y desciende, la caída queda limitada siempre a 180 px/s (astro ×0,65 = 117). No hay fases ni ciclos: es un único estado `sliding` predecible mientras dure el contacto; el jugador siempre desciende y nunca se queda colgado. **Mientras desliza se ignoran las flechas de dirección** (estilo Meat Boy): el contacto no se rompe ni se cancela el salto; en el aire libre las flechas vuelven a dirigir el movimiento. Aterrizar o hacer wall-jump limpia el estado. Wall-jump: pulsar salto en contacto con una pared salta siempre hacia el lado contrario a ella (`vx = ±620 px/s`, `vy = −1040 px/s`) con bloqueo de gobierno de 0,16 s que ignora la dirección hacia la pared para que el impulso horizontal no se cancele aunque se siga pulsando hacia ella; ventana de coyote de pared de 0,12 s.
6. Morir (peligro/enemigo/foso) respawn instantáneo en el último checkpoint activado, conservando velocidad cero y letras.
7. Los modificadores del personaje multiplican la base; se diseña cada nivel para ser completable con la base sin modificar.
8. **Animación y feedback por pose (D-016).** Cada personaje elige animación según su estado con prioridad wall-slide (`wall`) > aire subiendo (`jump`) / bajando (`fall`) > suelo en movimiento (`run`) > reposo (`idle`); el giro del doble salto, el squash al aterrizar, el estiramiento al correr y la inclinación/estiramiento del wall-slide se superponen como transformaciones. El controlador no reproduce sonidos ni crea partículas: emite eventos (`footstep` con índice 0..2, `jump`, `airJump`, `wallJump`, `land` con velocidad de impacto, `wallSlide`, `wallSlideEnd`) que `GameScene` traduce a SFX y partículas.
9. **Contorno del personaje (D-017).** Cada frame de los 3 personajes recibe al hornearse un contorno sólido de 1 px (cian claro `0x9df6ff`) pegado a la silueta mediante post-proceso de píxeles; no altera el dibujo ni la caja de colisión (52×72) y separa al personaje del fondo oscuro.
10. **Jetpack de NOVA (D-020/D-023/D-024).** Mantener SALTO activa empuje; no existe salto normal, doble salto ni wall-jump. Capacidad, empuje, velocidad ascendente, recarga y escape visual se definen en `CharacterData.jetpack`. El tanque se rellena al instante al aterrizar. Al deslizarse hacia abajo por una pared, soltar SALTO recarga a 1,5 s de combustible por segundo real; al mantener SALTO y la dirección opuesta a la pared, la propulsión puede separarla y lanzarla sin resolver un wall-jump. El HUD identifica `RECARGA PARED`. El mismo escape visual se muestra en el selector y en niveles.
11. **Impulso balístico de UNIT-7 (D-025).** Mantener SALTO en el suelo carga y al soltar dispara un impulso en la dirección indicada; el propulsor emite un fogonazo opuesto. Carga corta = impulso corto; al alcanzar el máximo, la carga se mantiene hasta soltar. No puede cargar ni disparar en el aire (no es doble salto); conserva wall-jump, incluido el coyote de pared. Carga, velocidades, dirección por defecto y efectos son configuración del personaje.
12. **Plataformas móviles (D-031).** Se desplazan por velocidad Arcade real (`moveSpeedTilesPerSecond × 64`), son `immovable`, sin gravedad y con fricción 1/1 para arrastrar al jugador en horizontal y sostenerlo en vertical. Al alcanzar cualquier extremo de su recorrido invierten la dirección (ping-pong) en `updateMovingPlatforms()`, llamado en cada `update()` de `GameScene`; el halo visual sigue a la plataforma. No se usan tweens de posición ni `setDirectControl`, que con pasos fijos y FPS bajos producían velocidades falsas y expulsaban al pasajero.

## Numbers
Derivados con `jump_tuner.py` (objetivo 3,5 tiles, 0,40 s al ápice, tile 64, 60 Hz) y retuneados a ritmo más pausado (D-013); el ápex-hang con salto mantenido añade altura real (~4,1 tiles):

| Name | Value | Unit | What to watch in playtests |
|---|---|---|---|
| Tile | 64 | px del mundo | La cámara a 1408×792 muestra 22×12,375 tiles (D-015) |
| Velocidad de carrera base | 380 (5,94 tiles/s; KAI ×1,10 = 418, UNIT-7 ×1,00 = 380, NOVA ×0,90 = 342) | px/s | Ritmo más pausado y tres velocidades de caminata distintas; los huecos de 3 tiles siguen siendo cómodos |
| Gravedad subiendo / bajando | 2800 / 5040 | px/s² | Arco corto/largo al pulsar |
| Velocidad de salto | 1120 | px/s (hacia arriba) | Ápex simulado ≈4,1 tiles con salto mantenido; doble salto ≈7,7 tiles |
| Coyote / buffer de salto | 6 / 7 | ticks (0,10 / 0,12 s) | Saltos perdidos en bordes |
| Caída máxima | 1150 | px/s | Túnel en suelos finos (mitad de tile por tick) |
| Doble salto: multiplicador | 0,92 | × velocidad de salto | Altura extra y alcance en huecos de 7 tiles |
| Wall-slide: caída máxima | 180 px/s (astro ×0,65 = 117), sin fases | px/s | Que se deslice lento y constante mientras toque la pared, sin tirones ni ciclos |
| Wall-jump: impulso X / Y | 620 / 1040 | px/s | Subida del pozo y salida clara hacia el lado contrario de la pared |
| Wall-jump: bloqueo de gobierno / coyote de pared | 0,16 / 0,12 | s | Que mantener pulsada la dirección hacia la pared no cancele el salto |
| NOVA: capacidad de tanque | 1,1 | s de empuje continuo | Que cruce un hueco de 7 tiles y no convierta el combustible en vuelo ilimitado |
| NOVA: fuerza / velocidad ascendente máxima | 7600 / 540 | px/s² / px/s | Que el empuje se note y sea controlable con pulsaciones cortas |
| NOVA: recarga soltando SALTO en pared | 1,5 | s de combustible / s real | Que pueda recuperar carga sin permitir vuelo infinito en pared |
| UNIT-7: saltos aéreos / control horizontal aéreo | 0 / ×1,47 (560 px/s absolutos) | cantidad / multiplicador sobre velocidad de carrera | Sin doble salto y con mayor alcance horizontal; conserva el alcance de 690 px del impulso cargado tras bajar su velocidad de caminata |
| UNIT-7: tiempo de carga / velocidad de lanzamiento | 0,72 / 620–1850 | s / px/s iniciales | A plena carga aumenta el alcance; el ángulo no reduce la potencia indicada por la barra |
| UNIT-7: ángulo y giro de apuntado | 0–75° / 105°/s | grados / grados por segundo | Barrido automático de ida y vuelta; soltar en el ángulo elegido y ver el rayo alineado con el disparo |
| Contorno del personaje | 1 px `0x9df6ff` pegado a la silueta | px | Que el personaje se lea nítido contra el fondo oscuro |
| Sprite de personaje | 72×80 (rejilla 36×40 ×2), 14 frames por personaje | px | Que las poses se lean nítidas y los pies queden plantados en la fila 39 de la rejilla |
| Animación idle | 7 frames (4 poses únicas + repeticiones de la base), 2360 ms, bucle | ms | Respiración/parpadeo sin distraer; pies fijos en el suelo |
| Animación run | 4 frames, 400 ms, bucle | ms | Zancada clara a 7 tiles/s |
| Animación jump / fall | 2 frames, 270 ms / 2 frames, 260 ms, bucle | ms | Distinguir ascenso de caída de un vistazo |
| Animación wall | 2 frames, 280 ms, bucle | ms | Leer el deslizamiento junto a la inclinación (0,09 rad) y estiramiento (0,94×1,07) |
| Eventos de feedback | `footstep` cada 0,23 s (índice 0..2), `land` con impacto > 250 px/s | — | Cadencia de pasos y golpe de aterrizaje naturales |

## Edge cases
- Pulsación de salto el mismo tick que aterriza: cuenta como buffer y salta.
- Durante el wall-slide el jugador siempre desciende a velocidad limitada (sin fases ni ciclos) mientras esté en contacto con la pared en el aire; nunca hay empujón lateral.
- Si suelta la dirección o se separa de la pared, el estado vuelve a `none` (evento `wallSlideEnd`) y cae libre; al volver a tocar una pared empieza un deslizamiento nuevo.
- Aterrizar o hacer wall-jump limpia el estado del wall-slide; pulsar salto en contacto con una pared siempre ejecuta wall-jump hacia el lado contrario (nunca doble salto) y usa la ventana de coyote de pared (0,12 s) si se pulsa justo después de separarse. Mantener pulsada la dirección hacia la pared durante el bloqueo de gobierno no frena ni invierte el impulso de salida.
- Huecos de 3 tiles se cruzan con salto simple; el hueco de 7 tiles puede usar el doble salto de KAI o el impulso cargado de UNIT-7. La completabilidad de UNIT-7 con el impulso nuevo debe comprobarse en la simulación de niveles.
- Pausa durante el coyote o el wall-slide: el reloj se congela con la escena.
- NOVA no puede saltar al presionar, hacer doble salto ni saltar de una pared; SALTO solo da empuje mientras se sostiene y queda combustible. Al aterrizar recarga el tanque completo; al morir reaparece con el tanque lleno.
- NOVA sin combustible debe poder recargar soltando SALTO mientras se desliza por una pared y ver `RECARGA PARED`; al mantener SALTO + dirección opuesta debe despegar sin activar salto/wall-jump. La recarga cesa al perder pared o al volver a usar el propulsor.
- UNIT-7 no tiene doble salto (`airJumps: 0`); el lanzamiento cargado reemplaza el salto estándar y aporta el alcance; el control aéreo ×1,25 sigue siendo un parámetro de dirección, no blindaje.
- UNIT-7 comienza a cargar solo con contacto con el suelo; durante la carga queda anclado. La carga (0–100 %) fija únicamente la magnitud de la velocidad inicial; apuntar no reduce esa potencia. ←/→ elige el lado; el ángulo barre automáticamente entre 0° (horizontal) y 75° (arriba), rebotando en los extremos. El rayo de puntos sigue ese barrido y al soltar SALTO el disparo usa exactamente el ángulo mostrado. A plena carga alcanza 1850 px/s; no puede volver a disparar en el aire y conserva el wall-jump.
- La animación de pose solo cambia cuando cambia el estado (no reinicia el frame en cada tick); si una animación no existe en el catálogo, el sprite vuelve a su textura base sin romper el movimiento. Al deshabilitar controles (`resetAt`, pausa, victoria) se detiene la animación y se restaura la textura base; `resetAt` limpia también giro, escala, tiempos de coyote/buffer y estado de wall-slide.
- `land` solo se emite cuando el impacto supera 250 px/s de caída (`lastAirVy`), de modo que un paso corto desde un escalón pequeño no suena ni lanza polvo de aterrizaje.

## Open questions
- [ASSUMPTION] Cuerpo del jugador 52×72 px dentro del tile de 64 (sprite 72×80); ajustar en playtest.

## History
- 2026-12-16: designed; números iniciales del tuner (ápex simulado −4,8 %: corregido al implementar con integrator mitad/paso o retune).
- 2026-12-16: resolución fijada en 1280×720 pixelart (D-009); el tile de 32 se mantiene.
- 2026-12-16: código M1 en `Player.ts` (ver implementation.md); ventanas en segundos acumulados en vez de stamps por tick, robusto a 120 Hz. Pendiente de playtest.
- 2026-12-16: tile 64 y velocidad 9 tiles/s (D-011); números rederivados con el tuner en tile 64.
- 2026-12-16: dash eliminado y retune a ritmo más pausado (D-013); wall-slide de un solo agarre para corregir el bloqueo en el pozo (D-014).
- 2026-12-18: zoom-out a 1408×792 y wall-slide cíclico agarre→resbalón→reagarre sin bloqueo (D-015); el jugador siempre desciende y el wall-jump sirve en ambas fases.
- 2026-12-18: animaciones por pose (idle/run/jump/fall/wall) y eventos de feedback para SFX/partículas (D-016); física y wall-slide sin cambios.
- 2026-12-18: wall-slide cíclico reemplazado por deslizamiento lento constante (`sliding`, 180 px/s; astro 117) y wall-jump siempre hacia el lado contrario con bloqueo de gobierno que ignora la dirección hacia la pared (D-017); contorno cian de 1 px en los personajes.
- 2026-12-18: D-030 amplía UNIT-7 a 0–75° y 1850 px/s al 100 %; se valida un alcance estimado de 690 px frente a 402 px de la configuración anterior bajo la misma simulación 60 Hz y control aéreo.
- 2026-12-19: D-031 corrige el movimiento de las plataformas móviles (velocidad Arcade + ping-pong en `updateMovingPlatforms()`, sin tween/`setDirectControl`) tras el playtest de MOON; DOG, SUN, MOON y APPLE rediseñados con tramos verticales y probados en 4 sesiones de navegador (todos completados con 0 muertes).
