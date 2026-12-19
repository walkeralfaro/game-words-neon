# Guardado y progreso: testing

**Updated:** 2026-12-18 · [Design](design.md) · [Implementation](implementation.md)

## Acceptance criteria
- [x] Fresh save defaults: `unlockedLevel: 1`, KAI, no levels, no words; World 1 open / Worlds 2 and 3 locked; CAT open / DOG locked; only KAI unlocked. *(`node /tmp/opencode/save_verify.mjs`)*
- [x] Sequential progression: CAT→DOG→SUN unlocks UNIT-7 at SUN; MOON→APPLE unlocks NOVA and World 2/HOUSE; stars follow 3/2/1 by deaths; learned words unique. *(same script)*
- [x] Persistence across reload and selected character saved; replay improves best stars/deaths/time and worse replay never degrades best or frontier. *(same script + browser session 1 save dump and reload; browser session 2 reload with robot save)*
- [x] Corrupt JSON, wrong schema version, unknown level ids, out-of-range values and locked selected character fall back/sanitize without throwing. *(same script)*
- [x] Browser real flow writes the save on CAT completion and HOUSE completion (`localStorage wordjump.save.v1` dumped in sessions 1-2) and Selector reflects unlocked next level/stars after returning and after reload.
- [x] World 3 remains locked until ELEPHANT (order 10) is complete, then unlocks; progression frontier reaches level 15 after the campaign. *(`npm run verify:progression`; in-memory SaveStore)*

## History
- 2026-12-18: `save_verify.mjs` 21 checks PASS; browser sessions 1-2 verified real save writes/reloads (`m2_04_complete`, `m2_05_world1_star`, `m2_14_house_complete`, `m2_15_world2_after`).
