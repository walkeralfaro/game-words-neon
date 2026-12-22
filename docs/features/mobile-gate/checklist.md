# Mobile gate — checklist manual

Comprobar en un navegador real (o emulación móvil con táctil) con la build de desarrollo/producción. Sin librerías externas.

## Escritorio (no táctil)
- [ ] Al cargar no aparece `#mobile-gate`; `body` no tiene `touch-device`.
- [ ] El juego carga y responde a teclado/ratón con normalidad.
- [ ] No se solicita pantalla completa automáticamente.

## Táctil sin Fullscreen API (p. ej. iPhone Safari)
- [ ] `#mobile-gate` aparece a pantalla completa con el botón «ENTRAR EN PANTALLA COMPLETA».
- [ ] Primer toque: el texto pasa a «El navegador no permitió la pantalla completa…» (menciona añadir a pantalla de inicio) y el botón a «CONTINUAR CON EL ÁREA DISPONIBLE»; el overlay sigue visible.
- [ ] Segundo toque: el overlay desaparece, `body` recibe `fullscreen-fallback` y el juego se puede usar con el área disponible.
- [ ] Consola sin errores ni promesas rechazadas sin capturar.
- [ ] Tras salir/entrar de fullscreen (si ocurre), `fullscreen-fallback` impide que el overlay reaparezca.

## Táctil con Fullscreen API rechazada
- [ ] Si `requestFullscreen` rechaza (permiso/gesto/iframe), se aplica el mismo flujo de fallback que arriba, sin errores en consola.

## Táctil con Fullscreen API aceptada
- [ ] El toque en el botón solicita fullscreen de `documentElement` con `{ navigationUI: 'hide' }`.
- [ ] Si `document.fullscreenElement` existe, se intenta `screen.orientation.lock('landscape')`; si falla, se ignora sin error.
- [ ] En Android con rotación automática desactivada, el juego pasa a landscape en fullscreen (el lock ignora el ajuste del sistema).
- [ ] El overlay se oculta y `body` tiene `is-fullscreen`.
- [ ] Al salir con Escape o gesto de atrás: `is-fullscreen` desaparece, reaparece el overlay con «Toca para volver al modo de pantalla completa.» y botón «VOLVER A PANTALLA COMPLETA».
- [ ] Pulsar de nuevo vuelve a entrar en fullscreen y oculta el overlay.

## Layout y controles táctiles
- [ ] El overlay cubre todo el juego y cualquier UI HTML; `mobile-gate[hidden]` no muestra nada.
- [ ] Padding respeta `env(safe-area-inset-*)` en notch/islas; botón con `min-height >= 52px`, `touch-action: manipulation` y `:focus-visible` visible con teclado.
- [ ] `#app` usa `100vh` de fallback y `100dvh`; en portrait táctil queda ~12px de margen lateral.
- [ ] Con `prefers-reduced-motion: reduce` no hay pulso/transición decorativa.
- [ ] Tras cerrar el gate: botón SALTO/ACCIÓN visible a la derecha, sin solaparse con HUD ni pausa; multi-touch mover+saltar responde; botón II pausa funciona.
- [ ] Tocar cualquier punto de la mitad inferior izquierda hace aparecer el joystick virtual bajo el dedo; solo se mueve en horizontal (eje X, con zona muerta), controla izquierda/derecha, y al soltar desaparece y detiene al personaje.
- [ ] Los badges táctiles del HUD (sonido, créditos) y el botón de salida de la pausa responden donde se pintan (hit-test alineado con el scroll de cámara).

## Verificación realizada (2026-12-20, Brave headless + CDP móvil)
- Portrait 390×844 y landscape 844×390 con táctil real: gate visible a pantalla completa, botón ≥52 px, fullscreen aceptado, `is-fullscreen` aplicado, salida/reentrada con overlay correcto; fallback sin Fullscreen API en dos toques con `fullscreen-fallback`; 0 errores de consola.
- Controles táctiles en `GameScene` (`m1-cat`): ◀/▶ mueven, multitouch ◀+SALTO salta, II pausa/reanuda y badge de sonido responde.
- Fix aplicado durante la verificación: en Phaser 4 el hit-test de hijos dentro de contenedores fijos usa el `scrollFactor` propio de cada hijo; se añadió `setScrollFactor(0)` a los hijos interactivos de `TouchControls`, `Hud`, `RoomHud`, `FullscreenToggle` y al botón de salida de pausa.
- Limitaciones observadas: `screen.orientation.lock('landscape')` no está disponible en el entorno headless (se rechaza y se ignora según diseño; el bloqueo real requiere dispositivo físico y, en navegadores sin la API como iPhone Safari, no es posible forzar la orientación). En portrait el canvas 16:9 queda como franja 366×206 con controles de ~25 px, mientras que en landscape mide 693×390 con controles de 50–56 px. El botón de pausa en pantalla landscape mide ~26×19 px, pequeño para el dedo.
