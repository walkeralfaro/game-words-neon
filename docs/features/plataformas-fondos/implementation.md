# Plataformas y fondos: implementation

**Updated:** 2026-12-22 · [Design](design.md) · [Testing](testing.md) · [Architecture](../../ARCHITECTURE.md)

## Approach
Todo el arte nuevo se dibuja por código en `TextureFactory` con `Graphics` y se hornea con `Graphics.generateTexture` en `Boot` (rejilla 32×32 escalada ×2), sin archivos externos. Los temas viven en datos (`worlds.ts`), la paleta de tiles/halos en un registro por mundo (`worldVisuals.ts`) y los consumidores (`LevelBuilder`, `SelectorScene`, `BackgroundFactory`) no contienen claves ni colores de mundo hardcodeados. `BackgroundFactory` amplía su generador de cielo tramado y su neblina con campos opcionales, manteniendo los defaults legacy para Mundo 2, Salón y cualquier tema existente. Las paredes de niveles de Mundo 1/3 se marcan en datos con `PlatformData.role: 'wall'`; `LevelBuilder` decide la textura por rol antes que por remate y respeta el cuerpo Arcade original. D-038 añade en `TextureFactory` el helper `fadeTextureBottom`, que aplica un dither ordenado 4×4 (celdas de 2 px, igual que el cielo) a las últimas 40 px de `bg-far`/`bg-garden-far`/`bg-garden-mid`/`bg-galaxy-far`/`bg-galaxy-mid` y a las últimas 36 px de `bg-near`/`bg-garden-near`/`bg-galaxy-near`; además los edificios legacy de `bg-far`/`bg-near` dejan 4 px transparentes en cada borde lateral para que el `TileSprite` repita sin costura.

## Code map
| File / module | Role in this feature |
|---|---|
| `src/game/types.ts` | `BackgroundThemeData` con `skyId?`, `skyStops?`, `hazeColor?`, `hazeAlpha?`; `WorldVisualTheme`; `WorldData.roomTheme`; `PlatformData.role?: 'wall'` |
| `src/game/data/worlds.ts` | `WORLD1_THEME`/`WORLD1_ROOM_THEME`, `WORLD2_THEME` (intacto), `WORLD3_THEME`/`WORLD3_ROOM_THEME`, `SELECTOR_THEME` (intacto) y asignación `theme`/`roomTheme` en `WORLDS` |
| `src/game/data/worldVisuals.ts` | `HALL_VISUALS` legacy (Salón/Mundo 2), `WORLD_VISUALS` con claves `garden-*`/`galaxy-*` y colores de halo, `getWorldVisuals()` |
| `src/game/data/levels.ts` | Helpers `wall()`/`wallSpan()` que añaden `role: 'wall'` a las paredes de Mundo 1/3 sin cambiar geometría; pilares de Mundo 2 sin tocar |
| `src/game/systems/TextureFactory.ts` | Paletas y funciones de dibujo procedurales: `drawGardenTop/Body/WallBody/OnewayTop/Moving/Bulkhead`, `drawGalaxyTop/Body/WallBody/OnewayTop/Moving/Bulkhead`, `drawGardenFar/Mid/Near`, `drawGalaxyFar/Mid/Near`, helpers `rectA`, `drawFlower`, `drawCrystal`, `drawCloud`, `drawHillBand`, `drawGardenTree`, `drawSoftNebula`, `drawAlienSpire`, `drawGalaxyAsteroid`; horneado de las 16 texturas de tiles/bulkhead y 6 capas de fondo; claves legacy intactas; `fadeTextureBottom` (dither inferior de horizontes) y márgenes transparentes de 4 px en `bg-far`/`bg-near` (D-038) |
| `src/game/systems/BackgroundFactory.ts` | Cielo tramado con `skyStops` y caché por `skyId` (fallback `SKY_STOPS`/`skyColor`), neblina con `hazeColor`/`hazeAlpha` (defaults `0x0a0620`/`0.28`), `showSky`/`showMoon` por defecto true |
| `src/game/systems/LevelBuilder.ts` | Resuelve `getWorldVisuals(level.worldId)`; elige `oneway` / `wallBody` (si `p.role === 'wall'`) / `topVariants[...]` (si `isTop`) / `body`; halos aditivos con `solidGlow`/`onewayGlow`/`movingGlow`; sin cambios de física |
| `src/game/scenes/SelectorScene.ts` | `this.visuals` = `getWorldVisuals(world.id)` o `HALL_VISUALS`; `roomTheme` = `world.roomTheme` o `SELECTOR_THEME`; suelo, pedestales y bulkheads con claves de la paleta activa |
| `scripts/verify-world-visuals.mjs` | 450 checks: legacy exacto, stops/neblina/capas por mundo, claves procedurales, roles `wall` y orden en `LevelBuilder`, paletas de halo, pulido de parallax (fade de horizontes, márgenes legacy y actualización horizontal/vertical) y ausencia de hardcodes legacy/de assets externos |

## Data and config
- **Temas (`worlds.ts`):**
  - Mundo 1: `skyId: 'garden'`, 7 stops (azul → crema → verde), `showMoon: false`, `hazeColor: 0x16382a`, `hazeAlpha: 0.14`; capas `bg-garden-far/mid/near` con scroll 0,06/0,22/0,42 y y 40/190/310. Sala: mismos stops, `hazeAlpha: 0.12`, scroll 0,035/0,10/0,18 y y 60/270/490.
  - Mundo 3: `skyId: 'galaxy'`, 8 stops (azul profundo → violeta → cian → azul), `showMoon: false`, `hazeColor: 0x050818`, `hazeAlpha: 0.26`; capas `bg-galaxy-far/mid/near` con scroll 0,06/0,22/0,42 y y 24/190/310. Sala: mismos stops, `hazeAlpha: 0.22`, scroll 0,035/0,10/0,18 y y 60/280/490.
  - Mundo 2: `WORLD2_THEME` original (`bg-stars`/`bg-far`/`bg-near`) y `roomTheme: SELECTOR_THEME`.
- **Paletas (`worldVisuals.ts`):**
  - Mundo 1: `topVariants` `garden-platform-top-0..2`, `body` `garden-platform-body`, `wallBody` `garden-wall-body`, `oneway` `garden-platform-top-oneway`, `moving` `garden-platform-moving`, `bulkhead` `garden-room-bulkhead`; halos `0x9be38b` / `0xffc857` / `0x7fe8e0`.
  - Mundo 3: `topVariants` `galaxy-platform-top-0..2`, `body` `galaxy-platform-body`, `wallBody` `galaxy-wall-body`, `oneway` `galaxy-platform-top-oneway`, `moving` `galaxy-platform-moving`, `bulkhead` `galaxy-room-bulkhead`; halos `0x8b6cff` / `0x38e8ff` / `0x62ffd0`.
  - Mundo 2 y Salón: `HALL_VISUALS` exactamente como antes (`platform-*`, `room-bulkhead`, halos `0x00e5ff`/`0xff2e88`/`0x00e5ff`).
- **Texturas nuevas (todas 32×32 @2× salvo fondos):**
  - Tiles/bulkheads: `garden-platform-top-0..2`, `garden-platform-body`, `garden-wall-body`, `garden-platform-top-oneway`, `garden-platform-moving`, `garden-room-bulkhead`; `galaxy-platform-top-0..2`, `galaxy-platform-body`, `galaxy-wall-body`, `galaxy-platform-top-oneway`, `galaxy-platform-moving`, `galaxy-room-bulkhead`.
  - Fondos: `bg-garden-far/mid/near` (512×180, 512×180, 512×110) y `bg-galaxy-far/mid/near` (mismas medidas). Las capas de horizonte llevan un fundido inferior tramado al hornearse: 40 px en far/mid y 36 px en near; `bg-control-*`, `bg-stars` y el cielo no se desvanecen. `bg-far`/`bg-near` legacy conservan sus medidas 512×160 y 512×110 con 4 px de margen transparente por borde.
- **Resolución de textura en `LevelBuilder` (plataformas sólidas):** one-way → `visuals.oneway`; `p.role === 'wall'` → `visuals.wallBody`; fila superior expuesta (`isTop`) → `visuals.topVariants[Math.abs(tx*7 + ty*13) % 3]`; resto → `visuals.body`.
- **Halos:** se crea `glow-soft` aditivo detrás con escala 1,9 y alpha 0,5, tintado con `movingGlow`/`onewayGlow`/`solidGlow` según tipo. Mundo 2 conserva exactamente el comportamiento previo.

## Deviations from design
- En `levels.ts` solo se marcaron con `role: 'wall'` las paredes de Mundo 1/3; los dos pilares de `m2-school`/`m2-elephant` quedan sin marcar para no modificar datos de Mundo 2 (su render legacy no usa `wallBody` de todas formas).
- El seto de `bg-garden-near` es una banda horizontal continua con matas y flores encima; cumple la función de primer plano pero no es un degradado ni una máscara alpha.
- El cielo de las salas de Mundo 1/3 reutiliza los mismos stops y texturas `bg-sky-garden`/`bg-sky-galaxy` cacheadas por `skyId`; no se generan texturas de cielo específicas de sala.
- El script de verificación incluye comprobaciones estáticas del código fuente además de los datos; no ejecuta Phaser ni renderiza píxeles reales.

## History
- 2026-12-22: implementación completa de D-036 en tipos, temas, registro de paletas, texturas procedurales, fábrica de fondos, constructor de niveles y selector; `verify:world-visuals` añadido a `package.json` (442 checks PASS).
- 2026-12-22: corregido el orden de argumentos de `pixelCircle` en las nuevas funciones de dibujo (`g, cx, cy, r, color`) y prioridad del rol `wall` sobre `isTop` en `LevelBuilder`; build y verificaciones en verde.
- 2026-12-22: D-038 — añadido `fadeTextureBottom` (dither ordenado inferior 4×4 de 2 px) para las 8 capas de horizonte y márgenes transparentes de 4 px en `bg-far`/`bg-near` para repetir sin costura; `verify:world-visuals` ampliado a 450 checks; build, `verify:progression`, `verify:audio`, `verify:mobile-gate` y una sesión de navegador (`/tmp/opencode/parallax-review/`) en verde.
