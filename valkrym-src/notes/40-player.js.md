# 40-player.js — notes (extensions / assumptions; contract §9 is implemented as written)

Top-level names: `PlayerController` + `PLY_*` only. One light (`torchLight`, created in `init()`, never removed).
`pos` is a placeholder Vector3 until `init()`, then it **is** `model.group.position` (do not cache `G.player.pos` before init).

## Conventions other modules should know
- **Yaw / camera:** forward = `(sin(camYaw), 0, cos(camYaw))`; mouse right ⇒ `camYaw` decreases. `camPitch` = elevation of the
  camera above the pivot (−0.7 … 1.3 rad; positive = looking down). The pivot is over the right shoulder (0.5 m), so the
  crosshair is free. `getAimOrigin()` = camera position, `getAimDir()` = unit camera ray (unshaken), `getForward()` = flat forward.
- **Boat steering sign:** `G.boats.drive(boat, dt, forward, turn)` is called every frame while aboard with
  `forward = W − S` and **`turn = A − D` (+1 = to port = boat yaw increases)** — same sign as `Models.createBoat().update({turn})`.
  `setBoat(b)` sets `b.occupied = true/false` itself. Leaving uses `G.boats.disembarkPoint(boat, target)` (x/z; I place y on
  the ground, or start swimming if it is deep water).
- **Mounted:** `mount.drive(dt, dirX, dirZ, sprint)` is called every frame (zero vector when idle / menu open). E calls
  `G.creatures.dismount()`; `setMount(null)` does the placement (left/right/behind … of the animal: not in deep water, not up a
  cliff, pushed out of solids). The rider is thrown off automatically when `mount.alive === false` or `mount.state` is
  `'dead'`/`'unconscious'`. While riding / rowing `pos` is the seat position (hips), `onGround = true`, `vel` = measured seat velocity.
- **Attack requests:** a click always calls `G.combat.playerAttack()` / `mountAttack(mount)`. While LMB is held the call is
  repeated after the held item's `cooldown` (fists 0.5 s); after 3 refusals in a row the auto-repeat stops until the next click,
  so a "no ammo / no stamina" notification in combat cannot spam. After a successful attack the player turns to the camera
  direction for ~0.55 s (also while blocking / holding LMB with a bow → `aiming`).
- **`useStamina(n, force = false)`** is strict: returns `false` and spends nothing if `stamina < n`. With `force` it drains what
  is left (exhaustion) and still returns `false`. It does **not** apply `staminaCostMult` (my own costs do: roll 22, jump 6, sprint 9/s, swim).
- **`applyDamage(n)`** is raw and does not check `invulnerable` (combat does, per §12). It shakes the camera, plays the model's
  `hurt` overlay (n ≥ 2) and resets the regen delay; sound/flash are combat's job. Internal drains (hunger, cold, drowning) are silent.
- **Death:** `die()` emits `'playerDied'`, calls `G.ui.showDeath()`; if the UI paused the game the body is laid down immediately
  (the loop no longer animates it). `respawn()` does not touch `G.state.paused` (UI's job), gives 3 s spawn protection
  (`invulnerable`), falls back to the world spawn when `G.building.beds()` has no bed within 3 m of `spawn`.
- **Save:** `{ v, pos, yaw, camYaw, camPitch, zoom, hp, stamina, hunger, thirst, attr, equip, hotbarIndex, ammoType, spawn, dead, mountId, boatId }` (+ `mana` since v5, + 7 `equip` keys and optional `equipMeta` since v6 — see below).
  While riding the saved `pos` is the animal's ground position. On `'loaded'` the player tries to get back on
  `G.creatures.list` entry with `id === mountId` (tamed + saddled, via `G.creatures.mount(c)`) or into `G.boats.list` entry
  with `id === boatId` — only works if those systems keep ids stable across save/load; otherwise the player simply stands/swims there.
  `deserialize` emits `'equipChanged'` and `'hotbarChanged'`.
- Events: `'hotbarChanged'` payload = slot index (also emitted by `toggleAmmo()`), `'equipChanged'` payload = slot name.

## Extensions (all optional)
- `shake(amount)` (0.1 light … 1 heavy), `teleport(x, z)` (lands on the ground, snaps the camera — handy for `G.debug.tp`).
- Read-only state for HUD/AI: `sprinting, rolling, sliding, aiming, exhausted, overweight, freezing, drowning, speed, weight, zoom`.
- ~~Mouse wheel outside build mode zooms the camera~~ — **superseded in v6**: the plain wheel steps the hotbar, zoom is Ctrl/Meta + wheel or pinch (`zoom` 0.6 … 1.8; build mode keeps its wheel). See „v6“ below.
- Uses `G.world.waveHeight(x, z)` when present (swimmer bobs with the swell); falls back to `WATER_LEVEL`.
- Start values of a new game: hunger 85, thirst 80. Well-fed regen: 0.5 hp/s (1.2 when hunger and thirst > 70), 5 s after the last hit.
- Fall damage above ~14 m/s impact speed (≈ 4.5 m drop); none when landing in deep water.
- Eating/drinking has a 0.7 s cooldown (also for `consumeItem()` calls from the UI — a second call inside it returns `false` silently).
  A drunk waterskin turns into `waterskin_empty` in the same slot.

## Known limits
- The spring-arm camera avoids terrain, water, building pieces (`G.building.raycast`), boulders / ore veins and – since v2 – the
  village blockers (`G.world.raycastStatic`). Trees, creatures, boats and plain decor meshes do not block it.
- The pier is treated like terrain by `G.world.getHeight`: its sides are walls for a swimmer (he climbs out over the sunken end).

## Release gate (final)
- Mounted camera on the mammoth: the pivot height above the rider's hips went from 1.9 m to 0.4 m
  (`PLY_CAM_MOUNT_H.mammoth`). The rider sits 5.1 m above the ground; with the old pivot (7 m up, 13 m arm) the animal's
  body was below the lower screen edge / behind the hotbar at every usual pitch, so "riding a mammoth" showed only the
  saddle platform. Arm length (13 m), horse and bear rigs are unchanged.

## v2 – Kattegat (§19.10 Player)
Everything is guarded: with `G.craft.survivalDrainMult` / `G.craft.applyBuff` / `G.world.raycastStatic` missing the v1 behaviour is
unchanged (harness, partial builds). No new save fields (`serialize` / `deserialize` untouched, `v` stays 1), no new public API.

- **Survival drain:** hunger and thirst drain × `G.craft.survivalDrainMult()` (accepted range 0 … 4, anything else is ignored).
  The multiplier also scales the sprint / swim / cold surcharges. *Not* scaled: the small extra hunger that well-fed wound
  regeneration costs (it is the price of healing, not a drain), and the hp loss at 0 hunger / thirst.
- **Buff food** (`type: 'food'` with `buff: { id, duration }`): `G.craft.applyBuff(id, duration)` is called after hunger / thirst / hp
  were applied; the craft system does the notification. Such an item is always useful (never „Du bist satt.“) – through all three
  paths, which share `_consumeSlot`: hotbar LMB (on foot, riding, rowing), inventory click (`consumeItem`) and `consumeHeld`.
  If `applyBuff` does not exist the item is treated as plain food (it is not burnt for nothing).
- **Deviation / addition – a held LMB never gulps down costly draughts:** the auto-repeat of a *held* button skips items with a
  buff (one click per horn) and skips a healing draught (`hp > 0`, no `hunger`) once the player is unhurt. A click always works.
- **Addition – food without `hunger`** (the meads) counts as a drink: sound `drink` instead of `eat`, it is "useful" when thirsty or
  (for `hp > 0`) wounded – not merely because the player is hungry – and the refusal reads „Du bist weder verwundet noch durstig.“ /
  „Du bist nicht durstig.“ instead of „Du bist satt.“. All v1 food has `hunger > 0` and behaves exactly as before.
- **Camera vs. village:** `_camBlock` (spring arm *and* shoulder offset) additionally asks `G.world.raycastStatic(ox, oy, oz, dx, dy,
  dz, maxT + 0.3)` and stops 0.3 m short of the hit (the API has no padding of its own). Because a pad along the ray is no
  clearance at flat angles, `_camLens` casts four more rays pivot → corners of a small lens box (± 0.32 m sideways, ± 0.2 m up /
  down at the camera) and pulls the arm in to the shortest of them. That is 6 `raycastStatic` calls per frame, everywhere – the
  world is expected to reject far-away rays cheaply (bounding test). Return values that are not a number in `0 … maxDist` count
  as "free" (`Infinity`, `NaN`, `undefined`, `null`).
  **Assumption:** a ray that starts inside a blocker returns 0 (→ the arm collapses to 0.2 m and the viking is hidden, as with
  building pieces). Blockers should therefore not enclose places where the player's head can be (walkable ship decks: keep the hull
  box below shoulder height or leave the deck volume free), and they should roughly agree with the collision circles (the pivot
  sits 0.5 m right of the head and relies on collision to keep ≥ 0.3 m from walls).
- **No pumping at wall edges:** after a village blocker pinned the arm, the arm is held for 0.3 s (`PLY_CAM_HOLD`) before it eases
  out again. A ray that flickers on / off a wall end, or between a near and a far wall, therefore leaves the camera where the wall
  put it. Pull-in stays instant (a wall never flashes through). Building pieces and boulders keep their v1 timing (no hold).
- **Raised decks from `getHeight`** (new pier, ramp, landing stair, gangplank, ship decks) need nothing new: ground, step-up
  (0.6 m, swimmer: up to ≈ 0.45 m above the water), step-down, falling and swimming work exactly as on the old dock.
  **Fix that also applies to the old dock:** `_sampleSlope` treated a ledge of 0.68 … 1.57 m next to the player (a 1.3 m deck above a
  shallow bank, two stair treads within 0.9 m) as a slope – it slowed walking away from the edge and, above 1.08 m, made the player
  slide off the deck and blocked jumping. Height differences > 0.4 m are now checked at half the sampling distance: a real slope
  has half the difference there, a step does not (`PLY_isStep`, tolerance 0.2 m) → no slope. Natural terrain is unaffected
  (verified: steep mountain ground still slides).
- **Tavern rest** (`G.craft.rest`): writing `hp`, `stamina`, `hunger`, `thirst` directly is enough. The per-frame clamps only cut
  at `attr.maxHp` / `attr.maxStamina` / 100, `exhausted` clears itself as soon as stamina ≥ 25 % (the craft system also clears it),
  the hunger / thirst warning latches re-arm above 40. Nothing is cached.
- **Held items:** `refreshModelEquipment` passes every `tool` / `weapon` / `food` / `drink` id to `model.setEquipment` – the new axes
  and tavern items need nothing from the player (their look is `Models`' business).

- **Test state:** buffs / drain / rest were exercised against the real `G.craft`. `20-world.js` had no village yet when this was
  written, so camera clipping ran against a stub `raycastStatic` (yaw-rotated boxes in the §19.7 blocker format: wall behind, walls
  at 30 … 82° to the arm, wall end swept and shaken, closed room with roof) and the deck checks against a `getHeight` wrapper
  (ramp, 0.9 / 1.2 / 1.5 m deck, stair with 0.4 m treads). To be repeated in the real village: camera inside the tavern and along
  the palisade, walking pier → gangplank → ship deck.

## v3 – Cutaway view of own buildings
- `update()` calls `G.building.updateCutaway(dt)` (guarded) right before `_updateCamera`, so the camera sees the wall heights of
  the same step (the building system's `update()` runs later in the frame order and then skips it).
- `_camBlock` (spring arm and shoulder offset) passes `view = true` to `G.building.raycast`: a building in cutaway view blocks
  the lens only with its knee-high walls, its hidden roofs not at all → inside a cut hut the camera keeps its normal distance
  (g3: 4.5 m inside = 4.5 m on open ground). Without the cutaway (V full view, `cutawayAuto = false`) the camera still stays
  inside the room as before. Aim / arrows / prompts are untouched (they never used the building raycast for the camera view).
- `cameraArm(o, d)` (public, read-only): writes the last frame's pivot (shoulder offset applied) into `o` and the unit
  direction towards the lens into `d`, returns the arm length the terrain alone allows (structures not applied; 0 before the
  first camera frame). `G.building` uses it to keep a building the player just left open while it would block the arm.

## v4 – Sensitivity, fast travel, wolf riding (§21.9, §21.2, §21.4)
- **Mouse sensitivity:** `_updateCamera` multiplies `mouseDX/DY × PLY_SENS` by `s = clamp(G.input.sensitivity, 0.3, 2.5)`
  (missing / NaN / 0 → 1). Core's accumulation and its ±600 spike filter are untouched. Nothing is saved by the player.
- **`timeSinceHurt()`** → `_sinceHurt` (s since the last `applyDamage`; 99 after load / respawn). Note: raw meat that hurts
  (`hp < 0` food) also resets it (v1 behaviour), so it blocks fast travel for 8 s as well.
- **`canFastTravel()`** → fresh `{ ok, reason }` (reason `''` when ok), checks in the contract order: dead → boat → swimming →
  `G.building.active` → `G.combat.inCombat()`. Fallback when combat has no `inCombat` yet: `timeSinceHurt() < 8`.
- **`fastTravel(x, z, yaw = this.yaw)`** → bool. Re-checks `canFastTravel()` (refusal: `false`, no notification – the UI shows the
  reason). Free-spot search `_findTravelSpot`: rings 0, 0.75, 1.5, 2.25, 3, 4 … 8 m around the (clamped) target, ≥ 8 angles per
  ring (≈ 0.9 m apart), first candidate along `yaw`. A spot needs: terrain ≥ `WATER_LEVEL + 0.05` and slope ≤ 1.05 – or a building
  floor (first foundation above the terrain, probed upwards like `respawn`, so beds on foundations work); `G.world.collide` and
  `G.building.collide` must not move a probe of the traveller's radius (on foot 0.4 m; mounted: `collR` (0.4 … 1.2) for the world,
  `bldR` (… 1.8) for structures). **Addition:** no spot within 8 m (e.g. a target at sea) → `false` + notify
  „Am Ziel ist kein freier Platz – die Reise ist nicht möglich.“ (warn).
  On success: mounted → the mount is put there (`pos` incl. ground y, `groundY`, `speed`, `kx/kz`, `air/airV`, `yawVel` = 0, `_ayaw`
  reset, `yaw`) and the rider reseated; on foot → `pos`. Then `vel` 0, on ground, roll/sprint/slide cleared, `camYaw = yaw`,
  `_camSnap` (camera snapped behind), emits `'playerTeleported' { fromX, fromZ, x, z }` (from = mount position when riding), sound `travel`.
  `teleport()` (debug) does NOT emit `'playerTeleported'`.
- **Wolf:** `PLY_CAM_MOUNT.wolf = 6.2`, `PLY_CAM_MOUNT_H.wolf = 1.0`; the model's riding state is `mount.species` → `'wolf'`
  (pose comes from `Models`, `MDL_RIDE.wolf`).
- **`_afterLoad`** re-mounts the saved `mountId` when `c.canRide()` is true (elementals without saddle); without `canRide`
  (older creatures module) the v1 rule `tamed && saddled` applies. The actual mount goes through `G.creatures.mount(c)`, so that
  must accept saddle-less elementals too (§21.6.1).
- Verified (private build, scratch scenario): sensitivity 2 → exactly 2× yaw change, NaN → 1, 0.01 → 0.3; hit → refusal with the
  combat reason, allowed after 8 s; foot travel to `village.travel` lands on it (+ event, camera behind); build mode / swimming
  refusals; sea target refused; mounted horse travels with the rider (mount on the spot, seat < 2 m); save → load re-mounts;
  wolf mount camera 6.2 m / pivot 1.0 / riding 'wolf'. smoke, g3, s1 pass.

v4 final fix round:
- `timeSinceHurt()` now returns `_sinceHit`, reset only by hits: `applyDamage(n)` without options (creature / projectile / tests). Fall damage
  calls `applyDamage(dmg, PLY_NO_HIT)` (`{ noHit: true }`) and raw meat touches only `_sinceHurt` — both still pause the regeneration but no longer
  block fast travel with „Im Kampf …“. Reset to 99 on load / respawn like `_sinceHurt`.
- `canFastTravel()`: riding an animal that stands in water deeper than `PLY_TRAVEL_WADE` (0.6 m; terrain under the mount below −0.6 and the
  mount itself not on a deck above the water) → „Nicht im Wasser.“ (`_mountWading()`), matching the map hint. On foot, wading below swimming
  depth stays allowed.
- `fastTravel()`: when the free spot is more than 1 m away from the requested target (bed, crowded spot), the arrival yaw faces the target
  (`atan2(target − spot)`) instead of the requested yaw — the traveller looks at the bed / house and the camera behind him stays clear of its
  walls (beds travel with yaw 0). Exact arrivals (village travel point) keep the requested yaw. `_findTravelSpot` still has no line-of-sight
  check to the target (the contract asks only for a free standable spot within 8 m).

## v5 – Mana, Mana-Met, cast animation, staff on the back (§22.11)
- **Storage only:** `mana` (constructor 100). `maxMana()` → `G.magic.maxMana()` when it exists and returns a finite number in (0, 1e6)
  (a throwing call – magic not initialised – counts as missing), else 100. Regen, costs and every formula stay in 65-magic.
- `spendMana(n) -> bool`: false and unchanged when `mana < n`; `n ≤ 0` / NaN costs nothing and returns true.
  `addMana(n) -> added`: clamps to [0, maxMana()], returns the real change (negative n drains; NaN → 0).
  `update` (also on the title screen) runs `_clampMana()` first every frame: pending fill, NaN → 0, cap at `maxMana()`. No allocation.
- **Save:** `serialize` writes `mana` rounded to 1 decimal (`v` stays 1). `deserialize`: finite → clamp [0, 2000]; missing / garbage → filled
  to `maxMana()` and `_manaFill = true`, which fills again at the next `update` and in `_afterLoad` ('loaded') – by then `G.magic` (last in
  `LOOP_LOAD_ORDER`) is restored, so the pool is the real one (v4 saves load with full mana). `_afterLoad` also caps with the real max.
- **Respawn:** listener on `'playerRespawned'` → `_fillMana()` (same deferred fill). A save written dead → `respawn()` inside `deserialize` →
  full mana.
- **Mana-Met** (`_consumeSlot` food branch): `useful ||= it.mana > 0 && mana < maxMana() − 0.5`; the held-LMB auto-repeat skips any item with
  `mana > 0` (one click per horn, like buffs); after hunger/thirst/hp `addMana(it.mana)`, then the existing `buff` path (`applyBuff`).
  **Addition:** a mana item that is useless (no buff path, mana + thirst full) notifies „Dein Mana ist bereits voll.“ instead of „Du bist nicht durstig.“.
- `castAnim(colorHex) -> bool`: only on foot (no mount / boat), alive, not rolling → `model.play('cast', 0.55)`, `model.castGlow(colorHex, 0.5)`
  (each only if the model has it), `faceCamera(0.6)`; false otherwise. `faceCamera(t)`: `_faceCam = max(_faceCam, t)` – the body turns to
  `camYaw` (rate 22) while `gameplay()` on foot.
  **Deviation (internal):** the bow stance `aiming` no longer reads `_faceCam` but a new `_faceAim` timer set only by a successful attack
  (same 0.55 s as before) – otherwise a spell cast with a bow selected would show the drawn-bow pose and slow walking to 70 % for 0.6 s.
- **Staff on the model:** `refreshModelEquipment()` calls `model.setStaff(id | null)` (id = `G.magic.staff.id`, null while swimming) only when
  the value changed (`_eqStaff`), and only if `model.setStaff` exists (older 30-models → nothing). `'staffChanged'` → `_eqDirty = true`;
  entering / leaving water already sets it. The held-item rule is unchanged: a staff lying on the hotbar is not put in the hand
  (equipping goes through `G.magic.equipStaff`, it is not a `player.equip` slot).
- Verified (private build, scratch scenario, 35 checks, no G.magic yet → stub for the staff / max checks): spend/add/clamps, NaN guard,
  serialize 1 decimal, deserialize finite / missing / garbage / > 2000 / negative, autosave carries `player.mana`, an autosave without it loads
  full, respawn full, castAnim + faceCamera turn the body, refused while rolling, no bow aiming from a cast, staffChanged → `setStaff` once,
  null on removal, throwing `maxMana` → 100. g4, g5, s1 pass (the only loop error was 20-world's unfinished `_tickTreasures`).

## v6 – Ausrüstung (7 Slots), Gear-Cache, Mausrad-Schnellleiste, Abwerfen, Bogen + Fähigkeiten im Sattel (§23.9)
Every use of `GEAR` / other systems is guarded (`typeof`), so a harness without the v6 core keeps the v5 rules (3 slots via
`PLY_slotOf` fallback, warm body armour = cold protection). `PLY_SLOTS` mirrors `GEAR.SLOTS` (constructor never depends on core).

- **Equip:** `equip = { head, body, legs, feet, cloak, shield, talisman }` (ids | null), `equipMeta[slot] = { up, gem }` (7 objects
  from the constructor, mutated in place via `GEAR.cleanInst`). `equipFromInventory(i)`: slot = `GEAR.slotOf(id)`; `removeAt(i, 1)`;
  the worn piece goes back into slot i with `putAt(i, { id, count: 1, up?, gem? })`; if slot i is still occupied (a test-made stack
  of several pieces) → `addSlot`, and if that does not fit either → undo + „Inventar voll“. `unequip(slot)`: `freeSlots() < 1` →
  warn „Inventar voll“ + false, else `addSlot` with the instance data, meta reset. `equipItem(slot)` (fresh object, UI),
  `setEquipMeta(slot, up, gem)` (false for an empty / unknown slot; validated), `heldSlot()` (live slot object), `carryWeight()`.
- **Gear cache `gear`:** one object, `GEAR.compute(equip, equipMeta, heldSlot(), gear)`. Recomputed in `update` (first thing, also on
  the title screen) when `_gearDirty` (`'equipChanged'`, `'hotbarChanged'`, `'invChanged'` of `G.inv`).
  **Addition:** `equipFromInventory` / `unequip` / `setEquipMeta` / `selectHotbar` recompute **synchronously**, so `P.gear` is current
  right after the call (debug helpers, combat in the same tick); their `'gearChanged'` therefore fires *before* `'equipChanged'`.
  After a recompute with a changed signature: `G.craft.syncPlayerStats()` (fallback `_syncPlayerStats`, both in try/catch),
  `_weightDirty`, `_coldTimer = 0`, emit `'gearChanged'` (payload `gear`).
  **Deviation (internal):** the signature is 7 × `id:up:gem` + the held item's `id:up:gem` **without its count** — a stack count
  cannot change any stat, and with the count every mined stone / eaten berry of a held stack would re-emit `'gearChanged'` (→ magic
  `_recompute`, crafting sync).
- **Effects:** on-foot speed `× (1 + gear.speed)` (after load / wading / exhaustion factors, not swimming); stamina regen
  `× (1 + gear.staminaRegen)`; `+ gear.hpRegen` hp/s while alive, hunger > 0, thirst > 0 (also right after a hit). Cold (every 0.5 s):
  `coldRes = gear.cold`, `fire = G.building.isWarmAt(pos)`, `cold = temperatureCold && !fire && coldRes < 1`, `_coldK = cold ? 1 −
  coldRes : 0`; stamina regen `× (1 − 0.4 k)`, hunger `× (1 + 0.25 k)`, freezing dps `0.6 k`. Note text unchanged.
  `attr.maxStamina` / `attr.carry` come from crafting's sync; `'gearChanged'` → `_weightDirty`.
- **Wheel hotbar** (`_hotkeys`, gameplay gate as the digits → not while dead / menus; on foot, mounted, in the boat): plain wheel ≠ 0,
  not in build mode, `_wheelCd ≤ 0` → one step `(i + sign + 8) % 8` (wraps, empty slots not skipped); `_wheelCd = PLY_WHEEL_CD_STREAM
  (0.2)` when the previous wheel frame was < 0.06 s ago, else `PLY_WHEEL_CD (0.1)`. Verified: 0→1, 7→0, 0→7, 30 events over 30
  frames = 3 steps, build mode keeps the wheel.
- **Zoom:** `G.input.wheelZoom` (Ctrl/Meta + wheel, pinch) × 0.1, clamp 0.6 … 1.8, not in build mode; the plain wheel no longer zooms.
- **`dropItem(invIdx, n = Infinity) -> { ok, reason, bag? }`:** refusal order „Kein Gegenstand.“ · dead → `{ ok: false, reason: '' }`
  · „Vom Boot aus kannst du nichts abwerfen.“ · „Im Wasser kannst du nichts abwerfen.“; n < 1 / NaN → „Kein Gegenstand.“; no
  `G.world.dropBag` or `null` from it (or a throw) → item re-inserted (`putAt(idx)` else `addSlot`) + „Hier kannst du nichts
  abwerfen.“. Position: 0.9 m along the body yaw; mounted: `mount radius (model → def, 0.3 … 2.5) + 0.6` m to the right of the
  animal; y = `_groundAt` (max terrain / building floor; `_floorHit` restored). Success: sound `drop`, notify `item`
  „Abgeworfen: 4× Stein“ / „Abgeworfen: Stahlhelm +2“ (count 1 → name only). **Addition:** the result carries the `bag`.
- **Mounted:** Space edge → `G.creatures.mountAbility(m)`; every mounted frame `G.creatures.mountAbilityHeld(m, gp && down('Space'))`
  (if it exists; false while a menu is open). LMB: food → `_useHeldFood` (unchanged); held `tool === 'bow'` → `G.combat.playerAttack()`
  with the on-foot repeat rules (needs 60-combat to accept `p.mount` for bows); else `mountAttack`. `aiming` stays false.
- **Camera (addition):** `PLY_CAM_MOUNT` / `PLY_CAM_MOUNT_H` for the new rideables: elk 8 / 1.1, sabretooth 6.6 / 1.0, panther 6.2 / 1.0,
  griffin 8 / 1.1, iceboar 6.8 / 1.0 (this is the "camera distance per table" of g14; × `zoom`). Camera boulder spheres use
  `GEAR.mineNode(type)` (all ore veins block the lens).
- **Model:** `_eqState = { hand, head, body, legs, feet, cloak, shield, talisman, up: { <slot>: 0..5 } }`; **deviation (internal):**
  compared field by field (no string, no allocation at all) instead of a string signature; `model.setEquipment(st)` only on change.
- **Save:** `equip` with all 7 keys; `equipMeta: { <slot>: { up?, gem? } }` only for non-default slots, omitted when empty.
  `deserialize`: id accepted only if `GEAR.slotOf(id) === slot`; meta through `cleanInst`; missing keys → null / +0 (v1–v5 saves: body /
  head / shield unchanged). Then the gear is computed at once (no emit) and `syncPlayerStats()` runs (crafting restored itself before
  the inventory and the player). **Addition:** `_afterLoad` ('loaded') recomputes and emits `'gearChanged'` once, so magic / UI see the
  loaded loadout. `deserialize` also resets `_coldK` and the wheel timers.
- Verified (private build with a scratch shim hiding the six new species, whose models were not ready): scratch scenario 46 checks
  (7 slots, steel set + shield = 0.702, ring mana, swap into the same slot, up/gem through equip/unequip/serialize/deserialize, v5 save,
  garbage save, null save, fur = cold 1, wheel / wrap / stream / Ctrl zoom / build mode, drop + notifies + refusals, model state) and a
  mounted one (held Space every frame, bow → playerAttack, other → mountAttack, drop beside the flank, wheel, camera). smoke, s1, s3,
  s5, s8, r15, g3, g4, g5, g6, g7, g10, 4a pass (s1 failed once with a death while mining — passes on rerun, flaky).

### v6 integration pass
- Equip sound per armour class: `equipFromInventory` plays `PLY_EQUIP_SND[ITEMS[id].gearTier]` (10-audio `equip_*`, fallback `equip_leather`); each wheel hotbar step plays `tick` (both optional sounds of 10-audio, silent without audio).

### v6 final fix
- **Roll on Ctrl = tap**: Ctrl rolls on its *release* when it was held ≤ `PLY_CTRL_TAP` (0.45 s) and no Ctrl wheel happened in
  between (core `ctrlWheelUsed`) — Ctrl + wheel is the camera zoom and no longer throws the player forward / costs stamina. C still
  rolls on the press. (s3 steps once after the Ctrl keyup.)
- **Wheel hotbar**: core delivers notch steps; notches during the cooldown wait (backlog ≤ 2). The first `PLY_WHEEL_BURST` (3)
  steps of a gesture are `PLY_WHEEL_CD` = 0.06 s apart (3 fast notches = 3 steps), then `PLY_WHEEL_CD_STREAM` = 0.25 s without a
  backlog (free-spinning wheel). A gesture ends after 0.15 s without wheel input. The hotbar reads core `wheelStep` (normalised); the
  gesture gap still uses the raw `wheel`.
- **dropItem**: the drop point is pulled back to 0.35 m in front of the first structure surface on the line body → drop point
  (`G.building.raycast`, knee height, free pieces from 0.5 m) — a bag never lands on the other side of a wall.
