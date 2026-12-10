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
