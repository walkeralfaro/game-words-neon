# Word Jump: documentación interactiva {#word-jump-docs}

Word Jump es un plataformero 2D de precisión para aprender inglés: en cada nivel recoges las letras de una palabra para abrir la puerta de salida. Reúne 15 niveles en 3 mundos, 3 personajes con movimiento propio y guardado local; todos los gráficos y el audio se generan por código.

- **Bucle:** corre, salta, hace doble salto y salta entre paredes; cada letra completa un hueco del HUD y abre la puerta.
- **Progresión:** 3 mundos de 5 niveles; UNIT-7 llega tras SUN, NOVA y el Mundo 2 tras APPLE, y el Mundo 3 tras ELEPHANT.
- **Primeros seis niveles:** CAT y DOG enseñan saltos básicos; SUN y MOON, chimeneas de wall-jump; APPLE y HOUSE, pilar, timing y meta elevada (D-034).
- **Stack:** Phaser 4.3, TypeScript y Vite; el contenido vive en `src/game/data/`, el guardado en `localStorage` y la verificación en `npm run verify:*`.

@answer scope="Juego completo · 15 niveles · 3 personajes · Phaser 4.3"
@meta locale=es style=product repo_url="https://github.com/walkeralfaro/game-words-neon" repo_revision="c5158b5657a3396273fa35c54917b7d2bfbce924"

@source gdd-overview title="GDD: resumen, alcance y pilares" path=docs/GDD.md lines=5:31
@source gdd-characters title="GDD: personajes y desbloqueo" path=docs/GDD.md lines=53:61
@source gdd-worlds title="GDD: los tres mundos y los 15 niveles" path=docs/GDD.md lines=63:93
@source gdd-flow title="GDD: pantallas, flujo y audio" path=docs/GDD.md lines=95:100
@source gdd-pending title="GDD: peligros pendientes (sierras y enemigos)" path=docs/GDD.md lines=44:44
@source gdd-d034 title="GDD D-034: rediseño de los niveles 1–6" path=docs/GDD.md lines=146:146
@source arch-overview title="Arquitectura: escenas y flujo" path=docs/ARCHITECTURE.md lines=13:25
@source arch-map title="Arquitectura: mapa de módulos" path=docs/ARCHITECTURE.md lines=27:54
@source arch-conventions title="Arquitectura: convenciones, audio y assets" path=docs/ARCHITECTURE.md lines=56:65
@source arch-tooling title="Arquitectura: pruebas y herramientas" path=docs/ARCHITECTURE.md lines=67:74
@source levels-rules title="levels.ts: helpers de geometría" path=src/game/data/levels.ts lines=8:24
@source verify-rules title="verify-progression.mjs: reglas de los niveles 1–6" path=scripts/verify-progression.mjs lines=199:282
@source verify-blueprints title="verify-progression.mjs: invariantes por plano" path=scripts/verify-progression.mjs lines=284:388
@source chars-tuning title="characters.ts: movimiento base y personajes" path=src/game/data/characters.ts lines=11:140
@source save-store title="SaveStore: clave, desbloqueos y estrellas" path=src/game/systems/SaveStore.ts lines=5:55
@source save-parse title="SaveStore: carga tolerante a datos corruptos" path=src/game/systems/SaveStore.ts lines=102:148
@source save-result title="SaveStore: registro de resultado y desbloqueos" path=src/game/systems/SaveStore.ts lines=249:288
@source package-scripts title="package.json: scripts del proyecto" path=package.json lines=1:20
@source main-entry title="main.ts: arranque de Phaser y gate táctil" path=src/main.ts lines=9:45

## ¿Cómo funciona el bucle de una partida? {#game-loop}

`BootScene` prepara recursos; `SelectorScene` muestra el salón y las salas de mundo; `GameScene` ejecuta un nivel. Al completar la palabra, la puerta llama a `SaveStore` y el siguiente nivel queda abierto.[](source:arch-overview)

@workflow id=game-loop-diagram title="Del salón a la siguiente palabra"
| role frontend | Pantalla y jugador |
| role backend | Lógica y recursos |
| role database | Progreso guardado |
| boot | BootScene carga recursos | backend | source:arch-overview |
| hall | Salón: elegir mundo | frontend | source:arch-overview |
| world | Sala: elegir nivel | frontend | source:arch-overview |
| level | Jugar el nivel | frontend | source:gdd-overview |
| letters | Recoger las letras | backend | source:gdd-overview |
| complete | ¿Palabra completa? | backend | source:gdd-overview |
| door | Abrir la puerta | backend | source:gdd-overview |
| save | Guardar y desbloquear | database | source:save-result |
| boot > hall | recursos listos |
| hall > world | elige mundo |
| world > level | elige nivel |
| level > letters | |
| letters > complete | |
| complete > letters | faltan letras |
| complete > door | palabra completa | emphasis |
| door > save | |
| save > world | siguiente nivel |

@steps id=game-loop-steps
| boot-load | BootScene carga recursos | Hornea texturas, fuente 5×7 y animaciones; sintetiza 22 clips de audio y espera a `DECODED_ALL` o a un límite de 4 s. | game-loop-diagram | boot |
| hall-room | Salón: elegir mundo | Tiene tres puertas a mundos; el podio elige personaje y el libro repasa las palabras aprendidas. | game-loop-diagram | hall |
| world-room | Sala: elegir nivel | Muestra cinco puertas con estrellas y candado; un salto confirma la puerta enfocada. | game-loop-diagram | world |
| play-level | Jugar el nivel | El jugador corre, salta y recoge letras; los tótems fijan el punto de reaparición. | game-loop-diagram | level |
| collect-letters | Recoger las letras | Cada letra ocupa su hueco del HUD y se pronuncia la primera vez que aparece. | game-loop-diagram | letters |
| word-check | ¿Palabra completa? | Si faltan letras, la puerta sigue cerrada y avisa cuántas quedan. | game-loop-diagram | complete |
| open-door | Abrir la puerta | Al completar la palabra se abre la puerta, suena la victoria y se pronuncian palabra y traducción. | game-loop-diagram | door |
| persist-result | Guardar y desbloquear | `recordLevelResult` guarda estrellas, mejores marcas y palabras aprendidas, y avanza el desbloqueo. | game-loop-diagram | save |

Las letras se recogen en orden libre y las repetidas son objetos separados; al morir se conservan, pero salir del nivel abandona el intento.[](source:gdd-flow)

## ¿Qué personaje elegir y cómo se juega? {#characters}

KAI es el personaje inicial y el más equilibrado. UNIT-7 y NOVA cambian el salto por habilidades propias, pero ningún nivel exige un personaje concreto.[](source:gdd-overview)

| Personaje | Movimiento | Desbloqueo |
|---|---|---|
| **KAI** | Salto variable, doble salto y wall-jump. Velocidad +8 %. | Desde el inicio. |
| **UNIT-7** | Carga con SALTO en el suelo y suelta para lanzarte de 620 a 1850 px/s; el ángulo barre de 0° a 75°. Sin doble salto; conserva wall-jump. | Al completar SUN (nivel 3). |
| **NOVA** | Jetpack de 0,66 s con SALTO; sin saltos ni wall-jump. Recarga al aterrizar o al soltar SALTO deslizando por pared. | Al completar APPLE (nivel 5). |

KAI y UNIT-7 hacen wall-jump siempre hacia el lado contrario. El wall-slide limita la caída a 180 px/s, y en NOVA a 117 px/s; el coyote dura 0,10 s y el buffer de salto 7/60 s.[](source:chars-tuning)

| Acción | Teclado | Mando o táctil |
|---|---|---|
| Mover | Flechas o `A` / `D` | Stick o cruceta; botones ◀ ▶ |
| Saltar o confirmar | `Espacio`, `Z` o `K` | Botón `A`; botón contextual `SALTO`, `CARGAR` o `JETPACK` |
| Pausa | `ESC` o `P` | Start; botón `II` en táctil |
| Silenciar | `M` | Badge de sonido del HUD |
| Reiniciar nivel | `R` | No hay botón táctil directo |
| Salir a la sala | `Q` | Botón `SALIR A LA SALA` en pausa |

Las puertas, el libro y los pedestales se confirman con SALTO; alejarse cancela la elección de personaje.[](source:gdd-characters)

@callout level=note title="Desbloqueos y estrellas"
- Completar un nivel abre el siguiente en orden. El Mundo 2 se abre con APPLE y el Mundo 3 con ELEPHANT.
- Las estrellas dependen de las muertes: 3 con cero, 2 con una a tres y 1 con más de tres.
- El guardado usa la clave `wordjump.save.v1` y tolera JSON corrupto o almacenamiento bloqueado.[](source:save-store)

## ¿Cómo se reparten los tres mundos y las 15 palabras? {#worlds}

Cada nivel tiene una palabra en inglés y su traducción. Los seis primeros niveles adaptan los tres planos de `docs/levels_images/levels1.png` con las reglas de geometría de D-034.[](source:gdd-d034)

**Mundo 1 — Mi jardín** (enseña a jugar con la palabra):

| # | Palabra | Foco |
|---|---|---|
| 1 | CAT (gato) | Plano 1: salida elevada, doble salto seguro, fosos de 2 y 3 tiles, tótem y escalera con pinchos. |
| 2 | DOG (perro) | Variante del plano 1: salto alto/corto, tótem, fosos, escalones con pinchos y salto final. |
| 3 | SUN (sol) | Plano 2: chimenea de muros de 1 tile, tótem elevado, descenso flotante, pinchos y muro final. |
| 4 | MOON (luna) | Variante del plano 2: puente móvil sobre cráter de pinchos, chimenea, descenso y pinchos. |
| 5 | APPLE (manzana) | Plano 3: campo de pinchos, plataformas, pilar de wall-kick, móvil de timing y muro final; la P va duplicada. |

**Mundo 2 — Mi ciudad** (combina todo con palabras más largas):

| # | Palabra | Foco |
|---|---|---|
| 6 | HOUSE (casa) | Versión larga del plano 3: dos fosos, pilar, campo de pinchos con móvil, pinchos de suelo y muro final. |
| 7 | WATER (agua) | Plataformas móviles verticales y checkpoint extra. |
| 8 | FRIEND (amigo) | Ruta no lineal: las letras se pueden recoger en varios órdenes. |
| 9 | SCHOOL (escuela) | Nivel largo con todo combinado y un atajo opcional con estrella. |
| 10 | ELEPHANT (elefante) | Final del mundo: 8 letras y todo el repertorio. |

**Mundo 3 — Galaxia peligrosa** (más dificultad por tramos):

| # | Palabra | Foco |
|---|---|---|
| 11 | ROCKET (cohete) | Primeras brechas largas, paredes con láseres y salto de UNIT-7 a plena carga. |
| 12 | BRIDGE (puente) | Islas estrechas, pinchos de pared y plataforma móvil opcional. |
| 13 | PLANET (planeta) | Letras elevadas, plataformas de una dirección y rutas con más altura. |
| 14 | ROBOT (robot) | Saltos encadenados, plataformas móviles y láseres en suelo y pared. |
| 15 | GALAXY (galaxia) | Tramo final: paredes con pinchos, saltos cargados y varios checkpoints. |

Los niveles 1 a 6 cambian su geometría respecto a versiones anteriores; los niveles 7 a 15 mantienen sus datos.[](source:gdd-worlds)

## ¿Qué reglas geométricas siguen los niveles 1–6? {#level-design}

Los niveles son datos (`LevelData`) y los seis primeros siguen tres planos: saltos básicos, chimeneas de wall-jump y pilar con timing. Estos helpers fijan las reglas comunes de geometría.[](source:levels-rules)

@code id=level-helpers-code source=levels-rules language=ts

| Regla | Cómo se cumple |
|---|---|
| Muro de un tile | `WALL_WIDTH = 1`; `wall(col, topRow, feetRow)` crea un sólido de ancho 1. CAT y DOG no usan muros. |
| Base exacta | El muro acaba en `y + h = feetRow` sobre una plataforma pisable y no solapa suelos ni otras plataformas. |
| Terreno al fondo | `terrain` y `pitFloor` llegan a la fila 28; solo los muros sólidos acaban antes del fondo del mundo. |
| Checkpoints espaciados | En los seis primeros hay de 1 a 3 por nivel, separados al menos 12 tiles y a 3 tiles o más de cualquier pincho de suelo. |
| Enseñanza antes del reto | Cartel de doble salto antes de la letra de práctica en CAT y SUN; salto variable y tótem antes de peligros y checkpoint en DOG. |

`npm run verify:progression` valida estas reglas, además de palabras, letras, peligros, desbloqueos y el alcance de UNIT-7.[](source:verify-rules)

@callout level=warning title="Errores que bloquea la verificación"
- Muros de ancho distinto, muros que atraviesan el suelo o plataformas solapadas.
- Checkpoints repetidos, demasiado juntos o pegados a pinchos de suelo.
- Letras enterradas en sólidos, peligros mal montados o puertas y carteles sin apoyo.

## ¿Qué muestran los planos originales? {#blueprints}

`docs/levels_images/levels1.png` reúne tres planos de referencia que inspiraron los niveles 1 a 6. Cada plano se adapta con muros de un tile, terreno anclado al fondo y checkpoints espaciados.[](source:gdd-d034)

@image id=blueprints-image path=levels1.png alt="Tres planos de referencia: Intro & Basic Jumps, Wall-Jump Chimneys y Momentum & Rotating Saws" caption="Planos de referencia para los niveles 1–6 (D-034)."

| Plano | Niveles | Mecánica central |
|---|---|---|
| Intro & Basic Jumps | CAT y DOG | Fosos cortos, escalones, pinchos y práctica de doble salto. |
| Wall-Jump Chimneys | SUN y MOON | Chimenea de paredes, salida elevada, descenso flotante y muro final. |
| Momentum & Rotating Saws | APPLE y HOUSE | Campo de pinchos, pilar de wall-kick, plataforma móvil y salto final. |

@callout level=note title="Sierras todavía no implementadas"
El tercer plano se titula «Rotating Saws», pero el juego usa pinchos láser como peligro. Las sierras y los enemigos siguen en la lista de ideas del GDD.[](source:gdd-pending)

## ¿Cómo encajan escenas, datos y sistemas? {#architecture}

La entrada inicializa el gate táctil y registra tres escenas. `BootScene` carga recursos, `SelectorScene` gestiona el salón y las salas, y `GameScene` ejecuta un nivel con los sistemas compartidos.[](source:arch-overview)

@architecture id=runtime-architecture title="Escenas, datos y sistemas de Word Jump"
| role frontend | Entrada y escenas |
| role backend | Datos y sistemas |
| role database | Guardado local |
| role external | APIs del navegador |
| gate | Gate táctil | frontend | source:main-entry |
| boot | BootScene | frontend | source:arch-overview |
| selector | Salón y salas | frontend | source:arch-overview |
| game | GameScene | frontend | source:arch-overview |
| data | Datos de contenido | backend | source:arch-map |
| systems | Sistemas compartidos | backend | source:arch-map |
| save | localStorage | database | source:save-store |
| browser | TTS y Web Audio | external | source:arch-conventions |
| gate > boot | gesto táctil | emphasis |
| boot > selector | recursos listos |
| selector > game | abre nivel | emphasis |
| game > selector | completa o sale |
| boot > systems | hornea texturas y audio |
| selector > data | lee mundos y personajes |
| game > data | lee nivel y palabra |
| selector > systems | usa entrada, HUD y audio |
| game > systems | usa LevelBuilder, Player y HUD |
| selector > save | lee progreso |
| game > save | registra resultado | emphasis |
| selector > browser | pronuncia palabras |
| game > browser | TTS y SFX |

@steps id=architecture-steps
| gate-step | Gate táctil | Detecta dispositivos táctiles, pide pantalla completa en landscape y muestra un fallback si la API falla. | runtime-architecture | gate |
| boot-step | BootScene | Genera texturas, fuente 5×7, animaciones y audio procedural; después abre el salón. | runtime-architecture | boot |
| selector-step | Salón y salas | Dibuja puertas, podio y libro; confirma la interacción con un salto nuevo. | runtime-architecture | selector |
| game-step | GameScene | Construye el nivel desde `LevelData`, atiende letras, tótems, peligros y puerta, y guarda el resultado. | runtime-architecture | game |
| data-step | Datos de contenido | `levels.ts`, `words.ts`, `characters.ts` y `worlds.ts` describen todo el contenido sin tocar escenas. | runtime-architecture | data |
| systems-step | Sistemas compartidos | `LevelBuilder`, `Player`, `Hud`, `GameAudio` y `SaveStore` se reutilizan en salas y niveles. | runtime-architecture | systems |
| save-step | localStorage | Guarda `wordjump.save.v1` y tolera JSON corrupto o almacenamiento bloqueado. | runtime-architecture | save |
| browser-step | TTS y Web Audio | `speechSynthesis` pronuncia en `en-US` y Phaser reproduce los WAV procedurales. | runtime-architecture | browser |

La voz es opcional: si `speechSynthesis` falta o falla, el juego sigue sin pronunciar texto. Sin WebAudio, el arranque también continúa en silencio.[](source:save-parse)

## ¿Cómo se ejecuta, verifica y publica? {#dev}

El proyecto usa Vite y expone los scripts en `package.json`. El build deja el juego en `dist/` y copia los archivos de `public/`, incluida esta documentación en `public/docs/index.html`.[](source:package-scripts)

```bash
npm install
npm run dev
npm run build
npm run verify:progression
npm run verify:mobile-gate
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta el servidor de desarrollo de Vite. |
| `npm run build` | Ejecuta `tsc` y genera el build de producción en `dist/`. |
| `npm run verify:progression` | Valida 15 niveles, mundos, palabras, letras, peligros, desbloqueos, alcance de UNIT-7 y reglas de los niveles 1–6. |
| `npm run verify:mobile-gate` | Comprueba el gate táctil, el fullscreen con fallback y `scrollFactor(0)` en controles y HUD. |

@facts id=stack-facts
| Motor | Phaser 4.3.0 con Arcade Physics (`fixedStep: false`) |
| Lenguaje y build | TypeScript estricto y Vite 8 |
| Resolución | 1408×792 lógica, `pixelArt: true`, tile de 64 px |
| Assets | Texturas, fuente 5×7, 20 SFX y 2 capas de música generados por código |
| Guardado | `localStorage` con la clave `wordjump.save.v1` |

@callout level=warning title="Verificación en navegador"
El proyecto no ejecuta pruebas en navegador salvo petición explícita. `verify:progression`, `verify:mobile-gate` y `build` cubren datos, geometría y contratos; la revisión visual, de audio y de sensaciones requiere autorización.[](source:arch-tooling)

- [ ] `npm run verify:progression` termina sin errores.
- [ ] `npm run verify:mobile-gate` termina sin errores.
- [ ] `npm run build` genera `dist/` correctamente.
- [ ] Abrir el juego en navegador solo si la tarea lo autoriza.
