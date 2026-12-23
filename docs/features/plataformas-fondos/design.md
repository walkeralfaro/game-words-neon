# Plataformas y fondos (look propio por mundo)

**Status:** done · **Updated:** 2026-12-22 · [GDD](../../GDD.md) · [Implementation](implementation.md) · [Testing](testing.md)

Cada mundo tiene identidad visual propia en sus niveles y en su sala de selección (D-036), sin salir del arte 100 % procedural (D-007). Mundo 1 es un jardín pastel diurno, Mundo 3 es espacio profundo y **Mundo 2 y el Salón de Palabras conservan exactamente el look neón nocturno actual**: mismos temas, claves de textura, valores y comportamiento.

## Rules
1. **Tema por mundo en datos.** `BackgroundThemeData` admite opcionalmente `skyId`, `skyStops` (degradado tramado), `hazeColor` y `hazeAlpha`; sin esos campos se usan los valores legacy (cielo nocturno, neblina `0x0a0620` al 0,28, luna visible). `WorldData.theme` define el fondo de los niveles y `WorldData.roomTheme` el de la sala del mundo.
2. **Paleta de tiles por mundo.** `getWorldVisuals(worldId)` devuelve `WorldVisualTheme`: `topVariants` (3 remates de plataforma), `body`, `wallBody`, `oneway`, `moving`, `bulkhead` y los colores de halo `solidGlow`, `onewayGlow`, `movingGlow`. `WORLD_VISUALS.world2 === HALL_VISUALS` conserva las claves legacy (`platform-top-0..2`, `platform-body`, `platform-top-oneway`, `platform-moving`, `room-bulkhead`) y los halos cian/magenta originales.
3. **Mundo 1 · Mi Jardín (día pastel acogedor).**
   - Fondo: cielo degradado azul-verde-crema, sin luna; capas parallax `bg-garden-far` (nubes y colinas lejanas), `bg-garden-mid` (colinas, árboles y arbustos) y `bg-garden-near` (seto con flores), con neblina verde suave (`0x16382a`, 0,14 en niveles / 0,12 en sala).
   - Plataformas: remates `garden-platform-top-0..2` (tierra/madera clara con hierba, flores y vetas), cuerpo `garden-platform-body`, one-way `garden-platform-top-oneway` (tabla/hoja que no llena todo el tile), móvil `garden-platform-moving` con detalles vegetales y bulkhead de sala `garden-room-bulkhead` (madera clara con enredaderas).
   - Paredes: `garden-wall-body`, piedra clara con hiedra/musgo y cuerpo vertical propio; nunca usan el remate superior de plataforma.
   - Halos: sólido `0x9be38b`, one-way `0xffc857`, móvil `0x7fe8e0`.
4. **Mundo 3 · Galaxia Peligrosa (espacio profundo).**
   - Fondo: cielo profundo con bandas de nebulosa violeta/cian, sin luna; capas `bg-galaxy-far` (nebulosas, estrellas y planetas), `bg-galaxy-mid` (planetas, asteroides y siluetas alienígenas) y `bg-galaxy-near` (crestas/siluetas alienígenas y cristales), con neblina `0x050818` (0,26 en niveles / 0,22 en sala).
   - Plataformas: remates `galaxy-platform-top-0..2` (metal oscuro/cristal con cantos cyan-violeta), cuerpo `galaxy-platform-body`, one-way `galaxy-platform-top-oneway` (estante de cristal translúcido con alfa < 1 y transparencia bajo la losa), móvil `galaxy-platform-moving` con células de energía y bulkhead de sala `galaxy-room-bulkhead` (aleación con nervios verticales y cristales).
   - Paredes: `galaxy-wall-body`, aleación cósmica con nervios verticales y cristales incrustados en su propio cuerpo vertical.
   - Halos: sólido `0x8b6cff`, one-way `0x38e8ff`, móvil `0x62ffd0`.
5. **Paredes vs. plataformas.** En datos, las paredes geométricas de Mundo 1 y Mundo 3 llevan `role: 'wall'` (helpers `wall()`/`wallSpan()`); `LevelBuilder` elige `wallBody` antes que el remate superior y nunca cambia el tamaño, la posición ni la colisión del cuerpo Arcade. Las plataformas normales mantienen remate superior solo en las filas expuestas y cuerpo debajo. Los dos pilares de `m2-school`/`m2-elephant` no se marcan para no tocar datos de Mundo 2.
6. **Mundo 2 · Mi Ciudad y Salón de Palabras intactos.** Niveles de Mundo 2: mismo `WORLD2_THEME` (`bg-stars`/`bg-far`/`bg-near`, luna y neblina por defecto), mismas claves de plataforma y mismos halos cian/magenta. Sala de Mundo 2: `SELECTOR_THEME` (fondo de centro de control) y `HALL_VISUALS`. Salón de Palabras: `SELECTOR_THEME` + `HALL_VISUALS`.
7. **Salas de mundo.** `SelectorScene` usa `world.roomTheme` y `getWorldVisuals(world.id)` para el fondo, el suelo, los pedestales y los bulkheads; cambian de aspecto las salas de Mundo 1 y Mundo 3, mientras Salón y Mundo 2 mantienen el centro de control.
8. **Sin cambios fuera de alcance.** No cambian HUD, personajes, checkpoints, letras, puertas, carteles, pinchos/láseres, partículas, física, geometría, audio ni guardado. Solo los halos de plataforma de Mundo 1/3 se adaptan a su paleta.
9. **Horizonte sin cortes y repetición sin costuras (D-038).** Las capas de horizonte (`bg-garden-far/mid/near`, `bg-galaxy-far/mid/near`, `bg-far`, `bg-near`) disuelven su borde inferior con un dither ordenado 4×4 de 2 px por celda: 40 px en capas lejanas/medias y 36 px en cercanas. Así, cuando un pozo deja ver por debajo del horizonte, la capa se funde con la siguiente o con el cielo en lugar de terminar en una línea horizontal dura. Los edificios legacy de Mundo 2 (`bg-far`, `bg-near`) se redibujan con márgenes transparentes de 4 px en ambos bordes laterales para que el `TileSprite` repita sin costura; las capas nuevas ya eran periódicas. Las capas `bg-control-*` del Salón y la sala de Mundo 2 no se desvanecen: son estructura de la sala y el suelo tapa su borde.

## Numbers
| Name | Value | Unit | What to watch in playtests |
|---|---|---|---|
| Rejilla de tiles | 32×32 dibujada y horneada ×2 → 64×64 | px | Que remates, cuerpo y pared encajen sin costuras |
| Variantes de remate | 3 por mundo (`top-0..2`) elegidas por `(tx*7 + ty*13) % 3` | — | Variación sin ruido visual |
| Capas parallax | 3 (`far`/`mid`/`near`) por mundo | — | Profundidad legible; scroll creciente far < mid < near |
| Scroll en niveles (M1/M3) | 0,06 / 0,22 / 0,42 | factor | Que el fondo no compita con las plataformas |
| Scroll en salas (M1/M3) | 0,035 / 0,10 / 0,18 | factor | Desplazamiento sutil al caminar |
| Neblina M1 | `0x16382a` a 0,14 (nivel) / 0,12 (sala) | RGBA/alpha | Que el verde suavice sin apagar el primer plano |
| Neblina M3 | `0x050818` a 0,26 (nivel) / 0,22 (sala) | RGBA/alpha | Que el espacio profundo mantenga contraste de plataformas |
| Halos M1 | sólido `0x9be38b`, one-way `0xffc857`, móvil `0x7fe8e0` | hex | Que se distingan tipos de plataforma |
| Halos M3 | sólido `0x8b6cff`, one-way `0x38e8ff`, móvil `0x62ffd0` | hex | Que se distingan tipos de plataforma |
| Alpha del one-way de cristal M3 | < 1 (`rectA`) | alpha | Que se lea translúcido y deje ver el fondo |
| Fundido inferior de horizontes | 40 px (far/mid) / 36 px (near) | px de pantalla | Que el horizonte se disuelva en el cielo/pozos sin una línea dura |
| Margen lateral legacy M2 | 4 px transparentes por borde | px | Que `bg-far`/`bg-near` repitan sin costura horizontal |
| Assets externos | 0 archivos | — | Todo horneado con `Graphics.generateTexture` |

## Edge cases
- **World 2 o Salón sin campos nuevos:** `BackgroundFactory` aplica los defaults legacy (cielo nocturno, luna visible, neblina `0x0a0620`/0,28) y `HALL_VISUALS`; el resultado debe ser idéntico al anterior.
- **Pared de Mundo 1/3 con remate en la fila superior:** el rol `'wall'` tiene prioridad sobre `isTop`, así que todas las celdas de la pared usan `wallBody`; la geometría y colisión no cambian.
- **Móvil/one-way de Mundo 2:** siguen resolviéndose a claves legacy porque su paleta es `HALL_VISUALS`; los halos de Mundo 2 no se tocan.
- **Textura de cielo por `skyId`:** el cielo tramado se cachea por `skyId` (`bg-sky-garden`, `bg-sky-galaxy`); sin `skyId` se usa el `skyColor` numérico como antes (compatibilidad legacy).
- **Paredes de Mundo 2 sin `role`:** los pilares existentes de `m2-school`/`m2-elephant` se dejan sin marcar deliberadamente para no alterar datos de Mundo 2; su render legacy no cambia.
- **One-way de cristal con transparencia:** el área bajo el estante debe quedar transparente; no se rellena el tile completo de 32×32.
- **Salas sin cielo visible:** `SELECTOR_THEME` mantiene `showSky: false`; las salas de Mundo 1/3 muestran el cielo de su mundo con sus mismos stops.
- **Pozos que exponen el horizonte:** el fade tramado de las capas de horizonte evita el corte horizontal; en salas el suelo tapa el borde inferior cercano, pero el fundido queda visible como transición suave sobre el suelo. Las capas de centro de control no se tocan.
- **Mundo 2 sin cambios de tema ni paleta:** la mejora D-038 solo recorta 4 px los extremos de los edificios para cerrar la costura del tile; claves, colores, alphas, factores y estructura siguen intactos.

## Open questions
- [ASSUMPTION] El seto cercano de Mundo 1 forma una banda horizontal detrás de las puertas; si en un futuro playtest visual se percibe demasiado marcada, se puede suavizar su opacidad o altura sin cambiar claves.
- [ASSUMPTION] Las siluetas alienígenas son decorativas y estáticas en el parallax; no se prevén animaciones de fondo en M3.

## History
- 2026-12-22: diseñado e implementado (D-036): temas de fondo y paletas procedurales para Mundo 1 y Mundo 3, roles `wall`, halos por paleta y preservación exacta de Mundo 2/Salón; verificado con `verify:world-visuals`, build/regresiones y 3 sesiones de navegador.
- 2026-12-22: revisión y pulido de parallax de los tres mundos (D-038): fundido inferior tramado en las capas de horizonte y márgenes transparentes en los edificios legacy de Mundo 2 para eliminar costuras horizontales; verificado con `verify:world-visuals` (450 checks) y una sesión de navegador con 21 capturas.
