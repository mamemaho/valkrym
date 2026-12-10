# 70-building.js — notes (deviations / extensions of CONTRACT §13)

## Behaviour other modules should know
- `getFloorHeight(x, z, y)` — returns the deck top when it is at most 0.6 m above `y` (or anywhere below `y`).
  Decks 0.6–1.3 m above `y` return `y + 0.38` ("generous step": a walker that keeps calling it is lifted onto the
  deck in 2–3 frames without exceeding the player's step limit). Higher decks return `-Infinity`. `y` omitted → the
  highest deck under (x, z).
- `collide(pos, radius)` uses `pos.y` (feet): pieces that are completely above the head (1.85 m) or below the feet are
  ignored. Probes with `radius < 0.2` (arrows) are treated as points. Foundation flanks only push when the deck is
  more than 1.3 m above the feet (otherwise it is climbed via `getFloorHeight`); bodies whose head is below the slab
  may walk under a raised deck. Callers that do not use `getFloorHeight` (wild creatures) therefore walk "through"
  decks lower than 1.3 m, but are stopped by walls / palisades / stations / closed doors. Open doors are passable.
- `stationsNear()` returns ONE reused `Set`, `getInteractable()` ONE reused object (`{dist, label, action, piece}`),
  `beds()` a cached array — read them immediately, do not keep or mutate them.
- `isWarmAt`: lit campfire 8 m, furnace 6 m, torch stand 3.5 m (horizontal, ±5 m vertical). The furnace counts as a
  permanently lit fire (also for `nearestFireDistance` and the light pool). Torch stands toggle with E.
- Bed: E sets `G.player.spawn = {x, z}` to the player's standing position (clamped to ≤ 2.2 m from the bed, so the
  player's "bed within 3 m" respawn check holds) and calls `G.world.skipToMorning()` only at night.
- Chest lid animation closes when `G.state.menuOpen` becomes false after `G.ui.openChest(piece)`.
- Events: `'buildModeChanged'` (payload: `active`) on enter/exit AND when the selected piece changes;
  `'structuresChanged'` (payload: the system) after place / demolish / deserialize.

## Build-mode rules
- Extra public fields: `aimed` (piece under the crosshair = demolish target, outlined), `rotStep` (0..15),
  `roofDir` (0..3), `wallFlip`. `enter()` returns bool; `cycle()` returns the selected id.
- R: roofs turn their slope by 90° (relative to the foundation frame), walls flip their front, everything else
  (first foundation, free pieces, karve) rotates by 22.5°. On `enter()` the rotation is initialised to face the player.
- Only RMB (`Mouse2`) places; input is ignored while `!G.input.gameplay()`. Build mode exits automatically when the
  player is dead, mounted or in a boat.
- Foundations: the first one is free (22.5° steps, must not stand in water, height spread ≤ 1.7 m over a 5×5 sample
  grid, sits `BLD_FOUND_LIFT` = 0.5 m above the highest sample – below `BLD_STEP`, so it is entered without the assist).
  Further ones snap to free edges within 2.5 m of the aim point, exactly 4 m apart, same height and rotation; posts
  reach down up to 3 m ("Zu hoch über dem Boden"); the terrain (5×5 samples) has to stay `BLD_GROUND_GAP` below the
  planks, otherwise "Gelände im Weg – baue vom höchsten Punkt hangabwärts" (a deck never sinks into a slope).
  Snapped foundations may stand over water as a pier.
- Aim: `_computeAim()` / `_computeAimed()` start their ray search just beyond the viking (`_rayT0` = projection of
  player + 1.4 m onto the camera ray + 0.3 m, the convention of `CombatSystem._aimPoint`), so pieces between camera and
  player (the wall behind his back) are neither build ground nor the demolish target.
- Piece selection: `ArrowLeft` / `ArrowRight` and `[` / `]` step once per key press; the mouse wheel is rate-limited
  (`BLD_CYCLE_CD` 0.1 s for single notches, `BLD_CYCLE_CD_STREAM` 0.24 s while wheel events arrive every frame, e.g. a
  trackpad swipe).
- Walls snap to foundation edge midpoints (2.5 m), roofs to cells (3 m). A roof needs a wall on its own cell or an
  adjacent roof. Roofs show gable / back infill panels automatically depending on their neighbours.
- Palisades additionally snap end-to-end onto existing palisades (1.7 m); angled joints may touch.
- Free pieces sit on terrain or on a deck; slope limits per piece ("Zu steil"), "Nicht im Wasser", "Platz belegt",
  "Hindernis im Weg" (solid world nodes), "Du stehst im Weg".
- Karve: only on water ≥ 0.5 m deep, land within 15 m, no other boat within ~5.5 m, workbench within 12 m of the
  placement point or of the player → `G.boats.spawn(x, z, yaw)`; the cost is refunded if spawn fails.
- XP per placement: `clamp(round(sum(cost) / 5), 2, 16)`.
- Demolish (KeyX / `demolishAimed()`): 50 % refund (floored per item). Refused with a reason instead of cascading:
  foundation with walls / roof / furniture on it, a wall or roof that still carries a roof, a chest whose contents do
  not fit into the player's inventory (contents are moved first).

## Save format
`{ v: 1, uid, pieces: [{ u, id, x, y, z, r, hp, inv?, open?, dd?, lit? }] }` (coordinates rounded to 0.1 mm;
`dd` = door swing direction). `deserialize` is tolerant (unknown ids / broken entries skipped, also accepts a bare
array and `pos`/`rotY`/`uid` keys), clears its own state first and leaves build mode. Boats are not stored here.

## Rendering
- Each piece = one static group with ≤ 4 merged meshes (one per material); geometries are shared by all instances and
  by the ghosts. Materials are vertex-colour clones of `Mats.get(...)` (originals untouched).
- Exactly 6 PointLights, created in `init()`, assigned every 0.25 s to the nearest lit fires (weaker fires yield to
  campfires), faded in/out, intensity × (0.25 + 0.75 · nightFactor). Flames = shared gradient meshes; smoke / sparks =
  two pooled `Points` objects (340 / 200 particles).

## v2 – Kattegat (CONTRACT §19.10)
- **No building in the village.** `_computePlacement()` asks `G.world.inSafeZone(pl.x, pl.z)` for the final (snapped)
  placement point of every piece, the karve included → reason „Im Dorf darf nicht gebaut werden“ (red ghost, prompt,
  build bar; `tryPlace()` returns false, notifies the reason, consumes nothing). Guarded with
  `typeof G.world.inSafeZone === 'function'` (harness / world without the village: no restriction).
  Deviation in detail: the village reason **outranks** all other reasons („Benötigt ein Fundament“, „Zu steil“,
  „Noch nicht erlernt“, „Material fehlt“ …), so the message is the same everywhere in the village. Only the placement
  point is tested, not the footprint (a piece may reach ≤ 3 m over the border of the safe zone) and not the player's
  own position. Demolishing stays allowed everywhere. `deserialize` does not re-validate: a base that an old save has
  inside the village footprint is kept (the player can tear it down).
- **Village fires.** `G.world.village.fires` (`[{ x, y, z, kind }]`, y = flame base, always lit) are mirrored by
  `_syncStatic()` into reusable records `_static[0.._staticN-1]` that are also entries of `_fires`
  (`{ id: 'village_fire', _static: true, _fl: null, mesh: null, lit: true, pos, _fire, _lx.. }`). They therefore take
  part in `_assignLights` (same scoring: 6 nearest within 180 m, sources with intensity < 40 yield),
  `nearestFireDistance` and `isWarmAt` without special cases. `kind: 'torch_stand'` uses `BLD_FIRE.torch_stand`
  (intensity 27, range 20 m, warm 3.5 m), every other kind `BLD_FIRE.campfire` (intensity 70, range 30 m, warm 8 m).
  The light sits `light.y − flame.y` above the given flame base (campfire +0.74 m, torch +0.24 m).
  They have no mesh, flames, smoke or sparks (`_updateFires` skips records without `_fl`; the world draws its own
  flames), are never in `pieces` (not saved, no collision, no interaction, no station, not on the minimap) and are
  re-pushed by `_clearAll()` (survive `deserialize`).
- Sync: once in `init()` and again with every light-pool pass (0.25 s) via an allocation-free signature
  (count + weighted coordinate sum), so a list that appears, changes or disappears later is followed; rebuilding
  frees the pool lights held by the old records. At most `BLD_STATIC_MAX` = 16 entries are used; entries with
  non-finite x / z or `lit === false` are skipped; a missing y falls back to terrain + 0.5 m.
- Side effects by design (not handled here): village fires crackle through the audio ambience (< 24 m), keep the
  player warm, and count as "firelight" for the wolves (`isWarmAt`). Fires built by the player near the village
  compete with the village fires for the same 6 lights. No new lights, no new top-level names except `BLD_STATIC_MAX`.
