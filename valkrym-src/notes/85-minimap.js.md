# 85-minimap.js — notes (extensions, assumptions, deviations)

Contract §15 is implemented as written (`class MinimapRenderer`: `init()`, `update(dt)`, `setZoom(v)`, field `zoom`).
Top-level names: `MinimapRenderer` + `MAP_*` only. No lights, no scene objects, no input bindings, no DOM besides `#minimap`.

## Things other modules should know

- **Canvas / HiDPI:** draws into `#minimap` (220 × 220). All drawing happens in a logical 220-unit space. If the stylesheet
  pins the canvas' layout size (e.g. `width: 220px; height: 220px`) and the displayed size × `devicePixelRatio` is larger
  than the backing store, the minimap **raises `canvas.width/height`** (square, max 640) so ring and markers stay crisp;
  it checks this at init and every 1.5 s (canvas hidden → skipped). If the layout turns out to follow the width/height
  attributes (no CSS size), the attributes are restored and never touched again. → `ui.css` should give `#minimap` an
  explicit CSS width/height. A resize of the canvas by somebody else is detected and handled on the next draw.
  If `#minimap` does not exist at `init()`, a detached canvas is used (`G.minimap.canvas`) so nothing breaks.
- **Zoom:** `setZoom(v)` → magnification, clamped to 0.5 … 3 (1 = 130 m visible radius, 2 = 65 m, 0.5 = 260 m), returns the
  clamped value; the change is animated. Input belongs to the UI (clicks) — nothing is bound here. For a HUD click there
  is `cycleZoom()` (1 → 1.75 → 0.6 → 1).
- **Redraw rate:** 15 Hz (every frame while the zoom animates or after `'loaded' / 'structuresChanged' / 'creaturesChanged' /
  'mountChanged' / 'playerRespawned'`). One redraw ≈ 0.05–0.1 ms (two `drawImage` + a few dozen tiny paths), no allocations.
  The loop does not call `update()` while paused, so the map simply freezes then; `redraw()` forces a frame.
- **Init cost:** ≈ 170–200 ms once (base chart). The chart is **768 px** (brief: "~512") because it is cheap enough: the
  terrain is sampled on a 385² node grid (`getHeight` + `getBiome` on land only) and pixels interpolate height / gradient /
  biome colour between nodes, so ink lines are crisp at 768 px for less terrain calls than a direct 512² sampling.
- The world is deterministic, so the chart is never rebuilt on load. `rebuild()` exists if the terrain ever changes.

## What is drawn (all read-only access)

- Base chart (`G.minimap.base`, a 768² canvas of the whole island, north-up, x → right, z → down; free for the UI to reuse
  for a big map): depth-shaded fjord water with two "water lining" contours, thin bright coast line with an ink shadow,
  biome colours with soft painted borders, NW hill shading, 14 m contour ink, parchment blotches/grain, hand-drawn firs,
  ridge marks, snow drifts, grass ticks, wave strokes, freshwater springs (`G.world.springs`) as light ponds and the
  ruined dock as a plank walk (found generically: the narrow raised strip around `G.world.dock.pos`).
- Frame (pre-rendered per backing-store size): bronze ring with bevels, recessed band with engraved rune words
  (ᚹᚨᛚᚲᚱᛉᛗ-style glyphs built from line segments), N / O / S / W plaques (N in red enamel with a pointer), 8 rivets,
  inner groove, glass vignette.
- Live: player arrow (heading = `boat.yaw` / `mount.yaw` / `player.yaw`; on a hull glyph while rowing, in a green ring while
  riding; grey when dead) + a soft view cone along `player.camYaw`; tamed creatures green (saddled mounts with a dark pip);
  wild animals within 70 m (`wildRange`): aggressive species red, others dim, unconscious ones violet; anything in
  `state` `'chase'|'attack'` with `target === 'player'` (or the ridden mount) is drawn red, pulsing, at any distance inside the
  view, and sets `G.minimap.threat = true` (the inner lip of the ring pulses red — the HUD may use the flag too);
  boats (blue hulls, rotated by `yaw`); beds from `G.building.beds()` as house icons (the bed within 3.4 m of
  `G.player.spawn` is golden with a halo); lit `campfire` / `furnace` / `torch_stand` pieces (`piece.lit`) as flickering
  orange dots; `foundation` footprints and `palisade` lines from `G.building.pieces`; runestones (blue/orange glow while
  unread — uses the optional `rs.color` —, grey once read); anchor at `G.world.dock.pos`.
- Rim arrows (max. 14, fanned out when they would overlap): beds, boats, all tamed creatures, and the dock **only while no
  bed is claimed** (it is the respawn point then).
- Night: the chart is tinted dark blue by `G.world.nightFactor()`; markers and fire glows stay bright.

## Extensions (optional)

`cycleZoom()`, `redraw()`, `rebuild()`, `worldToMap(x, z, out)` (→ logical canvas coords), fields `radius` (visible metres),
`wildRange`, `visible` (set `false` to skip drawing), `threat`, `base`, `frame`, `canvas`, `ctx`, `ready`, `buildMs`.

## Assumptions

- `G.world.getHeight/getBiome` work at `init()` time (world is initialised before the minimap — bootstrap order §3).
- `G.building.pieces[i]` = `{ id, pos:{x,z}, rotY, lit? }`, `G.creatures.list[i]` = `{ pos, alive, state, target, tamed,
  saddled, rider, def|species }`, `G.boats.list[i]` = `{ pos, yaw }` as in the contract / the real fragments.
  `G.creatures`, `G.boats`, `G.building` may be null or empty; a non-finite player position keeps the last valid one.

## v2 – Kattegat (CONTRACT §19.10)

Everything is pull-based and guarded: without `G.world.village`, `G.world.treasures` or `G.creatures.rumorTarget` the map
draws exactly as in v1 (no throw, no warning). No new public API, no new events, nothing saved.

- **Chart ink** (`MAP_inkVillage`, step 6 of `MAP_buildBase`): trodden ground + palisade ring of `village.radius` around
  `village.x/z` with a gap and two gate posts per entry of `village.gates` (gap direction = centre → gate, opening ≈ 7 m),
  `village.pier` as a plank walk (object **or** array of `{ x0, x1, z0, z1 }`), one wooden longship glyph per
  `village.ships` entry (`x, z, yaw, length, beam`; furled sail striped red / blue alternately). Being chart ink it gets the
  night tint and the glass vignette. The village is read at `init()`; if `G.world.village` only appears later (or the object
  is replaced), the 1.5 s housekeeping tick inks it onto the existing chart (`_inkLate`, no terrain re-sampling).
  `rebuild()` still re-samples everything.
- **Village emblem**: dark round badge (r ≈ 7.1 logical px, gold rim, golden helmet with brow band, nasal and cheek guards —
  the motif of the `village` icon) with a soft gold halo and a glint wandering round the rim. In range it sits on
  `village.x/z`; beyond `MAP_VIL_LIM` (80.6 px) it is clamped to the inner rim, shrinks to 92 % and grows a small gold
  pointer wedge outwards (all continuous, nothing pops). It never paints on the bronze ring (pixel-checked). While the
  player's own arrow stands on it, it fades to 40 %.
- **Rumour marker**: `G.creatures.rumorTarget()` (typeof-guarded, called once per redraw) → skull glyph in bone gold with
  ember eyes on a red-gold glow, two expanding rings (red / gold, 1.2 Hz), live position, clamped to the rim with the same
  pointer wedge. It does not set `threat`. Expiry / persistence belong to the creatures module.
- **Rim arrows vs. clamped badges**: a clamped badge blocks its sector (±0.17 / ±0.16 rad) for `_rim()`; arrows are fanned
  out past it (up to 10 instead of 6 fan steps while a badge is clamped; unchanged otherwise). Placement is computed in
  `_placeBadges()` before the first rim arrow. Rumour and village on the same bearing sit side by side (0.2 rad apart); a
  clamped emblem that would land on the visible dock anchor steps aside along the rim.
- **Treasure chests**: unopened `G.world.treasures[i]` (`{ pos, opened }`) inside the visible map radius get a small chest
  glyph with a faint gold twinkle; the glyph is pushed ≥ 7 px away from the rune mark of the stone it stands next to.
- **Village fires** (extension, not required by §19.10): `village.fires` are drawn like lit player fires
  (`kind === 'campfire'` large, everything else torch-sized), so the village glows on the night chart.
- Draw order: places → village fires, chests, emblem → creatures → rumour marker → boats → player.
- Refactor without behaviour change: the fire dot of `_drawPlaces` moved into `MAP_fireDot`. New sprite `_glowEmber`
  (built in `_setupSize` like the others). Cost: ≈ 0.025 ms per redraw in total, no allocations.

Assumptions: the palisade is (close to) a circle of `village.radius`; `gates[i]` lie on or near that circle; ship `yaw`
follows the model convention (forward = (sin yaw, cos yaw)); treasures are plain objects with `pos.x/z` and `opened`.
"Within range" for chests = the visible map radius (same rule as runestones) — they stand next to runestones, which are
shown at that range anyway.

## v4 – fog of war + world map (CONTRACT §21.4)

All names as in the contract: `MAP_FOG_N = 256`, `MAP_FOG_R = 60`, field `fog` (Uint8Array 8192), `revealAt`, `isRevealed`,
`exploredShare`, `serialize`, `deserialize`, `drawWorldMap`, `worldMapPois`, `worldMapHit`. New top-level names are `MAP_*` only.

**Fog**
- Bit layout: cell (i, j) with i = ⌊(x + 550) / 4.297⌋, j = ⌊(z + 550) / 4.297⌋; bit index `j·256 + i`, byte `idx >> 3`, bit `idx & 7` (LSB first).
  `revealAt` reveals every cell whose centre is within r of the point (the cell under the point always), returns the number of new cells,
  writes the alpha byte of the cell into the 256² fog ImageData if it exists (no allocation). `isRevealed` = false outside the chart / NaN.
- `update(dt)` reveals a 60 m disc around `G.player.pos` every 0.25 s, only while `G.state.started` (the title screen reveals nothing);
  `'playerTeleported'` makes the next frame reveal at once. Runs while a modal is open; the corner minimap itself skips its redraw while
  `G.state.menuOpen` (no fog on the corner minimap).
- Land mask: taken from the base chart's terrain node grid (no extra terrain sampling; `MAP_buildBase(world, N, aux)` now fills
  `aux = { H, B, BN }`). A cell is land if any of the 4 nodes around its centre is above the shore line.
  `exploredShare()` = revealed land cells / land cells, computed from the bitsets on every call (popcount table, ≈ 8 k ops) — so it is
  correct even if somebody writes `fog` directly.
- `serialize()` → `{ v: 1, n: 256, fog: base64 }` (10 924 chars). `deserialize(d)`: clears, decodes only `n === 256` + 8192 bytes (bad base64,
  other `n`, missing section → empty), then reveals 60 m around the player, `G.world.spawnPoint` and `G.world.village`.
- Extensions: `revealAll()` (→ 1, for `G.debug.revealAll()`), `clearFog()`.

**World map** (`drawWorldMap(canvas)`)
- Backing store = CSS size × DPR (DPR ≤ 3, both edges ≤ 2048), only written when it changes. A canvas without layout (`clientWidth 0`) is
  drawn at its current backing size and POI `cx/cy` are then backing px.
- Three cached layers, rebuilt only on size change (and the sheet when the base chart changes): (1) torn parchment sheet (seamless
  384² procedural tile, stains, mead rings, folds, burnt edge, drop shadow) with the chart printed on it (`this.base` recoloured once for
  parchment — sea → ink-wash blue-green, land a little sepia; read back once through a `willReadFrequently` canvas — plus the paper grain
  multiplied over it); (2) fog: `rgba(34,26,16,0.88)` with paper mottling, masked by the 256² fog image blurred 1.3 px (`ctx.filter`, if
  available) and upscaled smoothly — recomposited only when the fog bytes changed (FNV hash per draw); (3) frame: double ink border with a
  rune band (futhark glyphs of valkrym / nordmeer / fjordland / sagaheim / kattegat), corner knots, a graticule tick every 100 m, compass rose
  (N in red, letters N / O / S / W) in the north-eastern sea, scale bar „0 … 100 m“ in the south-western sea, sea name „Nordmeer“.
  Wide canvases get a title „VALKRYM · Insel im Nordmeer“ and a longship vignette in the left margin and a rune seal (valknut) in the right one;
  tall canvases get title above and the ship below the chart.
- Per draw: region labels „Kattegat-Bucht“ (sea style, in the bay south of the moored ships), „Strand der Ankunft“ (beside `spawnPoint`),
  „Nordtundra“ (centroid of the tundra north of the centre) — their alpha is 0.3 + 0.7 × the explored share around them (they come out of
  the fog as you explore). Then the POIs. Cost after the first call: ≈ 0.1 ms (cached) / a few ms when the fog changed; first call ≈ 12 ms.
- POIs (draw order bottom → top): runestones (read or revealed only), own `rune_altar` pieces, beds / home bed, boats (not the one the player
  sits in), tamed creatures (companions green, elementals `ELEMENTALS[species].css` with a ring), village badge (always) + village altar,
  rumour skull (always), player. The village altar lies inside the badge at normal sizes: it is drawn on the badge's rim along its true
  bearing, and its POI `cx/cy` is where it is drawn.
- `worldMapPois()` returns the array built by the last draw (a new array per draw; `[]` before the first). Entries
  `{ kind, id, x, z, label, travel, cx, cy }`; ids: `'player'`, `'village'`, `'altar:village'`, `'altar:<piece uid>'`, `'bed:<i>'` (kind `bed` or
  `home`), `'boat:<boat id>'`, `'creature:<id>'`, `'runestone:<id>'`, `'rumor'`. Labels: „Du“, „Kattegat-Außenposten“, „Runen-Opferaltar“, „Bett“,
  „Zuhause (Bett)“, „Karve“, `displayName()` of the creature, „Runenstein“, „Gerücht: Alpha-<def.name>“. Travel: village → copy of
  `village.travel` (fallback village centre), beds → `{ x, z, yaw: 0 }`; everything else `null`.
- `worldMapHit(canvas, cssX, cssY)`: nearest POI within 14 CSS px; a travel POI within range wins over a nearer non-travel one; else null.
- Init: the parchment tile and the recoloured chart are prepared in `init()` (loading screen; total minimap init still ≈ 175 ms).

**Needs from others**: UI should give `#worldmap-canvas` an explicit CSS width/height (the backing store follows it) and redraw after
resizes; `G.debug.revealAll()` (loop) can call `G.minimap.revealAll()`; the loop calls `deserialize(data.minimap)` also when the section is
missing (it does: `deserialize(undefined)` → empty fog + surroundings).

v4 fix round: boats on the world map use `MAP_shipGlyph` (the legend's brown karve with a cream sail, upright) instead of the blue
minimap hull. Small POIs (runestones, altars, beds/home, boats, companions/elementals) that would sit under the player arrow
(< `MAP_WM_NUDGE` 18 px × g) move out to a ring around it along their true bearing and fan out so they never stack; their `cx/cy`
is the drawn position (as for the village altar on the badge rim), `x/z` stay the world position.

v4 final fix round: „Strand der Ankunft“ is anchored at spawn + 36 m (was + 20 m: the first letter sat under the player arrow on a fresh
saga). POIs may carry `hr` (CSS px, their drawn radius): the village badge `(MAP_VIL_R·1.55·g + 1.5)/ratio`, the rumour skull
`9.5·1.3·g/ratio`; `worldMapHit` uses `max(MAP_WM_HIT, hr)` per POI, so the whole badge rim reacts on large windows. The first draw at a new
size (≈ 40 ms at DPR 2 / 1920×1080, rebuilding the under/over layers) is left as a one-off hitch: steady-state redraws are 4–6 ms.

## v5 – Runenmagie (CONTRACT §22.16)
- **World map**: two POIs without travel, kind/id `scholar` („Runen-Gelehrter“) and `portal` („Runenportal (versiegelt)“), x/z = the world
  position of `village.scholar` / `village.portal`. Both share ONE drawn glyph (`MAP_portalGlyph`: ink disc, dark violet sealed face, violet
  ring with four light keystones, blue swirl) set into the village emblem at 5.5 badge units from its centre along the portal's true bearing
  (NE: the inner edge of the face / the gold rim; the altar sits on the opposite SW rim). `cx/cy` of both = the glyph centre. Drawn right
  after the badge (before the village altar, the rumour and the player). Missing `portal` → the glyph follows the scholar; neither → nothing.
- Hit testing is unchanged: inside the badge the village POI (travel) still wins `worldMapHit`, so a click on the glyph offers the fast
  travel to Kattegat as before; the scholar / portal POIs are reachable through `worldMapPois()` (and win only where no travel POI is in range).
- **Corner minimap** (`_drawPortal`, called from `_drawVillage` right after the emblem): only while the emblem is NOT clamped to the rim
  (`_vilT ≤ 0.02`, i.e. the village itself is on the chart). The glyph (scale 0.95, radius ≈ 3.1 logical px, violet glow sprite
  `_glowViolet` built with the other sprites) sits at the portal's true spot; if that lies under the emblem (zoomed out) it moves out to the
  emblem's rim along its true bearing. It fades with the emblem's alpha and towards the lip. No allocation.
- **`transient` guard**: spirit wolves (`c.transient`, tamed but not companions) get no green dot / rim arrow on the corner minimap
  (`_drawCreatures`: skipped entirely, not drawn as wild either) and no world-map POI. These are the only two `list` loops here that test
  `c.tamed` (the `tg.tamed` test of a wild creature's target is left as is: a wild beast fighting a spirit wolf is still drawn red).
- **Needs from others**: the world-map legend lives in 90-ui (`UI_WM_LEGEND`) — the row „Runen-Gelehrter & Runenportal“ (kind `portal`) must be
  added there (after „Runen-Opferaltar“); an SVG matching the glyph: `<svg viewBox="0 0 24 24" class="vk-icon"><circle cx="12" cy="12" r="9.5"
  fill="#140c06"/><circle cx="12" cy="12" r="7.6" fill="#2a1840"/><circle cx="12" cy="12" r="6.4" fill="none" stroke="#b48cff" stroke-width="2.2"/>
  <path d="M12 8.6a3.4 3.4 0 1 1-3.2 2.3" fill="none" stroke="#7fd0ff" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="12" r="1.1"
  fill="#7fd0ff"/><path d="M10.8 4.4h2.4v2.4h-2.4zM10.8 17.2h2.4v2.4h-2.4zM4.4 10.8h2.4v2.4H4.4zM17.2 10.8h2.4v2.4h-2.4z" fill="#e2c8ff"/></svg>`
  (or `iconSVG('portal')`).

## v6 – Ausrüstung, Bergbau, Reittiere (CONTRACT §23.18)
- **Loot bags** (`G.world.bags`, entries `{ id, x, z, … }`; guarded — no world / no array → nothing):
  - corner minimap: `_drawBags` (after the places, before the village emblem) draws every bag inside the visible radius as a ≈ 3 px brown
    dot (`MAP_dot` r 1.55, fill `#c48a4c`, ink edge), fading out at the lip; no rim arrows, no fog test (the corner map has none). No allocation.
  - world map: POI kind `bag`, id `'bag:<bag.id>'` (index fallback when a bag has no id), label „Beutebeutel“, `travel: null`, drawn as a
    small leather sack glyph (`MAP_sack`: brown belly, light flank, gathered neck, bronze tie; colours `MAP_COL_BAG*`) **only where the fog
    is lifted** (`isRevealed`), with the v4 nudge rule (bags under the player arrow move to the ring around it). Drawn after the boats,
    before the altars / companions.
  - `'bagsChanged'` marks the corner map dirty (immediate redraw).
- **Elemental colours**: tamed creatures with a form (`c.elem` + `ELEMENTALS[c.species].css`) get a dot in the form colour with a thin ring
  of the same colour on the corner minimap (rim arrows use the colour too) — `nature` (#7dff9a) and `rune` (#ffc85a) and every new species
  follow automatically; the world map already used `ELEMENTALS[sp].css` (v4). Plain companions stay green (saddle pip unchanged).
- New species need nothing else: wild dots use `def.temperament` / the aggressive rule as before.
- **Needs from others**: the world-map legend lives in 90-ui (`UI_WM_LEGEND`): a row „Beutebeutel“ (kind `bag`), e.g. `iconSVG('bag')` or
  `<svg viewBox="0 0 24 24" class="vk-icon"><path d="M10.2 7.6C5.6 9.4 5.2 19 12 19s6.4-9.6 1.8-11.4z" fill="#9a6634" stroke="#24140a"
  stroke-width="1.6"/><path d="M10.4 7.6 8.6 4.4 12 5.6l3.4-1.2-1.8 3.2z" fill="#c48a4c" stroke="#24140a" stroke-width="1.2"/><path d="M9.6 7.5h4.8"
  stroke="#e2bd62" stroke-width="1.4"/></svg>`.
