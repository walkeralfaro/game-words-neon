# Audio procedural y voz

**Status:** in progress · **Updated:** 2026-12-18 · [GDD](../../GDD.md) · [Implementation](implementation.md) · [Testing](testing.md)

Música, efectos de sonido y pronunciación para que cada acción tenga respuesta inmediata y el inglés se oiga además de leerse (pilares 1, 2 y 4). Todo el audio del juego se sintetiza por código en tiempo de arranque (D-007, D-016): no hay archivos de audio externos. La voz usa la síntesis de habla del navegador (`speechSynthesis`).

## Rules
1. **Cero archivos de audio.** En Boot se sintetizan 22 clips PCM WAV de 16 bits mono a 22050 Hz: 20 SFX y 2 capas de música (`music-base`, `music-tension`). Se decodifican con WebAudio y quedan en la caché de audio; si el navegador no ofrece WebAudio o la decodificación falla, el juego arranca y se juega en silencio.
2. **Arranque sin bloqueo visible.** Boot muestra `CARGANDO...`, sintetiza el catálogo y espera a `DECODED_ALL` para entrar a la escena de juego; si la decodificación no termina en 4 s, arranca igualmente con lo que haya. Sin WebAudio no se sintetiza nada y se entra directo.
3. **Mezcla por buses en código.** Música base 0,36; música de tensión 0,28; SFX 0,62; UI 0,55 (los SFX de UI se recortan además por clip). Cada SFX tiene un recorte (`SFX_TRIM`) para que los tonos cortos no dominen sobre los graves; ningún clip supera pico 0,98 (sin clipping) y todos tienen RMS audible (> 0,03).
4. **Música adaptativa de dos capas phase-locked.** Dos bucles de exactamente 32 pulsos a 112 BPM (17,142857 s, 378000 muestras cada uno). La capa base suena siempre; la capa de tensión entra con una intensidad de 0 a 1:
   - 1 cerca de peligros (radio 300 px de alrededor de las púas);
   - 0,72 durante el wall-slide (estado `sliding`);
   - 0,5 en caída rápida (`vy > 900 px/s`);
   - 0 en calma.
   Las dos capas se arrancan en el mismo tick y se mezclan con suavizado exponencial (`k = 3,5/s`); cuando la tensión llega a 1, la base cede un 15 %.
5. **Ducking bajo la voz.** Mientras habla el TTS la música baja a un 40 % (`k = 8/s`) y se recupera sola al acabar la ventana estimada (entre 1,3 y 4,8 s según la longitud del texto). La voz no se silencia con el mute de música/SFX.
6. **Mute global.** La tecla `M` o el badge `SONIDO: ON/OFF` del HUD silencian música y SFX a la vez mediante `scene.sound.setMute`. El estado se guarda en `localStorage` (`wordjump.audio.muted`: `'1'`/`'0'`) y se restaura en el siguiente arranque. Al desmutear suena `sfx-toggle`; el TTS sigue activo.
7. **Autoplay y pausa.** La música solo empieza tras el desbloqueo de audio del navegador (`Sound.Events.UNLOCKED`); si sigue bloqueado no se fuerza. La pausa pausa/reanuda ambos bucles sin reiniciarlos. Al reiniciar (`R`) o cerrar la escena, `SHUTDOWN` detiene y destruye los bucles para no duplicarlos; los SFX one-shot no bloquean ni se acumulan.
8. **Cobertura de SFX acordada.** Cada acción tiene clip propio: `sfx-jump`, `sfx-double-jump`, `sfx-wall-jump`, `sfx-land`, `sfx-step-0/1/2`, `sfx-drop`, `sfx-wall-grip`, `sfx-wall-slip`, `sfx-letter`, `sfx-checkpoint`, `sfx-death`, `sfx-door-locked`, `sfx-door-open`, `sfx-word-complete`, `sfx-victory`, `sfx-pause`, `sfx-unpause`, `sfx-toggle`. El rate se limita a `[0,5, 2]` y los pasos varían ligeramente de tono.
9. **Voz TTS.** Se pronuncia cada letra distinta la primera vez que se recoge en el intento y la palabra completa dos veces al completarla (D-003). Cualquier fallo de `speechSynthesis` se ignora sin romper el juego.

## Numbers
| Name | Value | Unit | What to watch in playtests |
|---|---|---|---|
| Frecuencia de muestreo | 22050 | Hz | Brillo suficiente para tonos cortos sin pesar en memoria |
| Formato PCM | 16 bits, mono, WAV cabecera 44 bytes | — | Compatibilidad de `decodeAudioData` en todos los navegadores |
| Catálogo total | 22 clips (20 SFX + 2 bucles) | clips | Tiempo de síntesis en Boot (~1,3 s medido en Node; oculto tras `CARGANDO...`) |
| Tempo / compás del bucle | 112 BPM × 32 pulsos = 378000 muestras = 17,142857 s | — | Sensación de bucle vivo y transición calmado→tenso |
| Duración de SFX | 0,07 s (paso) a 1,80 s (`sfx-victory`) | s | Que los cortos no se solapen hasta ensuciar la mezcla |
| Volumen música base / tensión | 0,36 / 0,28 | ganancia lineal | La capa de tensión debe oírse sin tapar la base ni los SFX |
| Ducking TTS | ×0,40 con recuperación exponencial `k = 8/s` | — | Que la voz se entienda sin que la música desaparezca de golpe |
| Intensidad por contexto | púas ≤300 px: 1; wall-slide: 0,72; caída >900 px/s: 0,5 | 0–1 | Transiciones que no distraigan en calma ni queden planas en peligro |
| Volumen SFX base / UI | 0,62 / 0,55 | ganancia lineal | Equilibrio entre pasos, saltos, recogidas y avisos |
| Fallback de decodificación | 4000 | ms | Que un fallo de audio nunca deje al jugador en Boot |

## Edge cases
- **Sin WebAudio o sin caché de audio:** `BootScene` entra directo a `GameScene`; `GameAudio` no crea bucles y `playSfx` ignora claves ausentes. La partida sigue siendo 100 % jugable en silencio.
- **Fallo de una decodificación:** `decodeAudio` emite `DECODED_ALL` también cuando todas las promesas terminan con error; si alguna clave falta, los SFX/bucles que falten se omiten sin lanzar.
- **Audio bloqueado por autoplay:** al construir `GameAudio` los bucles se crean pero no se reproducen; el listener de `UNLOCKED` los arranca en el primer gesto. Si el jugador pausa antes de desbloquear, la pausa manda.
- **Mute persistido:** si `localStorage` guarda `'1'`, la sesión arranca con `SONIDO: OFF` y sin SFX; desmutear con `M`/badge emite `sfx-toggle`. Con `localStorage` bloqueado (modo privado) el mute funciona en la sesión sin persistir.
- **Pausa:** los bucles se pausan y reanudan en el mismo punto; `audio.update` no altera la mezcla mientras está en pausa. `M` y `R` siguen respondiendo durante la pausa.
- **Reinicio (`R`) o fin de escena:** `GameAudio.destroy()` detiene y libera ambos bucles y quita el listener de `UNLOCKED`; el mute global del manager es independiente y no se toca.
- **Muerte/victoria con voz en curso:** el ducking tiene ventana temporal; si el TTS no está disponible no se llama a `duck` ni se rompe la recogida.
- **Música al completar:** la intensidad se fija a 0 al completar; el overlay de victoria suena con `sfx-victory` y la música sigue en calma.

## Open questions
- [ASSUMPTION] Los timbres procedurales, el volumen relativo y el loop de 17,14 s gustan y no cansan en sesiones de 2–5 min; requiere playtest auditivo real en navegador (no hecho en esta pasada).
- [ASSUMPTION] El ducking fijo de 40 % y la ventana estimada por longitud de texto son suficientes con las voces TTS reales, que varían por navegador y sistema.
- La mezcla usa ganancias en código y no nodos `GainNode` por bus; si en M2/M3 crecen las necesidades (p. ej. sliders de música/SFX), migrar a buses reales sin cambiar el catálogo.

## History
- 2026-12-18: designed e implementado en la pasada D-016 (catálogo procedural, `GameAudio`, integración en Boot/Game/HUD/Input); pendiente de playtest auditivo real en navegador.
