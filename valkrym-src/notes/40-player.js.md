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
- **Save:** `{ v, pos, yaw, camYaw, camPitch, zoom, hp, stamina, hunger, thirst, attr, equip, hotbarIndex, ammoType, spawn, dead, mountId, boatId }`.
  While riding the saved `pos` is the animal's ground position. On `'loaded'` the player tries to get back on
  `G.creatures.list` entry with `id === mountId` (tamed + saddled, via `G.creatures.mount(c)`) or into `G.boats.list` entry
  with `id === boatId` — only works if those systems keep ids stable across save/load; otherwise the player simply stands/swims there.
  `deserialize` emits `'equipChanged'` and `'hotbarChanged'`.
- Events: `'hotbarChanged'` payload = slot index (also emitted by `toggleAmmo()`), `'equipChanged'` payload = slot name.

## Extensions (all optional)
- `shake(amount)` (0.1 light … 1 heavy), `teleport(x, z)` (lands on the ground, snaps the camera — handy for `G.debug.tp`).
- Read-only state for HUD/AI: `sprinting, rolling, sliding, aiming, exhausted, overweight, freezing, drowning, speed, weight, zoom`.
- **Mouse wheel outside build mode zooms the camera** (`zoom` 0.6 … 1.8; ignored while `G.building.active`, where the wheel belongs to building).
- Uses `G.world.waveHeight(x, z)` when present (swimmer bobs with the swell); falls back to `WATER_LEVEL`.
- Start values of a new game: hunger 85, thirst 80. Well-fed regen: 0.5 hp/s (1.2 when hunger and thirst > 70), 5 s after the last hit.
- Fall damage above ~14 m/s impact speed (≈ 4.5 m drop); none when landing in deep water.
- Eating/drinking has a 0.7 s cooldown (also for `consumeItem()` calls from the UI — a second call inside it returns `false` silently).
  A drunk waterskin turns into `waterskin_empty` in the same slot.

## Known limits
- The spring-arm camera avoids terrain and water only; it does not collide with trees or building pieces (no ray API in the contract).
- The pier is treated like terrain by `G.world.getHeight`: its sides are walls for a swimmer (he climbs out over the sunken end).

## Release gate (final)
- Mounted camera on the mammoth: the pivot height above the rider's hips went from 1.9 m to 0.4 m
  (`PLY_CAM_MOUNT_H.mammoth`). The rider sits 5.1 m above the ground; with the old pivot (7 m up, 13 m arm) the animal's
  body was below the lower screen edge / behind the hotbar at every usual pitch, so "riding a mammoth" showed only the
  saddle platform. Arm length (13 m), horse and bear rigs are unchanged.
