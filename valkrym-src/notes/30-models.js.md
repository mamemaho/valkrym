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

## v2 – Kattegat (CONTRACT §19.7)

New API: `Models.createVillageProp(kind, opts)`, `Models.createLongship(opts)`, `Models.createVillager(role)`, held items
`war_axe`, `frostbite_axe`, `heal_mead`, `berserker_mead`, `skald_stew`. All factories are pure (no scene / G access),
may be called any number of times and share their merged geometry through `MDL_GEO`.

Conventions (all kinds): origin on the ground (y = 0), front = +Z, `solids` / `blockers` / `anchors` in the prop's LOCAL
frame — a prop placed at (px, pz) with `group.rotation.y = θ` maps local (x, z) to
`(px + x·cos θ + z·sin θ, pz − x·sin θ + z·cos θ)`; a blocker's / anchor's `ry` just adds θ. Posts and walls reach
0.5–0.9 m below y = 0 so the props survive gently sloping ground. `update(dt, t, state)` wants the absolute time `t`
in seconds; it also flickers the prop's own flame meshes (`flames[]` are the Object3Ds, e.g. to hide them or to hang a
pooled light next to them — the props never create lights).

Draw calls = material groups of the visible meshes (+1 no-op draw for the shadow proxy) / shadow-pass draws:

| kind | size x·y·z | draws main / shadow | solids | blockers | anchors |
|---|---|---|---|---|---|
| tavern | 9 · 8.7 · 16 (walls; eaves reach x ±5.4, z −8.7 … +9.0) | 10 / 1 | 124 | 14 | npc, hearth, door, inside, bar |
| smithy | 5.8 · 5.3 · 5.8 (roof to x ±3.7, z −3.4 … 3.6) | 8 / 1 | 28 | 7 | npc, anvil, forge, front |
| stable | 9 · 4.1 · 13 | 5 / 1 | 102 | 5 | npc, penCenter, gate, shelter |
| palisade | length · 3.76 · 0.9 | 1 / 1 | one per ≤ 0.7 m | 1 per ≈ 6 m | – |
| gate | 8.8 · 6.7 · 3.9 (dragon beam ends reach x ±5.7 above y 5) | 7 / 1 | 16 | 5 | passage, outside, inside, torchL, torchR |
| brazier | 1.25 · 2.2 · 1.25 | 4 / 0 | 1 | 0 | flame |
| torch | 0.7 · 3.15 · 0.7 | 3 / 0 | 1 | 0 | flame |
| questStone | 5.4 · 3.75 · 5.4 | 4 / 1 | 8 | 0 | top, front |
| treasureChest | 1.05 · 0.78 · 0.66 | 7 / 1 | 1 | 0 | front |
| stall | 3.5 · 2.9 · 2.6 | 5 / 1 | 7 | 0 | npc, front |
| barrels | 1.8 · 1.0 · 1.5 | 2 / 2 | 3 | 0 | – |
| crates | 1.9 · 1.3 · 1.3 | 2 / 2 | 2 | 0 | – |
| bench | 2.0 · 0.5 · 0.5 | 1 / 1 | 3 | 0 | – |
| banner | 1.3 · 4.9 · 0.5 | 3 / 1 | 1 | 0 | top |
| rack | 3.2 · 2.3 · 1.3 | 3 / 3 | 5 | 0 | – |
| well | 2.3 · 3.0 · 2.3 | 6 / 1 | 1 | 0 | – |
| pier | 5 · 3.4 · 48 (default) | 6 / 1 | 28 | 0 | head, land, bollardL/R, bollardL0–2/R0–2, lantern0–3 |
| gangplank | 1.2 · 0.16 · 4.2 (default) | 2 / 0 | 0 | 0 | start, end |
| longship | 26.3 long, beam 5, mast top 13.7 | 13 / 1 | 17 | 5 | – |
| villager | 1.89–2.03 tall | 13 / 1 | – | – | – |

Options: `palisade { length }` (straight, along X, centred on the origin, outside = +Z) or `{ radius, arc | length }`
(curved; origin = centre of the ring, the run is centred on +Z, i.e. on the direction (sin θ, cos θ) once the group is
rotated by θ; one mesh per call, so a whole ring minus the gate gap costs 2 draw calls); `pier { length, width, stairs,
stairsZ, stairsSide }`; `gangplank { length, width }`; `banner { color }`, `stall { color }`; `barrels { variant 0..2 }`,
`crates { variant 0..1 }`; `treasureChest { open }` (already open and looted).

Deviations / additions to §19.7:

- Shadow proxies: the big props do not cast shadows with their detailed mesh. An invisible low-poly stand-in
  (`name === 'shadowProxy'`, material without colour / depth write) casts instead → 1 shadow draw call per prop. Do not
  set `castShadow` on the other meshes and do not hide the proxy (it is the only caster).
- `blockers[]` entries carry an extra `tag` ('wall' | 'roof' | 'gable' | 'tower' | 'leaf' | 'lintel' | 'forge' | 'palisade' |
  'hull' | 'mast' | 'sail'), e.g. to let the camera ignore roofs.
- Extra anchors beyond the documented ones (tavern `inside`, `bar`; smithy `front`; stable `gate`, `shelter`; gate
  `outside`, `inside`, `torchL`, `torchR`; questStone `front`; stall `npc`, `front`; treasureChest `front`; banner `top`;
  pier `land`, `bollardL0..2`, `bollardR0..2`, `lantern0..n`; gangplank `start`, `end`).
- Extra fields: questStone `runeMaterial` (per-instance, blue → gold when `state.ready`); pier `stairs`
  (`{ x0, x1, z0, z1, zLanding, yLanding }`: walkable ramp from the deck at z0 down to `yLanding` = −1.5 at zLanding, then a
  flat landing to z1 — a boat landing; default on the +X side) and `lanterns` (`[{x, y, z}]`, unlit lantern bodies);
  longship `deckSolids` (rail / mast / cargo circles for somebody walking ON the deck, with `kind`), `deck`
  (`{ y, z0, z1, halfWidth(z) }`), `hullLength` 22.4, `mastZ`, `mastTop`; villager `role`, `radius` 0.45, `hammerImpact` 0.72.
- An unknown `kind` returns an empty prop (empty group, no solids) instead of throwing.
- Treasure chest: `update(dt, t, { open: true })` springs the lid open (≈ 0.5 s), shows the hoard with a glint for 1.6 s and
  then the looted, empty chest; `opts.open` or an update with dt > 0.5 snaps straight to the looted state.
- Villager `state.hammer`: 0 / missing = not hammering; a phase in (0, 1] drives one blow: raise until 0.5, strike, impact
  at exactly `hammerImpact` = 0.72 (play the clang / spawn sparks there), rebound until 1. With the smith on the smithy's
  `npc` anchor (facing `ry`) the hammer head lands on the workpiece at the `anvil` anchor. Only the smith hammers.
  Legs and the left arm are static (cost), `talk` nods the head and gestures with the right arm.
- Held drinks / bowls set `userData.hold = 'cup'` and are carried upright (`MDL_HOLD.cup`); `userData.tool` stays
  `ITEMS[id].tool` or null. The five new ids have models even if `ITEMS` lacks them.
- `MDL_Builder`: `push()` now nests (stack), `sheet()` takes optional texture offsets — existing callers are unaffected.

Assumptions:

- Sizes are the collision footprint (walls / towers); roofs overhang as noted in the table.
- Tavern: door opening 4.4 m wide × 3.2 m high in the +Z gable, floor at y = 0 (no step), clear aisles ≥ 2 m on both sides
  of the long hearth, inner posts at x = ±2.85. Roof blockers are stepped boxes above 2.25 m, none crosses the door.
- Gate: leaves stand open inwards (−Z), clear passage ≈ 4.9 m wide × 4.8 m high; palisade runs should end at x = ±4.4.
- Longship: forward = +Z, waterline at y = 0, deck at y = 0.5, draught 1.4 m, yard / sail 11.8 m wide (bbox x ±5.9);
  `opts.shields[0]` also paints the top strake. Default sail red / cream.
- Pier: origin = centre of the land end, deck top at y = 0 (place the group at the wanted deck height, e.g. sea level
  + 1.2); posts reach 4.7 m below the deck.

## v4 – Rune altar, elemental looks, frost tint, summon fx (CONTRACT §21.7)

New API (all pure, no scene / G access, no THREE lights, no per-frame allocations in any `update`):

- `Models.createRuneAltar({ variant: 'village' | 'piece' })` → prop handle `{ group, solids, blockers, anchors, update,
  variant, runeMaterials }`; `Models.createVillageProp('altar')` = the village variant.
  - Village: ≈ 4.6 m octagonal 3-step platform, 3.6 m rune monolith, offering table, ember bowl, four rune posts with
    crystal caps. `solids [{x:0, z:0, r:2.0}]`; one invisible `shadowProxy` casts the shadow (do not hide it).
  - Piece (building): the same geometry under a non-uniform scale (x/z 0.59, y 0.667 → ≈ 2.6 m wide, 2.4 m high),
    `solids [{x:0, z:0, r:1.15}]` (matches BLD_DEFS.rune_altar.circle), NO shadow proxy — its own meshes cast.
  - `blockers` (tag 'altar'): monolith + offering slab. Anchors: `fx` (ritual centre, top of the platform), `top`
    (monolith tip), `front` (+Z, where the player stands), `bowl` (ember bowl). `front`/`bowl` are extras.
  - `update(dt, t, { flare 0..1, near })`: rune glow pulse 0.8 ± 0.2, `flare` lerps the glow to 2.5 and grows the flames
    (pass the ritual progress / a short 1→0 decay). `runeMaterials` = the per-instance glow materials (blue runes,
    orange runes, crystal caps) — glow is per altar, geometry is shared via MDL_GEO.
  - Contains additive sprites (`isSprite`, `userData.mdlFx`, raycast disabled) and one flame mesh. Ghosts: hide sprites,
    give meshes the ghost material (70-building's `_makeAltarGhost` already does exactly this).
- `Models.elementalLook(model, 'fire' | 'frost' | 'thunder' | 'shadow' | null)` → `{ elem, update(dt, t, {speed, running,
  ridden}), dispose() }`. Works on models from `Models.createCreature` (needs `userData.mdlSpecies` and the cached
  'cr:' geometries). Fire→horse (charred body with ember veins, mane / tail / hoof flames), frost→bear (white-blue fur,
  ice spikes, runes, breath), thunder→mammoth (storm-grey fur, glowing tusks, lightning brands, crackling bolts),
  shadow→wolf (dusky violet fur, smoke + wisps, glowing eyes). Other pairings get a generic glow dressing.
  Same element twice → the same handle; another element replaces it; `null` / unknown restores the plain look and
  returns a no-op handle. Materials are cached per element + part (MDL_ELEM_ARRS); only a few per-instance sprite
  materials, released by `dispose()`. `ridden` damps the mane flames / wisps around the rider.
  The fire look uses an emissiveMap → one shader compile the first time it appears (at the ritual).
- `Models.tintCreature(model, 'frost' | null)`: every mesh material → cached tinted clone (WeakMap; colour lerped 45 %
  to 0x9fd8ff, emissive 50 % to 0x1c4e70); MeshBasic / Sprite materials and fx / shadowProxy meshes untouched; `null`
  restores (`userData.mdlPreTint`). Applying an elemental look clears a frost tint first; disposing a look drops a tint
  that was set over it.
- `Models.createSummonFx()` → `{ group, active, play(x, y, z, size, colorHex, variant), update(dt) → bool }`. Add `group`
  to the scene ONCE, it lives in world space. Variants: 'summon' 1.6 s (rune circle + light column + sparks), 'ritual'
  3.0 s (taller column, slower, more runes), 'dismiss' 1.1 s (everything collapses inwards). `size` = circle radius
  (default 1.5, clamped ≤ 12). The circle sits 0.12 m above y, depth-tested with polygonOffset (no clipping on
  gentle slopes). `update` returns false and hides the group once finished; calling it only while `active` is fine.
  Warm-up: a new fx renders once invisibly small (shader compile up front) and hides itself on that first frame.
- `MDL_RIDE.wolf` rider pose (lower seat, knees forward) so the Schatten-Fenrir can be ridden.

Internals: `MDL_Builder.disc(r, seg, x, y, z, t0)` (flat cap facing +Y, planar UVs); `MDL_mesh` stores
`geometry.userData.mdlKey` / `mdlMats`; creature groups store `userData.mdlSpecies` / `mdlAbs`; fx textures are
canvas-painted once and cached (MDL_FXT).

Deviations: extra anchors `front` / `bowl`, extra fields `variant` / `runeMaterials`, `dispose()` on the look handle,
the piece is a scaled copy without shadow proxy, the look returns a frozen no-op handle instead of null.

v4 fix round: `MDL_RIDE.wolf = [0.46, -1.3, 2.0, -0.36]` — knees drawn up; with the old pose the rider's feet hung down to the shadow wolf's paws.

## v5 – Rune magic models (CONTRACT §22.14)

All pure (no scene / G access), no THREE lights, no per-frame allocations in any `update` / pose code, nothing throws on bad input.

- **Scholar** `Models.createVillager('scholar')` (role guard accepts it; `MDL_NPC_LOOK.scholar`): long dark-blue robe (lathe, 18
  emissive hem runes), hood in robe colour, long white sage beard (`MDL_npcHead` beard type 3, new 6th param `HOOD`), white hair
  (`hairTex: 'furWhite'`, the default 'hair' texture is orange), bell sleeves with glowing cuff rings, belt + pouch + book with a
  glowing rune, rune staff in the left hand with a pulsing gem sprite. Radius 0.45, same `update(dt, { talk, … })` as the others.
  New optional look fields: `hairTex`, `tunicBoost`. ≈ 15 draw calls.
- **Portal** `Models.createRunePortal()` → `{ group, size {x:5.0, y:5.6, z:6.0}, solids, blockers (4, tag 'portal'), anchors {top,
  centre, center, front}, update(dt, t, { near, open }), surfaceMaterial, runeMaterials }`. 16-gon 3-step dais (0.25 m, r 3 m),
  granite pillars at x ±2.05 with blue runes, 18 voussoirs with violet / blue keystone runes front + back, crown, inner glyph rim,
  rubble. Sealed surface = ShaderMaterial disc (canvas RGB channel texture, rotating spiral, fog-aware), 3 rune-chain bands + hex
  seal (hidden while `open`), floating runes (one billboarded quad mesh, 12 runes), additive ground decal + halo sprite. `near`
  livens the swirl / glow, `open` brightens and speeds it up. One invisible `shadowProxy` casts the shadow. ≈ 11 draw calls.
  `solids` exactly as the contract. `size.z` 6.0 = the dais diameter.
- **Nameplate** `Models.createNameplate(title, name)` → `{ sprite, setOpacity(a), dispose() }`: 2.2 × 0.55 m canvas sprite, gold
  serif title, small light name, thin gold rule; depthWrite false, renderOrder 8, fog off. Caller positions the sprite.
- **Rune staffs** `Models.createRuneStaff('rune_staff_wood' | 'rune_staff_iron')` → `{ group, gemMaterial, glowMaterial, itemId,
  gems, mid, length, setGlow(k) }`. Wood: ash shaft, 3 prongs, bronze cap, 1 gem; iron: dark wood, iron bands, 4 claws, 2 gems.
  Gem colour from `RUNE_STAFFS[id].color` if present. Grip at the origin, staff along +Y (≈ 1.15 m).
  `MDL_makeHeldItem` knows both ids (`MDL_ITEM_TOOL` null, `userData.hold = 'staff'`, `MDL_HOLD.staff`); unknown items with
  `type 'staff'` → wood look.
- **Viking**: `setStaff(itemId | null)` — staff diagonally on the back (spine pivot, offset follows the body armour), built once per
  id and toggled; gem pulses. `castGlow(colorHex, secs)` — glow / spark / rune sprites at the right hand, fading; the back staff's
  gem flares too. `play('cast', d)` — `MDL_ACT_DUR.cast = 0.55`, `Models.actionImpact.cast = 0.3`: wind-up to 15 %, thrust forward
  palm-out with a slight lean by 30 %, hold, ease back.
- **Spirit look** `Models.spiritLook(creatureModel, colorHex = 0x9fffe0)` → `{ update(dt, t, { speed, running }), dispose() }`:
  translucent (0.6) ghost materials with fresnel rim (onBeforeCompile), cached per species + colour, glowing eyes, aura,
  paw smoke and wisps; shadows off. Same hex again → same handle; invalid model → frozen no-op handle. `dispose()` restores every
  material / shadow flag. (Reuses the v4 elemental-look machinery.)
- **Raven** `Models.createRaven()` → `{ group, update(dt, t, { flap = 1, dive = 0 }), wingspan: 0.9 }`: dark violet-black feathers,
  glowing blue-white eyes, violet additive wing trail (crossed quads), aura sprite. `flap` scales the wing-beat, `dive` folds the
  wings and stretches the trail. Model-only: the caller positions and orients the group (+Z = forward). 8 draw calls each.
- **Ice armour** `Models.iceArmorLook(vikingModel)` → `{ setActive(on), update(dt, t), dispose(), active }`: ice-blue tinted
  material clones (WeakMap cache; Basic / Sprite / Shader / `userData.mdlKeep` materials untouched), emissive crystal pauldrons,
  bracers and crown on the rig pivots, aura + 8 sparkles + 4 frost-mist sprites. Parts / sprites are built at the first
  activation; later toggles allocate nothing. Fade in / out; the tint is restored at the end of the fade-out (and re-applied every
  0.25 s while active, for gear changed meanwhile). Same model → same handle; invalid → frozen no-op.
  **Self-driving fallback**: when nobody calls `update()` (65-magic stops calling it once the avatar ends), the aura sprite's
  onBeforeRender steps the look with the real frame time, so the fade-out + material restore always completes.

Verified in-game (scratch scenario, deleted): portal / scholar / nameplate / staff / cast / spirit wolves / ravens / ice armour by
day and night; ice on → off restores all materials (0 left tinted); spirit dispose leaves no ghost materials; no console output
from 30-models.

Deviations: portal `size.z` 6.0 and extra anchors `center` / `front`, extra fields `surfaceMaterial` / `runeMaterials` (fix pass: → `runeGlow`); staff handle
extras (`glowMaterial`, `itemId`, `gems`, `mid`, `length`, `setGlow`); `nameplate.dispose()`; raven `wingspan`; ice `active` getter;
look factories return frozen no-op handles instead of null; `MDL_npcHead` gained a `HOOD` colour param.

### v5 fix pass — village draw-call diet (§19.6 / §22.19 budget)
Measured with g11 (whole outpost in view, shadow pass incl.): the village cost 195 calls (v4 build: 165, budget 140 + 12); portal +
scholar + nameplate alone 30. Now **146** in total and **11** for the v5 objects (portal 5, scholar 5, nameplate 1). How:
- `MDL_geoEntry(key, build, ox, oy, oz)` = the cached merged part (MDL_mesh builds on it).
- `MDL_collapse(parts, { keep, alias, flatInto, glow, skin })` folds the material groups of one or more parts into *families*:
  materials whose base texture is in `keep` share ONE vertex-coloured Lambert with that texture (tint → vertex colour; `alias`
  shows one texture through another with the tone preserved, e.g. rock → stone); everything else becomes ONE untextured
  vertex-coloured Lambert (colour × average texel of its texture, `MDL_texAvg`, read once per texture), or joins `flatInto`'s
  family. Emissive materials glow through the per-vertex attribute `mdlGlow` (rgb, a = pulse class 0 static / 1..3 → uniform
  `mdlK.xyz`, `MDL_glowCompile` via onBeforeCompile on the Lambert). `MDL_glowMat(fam, k)` builds the family material.
- **Villagers** (all five roles): the five rigid parts are ONE `SkinnedMesh` (bones = the old pivots body / spine / neck / shR /
  elR, weight 1, bind pose = rest pose) — `update()` is unchanged. Families: scholar cloth + skin + details (beard, staff, belt, book
  and the rune glow, pulse = `mdlK.x`); the others cloth + skin + hair / fur + details. Geometry + materials cached per role
  (`'npc:<role>:skinned'`), bounding sphere padded 0.6 m (no per-frame recompute). Still one shadow proxy per villager.
- **Portal**: stone ring + all glowing runes + the rune chains are ONE skinned mesh (bone 0 stone, bone 1 the chains, pivot at the
  ring centre; opening scales that bone, hiding = scale ≈ 0). Rune glow intensities live in `portal.runeGlow` (Vector3: x violet,
  y blue, z chains) — **replaces `runeMaterials`**. Floating runes + ground rune circle + halo are ONE quad mesh on a shared atlas
  (`MDL_portalFxAtlas`, 512²) with a small premultiplied ShaderMaterial (custom blend ONE / ONE_MINUS_SRC_ALPHA): the rune glyphs
  cover what lies behind them (violet / blue, never white arrows against the day sky), circle + halo stay additive.
- Floating runes alternate violet / blue and orbit closer to the ring (y radius 2.42, z ±0.5).
Not touched: the altar (32 calls, v4) — a further ≈ 20 could be saved there the same way if the budget gets tight again.

## v6 – EARLY: beast builder interface for `src/32-beasts.js` (mod-beasts) — orchestrator amendment to §23.13

`Models.createCreature(species)` dispatches **before** the deer fallback: `MDL_SPECIES[species]` (own builders: deer, boar, wolf,
horse, bear, mammoth) → else `MDL_BEASTS[species]` (if `typeof MDL_BEASTS !== 'undefined'`) → else deer. `32-beasts.js` is concatenated
after `30-models.js`, so `MDL_BEASTS` is resolved lazily at call time (never at load). Two entry forms are accepted:

### Form A — species descriptor (recommended for elk, sabretooth, panther, griffin, iceboar)
An object shaped exactly like an `MDL_SPECIES` entry; it runs through the shared `MDL_makeCreature` machinery (gait, breathing,
lie-down on KO/death, attack/hurt/eat/stomp poses, saddle, armour, leap/charge/glide/smash poses). Fields:
- `id` (= the species key), `cy` (body pivot height ≈ back/belly centre), `halfW` (lying-down half width), `hz` (half body length used
  when rearing), `seat: [x, y, z]` (MODEL space, rider hip position; the seat is parented to the `body` pivot),
- gait numbers `strideW, strideR, swingW, swingR, liftW, liftR, bobW, bobR, pitchR`, head/tail numbers `neckRun, neckLie, neckLieY,
  headLie, look, tailRate, tailSway, tailRun, tailLie, breath`, attack `attack` ('bite' | 'gore' | 'butt' | 'rear' | 'swipe' | anything
  else = tusk sweep), `atkDur, lunge, eatNeck, eatHead, rear` — copy the nearest existing species (wolf for cats, horse/deer for elk,
  boar for iceboar) and tune,
- `ride: [abduct, thigh, knee, kneeZ]` (optional) — Viking rider leg pose (see `MDL_RIDE`: horse `[0.5, -1.0, 1.2, -0.3]`, bear
  `[0.8, -1.12, 1.25, -0.5]`, wolf `[0.46, -1.3, 2.0, -0.36]`); 30-models has defaults for the five rideables, the descriptor wins,
- `leap: { crouch, stretch }` (optional, default 1/1: pose strength of `play('leap')`), `wings: true` (griffin: glide state used),
- `build(rig) -> J` — `rig` = `new MDL_Rig('cr:' + id, group)` with pivots `tilt` and `body` already created (body at (0, cy, 0)).
  Use `rig.pivot(name, parent, x, y, z)` / `rig.part(pivot, key, build, castShadow = true)` (MODEL-space authoring, cached geometry
  key `'cr:<id>:<key>'` — the `cr:` prefix is what `elementalLook` / `spiritLook` / `tintCreature` convert) and `MDL_quadLegs(rig, 'fl'|
  'hl', o, front, J.legs)` for legs. Required pivot names: `body`, `neck`, `head` (eyes / glow anchors hang on `head`), `tail`.
  `J = { torso, neck, head, tail, legs: [], jaw?, tail2?, ears?, trunk?,`
  - `legs` may have **any length** (griffin: 4 = 2 feathered fore-legs + 2 lion hind-legs; 0 is fine). Entries from MDL_quadLegs
    (`{ hip, knee, front, side, x, len }`); gait offsets cycle by index (0 FL, 1 FR, 2 HL, 3 HR pattern repeats).
  - `buildSaddle(parts, banners)` — called lazily on the first `setSaddle(true)`; push every created Object3D into `parts` (they
    are toggled visible). Build saddle meshes with **non-`cr:` keys** (e.g. `MDL_mesh('saddle:elk', b => …, false, ox, oy, oz)` added
    to a pivot, or `MDL_saddlePart(rig, pivot, key, build)` = the same with castShadow false) so elemental looks keep their leather.
    Helper `MDL_saddleBuild(b, o)` builds a generic Nordic saddle (blanket, seat, cantle/pommel, girth, stirrups) — see below.
  - `buildArmor(parts, itemId)` — lazily on the first `setArmor(id)` for that id; same rules as the saddle (non-`cr:` keys, e.g.
    `MDL_armorPart(rig, pivot, key, build)`; use `MDL_gearMat(tier, kind)` for tier materials). Only griffin needs it among the beasts.
  - `animate(J, t, dt, o)` — optional per-frame hook after the legs: `o` is ONE reused object `{ speed, move, runW, lie, up, phase,
    air, glide, charge, act, actU, dead, down }` (`lie` 0..1 eased lying weight, `up` = 1 − lie, `air` 0..1 airborne weight, `glide`
    0..1 wing-spread weight, `charge` 0..1 head-down weight, `act` current one-shot name or null, `actU` its progress 0..1). Animate
    wings / manes / tail segments here; never allocate.
  `}`.
- Optional elemental hooks on the entry: `elemClass(elem, part, material) -> class | null | undefined` (undefined → the generic
  fallback: `MDL_variant` base name fur/furGrey/furDark/furWhite/hide → `'coat'`, bone → `'tusk'`, eye → `'eye'`); `dress: { <elem>(look) }`
  — the beast + element dressing (called instead of the generic glow; `look` is the `MDL_ElemLook` instance: `look.spr(mat, pivot,
  x, y, z, size, kind, phase, extra)` sprite at a MODEL-space point, `look.mat(fxTexName, hex, opacity, normalBlend)` per-instance sprite
  material ('glow' | 'spark' | 'flame' | 'smoke' | 'bolt' | 'rune' | 'leaf'), `look.extra(key, pivot, build)` extra cached mesh (use key
  `'elem:<elem>:<species>:<part>'`), `look.pivot(name)`, `look.abs` rest positions; `MDL_elemOwnMat(elem, cls)` glowing materials:
  classes `rune` for all six elements, `crystal` (frost), `vein` (nature/rune). Sprite kinds 1–12 as in v4, + 13 leaf/firefly drift,
  14 floating rune orbit.)

### Form B — full factory function (troll)
`MDL_BEASTS.troll = function (species) { … return handle; }` must return `{ group, species, radius, height, seat, setSaddle, setArmor,
play, update }` (the `Models.createCreature` handle; `seat` may be an Object3D that nobody uses; `setSaddle`/`setArmor` no-ops).
Set `group.userData.mdlSpecies = species` and `group.userData.mdlAbs = rig.abs` and build parts through `new MDL_Rig('cr:' + species, group)`
so elemental / spirit looks work (they find pivots by name: `head`, `body`, `neck`, …). A function entry may carry the same `dress` /
`elemClass` properties (`MDL_BEASTS.troll.dress = { rune(look) { … } }`). `radius` / `height` from `CREATURE_DEFS[species]`.

### Handle contract (both forms; what 50-creatures calls)
- `play(action, duration)`: `'attack' | 'hurt' | 'stomp' | 'eat' | 'leap' | 'charge' | 'glide' | 'smash'` (unknown → ignored).
  Defaults: leap 0.9 s (crouch 0–25 %, stretch/airborne 25–75 %, land), charge 1.0 s (head down), glide 1.2 s (wings out), smash
  1.1 s (troll: both arms overhead, slam at 55 %; quadrupeds: rear + stomp).
- `update(dt, { speed, running, unconscious, dead, tamed, air, glide, charge })` — `air` (number > 0 or true = airborne: legs tucked
  forward/back), `glide` (0..1 or bool: wings spread, legs trailing), `charge` (bool/0..1: head lowered, longer stride).
- `setSaddle(bool)`, `setArmor(itemId | null)` (lazy build per id, then visibility; unknown id → hidden), `seat`, `radius`, `height`.
- `Models.actionImpact` += `leap: 0.75` (landing), `smash: 0.55`.

## v6 – Gear, mount armour, beasts dispatch, nature/rune looks, loot bag (CONTRACT §23.13)

### Viking gear (`setEquipment`)
- `setEquipment({ hand, head, body, legs, feet, cloak, shield, talisman, up })`. `up` is `{ <slot>: 0..5 }`, and any missing field means
  0. Every field is optional: unknown or missing ids fall back to the tier default (an unknown shield id shows the wood shield). A v1–v5
  call with only `{ hand, head, body }` still works.
- `Models.gearLook(slot, itemId) -> { shape, tier } | null` (legend pieces: `tier 'legend'`). The tier comes from
  `ITEMS[id].gearTier` (if that module provides it), then `MDL_TIER_OF[id]`, then a tier word in the id (leather / fur / bronze /
  iron / steel / rune / wood). The shape comes from `MDL_SHAPE_BY_TIER[slot][tier]`, with `MDL_LEGEND[id]` winning; talisman ids go
  through `MDL_TALI_ID` (ring → null = no pendant).
- Shapes: see §23.13. Each piece is built once per (shape, tier) as `'vkg:<slot>:<shape>:<sub>:<tier>'`.
  - The piece is collapsed with `MDL_collapse` into ≤ 2 vertex-coloured families: a textured main family plus one untextured
    detail/trim family, both carrying the `mdlGlow` attribute.
  - Trim vertices are glow class 1 (×`mdlK.x`). Rune and legend lines are class 2 (×`mdlK.y`).
  - The family material is a `MeshStandardMaterial` (roughness 0.46, metalness 0.34) for metal tiers and a Lambert otherwise. Both use
    `MDL_glowCompile`.
- Upgrade glow uses three shared uniform sets `MDL_UPK[0..2]` (level 0 / +4 / +5). A level change is only a material swap, with no
  rebuild. If `iceArmorLook` is active, the swap goes to `userData.mdlPreIce`. `MDL_iceMat` keeps `onBeforeCompile` and `mdlK`, so
  the trim still glows under ice.
- Other equipment rules:
  - A worn helm hides `hairTop`.
  - A worn cloak hides the fur armour's own cape (`mdlTag 'furCape'`).
  - The talisman z depends on the body shape (`MDL_BODY_FRONT`).
  - `placeStaff` reads `MDL_BODY_BACK` / `MDL_CLOAK_BACK`.
- Riding: `play('shoot')` mixes the hip yaw with `(1 − wRide)`, so the legs keep the `MDL_RIDE` pose and only the upper body aims.
  `MDL_ridePose(riding)` takes the beast descriptor's `.ride` first, then `MDL_RIDE`. Defaults were added for elk, sabretooth,
  panther, griffin and iceboar.
- Shadow diet: the base body's small trims moved into non-casting meshes on the same pivots. These are the eyes and beard beads
  (`vk:headTrim`), the arm rings (`vk:uarmRing`) and the shin wraps (`vk:wraps`). The main draws stay the same and the shadow pass
  needs 6 fewer draws.
  - Helms, shields, leg/feet overlays and the talisman do not cast.
  - The body piece (it is the torso), the cloak and the fur cape do cast.
- Measured with the full steel set (steel helm/armour/legs/boots, rune cloak, steel shield, rune amulet) plus `iron_sword`:
  **47 main draws, 22 shadow-pass draws** (13 casters). The budget is 56 / 24. The v5 build with iron armour, helmet and sword was
  40 / 32.
- `Models.createGearWarmup()` returns a Group of 8 tiny meshes, one per gear family program (Standard/Lambert × single/double × map/no
  map). Add it to the scene for one rendered frame during the loading warm-up, then remove it. It costs 8 draws while attached.

### Held items
`bronze_pick`, `steel_pick` (stone/iron pick copies with bronze / steel heads).

### Creatures
- Dispatch order: `MDL_SPECIES[sp]` → `MDL_BEASTS[sp]` (32-beasts, descriptor or factory, guarded by `typeof`) → deer.
  - A beast build that throws is caught. The deer is used instead and the error message is stored in `Models.beastErrors[species]`
    (silent; it was empty in every run).
  - Factory handles are completed by `MDL_fixHandle` (missing `setSaddle` / `setArmor` / `play` / `update` become no-ops).
- The generic creature now supports:
  - any leg count
  - `update` flags `air` / `glide` / `charge`
  - one-shots `leap` (0.9 s), `charge` (1.0 s), `glide` (1.2 s), `smash` (1.1 s)
  - `setArmor(itemId | null)`
  
  `Models.actionImpact.leap = 0.75`, `.smash = 0.55`.
- Mount armour. Parts are keyed `arm:<species>:<part>` (outside `cr:`), `castShadow false`, and `MDL_elemClass` skips them:
  - horse `horse_armor`: mail flank drape, peytral, crupper, crinet lames on the neck, chanfron. Iron.
  - bear `bear_armor`: rune plates (pauldrons, haunches, hump, chest, brow) with emissive runes (`mdlKeep`, so elemental looks never
    convert them).
  - mammoth `mammoth_armor`: steel mail curtains, shoulder plates with spikes, forehead plate, trunk guard, tusk caps and bands.
  - griffin `griffin_armor`: built by 32-beasts `buildArmor`.
  - Unknown ids stay hidden.
- Measured draws (saddle on → plus armour; the shadow casters do not change with armour):

  | species | saddle on | + armour | added by armour |
  |---|---|---|---|
  | horse | 28 | 36 | +8 |
  | bear | 31 | 36 | +5 |
  | mammoth | 52 | 59 | +7 |
  | griffin | 37 | 42 | +5 |

  The mammoth saddle's +19 is unchanged since v3.
- `CRT_ALPHA[*].eye` for the six new species: 50-creatures already carries the values that 32-beasts reports (eye centre − head
  pivot). 30-models adds nothing here.

### Elemental looks
- `nature` (moss-green emissive veins and coat sheen, 4 fireflies and 3 leaves drifting as sprite kinds 13/15, soft green halo).
- `rune` (golden emissive rune lines, 4 orbiting rune sprites of kind 14, gold halo).
- Generic classes: `MDL_ELEM_GENERIC` maps the `MDL_variant` base name to a class (fur/hide → `coat`, bone → `tusk`, eye → `eye`).
  Every element now has `coat` / `tusk` / `vein` entries.
- `MDL_elemClass` order: `mdlKeep` is skipped, then the beast `elemClass` hook, then the species tables, then the generic fallback.
  Pairs without a dedicated dressing use the generic look plus `_ambient` (element-typed sprites).
- Measured generic cost: nature +9, rune +6 draws (fire +9 as before). The elk + nature and troll + rune dressings are mod-beasts'
  `dress` hooks.

### Loot bag
`Models.createLootBag() -> { group, mesh, glowMaterial, setGlow(hex), update(dt, t, { near }), dispose() }`.
- A leather sack about 0.45 m tall with a tied neck, rope and bronze clasp, collapsed to 1 family mesh plus 1 additive glow sprite.
  That is **2 draws**, with no shadow.
- `update` bobs the inner group 0–4 cm over 2.4 s and pulses the glow, which is brighter while `near`.
- `dispose()` frees only per-instance materials. The geometry is cached and shared.

### Deviations (please record in §23.23)
1. Beast dispatch: `src/32-beasts.js` (mod-beasts) owns `MDL_BEASTS = { <species>: descriptor | factory }`, and 30-models dispatches
   to it (orchestrator amendment). The builder interface is in the "v6 – EARLY" section above.
2. Gear tiers are not a pure placeholder-material swap on one shape geometry. Each (shape, tier) is built once and collapsed into
   ≤ 2 vertex-coloured families, because tier-specific trims and rivets differ per tier.
   - The upgrade level is still a material swap only.
   - Families are Lambert, or Standard for metal tiers, with vertex colours and the `mdlGlow` attribute.
3. Viking base body: the eye/bead, arm-ring and shin-wrap trims are separate non-casting meshes (same main draw count), to meet the
   24-shadow-draw budget.
4. `Models.createGearWarmup()` is new. It is optional and compiles the gear programs up front.
5. Nature/rune sprite counts are kept small (≤ 8 per look) for the draw budget.

## v6 fix pass
- Walkürenumhang (`cloak.valkyrie`): flat family (`f: { keep: [] }`) with `MDL_valkMat(hex, emissive)` — white sheet / feathers with a soft
  self-light (glow class 0); lighter, broader feather tips. Before it read as a grey see-through mesh (cloth weave texture, shaded side).

## v6 final fix
- Leather body: the alternate skirt panels (`MDL_tassets`) use `MDL_variant('leather', 0xc89f78)` (same leather family) instead of
  `leatherDark`, which the family collapse turned into two near-black holes beside the buckle.
- Walkürenumhang: `MDL_valkMat` drops the cloth map (the flat-family collapse multiplied white by the cloth texture average → grey);
  sheet 0xf6f4ee, rounder 7-sided feathers with pale silver tips (no dark spikes) in rows that stay inside the cloak outline and end
  at the hem (hem width 0.86 instead of 1.0). Same families / draw count.
