# 30-models.js — notes (extensions, assumptions, deviations)

Contract §8 is implemented as written (`Models.createViking / createCreature / createBoat / createHeldItem / createArrow`).
Top-level names: `Models` + `MDL_*` only. No scene/G access, no lights, no per-frame allocations.

## Placement conventions other modules need to know

- **Riding / rowing:** while `state.riding` or `state.rowing` is set the Viking's *hips* sit at his group origin
  (not his feet). Put `viking.group.position` at the world position of `creature.seat` / `boat.seat`
  (`seat.getWorldPosition(v.group.position)`) and copy the mount's yaw. Seats are already animated with the body.
- **Swimming:** the body lies horizontally about 1.3 m above the group origin (i.e. keep the group ~1.3 m below the
  water surface, as for a standing, chin-deep character).
- **Dead Viking** lies on his back at ground level; **unconscious/dead creatures** roll onto a (random) side.
- **Arrow** origin is at the middle of the shaft (z from -0.39 to +0.41, tip at +Z).
- Models cast shadows but have `receiveShadow = false`.

## Extensions (optional, all backwards compatible)

- `Models.actionImpact = { swing: 0.45, chop: 0.5, stab: 0.45, shoot: 0.58 }` — fraction of the action duration at
  which the blow lands / the arrow leaves the string.
- Default action durations when `play(action)` is called without a duration — Viking: swing 0.5, chop 0.6, stab 0.5,
  shoot 0.75, roll 0.6, eat 1.1, hurt 0.35, interact 0.5 s. Creatures: attack = species specific (0.55–1.1 s),
  hurt 0.4, stomp 1.3, eat 2.4 s. Unknown actions are ignored.
- Viking `update` state also accepts `rowPhase` and `rowAmp`. The boat object exposes `boat.rowPhase` / `boat.rowAmp`
  (updated in `boat.update`). Passing them through (`{ rowing: true, rowSpeed, rowPhase: boat.rowPhase, rowAmp: boat.rowAmp }`)
  keeps the hands exactly on the oar handles. Without them the Viking runs his own stroke from `rowSpeed`
  (-1..1, or m/s — values above 1.5 are treated as m/s and divided by 8) and the hands can drift out of phase with the oars.
- Held items (`createHeldItem`) carry `userData.itemId`, `userData.tool` (`ITEMS[id].tool` or `'other'`);
  the torch additionally `userData.flame` + `userData.flicker(t)`, the bow `userData.setDraw(0..1)` + `userData.arrow`
  (nocked arrow mesh, hidden by default). The Viking drives these himself for his own held item.
- `getHandPosition()` may be called without a target (allocates one then).

## Assumptions

- Body armour ids: `leather_armor`, `fur_armor`, `iron_armor`; anything else → tunic. Head: `iron_helmet`.
  Shield: any truthy `shield` id shows the round shield.
- `createCreature` with an unknown species falls back to the deer model (`species` then reports `'deer'`).
- Creature `state.running` is honoured; without it the gallop blends in automatically above ~1.5× walk speed.
  `state.tamed` has no visual effect (the saddle is controlled by `setSaddle`).
- Boat: `speed` in m/s (8 m/s = full stroke rate), `rowing` truthy = oars are being pulled (minimum stroke rate 0.3 so
  the oars move while accelerating from rest; negative speed rows backwards), `turn` > 0 is assumed to mean "to port";
  it only drives the steering oar, a small heel and the pennant. `boat.length` = 8.4. The hull group adds a very small
  idle roll/bob of its own (±0.015 m / ±0.8°) on an inner group; `boat.group` itself is never touched.
- Boat floor boards sit 0.12 m above the waterline so a water plane at the group's y = 0 is hidden inside the hull.

## Budget (visible meshes / draw calls incl. material groups)

boar 12/22, wolf 13/26, deer 12/23, horse 13/21, bear 13/23, mammoth 20/33 (war saddle: 24/56),
Viking 17/30 in tunic, up to 19/~48 fully armoured, boat 5/28 (~7.5k triangles). All geometry is shared between instances.
