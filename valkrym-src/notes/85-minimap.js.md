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
