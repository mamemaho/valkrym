# 20-world.js — notes (extensions, assumptions, deviations)

Contract §7 is implemented as written (`class WorldGenerator`). Top-level names: `WorldGenerator` + `WLD_*` only.
The constructor is pure math (pier / spawn / spring layout) and touches neither the scene nor other systems;
everything visual is built in `init()` (≈ 0.4–0.8 s in the headless harness).

## Things other modules should know

- **World layout** (deterministic): spawn ≈ (7, 2.1, 383) on the south beach, dock at x ≈ 16 (z ≈ 396–432) running south into the
  sea. 3 fjords, 8 springs, 7 runestones (ids 0..6), tundra/mountain everywhere north of z ≈ −230.
  Land biome shares: forest 43 %, meadow 25 %, tundra 17 %, mountain 8 %, beach 6 %.
- **`getHeight(x, z)` includes the walkable pier deck** (y ≈ 1.28, sloping into the water at its collapsed end), so
  the player can walk out on the dock; `isWater()` is consequently `false` on the deck. Use
  `terrainHeight(x, z)` for the pure analytic terrain (sea floor under the pier).
- **Lights**: `hemi`, `sun` (+ its target) and `moon` (+ target) are added to `G.scene` directly in `init()`;
  everything else lives in `world.group` (also added to `G.scene`). `init()` sets `scene.fog` (FogExp2) **and**
  `scene.background` (kept equal to the fog/horizon colour every frame). The sky dome, stars and aurora ignore fog.
- **Light levels** assume the loop's ACES tone mapping at exposure 1: noon sun 3.0 + hemisphere 3.0,
  deep night hemisphere 1.75 (blue) + moon ≤ 1.15. Materials that looked right in a white-light test scene will read
  slightly darker at dusk/night — that is intended, nights are dark blue but never black.
- **Time stands still while `G.state.started` is false** (title screen); animation (`clock`) keeps running.
- `update(dt)` takes its shadow/sky focus from `G.player.pos`, falling back to the camera, then the spawn point.
- **Respawn** is postponed (retry every 20 s) while the player stands within ~3 m of a solid node's spot or a placed
  building piece (`G.building.pieces[i].pos`) lies within ~3.5 m — nothing grows back through a house.
- `getInteractable(pos)` returns one **reused** object (`{dist, label, action}`); read it immediately, do not store it.
  Sea-water scooping is only offered when `pos.y < 1.7`, the player carries a `waterskin_empty` and stands at the
  water line. Spring: fills a `waterskin_empty` first, otherwise drinks (+45 `G.player.thirst`, sound `drink`).
- The world plays `treefall` itself when a felled trunk starts to topple (`damageNode` still returns `sound:'chop'`).

## Extensions (all optional / backwards compatible)

- `waveHeight(x, z)` → y of the sea surface (same 4 waves as the water shader, calmer near the shore) — for boats
  and swimmers. `terrainHeight(x, z)` → see above.
- `nodesNear(x, z, r, out?)` — optional 4th argument: array to reuse (cleared) instead of allocating a result.
- `randomPointInBiome` also accepts a single biome string, and a `SeededRNG` instance as `rng`. `'ocean'` works too
  (points within ~540 m of the origin).
- Extra public fields: `clock` (running seconds), `sunDir` / `moonDir` (unit vectors towards the sun / moon),
  `group`, `terrain` (the terrain mesh), `water`, `ready`, `initMs`.
- Nodes carry extra fields: `solid` (collides), `fruit` / `fruitAt` (apple trees), plus private `_…` fields.
- **Berry / narco bushes** hit or picked: `alive = false` until they regrow (~2 min); the bush body stays visible,
  only the berries disappear. **Apple trees**: picking (or hitting them with anything but an axe) only removes the
  apples (`fruit = false`, node stays `alive` and solid, regrows in ~2 min); an axe fells the tree (wood + apples).
- `serialize()` additionally returns `dead: [nodeId, secondsLeft, …]` and `fruit: [nodeId, secondsLeft, …]` so felled
  trees / emptied bushes survive a reload; `deserialize()` accepts saves without them and fully resets the dynamic
  world state first (so it can also be used for "new game").
- `timeString()` is quantised to 5-minute steps (`"Tag 3 · 14:20"`) so the HUD text does not flicker.
- Reading a runestone gives 45 XP (+150 bonus for the last one); 10 lore lines, one per stone id.

## Rendering budget (headless harness, 1280×720, incl. the shadow pass)

- ≈ 32–87 draw calls and 0.5–0.7 M triangles depending on the view (trees are split into 4×4 map sectors per variant
  and frustum-culled; all other vegetation is one InstancedMesh per kind), 30–37 geometries, 11–13 textures,
  16–23 programs, exactly 3 lights. `getHeight` ≈ 0.3–0.5 µs per call; `update()` ≈ 0.02 ms of JS per frame.

## Integration pass (atmosphere / camera)
- Conifer material (`_treeMat`) has a near-camera dither fade: fragments closer to the lens than `_fadeU.value`
  (minus up to 1.5 m of ordered dither) are discarded. `update()` sets `_fadeU.value = clamp(|camera − viking| − 0.4,
  1.6, 4.2)`, so a trunk or crown between the third-person camera and the viking dissolves instead of filling the
  screen; on mounts (long arm) the fade is capped at 4.2 m. Shadows are unaffected (depth material).
- Night hemisphere sky colour `hsN` 0x3b5aa8 → 0x475c98 (same luminance, less saturated): snow at night was a loud
  royal blue.

## Review fixes (interaction priority, ground cover, glow) — details in `review-fixes-world-audio-models.md`
- `getInteractable(pos)`: **water never takes E away from a concrete thing.** A spring reports `dist = 1.4 + distance to the
  water edge` (so plants / pick-ups / stations / animals at hand win; wading in with nothing at hand drinks) and is only
  a fallback while the viking is neither thirsty nor carries an empty skin. Sea scooping is the last resort: only when
  the world has nothing else and with `dist = 3.15` (just inside the player's 3.2 m reach), so a boat, chest or animal
  in reach always wins.
- `skipToMorning()` advances `day` only when the skip crosses midnight (`time > 0.27` before the skip).
- **Ground cover under buildings**: the world listens to `'structuresChanged'` (and re-derives after `deserialize`). Every
  `foundation` in `G.building.pieces` buries the non-solid nodes on its footprint (hidden, `alive = false`, no regrowth
  while covered — `node._covered`) and the grass tufts / ferns; `category: 'free'` pieces flatten the tufts / ferns
  within 1.1 m. After demolition grass returns at once, plants regrow after the normal 2 min. Nothing of this is saved.
- Runestone halos are decals cut out of the terrain mesh (`WLD_terrainPatch`), not flat quads.
- `_touch()` keeps a pending full instance-matrix upload sticky until three reports the upload (`onUpload`).

## v2 – Kattegat-Außenposten (CONTRACT §19.6)

Written by the integrator: the world owner was interrupted before writing its notes. Facts below are taken from the code.

- **Site.** The village centre is (−100, 369) (`WLD_VX/VZ`). The plateau sits at 2.8 m (`WLD_VY`), exactly flat up to 38.5 m (`WLD_VFLAT`) and blended smoothly beyond that by `WLD_vilShape`. The palisade radius is 32 m (`WLD_VR`) and the safe radius is 46 m (`WLD_VSAFE`). The land gate faces bearing 1.745 rad (east, slightly north, towards the spawn beach); the harbour gate faces south. All of this is pure maths in the constructor (`_layoutVillage`), so `G.world.village` exists before any `init()`. Outside the bounded box around the village, `WLD_terrain` is unchanged from v1.
- **Pier and ships.** The pier is 48 m long with a 1.5 m deck (`WLD_VDECK`). A swimmer landing with stairs is on its east side (`WLD_VSTAIRS`). Two longships lie left and right of the outer half; their decks are reachable by gangplank. The decks are walkable through `getHeight`, `getBiome` and `isWater`, using the deck rectangles from `_vilDecks`. The road from the land gate to the landing beach is `WLD_VPATH` (painted into the ground texture).
- **Node ids.** v1 node ids and positions are unchanged. Nodes on built-up ground, and under water after the bay was carved, get `_gone = true`, `alive = false` and `solid = false`, and are removed from the spatial hash, so they never respawn or interact (`_vilClearNodes`). Surviving nodes are re-seated on the shaped ground. Decor instances, standing stones and boulders are scaled to 0 or re-seated the same way.
- **Solids and raycast.** Prop-local solids are transformed into `_addSolid` circles (r ≤ 2.4). Blockers are stored flat in `_blk` (9 floats per oriented box with a bounding radius). `raycastStatic` rejects any ray farther than 72 m plus maxDist from (VX, VZ + 31), and ignores boxes that contain the ray origin.
- **Interactions.** NPCs, the quest stone and treasure chests are scored in `getInteractable` alongside nodes, runes and water, allocation-free with pre-bound actions. While its runestone is unread and in reach, a chest scores 0.9 m worse (`WLD_CHEST_RUNE_BIAS`), so standing at the stone reads the runes.
- **Life.** `_updateVillage` animates flames, the quest stone (brighter when `G.craft.questsReady() > 0`), the ships (bob and roll from `waveHeight`), sails and banners, the villagers (they turn to the player within 7 m) and the smith's hammer (`anvil` sound with `pos`). The group is hidden beyond about 330 m, and animation stops beyond about 150 m.
- **Save.** `serialize()` adds `treasures: [ids opened]`. A missing field means every chest is closed.
- **Integration changes.** The bench at bearing 98° was moved to 128°, because it blocked the road from the land gate to the quest stone.

## v3 – längerer, entspannter Tag-Nacht-Zyklus
- One cycle = `DAY_LENGTH` = 1320 real s (22 min). `time` keeps its meaning (0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset),
  as do `isNight()`, `nightFactor()`, `timeString()`, `skipToMorning()` (0.27 = 06:25) and the sky colours. Only the
  **speed** of `time` varies: real seconds per unit of time are `s(t) = Sn + (Sd − Sn)·w(t)`, `w = smoothstep(−0.05, 0.3, el)`
  (the `d` weight of `_updateSky`), so the rate `1/s` is continuous (C¹). `Sn`/`Sd` are solved at load (`WLD_cycle`, 8192-sample
  midpoint quadrature, 2×2 linear system) so that the full cycle is exactly `DAY_LENGTH` and bright day (`w ≥ 0.5` ⇔ el ≥ 0.125)
  is `WLD_DAY_SHARE` = 70 % of it. Result: Sn ≈ 707 s, Sd ≈ 2039 s → bright day ≈ 924 s (15.4 min), twilight ≈ 74 s,
  real night (`isNight()`) ≈ 322 s (5.4 min). One real minute ≈ 42 game minutes at noon, ≈ 2 game hours at midnight.
- `update()` → `_advanceClock(dt)` integrates `dτ/dt = 1/s(τ)` with midpoint (RK2) steps – frame-rate independent; over
  a cycle the error is < 0.01 % for steps ≤ 0.5 s. Any dt is safe: whole cycles (`WLD_cycle.len` s each, wherever they start)
  are skipped exactly, the rest is sub-stepped in ≤ `WLD_CLOCK_SUBSTEP` (0.5 s) pieces, and every midnight passed bumps `day`
  – `time` always stays in [0, 1) (the old single `if` left `time ≥ 1` after one huge dt). In play dt ≤ `LOOP_MAX_DT`, i.e.
  one step per frame. `update()` also folds a `time ≥ 1` written from outside back into [0, 1). Allocation-free.
- Measuring play time: `(day + time) · DAY_LENGTH` is **no longer** real seconds (a clock-day fraction is not a fixed number
  of seconds). Count simulated seconds directly (sum of `debug.advance` seconds, or `G.loop.time` delta); for whole cycles,
  `cycleStats().length` real s = 1 day.
- **New public helpers**: `timeRate(t = this.time)` → units of `time` per real second (≈ 4.9e-4 at noon, ≈ 1.41e-3 at
  midnight; the old linear rate was 2.08e-3). `cycleStats()` → frozen `{ length, daySeconds, twilightSeconds, nightSeconds,
  dayShare, nightShare (= twilight + night, the complement of dayShare), twilightShare, darkNightShare (isNight part),
  rateDay, rateNight }`, computed once at load.
- Consumers audited: bed (`70-building _useBed`) and tavern sleep (`80-crafting rest`) call `skipToMorning()` (unchanged);
  debug `setTime` writes `time` directly (fine); save/load stores `time`/`day` (unchanged format); HUD/minimap/audio/creatures/
  player only read `isNight()` / `nightFactor()` / `timeString()` (unchanged meaning, nights simply last longer in real time).
- Not in this module (left to their owners): `tests/regress/gate.cjs:67` still converts `(day + time) · 480` into "seconds";
  `CONTRACT.md:150/305` and the world API list still describe the old linear 480-s clock; `notes/integration-report.md:74`
  (historical) says `DAY_LENGTH = 480 s`.
- Test: `tests/gameplay/g1.js` (full simulated cycle, shares, isNight ≥ 210 s, no jumps, HUD clock, a real bed placed in
  build mode and used with [E], tavern sleep through the innkeeper dialog button, huge single steps / whole-cycle skip,
  save/load, noon + night screenshots).

## v4 – Runen-Opferaltar im Dorf, Schnellreise-Ziel (CONTRACT §21.4 / §21.5)
- **Constants** (`WLD_ALTAR`, `WLD_VTRAVEL`, both relative to the square `WLD_VX/VZ`): altar at rel (−4.5, +14.5), `rot` 2.84,
  footprint `r` 2.2; travel spot at rel (16, −3.2). Final values, verified in game (scratch scenario, private build):
  - `village.altar = { x: −104.5, y: 2.8, z: 383.5, yaw: 2.84, r: 2.2 }` (front faces the quest stone, Δ < 0.05 rad). Candidate A of the
    contract was kept: the centre is 5.9 m from the painted main road (road edge ≥ 2.0 m from the footprint), 15.2 m from the stone
    (well clear of the 5.6 m ring path), ≈ 2.1 m of free ground to the well (rel (−7.7, 9.9)). A 3 m ring around the altar centre is
    completely free (no `collide` push at any of 32 bearings), so the player can walk all around it.
  - `village.travel = { x: −84, z: 365.8, yaw: −1.3734 }` (= `atan2(−16, 3.2)`, facing the quest stone). `world.collide` and
    `building.collide` do not push there (r 0.5), and nothing pushes on rings of 1 m and 2 m around it. Ground = plateau height,
    not water. `G.player.fastTravel(travel)` lands exactly there.
  - Routes walked with W (no blocking): outside → land gate → travel spot → quest stone → harbour gate → altar front → side →
    back of the altar; harbour gate → west yard (diagonal past the altar) → tavern front → innkeeper; west yard → harbour gate.
    Existing `v1`/`v2` scenarios and `smoke` still pass.
- **Build** (`_buildVillage`, right after the quest stone): `Models.createVillageProp('altar')`; if that returns an empty prop (older
  model fragment) and `Models.createRuneAltar` exists, `createRuneAltar({ variant: 'village' })`. Wrapped in try/catch. The prop stays
  its own object in the village group (NOT merged — its glow / flare may animate materials or visibility), like the quest stone.
  Its `solids` go through `_addSolid` (r ≤ 2.4), its `blockers` into `raycastStatic` (blockers tagged `sail` are skipped as before).
  Fallback when the model has no solids (or the no-Models harness branch): one solid circle r 2.0 at the centre.
- **Interaction** kind 8 in the village block of `getInteractable`: `d² < 12.6` (contract: `< 12.25`; a hair more so a spot placed
  at exactly 3.5 m by `G.debug.altar()` still counts), |Δy| < 3 / 2 m, `dist = max(0, d − 2.2)`, label
  `„[E] Runen-Opferaltar – Seelen-Ritual“`, pre-bound `this._actAltar` → `G.ui.openRitual({ x, y, z, kind: 'village' })` (a fresh
  object per press). Without `openRitual`: notify „Die Runen des Altars glimmen, doch das Ritual ruht noch.“ (info). Measured: the
  solid stops the player at ≈ 2.4 m from the centre (dist ≈ 0.2), no prompt at 4.2 m; the quest stone prompt is unchanged.
- **Animation** (`_updateVillage`, ≤ 150 m block): `altar.update(dt, t, state)` with the reused `this._altarState = { flare, near }`;
  `near` = player within 12 m (xz). `'ritualDone'` (listener added in `init()`) with `x/z` within 3 m of the altar sets `flare = 1`;
  it decays linearly to 0 over 3 s (decay runs every frame, also beyond 150 m). Bad payloads are ignored. `deserialize` resets flare.
  Not a village fire (`village.fires` unchanged, 10 entries).
- **Ground**: a worn spot (r 3.6) under the altar and a narrow footpath from the stone ring to its front in the village ground decal.

## v5 – Runen-Gelehrter, Runenportal, Truhen (CONTRACT §22.13)
- **Constants** (relative to the square `WLD_VX/VZ`): `WLD_PORTAL` rel (12, −8), yaw −0.983, r 2.6, w 4.0; `WLD_SCHOLAR` rel (12.7, −4.8),
  yaw −1.206 (= portal-local (+3.0, +1.2)). Final values = candidate A of the contract, unchanged after the in-game check:
  - `village.portal = { x: −88, y: 2.8, z: 361, yaw: −0.983, r: 2.6, w: 4.0 }` (front +Z local → quest stone).
  - `village.scholar = { id: 'scholar', name: 'Eyvind Runenseher', title: 'Runen-Gelehrter', x: −87.3, y: 2.8, z: 364.2, yaw: −1.206 }`,
    3.67 m from `village.travel`. Separate fields: **`village.npcs` stays 4** (v1 passes).
  - Measured (private build, scratch scenario): clearance of the new solids from the centre lines: main road 2.8 m (half width 1.7),
    smithy branch 3.1 m, stable branch 12.5 m, quest-stone ring path (r 5.6) 7.5 m. Nothing pushes on a 3.6 m ring around the portal
    centre (except at the scholar). Routes walked with W: outside → land gate → travel spot → stone ring → smithy front → portal front →
    left / back-left / back-right / right of the portal → behind the scholar → travel → harbour gate → back along the road → land gate.
- **Solids**: the contract's fixed set (`WLD_PORTAL_SOLIDS`: posts at local (±2, 0) r 0.6, centre r 1.3), used with and without the
  model (`_vilPortalSolids()`); the scholar `_addSolid(x, z, 0.45)`. Blockers come from `Models.createRunePortal().blockers` (if any).
  The portal is its own object in the village group (never merged), built in try/catch; missing `createRunePortal` → no mesh, same solids.
- **Scholar**: `Models.createVillager('scholar')` (try/catch; if it throws / returns no group — e.g. a half-finished model fragment —
  `createVillager('inn')` stands in, so the solid is never invisible; a model without `update` gets a no-op); its record is pushed into
  `_vil.npcs` (scene list), so the shared turn-to-player / talk animation runs. Nameplate `Models.createNameplate('Runen-Gelehrter',
  'Eyvind Runenseher')` at y + 2.45, added to the village group; opacity from the **player's** horizontal distance (camera if no
  player): 1 up to 24 m, linear fade to 0 at 30 m, hidden beyond (and while the village group is hidden). `setOpacity` is called only
  when the value (quantised to 1/50) changes.
- **Interaction** (village block of `getInteractable`): kind 9 scholar `d² ≤ 9.3`, |Δy| ≤ 1.6, `dist = max(0, d − 0.45)`, label
  „[E] Eyvind Runenseher – Runen-Gelehrter“ → `G.ui.openScholar('respec')`; kind 10 portal: player in portal-local frame
  `0.3 < lz < 4.2`, |lx| ≤ 2.2, |Δy| ≤ 2, `dist = max(0, d − 1.8)`, label „[E] Runenportal – Runen-Dungeons“ → sound `portal_hum`
  (at the portal, y + 2) + `G.ui.openScholar('dungeons')`. Fallbacks without `openScholar` (notify info): „Eyvind Runenseher: „Die Runen
  sprechen zu jenen, die zuhören. Komm wieder, wenn sie zu dir sprechen.““ / „Das Runenportal ist versiegelt – Portal-Schlüssel wird
  geschmiedet.“ No prompt from behind the portal.
- **Animation** (≤ 150 m block): `portal.update(dt, t, this._portalState)` with the reused `{ near, open: false }`, near = player within 14 m.
- **Ground decal**: worn blob r 4.2 under the portal, a footpath from its front (local z 3.2) to the stone ring (z 8.9), a small
  trodden spot at the scholar.
- **Chests**: `_openTreasure` adds before `_lootFits`: `r() < 0.25` → `rune_tome`; `r() < 0.20` → `WLD_SOCKET_RUNES[floor(r()·3)]`;
  `r() < 0.15` → `mana_mead` (an item missing in `ITEMS` is skipped, the rolls are always consumed). One aggregated notify as before.
  `openedDay = this.day`. Chest records carry `openedDay` (−1 = unknown) and runtime-only `_guarded`.
- **Slow tick** `_tickTreasures()` (inside the 0.5 s respawn tick of `_updateNodes`): an opened chest with `day ≥ openedDay + 2` closes
  (`opened = false`, `_guarded = false`, lid animates shut over 4.5 s); a chest opened from outside without a day (−1) starts counting
  today. Guards: `this.chestGuards` (runtime flag, default true, not saved) && `G.state.started` && player alive && `G.creatures.spawnGuards`
  exists → for every unopened, unguarded chest within 30 m: `_guarded = true`, `spawnGuards(x, z, { kind: level < 6 || index even ?
  'wolves' : 'bear', n: level ≥ 20 ? 3 : 2, level: clamp(level, 2, 40) })` (try/catch); the warn notify „Runenwächter erheben sich, um die
  Truhe zu schützen!“ only when it returned ≥ 1 creature. `_guarded` is set even when the call returned nothing (no retry spam).
- **Save**: `serialize().treasureDay = [id, day, …]` for opened chests; `deserialize` clears `openedDay`/`_guarded` first, restores the day
  (clamped to ≤ the current day), a missing / non-finite day → current day.
- Tests: `tests/village/v2.js` and `v3.js` set `G.world.chestGuards = false` at the top.
- Not verified in game at the time of writing (30-models had not delivered `createRunePortal` / `createNameplate`, and its scholar
  helpers were still undefined → the stand-in villager was used): portal mesh, blockers, nameplate fade, portal animation. The code paths
  are guarded; the screenshots for the final look belong to g10/g11. The portal dais (0.25 m) is **not** walkable height in `getHeight`
  (the contract does not ask for it; feet sink ≤ 0.25 m on the outer dais ring, the centre is solid anyway).
- Note for test owners: chest 0 lies 58 m from the spawn point; any scenario that teleports within 30 m of an unopened chest (e.g.
  tests/s7common.js reads runestone 0, whose chest is ≈ 2 m away) now raises 2 wolves (level 2) unless it sets
  `G.world.chestGuards = false`.

### v5 final fix
- Chest guards no longer pile up: `spawnGuards`' result is kept on the chest (`c._guards`, runtime only); after a refill a new pack rises only when
  none of the old guards is alive and still in `G.creatures.list` (`_chestGuardsAlive(c, r)` prunes the list).
- Guarded chests are locked: while a living, conscious guard of the chest is within `WLD_CHEST_LOCK_R` = 30 m of it, `_openTreasure` refuses with
  „Die Runenwächter lassen dich nicht an die Truhe!“ (warn + 'error'). Slay them or lure them away.
- Prompt: within 1.6 m of Eyvind his prompt scores `dist` 0, so the portal's front box (which reaches past him) no longer wins there.
- The world has 7 runestone chests (ids 0–6), not 8 (contract intro corrected).

## v6 – Erzadern, regionInfo, Beutebeutel, Truhen-Beute (CONTRACT §23.12)
- **Ore veins** (`_placeOres`, called at the very end of `_placeNodes`, after `fiber_plant`): own `SeededRNG(9173)`, order copper → tin →
  silver → rune, target `ORES[t].count`, 6000 tries, `_isFree(…, 6)`, accept rules exactly as §23.12 (p 0.6 / 0.5 / 0.7 / 0.9|0.6).
  Two extra rejections (no rng consumed, so the rules stay as written): (1) never inside Kattegat (`inSafeZone` or `WLD_vilKeep(…, 2)`)
  — otherwise `_vilClearNodes` deletes them right away (2 tin veins were lost before); (2) ≥ 7 m from every runestone, so `_planTreasures`
  (which runs after `_placeNodes` and uses `_isFree`) finds exactly its pre-v6 chest spots. Measured (in game): **45 / 35 / 30 / 18 = full
  count**, none `_gone`; biomes: copper forest 21 / meadow 24, tin meadow 26 / forest 9, silver mountain 16 / tundra 11 / meadow 2 /
  forest 1, rune tundra 12 / mountain 6. `this.oreCounts` = placed per type. Every node satisfies its rule under `regionInfo`.
- **Node ids**: v1–v5 nodes 0..3430 unchanged (same checksum of id/type/position as the HEAD build, 21 `_gone` as before), ore veins are
  ids 3431..3558; chest positions unchanged (checksum). Old saves' `dead` ids keep pointing at the same nodes.
- **`_addNode`** `ore_*`: `s ∈ ORES.s`, `sy = s·[0.9, 1.1]`, radius `0.82·s`, `hp = ORES.hp`, tilt like iron, solid, kind = type.
  Respawn 240 s like every solid node; save via `dead` as every node.
- **Meshes**: `WLD_oreGeo(type)` → `{ body, crystal }`: jittered boulder (subdivided once, so the patina forms patches; shapes: copper
  squat dodecahedron, tin blocky box, silver icosahedron, rune tall dodecahedron), vertex-colour patina patches (`ORES.patina`), ore bands
  (`ORES.band`, glints by hash), nuggets (silver: octahedral). One InstancedMesh per ore type (+4 draws, +4 shadow casters).
  **Deviation**: copper uses `_ironMat` (its rusty `ore` texture suits copper); tin / silver / rune share one more `MeshStandardMaterial`
  `_oreMat` on the plain `rock` texture (same shader program, no rust stains on grey/blue ores). `ore_rune` has the `extra` layer of 7
  mithril shards, `MeshBasicMaterial` `ORES.ore_rune.glow` (0x6fa8ff) with vertex colours (dim base → bright tip), `toneMapped: false`, no
  shadow (+1 draw) — glows at night. Screenshots checked by day (all four) and night (rune).
- **`damageNode(node, dmg, toolType, yieldMult = 1, tier = 1)`**: `res` gains `tierLow` (0 or the needed tier) and `gems` (a **reused**
  array — read it before the next call; gems are also in `drops`). rock/iron/ore_* with a pick and `ORES[type].tier > tier` → nothing
  changes, `effective false`, `tierLow` set (non-finite / ≤ 0 tier counts as 1, so old 4-argument callers mine copper/tin/iron/rock as
  before). Ore yield per §23.6 (`_mineOre`): `_acc`/`_acc2`, destroy `+max(1, kill·ym)` ore + 1 stone; gem rolls `Math.random() < gem.hit`
  per effective hit and `< gem.kill` on the destroying hit, id `GEM_IDS[floor(Math.random()·3)]`. Measured: silver vein mined out with
  15-dmg hits → 12 silver ore, 5 stone. Sound `'mine'`. Non-pick tools on ore: nothing.
- **`harvestArea`** skips `ore_*` whatever `types` says (elk charge, mammoth stomp, foraging never mine ore).
- **`regionInfo(x, z, out) → out`** `{ biome, h, nf, pm, slope, forest, coast }` (h = terrain without decks, village-shaped; nf/pm/coast
  from the `WLD_terrain` side channel; forest = `WLD_forest`; slope = `WLD_slope`). Allocation-free with `out`; non-finite input → ocean
  defaults.
- **Fallbacks while core is in flux**: `WLD_ORE_DEF` (verbatim copy of §23.6 `ORES`) is used only when `ORES` is undefined; `GEAR.GEM_IDS /
  LEGENDARY / hasInst / rarity / RARITY_COLOR / slotCopy` and `Inventory.addSlot` are all optional (plain `add` otherwise).

### Loot bags (`this.bags`, oldest first)
- Record `{ id, x, y, z, day, inv: Inventory(16), model, float }` (+ private `_dirty, _glow, _ph`). `id` = running number (minimap POI
  `'bag:<id>'`). Do not JSON.stringify a record (the model is a THREE object) — use `serialize()`.
- **`dropBag(x, y, z, items, opts) → bag | null`**: items = slot objects (a single slot object is accepted too); invalid / unknown ids,
  currency and counts < 1 are skipped; null for a bad position or nothing valid. Ground = `getHeight` (pier/deck aware), raised to
  `G.building.getFloorHeight(x, z, y + 0.3)` when that is higher (a bag dropped on a foundation rests on it). Over water: `float = true`,
  y = `WATER_LEVEL`, drawn on `waveHeight` with a slight roll. Merge: the nearest bag within 2.5 m (|Δy| ≤ 2.5) that can take **everything**
  (`_bagFits`: plain stacks top up plain stacks, instance pieces need free slots) gets it, and its 3-day clock restarts (`day = today` —
  fresh loot never vanishes early). Otherwise new bags on a golden-angle spiral (neighbours 0.7 m apart; 20 stacks → 16 + 4, measured
  0.70 m). Cap 48: the oldest bag is removed first + warn „Ein alter Beutebeutel ist zerfallen.“. Emits `'bagsChanged'` (payload the bag,
  or null on removals).
- **Slow tick** (`_tickBags`, 0.5 s): `day ≥ bag.day + 3` → removed silently; an empty bag is removed unless `G.ui.bag === bag`.
- **Kind 11** in `getInteractable` (after the chests, before water): nearest bag within 1.8 m, |Δy| ≤ 2, `dist = max(0, d − 0.3)`, label
  „[E] Beutebeutel aufheben · [Shift+E] öffnen“, pre-bound `_actBag`: Shift (`G.input.down('ShiftLeft'|'ShiftRight')`) and
  `G.ui.openBag` → `openBag(bag)`; otherwise (or without `openBag`) **`pickUpBag(bag)`** (public, also usable by the UI): every slot
  `transferTo(G.inv)`, one notify `item` „Aufgehoben: 7× Stein, 5× Holz“ (aggregated per id + up; count 1 without „1×“, gear „Stahlhelm +2“),
  sound `pickup`; leftovers → warn „Nicht alles passt ins Gepäck – der Rest bleibt im Beutel.“ (+ `error` if nothing moved); an emptied bag
  disappears at once unless the modal shows it.
- **Models**: `Models.createLootBag()` per live bag within 150 m (pool; released models are reused), added once to `world.group`. The
  **world** sets `group.position` (bob 0.04 m / 2.4 s — on land 0..0.04 m up, on water around the swell) and `rotation`; `group.visible`
  = within 90 m. `setGlow(color)` is called only on change with the `GEAR.RARITY_COLOR` **string** ('#rrggbb') of the best rarity inside
  (common included); `update(dt, clock, { near })` (reused object, near = within 4 m) only within 150 m. A model that throws in `update` gets
  a no-op. Without `Models.createLootBag` a plain leather sack of this module stands in (1 draw, no glow). Shader warm-up: one pooled bag
  model is drawn at scale 0.001 under the spawn (frustum culling off) for the first 4 frames, then parked in the pool.
- **Save** `world.bags = [{ x, y, z, day, inv }]` (≤ 48, empty bags skipped, coordinates rounded to cm). `deserialize` removes every bag
  (models → pool) and restores the list; currency entries are dropped (would be paid into the wallet before `craft` loads), a missing /
  bad `day` → today, a day in the future → today; bags that end up empty are skipped; a save without `bags` → none. Emits `'bagsChanged'`.

### Treasure chests
- After the v5 rolls: `r() < 0.30` → one gem `GEM_IDS[floor(r()·3)]`, `r() < 0.04` → one `LEGENDARY[floor(r()·4)]` (rolls always taken,
  the item only if `ITEMS` knows it). The full-bag refusal is gone: the chest always opens; what does not fit `G.inv` goes to `dropBag`
  0.95 m in front of the chest (towards its runestone) + warn „Dein Gepäck ist voll – der Rest liegt im Beutebeutel neben der Truhe.“
  `_lootFits` stays as an unused helper.

### Verified (scratch scenario on a private build = HEAD sources + this fragment; the full tree did not boot yet — 50-creatures init)
- 44/44 checks: node/chest checksums vs. the HEAD build, counts, region rules, tiers (stone pick refused on silver with `tierLow 2`, bronze
  works, bronze refused on rune ore, iron works), gems with `Math.random` pinned 0.01 / 0.99, mined-out yield, `harvestArea` skip, dead ore id
  through save/load, every bag rule above incl. real `E` / `Shift+E` key paths, 48 cap with 2 warns, 3-day despawn, float, culling > 90 m,
  world-section and full `G.save` round trips, chest overflow bag. No console errors / warnings.

### Needs from others
- **tests/village/v3.js** (first block) still expects the old refusal („schaffe erst Platz“); v6 opens the chest and drops the rest into a bag
  (owner 99-loop / tests).
- 60-combat passes `GEAR.pickTier(item.id)` as the 5th argument and reads `res.tierLow` / `res.gems` immediately.

## v6 fix pass
- `WLD_ORE_LOOK.ore_rune`: cover 0.42, patina peak 1.05, stone base 0.82 — more grey rock between the navy patina (was an all-blue blob by day).

## v6 final fix
- `_mineOre`: gem roll per hit = `gem.hit × applied / CORE_GEM_REF_DMG (15)` — the expected gems per vein no longer drop with a
  stronger pick (fewer hits). `_kill` uses `ORES[type].respawn` when present (silver 660 s, rune 1320 s; everything else 240 s);
  the save keeps the remaining seconds as before.
- Bag cap (48): the evicted bag is the oldest **by day** (a merge refreshes the day), ties → lowest id; never the bag open in the
  bag modal (`G.ui.modal === 'bag' && G.ui.bag`), never a bag created by the drop that asks for room (`_bagEvictFloor`).
