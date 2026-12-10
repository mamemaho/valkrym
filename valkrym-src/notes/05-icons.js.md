# 05-icons.js — notes (extensions only; nothing in the contract was removed or renamed)

- `iconSVG(id, size = 48)` returns `<svg viewBox="0 0 48 48" width height xmlns class="vk-icon vk-icon-<id>" data-icon="<id>" aria-hidden="true">…`.
  No `<defs>`, ids, gradients or filters → the same markup can be injected any number of times. CSS `width/height` on
  `.vk-icon` override the size attributes. `size` may also be a CSS length string (`'100%'`, `'2em'`); invalid sizes fall back to 48.
- Results are cached (body per id, full string per id+size); a cached call costs well under 1 µs. Still: only touch the DOM on change.
- Covered ids: every `ITEMS`, `BUILD_PIECES`, `SKILLS`, `CREATURE_DEFS` key, `era1..era4`, `hp, stamina, melee, carry, hunger, thirst,
  cold`, `lock, xp, engram`. Unknown / non-string ids → generic rune pouch (also reachable as `'pouch'`). Never throws.
- Extra icons (optional, use if handy): `torpor` (purple sleep spiral), `armor` (heater shield, for a defence stat), `sun`, `moon`,
  `sound`, `mute` (blowing horn), companion modes `follow`, `stay`, `aggressive`.
- Convenience resolution: engram ids (`e_bow`, …) resolve to the icon of the first recipe/piece they unlock; `era_2`/`era-2` → `era2`;
  ids are also tried lower-cased; a few aliases map to existing icons (`weight`→`carry`, `level`→`xp`, `tamed`→`beastmaster`,
  `saddle`→`horse_saddle`, `shield`→`round_shield`, `body`→`leather_armor`, `head`→`iron_helmet`, `ammo`→`arrow`, `boat`→`karve`, …).
- Skill icons are bronze medallions (so they never get confused with the axe/pick/sword items); creature icons are heads.
- Icons are drawn for a dark slot background; they keep ≥ ~1 unit of padding inside the 48-unit box (verified by a pixel test).
