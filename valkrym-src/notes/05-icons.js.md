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

## v5 (CONTRACT §22.17) — Runenmagie
- New icons (all flat SVG, no defs/ids/filters/gradients; keep ≥ 1 unit padding — pixel-tested at 192 px):
  - **Spells** = square rune tiles in their element colours (lightning navy/gold with `#ffe27a`/`#cfe8ff` glyphs, frost
    `#8fd8ff` on deep blue, nature `#9fffb0` on dark green, ravens `#b9a8ff` on violet): `spell_bolt` (bolt), `spell_chain` (bolt
    jumping between three struck foes), `spell_nova` (shock rings + radial sparks around a small bolt), `spell_storm` (dark cloud,
    three bolts, rain), `spell_lance` (ice spear with frost trail), `spell_shield` (faceted ice hexagon with algiz rune),
    `spell_blizzard` (pale cloud, wind, ice shards, snowflakes), `spell_avatar` (ice-crowned helm with glowing eyes, icicle beard),
    `spell_heal` (glowing plus over two cupped leaves), `spell_thorns` (thorn ring around a heart), `spell_wolves` (two spectral
    wolf heads), `spell_ravens` (raven with violet trail). `superconduct` = violet tile with crossed ice lance + bolt and a white burst.
  - **Talent passives** = round iron discs with gold rivets and one bold glyph each (element-neutral, they appear in several trees):
    `tal_power` sword + rising chevrons, `tal_crit` crosshair with red diamond, `tal_mana` mana crystal + gold plus badge,
    `tal_regen` crystal inside two circling arrows, `tal_cd` hourglass, `tal_range` arrow flying to a target, `tal_stun` handcuffs
    with dizzy stars, `tal_armor` heater shield with algiz, `tal_burst` explosion star, `tal_heal` heart with plus, `tal_soul` teal
    spirit flame with a paw, `tal_summon` spectral wolf head with a rank chevron, `tal_thorns` thorny branch with a blood drop.
    All 13 verified distinct at 36 px (and still distinguishable at 24 px).
  - **Trees** = bronze badges (like `village`): `tree_thunder` Mjölnir with bolts, `tree_frost` ice-crystal cluster on snow,
    `tree_spirit` tree of life.
  - `rune_magic` (tab: rune staff with violet orb + gold/blue/green runes), `mana` (ultramarine crystal — deliberately not a drop,
    so it never reads as thirst), `buff_mana` (bronze buff medallion with crystal + flow lines), `scholar` (navy trade sign with
    open rune book, rising rune, quill), `portal` (stone ring on a dais, violet/blue swirl, sealed by two crossed chains, glowing
    keystones), dungeons on a common mound: `dungeon_draugr` (grassy barrow, stone doorway, helmeted skull with green eyes),
    `dungeon_niflheim` (snow-capped ice rock, icicle mouth, blue glow), `dungeon_muspelheim` (basalt with lava veins, fiery mouth).
  - Items: `rune_staff_wood` (ash staff, bronze claw, one blue gem), `rune_staff_iron` (dark haft, iron bands, forked head, two
    gems), `rune_thunder` / `rune_frost` / `rune_soul` (tumbled stones tinted per element with sowilo / hagalaz / algiz glowing in
    `#ffd35a` / `#7fd0ff` / `#8fdc7a`), `rune_tome` (thick violet folio, gold corners, glowing rune seal, clasp — unlike the
    brown `save_slot` book), `mana_mead` (round glass flask with glowing blue mead and a rune tag — unlike the mug/horn meads).
- Resolution extras (`ICO_resolve`, all guarded with `typeof`): a `TALENTS` id resolves to its `icon` (actives → their spell's
  icon), a `SPELLS` id → its `icon`, a `MAGIC_TREES` / `RUNE_DUNGEONS` id → its `icon`; checked AFTER the alias table, so the v4
  aliases `thunder` → elem_thunder, `frost` → cold, `spirit` → summon and `shield` → round_shield keep their meaning (use the
  table `icon` fields for tree / spell icons).
- New aliases: `magic/magie/runenmagie/talent(s)` → rune_magic, `mp` → mana, `npc_scholar/gelehrter/runengelehrter/eyvind` →
  scholar, `runenportal/rune_portal/dungeons` → portal, dungeon ids → dungeon_*, `tree_nature` → tree_spirit, `tome/foliant` →
  rune_tome, `staff/runenstab` → rune_staff_wood, `runenfluss/mana_buff` → buff_mana, `supraleiter` → superconduct, bare spell
  names (`bolt`, `chain`, `nova`, `storm`, `lance`, `blizzard`, `avatar`, `heal`, `thorns`, `wolves`, `ravens`, `frostschild`) →
  spell_*, and `buff_shield/thorns/avatar/ravens/wolves/storm/blizzard` → spell_* (safety net for the UI's `'buff_' + id`
  fallback when `activeEffects()` entries are shown as buff badges).
- Coverage verified in a harness with the v5 core: every ITEMS / BUILD_PIECES / SKILLS / CREATURE_DEFS / ENGRAMS key, every
  `ELEMENTALS[sp].icon`, `TALENTS[id].icon` (and every talent id), `SPELLS[id].icon` (and every spell id), `MAGIC_TREES[i].icon`,
  `RUNE_DUNGEONS[i].icon` (and ids) resolve to a real icon, never the pouch; core's passive mapping equals §22.3; every icon
  parses as SVG; a cached call ≈ 0.1 µs.
