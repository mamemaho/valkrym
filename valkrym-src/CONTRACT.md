# VALKRYM — Architecture Contract (v1)

VALKRYM is an original dark Nordic 3D third-person Viking survival-crafting RPG (genre: survival/taming/building).
It ships as ONE file: `/home/user/index.html`. Source fragments live in `/home/user/valkrym-src/src/` and are
concatenated by `node /home/user/valkrym-src/build.mjs` into ONE `<script type="module">`.
**All JS fragments share one module scope.** No external assets of any kind (no images, models, audio, fonts):
everything is procedural (Three.js geometry, canvas textures, inline SVG, Web Audio synthesis).

All in-game text is **German**. Code/comments in English.

---------------------------------------------------------------------------------------------------

## 0. Hard rules (every fragment)

1. **No `import` / `export` statements.** `THREE` (three@0.170.0 namespace) is a module-level binding provided by the
   template header. No three/addons are used.
2. **Top-level names.** A fragment may declare ONLY the top-level names listed for it in §2, plus private helpers
   whose names start with its TAG (e.g. `WLD_fbm`, `UI_el`). Everything else lives inside classes/functions.
   A duplicate top-level identifier breaks the whole game.
3. **Cross-module access goes through `G`** (see §3) and the shared names of `00-core.js` / `05-icons.js` / `30-models.js`.
   Constructors must NOT touch other systems or the scene (they may not exist yet). All cross-system work,
   scene-graph creation and DOM lookup happen in `init()` or later.
4. **Lights are created once in `init()` and never added/removed afterwards** (changing the light count recompiles
   every shader → frame hitch). Unused lights get `intensity = 0`. Light budget: world = 1 HemisphereLight +
   1 sun DirectionalLight (shadow) + 1 moon DirectionalLight (no shadow); building = pool of 6 PointLights
   (fires/torch stands, no shadows); player = 1 PointLight (hand torch). Nobody else creates lights.
   Glowing things (runes, embers, eyes) use emissive / `MeshBasicMaterial`.
5. **Performance.** Target 60 fps on a mid-range laptop. Share geometries and materials (`Mats`, §4.6). Use
   `InstancedMesh` for mass vegetation. Never allocate `Vector3`/geometry/material per frame in hot paths
   (keep scratch objects). Distance-cull updates (AI/animation beyond ~150 m at reduced rate, hidden beyond fog).
   Dispose/remove what you destroy.
6. **Never require pointer lock.** Pointer lock can be refused (and is unavailable in headless tests). The game must
   be fully functional through `G` APIs without it.
7. **Robustness.** Guard against NaN (zero-length normalize, dt=0). All `update(dt)` get dt in seconds, clamped to
   ≤ 0.05 by the loop. Everything that is saved must survive `JSON.stringify` → `JSON.parse`.
   `deserialize(data)` must tolerate missing fields (older/partial saves) and must first clear the system's own
   dynamic state (it can be called mid-game from the pause menu "Laden").
8. Never write the literal character sequence `</script` inside JS or HTML fragments.
9. Model convention: every model's local **forward is +Z**, up is +Y, feet/ground contact at y = 0.
   Yaw: `group.rotation.y = yaw`, forward vector = `(sin(yaw), 0, cos(yaw))`.
   World: X = east, Z = south, **north = −Z**. Sea level `WATER_LEVEL = 0`. Units = metres.
10. Visual quality matters as much as function: detailed procedural low-poly models built from many parts,
    dark Nordic mood, consistent palette. But correctness first: no runtime errors, no console warnings.

---------------------------------------------------------------------------------------------------

## 1. Build layout

```
index.html
  <style> src/ui.css </style>
  importmap: three -> https://unpkg.com/three@0.170.0/build/three.module.js ; three/addons/ -> .../examples/jsm/
  <div id="game"></div>            (renderer canvas is appended here by GameLoop)
  src/ui.html                      (start screen, HUD, menus)
  <script type="module">
     header (template): `let THREE = await import('three')` with jsDelivr fallback
     src/*.js in lexical order
  </script>
```

Tools (run from anywhere):
- `node /home/user/valkrym-src/build.mjs` — builds `/home/user/index.html` + `build/bundle.mjs`, runs a syntax check
  (catches duplicate top-level identifiers) and prints errors.
- `node /home/user/valkrym-src/tools/check.mjs src/40-player.js` — syntax-check one fragment.
- `node /home/user/valkrym-src/tools/harness.cjs --files 00-core.js,30-models.js --script /abs/test.js --shot /abs/out.png [--wait 1500] [--w 1280 --h 720]`
  — isolated visual/unit harness: concatenates the listed fragments + your test script into a temp page with THREE,
  runs it in headless Chromium (WebGL works via SwiftShader), prints console output/errors, saves a screenshot.
  Your test script is plain module-scope code appended after the fragments (it can use `THREE`, `G`, etc.), should
  create its own renderer/scene if needed, and may set `window.__result = {...}` (printed as JSON).
  Use the Read tool on the PNG to actually look at what you built.
- `node /home/user/valkrym-src/tools/smoke.cjs [--seconds 4] [--shot /abs/out.png] [--eval /abs/scenario.js] [--continue]`
  — full-game test on the built index.html: loads, clicks start, runs, reports console errors/warnings/page errors.
  `--eval` runs the file's content as the body of an async function inside the page after start
  (use `const G = window.VALKRYM;` and `return {...}` for a JSON result).
- The CDN is not reachable from this sandbox; the tools transparently route the three.js URLs to a local copy.
  Put temp files in `/tmp/claude-0/s/548365307053/scratchpad/<your-module>/`.

---------------------------------------------------------------------------------------------------

## 2. Fragments, tags, owned top-level names

| File | TAG | Top-level names it declares |
|---|---|---|
| `00-core.js` | `CORE_` | `WORLD_SIZE, WORLD_RADIUS, WATER_LEVEL, DAY_LENGTH, SAVE_KEY, G, clamp, lerp, smoothstep, damp, angleLerp, angleDiff, rand, randInt, pick, SeededRNG, hash2, valueNoise2, fbm2, EventBus, Inventory, InputManager, makeCanvasTexture, Mats, ITEMS, RECIPES, ENGRAMS, ERAS, SKILLS, CREATURE_DEFS, TAME_FOOD, BUILD_PIECES, itemName, formatCost` |
| `05-icons.js` | `ICO_` | `iconSVG` |
| `10-audio.js` | `AUD_` | `AudioEngine` |
| `20-world.js` | `WLD_` | `WorldGenerator` |
| `30-models.js` | `MDL_` | `Models` |
| `40-player.js` | `PLY_` | `PlayerController` |
| `50-creatures.js` | `CRT_` | `Creature, MountAndTamingSystem` |
| `55-boats.js` | `BOT_` | `BoatSystem` |
| `60-combat.js` | `CMB_` | `CombatSystem` |
| `70-building.js` | `BLD_` | `BuildingSystem` |
| `80-crafting.js` | `CRF_` | `CraftingAndSkillSystem` |
| `85-minimap.js` | `MAP_` | `MinimapRenderer` |
| `90-ui.js` (+ `ui.html`, `ui.css`) | `UI_` | `UIManager` |
| `99-loop.js` | `LOOP_` | `SaveSystem, GameLoop` (+ bootstrap code at the very end) |

---------------------------------------------------------------------------------------------------

## 3. The shared context `G` (declared in core)

```js
const G = {
  scene: null, camera: null, renderer: null,          // created by GameLoop.init() before any system init()
  input: null,                                        // InputManager (created by core at load)
  events: null,                                       // EventBus (created by core at load)
  inv: null,                                          // player Inventory(32) (created by core at load); slots 0..7 = hotbar
  audio: null, world: null, craft: null, player: null, creatures: null, boats: null,
  combat: null, building: null, minimap: null, ui: null, loop: null, save: null,
  state: { ready: false, started: false, paused: false, menuOpen: false },
  debug: null                                         // set by loop (test helpers)
};
window.VALKRYM = G;   // done by core
```

Bootstrap order (in `99-loop.js`): construct `audio, world, craft, player, creatures, boats, combat, building, minimap, ui,
save, loop` (plain `new X()` with no args) → `G.loop.init()` creates renderer/scene/camera, then calls `init()` on
`world, craft, player, creatures, boats, combat, building, minimap, ui, audio(no-op until user gesture)` in that order →
`G.state.ready = true; G.ui.setReady()`. Frame order: `player → creatures → boats → combat → building → world → audio → ui → minimap → render → input.endFrame()`.

`G.state` semantics:
- `started`: false while the start screen is up (world renders behind it with a slow orbiting camera; no gameplay input).
- `menuOpen`: a modal UI panel is open (inventory/crafting/tame/chest/station). The world keeps simulating, gameplay
  systems ignore gameplay input, pointer lock is released.
- `paused`: pause menu (ESC) or death screen blocks simulation: the loop skips all `update()` except ui, still renders.
- Gameplay input gate used by every system: `G.input.gameplay()` → `started && !paused && !menuOpen`.

### Events (`G.events.on(name, fn)`, `G.events.emit(name, payload)`)
`'invChanged'` (any Inventory change; payload = the inventory) · `'equipChanged'` · `'hotbarChanged'` ·
`'xpChanged'` · `'levelUp'` (level) · `'skillUp'` ({id, level}) · `'engramUnlocked'` (id) · `'tamed'` (creature) ·
`'structuresChanged'` · `'creaturesChanged'` (tamed list changed) · `'mountChanged'` · `'buildModeChanged'` ·
`'playerDied'` · `'playerRespawned'` · `'loaded'` (after a save was applied).

### Input ownership (who reacts to what; nobody else may bind these)
| Input | Owner |
|---|---|
| `KeyW/A/S/D`, `ShiftLeft/Right` sprint, `Space` jump / mount ability, `ControlLeft` or `KeyC` dodge roll, `KeyE` interact, `Digit1..8` hotbar, `KeyQ` toggle bow ammo, LMB (`Mouse0`) attack/harvest/use, RMB (`Mouse2`) block — all only when `!G.building.active` for mouse buttons | PlayerController |
| `KeyB` toggle build mode; while active: RMB place, `KeyR` rotate, mouse wheel / `ArrowLeft`,`ArrowRight` / `BracketLeft`,`BracketRight` cycle piece, `KeyX` demolish aimed piece | BuildingSystem |
| `KeyF` cycle mode Folgen / Bleiben / Aggressiv for tamed creatures | MountAndTamingSystem |
| `Tab` / `KeyI` character menu, `Escape` close menu / pause, `KeyM` mute, all DOM clicks | UIManager |
| Mouse look (camera) | PlayerController (reads `G.input.mouseDX/DY`) |

---------------------------------------------------------------------------------------------------

## 4. `00-core.js`

### 4.1 Constants
`WORLD_SIZE = 1100` (terrain mesh edge), `WORLD_RADIUS = 440` (approx. island radius), `WATER_LEVEL = 0`,
`DAY_LENGTH = 480` (seconds per full day), `SAVE_KEY = 'valkrym_save_v1'`.

### 4.2 Math / utils
`clamp(v,a,b)`, `lerp(a,b,t)`, `smoothstep(a,b,x)`, `damp(cur, target, lambda, dt)` (exponential smoothing),
`angleDiff(a,b)` (signed shortest b−a in −π..π), `angleLerp(a,b,t)`, `rand(a=0,b=1)`, `randInt(a,b)` inclusive, `pick(arr)`,
`class SeededRNG { constructor(seed); next() /*0..1*/; range(a,b); int(a,b); pick(arr) }`,
`hash2(x,z,seed=0)` → 0..1, `valueNoise2(x,z,seed=0)` → 0..1 smooth, `fbm2(x,z,octaves=4,seed=0)` → ~0..1.

### 4.3 EventBus
`on(name, fn)`, `off(name, fn)`, `emit(name, payload)` (listeners wrapped in try/catch + console.error).

### 4.4 Inventory
```js
class Inventory {
  constructor(size, owner = null)       // slots: Array<{id, count} | null>
  add(id, count = 1) -> number          // returns leftover that did not fit (0 = all added); stacks up to ITEMS[id].stack
  remove(id, count = 1) -> boolean      // false (and no change) if not enough
  count(id) -> number
  has(cost) -> boolean                  // cost = { itemId: n, ... }
  consume(cost) -> boolean
  removeAt(index, count = all) -> {id,count}|null
  move(from, to)                        // swap/merge slots inside this inventory
  transferTo(other, index, count = all) -> number moved
  firstIndexOf(id) -> index | -1
  weight() -> number                    // sum of ITEMS[id].weight * count
  isEmpty(); clear(); serialize() -> array; deserialize(array)
}
```
Every mutation emits `G.events.emit('invChanged', this)`.

### 4.5 InputManager (`G.input`)
Binds DOM listeners at construction (window keydown/keyup/blur, mousemove/mousedown/mouseup/wheel/contextmenu,
pointerlockchange/pointerlockerror).
- `down(code)` → held now; `pressed(code)` → went down this frame (edge, ignores key repeat); `consume(code)`.
  Mouse buttons use codes `'Mouse0'` (left), `'Mouse1'`, `'Mouse2'` (right).
- `mouseDX, mouseDY` (accumulated this frame; counted while pointer is locked, or — fallback — while a mouse button is
  held over the game canvas without lock), `wheel` (accumulated sign this frame).
- `locked` (bool), `requestLock()` (safe: catches sync errors and promise rejections), `exitLock()`.
- `gameplay()` → `G.state.started && !G.state.paused && !G.state.menuOpen`.
- `endFrame()` clears edge sets and deltas (called by loop).
- Ignores keys while focus is in an `<input>/<textarea>`. Calls `preventDefault()` for Tab, Space, arrows, `'`/`/`
  quick-find and Ctrl+S/D/F/G/R-style browser shortcuts once the game has started (never blocks F5/F11/F12).
- Mousedown on the game canvas when `gameplay()` and not locked → `requestLock()`.
- On `pointerlockchange` to unlocked while `gameplay()` → `G.ui && G.ui.openPause()`.

### 4.6 Textures & materials
`makeCanvasTexture(w, h, drawFn(ctx, w, h), {repeat:[x,y]} = {})` → `THREE.CanvasTexture` (sRGB, mipmaps, RepeatWrapping).
`Mats` — shared material cache (never mutate a returned material; clone if you need a variant):
- `Mats.get(name)` → cached material. Required names (procedural canvas textures where it helps; `flatShading` low-poly
  look; mostly `MeshLambertMaterial`/`MeshStandardMaterial`): `wood, woodDark, plank, bark, thatch, stone, rock, rockDark,
  ore (stone with rusty iron veins), iron, ironDark, bronze, gold, leather, leatherDark, hide, fur, furDark, furGrey,
  furWhite, skin, hair (reddish-blond), cloth, clothRed, bone, rope, leaf, leafDark, pine, pineDark, snow, sand, dirt,
  ember (emissive orange), runeBlue (emissive), runeOrange (emissive), black, eye`.
- `Mats.color(hex, {flat=true, emissive=0x000000, rough=..}={})` → cached flat-shaded Lambert of that colour.

### 4.7 Data tables (IDs are FIXED; core fills in balanced numbers; German `name`/`desc`)

**ITEMS** — `{ id, name, desc, type, stack, weight, ...typeFields }`, `type ∈ 'resource'|'food'|'drink'|'tool'|'weapon'|'ammo'|'shield'|'armor'|'saddle'`.
- hand items (`tool`/`weapon`): `tool: 'axe'|'pick'|'club'|'sword'|'spear'|'bow'|'torch'`, `dmg`, `torpor` (0 if none),
  `range` (m), `cooldown` (s), `woodMult`, `stoneMult` (harvest multipliers, 0 = cannot harvest that), `stamina` (cost per swing).
- `food`: `hunger`, `thirst`, `hp`, optional `torporSelf`. `drink`: `thirst`, `becomes: itemId|null`.
- `ammo`: `dmg`, `torpor`. `shield`: `block` (0..1). `armor`: `slot: 'body'|'head'`, `armor` (0..1 damage reduction), `warm` (bool).
- `saddle`: `species`.

| id | name | type |
|---|---|---|
| wood, stone, flint, fiber, hide, fur, iron_ore, iron_ingot | Holz, Stein, Feuerstein, Pflanzenfaser, Leder, Fell, Eisenerz, Eisenbarren | resource |
| berries, narco_berries, apple, raw_meat, cooked_meat | Beeren, Narkosebeeren, Apfel, Rohes Fleisch, Gebratenes Fleisch | food |
| waterskin_empty (resource-like, not drinkable), waterskin_sea (Meerwasser, not drinkable), waterskin_full | Leerer Trinkschlauch, Trinkschlauch (Meerwasser), Gefüllter Trinkschlauch | drink (`thirst:0` for the first two; `waterskin_full.becomes = 'waterskin_empty'`) |
| stone_axe, stone_pick, iron_axe, iron_pick, torch | Steinaxt, Spitzhacke, Eisenaxt, Eisenspitzhacke, Fackel | tool |
| wood_club, tranq_club, spear, iron_sword, bow | Holzkeule, Betäubungskeule, Speer, Wikinger-Schwert, Jagdbogen | weapon |
| arrow, tranq_arrow | Pfeil, Betäubungspfeil | ammo |
| round_shield | Rundschild | shield |
| leather_armor, fur_armor, iron_armor (body), iron_helmet (head) | Lederrüstung, Fellrüstung, Eisenrüstung (Kettenhemd), Eisenhelm | armor |
| horse_saddle, bear_saddle, mammoth_saddle | Pferdesattel, Bärensattel, Mammut-Kriegssattel | saddle |

**RECIPES** — keyed by recipe id (= output item id): `{ id, out, count, cost:{itemId:n}, station: null|'campfire'|'workbench'|'furnace', engram: engramId }`.
Hand recipes (`station:null`): stone tools, torch, wood_club, spear, waterskin_empty, arrows. `campfire`: cooked_meat
(raw_meat → cooked), waterskin_full (from waterskin_sea = boiling). `workbench`: tranq_club, tranq_arrow, bow, round_shield,
armors, saddles, iron tools/sword/helmet (need iron_ingot). `furnace`: iron_ingot (iron_ore + wood).

**BUILD_PIECES** — `{ id, name, desc, category: 'snap'|'free'|'ship', snap: 'foundation'|'wall'|'roof'|null, cost, engram, needsWorkbench }`:
`foundation` (Holz-Fundament), `wall` (Holzwand), `wall_window` (Wand mit Fenster), `doorframe` (Türrahmen mit Tür),
`roof` (Holz-Dachschräge), `palisade` (Palisadenwall), `campfire` (Lagerfeuer), `workbench` (Wikinger-Werkbank),
`furnace` (Schmelzofen), `torch_stand` (Fackelständer), `chest` (Vorratstruhe), `bed` (Bett), `karve` (Wikinger-Karve; category `ship`).

**ERAS** — `[{id:1,name:'Stein-Ära'},{id:2,name:'Fell- & Leder-Ära'},{id:3,name:'Bronze- & Eisen-Ära'},{id:4,name:'Sättel & Bootsbau'}]`.
**ENGRAMS** — keyed by id: `{ id, name, desc, era, level (min level), cost (engram points), recipes:[recipeIds], pieces:[pieceIds], requires:[engramIds], starter:bool }`.
Every recipe and every build piece belongs to exactly one engram (`recipe.engram` / `piece.engram` point back).
Starter engram `e_basics` (pre-unlocked): stone_axe, stone_pick, torch, wood_club + piece campfire. Suggested others:
`e_waterskin, e_spear, e_shelter (foundation, wall, wall_window, doorframe, roof), e_workbench, e_chest, e_tranq_club`
(era 1) · `e_leather, e_fur, e_bow (bow+arrow), e_tranq_arrow, e_shield, e_palisade (palisade, torch_stand), e_bed` (era 2) ·
`e_furnace (furnace + iron_ingot), e_iron_tools, e_sword, e_iron_armor (iron_armor, iron_helmet)` (era 3) ·
`e_horse_saddle, e_karve, e_bear_saddle, e_mammoth_saddle` (era 4). Level gates ~2…12; a level-15 character
should be able to afford almost everything.

**SKILLS** — keyed by id: `{ id, name, desc }` for `woodcutting` (Holzfällen), `mining` (Bergbau), `weapons` (Waffenkunst),
`athletics` (Athletik), `beastmaster` (Bestienmeister).

**CREATURE_DEFS** — keyed by species id `deer, boar, wolf, horse, bear, mammoth`:
`{ id, name, hp, stamina, walkSpeed, runSpeed, dmg, attackRange, attackCooldown, temperament: 'skittish'|'neutral'|'aggressive',
aggroRange, tameable, rideable, saddle: itemId|null, diet: 'herb'|'meat', torporMax, torporDecay (per s), tameNeed (food points),
drops:[{id,min,max}], xp, radius, height, carry, biomes:[...], count (world population), packSize, knockback }`.
Names: Hirsch, Wildschwein, Schattenwolf, Nordisches Wildpferd, Nordischer Bär, Wollmammut.
deer: skittish, not tameable. boar: neutral, tameable (not rideable). wolf: aggressive, packs of 3, tameable (not rideable).
horse: skittish, rideable (`horse_saddle`), fastest (runSpeed ≈ 15), high stamina. bear: aggressive when close, rideable
(`bear_saddle`), strong. mammoth: neutral, tundra only, rideable (`mammoth_saddle`), huge hp/carry, slow.
Biome ids used: `'beach','meadow','forest','tundra','mountain','ocean'`.
**TAME_FOOD** — `{ herb: { berries: n, apple: n }, meat: { raw_meat: n, cooked_meat: n } }` (taming points per item).

Helpers: `itemName(id)`, `formatCost(cost)` → e.g. `"5× Holz, 2× Stein"`.

---------------------------------------------------------------------------------------------------

## 5. `05-icons.js`
`iconSVG(id, size = 48)` → inline SVG markup string (`<svg viewBox="0 0 48 48" ...>`), hand-drawn-style procedural
icons in the game palette. Must cover: every `ITEMS` id, every `BUILD_PIECES` id, every `SKILLS` id, every species id,
era keys `'era1'..'era4'`, stat keys `'hp','stamina','melee','carry','hunger','thirst','cold'`, misc `'lock','xp','engram'`.
Unknown id → a generic rune-pouch icon (never throws).

---------------------------------------------------------------------------------------------------

## 6. `10-audio.js` — `class AudioEngine` (all sounds synthesized with Web Audio)
- `init()` — create/resume `AudioContext` (called inside the start-click user gesture; safe to call repeatedly; never throws).
- `muted`, `volume` (0..1); `setMuted(b)`, `toggleMute()` → new muted state, `setVolume(v)`.
- `play(name, {volume = 1, pitch = 1, pos = null} = {})` — one-shot. With `pos` (Vector3) the sound is attenuated by
  distance to `G.player.pos` (inaudible > ~60 m). No-op before `init()` / when unavailable. Unknown names are ignored.
  Names: `ui, error, pickup, craft, build, demolish, chop, treefall, mine, swing, hit, block, hurt, death, eat, drink,
  step, hoof, mammothStep, stomp, splash, row, bow, arrowHit, roll, jump, land, growl, howl, bearRoar, boar, deer, neigh,
  trumpet, horn, levelup, skillup, torporDown, fireLight, door, rune, sizzle`.
- `update(dt)` — ambient layers driven from game state: ocean surf (louder near the coast / on a boat), dark Nordic
  wind (stronger in the tundra, at altitude and at night), crackling fire (by `G.building.nearestFireDistance(G.player.pos)`),
  sparse night ambience (distant wolf howl, owl-like calls), an optional very quiet low drone.
- `serialize()/deserialize()` → `{muted, volume}`.

---------------------------------------------------------------------------------------------------

## 7. `20-world.js` — `class WorldGenerator`
A large mysterious Nordic island centred on the origin (radius ≈ `WORLD_RADIUS`, irregular coast with fjord inlets),
deterministic from a fixed seed (same world every load). South: beach with the ruined Viking dock (start).
Centre: meadows + dense spruce/fir forest, rocks, hills. North (z < ≈ −150): colder highland / snowy tundra (mammoths).
Dark fjord water with animated waves. `scene.fog = new THREE.FogExp2(...)`; sky colour/fog/lights follow the day-night cycle.

Fields:
- `time` (0..1 time of day; 0 = midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset; a new game starts ≈ 0.30), `day` (int ≥ 1).
- `sun`, `moon`, `hemi` lights. Sun shadow: `PCFSoftShadowMap` (renderer set by loop), 2048 map, ortho frustum ≈ ±70 m following the player.
- `spawnPoint` (Vector3 on the south beach next to the dock), `dock` `{pos}`, `springs` `[{pos, radius}]` (≥ 4 freshwater
  ponds/springs inland, visibly lighter water), `runestones` `[{pos, read:boolean, id}]` (≥ 6, glowing blue/orange runes).
- `nodes`: resource nodes `{ id, type, pos:Vector3, radius (collision), hp, maxHp, alive, respawnAt }`
  with `type ∈ 'tree'|'rock'|'iron'|'bush'|'narco_bush'|'apple_tree'|'pickup_stone'|'pickup_flint'|'pickup_branch'|'fiber_plant'`.
  Approx counts: 1800–2600 trees (instanced), 250 rocks, 70 iron veins (hills/tundra/mountain), 220 berry bushes,
  60 narco bushes (dark purple, forest), 40 apple trees (meadow), 250 ground pickups, 150 fiber plants.

Methods:
- `init()` — builds everything, adds to `G.scene`, sets fog, creates the 3 lights.
- `update(dt)` — advances time (`dt / DAY_LENGTH`), lights/sky/fog, water waves, node respawn (trees/rocks ~4 min,
  bushes ~2 min), rune pulsing, falling-tree animations, moves sun shadow frustum to `G.player.pos`.
- `getHeight(x, z)` → terrain height (analytic function, fast; sea floor negative). `getBiome(x, z)` →
  `'ocean'|'beach'|'meadow'|'forest'|'tundra'|'mountain'`. `isWater(x, z)` → terrain below `WATER_LEVEL − 0.15`.
  `getSlope(x, z)` → 0..1+ gradient magnitude. `isNight()` → bool. `nightFactor()` → 0 (day) .. 1 (deep night).
  `timeString()` → `"Tag 3 · 14:20"`. `skipToMorning()` (sets time 0.27, day+1). `temperatureCold(x,z)` → bool (tundra, or night).
- `randomPointInBiome(biomes:Array<string>, rng = Math.random, maxTries = 60)` → `{x, z}` | null (on land, moderate slope).
- `nodesNear(x, z, r)` → array of alive nodes within r (spatial hash, no allocation-heavy scans).
- `collide(pos:Vector3, radius)` — pushes `pos` (xz) out of solid nodes (tree trunks, rocks, iron, apple trees, runestones, dock posts). Returns true if pushed.
- `damageNode(node, dmg, toolType, yieldMult = 1)` → `{ effective:boolean, destroyed:boolean, drops:[{id,count}], sound:'chop'|'mine' }`.
  Trees need `axe` (others do ~nothing: `effective:false`), rocks/iron need `pick` (rocks → stone + chance flint; iron → iron_ore + stone).
  Bushes/plants can be hit with anything (drops berries/fiber). Partial hits yield partial drops; destroying yields a bonus.
  Destroyed trees play a falling animation then vanish; the instance is hidden until respawn. The world does NOT add items — caller does.
- `harvestArea(pos, radius, types:Array<string>, yieldMult = 1)` → `[{id,count}]` aggregated; destroys/depletes all matching nodes in radius (mammoth stomp).
- `getInteractable(pos)` → `{ dist, label, action() }` | null — nearest of: berry/narco bush & apple tree
  (`"[E] Beeren sammeln"` → adds items to `G.inv`, depletes bush visually), ground pickups, fiber plants, fresh water at a spring
  (`"[E] Trinken"`; fills `waterskin_empty` → `waterskin_full` first if the player carries one — label `"[E] Trinkschlauch füllen"`),
  sea shore with an empty waterskin (`"[E] Meerwasser schöpfen"` → `waterskin_sea`), unread runestone
  (`"[E] Runen lesen"` → XP via `G.craft.addXP`, lore line via `G.ui.notify`, sound `rune`). Actions give XP/notifications/sounds themselves.
- `serialize()` → `{time, day, runes:[ids read]}`; `deserialize(d)`.

---------------------------------------------------------------------------------------------------

## 8. `30-models.js` — `const Models = { ... }` (pure factories; no scene/G access at creation)

```js
Models.createViking() -> {
  group,                      // THREE.Group; feet y=0, forward +Z; ~1.95 m tall, broad, bearded warrior
  height: 1.95,
  setEquipment({ hand = null, body = null, head = null, shield = null }),   // item ids; rebuilds visible gear:
        // body: none → rough tunic; leather_armor; fur_armor (fur mantle + pelt shoulders); iron_armor (chainmail + belt)
        // head: iron_helmet (nasal helm) ; shield: round_shield on left arm ; hand: Models.createHeldItem(id) in right hand
  play(action, duration),     // one-shot overlays: 'swing' | 'chop' | 'stab' | 'shoot' | 'roll' | 'eat' | 'hurt' | 'interact'
  update(dt, state),          // state = { speed (m/s horizontal), sprinting, grounded, blocking, swimming, dead,
                              //           riding: null | 'horse' | 'bear' | 'mammoth', rowing: false|true, rowSpeed }
  getHandPosition(target)     // world position of the right hand (torch light); returns target
}
Models.createCreature(species) -> {
  group, species, radius, height,
  seat,                       // Object3D child at the rider's hip position (already animated with the body)
  setSaddle(bool),            // shows/hides a species-specific saddle (mammoth: war saddle with banners/platform)
  play(action, duration),     // 'attack' | 'hurt' | 'stomp' | 'eat'
  update(dt, state)           // state = { speed (m/s), running, unconscious, dead, tamed }
}                             // unconscious/dead: lies on its side (smooth transition), legs limp
Models.createBoat() -> { group, seat /*Object3D*/, length, update(dt, { speed, rowing, turn }) }   // small clinker-built karve,
                              // dragon prow, 2 animated oars, mast stump/furled sail, shields along the gunwale
Models.createHeldItem(itemId) -> Object3D    // grip at origin, tool extends along +Y; covers all tools/weapons + torch (with flame mesh); generic pouch for other items
Models.createArrow(tranq = false) -> Object3D   // points along +Z, ~0.8 m
```
Creature looks: deer (antlers), boar (tusks, bristle ridge), shadow wolf (dark, glowing eyes), wild horse (mane, tail),
Nordic bear (massive, hump), woolly mammoth (≈ 4.5 m shoulder, long curved tusks, trunk, shaggy fur skirt).
All with animated legs/head/tail (walk/run gait scaled by speed), idle breathing. Mesh budget: ≤ ~30 meshes for small
creatures, ≤ ~55 for mammoth/viking; shared geometries/materials; `castShadow` on main body parts only.

---------------------------------------------------------------------------------------------------

## 9. `40-player.js` — `class PlayerController`
Fields: `pos` (Vector3; same object as `model.group.position`), `vel`, `yaw` (facing), `camYaw`, `camPitch`, `camDist`,
`hp`, `stamina`, `hunger` (0..100), `thirst` (0..100), `attr = { maxHp:100, maxStamina:100, melee:1.0, carry:120 }`,
`equip = { body:null, head:null, shield:null }` (item ids; equipped items are REMOVED from the inventory while worn),
`hotbarIndex` (0..7), `ammoType` (`'arrow'|'tranq_arrow'`), `mount` (Creature|null), `boat` (boat|null), `blocking`,
`invulnerable` (roll i-frames), `dead`, `cold`, `onGround`, `swimming`, `spawn` ({x,z}|null, set by bed), `model`,
`torchLight` (the one PointLight; on when a torch is the held item), `interactTarget` (current `{label, action}`|null).

Methods:
- `init()` — model into scene at `G.world.spawnPoint`, starter items into `G.inv` (a few berries; tools must be crafted), camera setup.
- `update(dt)` — input (see ownership table), camera-relative movement (walk ≈ 4.2 m/s, sprint ≈ 7 m/s), gravity/jump,
  ground = `max(G.world.getHeight, G.building.getFloorHeight(x, z, y))`, collisions via `G.world.collide` + `G.building.collide`,
  swimming in deep water (stamina drain; drowning damage at 0), dodge roll (i-frames, stamina), stamina regen, survival drains
  (hunger ≈ 100 → 0 in ~14 min, thirst ~10 min; 0 → hp loss; well-fed slow hp regen), cold (`G.world.temperatureCold` and no
  warm armor and no fire within 8 m → slower stamina regen, slight damage in tundra nights), weight (`G.inv.weight() > attr.carry` → slowed),
  third-person camera (mouse look, pitch clamp, terrain collision, smooth follow; zooms out when mounted — horse ≈ 7 m,
  bear ≈ 8 m, mammoth ≈ 13 m — or in a boat ≈ 10 m; before `started`: slow cinematic orbit around the spawn),
  footstep sounds, interaction scan each frame (nearest of `G.world/G.creatures/G.boats/G.building .getInteractable(pos)`
  within reach – unless another target is plainly faced: a point 0.8 / 1.6 m ahead along the camera heading lies on
  it – → `G.ui.setPrompt(label)`), model animation state.
  **Mounted:** computes camera-relative move dir and calls `mount.drive(dt, dirX, dirZ, sprint)`; Space → `G.creatures.mountAbility(mount)`;
  LMB → `G.combat.mountAttack(mount)`; E → dismount (unless another interactable is closer… dismount has priority).
  Player pos/yaw follow `mount.model.seat`. **In a boat:** WASD is camera-relative like on foot and
  on a mount (the karve turns towards the wished direction while rowing ahead; S alone, pointing astern, backs water)
  → `G.boats.drive(boat, dt, fwd, turn)`; LMB eats / drinks the held food; E → leave.
  LMB on foot: if held item is food/drink → `consumeHeld()`; else `G.combat.playerAttack()`. RMB with a shield equipped → `blocking = true`.
- `heldItem()` → ITEMS entry of the selected hotbar slot or null. `selectHotbar(i)`.
- `consumeHeld()`, `consumeItem(itemId)` → bool (eat/drink: applies hunger/thirst/hp, removes item, handles `becomes`, sounds, narco → self torpor is ignored).
- `equipFromInventory(slotIndex)` → bool (armor/shield: equips, swapping the old piece back into the inventory), `unequip(slot)`.
- `applyDamage(amount)` (raw, after all reductions; handles death) · `heal(n)` · `useStamina(n)` → bool · `die()` · `respawn()` (bed spawn or
  world spawn; hp/hunger/thirst 50 %; keeps inventory) · `setMount(creature|null)` · `setBoat(boat|null)` · `getForward(target)` (camera-flat forward)
  · `getAimOrigin(target)` / `getAimDir(target)` (camera ray, for bow & build ghost) · `refreshModelEquipment()` · `toggleAmmo()`.
- `serialize()/deserialize(d)`.

---------------------------------------------------------------------------------------------------

## 10. `50-creatures.js` — `class Creature`, `class MountAndTamingSystem`

```js
class Creature {
  id, species, def (CREATURE_DEFS entry), model (Models.createCreature), pos (= model.group.position), yaw,
  hp, maxHp, stamina, maxStamina, torpor, level,
  state,          // 'idle'|'wander'|'flee'|'chase'|'attack'|'unconscious'|'follow'|'stay'|'dead'
  tamed, tameProgress (0..1), name, mode ('follow'|'stay'|'aggressive'), saddled, rider (bool),
  inv,            // Inventory (12 slots; mammoth 24): taming food before tamed, carried loot afterwards
  target, alive
  acceptsFood(itemId) -> bool                     // per diet via TAME_FOOD
  drive(dt, dirX, dirZ, sprint)                   // ridden: move in world dir (len 0..1), turn smoothly, stamina for gallop
  getSeatPosition(target) -> Vector3              // world position of model.seat
  dmgValue() -> number                            // def.dmg scaled by level / beastmaster for tamed
}
class MountAndTamingSystem {
  list,                                           // all creatures (wild + tamed)
  init()                                          // spawns the wild population via G.world.randomPointInBiome(def.biomes)
  update(dt)                                      // AI, taming, torpor, bars, respawn of wild population over time, F key
  spawn(species, x, z, opts = {}) -> Creature
  damage(creature, amount, { torpor = 0, source = null /*'player'|Creature*/, knockback = 0, dirX = 0, dirZ = 0 } = {})
        // applies damage + torpor; KO when torpor >= def.torporMax (if tameable; otherwise only damage); death → drops go to the
        // attacker's inventory if source is the player or a player's tamed creature (G.inv, notify 'item'), XP via G.craft.addXP;
        // provokes / flees; returns { killed, knockedOut }
  creaturesInRadius(pos, r, filterFn = null) -> array
  nearestHostileTo(pos, r) -> Creature|null       // wild & aggressive-capable, alive, conscious
  getInteractable(pos) -> { dist, label, action } | null
        // unconscious tameable wild: "[E] <Name> zähmen" → G.ui.openTameMenu(c)
        // tamed: rideable+saddled → "[E] Aufsitzen" (mount) ; otherwise "[E] <Name> (Menü)" → G.ui.openTameMenu(c)
        // (holding ShiftLeft while pressing E on a saddled tame opens the menu instead of mounting)
  mount(c) / dismount()                           // sets c.rider, G.player.setMount; emits 'mountChanged'
  mountAbility(c)                                 // Space while riding: mammoth → stomp (AoE r≈9: G.world.harvestArea for wood+berries+fiber
        // into G.inv / mammoth inv, knockback+damage to non-tamed creatures, cooldown ≈ 6 s, stamina, sounds 'stomp','trumpet');
        // horse → jump; bear → roar (briefly scares wolves/boars, small AoE damage)
  equipSaddle(c) -> bool                          // moves the matching saddle item from G.inv onto c (c.saddled = true, model.setSaddle(true))
  unequipSaddle(c) -> bool
  cycleMode() / setMode(c, mode)                  // F: cycles mode of all tamed creatures within 40 m; notifies "Gefährten: Folgen"
  rename(c, name) ; release(c)
  tamedList() -> array
  serialize() / deserialize(d)                    // saves tamed creatures fully (incl. inv, saddle, level, name, mode); wild ones are regenerated
}
```
Behaviour:
- Wild AI by temperament: skittish → flee from player/predators within aggroRange; neutral → fight back when hit (boar charges, mammoth
  trumpets); aggressive → hunt player/tamed creatures/deer within aggroRange (wolves in packs, more aggressive at night; bears only when close).
  Creatures stay in their biomes, avoid water (`G.world.isWater`) and steep slopes, collide softly with trees and each other.
  Attacks on the player go through `G.combat.damagePlayer(amount, creature)`.
- **Taming (torpor principle):** tranq club / tranq arrows add torpor (via `damage(..., {torpor})`). At `torpor >= torporMax` the animal
  falls unconscious (`model` lies down, sound `torporDown`). While unconscious: torpor decays by `def.torporDecay`/s; if its `inv`
  holds accepted food it eats one item every ~3–4 s → `tameProgress += TAME_FOOD[..] / def.tameNeed * beastmasterBonus`;
  `narco_berries` in its inv are consumed automatically when torpor < 50 % (+ torpor). Torpor reaching 0 before 100 % → wakes up,
  progress is lost, it is hostile/flees. At 100 % → `tamed = true`, full hp, sound `horn`, `G.craft.addXP`, beastmaster skill XP,
  notification `"<Name> wurde gezähmt!"`, emits `'tamed'`. Hitting it while unconscious reduces progress effectiveness.
- **Overhead bars** (3D billboards owned by this system, only within ~35 m): hp (red), torpor (purple, when > 0), taming progress
  (gold, while unconscious), name tag for tamed creatures.
- Tamed, unridden: `follow` (keeps near player, fights what attacks player), `stay`, `aggressive` (attacks any hostile wild creature
  within ~25 m). Tamed boars forage nearby berry bushes into their `inv` while following. Tamed creatures teleport near the player
  if > 120 m away in follow mode (not while the player is in a boat). They slowly regenerate hp and eat food from their inv when hurt.
- Ridden: fully driven by `drive()`; mount footstep sounds (`hoof` / `mammothStep`); creature stamina drains on gallop; attacks
  against a mounted player hit the mount.
- Wild population respawns (out of sight) toward `def.count`.

---------------------------------------------------------------------------------------------------

## 11. `55-boats.js` — `class BoatSystem`
`list` of `{ id, model (Models.createBoat), pos (= model.group.position), yaw, speed, occupied }`.
`init()`, `update(dt)` (bobbing on waves, drift damping, wake/splash, keeps boats on water), `spawn(x, z, yaw)` → boat,
`drive(boat, dt, forward(-1..1), turn(-1..1))` (rowing: accel, max ≈ 8 m/s, turning; cannot move onto land — slides/stops at
shore; bounded to |x|,|z| < WORLD_SIZE/2 − 20; sounds `row`/`splash`), `getInteractable(pos)` (`"[E] Karve besteigen"` →
`G.player.setBoat(boat)`), `getSeatPosition(boat, target)`, `disembarkPoint(boat, target)` → nearest standable land/shallows
position next to the boat (or beside it in water), `remove(boat)`, `serialize()/deserialize(d)`.

---------------------------------------------------------------------------------------------------

## 12. `60-combat.js` — `class CombatSystem`
- `init()`, `update(dt)` (cooldowns, pending hit timers, projectiles: gravity arcs, collide with terrain/creatures/nodes).
- `playerAttack()` → bool. Uses `G.player.heldItem()` (bare fists if none/non-weapon: weak dmg, can pick bushes). Respects item cooldown
  and stamina; triggers `G.player.model.play('chop'|'swing'|'stab'|'shoot')`, and at the swing's impact moment does a cone/reach test
  in front of the player: nearest creature in reach → `G.creatures.damage(c, dmg, {torpor, source:'player', knockback, dirX, dirZ})`
  with `dmg = item.dmg × G.player.attr.melee × G.craft.skillBonus('weapons')`; else nearest resource node in reach →
  `G.world.damageNode(node, item.dmg, item.tool, mult)` with `mult = woodMult × skillBonus('woodcutting')` or `stoneMult × skillBonus('mining')`;
  drops → `G.inv.add` (overflow notified "Inventar voll"), notifications (`G.ui.notify('+3 Holz','item')` aggregated), XP
  (`G.craft.addXP`, `addSkillXP('woodcutting'|'mining'|'weapons')`), sounds (`chop`/`mine`/`hit`/`swing`), hit particles/floating numbers
  (`G.ui.floatText`). Bow: consumes `G.player.ammoType` ammo (falls back to the other type if empty; notify if none) and spawns an arrow
  along the camera aim.
- `mountAttack(mount)` → bool. The mount attacks in front of it (`mount.model.play('attack')`): damages wild creatures
  (`source: mount`), and harvests nodes it hits (mammoth/bear: wood, berries, fiber; with strong yield for the mammoth). Stamina + cooldown per species.
- `damagePlayer(amount, source = null)` — if mounted: the mount takes it (`G.creatures.damage(mount, amount, {source})`). Else: ignore if
  `invulnerable`/dead; shield block (blocking && attacker roughly in front → × (1 − shield.block), stamina cost, sound `block`);
  armor reduction (body + head `armor` summed, capped 0.75); `G.player.applyDamage`; sound `hurt`; `G.ui.flashDamage()`; small knockback.
- `spawnArrow(origin, dir, { tranq, dmg, torpor, speed = 45 })`.
- `nearestTarget(...)` helpers as needed.

---------------------------------------------------------------------------------------------------

## 13. `70-building.js` — `class BuildingSystem` (hybrid: snapping + free placement)
- `active` (build mode), `selected` (piece id), `pieces` (placed: `{ uid, id, pos:{x,y,z}, rotY, mesh, hp, inv? (chest: Inventory(16)), open? (door), lit? }`).
- `init()` (ghost meshes, the 6-PointLight fire pool), `update(dt)` (input per ownership table when `G.input.gameplay()`; ghost follows the
  camera aim point on terrain/foundations within ~9 m; **snap pieces** magnetically snap: foundations to the edges of neighbouring
  foundations (4 m grid in the first foundation's frame), walls/window walls/doorframes to foundation edges, roofs on top of walls;
  ghost is green when valid+affordable, red otherwise; free pieces follow the aim and rotate with R (22.5° steps);
  fire flicker for lit campfires/torch stands — pool lights assigned to the 6 nearest fires; flame/smoke/ember particles; doors animate).
- `toggle()`, `enter()`, `exit()`, `select(pieceId)`, `cycle(dir)`, `rotate()`, `tryPlace()` → bool (consumes cost from `G.inv`, sound `build`,
  XP, emits `'structuresChanged'`; `needsWorkbench` pieces require a workbench within 12 m; `karve` must be placed on water near the
  shore and calls `G.boats.spawn(x, z, yaw)` instead of creating a piece), `demolishAimed()` → bool (refund 50 %).
- `unlockedPieces()` → array of piece ids unlocked via `G.craft.isPieceUnlocked`.
- `getFloorHeight(x, z, y)` → top surface height of a foundation under (x,z) reachable from y (step ≤ 0.6 m), else `-Infinity`.
- `collide(pos:Vector3, radius)` → pushes out of walls, palisades, closed doors, stations, chests (open doors/doorframe gaps passable).
- `stationsNear(pos, r = 8)` → `Set` of `'campfire'|'workbench'|'furnace'`. `nearestFireDistance(pos)` → metres (Infinity if none lit).
  `isWarmAt(pos)` → lit fire within 8 m.
- `getInteractable(pos)`: campfire `"[E] Lagerfeuer (Kochen)"` → `G.ui.openStation('campfire', piece)`; workbench → `openStation('workbench')`;
  furnace → `openStation('furnace')`; chest → `G.ui.openChest(piece)`; bed `"[E] Schlafen / Spawnpunkt setzen"` → sets `G.player.spawn`,
  at night `G.world.skipToMorning()` + notify; door `"[E] Tür öffnen/schließen"` (sound `door`); torch stand toggles lit.
- `beds()` → array of `{x,z}` (for the minimap); `serialize()/deserialize(d)` (rebuilds meshes, chest contents, door/lit states).
Piece dimensions: foundation 4 × 4 m, 0.4 m thick deck on posts down to the terrain; walls 4 m wide × 3 m high; doorframe has a
1.3 × 2.2 m opening with a hinged plank door; window wall has a shuttered opening; roof covers one 4 × 4 cell with a ~35° slope
(R selects the slope direction); palisade = row of sharpened logs, 4 m wide × 3.2 m high. All made of visible planks/logs (`Mats`).

---------------------------------------------------------------------------------------------------

## 14. `80-crafting.js` — `class CraftingAndSkillSystem`
Fields: `level` (starts 1), `xp`, `statPoints`, `engramPoints`, `unlocked` (Set of engram ids; starters pre-unlocked),
`skills` `{ [id]: { level (1..25), xp } }`.
- `init()`; `xpForLevel(level)` (xp needed to go from level to level+1); `addXP(n)` (handles multi-level-ups: +1 stat point (ARK-style
  each point is a sizeable boost) and `3 + floor(level/2)` engram points per level, notify kind `'level'` `"Stufe 5 erreicht!"`, sound `horn`,
  emits `'levelUp'`); `addSkillXP(id, n)` (on level-up: notify kind `'skill'` exactly like `"Bestienmeister Stufe 2!"`, sound `skillup`, emits `'skillUp'`);
  `skillLevel(id)`; `skillBonus(id)` → multiplier `1 + 0.06 × (level − 1)`; `staminaCostMult()` → athletics-based `1 / (1 + 0.05 × (lvl−1))`.
- `spendStat(stat)` → bool with `stat ∈ 'hp' (+20 maxHp) | 'stamina' (+15) | 'melee' (+0.08) | 'carry' (+25)` — mutates `G.player.attr`.
- `canUnlock(engramId)` → `{ ok, reason }` (level, points, requires); `unlockEngram(id)` → bool (emits `'engramUnlocked'`).
- `isRecipeUnlocked(recipeId)`, `isPieceUnlocked(pieceId)`.
- `canCraft(recipeId, count = 1)` → `{ ok, reason }` (unlocked, station within 8 m via `G.building.stationsNear(G.player.pos)`, cost in `G.inv`, space);
  `craft(recipeId, count = 1)` → bool (consumes, adds output, XP, notify `'item'`, sound `craft`, or `sizzle` for campfire recipes).
- `recipesFor(station /* null | 'campfire' | 'workbench' | 'furnace' | 'all' */)` → array of recipe ids (unlocked first).
- `serialize()/deserialize(d)`.

---------------------------------------------------------------------------------------------------

## 15. `85-minimap.js` — `class MinimapRenderer`
Draws into `<canvas id="minimap" width="220" height="220">` (provided by ui.html, top right). `init()` pre-renders a base map of the
whole island (sampling `G.world.getHeight/getBiome`: dark fjord water, beach sand, meadow, forest, tundra snow, mountain grey, coast outline)
into an offscreen canvas. `update(dt)` redraws ~15×/s: circular clip, **north-up** map scrolled so the player is at the centre
(visible radius ≈ 130 m; `zoom` field), the player as a rotating arrow, tamed creatures (green dots), boats (blue boat glyphs), beds/bases
(house icon), fires (small orange dots), nearby wild creatures within ~70 m (red dots for dangerous: wolf/bear; dim for others),
runestones (small rune glyph), spawn/dock marker; a noble bronze ring frame with engraved runes and the cardinal letters `N`, `O`, `S`, `W`
(German: O = Ost) drawn on the ring. `setZoom(v)`.

---------------------------------------------------------------------------------------------------

## 16. `90-ui.js` + `ui.html` + `ui.css` — `class UIManager` (Nordic dark-fantasy style: dark panels, gold/bronze frames, clear type)
Fixed DOM ids other modules rely on: `#game` (template), `#minimap` (canvas 220×220), `#start-screen`, `#btn-start`,
`#btn-continue`, `#start-status`.
HUD: bottom-left bars hp (red) / stamina (green) / hunger (orange) / thirst (blue) with icons + numbers, and — only while riding — the mount's
hp + stamina bars with its name; bottom-centre 8-slot hotbar with `iconSVG` icons, counts, key numbers, selection highlight; top-right
round minimap + time of day (`G.world.timeString()`, sun/moon glyph) + mute/volume button; right-centre notification feed
(kinds `'item'|'skill'|'level'|'tame'|'warn'|'info'`); centre crosshair; interaction prompt above the hotbar; XP bar + level; status icons
(cold, hungry, thirsty, overweight); bow ammo indicator; build-mode bar (piece list with costs, key hints) while `G.building.active`;
level-up banner; damage flash vignette; floating combat text; death screen; "click to resume" hint when gameplay but not locked is fine.

Methods:
- `init()` (cache DOM, bind buttons/keys per ownership table, subscribe to events), `update(dt)` (bars, time, prompt, feeds; cheap — only touch DOM on change).
- `setReady()` — enables the start buttons (`#btn-continue` only visible when `G.save.hasSave()`), status text.
  Start click → `G.loop.start({ load:false })`; continue click → `G.loop.start({ load:true })`. (The loop does audio init + pointer lock.)
- `hideStartScreen()`; `notify(text, kind = 'info')`; `setPrompt(text|null)`; `floatText(worldPos, text, color = '#fff')`; `flashDamage()`;
  `showLevelUp(level)`; `showDeath()` (button "Wiederauferstehen" → `G.player.respawn()`).
- `toggleMenu(tab = 'inventory')`, `openMenu(tab)`, `closeMenus()` (closes any modal, restores pointer lock via `G.input.requestLock()`), `isOpen()`.
  The character menu has tabs: **Inventar** (32 slots + equipment slots + weight; click = equip/use/move, drag or shift-click to drop/transfer;
  hover tooltips), **Handwerk** (recipes grouped by station with costs, craftable highlight, station requirement hints),
  **Engramme** (tech tree by the 4 eras: locked/affordable/unlocked, level gates, engram points), **Charakter & Fertigkeiten**
  (level, XP, stat points with + buttons for Leben/Ausdauer/Nahkampf/Traglast, the five trainable skills with level bars), **Gefährten** (tamed list: name, hp, mode, saddle).
- `openStation(type, piece = null)` — the crafting view filtered to that station (campfire = cooking). `openChest(piece)` — two-pane
  transfer chest ⇄ player. `openTameMenu(creature)` — two-pane: creature panel (name [editable when tamed], species, hp, torpor bar (purple),
  taming bar, accepted food hint, its inventory, saddle slot + button "Sattel anlegen/abnehmen", mode buttons, "Freilassen") ⇄ player inventory
  (click moves stacks). Live-updating while open.
- `openPause()` / `closePause()` — pause menu: Weiter, Speichern (`G.save.save()`), Laden (`G.save.load()`), Lautstärke slider + mute,
  Steuerung (controls list), Neue Saga (confirm → `G.save.clear(); location.reload()`).
- Sets `G.state.menuOpen` / `G.state.paused` itself and releases pointer lock (`G.input.exitLock()`) when opening.

---------------------------------------------------------------------------------------------------

## 17. `99-loop.js` — `class SaveSystem`, `class GameLoop`, bootstrap
- `SaveSystem`: `hasSave()`, `save()` → bool (collects `{ v:1, t:Date.now(), player, inv, craft, world, creatures, building, boats, audio }` from each
  system's `serialize()`; `localStorage[SAVE_KEY]`; notify "Spiel gespeichert"; try/catch quota/unavailable), `load()` → bool (calls each `deserialize`,
  emits `'loaded'`, notify), `clear()`. Autosave every 60 s while started & not dead, and on `beforeunload`.
- `GameLoop`: `init()` (WebGLRenderer antialias, `PCFSoftShadowMap`, ACES tone mapping, sRGB output, pixel ratio ≤ 1.75; PerspectiveCamera fov 62,
  near 0.25, far 950; scene; resize handling; then system inits in order; wraps init in try/catch → shows the error in `#start-status`),
  `start({load})` (`G.audio.init()`, optional `G.save.load()`, `G.state.started = true`, `G.ui.hideStartScreen()`, `G.input.requestLock()`, welcome
  notifications with first-steps hints), `frame()` (rAF; dt clamp 0.05; update order from §3; `frameCount`, `fps` smoothed),
  `step(dt)` (one simulation step without rendering — used by tests), `beforeunload` confirmation while started (protects against Ctrl+W).
- `G.debug = { give(id, n=1), tp(x, z), setTime(t), unlockAll(), levelUp(n=1), spawn(species, dx=6, dz=0) /*near player*/ , advance(seconds, stepDt = 1/30) /*runs step() repeatedly*/, heal() }`.
- The bootstrap at the end constructs the systems and calls `G.loop.init()`, then starts the rAF loop.

---------------------------------------------------------------------------------------------------

## 18. Notes file
If you had to make an assumption, deviate from this contract, or need something from another module that the contract does not
grant, write it (briefly) to `/home/user/valkrym-src/notes/<your-file>.md`. Do not edit other modules' files.
