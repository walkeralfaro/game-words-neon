# AGENTS.md — Videojuego con Phaser

Este proyecto es el desarrollo de un videojuego. La biblioteca de desarrollo es **Phaser** (versión instalada: 4.3.0, según `node_modules/phaser/package.json`).

## Flujo obligatorio para tareas de desarrollo de videojuegos

For any game-development task, load the `router` skill first and follow the skill it points to.

1. **Diseño y jugabilidad:** carga primero la skill `router` de `.opencode/skills/router/SKILL.md` y sigue la skill de desarrollo que indique (nivel, brief/GDD, game feel, IA, UI, etc.).
2. **Código Phaser:** antes de escribir código, lee `phaser4-core` en `node_modules/phaser/skills/phaser4-core/SKILL.md` y después la skill específica de Phaser para el tema (escenas, físicas arcade, cámaras, tweens, tilemaps, audio, etc.).
3. **Documentación detallada de Phaser:** consulta `node_modules/phaser/docs/` para los temas cubiertos ahí (rendering, shaders, luces, patrones de píxel, texturas comprimidas, etc.).

## Fuentes de verdad

- **Reglas y API de Phaser:** `node_modules/phaser/skills/` — cada carpeta contiene un `SKILL.md` con las reglas, trampas y nombres de API exactos de esa área de Phaser 4.
- **Documentación actualizada de Phaser:** `node_modules/phaser/docs/` — las guías de cómo utilizar la herramienta.
- **Skills de desarrollo de videojuegos:** `.opencode/skills/` — diseño de niveles, brief/GDD, game feel, IA, UI y demás áreas de diseño, independientemente del motor.
- Si hay conflicto entre el conocimiento previo de la web/memoria y estas fuentes locales, mandan las fuentes locales de la versión instalada.
- `node_modules/phaser/` es solo de consulta: no editar su contenido.

## Restricciones

- El stack es Phaser: no asumir APIs de Phaser 3 ni de otros motores; verificar siempre en las skills/docs locales de Phaser 4.
- No se ejecutará ninguna verificación en el navegador (browser playtest, screenshots, Playwright, etc.) a menos que se solicite explícitamente.
