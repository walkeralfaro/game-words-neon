# Audio procedural y voz: implementation

**Updated:** 2026-12-18 · [Design](design.md) · [Testing](testing.md) · [Architecture](../../ARCHITECTURE.md)

## Approach
`SynthAudio.ts` es TypeScript puro (sin imports de Phaser ni del DOM) para que el catálogo exacto se pueda generar y comprobar desde Node. Expone el catálogo de claves, las constantes de tempo/compás y `buildAudioCatalog()`, que devuelve un `AudioClip` por clave con su WAV PCM y estadísticas (pico, RMS, duración, muestras). `BootScene` pide el catálogo, lo decodifica con `WebAudioSoundManager.decodeAudio` y espera `DECODED_ALL` (con fallback de 4 s) antes de entrar en `GameScene`.

`GameAudio.ts` es el front-end de la escena: crea los dos bucles como `WebAudioSound`, escucha `UNLOCKED` para arrancarlos tras el primer gesto, aplica la mezcla adaptativa y el ducking en `update(delta)`, pausa/reanuda con el overlay, emite SFX one-shot por `scene.sound.play` y centraliza el mute persistido. `GameScene` traduce los eventos del jugador y del nivel a SFX/partículas; `Hud` y `CombinedInput` exponen el toggle de mute.

## Code map
| File / module | Role in this feature |
|---|---|
| `src/game/systems/SynthAudio.ts` | Catálogo de 22 claves, síntesis procedural (tonos, ruido, sobres, vibrato, música de 2 capas) y codificador WAV PCM 16 bits mono 22050 Hz |
| `src/game/systems/GameAudio.ts` | Bucles de música phase-locked, intensidad adaptativa, ducking, pausa, mute persistido, `playSfx`, limpieza en `SHUTDOWN` |
| `src/game/scenes/BootScene.ts` | `CARGANDO...`, `buildAudioCatalog()`, `decodeAudio` + `DECODED_ALL` + fallback de 4 s; degradación a silencio sin WebAudio |
| `src/game/scenes/GameScene.ts` | `new GameAudio(this)`, `audio.update(delta)`, intensidad por peligros/wall-slide/caída, ducking en `speak()`, SFX por eventos y estados |
| `src/game/objects/Player.ts` | Emite `footstep` (índice 0..2), `jump`, `airJump`, `wallJump` (dirección de salida), `land` (velocidad de impacto), `wallSlide`, `wallSlideEnd` |
| `src/game/systems/Hud.ts` | Badge clicable `SONIDO: ON/OFF` y texto de ayuda con `M sonido`; `setSoundMuted(muted)` |
| `src/game/systems/InputProvider.ts` | Tecla `M` → `muteTogglePressed` (flanco) en `InputSnapshot` |
| `src/game/types.ts` | Campo `muteTogglePressed` en `InputSnapshot` |

## Data and config
- **Catálogo WAV:** 20 SFX + 2 capas de música (`SFX_KEYS`, `MUSIC_KEYS` en `SynthAudio.ts`). Cabecera WAV estándar de 44 bytes: `RIFF`/`WAVE`/`fmt `/`data`, formato PCM 1, 1 canal, 22050 Hz, 16 bits, con tamaños exactos (`dataBytes = samples × 2`). El pico máximo por clip se normaliza por debajo de 0,98.
- **Música:** `MUSIC_BPM = 112`, `MUSIC_BEATS = 32`, `MUSIC_LOOP_SECONDS = 32 × 60 / 112`, `MUSIC_SAMPLES = Math.round(MUSIC_LOOP_SECONDS × 22050) = 378000`. Ambas capas generadas con el mismo número exacto de muestras; los extremos del bucle están cerca de cero para evitar clics. `music-tension` usa motivos/ritmo más tensos y la mezcla la introduce solo cuando la intensidad sube.
- **Ganancias (`GameAudio.ts`):** `MUSIC_BASE_VOLUME = 0.36`, `MUSIC_TENSION_VOLUME = 0.28`, `MUSIC_DUCK_FACTOR = 0.4`, `SFX_BASE_VOLUME = 0.62`, `UI_BASE_VOLUME = 0.55`. `SFX_TRIM` recorta pasos (0,5), aterrizaje (0,72), wall-grip (0,5), wall-slip (0,62), pausa/reanudar (0,75) y toggle (0,8).
- **Mezcla:** `update(deltaMs)` calcula `dt = min(deltaMs, 100) / 1000`. El ducking usa `scene.time.now`: si expiró `duckUntil`, `duckTarget` vuelve a 1; `duckMix` se acerca con `k = 8/s`. La tensión se acerca a `tensionTarget` con `k = 3.5/s`. `base = 0.36 × (1 − 0.15 × tensionMix) × duckMix`; `tension = 0.28 × tensionMix × duckMix`. Solo llama a `setVolume` cuando cambia la clave redondeada a 3 decimales.
- **Intensidad (`GameScene.computeMusicIntensity`):** `TENSION_HAZARD_RADIUS = 300` px alrededor de cada imagen de púas de `hazardsGroup` → 1; wall-slide (`wallSlidePhase !== 'none'`) → 0,72; `body.velocity.y > 900` → 0,5; si no, 0. Se recalcula cada tick de juego y se envía con `audio.setIntensity()`.
- **Ducking TTS (`GameScene.speak`):** tras crear el `SpeechSynthesisUtterance` (en-US, rate 0,85) cancela la voz anterior, llama a `audio.duck(clamp(text.length × 85 + 900, 1300, 4800))` y habla. Sin `speechSynthesis` o sin `SpeechSynthesisUtterance` sale sin ducking.
- **Playback de SFX:** `playSfx(key, { rate, volume, detune })` ignora la llamada si está muteado, destruido o si la clave no está en `scene.cache.audio`. `volume = clamp((volume ?? 1) × trim × 0.62, 0, 1)` (el trim de UI sin recorte propio usa 0,55/0,62); `rate = clamp(rate ?? 1, 0.5, 2)`; usa `scene.sound.play(key, { volume, rate, detune })`.
- **Ciclo de vida:** el constructor lee `wordjump.audio.muted` y aplica `scene.sound.setMute(muted)`; registra `UNLOCKED` y `SHUTDOWN` (una vez). `startMusic()` solo añade bucles si `cache.audio.exists('music-base'/'music-tension')`. `syncMusicPlayback()` pausa si `sound.locked || paused`, si no reproduce los detenidos o reanuda los pausados, en el mismo tick para mantener las capas alineadas. `destroy()` quita el listener de `UNLOCKED`, detiene y destruye ambos bucles; no toca el mute global.
- **Mapeo de SFX:**

| Origen | Clip | Variación |
|---|---|---|
| `Player` → `footstep` (0/1/2) | `sfx-step-0/1/2` | `rate = 0.94 + i × 0.045`, `volume = 0.85`; cadencia 0,23 s corriendo en suelo |
| `Player` → `jump` / `airJump` / `wallJump` | `sfx-jump` / `sfx-double-jump` / `sfx-wall-jump` | — |
| `Player` → `land(impactSpeed)` | `sfx-land` | `strength = clamp(impact/1100, 0.35, 1)`; `volume = 0.55 + 0.45 × strength`, `rate = 0.94 + 0.1 × strength` |
| `Player` → `wallSlide` / `wallSlideEnd` | `sfx-wall-grip` / `sfx-wall-slip` (volumen 0,55) | — |
| `↓ + salto` en suelo (drop-through) | `sfx-drop` | — |
| Recoger letra / puerta bloqueada | `sfx-letter` / `sfx-door-locked` | — |
| Completar palabra | `sfx-word-complete` y, a los 260 ms, `sfx-door-open` | — |
| Activar checkpoint | `sfx-checkpoint` | — |
| Morir | `sfx-death` | — |
| Completar nivel | `sfx-victory` | — |
| Pausar / reanudar | `sfx-pause` / `sfx-unpause` | — |
| Desmutear (tecla `M` o badge) | `sfx-toggle` | Solo si el estado pasa a no muteado |

- **Persistencia:** única clave de `localStorage` en M1: `wordjump.audio.muted` (`'1'` o `'0'`), envuelta en `try/catch`.

## Deviations from design
- Los "buses" son ganancias calculadas en código y no nodos `GainNode` independientes: el manager de Phaser aplica el mute global y cada `WebAudioSound` tiene su volumen; suficiente para M1 y coherente con el bajo número de fuentes simultáneas.
- Las dos capas de música se arrancan en el mismo tick (no con scheduling de `AudioBufferSourceNode` a muestra exacta): al compartir longitud exacta y arrancar juntas quedan phase-locked en la práctica.
- Los SFX de UI sin recorte propio usan el volumen base de SFX multiplicado por el factor 0,55/0,62 (`UI_BASE_VOLUME / SFX_BASE_VOLUME`), no un bus separado.
- `BootScene` sintetiza de forma síncrona tras un `delayedCall(10)`; el bloqueo de ~1,3 s queda tapado por `CARGANDO...` en lugar de trocear la síntesis entre frames.

## History
- 2026-12-18: creado `SynthAudio.ts` (22 clips, WAV PCM), `GameAudio.ts`, integración en BootScene/GameScene/Hud/InputProvider; `npm run build` y comprobaciones Node en verde; sin verificación auditiva en navegador.
