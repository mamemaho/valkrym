# 32-beasts.js — notes (mod-beasts)

New fragment, built between 30-models and 40-player. Top-level names: `MDL_BEASTS` (mandated by §23.13) + `BST_*` only.
No lights, no per-frame allocations (all scratch vectors / tables are module-level); the module has no player-facing strings. Everything is resolved lazily by 30-models (`MDL_beastDef`), so a broken
species only drops into `Models.beastErrors` (MDL_BEAST_ERR) — it never throws into the game.

## v6 – The six §23.13 beasts

### Interface used (see notes/30-models.js.md „v6 – EARLY: beast builder interface“)

`MDL_BEASTS = { elk, sabretooth, panther, griffin, iceboar, troll }`

- **Form A – descriptors** (`BST_ELK`, `BST_SAB`, `BST_PAN`, `BST_GRF`, `BST_ICB`), run through `MDL_creatureFrom(S, key)`:
  scalar gait/pose numbers + `seat` (model space) + `ride [abduct, thigh, knee, kneeZ]` + optional `leap {crouch, stretch}`,
  `wings: true` (griffin), `build(rig) → J { torso, neck, head, tail, tail2?, jaw?, legs[], buildSaddle, buildArmor }`,
  optional `animate(J, t, dt, o)` (griffin wings), `elemClass(elem, part, material)` and `.dress = { <elem>(look) }`.
- **Form B – factory** (`BST_makeTroll`, the biped): returns `{ group, species, radius, height, seat, setSaddle, setArmor, play,
  update }`; `group.userData.mdlSpecies / mdlAbs` set; all parts through `MDL_Rig('cr:troll', group)` so elemental / spirit /
  tint looks convert them. `setSaddle` / `setArmor` are `MDL_NOOP` (never ridden, no barding). `.dress` / `.elemClass` are
  properties of the factory function.
- Saddles and armour use non-`cr:` cache keys (`bst:<species>:saddle|collar|bridle|armor|gorget`, via `BST_xpart`) so the
  elemental conversion leaves the tack alone (like the horse saddle).

### Models

| Species | Look | Pivots / extras |
|---|---|---|
| Urzeit-Elch (`elk`) | 2.2 m at the withers, shaggy dark mane (cones), bell / dewlap, huge cupped palmate antlers (beam + brow tine + 6-tine palm sheet, own emissive-floored bone material so the inner palm never renders black) | standard quadruped + jaw-less head |
| Säbelzahntiger (`sabretooth`) | heavy tawny cat, painted DoubleSide stripes over back/flanks/legs, tucked cream belly, 2 long sabre fangs, bob-tail | jaw pivot |
| Schatten-Panther (`panther`) | sleek, long, low; near-black blue-violet coat with faint rosette rings (visible only in grazing light), long two-piece tail, eyes with a subtle green-gold emissive eyeshine | tail + tail2 |
| Frost-Greif (`griffin`) | white eagle fore-body (feather scales, hackles, ear tufts, golden beak), lion hind-body + tufted tail, talon fore-legs (feathered), lion paws behind | wings: `wingL/R` (raise) → `wingLs/Rs` (YXZ unfold) → `wingLo/Ro` (YXZ hand sweep); authored folded so `CRT_bodyExtents` stays sane |
| Gepanzerter Eis-Keiler (`iceboar`) | massive boar, shingled horn plates on the flanks, ice shards on shoulders / rump (saddle area left free), bristle mane, ice collar, horn brow crest, 4 curved tusks | standard |
| Nordischer Fels-Troll (`troll`) | 3.4 m hunched biped, stone skin (lightened `stone` variant), rock outcrops + moss on shoulders/back/head, mossy beard, long ears, huge arms and fists, loin cloth, tree-trunk club in the right fist dragging just above the ground | tilt → body → spine → neck → head (pivot scaled ×1.28) → jaw; armL/R → elL/R; hipL/R → knL/R |

### Animations

- Quadrupeds: walk / run / idle / eat / attack (elk `butt`, sabretooth + panther + griffin `bite`, iceboar `gore`) / hurt /
  lie (dead / KO) / rider pose from 30-models' generic rig; **leap** (crouch + stretch from `leap`), **charge** (`o.charge`: head
  lowered, longer stride) from the 30-models machinery with the per-species numbers.
- Griffin `animate`: folded at rest; half-open while running, `air` → slow beats, **glide** (`st.glide`) → fully spread,
  soaring sway, legs tucked; attack / hurt / leap mantle the wings; wings droop when lying.
- Troll (own `update`): biped gait with arm swing (club arm swings less), breathing torso, idle head look-around;
  `attack` = overhead club blow, `stomp` → **smash** (both fists overhead, slam at 55 %, knee flex), `hurt`, `eat`,
  `charge` (lean + head down; also from `st.charge`); dead / KO falls onto its back (tilt pivot). `leap` / `glide` are ignored.
- Verified for every species: attack, leap, charge, smash, run, dead (300 steps), glide+air — no console errors, empty
  `Models.beastErrors`.

### Saddles / mount armour

- Rideables (elk, sabretooth, panther, griffin, iceboar): `BST_saddle` (blanket + pelt + seat + girths that follow the torso
  profile + stirrups), plus collar / bridle per species; griffin additionally a flight harness (chest strap, crupper, grab handles).
  `seat` anchors: elk [0, 2.2, −0.14], sabretooth [0, 1.39, −0.14], panther [0, 1.1, −0.1], griffin [0, 1.7, −0.24],
  iceboar [0, 1.56, −0.16] (troll: an anchor on the spine at ≈ y 3.0, z −0.3 — unused).
- `griffin_armor` (Greifen-Brustplatte): curved steel breastplate on the chest with silver rims, centre keel and studs,
  shoulder guards, leather straps, plus a 3-lame steel gorget with a silver rim on the throat (neck pivot). Other ids → nothing.

### Draw calls (measured in the real game build: meshes × material groups, main pass)

| Species | base | budget | shadow casters | + saddle | elemental form |
|---|---|---|---|---|---|
| elk | 20 | 26 | 7 | 28 (+8) | 24 |
| sabretooth | 22 | 24 | 7 | 29 (+7) | 23 |
| panther | 19 | 22 | 8 | 26 (+7) | 20 |
| griffin | 29 | 30 | 8 | 37 (+8); + armour 42 (+5) | 30 |
| iceboar | 22 | 24 | 7 | 30 (+8) | 24 |
| troll | 24 | 28 | 8 | — | 28 |

Elemental forms are kept inside the base budget as well (sprites not counted). Shadow casters ≤ 8 everywhere
(torso, upper legs / thighs, inner wing segments; heads, tails, lower legs, tack and fx don't cast).

### Elemental dressings (§23.13)

`MDL_ELEM_LOOK` classes are used through `elemClass` (coat / dark / belly / stripe / eye / tusk / hoof …) — `undefined` falls back
to 30-models' generic class, `null` keeps the base material. Each `.dress[elem](look)` adds ≤ 4 extra meshes (one material
each) plus sprites:

- Waldgeist-Elch (nature): mossy coat, glowing green vines and leaf-buds on the antlers, flank veins, mushrooms + ferns,
  glowing eyes, leaf aura, fireflies (kind 13), drifting leaves (kind 15).
- Flammen-Säbelzahn (fire): charred coat, glowing ember stripes, flames along the back, fire runes, ember eyes, sparks.
- Nachtschatten-Panther (shadow): violet shadow coat, glowing runes, smoke trails, wisps, violet eyes.
- Sturm-Greif (thunder): storm-grey plumage, Tiwaz rune on the breast, lightning brands on the haunches, crackling bolts at
  the wing tips (sprites on the wing pivots), electric eyes, sparks.
- Gletscher-Keiler (frost): frost runes on the flanks, crystal spikes along the spine, icy breath, cold mist at the hooves,
  sparkles.
- Runen-Titan (rune): golden runes and cracks carved into the torso, rune bands + runes on the forearms, a rune crown on the
  brow, glowing eyes, orbiting runes (rune1/4/7 sprites, kind 14).

### CRT_ALPHA eye values (eye centre − 'head' pivot, model units; [x, y, z, r])

| Species | eye |
|---|---|
| elk | [0.15, 0.09, 0.13, 0.026] |
| sabretooth | [0.095, 0.06, 0.2, 0.026] |
| panther | [0.058, 0.055, 0.165, 0.019] |
| griffin | [0.115, 0.09, 0.15, 0.032] |
| iceboar | [0.19, 0.04, 0.24, 0.022] |
| troll | [0.11, 0.08, 0.35, 0.034] |

These match what 50-creatures already has in `CRT_ALPHA`. The troll's 'head' **pivot** is scaled ×1.28 (bigger skull), so the
alpha eye balls that 50-creatures adds to `getObjectByName('head')` scale with it — the unscaled value above stays correct.

### Deviations

- Panther: the contract's eye rule (no glow on ordinary animals) vs. the task's „glowing eyes“ — the panther has a subtle
  emissive eyeshine (0x7a9a14 × 0.9), no sprite; the strong glow only comes with the alpha / shadow form.
- Troll `setSaddle` / `setArmor` are no-ops and `play('leap' | 'glide')` is ignored (never ridden, never leaps).
- The griffin's saddle sits between the folded wings, so it's mostly hidden in side view while the wings are folded
  (visible from above and while gliding).
- The eye table is in this file instead of notes/30-models.js.md „v6“ (§23.13 names the models owner; this module owns the beasts).

### Verification

- `node tools/check.mjs src/32-beasts.js` OK; harness renders (side / front / back / top / night / elemental) of all six species,
  every action and all 36 species × element combinations without console errors and with an empty `Models.beastErrors`.
- Private build OK. In-game scratch scenario (`tests/gameplay/gscratch_beasts.js`, deleted afterwards): row of all six, day /
  night, side / front, elemental forms, saddles + griffin armour, griffin glide + troll smash; everything stands on the ground
  (min y = 0), all budgets met, all elemental looks built.
- The latest griffin-armour placement (breastplate / gorget orientation fix) and the troll head-pivot scaling were verified
  numerically and in error-free runs, but not visually re-inspected.

## v6 fix pass
- Iceboar horn plates: smaller staggered scales (0.17 / 0.14) with gaps, colour 0xa9b4bd; frost form maps `M.horn` → 'ice' (was 'claw' = black).
