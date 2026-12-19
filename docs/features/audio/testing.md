# Audio procedural y voz: testing

**Updated:** 2026-12-18 · [Design](design.md) · [Implementation](implementation.md)

## Acceptance criteria
- [x] TypeScript compiles and the production bundle builds. *(`npm run build` exit 0, 2026-12-18; Vite avisa del tamaño del chunk de Phaser, no bloqueante)*
- [x] El catálogo procedural genera 22 clips únicos (20 SFX + 2 capas de música) con cabeceras WAV válidas: PCM 16 bits mono 22050 Hz, `RIFF/WAVE/fmt /data`, tamaños exactos de `data` y coherencia muestras↔duración. *(`node /tmp/opencode/audio_verify.mjs`, 2026-12-18)*
- [x] Todos los clips tienen pico ≤ 0,98 (sin clipping) y RMS > 0,03; los SFX duran ≤ 2 s (máximo 1,80 s, `sfx-victory`). *(mismo script)*
- [x] Las dos capas de música tienen exactamente 378000 muestras (17,142857 s a 112 BPM × 32 pulsos) y sus extremos están cerca de cero (< 0,05) para evitar clics en el bucle. *(mismo script: base −0,017/−0,017; tensión 0,000/0,000)*
- [x] `GameAudio` con un gestor WebAudio simulado: si el audio arranca bloqueado, los bucles no suenan hasta `UNLOCKED` y entonces ambos se reproducen en el mismo tick; con audio desbloqueado arrancan al construir. *(mismo script, escenarios A/B)*
- [x] La capa de tensión entra con intensidad 1 y la base cede; `duck()` baja ambas capas al ~40 % y se recuperan al expirar la ventana; la pausa pausa ambos bucles sin reiniciarlos y reanudar no vuelve a llamar a `play()`. *(mismo script)*
- [x] `playSfx` aplica volumen/recorte y limita `rate` a ≤ 2, ignora claves no cacheadas y no emite nada si el audio está muteado o destruido; el gestor de audio ausente degrada a silencio sin errores. *(mismo script)*
- [x] El mute global silencia el manager, persiste en `wordjump.audio.muted` (`'1'`/`'0'`), se lee al construir y al desmutear emite `sfx-toggle`; `SHUTDOWN` detiene/destruye ambos bucles, elimina el listener de `UNLOCKED` y no restaura el mute global. *(mismo script)*
- [x] Integración estática: BootScene usa `buildAudioCatalog`, `decodeAudio`, `DECODED_ALL` y fallback de 4000 ms; GameScene crea `GameAudio`, actualiza con `delta`, pausa/reanuda con el overlay, hace ducking en TTS, calcula intensidad adaptativa y conecta los 16 SFX de gameplay/UI acordados (más `sfx-step-0/1/2` vía `STEP_SFX` y `sfx-toggle` en `GameAudio`). *(`node /tmp/opencode/assets_verify.mjs`, 2026-12-18)*
- [x] La tecla `M` está mapeada a `muteTogglePressed` por flanco en `CombinedInput`, el HUD tiene badge clicable `SONIDO: ON/OFF` con `setSoundMuted` y el texto de ayuda muestra `M sonido`. *(mismo script + `npm run build`)*
- [ ] Playback real en navegador: que los navegadores reproduzcan los WAV decodificados, que el autoplay se desbloquee con el primer gesto y que el mute persista tras recargar. *(no ejecutado: verificación en navegador no solicitada, AGENTS.md)*
- [ ] Mezcla audible: volumen relativo de música/SFX, timbres procedurales, transición calma→tensión y ducking real bajo las voces TTS del sistema. *(pendiente de playtest auditivo real)*
- [ ] La pausa y el reinicio (`R`) se oyen sin bucles duplicados ni cortes en un navegador real. *(lógica cubierta con mock en Node; falta oído real)*

## Playtest checks
1. Arrancar con el sonido activado y pulsar una tecla para desbloquear el audio: debe entrar la música base; al acercarse a las púas o deslizarse por una pared debe notarse la capa de tensión; al alejarse vuelve la calma.
2. Correr (pasos variados), saltar, doble salto, aterrizar desde alto, deslizarse por la pared (inicio/fin) y hacer wall-jump: cada acción debe tener su SFX sin saturar.
3. Recoger una letra, activar un checkpoint, morir, tocar la puerta bloqueada, completar la palabra y entrar en la puerta: comprobar `sfx-letter`, `sfx-checkpoint`, `sfx-death`, `sfx-door-locked`, `sfx-word-complete` + `sfx-door-open` y `sfx-victory`.
4. Pulsar `M` y el badge del HUD: alternar `SONIDO: ON/OFF`, verificar que se calla todo (la voz TTS sigue), que al desmutear suena el aviso, recargar la página y comprobar que el estado persiste.
5. Pausar con `ESC`/`P`: la música debe congelarse y seguir desde el mismo punto al reanudar; pulsar `R` dos veces y confirmar que no se solapan bucles.
6. Provocar una recogida de letra o completar la palabra y escuchar que la música baja mientras habla el TTS y se recupera después.

## History
- 2026-12-18: criterios escritos; catálogo WAV, `GameAudio` con mock WebAudio, cableado estático y build verificados en Node; playback/mezcla reales pendientes de navegador.
