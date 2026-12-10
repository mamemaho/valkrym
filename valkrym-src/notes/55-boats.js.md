# 55-boats.js — notes (extensions, assumptions, deviations)

Contract §11 is implemented as written (`class BoatSystem`). Top-level names: `BoatSystem` + `BOT_*` only. No lights.
Two pooled `InstancedMesh`es (wake foam quads, spray droplets) are added to `G.scene` in `init()`; 2 draw calls, only while particles live.

## Things other modules should know

- **`drive(boat, dt, forward, turn)` simulates the boat's whole step immediately** (physics + waves + pose + oar animation),
  so `getSeatPosition()` right after it is in sync with the hull in the same frame (the player updates before the boats).
  `update(dt)` then skips boats that were already driven this frame and steps all others (bobbing, drift to a stop).
  `turn` > 0 = to port = yaw increases (same sign as `40-player.js` and `Models.createBoat().update({turn})`).
- Boat objects are `{ id, model, pos (= model.group.position), yaw, speed (signed m/s, astern < 0), occupied }` plus private
  `_fields`. `occupied` is owned by `G.player.setBoat()`; an unoccupied boat brakes harder and drifts to a stop.
  `model.group.rotation.order` is set to `'YXZ'` (yaw → pitch → roll); the system writes position.y / rotation every step.
- **Shore rule:** the hull is tested with 13 probes against `G.world.getHeight()` (so the pier deck blocks, too): the keel line
  needs terrain ≤ −0.45, the bilge ≤ −0.3, the rising stems ≤ −0.14 (the bow can nose into the shallows of a beach). A move or
  turn is accepted if the hull floats freely afterwards **or** gets freer than before (→ it can always back off). Oblique
  contact slides along the shore; shallows ahead slow the boat down (soft beaching). Solid world nodes standing in the water
  are respected through `G.world.collide()`. Bounds: |x|,|z| ≤ WORLD_SIZE/2 − 20.5.
- `spawn(x, z, yaw)` moves a spot that is too shallow / on land to the nearest floating pose (same heading, spiral search
  up to 120 m) — it always returns a boat. While `G.state.started` it plays a launch splash (particles + `splash`).
- `getInteractable(pos)` returns one **reused** object (`{dist, label, action}`), like the world does. It is offered when the
  planking is within ~3.2 m (≈ 4 m from the keel line) and the player is neither mounted nor aboard; `dist` is the distance
  to the hull (× 0.85), not to the boat's centre.
- `disembarkPoint(boat, target)`: nearest standable ground within ~7 m of the hull (dry land preferred, wadeable shallows
  down to −1.05 m otherwise, nothing higher than 3.2 m, pushed out of solids via `G.world.collide`), else a spot in the
  water 1.9 m beside the rowing bench (y = swimmer float height). Also works for a boat that was already removed.
- `remove(boat)` first makes the player leave (`G.player.setBoat(null)`) if he sits in it. Model geometries/materials are
  shared and therefore not disposed.
- Waves: uses `G.world.waveHeight(x, z)` when the world offers it (it does), otherwise an identical 4-wave fallback.
- Sounds: `row` at each catch of the oars, `splash` for launch / grounding thumps / the bow slamming into a wave.
  Notifications (via `G.ui.notify`, guarded): a one-time controls hint on first boarding, a warning at the world's edge.
- The model heels its inner hull outwards in turns (`turn·|speed/8|·0.07`); the system cancels that on the outer group and
  leans the boat gently *into* the turn instead. `model.update` is fed a stroke-rate speed (4.4…8) while rowing so the
  oars keep a lively cadence from a standing start; thrust is pulsed with `model.rowPhase` (own stroke clock as fallback).

## Save format / load order

- `serialize()` → `{ v: 1, next, list: [{ id, x, z, yaw, occ }] }`; ids are stable across save/load (the player stores `boatId`).
  `deserialize()` accepts `null`, a bare array, `list`/`boats`, entries with `pos` instead of `x/z`, missing or duplicate ids,
  and relocates boats that would lie on (now) dry ground.
- **Recommended order in `SaveSystem.load()`: boats before player** (the player re-boards by `boatId` from `G.boats.list`).
  The other order works as well: `deserialize()` re-seats a player who sits in a hull of the old fleet into the boat with the
  same id, and — for a fresh page load where the player was restored first — puts him back on the bench of the boat that was
  saved as occupied (`occ`) if he floats within 4 m of it.
