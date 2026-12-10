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
