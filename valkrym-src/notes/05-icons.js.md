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
  ids are also tried lower-cased; a few aliases map to existing icons (`weight`→`carry` until v5 — own icon since v6, `level`→`xp`, `tamed`→`beastmaster`,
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

## v6 (CONTRACT §23.19) — Ausrüstung, Bergbau, Reittiere & Bestien
- All new icons are flat SVG in the house style (no defs/ids/filters/gradients; ≥ 1 unit padding — pixel-tested at 192 px; every icon
  parses as SVG; preview-checked at 36 / 64 / 150 px and 24 px).
- **Material tiers** (shared palette `TR` inside `ICO_DRAW`) so every set reads at a glance: leather brown (`K.l*`), bronze orange-gold
  `#c98a3e`, iron = the v1 iron blue-grey (`K.s*`, matches `iron_helmet` / `iron_armor`), steel near-white blue `#c3cfdc` with white
  sparkle, rune = dark mithril `#3a4260` with **violet glow lines** (`#b48cff`, halo + white core), legend = dark steel + gold trim + an
  orange (`#ff9d2e`) aura.
- Items (all 54 of §23.4): ores (`copper_ore` green-grey rock + copper nuggets + patina, `tin_ore` brown rock + dull grey nuggets,
  `silver_ore` dark rock + bright nuggets + sparkles, `rune_ore` black-blue rock + glowing blue crystals), ingots (two bars bronze /
  steel with damascus waves; one big shiny silver bar; one dark-blue rune bar with a glowing violet rune), raw gems with distinct
  silhouettes (ruby faceted chunk, sapphire bipyramid, emerald prisms on a rock), `sabre_fang`, `griffin_feather`, picks
  (`bronze_pick`, `steel_pick` = iron_pick geometry recoloured), helmets per tier (cap with fur band + ear flaps / conical spangenhelm
  with cheek guards / closed steel helm with eye slits and cheek plates / dark rune nasal helm with glow lines / gold-trimmed jarl helm
  with spectacle guard + mail), bodies (`bronze_armor` scales, `steel_armor` plate + pauldrons + faulds, `rune_armor` dark mail + glowing
  rune), legs (`LEGP` pair: leather trousers; metal tiers = thigh plates + knee cops + greaves over leather/mail), boots (pair, back boot
  darker), cloaks (`cloak_fur` fur collar + bronze brooch, `rune_cloak` midnight cloak with silver hem + violet runes, `cloak_valkyrie`
  white feather rows + gold collar), talismans (`talisman_wolf` fang on a cord, `silver_ring` with empty socket, `talisman_silver`
  knot disc, `rune_amulet` hexagonal mithril with glowing rune, `talisman_odin` amber eye in gold; talismans/ring show a small socket),
  shields (`iron_shield` planks + iron rim + band, `steel_shield` 8 steel plates, `rune_shield` dark with violet rune ring,
  `shield_yggdrasil` gold rim + world tree), saddles (horse_saddle geometry dressed per species: elk antler handles + green flap,
  sabretooth striped fur pad + fang charm, panther dark + crescent, griffin tan + second stirrup + feather, iceboar frosty pad +
  snowflake), barding (`horse_armor` chanfron + mail crinet, `bear_armor` / `mammoth_armor` = the v1 heads with rune / steel plates,
  `griffin_armor` breastplate with wing emblem).
- Creatures (heads, like v1): `elk` (palmate antlers, moose nose), `sabretooth` (tan, stripes, long fangs), `panther` (black, green-
  yellow eyes, faint violet aura so it reads on dark slots), `griffin` (eagle profile, gold beak), `iceboar` (blue-grey, ice-crystal crest,
  tusks), `troll` (stone face, moss, tusks). Forms: `elem_nature` (moss-green elk with glowing rune + leaves on a green aura),
  `elem_rune` (dark rune-stone troll with golden runes on a gold aura).
- Stances: round badges with the `STANCES` colours as rim: `stance_aggressive` crossed swords (red), `stance_neutral` shield + paw
  (yellow), `stance_passive` paw + leaf (green). The v1 mode icons `aggressive` / `follow` / `stay` are unchanged.
- Mount abilities = bronze-rimmed tiles: `ab_leap` (pounce arc + claw marks), `ab_charge` (lowered head with horn + speed lines),
  `ab_glide` (spread wings + wind), `ab_smash` (stone club hitting the ground); extras for the remaining kinds so `'ab_' + kind` always
  resolves: `ab_jump` (horseshoe + arc), `ab_roar` (fanged maw + sound waves), `ab_stomp` (mammoth foot + shock rings).
- Misc: `weight` (iron weight with „kg“ — now its own icon; `carry` stays the backpack), `bag` (tied leather loot sack with bronze clasp
  and gold glint — unlike the rune `pouch`), `barding` (empty armour-slot ghost: plated caparison with mail skirt), `upgrade` (hammer +
  anvil + green arrow), `socket` (gold setting + ruby), `era5` (closed steel helm with violet rune between rune-ore crystals).
- Resolution: `era5` / `era_5` (regex now 1–5); a `STANCES` id resolves to its `icon` (but `aggressive` keeps the v1 mode icon because
  direct icon ids win — use `STANCES[s].icon`); `ab_<species>` / `ability_<kind>` → `ab_<MOUNT_ABILITIES[sp].kind>` (fallback ab_charge).
  New aliases: `weight/overweight/traglast/gewicht/kg` → weight, `loot_bag/beutebeutel/saddlebag(s)/satteltaschen/pack` → bag,
  `aufwerten` → upgrade, `sockeln/gem/gems/edelstein` → socket, `ruby/sapphire/emerald` (+ German) → gem_*, `mount_armor/panzerung/
  armor_slot` → barding, node types `ore_copper/ore_tin/ore_silver/ore_rune/ore_iron` → the ore items, `rock` → stone, slot names
  `legs/feet/boots/cloak/cape/talisman/ring/amulet/helm(et)` → the leather/basic pieces, `set_<key>` → that set's chest piece,
  `nature/waldgeist` → elem_nature, `titan/rune_titan` → elem_rune, `neutral/passive/stance` → stance_*, bare ability kinds
  (`leap/charge/glide/smash/jump/roar/stomp`) → ab_*, `copper/tin/steel/bronze/mithril/ingot/ore` → materials, `fang/feather` → trophies.
  `rune` keeps its v1 meaning (engram) and `frost/fire/thunder/shadow` keep theirs (use `ELEMENTALS[sp].icon`).
- Coverage verified in a harness with the v6 core: every ITEMS / BUILD_PIECES / SKILLS / CREATURE_DEFS / ENGRAMS key, every `ERAS[i].key`,
  every `ELEMENTALS[sp].icon`, every `STANCES[s].icon`, `'ab_' + MOUNT_ABILITIES[sp].kind`, `GEAR.SLOT_GHOST` / `GEM_IDS` / `LEGENDARY` /
  `SETS[*].members` resolve to a real icon (never the pouch); the 54 §23.4 ids + the 21 other §23.19 ids resolve to themselves;
  cached call ≈ 0.08 µs.
