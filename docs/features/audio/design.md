# Audio procedural y voz

**Status:** in progress · **Updated:** 2026-12-22 · [GDD](../../GDD.md) · [Implementation](implementation.md) · [Testing](testing.md)

Música, efectos de sonido y pronunciación para que cada acción tenga respuesta inmediata y el inglés se oiga además de leerse (pilares 1, 2 y 4). Todo el audio del juego se sintetiza por código en tiempo de arranque (D-007, D-016): no hay archivos de audio externos. La voz usa la síntesis de habla del navegador (`speechSynthesis`).

## Rules
1. **Cero archivos de audio.** En Boot se sintetizan 30 clips PCM WAV de 16 bits mono: 20 SFX, 6 capas de música de nivel (par base+tensión por mundo) a 22050 Hz y 4 bucles relajantes para las salas de selección a 11025 Hz (`music-room-hall`, `music-room-world1/2/3`). Se decodifican con WebAudio y quedan en la caché de audio; si el navegador no ofrece WebAudio o la decodificación falla, el juego arranca y se juega en silencio.
2. **Arranque sin bloqueo visible.** Boot muestra `CARGANDO...`, sintetiza el catálogo y espera a `DECODED_ALL` para entrar a la escena de juego; si la decodificación no termina en 4 s, arranca igualmente con lo que haya. Sin WebAudio no se sintetiza nada y se entra directo.
3. **Mezcla por buses en código.** Música base 0,36; música de tensión 0,28; SFX 0,62; UI 0,55 (los SFX de UI se recortan además por clip). Cada SFX tiene un recorte (`SFX_TRIM`) para que los tonos cortos no dominen sobre los graves; ningún clip supera pico 0,98 (sin clipping) y todos tienen RMS audible (> 0,03).
4. **Música adaptativa por mundo, dos capas phase-locked.** Cada mundo tiene su propio par base+tensión; dentro de cada par ambas capas comparten exactamente duración y muestras, se arrancan en el mismo tick y se mezclan con suavizado exponencial (`k = 3,5/s`). La capa base suena siempre y la de tensión entra con una intensidad de 0 a 1; cuando la tensión llega a 1, la base cede un 15 %:
   - **Mundo 1 · Mi Jardín:** Re mayor luminoso, 132 BPM × 32 pulsos = 320727 muestras (14,545 s), claves `music-level-world1-base` / `music-level-world1-tension`; marimba, bajo triangular saltarín y percusión ligera; la tensión añade arpegio de semicorcheas y bajo drive.
   - **Mundo 2 · Mi Ciudad:** conserva el tema urbano legacy en La menor, 112 BPM × 32 pulsos = 378000 muestras (17,143 s), claves `music-base` / `music-tension`.
   - **Mundo 3 · Galaxia Peligrosa:** Mi menor profundo, 96 BPM × 24 pulsos (6 compases) = 330750 muestras (15,000 s), claves `music-level-world3-base` / `music-level-world3-tension`; drones, pads etéreos, arpegio de cristal y percusión distante; la tensión añade pulso oscuro de semicorcheas y ruido grave.
   La intensidad de tensión sigue las mismas reglas en los tres mundos:
   - 1 cerca de peligros (radio 300 px de alrededor de las púas);
   - 0,72 durante el wall-slide (estado `sliding`);
   - 0,5 en caída rápida (`vy > 900 px/s`);
   - 0 en calma.
5. **Ducking bajo la voz.** Mientras habla el TTS la música baja a un 40 % (`k = 8/s`) y se recupera sola al acabar la ventana estimada (entre 1,3 y 4,8 s según la longitud del texto). La voz no se silencia con el mute de música/SFX.
6. **Mute global.** La tecla `M` o el badge `SONIDO: ON/OFF` del HUD silencian música y SFX a la vez mediante `scene.sound.setMute`. El estado se guarda en `localStorage` (`wordjump.audio.muted`: `'1'`/`'0'`) y se restaura en el siguiente arranque. Al desmutear suena `sfx-toggle`; el TTS sigue activo.
7. **Autoplay y pausa.** La música solo empieza tras el desbloqueo de audio del navegador (`Sound.Events.UNLOCKED`); si sigue bloqueado no se fuerza. La pausa pausa/reanuda los bucles sin reiniciarlos. Al reiniciar (`R`) o cerrar una escena de nivel, `SHUTDOWN` detiene y destruye los bucles de nivel y deja que los de sala compartidos se desvanezcan al completar su fundido; los SFX one-shot no bloquean ni se acumulan.
8. **Cobertura de SFX acordada.** Cada acción tiene clip propio: `sfx-jump`, `sfx-double-jump`, `sfx-wall-jump`, `sfx-land`, `sfx-step-0/1/2`, `sfx-drop`, `sfx-wall-grip`, `sfx-wall-slip`, `sfx-letter`, `sfx-checkpoint`, `sfx-death`, `sfx-door-locked`, `sfx-door-open`, `sfx-word-complete`, `sfx-victory`, `sfx-pause`, `sfx-unpause`, `sfx-toggle`. El rate se limita a `[0,5, 2]` y los pasos varían ligeramente de tono.
9. **Voz TTS.** Se pronuncia cada letra distinta la primera vez que se recoge en el intento y la palabra completa dos veces al completarla (D-003). Cualquier fallo de `speechSynthesis` se ignora sin romper el juego.
10. **Música relajante de selección (4 pistas).** Cada lugar del selector tiene su propio bucle procedural, sin percusión fuerte y con ataques/releases largos: Salón de Palabras (F mayor, pads cálidos y campanas suaves, 66 BPM), Mundo 1 · Mi Jardín (Do mayor, pads tibios y marimba pentatónica con chirridos tenues, 72 BPM), Mundo 2 · Mi Ciudad (Re menor, acordes Rhodes lo-fi, bajo suave y boom-bap muy tenue, 74 BPM) y Mundo 3 · Galaxia Peligrosa (Mi menor, drones profundos, pads etéreos y campanillas, 60 BPM). Son bucles de 4 compases (13–16 s) con colas/ecos envueltos (`wrap`) para un empalme sin clic. Suenan a volumen 0,24 (por debajo de la música de nivel, 0,36), respetan el mute global y el ducking TTS, y al cambiar de habitación se cruzan con un fundido lineal de 0,8 s (`ROOM_FADE_SECONDS`). El estado del bucle activo y los fundidos viven por Sound Manager (`WeakMap`) para sobrevivir al reinicio de `SelectorScene`; al entrar a un nivel, el bucle de sala se desvanece mientras arranca la música de nivel del mundo correspondiente (regla 4).

## Numbers
| Name | Value | Unit | What to watch in playtests |
|---|---|---|---|
| Frecuencia de muestreo | 22050 (nivel/SFX) · 11025 (bucles de sala) | Hz | Brillo suficiente para tonos cortos sin pesar en memoria; las salas son ambientes suaves de pocos armónicos |
| Formato PCM | 16 bits, mono, WAV cabecera 44 bytes | — | Compatibilidad de `decodeAudioData` en todos los navegadores |
| Catálogo total | 30 clips (20 SFX + 6 capas de nivel + 4 bucles de sala) | clips | Tiempo de síntesis en Boot (~2,7 s medido en Node con Node 26; oculto tras `CARGANDO...`) |
| Música de sala | 4 pistas, 4 compases (13,0–16,0 s), volumen 0,24, fundido 0,8 s | — | Que cada habitación se distinga sin cansar ni tapar SFX/voz |
| Tempo / compás del bucle de nivel | Mundo 1: 132 BPM × 32 pulsos = 320727 muestras = 14,545 s · Mundo 2: 112 BPM × 32 = 378000 = 17,143 s · Mundo 3: 96 BPM × 24 = 330750 = 15,000 s | — | Que cada mundo tenga una identidad rítmica/tímbrica propia y la tensión entre sin desfase |
| Duración de SFX | 0,07 s (paso) a 1,80 s (`sfx-victory`) | s | Que los cortos no se solapen hasta ensuciar la mezcla |
| Volumen música base / tensión | 0,36 / 0,28 | ganancia lineal | La capa de tensión debe oírse sin tapar la base ni los SFX |
| Ducking TTS | ×0,40 con recuperación exponencial `k = 8/s` | — | Que la voz se entienda sin que la música desaparezca de golpe |
| Intensidad por contexto | púas ≤300 px: 1; wall-slide: 0,72; caída >900 px/s: 0,5 | 0–1 | Transiciones que no distraigan en calma ni queden planas en peligro |
| Volumen SFX base / UI | 0,62 / 0,55 | ganancia lineal | Equilibrio entre pasos, saltos, recogidas y avisos |
| Fallback de decodificación | 4000 | ms | Que un fallo de audio nunca deje al jugador en Boot |

## Edge cases
- **Sin WebAudio o sin caché de audio:** `BootScene` entra directo a `Selector`; `GameAudio` no crea bucles de sala ni de nivel y `playSfx` ignora claves ausentes. La partida sigue siendo 100 % jugable en silencio.
- **Fallo de una decodificación:** `decodeAudio` emite `DECODED_ALL` también cuando todas las promesas terminan con error; si alguna clave falta, los SFX/bucles que falten se omiten sin lanzar. Si falta una de las dos capas del tema de un mundo, ese nivel queda sin música de nivel (sin fallback al tema legacy); las salas y los SFX siguen funcionando. El fallback de 4 s se programa después de la síntesis para que el catálogo ampliado no reduzca el tiempo de decodificación.
- **Audio bloqueado por autoplay:** al construir `GameAudio` los bucles se crean pero no se reproducen; el listener de `UNLOCKED` los arranca en el primer gesto. Si el jugador pausa antes de desbloquear, la pausa manda.
- **Mute persistido:** si `localStorage` guarda `'1'`, la sesión arranca con `SONIDO: OFF` y sin SFX; desmutear con `M`/badge emite `sfx-toggle`. Con `localStorage` bloqueado (modo privado) el mute funciona en la sesión sin persistir.
- **Pausa:** los bucles se pausan y reanudan en el mismo punto; `audio.update` no altera la mezcla mientras está en pausa. `M` y `R` siguen respondiendo durante la pausa.
- **Reinicio (`R`) o fin de escena:** `GameAudio.destroy()` detiene y libera ambos bucles de nivel y quita el listener de `UNLOCKED`; el mute global del manager es independiente y no se toca. Los bucles de sala no se destruyen al salir de `SelectorScene`: el estado compartido por Sound Manager conserva la pista activa al reiniciar la misma sala y hace crossfade si cambia; al entrar en un nivel se desvanecen y se liberan al terminar el fundido.
- **Cambio de sala del selector:** la pista anterior sigue sonando mientras baja de 0,24 a 0 y la nueva sube de 0 a 0,24 en 0,8 s; si se pausa justo durante el fundido de entrada a nivel, la pista residual también se pausa y se libera al reanudar.
- **Muerte/victoria con voz en curso:** el ducking tiene ventana temporal; si el TTS no está disponible no se llama a `duck` ni se rompe la recogida.
- **Música al completar:** la intensidad se fija a 0 al completar; el overlay de victoria suena con `sfx-victory` y la música sigue en calma.

## Open questions
- [ASSUMPTION] Los timbres procedurales, el volumen relativo y los bucles (14,5–17,1 s en niveles; 13–16 s en salas) gustan y no cansan en sesiones de 2–5 min; requiere playtest auditivo real en navegador (no hecho en esta pasada). En particular, que las identidades de Mundo 1 (jardín luminoso), Mundo 2 (ciudad legacy) y Mundo 3 (galaxia profunda) se distingan al oído en niveles.
- [ASSUMPTION] El ducking fijo de 40 % y la ventana estimada por longitud de texto son suficientes con las voces TTS reales, que varían por navegador y sistema.
- La mezcla usa ganancias en código y no nodos `GainNode` por bus; si en M2/M3 crecen las necesidades (p. ej. sliders de música/SFX), migrar a buses reales sin cambiar el catálogo.

## History
- 2026-12-18: designed e implementado en la pasada D-016 (catálogo procedural, `GameAudio`, integración en Boot/Game/HUD/Input); pendiente de playtest auditivo real en navegador.
- 2026-12-22: añadidos 4 bucles relajantes por sala del selector de puertas (`music-room-hall/world1/world2/world3`), crossfade de 0,8 s compartido por Sound Manager y fade-out al entrar en nivel; verificado con `npm run verify:audio` y `npm run build`, sin playtest auditivo en navegador.
- 2026-12-22: D-037 añade temas adaptativos de nivel por mundo (Mundo 1 Re mayor 132 BPM, Mundo 3 Mi menor 96 BPM; Mundo 2 conserva el par legacy 112 BPM), `GameScene` pasa `worldId` a `GameAudio` y el fallback de decodificación de Boot empieza tras la síntesis; catálogo ampliado a 30 clips y `verify:audio` a 638 checks. La única sesión de navegador autorizada no llegó a completar la captura por un fallo del script de inspección CDP; la escucha real sigue pendiente.
