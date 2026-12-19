# Guardado y progreso

**Status:** done · **Updated:** 2026-12-18 · [GDD](../../GDD.md) · [Implementation](implementation.md) · [Testing](testing.md)

Progreso local persistente entre sesiones (GDD D-001, D-006, D-010, D-018) para el niño sin cuenta ni servidor.

## Rules
1. Todo el progreso vive en `localStorage` bajo `wordjump.save.v1` con `version: 1`; si el JSON falta, está corrupto o tiene otra versión se cae a los valores por defecto sin lanzar errores.
2. Desbloqueo secuencial global 1→15: inicialmente solo el nivel 1 (CAT); completar el nivel `n` desbloquea `n+1`; los niveles completados se pueden rejugar y nunca se vuelven a bloquear.
3. Estrellas por nivel (mejor marca): 1★ completar; 2★ terminar con ≤3 muertes; 3★ terminar con 0 muertes. Se guardan las mejores estrellas, el mínimo de muertes y el mínimo de tiempo; repetir un nivel peor no empeora la marca.
4. Personajes desbloqueados por progreso: KAI desde el inicio; UNIT-7 al completar SUN (orden 3); NOVA al completar APPLE (orden 5). El personaje elegido se guarda y solo puede ser uno desbloqueado.
5. El Mundo 2 se abre al completar APPLE (orden 5) y el Mundo 3 al completar ELEPHANT (orden 10).
6. Cada palabra completada se añade una sola vez a `learnedWords` (ids de `words.ts`), que alimenta el libro de palabras del salón.
7. El mute de audio queda fuera de este guardado (`wordjump.audio.muted`, D-016).

## Numbers
| Name | Value | Unit | What to watch in playtests |
|---|---|---|---|
| Clave localStorage | `wordjump.save.v1` | — | Que una versión futura pueda migrar |
| Versión de esquema | 1 | entero | Rechazar versiones desconocidas |
| Estrella 2★ | ≤3 muertes | muertes | Que sea alcanzable para un niño |
| Estrella 3★ | 0 muertes | muertes | Que premie una carrera limpia |
| Desbloqueo UNIT-7 / NOVA | orden 3 / orden 5 | nivel | Que el mensaje indique SUN / APPLE |
| Desbloqueo Mundo 2 | orden 5 completado | nivel | Que se abra junto con NOVA |
| Desbloqueo Mundo 3 | orden 10 completado | nivel | Que la puerta GALAXIA no se abra antes de ELEPHANT |

## Edge cases
- Almacenamiento bloqueado (modo privado): el progreso sigue funcionando en memoria durante la sesión; `setItem` en `try/catch`.
- Niveles desconocidos o campos basura en el JSON: se filtran/descartan al cargar; estrellas se limitan a 1..3; `unlockedLevel` a 1..15.
- Personaje guardado bloqueado o desconocido: se cae a `ninja`.
- Completar un nivel antiguo no baja el frente `unlockedLevel`; mejoras de marca sí actualizan `bestStars/bestDeaths/bestTimeMs`.
- `R` reinicia el nivel en curso sin tocar el guardado; abandonar con la pausa no registra resultado.

## History
- 2026-12-18: diseño e implementación M2 (D-018).
