# Checkpoints (tótem de baliza)

**Status:** in progress · **Updated:** 2026-12-18 · [GDD](../../GDD.md) · [Implementation](implementation.md) · [Testing](testing.md)

Zonas seguras que fijan el punto de reaparición tras morir (D-001, D-014). En la pasada D-016 el banderín 32×40 se sustituyó por un tótem de baliza neón de 72×96 px, con estado inactivo apagado y estado activo encendido y animado, para que el progreso del nivel se lea de un vistazo en la vista 1408×792.

## Rules
1. **Dato, no escena.** Cada checkpoint nace de `LevelData.checkpoints` (`col`, `feetRow`) mediante `LevelBuilder`; el tótem se ancla con su centro a 48 px sobre la fila de suelo (`feetToPixel(col, feetRow, 48)`, textura 72×96) y el punto de reaparición del jugador se calcula a 36 px sobre el suelo (centro del cuerpo 52×72).
2. **Zona de activación generosa.** El cuerpo estático del tótem tiene hitbox 112×88 px, mayor que el dibujo, para que no se salte una activación a mitad de aterrizaje. No es sólido: no bloquea ni daña, solo solapa al jugador.
3. **Primer contacto activa.** Al solaparse un checkpoint inactivo: pasa a activo, reproduce `checkpoint-active-loop` (2 frames en bucle), hace un pop visual de escala 1,14 y vuelve a 1, enciende un halo cian pulsante, lanza destellos/partículas doradas y cian, muestra `¡Checkpoint!`, suena `sfx-checkpoint` y actualiza el punto de reaparición. Los solapamientos posteriores con el mismo checkpoint ya activo no repiten nada.
4. **Estados visuales:**
   - **Inactivo:** paleta gris-azulada apagada (piedra, pizarra y acero), sin cian, oro, magenta vivo ni blanco; el núcleo del farol está oscuro.
   - **Activo:** acero claro, remates cian, farol de diamante con núcleo dorado/crema, estandarte cian con emblema claro, acentos magenta y destellos; dos frames alternan el ondeo del estandarte, el parpadeo del farol y la posición de los destellos.
5. **Reaparición.** Morir por púas, caída al vacío o foso respawnea en el último checkpoint activado (o en el spawn del nivel si aún no hay ninguno), con velocidad cero, sin perder letras. El estado activo y las letras se conservan durante el intento; `R` o volver a entrar reinician el nivel.
6. **Solo en zonas seguras y hitos separados.** El diseño de niveles coloca los checkpoints lejos de peligros (holgura ≥3 tiles respecto a pinchos de suelo) y como hitos separados al menos 12 tiles entre sí en los niveles 1–6 (CAT: columna 33 sobre la zona segura, D-034); el tótem activo puede quedar junto al punto de reaparición sin volver a dispararse.

## Numbers
| Name | Value | Unit | What to watch in playtests |
|---|---|---|---|
| Textura | 72×96 (rejilla 36×48 ×2) | px | Legibilidad del tótem frente a plataformas y fondo |
| Texturas | `checkpoint-inactive`, `checkpoint-active-0`, `checkpoint-active-1` | claves | Que el estado apagado/encendido se distinga sin mirar el HUD |
| Animación activa | `checkpoint-active-loop`, frames 0/1 de 240 / 200 ms, `repeat: -1` | ms | Ondeo legible sin resultar nervioso |
| Hitbox de activación | 112×88 | px (estático) | Que se active al pasar o aterrizar sin saltos involuntarios |
| Centro sobre el suelo | 48 | px | Que la base del pedestal (fila 47 de la rejilla) quede apoyada en el suelo |
| Anclaje de reaparición | 36 | px sobre `feetRow` | Que el jugador aparezca con los pies en el suelo, no hundido ni flotando |
| Pop de activación | escala 1 → 1,14 → 1, 130 ms por tramo, yoyo | — | Golpe de feedback claro |
| Halo activo | `glow-soft` cian, alpha 0 → 0,72, escala 1,8 → 2,9, 950 ms yoyo infinito | — | Que ilumine la zona sin tapar el tótem |
| Destellos de activación | 10 dorados + 8 cian; flashes dorado/cian de 320/280 ms | partículas | Confeti contenido, sin ruido visual |

## Edge cases
- **Dos checkpoints en el mismo tick:** cada uno es un objeto separado; el último que procesa el overlap fija el `respawnPoint` y ambos quedan activos.
- **Checkpoint activo pisado de nuevo:** el callback comprueba `!checkpoint.active`; no repite animación, halo, mensaje ni SFX.
- **Morir justo tras activar:** la reaparición usa el nuevo `respawnPoint` aunque el halo/pop sigan animándose; el tótem ya está activo y no se re-dispara.
- **Caída al vacío:** `player.y > alturaDelMundo + 80` llama a `killPlayer()` y respawnea en el último checkpoint activo.
- **Reinicio (`R`):** el nivel se reconstruye desde `LevelData`; todos los tótems vuelven a `checkpoint-inactive` y el respawn vuelve al spawn.
- **Teletransporte de depuración (`T`):** mueve el respawn al punto de la zona de destino (spawn o `testSpawn`) sin activar tótems.
- **Textura o animación ausente:** si `checkpoint-active-loop` no existe, `activateCheckpoint` aplica `checkpoint-active-0` directamente como fallback.
- **Sin sonido:** la activación funciona igual si `GameAudio` está en silencio o muteado.

## Open questions
- [ASSUMPTION] El pop de 1,14 y el halo pulsante comunican "checkpoint guardado" sin confundirse con un pickup; validar en playtest visual real.
- [ASSUMPTION] La paleta inactiva gris-azulada se lee como "apagado" sobre fondos oscuros en todos los temas de mundo que lleguen en M2.

## History
- 2026-12-18: feature documentada en la pasada D-016: tótem 72×96 (36×48 ×2), activo con animación de 2 frames, halo, partículas y `sfx-checkpoint`; hitbox 112×88; pendiente de playtest visual/auditivo en navegador.
