# Letras de la palabra

**Status:** in progress · **Updated:** 2026-12-18 · [GDD](../../GDD.md) · [Implementation](implementation.md) · [Testing](testing.md)

Cada nivel esconde las letras de su palabra como pickups dorados; recogerlas y verlas colocarse en el HUD es el objetivo del nivel (pilares 2 y 4). Al completar la palabra se abre la puerta de salida.

## Rules
1. El orden de recogida es libre: cada pickup es una posición concreta de la palabra (las repetidas son objetos separados: APPLE lleva dos P, índices 1 y 2).
2. Al tocar una letra, su hueco del HUD se rellena con la letra con un pop y un aro dorado, suena `sfx-letter` y un tono ascendente según cuántas faltan `[ASSUMPTION]`, se reproduce la animación de recogida (el orbe y el glifo hacen pop y desaparecen con destellos dorados/cian y bursts) y se pronuncia la letra si es nueva en la palabra; el pickup destruye su cuerpo físico y no reaparece al morir.
3. El HUD muestra siempre: palabra EN con huecos vacíos/rellenos, traducción ES pequeña e icono de la palabra.
4. Al rellenarse el último hueco: se abre la puerta de salida, la voz pronuncia la palabra EN dos veces `[ASSUMPTION]` y aparece un cartel "¡<PALABRA>! = <traducción>".
5. Morir no pierde letras. Abandonar el nivel al salón sí pierde las del intento (no se guarda hasta completar D-001).
6. Las letras nunca se colocan tras un peligro que exija una habilidad aún no enseñada en ese nivel (lo garantiza el diseño del nivel, ver GDD).
7. **Orbes animados y resaltados (D-016/D-017).** Cada letra es un orbe dorado de 68×68 px con borde oscuro fino, aro exterior cian-blanco brillante (`0x9df6ff`), halo dorado suave, pulso de escala, un anillo discontinuo cian giratorio y 3 destellos orbitando; el conjunto (orbe, glifo, halo, anillo y destellos) se mece ±12 px sin mover la hitbox estática de 68×68. El resaltado (aro brillante + anillo giratorio + halo) diferencia la letra como objeto coleccionable/interactivo frente al fondo y a las plataformas, y es puramente visual: no altera la recogida.

## Numbers
| Name | Value | Unit | What to watch in playtests |
|---|---|---|---|
| Radio del pickup de letra | 34 | px (orbe 68×68 px, hitbox 68×68 estática, D-015) | Letras "casi tocadas" que no cuentan; el vaivén visual de ±12 px no mueve la hitbox |
| Vaivén del orbe | y − 12 px, 950 ms ida y vuelta (`Sine.easeInOut`, bucle) | px / ms | Que se lea vivo sin dificultar el cálculo del salto |
| Pulso del orbe | escala 1 → 1,07, 780 ms ida y vuelta, bucle | — | Latido sutil, sin tapar el glifo |
| Halo dorado | `glow-soft` detrás, escala 2,4 → 2,75, alpha 0,55 → 0,82, 1080 ms, bucle | — | Que destaque sobre el fondo nocturno sin quemar la pantalla |
| Aro del orbe | radio exterior 16,4 oscuro + aro cian `0x9df6ff` (r 15,4) + dorado (14,2 → 8,8) | px rejilla 34×34 | Que la letra se lea como coleccionable incluso parada |
| Anillo giratorio | `letter-ring` 80×80, discontinuo, tinte `0x9df6ff` ADD, depth 5, giro −360° en 5200 ms y alpha 0,85 ↔ 0,45 / escala 1 ↔ 1,14 en 1080 ms | ms | Señal clara de "interactivo/recogible" sin tapar el glifo |
| Destellos orbitando | 3 `fx-spark` a radio 40 px, giro 360° en 3200 ms, bucle | — | Que se vean como chispas, no como ruido |
| Pop de recogida | orbe/glifo a escala 1,5 y alpha 0 en 180 ms; halo/anillo/destellos alpha 0 en 150 ms y se destruyen | ms | Feedback inmediato y limpieza total de la recogida |
| Aro dorado del HUD | rectángulo 44×48 con trazo dorado, escala 1 → 1,45 y alpha 0 en 270 ms | — | Que el ojo viaje del orbe al hueco relleno |
| Pausa de celebración tras completar | Overlay al entrar en la puerta (sin pausa temporizada en M1) | — | Que dé tiempo a oír la palabra sin aburrir |

## Edge cases
- Salir del nivel con la palabra completa pero sin entrar en la puerta: no cuenta como completado.
- TTS no disponible o sin voz EN: se omite la voz y el cartel sigue funcionando.
- Pulsar pausa justo al completar: la celebración se reanuda al volver.
- Dos letras solapadas en el mismo tick: cada overlap comprueba `runtime.collected`; una letra ya marcada no vuelve a sumar, sonar ni lanzar animación.
- La animación de recogida desactiva la hitbox estática antes de cualquier tween y destruye orbe, glifo, halo, anillo y destellos (con sus tweens detenidos); aunque el jugador siga encima del punto, no hay doble recogida.
- Completar la palabra con la última letra: la animación de recogida, el mensaje `¡Palabra! = traducción`, el flash de cámara, `sfx-word-complete`, `sfx-door-open` (a los 260 ms) y la voz de la palabra se disparan en el mismo flujo; la puerta cambia a abierta de inmediato.

## Open questions
- [ASSUMPTION] Pronunciar cada letra al recogerla puede saturar (hasta 8 letras); alternativa: solo al completar. Probar en M1.
- [ASSUMPTION] El halo, los 3 destellos y el aro dorado del HUD dan suficiente celebración sin recargar la escena; validar legibilidad y ritmo en playtest visual real.

## History
- 2026-12-16: designed.
- 2026-12-16: código M1 (CAT) en LevelBuilder/Hud/GameScene; pendiente de playtest.
- 2026-12-18: orbe de letra ampliado a 68×68 px (+20 %), hitbox 68×68 y glifo en escala 5 (D-015).
- 2026-12-18: orbes animados con halo, pulso y 3 destellos; recogida con pop/bursts y aro dorado en el HUD; `sfx-letter` (D-016).
- 2026-12-18: letras resaltadas como coleccionables/interactivas con aro cian-blanco en el orbe, anillo discontinuo giratorio y halo reforzado; el fondo parallax se atenúa y las plataformas ganan halo para que las letras destaquen (D-017).
