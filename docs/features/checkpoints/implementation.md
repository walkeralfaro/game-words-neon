# Checkpoints: implementation

**Updated:** 2026-12-18 · [Design](design.md) · [Testing](testing.md) · [Architecture](../../ARCHITECTURE.md)

## Approach
El tótem se dibuja por código en `TextureFactory.drawCheckpoint(g, active, frame)` sobre una rejilla de 36×48 y se cuece a ×2 (72×96). `generateTextures` hornea tres texturas (`checkpoint-inactive`, `checkpoint-active-0`, `checkpoint-active-1`) y `createCheckpointAnimations` registra el bucle `checkpoint-active-loop` con los dos frames activos. `LevelBuilder` crea un sprite estático por checkpoint dentro de `checkpointsGroup`, le asigna un halo `glow-soft` oculto y guarda un `CheckpointRuntime` (`image`, `glow`, `respawn`, `active`) enlazado por `img.setData('checkpoint', runtime)`. `GameScene` registra el overlap jugador↔checkpoints y llama a `activateCheckpoint(runtime)`, que anima el tótem, actualiza `respawnPoint` y emite feedback (partículas, mensaje, SFX).

## Code map
| File / module | Role in this feature |
|---|---|
| `src/game/systems/TextureFactory.ts` | `drawCheckpoint` (inactivo/activo frame 0/1), horneado de las 3 texturas 72×96, `createCheckpointAnimations` (`checkpoint-active-loop`) |
| `src/game/systems/LevelBuilder.ts` | `CheckpointRuntime` (añade `glow`), creación del sprite estático en `checkpointsGroup` con anclaje `feetToPixel(..., 48)`, halo oculto, `respawn` a 36 px, hitbox 112×88 y `setData('checkpoint', runtime)` |
| `src/game/scenes/GameScene.ts` | Overlap jugador↔`checkpointsGroup`, `activateCheckpoint()` (animación, pop, halo, flashes, bursts, mensaje, `sfx-checkpoint`, respawn), `killPlayer()` respawnea en `respawnPoint` |
| `src/game/systems/Hud.ts` | Mensajes de estado del nivel (el mensaje `¡Checkpoint!` se muestra con el `PixelText` de `GameScene`) |
| `src/game/scenes/BootScene.ts` | Llama a `createCheckpointAnimations(this)` tras generar texturas y fuentes |
| `src/game/data/levels.ts` | Lista `checkpoints` por nivel (CAT: columnas 37, 83 y 98) |

## Data and config
- **Texturas:** `checkpoint-inactive` (36×48 @2× → 72×96), `checkpoint-active-0`, `checkpoint-active-1` (mismas dimensiones). La base del pedestal ocupa la fila 47 de la rejilla (borde inferior de la textura), de modo que el centro a 48 px sobre el suelo deja el pedestal apoyado.
- **Animación:** `checkpoint-active-loop`: frames `checkpoint-active-0` (240 ms) y `checkpoint-active-1` (200 ms), `repeat: -1`. Se crea una sola vez (`scene.anims.exists`).
- **Runtime (`LevelBuilder.ts`):**
  - `imgCenter = feetToPixel(cp.col, cp.feetRow, 48)` → `respawn = feetToPixel(cp.col, cp.feetRow, 36)`.
  - Halo: `glow-soft` en `(imgCenter.x, imgCenter.y - 26)`, tinte `0x00e5ff`, `setScale(2.8)`, alpha 0, invisible, depth 3, blend ADD.
  - Sprite: creado con `checkpointsGroup.create(..., 'checkpoint-inactive')` (el `StaticGroup` de Phaser 4 usa `ArcadeSprite` por defecto, por lo que `play()` está disponible), depth 5; `StaticBody.setSize(112, 88)`.
- **Activación (`GameScene.activateCheckpoint`):**
  1. `runtime.active = true`; reproduce `checkpoint-active-loop` (o aplica `checkpoint-active-0` si la animación no existe).
  2. Pop: tween de `scaleX/scaleY` a 1,14 en 130 ms, yoyo, `Quad.easeOut`.
  3. Halo: `setVisible(true).setAlpha(0).setScale(1.8)`; tween a alpha 0,72 y escala 2,9 en 950 ms, yoyo, `Sine.easeInOut`, `repeat: -1`.
  4. Fondo de partículas en `(image.x, image.y - 24)`: `flashGlow` dorado (0,9→3,4; 320 ms) y cian (0,6→2,8; 280 ms); `burst` de 10 chispas doradas y 8 cian con `fx-spark` aditivo.
  5. `respawnPoint = { ...runtime.respawn }`, mensaje `¡Checkpoint!`, `audio.playSfx('sfx-checkpoint')`.
- **Reaparición:** `killPlayer()` (púas, vacío, caída fuera del mundo) hace `player.resetAt(respawnPoint.x, respawnPoint.y)` y reinicia cámara/estadísticas. `Player.resetAt` limpia velocidad, estados de wall-slide, doble salto, tiempos de coyote/buffer y animación.
- **Estados del tótem:** el inactivo usa tinta `0x080b1e`, pizarra `0x263252`, acero `0x7e90b8`, remates `0x435576/0x62769c`, magenta apagado `0x4a3a63` y núcleo oscuro `0x1a2440`; el activo usa tinta `0x041226`, pizarra `0x2e4f86`, acero `0xd6f6ff`, remates cian `0x00e5ff/0x9df6ff`, farol `0xffd54f/0xfff3b0/0xfffbe6`, blanco y magenta `0xff2e88/0xff9ec7`.

## Deviations from design
- El golpe de activación no escala el cuerpo estático (solo el visual); como el tótem es un trigger y no una plataforma, no afecta a la física.
- El mensaje `¡Checkpoint!` reutiliza el `messageText` general de `GameScene` (mismo usado por puerta bloqueada y teletransporte) en vez de un texto propio del HUD.
- El estado activo no se persiste entre niveles ni entre reinicios (`R`): en M1 cada intento empieza con todos los tótems apagados.

## History
- 2026-12-18: implementado el tótem 72×96 con 3 texturas, animación de 2 frames, halo pulsante, pop, partículas y SFX en Boot/TextureFactory/LevelBuilder/GameScene; build y comprobaciones Node en verde; sin playtest de navegador.
