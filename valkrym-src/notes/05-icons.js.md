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

## v4 (CONTRACT §21.12)
- New icons: `rune_altar` (stepped granite altar, monolith with blue runes, ember bowl, rune posts), `elem_fire` (dark horse head with
  burning mane), `elem_frost` (blue-white bear with icicle crown + ice runes), `elem_thunder` (storm-grey mammoth, glowing tusks, bolts),
  `elem_shadow` (violet-black wolf, glowing eyes, smoke wisps) — the four elemental heads sit on a faint aura disc in the form colour;
  `summon` (rune circle + rising spirit flame), `worldmap` (parchment between rods, island, dotted route, red cross, fog corner),
  `travel` (rune-blue arc to a golden waypoint pin — distinct from the captain's `voyage` compass), `save_slot` (leather saga book
  with othala rune medallion), `file_export` / `file_import` (sheet with seal + gold arrow out / blue arrow in), `mouse` (with
  sensitivity arrows), `runestone` (serpent-band runestone, blue rune), `companion` (wolf head + heart badge).
- Extras for the world-map legend (optional): `player` (gold map arrow), `home` (longhouse with lit door), `fog` (unexplored).
- `travel` is no longer an alias of `voyage` (it is its own icon now). New aliases: `altar`/`ritual`→rune_altar, `map`/`weltkarte`→worldmap,
  `fast_travel`/`schnellreise`→travel, `save`/`slot`/`autosave`→save_slot, `export`/`import`→file_*, `sensitivity`→mouse,
  `thunder`/`lightning`→elem_thunder, `shadow`→elem_shadow, `elemental`/`spirit`/`dismiss`→summon, `unexplored`→fog, `you`→player.
  `fire`→campfire and `frost`→cold stay as before (use the `elem_*` ids / `ELEMENTALS[sp].icon` for forms). Engram `e_rune_altar`
  resolves to `rune_altar` via its piece.
- Coverage verified in a harness with 00-core: every ITEMS / BUILD_PIECES / SKILLS / CREATURE_DEFS key and every `ELEMENTALS[sp].icon`
  resolves to a real icon (no pouch fallback); every icon parses as SVG.
