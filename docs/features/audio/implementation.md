# Audio procedural y voz: implementation

**Updated:** 2026-12-22 · [Design](design.md) · [Testing](testing.md) · [Architecture](../../ARCHITECTURE.md)

## Approach
`SynthAudio.ts` es TypeScript puro (sin imports de Phaser ni del DOM) para que el catálogo exacto se pueda generar y comprobar desde Node. Expone el catálogo de claves, las constantes de tempo/compás por mundo y `buildAudioCatalog()`, que devuelve un `AudioClip` por clave con su WAV PCM y estadísticas (pico, RMS, duración, muestras). `BootScene` pide el catálogo, lo decodifica con `WebAudioSoundManager.decodeAudio` y espera `DECODED_ALL` (con fallback de 4 s que empieza tras la síntesis) antes de entrar en `Selector`.

`GameAudio.ts` es el front-end de la escena: elige el par base+tensión del mundo (`LEVEL_MUSIC_BY_WORLD[options.worldId ?? 'world2']`), los crea como `WebAudioSound`, escucha `UNLOCKED` para arrancarlos tras el primer gesto, aplica la mezcla adaptativa y el ducking en `update(delta)`, pausa/reanuda con el overlay, emite SFX one-shot por `scene.sound.play` y centraliza el mute persistido. En las salas de selección (`options.roomMusic`) no crea las capas de nivel: reproduce un bucle de sala compartido por Sound Manager (`WeakMap`) para sobrevivir a los reinicios de `SelectorScene`, con crossfade de 0,8 s al cambiar de sala y fade-out al entrar en un nivel. `GameScene` traduce los eventos del jugador y del nivel a SFX/partículas y pasa `{ worldId: level.worldId }`; `Hud` y `CombinedInput` exponen el toggle de mute.

## Code map
| File / module | Role in this feature |
|---|---|
| `src/game/systems/SynthAudio.ts` | Catálogo de 30 claves, síntesis procedural (tonos, ruido, sobres, vibrato, 6 capas de nivel —2 por mundo— y 4 bucles de sala) y codificador WAV PCM 16 bits mono (22050 Hz nivel/SFX, 11025 Hz salas) |
| `src/game/systems/GameAudio.ts` | `LEVEL_MUSIC_BY_WORLD` / `ROOM_MUSIC_BY_ROOM`; bucles de nivel phase-locked del mundo elegido, intensidad adaptativa, bucles de sala con crossfade compartido, ducking, pausa, mute persistido, `playSfx`, limpieza en `SHUTDOWN` |
| `src/game/scenes/BootScene.ts` | `CARGANDO...`, `buildAudioCatalog()`, `decodeAudio` + `DECODED_ALL` + fallback de 4 s programado tras la síntesis; degradación a silencio sin WebAudio |
| `src/game/scenes/SelectorScene.ts` | `new GameAudio(this, { roomMusic: ROOM_MUSIC_BY_ROOM[...] })` según salón o `worldId`; `audio.update(delta)`; mute HUD/tecla |
| `src/game/scenes/GameScene.ts` | `new GameAudio(this, { worldId: level.worldId })` (sin `roomMusic`, desvanece el bucle de sala), `audio.update(delta)`, intensidad por peligros/wall-slide/caída, ducking en `speak()`, SFX por eventos y estados |
| `src/game/objects/Player.ts` | Emite `footstep` (índice 0..2), `jump`, `airJump`, `wallJump` (dirección de salida), `land` (velocidad de impacto), `wallSlide`, `wallSlideEnd` |
| `src/game/systems/Hud.ts` | Badge clicable `SONIDO: ON/OFF` y texto de ayuda con `M sonido`; `setSoundMuted(muted)` |
| `src/game/systems/InputProvider.ts` | Tecla `M` → `muteTogglePressed` (flanco) en `InputSnapshot` |
| `src/game/types.ts` | Campo `muteTogglePressed` en `InputSnapshot` |

## Data and config
- **Catálogo WAV:** 20 SFX + 6 capas de música de nivel (`LEVEL_MUSIC_KEYS`: `music-base`, `music-tension`, `music-level-world1-base/tension`, `music-level-world3-base/tension`) a 22050 Hz + 4 bucles de sala (`ROOM_MUSIC_KEYS`: `music-room-hall`, `music-room-world1/2/3`) a `ROOM_MUSIC_SAMPLE_RATE = 11025` Hz (`SFX_KEYS`, `MUSIC_KEYS` en `SynthAudio.ts`). Cabecera WAV estándar de 44 bytes: `RIFF`/`WAVE`/`fmt `/`data`, formato PCM 1, 1 canal, 16 bits, con tamaños exactos (`dataBytes = samples × 2`) y la frecuencia en la cabecera según el clip. `clip(key, samples, sampleRate)` codifica con esa frecuencia. El pico máximo por clip se normaliza por debajo de 0,98.
- **Música de nivel por mundo:** `MUSIC_BPM = 112`, `MUSIC_BEATS = 32` siguen definiendo el tema legacy de Mundo 2 (La menor): 378000 muestras = 17,143 s, claves `music-base`/`music-tension`. Mundo 1 usa `WORLD1_LEVEL_BPM = 132` × `WORLD1_LEVEL_BEATS = 32` = 320727 muestras (14,545 s) en Re mayor (`music-level-world1-base`: pads, bajo triangular en corcheas, marimba y percusión ligera; `-tension`: arpegio de semicorcheas, bajo saw/square y percusión más densa). Mundo 3 usa `WORLD3_LEVEL_BPM = 96` × `WORLD3_LEVEL_BEATS = 24` (6 compases) = 330750 muestras (15,000 s) en Mi menor (`music-level-world3-base`: drones, pads, arpegio de cristal y corazón suave; `-tension`: pulso oscuro de semicorcheas, drive saw/square y colchón de ruido grave). En cada par ambas capas comparten exactamente muestras y los extremos quedan cerca de cero (envolventes con `wrap: true`) para evitar clics; `LEVEL_MUSIC_BY_WORLD` en `GameAudio.ts` asigna `world1`/`world3` a sus pares nuevos y `world2` al legacy.
- **Música de sala:** 4 pistas de `ROOM_BARS = 4` compases a `ROOM_SR = 11025` Hz con `sampleRate` explícito en cada `addTone`/`addNoise` y `wrap: true` para ecos/colas sin clic en el empalme:
  - `music-room-hall` (66 BPM, F mayor, 160364 muestras = 14,55 s): pads cálidos, bajo, motivo de campanas y aire de ruido grave.
  - `music-room-world1` (72 BPM, Do mayor, 147000 muestras = 13,33 s): pads triángulo/seno, marimba pentatónica y chirridos tenues.
  - `music-room-world2` (74 BPM, Re menor, 143027 muestras = 12,97 s): acordes Rhodes, bajo, boom-bap/escobilla/hi-hat muy suaves y lead con ecos.
  - `music-room-world3` (60 BPM, Mi menor, 176400 muestras = 16,00 s): drones raíz/octava/quinta, pads etéreos, campanillas y glissandos tipo estrella fugaz.
- **Ganancias (`GameAudio.ts`):** `MUSIC_BASE_VOLUME = 0.36`, `MUSIC_TENSION_VOLUME = 0.28`, `MUSIC_DUCK_FACTOR = 0.4`, `ROOM_MUSIC_VOLUME = 0.24`, `ROOM_FADE_SECONDS = 0.8`, `SFX_BASE_VOLUME = 0.62`, `UI_BASE_VOLUME = 0.55`. `SFX_TRIM` recorta pasos (0,5), aterrizaje (0,72), wall-grip (0,5), wall-slip (0,62), pausa/reanudar (0,75) y toggle (0,8).
- **Mezcla de nivel:** `update(deltaMs)` calcula `dt = min(deltaMs, 100) / 1000`. El ducking usa `scene.time.now`: si expiró `duckUntil`, `duckTarget` vuelve a 1; `duckMix` se acerca con `k = 8/s`. La tensión se acerca a `tensionTarget` con `k = 3.5/s`. `base = 0.36 × (1 − 0.15 × tensionMix) × duckMix`; `tension = 0.28 × tensionMix × duckMix`. Solo llama a `setVolume` cuando cambia la clave redondeada a 3 decimales.
- **Intensidad (`GameScene.computeMusicIntensity`):** `TENSION_HAZARD_RADIUS = 300` px alrededor de cada imagen de púas de `hazardsGroup` → 1; wall-slide (`wallSlidePhase !== 'none'`) → 0,72; `body.velocity.y > 900` → 0,5; si no, 0. Se recalcula cada tick de juego y se envía con `audio.setIntensity()`.
- **Ducking TTS (`GameScene.speak`):** tras crear el `SpeechSynthesisUtterance` (en-US, rate 0,85) cancela la voz anterior, llama a `audio.duck(clamp(text.length × 85 + 900, 1300, 4800))` y habla. Sin `speechSynthesis` o sin `SpeechSynthesisUtterance` sale sin ducking.
- **Playback de SFX:** `playSfx(key, { rate, volume, detune })` ignora la llamada si está muteado, destruido o si la clave no está en `scene.cache.audio`. `volume = clamp((volume ?? 1) × trim × 0.62, 0, 1)` (el trim de UI sin recorte propio usa 0,55/0,62); `rate = clamp(rate ?? 1, 0.5, 2)`; usa `scene.sound.play(key, { volume, rate, detune })`.
- **Música de sala y crossfade:** `roomMusicStates` es un `WeakMap<BaseSoundManager, { active, fading[] }>`; cada `RoomTrack` guarda `{ key, sound, mix, appliedVolume }`. `startRoomMusic(key)` no duplica si `active.key === key` (reinicio de `SelectorScene`), y si cambia mueve la anterior a `fading` y crea la nueva con `mix = 0`. `updateRoomMusic(dt)` suma `dt / 0.8` al mix activo y lo resta a los que se desvanecen; al llegar a 0 hace `stop()` + `destroy()`. Volumen activo = `0.24 × mix × duckMix` (respeta ducking TTS del libro); volumen en desvanecimiento = `0.24 × mix`. `syncRoomPlayback()` pausa con `locked || paused` (también los tracks en `fading`) y al desbloquear/reanudar arranca o reanuda el activo y reanuda los fading pausados.
- **Ciclo de vida:** el constructor elige `levelMusic = LEVEL_MUSIC_BY_WORLD[options.worldId ?? 'world2']`, lee `wordjump.audio.muted` y aplica `scene.sound.setMute(muted)`; registra `UNLOCKED` y `SHUTDOWN` (una vez). Con `roomMusic` llama a `startRoomMusic()`; sin él llama a `fadeOutRoomMusic()` (mueve el bucle activo a `fading`) y a `startMusic()`. `startMusic()` solo añade el par `levelMusic.base`/`levelMusic.tension` si ambas claves existen en `cache.audio`. `syncMusicPlayback()` pausa si `sound.locked || paused`, si no reproduce los detenidos o reanuda los pausados, en el mismo tick para mantener las capas alineadas. `destroy()` quita el listener de `UNLOCKED`, detiene y destruye ambos bucles de nivel; no toca el mute global ni los bucles de sala compartidos, que se liberan en el siguiente `update` de una escena activa que complete el fade (incluida la escena del nivel durante su fade-out). `GameScene` pasa `worldId: level.worldId`; en `SelectorScene`, `roomMusic` es `ROOM_MUSIC_BY_ROOM[this.mode === 'world' ? this.worldId : 'hall']`.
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
- `BootScene` sintetiza de forma síncrona tras un `delayedCall(10)`; el bloqueo de ~2,7 s con el catálogo de 30 clips (medido en Node 26) queda tapado por `CARGANDO...` en lugar de trocear la síntesis entre frames. Los bucles de sala usan 11025 Hz y 4 compases para limitar ese coste. El fallback de decodificación de 4 s se programa después de `buildAudioCatalog()` para que la síntesis no consuma el presupuesto de decodificación.
- El crossfade entre salas es lineal (suma de ganancias) y no de potencia constante: con tracks de ambiente lento y volumen 0,24 la diferencia es inaudible y evita sobreimpulsar el medio.
- El estado de los bucles de sala vive en un `WeakMap` por Sound Manager en vez de en cada `GameAudio`, porque `SelectorScene` se reinicia al cambiar de sala y `GameAudio.destroy()` se ejecuta en el `SHUTDOWN` de la escena anterior.

## History
- 2026-12-18: creado `SynthAudio.ts` (22 clips, WAV PCM), `GameAudio.ts`, integración en BootScene/GameScene/Hud/InputProvider; `npm run build` y comprobaciones Node en verde; sin verificación auditiva en navegador.
- 2026-12-22: añadidos 4 bucles relajantes de sala en `SynthAudio.ts` (catálogo 26 clips; 11025 Hz, 4 compases) y gestión de música de sala con crossfade de 0,8 s, ducking, pausa y fade-out al entrar en nivel en `GameAudio.ts`; `SelectorScene` elige pista por salón/mundo; añadido `npm run verify:audio` (catálogo WAV + `GameAudio` con Phaser simulado, 483 checks) y `npm run build` en verde; sin verificación auditiva en navegador.
- 2026-12-22: D-037 añade 4 capas de nivel (Mundo 1 y Mundo 3) en `SynthAudio.ts` (catálogo 30 clips), `LEVEL_MUSIC_BY_WORLD` y selección por `worldId` en `GameAudio.ts`, `GameScene` pasa `worldId`, y Boot programa el fallback de 4 s tras la síntesis; `npm run verify:audio` ampliado a 638 checks (catálogo, huellas distintas por mundo, mapeo y pares phase-locked simulados) y `npm run build` en verde; sin escucha real ni captura completa de navegador (la única sesión autorizada se abortó por un fallo del script de inspección CDP).
