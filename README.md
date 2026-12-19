# Word Jump

Plataformas 2D de precisión para aprender inglés: corre, salta y recoge las letras de una palabra para abrir la puerta de salida.

Hecho con **Phaser 4.3 + TypeScript + Vite**. Todos los gráficos y el audio se generan por código.

## Empezar

```bash
npm install
npm run dev      # servidor de desarrollo
npm run build    # typecheck + build de producción
```

## Contenido

- 15 niveles en 3 mundos, una palabra en inglés por nivel.
- 3 personajes: KAI (ágil), UNIT-7 (impulso cargado) y NOVA (jetpack).
- Selector de puertas tipo Kirby, checkpoints, progreso guardado en `localStorage`.
- Controles: teclado, gamepad y táctil.

## Estructura

```
src/game/scenes/   Boot, selector y nivel
src/game/systems/  físicas, texturas, audio, HUD, guardado
src/game/data/     niveles, palabras, personajes y mundos
docs/              GDD, arquitectura y notas por feature
```

## Docs

- [GDD](docs/GDD.md)
- [Arquitectura](docs/ARCHITECTURE.md)

## Créditos

- **Desarrollo:** [Walker Alfaro](https://www.walkeralfaro.com)
- **Motor:** Phaser 4.3
- **Última versión:** v0.1.0 — 2026-12-19
