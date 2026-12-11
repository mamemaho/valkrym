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
| `00-core.js` | `CORE_` | `WORLD_SIZE, WORLD_RADIUS, WATER_LEVEL, DAY_LENGTH, SAVE_KEY, G, clamp, lerp, smoothstep, damp, angleLerp, angleDiff, rand, randInt, pick, SeededRNG, hash2, valueNoise2, fbm2, EventBus, Inventory, InputManager, makeCanvasTexture, Mats, ITEMS, RECIPES, ENGRAMS, ERAS, SKILLS, CREATURE_DEFS, TAME_FOOD, BUILD_PIECES, itemName, formatCost, formatMoney` (v5: `+ MAGIC, MAGIC_TREES, TALENTS, SPELLS, SOCKET_RUNES, RUNE_STAFFS, RUNE_DUNGEONS`, §22) (v6: `+ GEAR, ORES, MOUNT_ABILITIES, STANCES`, §23) |
| `05-icons.js` | `ICO_` | `iconSVG` |
| `10-audio.js` | `AUD_` | `AudioEngine` |
| `20-world.js` | `WLD_` | `WorldGenerator` |
| `30-models.js` | `MDL_` | `Models` |
| `40-player.js` | `PLY_` | `PlayerController` |
| `50-creatures.js` | `CRT_` | `Creature, MountAndTamingSystem` |
| `55-boats.js` | `BOT_` | `BoatSystem` |
| `60-combat.js` | `CMB_` | `CombatSystem` |
| `65-magic.js` (v5) | `MAG_` | `RuneMagicSystem` (→ `G.magic`, §22) |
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
| `KeyW/A/S/D`, `ShiftLeft/Right` sprint, `Space` jump / mount ability, `ControlLeft` or `KeyC` dodge roll, `KeyE` interact, `Digit1..8` hotbar, `KeyQ` toggle bow ammo, LMB (`Mouse0`) attack/harvest/use, RMB (`Mouse2`) block — all only when `!G.building.active` for mouse buttons; (v6) plain mouse wheel = hotbar step (wraps) outside build mode, `Ctrl`/`Meta` + wheel and trackpad pinch (`G.input.wheelZoom`) = camera zoom (§23.9) | PlayerController |
| `KeyB` toggle build mode; while active: RMB place, `KeyR` rotate, mouse wheel / `ArrowLeft`,`ArrowRight` / `BracketLeft`,`BracketRight` cycle piece, `KeyX` demolish aimed piece; `KeyV` cutaway view toggle („Schnittansicht“, outside build mode too, only while `G.input.gameplay()`) | BuildingSystem |
| `KeyF` cycle mode Folgen / Bleiben / Aggressiv for tamed creatures — (v6) superseded by §23.14.3: `KeyF` toggles Folgen ⇄ Bleiben; (v6) `KeyJ` cycles the companion stance Aggressiv / Neutral / Passiv | MountAndTamingSystem |
| `Tab` / `KeyI` character menu, `Escape` close menu / pause, `KeyK` mute (v4; was `KeyM`), `KeyM` world map (v4), `KeyH` summon / dismiss elemental companion + `Digit1..4` while the summon menu is open (v4; v6: `Digit1..9`, `Digit0`, and H summons with auto-mount, §23.17), (v6) `KeyN` saddlebags of the active companion, all DOM clicks (v6: incl. `#hud-comp` stance/bag buttons, pointer free) | UIManager |
| (v5) Spell bar: the keys whose CHARACTER is `z`, `u`, `g`, `y` (layout-aware via `G.input.consumeChar`, §22.9 — QWERTZ „Z“ = code `KeyY`, QWERTY „Z“ = `KeyZ`; codes `KeyY`/`KeyZ` are bound by nobody else), only while `G.input.gameplay()` | RuneMagicSystem (`G.magic`) |
| (v5) Clicks on the HUD spell slots `#hud-spells .spell-slot` (pointer free) → `G.magic.castSlot(i)` | UIManager |
| (v6) `AltLeft`/`AltRight` held = free mouse cursor (`G.input.cursorFree`, pointer unlocked, no mouse look, no button recording; §23.8) | Core InputManager |
| Mouse look (camera) | PlayerController (reads `G.input.mouseDX/DY` × `G.input.sensitivity` (v4)) |

---------------------------------------------------------------------------------------------------

## 4. `00-core.js`

### 4.1 Constants
`WORLD_SIZE = 1100` (terrain mesh edge), `WORLD_RADIUS = 440` (approx. island radius), `WATER_LEVEL = 0`,
`DAY_LENGTH = 1320` (real seconds per full day/night cycle; since v3 the world clock runs at a variable rate: ~70 % bright day, ~30 % twilight + night — see §20), `SAVE_KEY = 'valkrym_save_v1'`.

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
  held over the game canvas without lock), `wheel` (accumulated sign this frame). (v6: Ctrl/Meta-wheel goes to `wheelZoom` instead, plus
  `cursorFree` — superseded by §23.8.)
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
`e_horse_saddle, e_karve, e_bear_saddle, e_mammoth_saddle` (era 4). Level gates ~2…12 (v6 §23.5: era 5 added; the engram total is 194 points and every engram is
unlockable at level 23 — not yet at 22).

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
- `update(dt)` — advances time at a variable rate (`timeRate(time)` units per real s; a full cycle = `DAY_LENGTH` s, bright day 70 %; any dt is safe, time stays in [0, 1)), lights/sky/fog, water waves, node respawn (trees/rocks ~4 min,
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
  setEquipment({ hand = null, body = null, head = null, shield = null }),   // item ids; rebuilds visible gear (v6: 7 slots + `up`, superseded by §23.13):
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
`equip = { body:null, head:null, shield:null }` (v6: 7 slots + `equipMeta` + `gear`, superseded by §23.9) (item ids; equipped items are REMOVED from the inventory while worn),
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
  third-person camera (mouse look, pitch clamp, terrain collision, smooth follow; v6: zoom = Ctrl+wheel, §23.9; zooms out when mounted — horse ≈ 7 m,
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
  unequipSaddle(c) -> bool                        // (v6) superseded by §23.14.4: saddles are bound, always false
  cycleMode() / setMode(c, mode)                  // (v6: F toggles follow/stay; stance via setStance/commandStance, superseded by §23.14.3) F: cycles mode of all tamed creatures within 40 m; notifies "Gefährten: Folgen"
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

---------------------------------------------------------------------------------------------------

## 19. Kattegat-Außenposten (v2 extension: trading village, currency, quests) — BINDING

Friendly Viking trading village on the south-west coast, a wallet currency, traders, tavern, sea captain, quest stone,
loot drops, alpha beasts. All rules of §0 stay in force (German in-game text, no new lights, no new top-level names
except the ones listed here, nothing may throw or warn). Paths in §1/§18 are historic: everything is repo-relative now
(`node build.mjs`, `node tools/check.mjs src/<file>`, `node tools/harness.cjs …`, `node tests/local.cjs <scenario…>`).

### 19.1 Ownership

| File | Adds |
|---|---|
| `00-core.js` | new `ITEMS`, `CREATURE_DEFS[..].drops`, currency redirect in `Inventory`, new shared top-level function `formatMoney` |
| `05-icons.js` | icons for all new ids / keys (19.3) |
| `10-audio.js` | sounds `coin`, `anvil`, `chest` |
| `20-world.js` | terrain plateau + bay, village placement (`G.world.village`), pier + walkable ship decks, NPC instances, quest stone, treasure chests, safe-zone query, static raycast, interactions, animation, save of opened chests |
| `30-models.js` | `Models.createVillageProp`, `Models.createLongship`, `Models.createVillager`, held-item models of the new weapons / consumables |
| `40-player.js` | buff consumption, survival-drain multiplier, camera vs. village blockers |
| `50-creatures.js` | drop `chance`, `'creatureKilled'`, safe zone (spawn + AI), alpha beasts, rumour target |
| `60-combat.js` | berserker multiplier, frost bonus damage, alpha handling |
| `70-building.js` | no building inside the village, village fires in light pool / warmth / fire distance |
| `80-crafting.js` | wallet, trader tables + buy/sell, tavern services, buffs, quests, voyages, `update(dt)`, save |
| `85-minimap.js` | golden village icon, pier/ship ink, rumour marker, treasure markers |
| `90-ui.js`, `ui.html`, `ui.css` | trader / tavern / captain / quest-stone modals, wallet display, quest tracker, buff badges |
| `99-loop.js` | `craft` in the frame order, debug helpers, hints |

### 19.2 Items (core)

New `type: 'currency'` (never occupies an inventory slot in normal play; `weight: 0`, `stack: 9999`, field `value` in Hacksilber):
`hacksilver` „Hacksilber“ (`value: 1`), `gold_coin` „Goldmünze“ (`value: 100`).
Resources: `wolf_pelt` „Wolfsfell“, `bear_pelt` „Bärenpelz“, `mammoth_tusk` „Mammut-Stoßzahn“ (heavy).
Consumables are `type: 'food'` with an optional field `buff: { id, duration }` (seconds):
`heal_mead` „Heil-Met“ (hp +60, thirst +15, no buff), `berserker_mead` „Berserker-Met“ (`buff: { id: 'berserker', duration: 300 }`, thirst +10),
`skald_stew` „Skalden-Eintopf“ (hunger +55, thirst +20, `buff: { id: 'skald', duration: 600 }`).
Weapons (`type: 'weapon'`, `tool: 'axe'`, `anim: 'chop'`, `woodMult: 0.5`, `stoneMult: 0`): `war_axe` „Kriegsaxt“ (between spear and
iron_sword in dmg, more knockback), `frostbite_axe` „Frostbiss-Axt“ (rune weapon: dmg ≥ iron_sword, plus field `frost: 10` = flat bonus
frost damage against creatures). Item names must be unique. `CORE_TYPE_ORDER.currency = 9`.

**Currency redirect** (core, every `Inventory` instance): `add(id, n)` of a `currency` item calls `G.craft.addCurrency(id, n)` and returns 0
(no slot used, no `invChanged`) when `G.craft && typeof G.craft.addCurrency === 'function'`; otherwise it falls through to normal
stacking. `spaceFor`/`canAdd` report unlimited room for currency. `Inventory.deserialize` on any inventory moves saved currency
stacks into the wallet the same way when possible. `count/has/consume/remove` do NOT see the wallet — prices are never cost objects;
all money goes through the `G.craft` wallet API.
`formatMoney(silver)` → German plain text: `"3 Goldmünzen 45 Hacksilber"`, `"1 Goldmünze"`, `"45 Hacksilber"`, `"0 Hacksilber"`.

**Drops** (`CREATURE_DEFS[..].drops` entries may carry an optional `chance` 0..1, default 1; existing entries keep their order and values —
tests pin them): wolf + `wolf_pelt` (0–1, chance ≈ 0.7) + `hacksilver` 3–8; bear + `bear_pelt` 1 + `hacksilver` 10–20; mammoth + `mammoth_tusk` 1–2 +
`hacksilver` 25–45; boar + `hacksilver` 1–4 (chance 0.5); deer: nothing new.

### 19.3 Icons
`iconSVG` must cover: every new item id, and the keys `village` (golden Viking helmet / longship emblem), `quest`, `quest_hunt`,
`quest_gather`, `quest_tame`, `buff_berserker`, `buff_skald`, `npc_smith`, `npc_stable`, `npc_inn`, `npc_captain`, `alpha`, `treasure`,
`voyage` (compass/longship), `rest` (bed + bowl), `rumor`.

### 19.4 Audio
`coin` (short bright clink of several coins), `anvil` (hammer on anvil, metallic ring), `chest` (wooden creak + lid thump). `horn` (existing) is the quest fanfare.

### 19.5 Events (additions to §3)
`'walletChanged'` (payload: total silver) · `'questsChanged'` · `'buffsChanged'` (a buff started / ended; NOT per tick) ·
`'creatureKilled'` (payload `{ creature, species, alpha: bool, byPlayer: true }` — emitted by creatures exactly where loot/XP are granted,
i.e. only for kills by the player or the player's tamed animals of untamed creatures).

### 19.6 `G.world.village` (world; filled in the constructor / `_layout()` — pure math, available before any `init()`)
```js
G.world.village = {
  x, z, y,                 // centre of the village square and the plateau height
  radius,                  // palisade radius (≈ 30–36 m)
  safeRadius,              // safe zone (≈ radius + 14); covers the whole pier and the ships as well (see inSafeZone)
  name: 'Kattegat-Außenposten',
  npcs: [ { id: 'smith'|'stable'|'inn'|'captain', name, title, x, y, z, yaw } ],     // exactly these four ids
  questStone: { x, y, z },
  pier: { x0, x1, z0, z1, deck },          // axis-aligned walkable deck rectangle(s) of the main pier (minimap ink)
  ships: [ { x, z, yaw, length, beam } ],  // two moored longships
  fires: [ { x, y, z, kind: 'campfire'|'torch_stand' } ],   // y = flame base; always lit; ≤ 10 entries
  gates: [ { x, z } ]                      // openings in the palisade
};
G.world.inSafeZone(x, z) -> bool           // inside safeRadius OR on/near the pier and ships (≤ 12 m from the pier rectangle)
G.world.treasures = [ { id, pos: Vector3, opened: bool } ]   // one chest next to every runestone
G.world.raycastStatic(ox, oy, oz, dx, dy, dz, maxDist) -> distance | Infinity
        // nearest hit of the (normalised) ray against the village's solid blockers (walls/roofs of tavern, smithy, stable,
        // palisade, ship hulls/sails are optional). Cheap analytic OBB tests, no allocation. Used by the camera and by arrows.
```
Location: flat coastal meadow around (−100, 372), ≈ 110 m west of the spawn beach; the plateau is blended analytically into
`WLD_terrain` (so mesh, physics, minimap and creatures agree) and a sheltered bay is carved south of it so that the water under
the ships is ≥ 1.6 m deep. `getBiome` returns `'meadow'` on the plateau. No resource nodes, decor rocks or tall grass inside the
palisade or on the paths; **node ids outside the village must stay identical to v1** (old saves reference node ids; the baseline table
is in the scratchpad file named in your brief) — nodes that fall inside the village footprint are permanently removed (never alive,
never respawn, invisible) instead of renumbering.
Contents (all procedural, detailed, dark-Nordic but warm and inviting): palisade ring with two gates (land side towards the spawn
beach = east/north-east, harbour side = south), burning braziers/torches (flames are emissive meshes animated by the world; the real
light comes from the building light pool, 19.10), smithy with glowing anvil + forge (smith), animal pen with fence, trough, hay and a
shelter (stablemaster), a large longhouse tavern with an open gable front and a hearth inside (innkeeper next to the hearth,
reachable and visible from the entrance), the big glowing rune quest stone in the middle of the square, market details (barrels,
crates, benches, shields, banners, drying racks). A long, wide pier (≥ 45 m long, ≈ 5 m wide, deck ≈ 1.3 m above the water, walkable via
`getHeight` like the old dock, reached from the village by a ramp without height steps > 0.6 m, and with one low landing / stair
where a swimmer can climb out) runs south into the fjord. Two large longships (≈ 22–26 m, dragon-head prow, round shields along
both gunwales, mast with a big striped sail — different stripe colours per ship) are moored left and right of the outer pier half;
their decks are walkable via a gangplank where robust, otherwise solid. The captain stands at the pier head.
Ships gently bob/roll with `waveHeight`, sails and banners sway, flames flicker, the quest stone pulses (brighter when a quest is ready
to hand in: `G.craft.questsReady() > 0`), the anvil glows; the smith periodically hammers (sound `anvil` with `pos`, only when the
player is within 40 m). NPCs turn towards the player within 7 m. Everything is distance-culled (group hidden beyond ≈ 330 m; no
animation updates beyond ≈ 150 m). Budget: the whole village adds ≤ ≈ 140 draw calls incl. the shadow pass (merge static geometry per
material; only large shapes cast shadows).
Solids: palisade, building walls, posts, quest stone, barrels, ship hulls (chains of circles with r ≤ 2.4 via `_addSolid`).
NPCs are solid (r ≈ 0.45). NPCs are NOT creatures and the ships are NOT in `G.boats.list`.

**Interactions** (through `G.world.getInteractable`, same allocation-free pattern and distance convention; labels start with `[E]`):
- smith → label `"[E] <name> – Waffenschmied"` → `G.ui.openTrader('smith')`; stablemaster → `"[E] <name> – Stallmeister"` → `G.ui.openTrader('stable')`;
  innkeeper → `"[E] <name> – Tavernenwirt"` → `G.ui.openTavern()`; captain → `"[E] <name> – Kapitän"` → `G.ui.openCaptain()`.
  NPCs within 2.6 m win against water/sea prompts.
- quest stone → `"[E] Queststein"` (or `"[E] Queststein – Belohnung abholen"` when `G.craft.questsReady() > 0`) → `G.craft.claimQuests()` then `G.ui.openQuests()`.
- unopened treasure chest → `"[E] Schatztruhe öffnen"` → the world rolls the loot itself (Hacksilber 25–70 always; chance for pelts,
  iron ingots, a mead, rarely 1 `gold_coin`) via `G.inv.add`, one aggregated notification, sound `chest`, XP 20, lid animates open, `opened = true`.
- `serialize()` additionally stores `treasures: [ids opened]`; `deserialize` restores (missing field = all closed).

### 19.7 Models (pure factories, §8 rules; merged geometry per material; nothing touches `G`)
```js
Models.createVillageProp(kind, opts = {}) -> {
  group,                          // origin = footprint centre on the ground, entrance / front faces +Z
  size: { x, y, z },              // footprint and height
  solids:   [ { x, z, r } ],      // local collision circles (r ≤ 2.4)
  blockers: [ { x, y, z, hx, hy, hz, ry } ],   // local oriented boxes (centre, half sizes, yaw) for camera/arrow raycasts; may be empty
  anchors:  { [name]: { x, y, z, ry } },       // local points: e.g. tavern: npc, hearth, door; smithy: npc, anvil, forge; stable: npc; brazier: flame
  flames:   [ Object3D ],         // flame meshes to flicker (scale/opacity) — may be empty
  update(dt, t, state)            // optional cheap animation (banners, glow pulse, lid); state = { ready: bool (quest stone), open: bool (chest) }
}
// kinds: 'tavern' (longhouse ≈ 9 × 16 m, open gable front, carved dragon gables, turf/shingle roof, hearth with emissive fire, tables, benches, barrels)
//        'smithy' (open shed ≈ 6 × 6 m, stone forge with glowing coals, anvil with glowing iron, tools, weapon rack, quench barrel)
//        'stable' (shelter ≈ 6 × 5 m + fenced pen ≈ 9 × 8 m with gate posts, hay, trough, saddle rack)
//        'palisade' (opts.length: straight run of sharpened logs, height ≈ 3.4 m), 'gate' (two towers/posts + lintel + open leaves, ≈ 5 m clear width, banners)
//        'brazier' (iron fire bowl on a tripod/stone pillar, flame), 'torch' (pole torch, flame)
//        'questStone' (≈ 3.2 m tall rune monolith on a stepped stone base with a ring of small stones, emissive runes, update → pulse)
//        'treasureChest' (iron-bound chest ≈ 1 m, hinged lid: update(dt, t, { open }) animates), 'stall' (market stand with awning and goods)
//        'barrels', 'crates', 'bench', 'banner', 'rack' (drying rack with pelts/fish), 'well' — small dressing props
//        'pier' (opts.length, opts.width: deck planks, stringers, posts into the water, mooring bollards, rope coils, lantern posts; origin at the
//                land end centre, deck top at y = 0, runs along +Z), 'gangplank' (opts.length)
Models.createLongship(opts = { sail: [hexA, hexB], shields: [hex…] }) -> {
  group, length, beam, deckY,     // origin at the waterline amidships, bow towards +Z; deckY = walkable deck height above the origin
  solids, blockers,               // local, as above (hull as a chain of circles)
  update(dt, t)                   // sail billow, pennant, rigging sway (the WORLD applies bobbing/roll to group itself)
}
Models.createVillager(role) -> { group, height, update(dt, state) }   // role: 'smith' | 'stable' | 'inn' | 'captain'; state = { talk: bool, hammer: 0..1 phase or 0 }
        // distinct, friendly silhouettes: smith (leather apron, bare arms, hammer in hand, soot), stablemaster (fur vest, hood/cap, rope/pitchfork),
        // innkeeper (stout, apron, mug or ladle), captain (long cloak, fur collar, helmet or headband, sword at the belt). Idle breathing, small gestures.
```
Held items: `Models.createHeldItem` gets proper models for `war_axe` (bearded battle axe), `frostbite_axe` (rune axe with icy-blue emissive
edge/runes), `heal_mead`, `berserker_mead` (horn / mug), `skald_stew` (bowl).

### 19.8 Crafting / economy (`G.craft`) — API used by UI, world, player, combat, creatures, loop
```js
// wallet
silver                                   // int ≥ 0, total in Hacksilber
addSilver(n, { silent = false } = {})    // emits 'walletChanged'; non-silent: notify '+12 Hacksilber' kind 'item' is NOT done here (callers / loot text do it)
addCurrency(itemId, count)               // used by the Inventory redirect: silver += ITEMS[itemId].value * count; emits 'walletChanged'
canAfford(n) -> bool ; spendSilver(n) -> bool
// traders
traders: { smith, stable, inn }          // each { id, name, title, greeting, buys: { [itemId]: priceEach }, offers: [ { id, name, desc, icon, price, give: { [itemId]: n }, needs?: { [itemId]: n } } ] }
                                         // needs = materials the trader additionally consumes from G.inv ("forged to order", e.g. frostbite_axe needs iron_ingot ×6)
canBuy(traderId, offerId) -> { ok, reason }   // pure check (money, materials, space)
buy(traderId, offerId) -> { ok, reason } // pays price (+ needs), adds give-items (refuses with reason 'Inventar voll' / 'Nicht genug Silber' / 'Es fehlt: …' BEFORE taking anything), sound 'coin', emits walletChanged
sell(traderId, itemId, count = 1) -> { ok, reason, gained }   // count clamps to what the player owns; sound 'coin'
// tavern
tavern: { restPrice, sleepPrice, rumorPrice }
rest({ sleep = false } = {}) -> { ok, reason }      // hp/stamina/hunger/thirst to max; sleep additionally G.world.skipToMorning(); notify; sound
buyRumor() -> { ok, reason, text }                  // pays, calls G.creatures.revealAlpha(300); text = German rumour line incl. species + rough direction/region
// buffs
applyBuff(id, duration)                  // 'berserker' | 'skald'; refreshes (max of remaining and new); notify; emits 'buffsChanged'
buffLeft(id) -> seconds (0 = inactive)
activeBuffs() -> [ { id, name, icon, left, total, desc } ]
meleeBuffMult() -> 1.25 while berserker is active, else 1
survivalDrainMult() -> 0.5 while skald is active, else 1
// quests — always exactly 3: slot 0 hunt, slot 1 gather, slot 2 tame
quests: [ { uid, cat: 'hunt'|'gather'|'tame', target /*species or item id*/, need, have, title, desc, icon, reward: { xp, silver } } ]
questProgress(q) -> { have, need, ready }           // gather: live G.inv.count(target) clamped to need; hunt/tame: counted events
questsReady() -> number
claimQuests() -> number claimed                      // for every ready quest: gather consumes the items, rewards XP + silver, notify kind 'quest',
                                                     // then a NEW quest of the same category replaces it; if ≥ 1 claimed: sound 'horn'; emits 'questsChanged'
// voyages (future sea travel; data-driven, structured for later map extensions)
voyages: [ { id: 'mist_isles'|'ice_fjords'|'asgard_coast', name, desc, priceGold, days, danger, status: 'prep', note } ]
travel(voyageId) -> { ok: false, reason: 'In Vorbereitung – Schiffe werden für die große Überfahrt ausgerüstet' }
update(dt)                               // buff timers (only when G.state.started); cheap
serialize()/deserialize(d)               // additionally: silver, buffs, quests (+ counters); tolerant of old saves (silver 0, fresh quests)
```
Hunt quests count `'creatureKilled'` of the target species; tame quests count `'tamed'`. When a quest becomes ready: one notify
(kind `'quest'`): `"Auftrag erfüllt: <title> – kehre zum Queststein zurück"`. Quest pools scale mildly with the player level and avoid
repeating the same target twice in a row. Reward guide: easy 40–80 silver, medium 100–180, hard (bear, mammoth, mammoth taming)
250–500 (i.e. several Goldmünzen) plus XP 60–400.
Trader guide (prices in Hacksilber; anything ≥ 100 is shown in Goldmünzen by the UI): smith buys iron_ore 3, iron_ingot 10, hide 3, fur 4,
wolf_pelt 14, bear_pelt 40; sells iron_sword, war_axe, spear, round_shield, iron_armor, iron_helmet, iron_axe, iron_pick and the rune weapon
frostbite_axe (≈ 6–8 gold). Stablemaster buys raw_meat 2, cooked_meat 4, berries 1, apple 2, mammoth_tusk 60; sells horse_saddle,
bear_saddle, mammoth_saddle, a narco-berry bundle (×15), wood bundle (×40), stone bundle (×40), fiber bundle (×30).
Innkeeper (offers shown inside the tavern menu): heal_mead, berserker_mead, skald_stew, cooked_meat, waterskin_full.
Trading ignores engram locks (bought gear is usable). Stock is unlimited.

### 19.9 Creatures
- Safe zone: no wild spawn/respawn/pack home inside `G.world.inSafeZone`; wild animals never path into it (analytic border test — colliders do
  not run far from the player), hostile animals drop targets that are inside it and return to their home; `_nightHunt` never leads a pack into it.
  Tamed animals may enter freely.
- Alpha beasts: `spawn(species, x, z, { alpha: true })` → per-creature flag `alpha` (never mutate `def`): ≈ 2.4× hp, 1.5× dmg, model scale ≈ 1.25
  (kept through death animation), display name `"Alpha-<Name>"` with an always-visible tag when within range, immune to torpor (not tameable),
  3× XP, extra loot (guaranteed pelt/tusk ×2 and 60–140 Hacksilber).
- `revealAlpha(duration = 300) -> { creature, species, name, x, z } | null`: reuses a living alpha or spawns one (wolf / bear / mammoth, valid biome,
  ≥ 140 m from the village and ≥ 90 m from the player); starts the rumour timer. `rumorTarget() -> Creature | null` (alive alpha while the timer
  runs; the timer ticks in `update`, ends on death → null). Alphas and the rumour (remaining time) survive save/load.
- `'creatureKilled'` as in 19.5. Loot text stays ONE aggregated notification per kill (existing tests pin `'Rohes Fleisch'` + `'Leder'` in one line).

### 19.10 Other modules
- **Player**: hunger/thirst drain × `G.craft.survivalDrainMult()`; eating an item with `buff` calls `G.craft.applyBuff(id, duration)` and such an
  item is always "useful" (never refused with „Du bist satt.“); camera boom additionally clipped by `G.world.raycastStatic` (guard: method may be missing in harness).
- **Combat**: melee damage on creatures × `G.craft.meleeBuffMult()`; `item.frost` adds flat frost damage vs creatures, shown as a second icy-blue
  float text and a small blue particle burst; arrows are stopped by `G.world.raycastStatic`; alpha: torpor attempts show „Immun“.
- **Building**: placing any piece (also `karve`) inside `G.world.inSafeZone` is invalid with the ghost reason „Im Dorf darf nicht gebaut werden“;
  `G.world.village.fires` take part in the 6-light pool selection, in `nearestFireDistance` and `isWarmAt` (survive `deserialize`; no particles needed —
  the world draws its own flames).
- **Minimap**: golden village emblem (clearly different from the home icon, larger, dark round badge with gold rim + helmet/longship glyph) at
  `village.x/z`, clamped to the inner rim when out of range; explicit plank ink for `village.pier` and hull glyphs for `village.ships` on the base
  chart, palisade ring outline; pulsing red-gold marker for `G.creatures.rumorTarget()` (live position, clamped to the rim); small chest glyphs for
  unopened `G.world.treasures` within range.
- **UI**: `openTrader(traderId)`, `openTavern()`, `openCaptain()`, `openQuests()` — modal kinds on the existing panel chrome (menuOpen, pointer lock
  released on open and re-requested by `closeMenus()`, Escape / close button closes, live refresh on `walletChanged` / `invChanged` / `questsChanged` /
  `buffsChanged`). Every action is a real `<button data-act=…>` (testable with `el.click()`):
  `#view-trader`: wallet display `.wallet`, sell rows `button[data-act="sell"][data-item="<id>"]` (sells 1; shift-click or a second button
  `data-act="sell-all"` sells the stack), buy rows `button[data-act="buy"][data-offer="<offerId>"]` (disabled when unaffordable);
  `#view-tavern`: `button[data-act="tavern-rest"]`, `button[data-act="tavern-sleep"]`, `button[data-act="tavern-rumor"]`, drinks/food via `data-act="buy"` (trader id `inn`);
  `#view-captain`: stylish sea-travel menu: captain's talk about the far lands, one card per voyage `.voyage[data-voyage="<id>"]` with name, description,
  price in Goldmünzen, days, danger and the note „In Vorbereitung – Schiffe werden für die große Überfahrt ausgerüstet“, `button[data-act="voyage"][data-voyage]`
  (shows the reason as a notification; never travels yet);
  `#view-quests`: three quest cards `.quest[data-quest="<uid>"]` with category, title, progress bar, reward; `button[data-act="quest-claim"]` when ready.
  HUD: quest tracker `#hud-quests` at the left screen edge (3 compact lines with icon, title, `have/need`, ready state highlighted; hidden before start
  and while a modal is open), buff badges `#hud-buffs` (icon, name, mm:ss, all information as visible text), wallet `.wallet` in the inventory tab
  (Goldmünzen + Hacksilber with icons). Notify kind `'quest'`. Tooltips: buff row for consumables, frost row for rune weapons, label „Währung“.
- **Loop**: `craft.update(dt)` in the frame/step order (after `player`); `G.debug.village(spot = 'square')` teleports next to
  `'square'|'smith'|'stable'|'inn'|'captain'|'stone'|'pier'|'gate'` (facing the target, ≈ 1.8 m in front of an NPC) and returns the position;
  `G.debug.silver(n)`; `G.debug.quest(slot)` completes that quest's requirement (counters / gives the items); a first-steps hint that mentions the
  village and its golden map symbol.
- **Save**: everything above rides on the existing `craft` / `world` / `creatures` serialisation (no new save keys, `v` stays 1).

### 19.11 As built (amendments to §3, §4.7, §5, §17)
- Frame / step order: `player → craft → creatures → boats → combat → building → world → audio → ui → minimap`. Systems without an `update()` are skipped.
  `craft.update` ticks only while `G.state.started`; buff timers run in modal menus and stop while paused.
- `ITEMS` type enum adds `'currency'` (§4.7). Icon coverage (§5) adds every key of §19.3; aliases are listed in notes/00-core.js.md.
- `G.debug` adds `village(spot, index)`, `silver(n)`, `quest(slot)`, `buff(id, s)`, `alpha(species, dx, dz)`, `tame(species, dx, dz)` and `state()`.
- Wallet persistence: `craft.silver` in the craft section. The load order restores `craft` before `inv`, and the currency sweep in `Inventory.deserialize` adds on top of the purse.
- NPC names come from `G.world.village.npcs` (Brokk Eisenhand, Hjalti Rossbändiger, Gunnar Metbrauer, Leif Sturmfahrer). `G.craft` copies them into its trader sheets in `init()`.
- Tests: `node tests/local.cjs <names…>` (portable runner). Village scenarios are `tests/village/v1.js` (NPCs and menus by E and mouse click, pointer lock) and `v2.js` (routes, collision, pier, safe zone, build ban, loot, chests, save/load).
  Test spots (`flatSpot` in tests/prelude.js) stay 25 m outside the safe zone.

---------------------------------------------------------------------------------------------------

## 20. v3: animal wall collision, long day, cutaway view — AS BUILT
Details and measurements: notes/20-world.js.md, notes/50-creatures.js.md, notes/70-building.js.md, notes/40-player.js.md.
- **Day/night (20-world)**: `DAY_LENGTH = 1320` s per cycle. `world.time` keeps its meaning (0 midnight, 0.25 sunrise, 0.5 noon,
  0.75 sunset) and `isNight()`, `nightFactor()`, `timeString()`, `skipToMorning()` are unchanged; only the clock's speed varies smoothly
  (slow in bright day, fast through dusk/night/dawn), calibrated at load: bright day ≈ 924 s (70 %), twilight ≈ 74 s, night ≈ 322 s.
  New: `timeRate(t = time)` → day fraction per real second; `cycleStats()` → frozen `{ length, daySeconds, twilightSeconds, nightSeconds,
  dayShare, nightShare, twilightShare, darkNightShare, rateDay, rateNight }`. `(day + time) · DAY_LENGTH` is no longer elapsed real time
  (use `G.loop.time`).
- **Animals vs structures (50-creatures)**: every creature collides with its full body (snout/tail extents and half width measured from
  its model, × scale) against walls, window walls, door frames, closed doors, palisades and deck flanks; movement and turning are sliced
  near structures (also for LOD steps), with a through-the-timber guard. Attacks (bite, claw, charge, stomp …) need a free line head → target
  (`G.building.raycast` default view, `minH 2.2`, plus `G.world.raycastStatic`). Blocked animals stand at the outside, search a gap / open
  door, gnaw cosmetically (no structure damage) and give up after ~20–28 s. Doorway mode lets animals that fit (`fitsDoor`: wolf, boar,
  deer, horse, bear — not alpha bear, not mammoth) pass open doors; tamed followers follow through doors.
- **Cutaway (70-building + 40-player)**: a building = edge-connected foundations + their walls + roofs. Inside detection (on a deck, cell
  roofed or ≥ 2 walled edges, hysteresis) — or `KeyV` — hides all its roofs and folds its walls / door frames / leaves to a 0.45 m knee
  wall (animated ~0.35 s); leaving folds them back (a just-left building stays open while it would block the camera arm). Off in build mode.
  Physics untouched: `collide()` and the default `raycast()` keep full-height walls. `raycast(ox, oy, oz, dx, dy, dz, maxT, pad = 0,
  minH = 0, view = false)` — `view = true` (camera only) ignores hidden roofs and counts cut walls at knee height.
  BuildingSystem adds `updateCutaway(dt)`, `toggleCutaway()` → bool, `cutawayAuto` (default true), `cutawayState()` → reused
  `{ inside, active, k, pieces, hold }`. PlayerController adds `cameraArm(o, d)` → arm length limited by terrain (pivot / unit direction
  written into `o`, `d`).
- **Tests**: `tests/gameplay/g1.js` (day cycle), `g2.js` (animals vs walls, doors, low frame rate), `g3.js` (cutaway, camera, V);
  run with `node tests/local.cjs g1 g2 g3`.

---------------------------------------------------------------------------------------------------

## 21. v4: Savegame-Slots, Weltkarte, Elementar-Gefährten, Komfort — BINDING

Four features: (A) save slots + JSON file export/import + settings, (B) world map with fog of war and fast travel, (C) rune altar,
Seelen-Ritual and elemental companions summoned with H, (D) comfort: demolish highlight with 80 % refund, chest button „Ähnliches einlagern“.
§0 stays in force: German UI text, **no new lights** (glow = emissive / `MeshBasicMaterial` / additive sprites), no per-frame allocation,
nothing may throw or warn, every `deserialize` clears first and tolerates missing fields, pointer lock is never required.
New top-level names: core adds **`SaveFormat`** and **`ELEMENTALS`** (shared); everything else is TAG-prefixed. Deviations → notes/<module>.md (§18).

**Mapping notes** (deviations from the suggested mapping): the save manager stays in `99-loop` `SaveSystem` (it owns serialization and
storage; `80-crafting` gets no save role) and the pure format helpers live in core (`SaveFormat`). Ritual, bind, summon, dismiss and
the elemental save live in `50-creatures` (it owns creature lifecycle, ids, packs and the `creatures` save); `30-models` only builds the
looks and effect objects. `60-combat` owns elemental *hit* effects (crit, frost slow application, ember trail, lightning shockwave damage + fx);
status *timers* live on `Creature`. `KeyH` belongs to `UIManager` (it may open a modal; UI already owns menu keys and runs after creatures);
the gameplay work is done by `G.creatures`. Fast travel moves the player in `40-player`; `inCombat()` is in `60-combat`. `80-crafting` gets
no new code (its wallet API is used as is); the new engram/piece data live in core like all tables.

### 21.1 Ownership

| File | Adds |
|---|---|
| `00-core.js` | `SaveFormat` (21.2), `ELEMENTALS` (21.6), `InputManager.sensitivity`, `BUILD_PIECES.rune_altar`, `ENGRAMS.e_rune_altar` |
| `05-icons.js` | icons 21.12 |
| `10-audio.js` | sounds `summon, dismiss, ritual, thunder, frost, flame, parchment, travel` (21.12) |
| `20-world.js` | village altar (`village.altar`, `village.travel`), its collision/blockers/interaction/animation (21.5) |
| `30-models.js` | `Models.createRuneAltar`, `createVillageProp('altar')`, `Models.elementalLook`, `Models.tintCreature`, `Models.createSummonFx`, wolf rider pose (21.7) |
| `40-player.js` | sensitivity, `timeSinceHurt()`, `canFastTravel()`, `fastTravel()`, ride without saddle on load, wolf camera (21.9) |
| `50-creatures.js` | `Creature.elem` + stats, status effects, ritual, bind, summon/dismiss, spirits save, wolf riding (21.6) |
| `55-boats.js` | nothing |
| `60-combat.js` | `inCombat()`, `elementalStrike()`, ember trail, `lightningShockwave()`, `CMB_MOUNT.wolf` (21.8) |
| `70-building.js` | piece `rune_altar`, red demolish highlight, refund 80 % (21.10) |
| `85-minimap.js` | fog of war + save section `minimap`, world-map renderer + hit testing (21.4) |
| `90-ui.js`, `ui.html`, `ui.css` | pause slots/files/sensitivity, title slots/import, keys M/K/H, modals `worldmap`/`ritual`/`summon`, fade, chest button (21.3, 21.4, 21.11) |
| `99-loop.js` | slots, export/import, settings key, save key `minimap`, debug helpers, hint text (21.2, 21.13) |

### 21.2 Save slots, files, settings

**Core** (pure, no `G` access):
```js
const SaveFormat = {
  FORMAT: 'valkrym-save', VERSION: 1, GAME: 'VALKRYM', FILE_NAME: 'valkrym-save.json', MAX_BYTES: 8 * 1024 * 1024,
  SLOTS: 3, SLOT_KEYS: ['valkrym_slot_1', 'valkrym_slot_2', 'valkrym_slot_3'], SETTINGS_KEY: 'valkrym_settings_v1',
  slotKey(i)          // 0 → SAVE_KEY ('valkrym_save_v1' = autosave, unchanged), 1..3 → SLOT_KEYS[i-1], else null
  wrap(data)          // → { format: 'valkrym-save', version: 1, exported: new Date().toISOString(), game: 'VALKRYM', data }
  parse(text)         // → { ok, reason, data }  string → size check → JSON.parse → validate()
  validate(obj)       // → { ok, reason, data }  accepts the wrapper or a bare save object; data = the bare save
  summary(data)       // → { day, level, silver, gold, t, play } | null   (gold = floor(silver/100); t/play 0 when missing)
  describe(sum)       // → 'Tag 4 · Stufe 7 · 3 Goldmünzen 45 Hacksilber'  (money via formatMoney)
};
```
Validation (in this order; first failure wins; German `reason`): non-string / empty → „Die Datei ist leer.“ · `text.length > MAX_BYTES` →
„Die Datei ist zu groß (höchstens 8 MB).“ · JSON error → „Die Datei ist kein gültiger Spielstand (JSON fehlerhaft).“ · not a plain object (null, array,
number) → „Die Datei enthält keinen VALKRYM-Spielstand.“ · has `format` ≠ `'valkrym-save'` → „Unbekanntes Dateiformat – erwartet wird ein
VALKRYM-Spielstand (.json).“ · wrapper `version` or `data.v` is a number > 1 → „Dieser Spielstand stammt aus einer neueren VALKRYM-Version.“ ·
required sections `player` (object), `inv` (array), `craft` (object), `world` (object) missing → „Der Spielstand ist unvollständig: „<key>“ fehlt.“ ·
wrong type (required, or optional `creatures` object, `building` object|array, `boats` object|array, `audio` object, `minimap` object; `player.pos`
if present = array of 3 finite numbers; `craft.level` if present finite) → „Der Spielstand ist beschädigt: „<key>“ hat ein ungültiges Format.“
The storage read path (`_read`) keeps its lenient check (99-loop.js:333-343); strict `validate` is used for import.

**SaveSystem** (`G.save`, 99-loop) — slot 0 is the existing autosave (`SAVE_KEY`; autosave, beforeunload, pagehide, visibilitychange, `#pause-save`,
`#pause-load`, `#btn-continue` stay exactly as they are). Slots 1..3 are manual, never written automatically.
```js
_collect()                       // → the save object { v:1, t, play, [LOOP_SAVE_KEYS]: serialize() } (body of save(), refactored)
_apply(data, { silent, skipAudio })   // body of load(): if G.ui.modal → G.ui.closeMenus() FIRST; LOOP_LOAD_ORDER (skip 'audio' if skipAudio);
                                 // preV2, playTime, input.reset, emit 'loaded', notify. Returns true.
load(opts)                       // opts.slot (0..3, default 0); slot 0 applies audio as before; slots 1..3 → skipAudio
slotInfo(i) -> summary | null    // i 0..3, SaveFormat.summary of the stored data
saveSlot(i) -> bool              // i 1..3; same guards as save() (ready, started, !loading); writes SLOT_KEYS; notify 'In Slot 2 gespeichert' / 'Speichern fehlgeschlagen' warn
loadSlot(i) -> bool              // i 0..3; reads + lenient check; _apply(skipAudio for i>0); when started: save(LOOP_SILENT) (autosave now = loaded state);
                                 // notify 'Slot 2 geladen' (0: 'Spielstand geladen'); false + notify 'Slot 2 ist leer' warn if nothing there
deleteSlot(i) -> bool            // i 1..3 only (autosave is cleared via clear()); notify 'Slot 2 gelöscht'
exportText() -> string | null    // JSON.stringify(SaveFormat.wrap(started ? _collect() : parsed autosave)); null when there is nothing
importText(text) -> { ok, reason, pending }
        // SaveFormat.parse; failure → return it, NOTHING touched, no 'loaded'. started → _apply(data, {skipAudio:true}) + save(LOOP_SILENT)
        // → { ok:true }; title screen → write JSON.stringify(data) to SAVE_KEY → { ok:true, pending:true } (UI then calls G.loop.start({load:true}))
settings                         // { v:1, sens:1, volume, muted } — per machine, localStorage SaveFormat.SETTINGS_KEY, never inside a save
storeSettings() -> bool          // writes { v:1, sens:G.input.sensitivity, volume:G.audio.volume, muted:G.audio.muted }
applySettings()                  // boot (99-loop.js:555): autosave audio first (legacy), then the settings record overrides audio and sets
                                 // G.input.sensitivity = clamp(sens, 0.3, 2.5) (default 1)
```
`_mem` (99-loop.js:288) stays the in-memory fallback of the autosave only; slots without storage → `saveSlot` returns false + warn.
`GameLoop.start({ load, slot })` passes `slot` to `G.save.load({ silent:true, slot })`; if `slot > 0` and loaded, it calls `G.save.save(LOOP_SILENT)` right
after `started = true`. `clear()` (Neue Saga) still clears only the autosave; slots survive (confirm text: „Die automatische Sicherung wird gelöscht –
deine Slots bleiben erhalten.“). Exported data contains everything of the autosave: player, inventory, wallet (`craft.silver`), quests, buildings +
chests, boats, tamed animals, bound elementals (`creatures.spirits` + `elem`), fog of war (`minimap`).

**Core input**: `InputManager.sensitivity = 1` (range 0.3–2.5). Player (40-player.js:1243-1244): `mouseDX * PLY_SENS * s`, `mouseDY * PLY_SENS * s` with
`s = clamp(G.input.sensitivity || 1, 0.3, 2.5)`. Core accumulation (00-core.js:684) and its ±600 spike filter stay unscaled.

### 21.3 Pause menu, title screen, keys (90-ui + ui.html)
- `#pause-main` (ui.html:122-139) gains, after `#pause-load`: `button#pause-saves` „Spielstände & Dateien“; after the volume row:
  `<div class="p-vol p-sens"><label for="pause-sens">Mausempfindlichkeit</label><input type="range" id="pause-sens" min="30" max="250" step="5">
  <output id="pause-sens-n">1,00×</output></div>` (value/100 → `G.input.sensitivity`, then `G.save.storeSettings()`; same input/change/Escape handlers as
  `#pause-volume`, 90-ui.js:660-667; volume and mute changes also call `storeSettings()`).
- New pause view `#pause-slots` (sibling of `#pause-keys`; `_pauseView('slots')`, title „Spielstände“, panel `.wide`; Escape → main view):
  `#pause-slots-list` with 4 rows `.save-slot[data-slot="0..3"]` (0 = „Automatische Sicherung“, 1..3 = „Slot 1“…): `.ss-info` = `SaveFormat.describe` or
  „Leer“, `.ss-time` = `new Date(t).toLocaleString('de-DE', {dateStyle:'short', timeStyle:'short'})` + „ · Spielzeit 2:14 h“; buttons
  `button[data-act="slot-save"][data-slot]` „Speichern“ (not on row 0; on a filled slot the first click arms „Überschreiben?“, the second saves),
  `button[data-act="slot-load"]` „Laden“ (disabled when empty; success → `closePause()`), `button[data-act="slot-delete"]` „Löschen“ (not on row 0,
  disabled when empty, arm „Wirklich löschen?“). Arms reset when the view changes. Below: `button#pause-export` „Spielstand als Datei speichern (.json)“
  (Blob `application/json` + temporary `<a download="valkrym-save.json">`, `URL.revokeObjectURL` afterwards), `button#pause-import` „Spielstand aus Datei
  laden (.json)“ (calls `#save-file.click()` synchronously inside the click handler), `button#pause-slots-back` „Zurück“. Results go to `#pause-status`
  (errors red: the `reason`; success „Spielstand aus Datei geladen“ then `closePause()`).
- `<input type="file" id="save-file" accept=".json,application/json" class="ui-hidden" tabindex="-1">` (one, shared by pause and title): on `change` →
  file.size > `MAX_BYTES` → reason without reading; else `FileReader.readAsText` → `G.save.importText`; always reset `value=''` and `blur()`.
- Title: `<div class="st-slots ui-hidden" id="start-slots">` directly AFTER `.st-buttons` (not inside: tests/regress/ru1-start.cjs:12 reads
  `.st-buttons > button`), shown by `setReady()`: one `button.vk-btn.sm[data-act="start-slot"][data-slot="n"]` per filled slot 1..3 („Slot 2 · Stufe 7 · Tag 4“)
  → `G.loop.start({ load:true, slot:n })`, plus `button#start-import` „Spielstand aus Datei laden (.json)“ (pending → `G.loop.start({load:true})`;
  errors → `#start-status`). Every new id is cached in `UIManager.init` and present in ui.html (init aborts otherwise, 90-ui.js:474-476).
- Keys (`_keys` 90-ui.js:855-879, `_startKeys` :797-800): `KeyK` → `_toggleMute` (title + in game, every state as KeyM did); `KeyM` is no longer mute.
  `KeyM` (only `started && !pauseOpen && !dead`): no modal → `openWorldMap()`; modal `'worldmap'` → `closeMenus()`; other modal → ignored.
  `KeyH` (same gate): modal `'summon'` → close; no modal → `summonKey()` (21.6.4); other modal → ignored. While modal `'summon'`: `Digit1..4` → summon
  card n. Every handled key is `consume`d. The player's hotbar ignores digits while `menuOpen` (40-player.js:283-286).
- Texts: `UI_CONTROLS` (90-ui.js:80-99): mute row → `['<kbd>K</kbd>', 'Ton an / aus']`; add `['<kbd>M</kbd>', 'Weltkarte · Schnellreise']`,
  `['<kbd>H</kbd>', 'Elementar-Gefährten rufen / zurückschicken']`. Start legend (ui.html:231): `<kbd>K</kbd> Ton`, add `<kbd>M</kbd> Karte`, `<kbd>H</kbd> Elementar`;
  `#start-mute` shows `<kbd>K</kbd>` (ui.html:235). Welcome hint (99-loop.js:760): „[Tab] Inventar & Handwerk · [B] Bauen · [M] Karte · [Esc] Pause & Speichern“.
- Existing tests to update in the same change: tests/s8.js:116 (`KeyM` → `KeyK`), tests/regress/ru1-start.cjs:13 (`KeyM` → `KeyK`) — UI owner;
  tests/s7.js:77 + s7.body.js:77 order list gets `'minimap'` appended — loop owner.

### 21.4 World map, fog of war, fast travel

**85-minimap** (`G.minimap`):
- Fog grid `MAP_FOG_N = 256` cells per axis over the whole chart (x, z ∈ [−550, 550]; cell ≈ 4.30 m), bitset `fog` (Uint8Array 8192, bit = revealed).
  `update(dt)` reveals every 0.25 s a disc of `MAP_FOG_R = 60` m around `G.player.pos` (on foot, mounted or rowing), incremental (no allocation; dirty
  pixels written into a 256² fog `ImageData`, flushed only when the world map draws). Corner minimap: no fog; it skips its own redraw while
  `G.state.menuOpen` (fog reveal continues).
- `revealAt(x, z, r) -> n newly revealed` · `isRevealed(x, z) -> bool` · `exploredShare() -> 0..1` (share of land cells, land mask sampled once in `init`).
- `serialize() -> { v:1, n:256, fog:'<base64 of the 8192 bytes>' }` · `deserialize(d)`: clear, decode only if `n === 256` and the decoded length is 8192, then
  `revealAt` around the player, the spawn beach and `village` (r 60). Missing section (old saves) = same as empty.
- `drawWorldMap(canvas)`: sizes the backing store to CSS size × DPR (≤ 2048, only when changed), draws a parchment sheet (cached procedural texture),
  the existing `this.base` chart (never re-sampled) fitted as a square with margin, the fog overlay (unexplored ≈ `rgba(34,26,16,0.88)`, smoothed edges),
  a double ink border with rune band, compass rose (N/O/S/W), scale bar „100 m“, region labels („Kattegat-Bucht“, „Nordtundra“, „Strand der Ankunft“), then POIs:
  player arrow (heading = boat/mount/player yaw), village (golden helmet badge, always visible), village altar + own `rune_altar` pieces (violet rune glyph),
  beds (house glyph; the home bed within 3.4 m of `G.player.spawn` golden), `G.boats.list` (ship glyph; not the one the player sits in), alive tamed
  creatures (green dots; elementals in `ELEMENTALS[sp].css` with a ring), runestones only when `read` or their cell is revealed (unread glowing blue/orange,
  read grey), rumour (`G.creatures.rumorTarget()`, red skull, always visible). Cheap enough to be called 4×/s.
- `worldMapPois() -> [{ kind, id, x, z, label, travel: {x, z, yaw} | null, cx, cy }]` (from the last draw; `cx/cy` CSS px in the canvas; kinds
  `player|village|altar|bed|home|boat|companion|elemental|runestone|rumor`; ids `'village'`, `'bed:<index in beds()>'`, …; labels German:
  „Kattegat-Außenposten“, „Bett“, „Zuhause (Bett)“, „Karve“, creature name, „Runenstein“, „Gerücht: Alpha-<Name>“).
  `worldMapHit(canvas, cssX, cssY) -> poi | null` (nearest within 14 CSS px, travel targets preferred). Travel targets: `village` →
  `G.world.village.travel`; each bed → `{ x, z, yaw: 0 }` of `G.building.beds()[i]`.

**20-world**: `village.travel = { x, z, yaw }` — a verified free spot on the main road inside the land gate (suggested rel (16, −3.2) → (−84, 365.8),
yaw facing the quest stone; check with `collide`).

**60-combat**: `inCombat() -> bool` = `G.player.timeSinceHurt() < 8` OR any creature `alive && !tamed && state !== 'unconscious'` with
(`target === 'player'` or `target === G.player.mount`) and `state === 'chase' || state === 'attack'` within 40 m of the player. No allocation.

**40-player**: `timeSinceHurt() -> s` (`_sinceHurt`). `canFastTravel() -> { ok, reason }` in this order: dead „Im Tod gibt es keine Reise.“ · boat
„Nicht vom Boot aus – geh erst an Land.“ · swimming „Nicht im Wasser.“ · `G.building.active` „Beende zuerst den Baumodus.“ · `G.combat.inCombat()`
„Im Kampf ist keine Schnellreise möglich!“. `fastTravel(x, z, yaw = this.yaw) -> bool`: re-checks; finds a free standable spot within 8 m of (x,z)
(not water, `G.world.collide` / `G.building.collide` do not push, ring search); when mounted moves the MOUNT there (pos, ground y, speed/knockback 0) and
reseats; else sets pos; vel 0, camera snapped behind; emits `'playerTeleported' { fromX, fromZ, x, z }`; sound `travel`. 50-creatures listens: the summoned
elemental (unless ridden) and every tamed creature in mode `follow`/`aggressive` within 150 m of `from` → `_teleportToPlayer(c)`.

**UI**: modal kind `'worldmap'`, view `#view-worldmap` (modal gets class `map` → panel ≈ 96 vw × 92 vh): `canvas#worldmap-canvas`, `#worldmap-tip`
(hover label via `worldMapHit` on mousemove), `#worldmap-legend` (rows `.wm-leg[data-kind]` with icon + label: Du · Kattegat-Außenposten (Schnellreise) ·
Bett / Zuhause (Schnellreise) · Karve · Gefährte · Elementar-Gefährte · Runenstein · Runen-Opferaltar · Gerücht · Unerforscht; hint „Klicke auf Kattegat oder
ein eigenes Bett, um dorthin zu reisen.“), title „Weltkarte“, sub „Insel von Valkrym · 34 % erkundet“. Draw on open and every 0.25 s while open; sound
`parchment` on open/close. Click on a travel POI → `#worldmap-confirm` (`#worldmap-confirm-text` „Schnellreise nach Kattegat-Außenposten? (412 m)“ /
„Schnellreise zum Bett? …“; if `canFastTravel()` fails the reason is shown and `#worldmap-go` is disabled), `button#worldmap-go[data-act="travel-go"]`
„Reisen“, `button#worldmap-cancel[data-act="travel-cancel"]` „Abbrechen“. Go → fade `#ui-fade` (full-screen black div, z-index above `#hud-tr`)
opacity 1 over 0.35 s (timer advanced in `UI.update(dt)`, NOT setTimeout, so `G.loop.step` drives it) → `G.player.fastTravel(...)` → `closeMenus()` →
fade back 0.35 s. Refusal at go time → `notify(reason, 'warn')`, map stays open. `#hud-map` click keeps `cycleZoom()`.

### 21.5 Rune altar (village + buildable)
- **Village** (20-world, `_buildVillage` dressing block 20-world.js:3731-3745, before the blocker freeze at :3844-3851; also `_addSolid` in the
  no-Models branch :3668-3675): `put('altar', { x: cx − 4.5, z: cz + 14.5, rot: 2.84 })` → world (−104.5, 383.5), front facing the quest stone.
  `village.altar = { x: −104.5, y: 2.8, z: 383.5, yaw: 2.84, r: 2.2 }` set in `_layoutVillage` (constructor time). Verify the spot is off the main road,
  the 5.6 m ring path and the branches (screenshot + `collide` probes); if blocked, take candidate B (rel (−19, −13)) and note it.
- Interaction: new internal kind 8 inside the village block, `d² < 12.25` (3.5 m from the centre), `dist = max(0, d − 2.2)`, label
  „[E] Runen-Opferaltar – Seelen-Ritual“, pre-bound `this._actAltar` → `G.ui.openRitual({ x, y, z, kind:'village' })`.
- Animation in `_updateVillage` (≤ 150 m block): `prop.update(dt, t, { flare, near })`, `near` = player within 12 m, `flare` = 1 on `'ritualDone'`
  with `x/z` within 3 m of the altar, decaying over 3 s. Not a village fire (`village.fires` stays ≤ 10).
- **Piece** `rune_altar` (core `BUILD_PIECES`): `{ name: 'Runen-Opferaltar', category: 'free', snap: null, cost: { stone: 60, iron_ingot: 8, flint: 12 },
  engram: 'e_rune_altar', needsWorkbench: false, hp: 900, desc: 'Uralter Opferstein mit glühenden Runen. Im Seelen-Ritual bindest du gezähmte Tiere an
  deinen Runen-Talisman.' }`. `ENGRAMS.e_rune_altar = { name: 'Runenritual', era: 3, level: 9, cost: 6, starter: false, requires: ['e_furnace'], recipes: [],
  pieces: ['rune_altar'], desc: 'Erbaue einen Runen-Opferaltar: das Seelen-Ritual verwandelt Pferd, Wolf, Bär und Mammut in Elementar-Gefährten.' }`.
- 70-building: `BLD_DEFS.rune_altar = { kind: 'free', hx: 1.3, hz: 1.3, y0: -0.4, y1: 2.4, br: 1.85, circle: 1.15, maxSlope: 0.45, solid: true,
  interact: 'altar', ir: 1.2 }`, `BLD_LABELS.altar = '[E] Runen-Opferaltar – Seelen-Ritual'`, `_interact` case `'altar'` → `G.ui.openRitual({ x, y, z,
  kind: 'piece', piece: p })`. Mesh = `Models.createRuneAltar({ variant: 'piece' }).group` (kept as `p._altar` for `update`, called within 60 m with the
  same `flare` rule); ghost = one more instance whose meshes all use the ghost material. Village safe-zone build ban applies.

### 21.6 Elementals (core table + 50-creatures)

**Core** `ELEMENTALS` (keyed by species; never mutated):

| species | `id` | `name` | stats | ability label | tribute `items` + `silver` | `xp` |
|---|---|---|---|---|---|---|
| horse | `fire` | Feuerross | `speedMult 1.35`, `freeGallop: true`, `ember: { dps: 8, t: 3, r: 1.1, life: 2.5 }` | Flammensprung | `iron_ingot 4, fur 8, hide 6` + 300 (3 Gold) | 150 |
| bear | `frost` | Frost-Bär | `dmgTakenMult 0.7`, `frost: { k: 0.6, t: 4 }` | Frostgebrüll | `iron_ingot 6, bear_pelt 2, fur 10` + 500 | 250 |
| mammoth | `thunder` | Donner-Mammut | `thunder: { radius: 10, dmgMult: 2.2, knock: 18 }` | Donnerschlag | `iron_ingot 10, mammoth_tusk 2, fur 20` + 800 | 400 |
| wolf | `shadow` | Schatten-Fenrir | `scale 1.35`, `speedMult 1.5`, `crit 0.35`, `critMult 2.2` | — (`null`) | `iron_ingot 4, wolf_pelt 3` + 250 | 150 |

Every entry also: `species, hpMult: 1.25` (defaults: `speedMult 1, dmgTakenMult 1, scale 1, crit 0, critMult 1`), `color` (hex: fire 0xff6a1e, frost
0x6fd0ff, thunder 0xbfe6ff, shadow 0x8a5cff), `css` (same as '#rrggbb'), `icon` ('elem_fire'…), `desc` (one German sentence of the effects, e.g.
„Glühende Mähne und Hufe: 35 % schneller, Galopp ohne Ausdauer, die Glutspur verbrennt Feinde.“), `tribute: { items, silver }`, `xp`, `ability`.

#### 21.6.1 Creature (fields owned by 50-creatures; never on `def`)
- `elem: null | 'fire' | 'frost' | 'thunder' | 'shadow'`; `form()` → `ELEMENTALS[species]` when `elem`, else null.
- `setElem(id, keepRatio = true)`: like `setAlpha` (50-creatures.js:385-394): `scl = form.scale` (rad/hgt/atkR/fitsDoor recomputed), `setLevel` with hp ×
  `hpMult` (multiplier next to the alpha one at :369; hp keeps its ratio), look via `Models.elementalLook(model, id)` (handle in `c._elemFx`, updated in the
  full-LOD path with `{ speed, running, ridden }`).
- `speedMult()` = (form `speedMult` or 1) × (`slowT > 0 ? slowK : 1`); applied in `_go` (want, :702) and in `drive` top speed (:871, gallop AND walk).
  `drive`: no stamina drain while galloping when `form.freeGallop` (:878-882).
- `canRide()` = `alive && tamed && (elem ? true : def.rideable && saddled)`; used by `mount()` (:3418-3419), `getInteractable` kind (:3402), player `_afterLoad`
  (40-player.js:1939), minimap saddle pip, UI texts. Elementals are rideable without saddle (wolf included).
- Status (ticked in the shared timer block :1494-1509 with the LOD `step`, also for unconscious): `slowT, slowK` (frost: blue tint via
  `Models.tintCreature(model, 'frost')` on start, `null` on end) and `burnT, burnDps, burnSrc` (every 0.5 s `damage(c, burnDps·0.5, { source: burnSrc,
  float: true })`, ember sparks by combat). `G.creatures.applyStatus(c, 'slow', { k, t })` / `applyStatus(c, 'burn', { dps, t, src })` refresh (max of
  remaining). Tamed creatures and the player are never affected by these.
- `damage()` (:3062): `amount *= form.dmgTakenMult` before `c.hp -= amount`; result additionally carries `amount` (effective). **Lethal damage on an elemental
  does not kill it**: it is banished (dismount, fx, sound `dismiss`) into the spirit realm with `hp = 30 % maxHp`, `rest = 60` s; notify
  „<Name> kehrt erschöpft ins Geisterreich zurück.“ (kind `warn`). `release(c)` on an elemental is refused: „Ein seelengebundenes Tier lässt sich nicht freilassen.“
- Abilities: horse jump unchanged; frost bear roar additionally `applyStatus(slow)` on every creature it damages; thunder mammoth `_stompImpact` (:3525) keeps
  harvesting / dust but replaces its damage loop by `G.combat.lightningShockwave(c, x, y, z, 10)`; wolf none. `CRT_RIDE.wolf = { walk: 5.5, accel: 7, decel: 8,
  turn: 3.0, angAcc: 10, gallopTurn: 1.8, pivot: 3.2, drain: 10, regen: 14, shake: 0.12, shakeRun: 0.25, cd: 2, cost: 15 }` (fill the remaining fields like generic).
- AI attacks: `_strike` (:2691) with an elemental attacker vs a Creature calls `G.combat.elementalStrike(c, target, dmg, opts)` instead of `this.damage`.

#### 21.6.2 Ritual
```js
ritualCandidates(x, z) -> [ { creature, form, ok, reason } ]   // tamed, alive creatures of ELEMENTALS species within 12 m of (x,z), nearest first;
        // reasons: 'Ist bereits ein Elementar-Gefährte' · 'Bewusstlos' · 'Zu weit vom Altar entfernt' (> 12 m) · tribute: 'Es fehlt: 2× Eisenbarren, 150 Hacksilber'
ritualCost(species) -> { items, silver } | null
performRitual(c, x, z) -> { ok, reason }   // re-checks; auto-dismount if ridden; consumes items (G.inv.consume) + G.craft.spendSilver BEFORE transforming
        // (nothing taken on refusal); setElem; heal to full; another summoned elemental is dismissed first (max one summoned); c stays summoned at the altar;
        // fx at the altar (summon fx, 'ritual' variant), sounds 'ritual' then 'summon'; G.craft.addXP(form.xp) + addSkillXP('beastmaster', 40);
        // notify kind 'tame': '<Name> ist nun ein Feuerross – für immer an deinen Runen-Talisman gebunden!'; emits 'ritualDone' { creature, elem, x, z }
        // and 'elementalsChanged'
```

#### 21.6.3 Summon / dismiss / spirits
```js
boundElementals() -> [ { id, species, elem, name, level, hp, maxHp, summoned, rest } ]   // fresh array: summoned (live) first, then spirits
summonedElemental() -> Creature | null       // the one live elemental (at most one)
summonElemental(id) -> { ok, reason }        // dismisses the current one first; refuses: player dead / in boat 'Auf dem Wasser kann kein Gefährte erscheinen.' /
        // swimming 'Im Wasser kann kein Gefährte gerufen werden.' / rest > 0 '<Name> erholt sich noch im Geisterreich (0:42).' / no free spot
        // 'Hier ist kein Platz für <Name> – such freies Gelände.' Spot: 16 angles × radii (2.5, 4.5, 7) + c.rad beside the player, land above
        // WATER_LEVEL + 0.1, moderate slope, G.world.collide/G.building.collide do not push, G.building.raycast player→spot free.
        // Restores the record (same id, inv, level, name, saddle, hp) via _restore, mode 'follow', scale-in 0.5 s, summon fx (form colour),
        // sound 'summon'; notify '<Name> erscheint aus dem Geisterreich.'; emits 'elementalsChanged', 'creaturesChanged'
dismissElemental(c = summonedElemental()) -> { ok, reason }   // ridden → dismount first (player placed beside); record = _saveCreature(c) + elem
        // → spirits; removal like _removeAt (:1391) PLUS: splice _tamed + _reslot, clear every reference (other creatures' target / pack.target /
        // hitWho / lost, _pTarget, _interC, rumour), set c.alive = false on the removed object; scale-out 0.4 s + fx, sound 'dismiss';
        // notify '<Name> kehrt ins Geisterreich zurück.'; emits 'elementalsChanged', 'creaturesChanged', 'mountChanged' when it was ridden
```
Spirits regain 1 % maxHp/s and count `rest` down in `update`. 2 s global summon cooldown („Die Runen sammeln noch Kraft …“).
**Save** (`creatures` section): tamed records gain `elem`; new `spirits: [ record + elem + rest ]`; `deserialize` restores them after `_clear()` and sets
`_nextId = max(nextId, every stored id + 1)`; a record's pack exists in exactly one place (live OR spirit). Old saves: no field → none.

#### 21.6.4 H key (UI `summonKey()`, public for tests)
0 bound → notify „Kein Elementar-Gefährte gebunden – vollziehe das Seelen-Ritual an einem Runen-Opferaltar.“ (warn) · one summoned → `dismissElemental()` ·
none summoned and exactly 1 bound → `summonElemental(id)` · ≥ 2 bound → `openSummonMenu()`. Results with `ok:false` → `notify(reason, 'warn')`.

### 21.7 Models (30-models; pure, cached geometry/materials, never mutate `Mats`)
```js
Models.createRuneAltar({ variant = 'village' | 'piece' }) -> { group, size, solids, blockers, anchors: { fx, top }, flames, update(dt, t, { flare = 0, near = false }) }
        // village ≈ 4.4 × 4.4 m, 3.6 m: 3-step octagonal granite platform, offering slab with orange runes, 3.2 m monolith with blue runes, four rune posts
        // with glowing caps, ember bowl with an animated MeshBasic flame, offerings (antlers, skull, coins); solids [{x:0,z:0,r:2.0}], blockers: monolith + slab.
        // piece ≈ 2.6 × 2.6 m, 2.4 m, same style. Glow pulses 0.6–1, flare up to 2.5. Models.createVillageProp('altar') returns the village variant.
Models.elementalLook(creatureModel, elemId) -> { update(dt, t, { speed, running, ridden }) }   // clones the model's materials once per (species, elem)
        // into a cache (as CRT _alphaLook does); fire: dark body, emissive orange-red mane/tail/hooves + flickering additive flame sprites on the mane;
        // frost: blue-white fur tint + ice-blue emissive rune marks on shoulders/flanks, ice eyes; thunder: emissive pulsing tusks + flickering additive
        // bolt sprites at the tusks, electric eyes; shadow: near-black violet body, glowing violet/blue eye sprites, dark translucent smoke sprites at the legs
        // + violet wisps. Additive sprites: fog:false, toneMapped:false, depthWrite:false (the alpha-eye sprite program).
Models.tintCreature(creatureModel, tint /* 'frost' | null */)   // swaps mesh materials to cached tinted clones (blue 0x9fd8ff lerp 0.45) and back
Models.createSummonFx() -> { group, active, play(x, y, z, size, colorHex, variant = 'summon' | 'ritual' | 'dismiss'), update(dt) -> bool }
        // ~1.6 s: ground rune circle (additive canvas runes), rising flame column, orbiting rune sprites; 'ritual' 3 s and taller; 'dismiss' collapses inwards
```
`MDL_RIDE.wolf` rider pose (30-models.js:870; seat at the scaled wolf seat). Creatures own two `createSummonFx()` instances (summon + ritual/dismiss).

### 21.8 Combat (60-combat)
- `elementalStrike(src, target, dmg, opts) -> res`: shadow → `Math.random() < 0.35` ⇒ dmg × 2.2, float „Kritisch! <n>“ (`'#b48cff'`, big); calls
  `G.creatures.damage(target, dmg, opts)`; frost and target alive → `applyStatus(target, 'slow', { k: 0.6, t: 4 })` + `_burstFrost` + float „Frost“
  (`CMB_FROST_TEXT`) + sound `frost`. Returns the damage result plus `crit`. Used by `_resolveMount` (60-combat.js:1390) when `m.elem` and by creature `_strike`.
- `CMB_MOUNT.wolf = { dmgMult: 1.6, reach: 1.6, arc: 0.9, maxHits: 1, knock: 4, stamina: 10, cooldown: 0.8 }` + remaining fields like `CMB_MOUNT_DEFAULT`.
- Ember trail (in `update`): if `G.creatures.summonedElemental()` is `fire`, alive and `running`, drop a patch every 0.6 m (ring of 24 `{x,y,z,t}`, life 2.5 s);
  each patch emits ember sparks (`CMB_PAL_SPARK`) and every 0.2 s applies `burn { dps: 8, t: 3, src: horse }` to wild, conscious creatures within
  1.1 m + radius; sound `flame` (quiet, ≥ 0.8 s apart) while trailing. Paused → frozen like the other pools.
- `lightningShockwave(src, x, y, z, radius) -> hits`: every alive, conscious, non-tamed creature within `radius` and not behind structures
  (`G.creatures.structureBetween(src, c)`) takes `src.dmgValue() × 2.2 × (1 − 0.5·d/radius)`, knockback 18 × the same falloff; never the player or tamed
  creatures. FX: own additive ring (expands 0 → radius in 0.45 s), 8 pooled jagged bolt lines (additive `LineBasicMaterial` 0xcfe8ff, ≈ 0.2 s flicker),
  spark burst, `G.player.shake(0.6)`, sound `thunder`. Objects created in `init()`.

### 21.9 Player (40-player)
Sensitivity (21.2), `timeSinceHurt`, `canFastTravel`, `fastTravel` (21.4); `_afterLoad` re-mounts when `c.canRide()`; `PLY_CAM_MOUNT.wolf = 6.2`,
`PLY_CAM_MOUNT_H.wolf = 1.0`; riding state `'wolf'` (model pose from Models).

### 21.10 Building comfort (70-building)
- `demolishAimed()` refund `Math.floor(cost × 0.8)` (`BLD_REFUND = 0.8`, 70-building.js:2099); notify text unchanged („<Name> abgerissen · +16 Holz, …“).
- Highlight: besides the outline `_hl` (now 0xff4a3a, opacity 0.75) a translucent box `_hlFill` (`name 'bld:aimedFill'`, `MeshBasicMaterial` 0xff3a2a, opacity
  pulsing 0.24–0.38 (v4 fix round; 0.12–0.22 was barely visible on dark wood), depthWrite false, renderOrder 11) with the same transform; blocked target (`_demolishBlock(p)` ≠ '') → colour 0xffb040.
  New field `aimedBlock` (reason string, '' = demolishable). Both hidden outside build mode. Build bar hint (ui.html:33) „<kbd>X</kbd> abreißen (80 %)“.

### 21.11 UI modals (90-ui)
Modal kinds add `'worldmap' | 'ritual' | 'summon'` (all via `_openModal`: `menuOpen`, `exitLock()` on open; `closeMenus()` re-locks; Escape / close button
closes). Views in `#ui-body`: `#view-worldmap` (21.4), `#view-ritual`, `#view-summon`. Methods: `openWorldMap()`, `openRitual(altar)`, `openSummonMenu()`, `summonKey()`.
- `#view-ritual` (title „Seelen-Ritual“, sub „Runen-Opferaltar“): short lore line; one card `.ritual-animal[data-cid]` per `ritualCandidates(altar.x, altar.z)`
  with species icon → form icon, form name + `desc`, tribute rows `.cost-row` per item and silver (`have/need`, class `ok`/`miss`), reason line,
  `button[data-act="ritual"][data-cid]` „Seelen-Ritual vollziehen“ (disabled unless `ok`); empty state „Führe ein gezähmtes Pferd, einen Wolf, Bären oder
  ein Mammut an den Altar (höchstens 12 m).“ plus a preview of the four forms. Refresh on `invChanged`, `walletChanged`, `creaturesChanged`,
  `elementalsChanged` and every 0.5 s. Result → `notify` (reason warn).
- `#view-summon` (title „Elementar-Gefährten“, compact panel): cards `.summon-card[data-cid]` with number badge 1–4, form icon, name, form name, level,
  hp bar, state („gerufen“ / „bereit“ / „erholt sich 0:42“), `button[data-act="summon"][data-cid]` „Rufen“ or, on the summoned one,
  `button[data-act="dismiss"][data-cid]` „Zurückschicken“. Choosing closes the menu.
- Companions tab: spirits listed with „Im Geisterreich“ + `data-act="summon"`; elementals show the form name instead of „gesattelt/ohne Sattel“.
  Tame menu of an elemental: no saddle slot, release replaced by `button[data-act="dismiss"]` „Ins Geisterreich schicken“.
  Mount HUD: ability label from `ELEMENTALS[sp].ability` when `elem` (wolf: hidden).
- Chest pane (90-ui.js:590-591): third button `button[data-act="put-similar"]` „Ähnliches einlagern“: moves every player inventory stack (slots 0..31)
  whose id already lies in the chest into it (`transferTo`); footnote „<n> Gegenstände eingelagert“ / „Nichts Passendes im Gepäck“ / „Kein Platz mehr“ (warn).

### 21.12 Assets
Icons (`iconSVG`): `rune_altar`, `elem_fire`, `elem_frost`, `elem_thunder`, `elem_shadow`, `summon`, `worldmap`, `travel`, `save_slot`, `file_export`,
`file_import`, `mouse`, `runestone`, `companion`. Sounds (AUD_SOUNDS + AUD_DEFS both): `summon` (epic: horn swell + rune chord + fire whoosh, ~2 s, prio 2),
`dismiss` (inward shimmer, ~1 s), `ritual` (deep drone/chant + bells, ~3.5 s, prio 2), `thunder` (crack + long rumble, prio 2, range 2.5), `frost`
(icy crackle/chime, gap 0.15), `flame` (soft fire whoosh, prio 0, gap 0.25), `parchment` (paper rustle), `travel` (rising whoosh).

### 21.13 Loop, events, debug
- `LOOP_SAVE_KEYS` += `'minimap'` (end); `LOOP_LOAD_ORDER` += `'minimap'` (end, after `creatures`). Frame/init order unchanged.
- Events (additions to §3): `'elementalsChanged'` (no payload) · `'ritualDone'` `{ creature, elem, x, z }` · `'playerTeleported'` `{ fromX, fromZ, x, z }`.
- `G.debug` adds `elemental(species = 'horse', dx = 4, dz = 0)` → tamed level-5 creature, bound without tribute, summoned; `altar()` → tp 3.5 m in front of
  the village altar facing it, returns the position; `revealAll()` (fog full); `slots()` → `[slotInfo(0..3)]`.

### 21.14 Tests (`node tests/local.cjs g4 g5 g6 g7`; prelude helpers `key`, `domClick`, `place`, `face`, …)
- **g4.js — saves**: `SaveFormat.slotKey(0..3)` keys; pause → `#pause-saves` → 4 rows, slots empty (load/delete disabled); level 5 + 345 silver + chest
  with items → `slot-save` 1 → `valkrym_slot_1` valid, row shows „Stufe 5“, „3 Goldmünzen 45 Hacksilber“, day, time; mutate (level, silver, inv, tp, pieces) →
  `slot-load` 1 restores all (pos ±1 m, chest contents), pause closed, autosave now level 5, `'loaded'` fired; overwrite and delete need the second click;
  `exportText()` wrapper fields + all `LOOP_SAVE_KEYS` incl. `minimap`; `#pause-export` downloads `valkrym-save.json` (stub `URL.createObjectURL` / anchor
  `click`); import roundtrip restores state + writes autosave; bare object accepted; invalid inputs (`''`, broken JSON, `[]`, wrong `format`, version 2,
  missing `world`, `inv` as object, > 8 MB) → `ok:false`, German reason, state snapshot identical, no `'loaded'`; import through `#save-file` with a
  `DataTransfer` File (await the FileReader) shows the reason in `#pause-status`; `loadSlot` with a modal open closes it; sensitivity slider 200 → `G.input.sensitivity
  2`, stored in `valkrym_settings_v1`, camera yaw change for a fixed `mouseDX` doubles, not part of the save; slot load keeps current mute/volume.
- **g5.js — world map**: M opens `'worldmap'` (menuOpen, lock released), M / Escape close, M ignored in pause / other modal; fog revealed at the player
  after 0.5 s, not 300 m away, revealed there after a tp + 0.5 s, `exploredShare` grows; POIs: village (travel), bed after `place('bed')`, boat after
  `G.boats.spawn`, companion after `debug.tame`, rumour after `G.creatures.revealAlpha()`, runestone only when revealed; fog survives save → mutate → load
  and an old save without `minimap` loads; travel by clicking the village POI (`cx/cy`) → confirm → `#worldmap-go` → after 1 s within 8 m of `village.travel`,
  modal closed, `'playerTeleported'`; travel while riding moves the mount; summoned elemental follows; bed travel lands within 4 m; combat block
  (wolf with `target='player'`, state `'chase'` within 40 m; or `applyDamage` < 8 s ago) → refused with reason, position unchanged; allowed again after
  8 s / without threat; refused in build mode and while swimming; screenshot.
- **g6.js — elementals**: village altar exists, its prompt „Runen-Opferaltar“, E opens `'ritual'`; for horse/bear/mammoth/wolf: tame near the altar, card shows
  have/need, missing tribute → button disabled and API refuses without taking anything, with tribute → `elem` set, exact items + silver consumed, XP, notify,
  `'ritualDone'`; ineligible reasons (unconscious, > 12 m, already elemental); stats: hp ×1.25, fire gallop top ≈ 15 × 1.35 m/s and stamina unchanged,
  frost bear takes 70 %, wolf scale 1.35 and E mounts without saddle, crit share ≈ 35 % over 200 strikes (25–45 %); frost hit → `slowT ≈ 4`, `speedMult()
  0.6`, expires; thunder stomp (Space while riding) damages wild creatures within 10 m, never the player/tamed; ember trail burns a boar; H: single bound
  summoned → H dismisses (gone from `list`, `boundElementals()[0].summoned === false`), H summons beside the player (≤ 9 m, on land); 2 bound → H opens
  `'summon'`, Digit2 summons the second, only one live; H while riding it → dismount + dismiss; in water → refused; lethal damage banishes (hp 30 %, rest);
  release refused; save → mutate → load restores `elem`, spirits, ids, re-mount without saddle; `rune_altar` piece placeable after unlock, E opens the
  same view; scene light count unchanged.
- **g7.js — comfort & keys**: build mode aims an own wall → `aimed`, `bld:aimedFill` visible red 0xff3a2a, blocked foundation → amber + `aimedBlock`;
  demolish workbench → exactly +16 Holz, +6 Stein, +4 Pflanzenfaser; chest „Ähnliches einlagern“ moves wood/stone but not fiber, full-chest footnote; pause
  has sensitivity row, slots view, Steuerung lists M/K/H; K toggles mute (M does not), M opens map (no mute), H without elementals only notifies, V still
  cutaway, Escape closes map / summon / ritual and steps back from the slots view; K works in pause and on the title; pointer lock: stub
  `G.input.exitLock/requestLock` counters → every new modal (map, ritual, summon, pause slots view, file dialog via `#pause-import`) released on open and
  re-requested on close.

### 21.15 As built (v4 integration; amendments to 21.1–21.14 — details in notes/<module>.md „v4“)
**Core** — `SaveFormat.validate`: a required section that is `null` counts as missing („… fehlt.“); optional sections may be `null` (the loop writes
`null` for a system whose serialize is missing); a wrapper whose `data` is not a plain object → „Die Datei enthält keinen VALKRYM-Spielstand.“ (checked
after the wrapper version); whitespace-only text = empty; a leading UTF-8 BOM is stripped. `ELEMENTALS` is read-only by convention (not frozen: writes to a
frozen object throw in module code); every entry carries every field (`ember`/`frost`/`thunder` `null` where they do not apply, wolf `ability: null`).
`rune_altar` is appended last in `BUILD_PIECES` (build-bar order of older pieces unchanged). Engram costs now total 111 (all unlockable at level 17).
**Icons** — `travel` is its own icon (the old alias `travel → voyage` is gone; the captain keeps `voyage`); extra legend icons `player`, `home`, `fog`
(+ tolerant aliases, e.g. `altar`, `map`, `elemental`, `unexplored`).
**Audio** — priorities the contract left open: `travel`, `dismiss` prio 2; `frost`, `parchment` prio 1. A replay inside a sound's gap returns false (rate limit).
**World** — village altar at candidate A (−104.5, 383.5) as specified. Its interaction uses `d² < 12.6` (not 12.25: `G.debug.altar()` stands exactly 3.5 m
away) and |Δy| < 3 m above / 2 m below. The altar prop stays its own object in the village group (glow/flare driven by the world, like the quest stone);
its solids/blockers are registered exactly as `put()` would. Fallback solid circle r 2.0 when the model reports none.
**Models** — rune altar: extra anchors `front`, `bowl`; handle extras `variant`, `runeMaterials`; the `piece` variant is the village geometry scaled
(0.59 / 0.667 / 0.59), solid r 1.15, no shadow proxy (its meshes cast). `elementalLook` never returns null: unknown element / invalid model → frozen no-op
handle `{ elem:null, update, dispose }`; every handle has `dispose()` (also clears a frost tint applied on top). Off-table species/element pairs get a
generic glow dressing. `createSummonFx()` draws once at a tiny scale on creation (shader warm-up), then hides.
**Player** — `fastTravel` with no free spot within 8 m returns false and notifies „Am Ziel ist kein freier Platz – die Reise ist nicht möglich.“ (warn);
without `G.combat.inCombat` the combat refusal falls back to `timeSinceHurt() < 8`. The debug `teleport()` does not emit `'playerTeleported'`.
**Creatures** — `CRT_RIDE.wolf.pivot = 0.32` (the contract's 3.2 is a typo: `pivot` is the minimum speed factor while turning, `clamp(…, pivot, 1)`;
`drive` also caps it at 1). `ritualCandidates` lists animals up to 30 m (`CRT_RITUAL_LIST`) so „Zu weit vom Altar entfernt“ can appear; only ≤ 12 m can be
`ok`; entries carry an extra `dist`. `performRitual(c, x, z, opts)` — `opts.free === true` skips tribute + distance (debug/tests). A banishing hit returns
`{ …, killed:false, banished:true }`. `summonElemental(id)` of the already summoned one → `{ ok:true }` unchanged. Extra refusal texts: „Im Tod kannst du
keinen Gefährten rufen.“, „Dieser Gefährte ist nicht an deinen Runen-Talisman gebunden.“, „Die Beschwörung ist misslungen.“, „Kein Elementar-Gefährte ist
gerufen.“ (failed API calls play `error`). The 2 s cooldown starts only on a successful summon. A dismiss / banish requested while the creature loop runs
is deferred to right after the loop (the call already returns `{ ok:true }`). Dismiss notifies kind `info`, summon kind `tame`; the ritual plays `ritual`
at once and `summon` 1.6 s later. `_teleportToPlayer` also rejects spots `G.world.collide` pushes. Tamed / knocked-out / alpha records always write `elem`.
**Combat** — the crit float is „Kritisch! <n>“ (`#b48cff`); 90-ui shows text starting with „Kritisch“ big. Bolts are pooled `LineSegments` with two strands
(+ 4 sparks each; 1-px lines vanish in daylight). `lightningShockwave` counts a creature inside when its body edge is within the radius (falloff from the
centre distance) and gives 2 beastmaster XP per hit when `src` is the player's mount. Ember trail: ≤ 4 patches per frame along the path, a jump > 12 m
restarts it, never on water; with the fixed ring of 24 × 0.6 m a full fire gallop (≈ 20 m/s) recycles patches after ≈ 0.7 s (trail ≈ 14 m long).
**Building** — refund `Math.floor(cost × 0.8 + 1e-9)` (epsilon only against 0.8's binary rounding; workbench 16/6/4, palisade 9). `aimedBlock` comes from
`_demolishBlock` only (a chest whose contents would not fit still shows red). If `Models.createRuneAltar` is missing/throws, a procedural stand-in altar
(same `update` interface) is used. The altar ghost is built on first selection (like the karve ghost). `'ritualDone'` without finite x/z falls back to
`creature.pos`.
**Minimap** — fog reveal runs only while `G.state.started`. Region labels are drawn above the fog with opacity 0.3 + 0.7 × explored share around them.
At normal map sizes the village altar sits on the rim of the village badge along its true bearing (POI `cx/cy` = drawn position, `x/z` = world). Extras:
`revealAll()` (→ 1), `clearFog()`, optional 4th arg `aux` of `MAP_buildBase`, margin decoration (title, longship, rune seal, „Nordmeer“). POI ids:
`'player'`, `'village'`, `'altar:village'`, `'altar:<piece uid>'`, `'bed:<i>'` (home bed: kind `'home'`), `'boat:<id>'`, `'creature:<id>'`,
`'runestone:<id>'`, `'rumor'`; player label „Du“, altars „Runen-Opferaltar“.
**UI** — Escape with the travel question open closes only the question (second Escape closes the map); in pause sub-views Escape returns to the main view.
The travel question moves to the top edge when the target lies in the southern half. The ritual modal closes after a successful ritual (failure: reason
notified). Summon menu: „Rufen“ is disabled while a spirit rests; the menu closes after any action. Slot overwrite/delete arm on the first click
(„Überschreiben?“ / „Wirklich löschen?“); empty slot rows use class `vacant` (`.empty` is a global rule). A successful title import starts the game at once;
failures show in `#start-status.bad` / red `#pause-status`. Export revokes its object URL after 1.5 s. `#ui-fade` z-index 34 (above HUD/modal/pause, below
the death screen 35 and `#ui-tip` 60). Tame-view header of an elemental „Elementar-Gefährte · <Form> · Stufe L“; „1 Gegenstand eingelagert“ (singular).
**Loop** — `loadSlot(0)` without an autosave notifies „Keine automatische Sicherung vorhanden“; `importText` before ready / while loading →
`{ ok:false, reason:'Das Spiel lädt noch – bitte einen Moment warten.' }`. Integration fix: after a slot-0 load (`load()`, „Saga fortsetzen“, `loadSlot(0)`)
the per-machine settings record re-applies volume / mute over the save's `audio` section (a mute set on the title screen survives „Fortsetzen“).
**Fix round (visual review)** — world map: boats drawn as the legend's brown karve; small POIs under the player arrow are moved out to a ring around it (POI `cx/cy` = drawn position). Demolish fill pulses 0.24–0.38 (21.10). Slot rows wrap the description, play time < 60 s „Spielzeit < 1 min“. Ritual cards of bound animals show no tribute rows. `MDL_RIDE.wolf` knees drawn up.
**Tests** — tests/s5.js expects the 80 % refund (palisade +9 Holz); tests/village/v3.js forces item loot for its full-bag check (a roll of only Hacksilber
legitimately opens with a full bag → was ≈ 23 % flaky); tests/regress/ru1-start.cjs labels say K. The v4 scenarios g4–g7 (21.14) exist (tests/gameplay/g4.js … g7.js) and cover the final fix round too.
Flaky in the integration runs (each passed on rerun): r13 pack-of-three (known); 4a „horse gallops“ (once: the ridden horse stood still in front of
a wooden structure, speed 0); g2 „companion follows back out through the door“ (timing).
**Final fix round (review of g4–g7)** — amendments:
- *Saves (21.2)*: undo copy `valkrym_save_prev` (per machine, never exported): `G.save.backupAuto()` stores the running game (title: the stored
  autosave) before `load()` while started, `loadSlot`, `importText`, `GameLoop.start({ slot > 0 })`, a new saga from the title and „Neue Saga“ replace the autosave;
  `prevInfo()` / `restorePrev()` (swap, started only); the pause slots view shows it as an extra row `.ss-prev` „Stand vor dem letzten Laden“ with
  `button[data-act="slot-restore"]` „Wiederherstellen“ below the four `.save-slot` rows. A quota error on the autosave drops the copy and retries.
  `loadSlot(i)` and `load({ slot > 0 })` use strict `SaveFormat.validate` (refusal „Slot n ist beschädigt: <reason>“, warn, nothing applied);
  `slotInfo` marks such a slot `bad: <reason>` (row „Beschädigt – …“, „Laden“ disabled, not offered on the title). „Saga fortsetzen“ stays lenient.
  The title import pins this machine's sound first (`storeSettings()`), so a file's `audio` section never changes volume / mute.
  `SaveFormat`: numeric-string versions count as numbers, the size limit is the UTF-8 byte length, `summary` gives `t = 0` for an invalid date
  and caps `play` at 1e8 s. Confirm texts: pause „Wirklich neu beginnen? Die automatische Sicherung wird gelöscht – deine Slots bleiben
  erhalten.“, title „Die automatische Sicherung (…) wird überschrieben – deine Slots bleiben erhalten. Wirklich neu beginnen?“.
- *Fast travel (21.4)*: `timeSinceHurt()` counts hits only (creature / projectile / plain `applyDamage(n)`); fall damage
  (`applyDamage(n, { noHit: true })`) and raw meat do not block travel. Riding an animal through water deeper than 0.6 m → „Nicht im Wasser.“.
  An arrival more than 1 m from the target faces the target (beds: no longer yaw 0 into a wall). The fade is bound to its map session: closing
  the map (Esc / M / death / pause) or reopening it (M, M) before full black cancels the travel and fades straight back. POIs may carry `hr`
  (drawn radius; village badge, rumour) — `worldMapHit` uses `max(14, hr)`. „Strand der Ankunft“ sits at spawn + 36 m.
- *Elementals (21.6 / 21.7)*: the ritual returns a worn saddle (bag, else the animal's pack); `equipSaddle` refuses elementals; an elemental from
  an older save that still wears one can take it off in its tame view. Creatures own **three** `createSummonFx` instances; a running 'ritual'
  effect is never the one restarted while another instance can be taken. A spirit record repeating a live / resting id is skipped but its pack
  is merged into that animal. Burns of a dismissed fire horse's trail credit the player.
- *Comfort (21.10 / 21.11)*: a chest with contents is torn down only if contents + refund fit together („Inventar voll – Inhalt und Material der
  Truhe passen nicht ins Gepäck“; highlight stays red). „Ähnliches einlagern“ leaves tools / weapons on the hotbar. Ritual card subtitles wrap.
- Known, accepted: the first world-map draw at a new size costs ≈ 40 ms at DPR 2 (layer rebuild; steady state 4–6 ms). H inside a closed hut is
  refused with the „kein Platz“ text (spot needs a free line from the player). `_findTravelSpot` has no reachability check beyond „free within 8 m“.

---------------------------------------------------------------------------------------------------

## 22. v5: Runenmagie (Talentbaum, Mana, Zauber, Kombos, Runen-Gelehrter, Portal) — BINDING

A WoW-style rune-mage layer: (A) 3 talent trees × 7 tiers in a new character-menu tab „Runenmagie“, 1 talent point per level (derived,
so retroactive), (B) mana + 12 spells (ranks I–IV) cast from a 4-slot spell bar on the keys labelled **Z U G Y**, (C) the Frost→Blitz combo
„Supraleiter“, (D) craftable rune staffs with sockets, socket runes, rank tomes as rare loot (guarded runestone chests, alphas), (E) the
Runen-Gelehrter NPC + a sealed rune portal in Kattegat (respec, socketing, ranks, dungeon preview), (F) Mana-Met in the tavern.
§0 stays in force: German UI text, **no new lights** (glow = emissive / `MeshBasicMaterial` / `LineBasicMaterial` / additive sprites with
`fog:false, toneMapped:false, depthWrite:false`), no per-frame allocation, every pool built once in `init()` (and drawn once at tiny scale to
warm up shaders, §21.15), nothing may throw or warn, every `deserialize` clears first and tolerates missing fields, pointer lock never required.
New top-level names: core adds **`MAGIC, MAGIC_TREES, TALENTS, SPELLS, SOCKET_RUNES, RUNE_STAFFS, RUNE_DUNGEONS`** (shared, read-only by
convention, not frozen); the new fragment **`src/65-magic.js`** (TAG **`MAG_`**) declares **`RuneMagicSystem`** (→ `G.magic`); everything
else is TAG-prefixed. Deviations → notes/<module>.md „v5“ (§18); the magic owner creates notes/65-magic.js.md.

**Mapping notes** (deviations from the suggested mapping): all pure tables (talents, spells, staffs, socket runes, dungeons, new items,
recipes, engrams, `MAGIC` constants) live in **core** (like every v1–v4 table) so 65-magic, 90-ui, 20-world, 50-creatures share them.
**Mana storage** (`player.mana`, `spendMana`, `addMana`, save field) is in **40-player**, but the **regen tick and every formula** (max mana,
regen rate, costs) are in **65-magic** (it owns talents, staff and buffs that drive them) — the player only stores/clamps. Talent state,
ranks, staff + sockets, spell bar, cooldowns, casting, combos, timed self effects, ravens and all spell FX are **65-magic**. 60-combat
exposes **public hit helpers** (`aimHit`, `segmentHit`, `spellHit`, `shockwave`) and three `damagePlayer` hooks instead of each spell
re-implementing collision (its `_aimPoint` misses player buildings; `lightningShockwave('player')` deals 0, §21.8). Spirit wolves are
**transient Creatures in 50-creatures** (AI, collision, damage reuse) but **not in `_tamed`**; the ravens are **not** creatures (magic-owned FX
agents, model from 30-models). The staff is **not** a `player.equip` slot (inventory slots only hold `{id,count}`; sockets need state) →
`G.magic.staff`. 80-crafting gets only data-near changes (inn offer, buff `mana`, level-up text); respec is paid through its wallet API.
Layout-aware keys need a small **core InputManager** extension (`pressedChar`/`consumeChar`): the key labelled Z is `KeyY` on QWERTZ and
`KeyZ` on QWERTY, and Y is the other one, so code aliasing cannot work. „Bewachte Runenstein-Truhen“ did not exist: 20-world makes the
runestone chests **refill every 2 days** and **spawn guards** (50-creatures) — otherwise only 7 tomes would ever exist (the world has 7 chests).

### 22.1 Ownership

| File | Adds |
|---|---|
| `00-core.js` | tables 22.2–22.6, items/recipes/engrams 22.7, `CORE_TYPE_ORDER` + `staff/rune/tome`, InputManager chars 22.9, `SaveFormat` optional `magic`, `G.magic: null` slot |
| `05-icons.js` | icons 22.17 |
| `10-audio.js` | sounds 22.17 |
| `20-world.js` | scholar + portal (layout, models, solids/blockers, interaction kinds 9/10, animation, nameplate), chest loot/refill/guards, save field `treasureDay` (22.13) |
| `30-models.js` | scholar villager, `createRunePortal`, `createNameplate`, `createRuneStaff`, Viking `setStaff`/`castGlow`/`'cast'`, `spiritLook`, `createRaven`, `iceArmorLook` (22.14) |
| `40-player.js` | mana storage + API + save, Mana-Met drink, `castAnim`, `faceCamera`, staff on the model (22.11) |
| `50-creatures.js` | `chill` status, `heal()`, Seelenstärke on elementals, transient spirit wolves, chest guards, alpha rare loot (22.12) |
| `55-boats.js` | nothing |
| `60-combat.js` | `aimHit`, `segmentHit`, `spellHit`, `shockwave`, `damagePlayer` hooks H1–H3 (22.10) |
| `65-magic.js` (NEW) | `RuneMagicSystem` (22.8): talents, points, ranks, staff/sockets, bar, input, casting, mana regen, effects, combos, FX pools, ravens, save `magic` |
| `70-building.js` | nothing |
| `80-crafting.js` | inn offer `mana_mead`, buff `mana`, level-up text (22.15) |
| `85-minimap.js` | world-map + corner POIs scholar/portal, `transient` guard (22.16) |
| `90-ui.js`, `ui.html`, `ui.css` | tab `magic`, modal `scholar`, HUD mana bar + spell bar, tooltips, buff badges, texts (22.16) |
| `99-loop.js` | construct/init/frame/save registration, debug helpers, tests g8–g11 (22.18, 22.19) |

### 22.2 Core: `MAGIC` constants (pure; read-only)
```js
const MAGIC = {
  KEYS: ['z', 'u', 'g', 'y'],          // spell-bar slot i ← character KEYS[i] (layout-aware, 22.9); labels 'Z','U','G','Y'
  BAR: 4, GCD: 0.5, AVATAR_LANCE_GAP: 0.2,
  MANA_BASE: 100, MANA_PER_LEVEL: 2,  // maxMana = 100 + 2·(level−1) + stats.maxMana
  REGEN_OOC: 4, REGEN_COMBAT: 1.5, MANA_BUFF: 1.5,   // per second; in combat = G.combat.inCombat()
  LEVEL_DMG: 0.02,                    // levelMult = 1 + 0.02·(level−1) on spell damage, heals, absorbs
  RANK_FX: [1, 1.2, 1.45, 1.75],      // FX scale per rank I..IV (also particle counts ×)
  RANK_COST: [1, 1.1, 1.2, 1.3],      // mana cost × per rank
  RANK_REQ: [null, null, { tomes: 1, level: 12 }, { tomes: 2, level: 22 }, { tomes: 3, level: 34 }],   // index = target rank
  TIER_POINTS: 5,                     // tier t needs 5·(t−1) points spent in that tree (T7 = the 31st point)
  RESPEC_GOLD: [1, 3, 5, 10],         // n-th respec (respecs = 0,1,2,≥3) costs gold × 100 Hacksilber
  SCHOLAR_REACH: 6,                   // socket / unsocket / respec only within 6 m of village.scholar (or opts.free)
  CRIT_CAP: 0.6, COST_MIN: 0.4, COST_MAX: 1.5, CD_MIN: 0.5, SLOWK_MIN: 0.2, FALLOFF_MAX: 0.95,
  BASE: { lightningDmg: 1, frostDmg: 1, natureDmg: 1, healPower: 1, allDmg: 1, crit: 0.05, lightningCrit: 0, frostCrit: 0,
    critMult: 1.5, superMult: 1.0, superRadius: 4, costMult: 1, lightningCost: 0, maxMana: 0, regenMult: 1, combatRegen: 1,
    cdMult: 1, lightningCdMult: 0, frostCdMult: 0, cd_bolt: 0, cd_heal: 0, lightningRange: 0, chainJumps: 3, chainFalloff: 0.8,
    lightningStun: 0, overload: 0, novaRadius: 0, novaKnock: 1, stormT: 0, chillT: 5, slowK: 0.5, armorAdd: 0, chillWeaken: 0,
    shieldMult: 1, shieldExplode: 0, blizzardRadius: 0, blizzardT: 0, avatarT: 0, thornsReflect: 0, thornsMana: 0,
    elemHp: 1, elemDmg: 1, elemRegen: 0, wolfT: 0, wolfPower: 1, ravenT: 0, ravenHeal: 1 }
};
```
**Stats rule**: `stats[k] = BASE[k] + Σ rank·v` over every talent `fx` entry `{k, v}` + every socketed rune's `fx` + the staff's `fx`
(all additive). Clamps at use: costMult(+lightningCost for lightning spells) ∈ [0.4, 1.5]; `cdMult + elemCdMult` ≥ 0.5; `slowK` ≥ 0.2
(it is the creature's speed factor); `chainFalloff` ≤ 0.95; total crit ≤ 0.6. Unknown `k` → ignored.

### 22.3 Core: trees and talents
`MAGIC_TREES = [{ id, name, god, role, sub, color, elem, icon, desc, talents: [ids, tier-major order — filled by a core post-pass] }]`:

| id | name | sub | color | elem | icon | desc |
|---|---|---|---|---|---|---|
| `thunder` | Pfad des Donners | Thor · Zerstörung | `#ffd35a` | `lightning` | `tree_thunder` | „Thors Zorn in deinen Runen: Blitze, die springen, Schockwellen und der Himmelssturm von Ragnarök.“ |
| `frost` | Pfad des Frosts | Ymir · Kontrolle & Schutz | `#7fd0ff` | `frost` | `tree_frost` | „Ymirs Eis bremst jeden Feind: Eislanzen, Frostschild, Blizzard und der Gletscher-Avatar.“ |
| `spirit` | Pfad der Natur & Geister | Freyja & Odin · Heilung & Beschwörung | `#8fdc7a` | `nature` | `tree_spirit` | „Freyjas Leben und Odins Geister: Heilung, Dornen, Geisterwölfe und Walküren-Raben.“ |

`TALENTS[id] = { id, tree, tier (1..7), col (0..3), max, name, icon, spell: spellId|null, req: talentId|null (must be MAXED; drawn as an
arrow), fx: [{ k, v, t /* German label */, u /* '%' | 's' | 'm' | '' */ }], desc /* German tooltip */ }`. Column 1 is the **spine** of the
actives (T1, T3, T5, T7); col 1 stays empty on T2/T4/T6 so the spine arrows run straight. Actives are `max 1`, `fx: []`, `spell` set.
Display of `fx`: `u '%'` → `+v·100·rank %` („+8 % Blitzschaden“), `'s'` seconds, `'m'` metres, `''` plain (negative values show „−“).

**Pfad des Donners** (ranks T1–T6 = 50)

| T·c | id | name | max | fx per rank | req | desc (tooltip) |
|---|---|---|---|---|---|---|
| 1·0 | `th_wrath` | Donnerzorn | 5 | lightningDmg +0.04 „Blitzschaden“ %, crit +0.02 „kritische Trefferchance“ % | — | „+4 % Blitzschaden und +2 % kritische Trefferchance pro Rang.“ |
| 1·1 | `th_bolt` | Blitzschlag | 1 | spell `bolt` | — | „Erlernt Blitzschlag: ein schneller Blitzstrahl auf dein Ziel.“ |
| 1·2 | `th_swift` | Mjölnirs Eile | 3 | cd_bolt −0.1 „Abklingzeit Blitzschlag“ s | — | „Verkürzt die Abklingzeit von Blitzschlag um 0,1 s pro Rang.“ |
| 2·0 | `th_focus` | Sturmfokus | 3 | lightningCost −0.05 „Manakosten der Blitzzauber“ % | — | „Deine Blitzzauber kosten 5 % weniger Mana pro Rang.“ |
| 2·2 | `th_reach` | Weitblick der Asen | 2 | lightningRange +5 „Reichweite der Blitze“ m | — | „+5 m Reichweite für Blitzschlag und Kettenblitz pro Rang.“ |
| 2·3 | `th_charge` | Gewitterladung | 5 | maxMana +6 „maximales Mana“ '' | — | „+6 maximales Mana pro Rang.“ |
| 3·0 | `th_arc` | Springende Funken | 3 | chainFalloff +0.05 „Schaden je Sprung“ % | — | „Kettenblitz verliert pro Sprung 5 % weniger Schaden pro Rang.“ |
| 3·1 | `th_chain` | Kettenblitz | 1 | spell `chain` | `th_bolt` | „Erlernt Kettenblitz: springt auf bis zu 3 weitere Gegner über.“ |
| 3·2 | `th_static` | Statische Fessel | 3 | lightningStun +0.15 „Betäubung durch Blitze“ s | — | „Blitztreffer lähmen Gegner 0,15 s pro Rang.“ |
| 4·0 | `th_storm` | Sturmgewalt | 5 | critMult +0.1 „kritischer Schaden“ % | — | „Kritische Treffer deiner Runenzauber verursachen 10 % mehr Schaden pro Rang.“ |
| 4·2 | `th_overload` | Überladung | 3 | overload +0.04 „Chance auf Überladung“ % | — | „4 % Chance pro Rang, dass ein Blitzzauber sein Mana zurückgibt.“ |
| 4·3 | `th_conduit` | Leiter des Donners | 2 | chainJumps +1 „Kettenblitz-Sprünge“ '' | `th_charge` | „+1 Kettenblitz-Sprung pro Rang.“ |
| 5·0 | `th_rumble` | Grollender Himmel | 3 | novaRadius +1 „Radius der Donnernova“ m, novaKnock +0.15 „Rückstoß“ % | — | „Donnernova: +1 m Radius und 15 % mehr Rückstoß pro Rang.“ |
| 5·1 | `th_nova` | Donnernova | 1 | spell `nova` | `th_chain` | „Erlernt Donnernova: eine elektrische Schockwelle um dich, die Feinde zurückstößt.“ |
| 5·2 | `th_thunderer` | Thors Segen | 2 | superMult +0.25 „Supraleiter-Bonusschaden“ % | — | „Supraleiter-Explosionen verursachen 25 % mehr kritischen Bonusschaden pro Rang.“ |
| 6·0 | `th_echo` | Echo des Donners | 3 | lightningCdMult −0.08 „Abklingzeit der Blitzzauber“ % | — | „Alle Blitzzauber laden 8 % schneller pro Rang.“ |
| 6·2 | `th_fury` | Asgards Wut | 5 | lightningDmg +0.03 „Blitzschaden“ %, stormT +0.4 „Dauer des Himmelssturms“ s | — | „+3 % Blitzschaden pro Rang; Ragnarök tobt 0,4 s länger pro Rang.“ |
| 7·1 | `th_ragnarok` | Ragnarök-Himmelssturm | 1 | spell `storm` | `th_nova` | „Ultimative Kraft: ein gewaltiges Gewitter über dem Zielgebiet mit massiven Blitzeinschlägen.“ |

**Pfad des Frosts** (ranks T1–T6 = 50)

| T·c | id | name | max | fx per rank | req | desc |
|---|---|---|---|---|---|---|
| 1·0 | `fr_precision` | Eiskalte Präzision | 5 | costMult −0.04 „Manakosten“ %, frostDmg +0.03 „Frostschaden“ % | — | „−4 % Manakosten aller Runenzauber und +3 % Frostschaden pro Rang.“ |
| 1·1 | `fr_lance` | Eislanze | 1 | spell `lance` | — | „Erlernt Eislanze: ein Eissplitter, der das Ziel unterkühlt und 5 s um 50 % verlangsamt.“ |
| 1·2 | `fr_bite` | Frostbiss | 3 | chillT +0.5 „Dauer der Unterkühlung“ s | — | „Unterkühlung und Verlangsamung halten 0,5 s länger pro Rang.“ |
| 2·0 | `fr_rime` | Raureif | 3 | slowK −0.05 „Verlangsamung“ % (shown positive: „+5 % Verlangsamung“) | — | „Deine Verlangsamung wird um 5 % pro Rang stärker.“ |
| 2·2 | `fr_shards` | Splitterndes Eis | 5 | frostCrit +0.03 „kritische Trefferchance (Frost)“ % | — | „+3 % kritische Trefferchance für Frostzauber pro Rang.“ |
| 2·3 | `fr_ward` | Winterhaut | 3 | armorAdd +0.03 „Rüstung“ % | — | „+3 % Rüstung pro Rang.“ |
| 3·0 | `fr_glacier` | Gletscherhaut | 3 | shieldMult +0.15 „Absorption des Frostschilds“ % | — | „Frostschild absorbiert 15 % mehr Schaden pro Rang.“ |
| 3·1 | `fr_shield` | Frostschild | 1 | spell `shield` | `fr_lance` | „Erlernt Frostschild: ein Eispanzer, der Schaden absorbiert.“ |
| 3·2 | `fr_shatter` | Berstendes Eis | 2 | shieldExplode +0.5 „Explosionsschaden des Schilds“ % | — | „Zerbricht dein Frostschild, explodiert er und trifft Feinde im Umkreis von 6 m mit 50 % seiner Absorption pro Rang als Frostschaden (unterkühlt sie).“ |
| 4·0 | `fr_cold` | Klirrende Kälte | 5 | frostDmg +0.04 „Frostschaden“ % | — | „+4 % Frostschaden pro Rang.“ |
| 4·2 | `fr_veins` | Eisige Adern | 3 | frostCdMult −0.06 „Abklingzeit der Frostzauber“ % | — | „Alle Frostzauber laden 6 % schneller pro Rang.“ |
| 4·3 | `fr_permafrost` | Permafrost | 2 | chillWeaken +0.10 „weniger Schaden von Unterkühlten“ % | `fr_ward` | „Unterkühlte Gegner fügen dir 10 % weniger Schaden zu pro Rang.“ |
| 5·0 | `fr_hail` | Hagelsturm | 3 | blizzardRadius +0.5 „Radius des Blizzards“ m, blizzardT +0.5 „Dauer des Blizzards“ s | — | „Blizzard: +0,5 m Radius und +0,5 s Dauer pro Rang.“ |
| 5·1 | `fr_blizzard` | Blizzard – Zorn von Niflheim | 1 | spell `blizzard` | `fr_shield` | „Erlernt Blizzard: 5 s Eissplitterregen über dem Zielgebiet.“ |
| 5·2 | `fr_conduct` | Kältebrücke | 2 | superRadius +1 „Radius der Supraleiter-Explosion“ m, superMult +0.15 „Supraleiter-Bonusschaden“ % | — | „Supraleiter: +1 m Explosionsradius und +15 % Bonusschaden pro Rang.“ |
| 6·0 | `fr_heart` | Ymirs Herz | 3 | avatarT +1 „Dauer des Gletscher-Avatars“ s, maxMana +5 „maximales Mana“ '' | — | „Gletscher-Avatar hält 1 s länger, +5 maximales Mana pro Rang.“ |
| 6·2 | `fr_eternal` | Ewiges Eis | 5 | frostDmg +0.02 „Frostschaden“ %, armorAdd +0.02 „Rüstung“ % | — | „+2 % Frostschaden und +2 % Rüstung pro Rang.“ |
| 7·1 | `fr_avatar` | Gletscher-Avatar | 1 | spell `avatar` | `fr_blizzard` | „Ultimative Kraft: 15 s lang ein eisgepanzerter Runenkrieger – +50 % Rüstung, Eislanzen ohne Abklingzeit.“ |

**Pfad der Natur & Geister** (ranks T1–T6 = 51)

| T·c | id | name | max | fx per rank | req | desc |
|---|---|---|---|---|---|---|
| 1·0 | `sp_bloom` | Freyjas Gabe | 5 | healPower +0.05 „Heilung“ % | — | „+5 % Heilung pro Rang.“ |
| 1·1 | `sp_heal` | Heilende Runen | 1 | spell `heal` | — | „Erlernt Heilende Runen: stellt sofort Leben und Ausdauer wieder her.“ |
| 1·2 | `sp_soul` | Seelenstärke | 5 | elemHp +0.06 „Leben der Gefährten“ %, elemDmg +0.06 „Schaden der Gefährten“ % | — | „+6 % Leben und Schaden für beschworene Elementar-Gefährten und Geisterwölfe pro Rang.“ |
| 2·0 | `sp_wellspring` | Quelle des Mímir | 3 | regenMult +0.10 „Mana-Regeneration“ % | — | „+10 % Mana-Regeneration pro Rang.“ |
| 2·2 | `sp_bark` | Rindenhaut | 3 | thornsReflect +0.05 „Reflexion der Dornen-Aura“ % | — | „Die Dornen-Aura reflektiert 5 % mehr Schaden pro Rang.“ |
| 2·3 | `sp_bond` | Seelenband | 3 | elemRegen +0.005 „Regeneration der Gefährten /s“ % | — | „Dein Elementar-Gefährte und deine Geisterwölfe regenerieren 0,5 % ihres Lebens pro Sekunde pro Rang – auch im Kampf.“ |
| 3·0 | `sp_leech` | Blutrunen | 3 | thornsMana +1 „Mana pro erlittenem Treffer“ '' | — | „Die Dornen-Aura gibt dir 1 Mana mehr pro erlittenem Treffer pro Rang.“ |
| 3·1 | `sp_thorns` | Lebensentzug – Dornen-Aura | 1 | spell `thorns` | `sp_heal` | „Erlernt die Dornen-Aura: reflektiert Nahkampfschaden, entzieht Leben und schenkt dir im Kampf Mana.“ |
| 3·2 | `sp_renew` | Erneuerung | 3 | cd_heal −1 „Abklingzeit Heilende Runen“ s | — | „Verkürzt die Abklingzeit von Heilende Runen um 1 s pro Rang.“ |
| 4·0 | `sp_grove` | Hain der Vanir | 5 | healPower +0.03 „Heilung“ %, natureDmg +0.03 „Naturschaden“ % | — | „+3 % Heilung und +3 % Naturschaden pro Rang.“ |
| 4·2 | `sp_pack` | Rudelführer | 3 | wolfT +2 „Dauer der Geisterwölfe“ s, wolfPower +0.05 „Stärke der Geisterwölfe“ % | — | „Geisterwölfe bleiben 2 s länger und sind 5 % stärker pro Rang.“ |
| 4·3 | `sp_ancestors` | Ruf der Ahnen | 2 | elemHp +0.05 „Leben der Gefährten“ %, elemDmg +0.05 „Schaden der Gefährten“ % | `sp_bond` | „+5 % Leben und Schaden für Elementar-Gefährten und Geisterwölfe pro Rang.“ |
| 5·0 | `sp_moon` | Mondlicht | 3 | combatRegen +0.2 „Mana-Regeneration im Kampf“ % | — | „+20 % Mana-Regeneration im Kampf pro Rang.“ |
| 5·1 | `sp_wolves` | Ruf der Geisterwölfe | 1 | spell `wolves` | `sp_thorns` | „Erlernt Ruf der Geisterwölfe: zwei leuchtende Geisterwölfe kämpfen 25 s an deiner Seite.“ |
| 5·2 | `sp_fenrir` | Fenrirs Blut | 2 | wolfPower +0.15 „Stärke der Geisterwölfe“ % | — | „Geisterwölfe haben 15 % mehr Leben und Schaden pro Rang.“ |
| 6·0 | `sp_valkyrie` | Walkürenruf | 3 | ravenT +1 „Dauer des Rabenschwarms“ s, ravenHeal +0.1 „Heilung der Raben“ % | — | „Rabenschwarm: +1 s Dauer und +10 % Heilung pro Rang.“ |
| 6·2 | `sp_odin` | Odins Weisheit | 5 | maxMana +5 „maximales Mana“ '', healPower +0.02 „Heilung“ % | — | „+5 maximales Mana und +2 % Heilung pro Rang.“ |
| 7·1 | `sp_ravens` | Odins Rabenschwarm & Seelenpakt | 1 | spell `ravens` | `sp_wolves` | „Ultimative Kraft: Walküren-Rabengeister greifen deine Feinde an und heilen dich und deine Gefährten unablässig.“ |

Passive icons (`icon` field): `tal_power` (wrath, cold, fury, eternal, grove), `tal_crit` (storm, shards), `tal_mana` (charge, heart, odin,
focus, precision), `tal_regen` (wellspring, moon, leech), `tal_cd` (swift, echo, veins, renew), `tal_range` (reach, arc, conduit), `tal_stun`
(static, rime, bite), `tal_armor` (ward, glacier, permafrost), `tal_burst` (overload, thunderer, conduct, shatter, rumble, hail), `tal_heal`
(bloom), `tal_soul` (soul, bond, ancestors), `tal_summon` (pack, fenrir, valkyrie), `tal_thorns` (bark). Actives use the spell icon.

### 22.4 Core: `SPELLS` (ranks I..IV as arrays index 0..3)
`SPELLS[id] = { id, name, tree, talent, elem: 'lightning'|'frost'|'nature', kind, icon, color, cost, cd, range, ...rank arrays, desc }`.
All spells are **instant** (no cast bar); the ultimates have a built-in wind-up in their effect. Sound = `snd`.

| id | name | talent | kind | cost | cd s | range m | rank arrays (I/II/III/IV) and fixed values | snd |
|---|---|---|---|---|---|---|---|---|
| `bolt` | Blitzschlag | th_bolt | `beam` | 12 | 1.2 | 40 | dmg 28/38/50/64; knock 1 | spell_bolt |
| `chain` | Kettenblitz | th_chain | `chain` | 26 | 6 | 35 | dmg 34/46/60/76; jumps = stats.chainJumps (3), jumpRange 10, falloff stats.chainFalloff per jump | spell_chain |
| `nova` | Donnernova | th_nova | `nova` | 35 | 12 | 0 | radius 8/9/10/11 (+novaRadius); dmg 40/55/72/92 (falloff 1−0.5·d/r); knock 14×novaKnock; stun 0.6 | spell_nova |
| `storm` | Ragnarök-Himmelssturm | th_ragnarok | `storm` | 80 | 90 | 45 | radius 12/13/14/15; dur 7/7.5/8/9 (+stormT); first strike 0.8 s, then every 0.45 s; dmg/strike 45/60/78/100, splash r 2.5 at 50 %; knock 6 | spell_storm (+thunder per strike, ≥ 0.3 s apart) |
| `lance` | Eislanze | fr_lance | `projectile` | 10 | 1.0 | 45 | dmg 24/33/44/56; speed 38 m/s, no gravity; chill + slow for stats.chillT with k = stats.slowK | spell_lance (+ice_hit) |
| `shield` | Frostschild | fr_shield | `shield` | 30 | 20 | 0 | absorb 60/90/125/165 (×shieldMult×levelMult); dur 20; explode r 6 if shieldExplode > 0 | spell_shield (+shield_break) |
| `blizzard` | Blizzard – Zorn von Niflheim | fr_blizzard | `zone` | 45 | 18 | 40 | radius 8/8.5/9/10 (+blizzardRadius); dur 5 (+blizzardT); tick 0.5; dmg/tick 10/14/19/25; each tick chill + slow | spell_blizzard |
| `avatar` | Gletscher-Avatar | fr_avatar | `avatar` | 70 | 120 | 0 | dur 15/16/18/20 (+avatarT); armour × (1 + 0.5/0.55/0.6/0.7) + 0.1, cap 0.85; lance: no cd, no GCD (≥ 0.2 s apart), cost × 0.5 | spell_avatar |
| `heal` | Heilende Runen | sp_heal | `heal` | 30 | 8 | 0 | heal 45/70/100/140 HP (×healPower×levelMult); stamina 40/60/80/100 | spell_heal |
| `thorns` | Lebensentzug – Dornen-Aura | sp_thorns | `thorns` | 25 | 30 | 0 | dur 20/24/28/32; reflect 0.25/0.30/0.40/0.50 (+thornsReflect); leech 50 % of reflected heals you; mana +(4+thornsMana) per hit taken, +2 per own spell hit in combat (≥ 0.25 s apart) | spell_thorns |
| `wolves` | Ruf der Geisterwölfe | sp_wolves | `wolves` | 55 | 60 | 0 | count 2; life 25/28/32/36 (+wolfT); power 1/1.2/1.45/1.75 (×wolfPower); level = player level | spell_wolves |
| `ravens` | Odins Rabenschwarm & Seelenpakt | sp_ravens | `ravens` | 85 | 100 | 0 | dur 18/20/22/25 (+ravenT); ravens 5/6/7/8; strike dmg 10/14/18/24 per raven every 1.2 s within 14 m of you; heal/s 4/6/8/11 (×ravenHeal×healPower×levelMult) to you, the summoned elemental and spirit wolves | spell_ravens |

`color`: lightning `0xcfe8ff` (core) / `0xffe27a` (glow), frost `0x8fd8ff`, nature `0x9fffb0`, ravens `0xb9a8ff`. German `desc` per spell (tooltip
first line), e.g. bolt „Ein schneller Blitzstrahl schlägt in dein Ziel ein.“, chain „Ein Blitz, der von Feind zu Feind springt.“, nova „Eine
elektrische Schockwelle um dich, die Feinde zurückschleudert und kurz lähmt.“, storm „Ein gewaltiges Gewitter über dem Zielgebiet: Blitz um
Blitz schlägt in deine Feinde ein.“, lance „Ein Eissplitter, der unterkühlt und 5 s um 50 % verlangsamt.“, shield „Ein Eispanzer, der Schaden
absorbiert.“, blizzard „Niflheims Zorn: 5 s Eissplitterregen über dem Zielgebiet, der alle Feinde unterkühlt.“, avatar „Du wirst zum
eisgepanzerten Runenkrieger: +50 % Rüstung, Eislanzen ohne Abklingzeit.“, heal „Runen der Freyja heilen dich sofort und schenken Ausdauer.“,
thorns „Eine Aura aus Dornen: Angreifer erleiden ihren eigenen Schaden, du trinkst ihr Leben und schöpfst Mana.“, wolves „Zwei leuchtende
Geisterwölfe kämpfen an deiner Seite.“, ravens „Odins Walküren-Raben stürzen sich auf deine Feinde und heilen dich und deine Gefährten.“

**Formulas** (binding; `r` = rank 1..4, `L` = `G.craft.level`, `lv = 1 + 0.02·(L−1)`, `E` = element multiplier `stats.lightningDmg |
frostDmg | natureDmg`):
- damage = `base[r−1] × E × stats.allDmg × lv`; crit chance = `stats.crit + (lightning ? lightningCrit : frost ? frostCrit : 0)` (≤ 0.6);
  crit damage × `stats.critMult`. Heals/absorbs: `base × healPower (heal, ravens) | shieldMult (shield) × lv`.
- cost = `round(cost × RANK_COST[r−1] × clamp(costMult + (lightning ? lightningCost : 0), 0.4, 1.5))` (avatar lance × 0.5, rounded).
- cooldown = `max(0.25, (cd + (bolt ? cd_bolt : heal ? cd_heal : 0)) × max(0.5, cdMult + (lightning ? lightningCdMult : frost ? frostCdMult : 0)))`.
- bolt/chain range = `range + lightningRange`; chain jump k (1-based) deals `dmg × falloff^k`, each creature at most once, jumps =
  `round(chainJumps)`, next target = nearest valid creature within 10 m of the previous one with a free line (`G.creatures.structureBetween`).
- **Valid targets**: direct hits (bolt, lance, first chain target) = any `alive && !tamed` creature `aimHit`/`segmentHit` returns (also
  unconscious); auto targets (chain jumps, AoE, storm, ravens, thorns) = `alive && !tamed && state !== 'unconscious'`. Never the player,
  tamed or transient creatures (damage() refuses them anyway).
- **Soft aim** (bolt, chain): if the ray hits no creature, a valid creature whose body centre lies within 1.5 m of the ray (perpendicular,
  0 < t ≤ range, nearest along the ray, free line) counts as hit.
- Ground point for `storm`/`blizzard`: `aimHit(range)`; kind `'sky'` → `y = G.world.getHeight(x, z)`; water → `y = WATER_LEVEL`.

### 22.5 Core: staffs, socket runes, dungeons
```js
const RUNE_STAFFS = { rune_staff_wood: { sockets: 1, fx: [], color: 0x9fd4ff },
                      rune_staff_iron: { sockets: 2, fx: [{ k: 'allDmg', v: 0.05 }, { k: 'maxMana', v: 20 }], color: 0xbfe6ff } };
const SOCKET_RUNES = {
  rune_thunder: { elem: 'lightning', color: 0xffd35a, fx: [{ k: 'chainJumps', v: 1, t: 'Kettenblitz-Sprung', u: '' }, { k: 'lightningDmg', v: 0.10, t: 'Blitzschaden', u: '%' }] },
  rune_frost:   { elem: 'frost',     color: 0x7fd0ff, fx: [{ k: 'chillT', v: 1, t: 'Verlangsamung & Unterkühlung', u: 's' }, { k: 'frostDmg', v: 0.10, t: 'Frostschaden', u: '%' }] },
  rune_soul:    { elem: 'nature',    color: 0x8fdc7a, fx: [{ k: 'regenMult', v: 0.20, t: 'Mana-Regeneration', u: '%' }, { k: 'healPower', v: 0.10, t: 'Heilung', u: '%' }] } };
const RUNE_DUNGEONS = [   // prepared for the dungeon update; nothing reads `entry/bosses/rewards` yet
  { id: 'draugr_crypt', name: 'Versunkene Draugr-Gruft', elem: 'soul', icon: 'dungeon_draugr', level: 15, keyItem: 'portal_key_draugr_crypt',
    keyName: 'Schlüssel der Draugr-Gruft', status: 'sealed', entry: null, bosses: [], rewards: ['rune_tome', 'rune_soul'],
    desc: 'Tief unter dem Moor ruhen die Draugr eines vergessenen Jarls – und die Runen, die sie bewachen.' },
  { id: 'niflheim_caves', name: 'Niflheim-Eishöhlen', elem: 'frost', icon: 'dungeon_niflheim', level: 25, keyItem: 'portal_key_niflheim_caves',
    keyName: 'Niflheim-Schlüssel', status: 'sealed', entry: null, bosses: [], rewards: ['rune_tome', 'rune_frost'],
    desc: 'Eisige Gänge am Rand der Nebelwelt, in denen Ymirs Kälte niemals schläft.' },
  { id: 'muspelheim_cavern', name: 'Muspelheim-Kaverne', elem: 'fire', icon: 'dungeon_muspelheim', level: 35, keyItem: 'portal_key_muspelheim_cavern',
    keyName: 'Muspelheim-Schlüssel', status: 'sealed', entry: null, bosses: [], rewards: ['rune_tome', 'rune_thunder'],
    desc: 'Eine glühende Kaverne voller Lava, in der Surtrs Flammen gegen die Runen der Asen anbranden.' } ];
// shared UI text: MAGIC.DUNGEON_HINT = 'Portal-Schlüssel wird geschmiedet – bald betretbar', MAGIC.DUNGEON_SEALED = 'Versiegelt'
```
Portal keys are **not** in `ITEMS` (not obtainable yet); UI shows `keyName`. Status values reserved: `'sealed' | 'open'`.

### 22.6 Core: post-pass
After the tables: `MAGIC_TREES[i].talents` = ids of that tree sorted by (tier, col); every `SPELLS[id].talent` ↔ `TALENTS[t].spell` consistent
(a console-free self-check is enough). Add `MAGIC.DUNGEON_HINT`, `MAGIC.DUNGEON_SEALED` to `MAGIC`.

### 22.7 Core: items, recipes, engrams, save format
```js
// ITEMS (append after the tavern fare / trade goods; names unique, §19.2)
rune_staff_wood: { name: 'Holz-Runenstab', type: 'staff', stack: 1, weight: 2.0, color: '#8a6a42', sockets: 1,
  desc: 'Ein Eschenstab mit eingebrannten Runen und einem Sockel. Angelegt (Charakter → Runenmagie) wirkst du damit Runenzauber.' },
rune_staff_iron: { name: 'Eisen-Runenstab', type: 'staff', stack: 1, weight: 3.0, color: '#9aa3ad', sockets: 2,
  desc: 'Eisenbeschlagener Runenstab mit zwei Sockeln: +5 % Zauberschaden und +20 maximales Mana.' },
rune_thunder: { name: 'Donner-Rune', type: 'rune', stack: 10, weight: 0.2, color: '#ffd35a',
  desc: 'Ein Runenstein, in dem Thors Donner grollt. Gesockelt: +1 Kettenblitz-Sprung, +10 % Blitzschaden.' },
rune_frost:   { name: 'Frost-Rune', type: 'rune', stack: 10, weight: 0.2, color: '#7fd0ff',
  desc: 'Eiskalter Runenstein aus Niflheim. Gesockelt: +1 s Verlangsamung und Unterkühlung, +10 % Frostschaden.' },
rune_soul:    { name: 'Seelen-Rune', type: 'rune', stack: 10, weight: 0.2, color: '#8fdc7a',
  desc: 'Ein grün schimmernder Runenstein voller Lebenskraft. Gesockelt: +20 % Mana-Regeneration, +10 % Heilung.' },
rune_tome:    { name: 'Uralter Runen-Foliant', type: 'tome', stack: 10, weight: 1.0, color: '#7a4fb0',
  desc: 'Ein brüchiges Buch voller vergessener Runenformeln. Damit steigerst du einen Zauber auf einen höheren Rang.' },
mana_mead:    { name: 'Mana-Met', type: 'food', stack: 10, weight: 0.4, color: '#5a6cff', hunger: 0, thirst: 10, hp: 0, mana: 60,
  buff: { id: 'mana', duration: 180 },
  desc: 'Tiefblauer Met mit Runenkräutern. Stellt sofort 60 Mana wieder her; danach fließt dein Mana 3 Minuten lang 50 % schneller.' },
// CORE_TYPE_ORDER: { tool: 0, weapon: 1, staff: 1.5, ammo: 2, …, resource: 8, rune: 8.4, tome: 8.6, currency: 9 }
// RECIPES (workbench)
rune_staff_wood: { count: 1, cost: { wood: 12, fiber: 6, flint: 4, hide: 2 }, station: 'workbench', engram: 'e_rune_staff', xp: 20 },
rune_staff_iron: { count: 1, cost: { iron_ingot: 6, wood: 8, hide: 3, wolf_pelt: 1 }, station: 'workbench', engram: 'e_rune_staff_iron', xp: 45 },
// ENGRAMS (e_rune_staff appended at the end of era 2, e_rune_staff_iron after e_rune_altar)
e_rune_staff:      { name: 'Runenstab', era: 2, level: 3, cost: 2, starter: false, requires: ['e_workbench'], recipes: ['rune_staff_wood'], pieces: [],
                     desc: 'Ein Eschenstab mit Runensockel – der Schlüssel zur Runenmagie.' },
e_rune_staff_iron: { name: 'Eisen-Runenstab', era: 3, level: 9, cost: 5, starter: false, requires: ['e_furnace', 'e_rune_staff'],
                     recipes: ['rune_staff_iron'], pieces: [], desc: 'Ein eisenbeschlagener Runenstab mit zwei Sockeln für mächtigere Runen.' },
```
Engram costs total 111 → 118 (still all unlockable at level 17: 120 points). `RECIPES` keep the core post-pass `out = id` (00-core.js:1764).
`SaveFormat`: `CORE_SAVE_OPTIONAL` += `['magic', CORE_isPlain]` (a non-object `magic` → „Der Spielstand ist beschädigt: „magic“ hat ein
ungültiges Format.“; missing / null = fresh state). `G` gains `magic: null` (assigned by the bootstrap).

### 22.8 `RuneMagicSystem` (65-magic, `G.magic`)
Constructor: plain fields only. `init()` (after combat, 22.18): builds the FX root `Group 'magic'` under `G.scene`, every pool (22.8.6),
`this._ice = Models.iceArmorLook(G.player.model)`, raven models, subscribes events. State and API:
```js
talents      // { [talentId]: rank ≥ 1 } (absent = 0)
spellRanks   // { [spellId]: 1..4 } — set to 1 when first learned; KEPT through respec (bought with tomes)
bar          // [spellId|null] × 4 (slot i ↔ MAGIC.KEYS[i])
staff        // { id: 'rune_staff_wood'|'rune_staff_iron', sockets: [runeItemId|null …] } | null
respecs      // int, number of paid respecs
cooldowns    // { [spellId]: seconds } — a key for EVERY SPELLS id, created in the constructor (no allocation later)
gcd          // seconds
stats        // cached aggregate (22.2), recomputed by _recompute() on learn / respec / staff / socket / load — never per frame
effects      // { shield: { left, total, absorb, max }, thorns: { left, total }, avatar: { left, total }, ravens: { left, total, n } }

pointsTotal() -> max(0, G.craft.level − 1)       // 1 per level-up; level 60 → 59; works for old saves without migration
pointsSpent() · pointsSpentIn(treeId) · pointsAvailable() = pointsTotal() − pointsSpent()
rank(talentId) -> 0..max
canLearn(talentId) -> { ok, reason, code }   // code order: 'unknown' „Unbekanntes Talent.“ · 'maxed' „Bereits gemeistert.“ ·
        // 'tier' „Benötigt 10 Punkte im Pfad des Donners.“ · 'prereq' „Benötigt: Blitzschlag (1/1).“ · 'points' „Keine Talentpunkte frei.“
learn(talentId) -> { ok, reason, code }      // +1 rank; sound 'rune'; active talent → spellRanks[id] ||= 1, auto-assign to the first empty
        // bar slot, notify 'level' „Neuer Zauber: Blitzschlag (Rang I)“; _recompute(); emits 'talentsChanged' { id, rank, reason: 'learn' }
knows(spellId) -> bool  · knowsAny() -> bool  · spellRank(spellId) -> 0 (not learned) | 1..4
spellValue(spellId, key, r = spellRank) -> number    // final value after talents: 'dmg' | 'heal' | 'absorb' | 'radius' | 'dur' | 'cost' |
        // 'cd' | 'range' | 'jumps' | 'reflect' | 'count' | 'stamina' — used by UI tooltips and tests (same code path as the cast)
canRankUp(spellId) -> { ok, reason, code, rank, tomes, level }   // 'unknown' · 'notLearned' „Zauber noch nicht erlernt.“ · 'max' „Höchster
        // Rang erreicht.“ · 'level' „Benötigt Stufe 22.“ · 'tomes' „Benötigt 2× Uralter Runen-Foliant (du hast 1).“
rankUp(spellId) -> { ok, reason }            // consumes tomes (G.inv.consume), rank+1, sound 'parchment' + 'rune', notify 'level'
        // „Blitzschlag erreicht Rang III!“; emits 'spellRankChanged' { id, rank }
setBar(i, spellId | null) -> bool            // known spell only; if it already sits in slot j → swap; emits 'spellBarChanged'
canCast(spellId) -> { ok, reason, code } · cast(spellId) -> { ok, reason, code } · castSlot(i) -> same (empty slot → silent false)
slotState(i) -> REUSED object { spell, rank, cd, cdMax, cost, affordable, usable }   // read immediately (HUD, every frame)
maxMana() -> 100 + 2·(L−1) + stats.maxMana · manaRegen(inCombat) -> per second (22.8.3)
equipStaff(invSlot) -> { ok, reason } · unequipStaff() -> { ok, reason }
socket(sockIdx, runeId, opts) -> { ok, reason } · unsocket(sockIdx, opts) -> { ok, reason } · nearScholar() -> bool
respecCost() -> Hacksilber · respec(opts) -> { ok, reason }
armorMod(armor) -> capped armour · preHit(dmg, source) -> dmg · absorbHit(dmg, source, dirX, dirZ) -> remaining dmg   (22.10)
elemHpMult() -> stats.elemHp · elemDmgMult() -> stats.elemDmg · spiritPower(r) -> SPELLS.wolves.power[r−1] × wolfPower × elemHp
activeEffects() -> REUSED array of { id, name, left, total, color, icon }   // shield „Frostschild“, thorns „Dornen-Aura“, avatar
        // „Gletscher-Avatar“, ravens „Rabenschwarm“, wolves „Geisterwölfe“ (left = max lifeT of live spirit wolves)
serialize() / deserialize(d) (22.8.7) · update(dt)
```

#### 22.8.1 Talent rules
Tier gate: talent of tier t is learnable only if `pointsSpentIn(tree) ≥ 5·(t−1)` (T7 = 30 spent → the 31st point); `req` must be at its
max rank; one rank per click; **no per-point refund** — only `respec()`. Learning never costs anything but the point.

#### 22.8.2 Casting (`cast`, refusal order; German reasons are notified kind `warn` with sound `error`, the same text at most once per
1.0 s; *silent* = no notify)
1 unknown id → 'unknown' (silent) · 2 `!knows` → 'notLearned' „Du hast diesen Zauber nicht erlernt.“ · 3 `!G.input.gameplay()` → 'blocked'
(silent) · 4 `player.dead` → 'dead' (silent) · 5 `G.building.active` → 'build' „Im Baumodus kannst du nicht zaubern.“ · 6 `player.boat` →
'boat' „Vom Boot aus kannst du nicht zaubern.“ · 7 `player.swimming` → 'water' „Im Wasser kannst du nicht zaubern.“ · 8 `player.rolling` →
'busy' (silent) · 9 no staff → 'noStaff' „Ohne Runenstab kannst du keine Zauber wirken.“ · 10 `gcd > 0` (not the avatar lance) → 'gcd'
(silent) · 11 cooldown → 'cooldown' „Blitzschlag ist noch nicht bereit (3,2 s).“ · 12 mana → 'mana' „Nicht genug Mana.“
Riding is **allowed** (origin = rider chest; no cast animation). Success: `player.spendMana(cost)`, cooldown + `gcd = 0.5`, effect dispatch,
`G.player.castAnim(color)` (on foot), sound, emits `'spellCast' { id, rank, x, y, z }` (reused payload object). Overload (lightning only):
`Math.random() < stats.overload` → `addMana(cost)` + float „Überladung!“ `#ffd35a`.
Cast origin (hand): on foot chest + 1.42, 0.55 m forward (camYaw), 0.18 m right (bow origin, 60-combat `_releaseBow`); riding: player pos + 1.0.

**Effects**: `bolt` — `aimHit(range)` (+ soft aim) → beam hand→point, hit → `spellHit` (stun = lightningStun). `chain` — first target as
bolt, then jumps (22.4), one beam per segment, 0.06 s apart (sequenced in update, no timers outside update). `nova` — `G.combat.shockwave(
player x,y,z, r, { dmg, knock, stun: 0.6 + lightningStun, elem: 'lightning', minFall: 0.5 })` + ring FX. `storm` — zone record at the aimed
ground point; strike target = random valid creature in r not struck in the last 2 strikes, else a random point in the disc; bolt from y + `SPELLS.storm.boltHeight` (18.5, see 22.20);
full damage to the target, 50 % splash r 2.5 (shockwave, knock 6); `G.player.shake(0.25)` when within 25 m. `lance` — projectile record from
the hand toward `aimHit(range)` point, `segmentHit` per step (len = speed·dt), hit → `spellHit` + `applyStatus(c,'slow',{k: slowK, t: chillT})`
+ `applyStatus(c,'chill',{t: chillT})`, shard burst; life = range/speed. `shield` — `effects.shield = { left: 20, total: 20, absorb: max,
max }` (recast refreshes). `blizzard` — zone record, tick 0.5 s: every valid creature in r → `spellHit` (float only on even ticks) + slow +
chill. `avatar` — `effects.avatar`, `_ice.setActive(true)`. `heal` — `G.player.heal(h)`, `stamina = min(maxStamina, stamina + s)`, float
„+h“ `#8fdc7a`. `thorns` — `effects.thorns`. `wolves` — `G.creatures.summonSpiritWolves(2, { life, level: L, power: spiritPower(r) })`.
`ravens` — `effects.ravens` with n raven agents (22.8.5).

**Supraleiter** (combo): a `bolt` or `chain` hit (any jump) on a creature with `G.creatures.hasStatus(c, 'chill')` → `clearStatus(c, 'chill')`
(slow stays), the hit is critical with factor `critMult + superMult` (2.5 by default = +100 % crit bonus on top of the normal +50 %), burst:
every other valid creature within `superRadius` (4 m) takes 50 % of that hit (`shockwave` elem lightning, knock 6, no crit), FX burst
(scale × superRadius/4), floats „Supraleiter!“ `#bfe9ff` (big, ends with „!“) + the damage number, sound `superconduct`, `G.player.shake(0.35)`
within 20 m, emits `'superconduct' { creature, x, y, z, dmg }`.

#### 22.8.3 Mana
`maxMana()` (22.8); regen per second in `update` = `(inCombat ? 1.5 × combatRegen : 4) × regenMult × (G.craft.hasBuff('mana') ? 1.5 : 1)` →
`G.player.addMana(rate·dt)` (not while dead; no pause after casting). Respawn → full mana. While thorns is active and `inCombat`: +2 mana per own
spell hit (≥ 0.25 s apart) and +(4 + thornsMana) per hit taken (H3).

#### 22.8.4 Staff, sockets, respec
- `equipStaff(i)`: slot must hold a `RUNE_STAFFS` id; removes 1 from that slot; a staff already equipped is unequipped first (it + its runes
  must fit: else „Kein Platz im Gepäck für Stab und Runen.“, nothing changes). New staff: `{ id, sockets: [null × RUNE_STAFFS[id].sockets] }`.
  Sound 'rune', emits `'staffChanged' { id }` + `'invChanged'` via the inventory, `_recompute()`.
- `unequipStaff()`: staff + every socketed rune back to `G.inv` (all must fit, checked first), `staff = null`; refusal „Kein Runenstab angelegt.“.
- `socket(i, runeId, opts)`: refusals in order: „Nur beim Runen-Gelehrten in Kattegat kannst du Runen sockeln.“ (unless `opts.free` or
  `nearScholar()`), „Kein Runenstab angelegt.“, „Ungültiger Sockel.“, „Der Sockel ist bereits belegt.“, „Unbekannte Rune.“, „Du besitzt keine
  Donner-Rune.“ → consumes 1 rune, sound 'anvil' + 'rune', notify 'item' „Donner-Rune in den Holz-Runenstab gesockelt“, `'staffChanged'`.
- `unsocket(i, opts)`: scholar rule, „Der Sockel ist leer.“, „Kein Platz im Gepäck.“ → rune back to `G.inv`.
- `respecCost()` = `MAGIC.RESPEC_GOLD[min(respecs, 3)] × 100`. `respec(opts)`: scholar rule (respec text „Nur der Runen-Gelehrte kann deine
  Talente zurücksetzen.“), „Du hast keine Talentpunkte verteilt.“, `!G.craft.canAfford(cost)` → „Nicht genug Gold – du brauchst 3
  Goldmünzen.“; then `G.craft.spendSilver(cost)`, `talents = {}`, `bar` all null, every effect ended (shield, thorns, avatar, ravens,
  `dismissSpiritWolves()`), zones/projectiles cleared, cooldowns 0, `respecs++`, **spellRanks kept**, sound 'parchment', notify 'level'
  „Deine Runen-Talente wurden zurückgesetzt (12 Punkte frei).“, `'talentsChanged' { id: null, rank: 0, reason: 'respec' }`.
- `nearScholar()` = `G.world.village.scholar` within 6 m (horizontal) of the player.

#### 22.8.5 Timed effects, ravens, companions (all ticked in `update`, frozen while paused)
Shield bubble follows the player; expiry without break → fade. Break (absorb reaches 0 in H3) with `shieldExplode > 0` → frost burst r 6
for `max × shieldExplode × frostDmg × allDmg` (shockwave elem frost, knock 4) + chill/slow on every creature hit, shard FX, sound `shield_break`.
Avatar: `_ice.setActive(false)` on end/respec/death. Ravens: n agents orbit the player (r 2.2–3.2 m, height 2.4–3.0 m, phase-spread);
each raven, every 1.2 s (staggered by index), if a target exists (`G.creatures.nearestHostileTo(player.pos, 14)`, else the nearest valid
creature with `target === 'player'` within 14 m) dives to it in 0.35 s, `spellHit(dmg, { elem: 'nature' })`, returns in 0.4 s. Heal tick
0.5 s: player `heal(h·0.5)`, `G.creatures.summonedElemental()` and every spirit wolf → `G.creatures.heal(c, h·0.5, { float: false })`.
Seelenband: every 0.5 s the summoned elemental and spirit wolves heal `maxHp × elemRegen × 0.5`. Death of the player (`'playerDied'`) ends
every effect and dismisses spirit wolves; `'loaded'` clears zones, projectiles, beams and effects.

#### 22.8.6 FX pools (65-magic; created once in `init`, hidden when idle, renderOrder 3–6, scale × `RANK_FX[r−1]`, no allocation)
6 beams (3-strand jagged `LineSegments`, 12 points per strand, additive `LineBasicMaterial`, re-jagged every 30–60 ms, life 0.18 s; strands
shown: rank ≤ 2 → 2, else 3; plus 2 additive glow sprites at both ends) · 10 ice lances (shared elongated octahedron, additive
`MeshBasicMaterial` 0x9fe0ff + trail sprite) · 4 rings (flat additive planes with a canvas ring texture: nova, superconductor, shield burst,
storm strike) · shard `InstancedMesh` 200 (blizzard rain, shatter, lance impact; colour fade on black like CMB embers) · spark `InstancedMesh` 160 ·
2 zone discs (blizzard, storm; additive rune-circle canvas texture) · storm cloud group (1 dark normal-blended disc opacity 0.6 + 6 normal-blended
cloud sprites, fog on) · shield bubble (icosphere, additive, canvas hex-rune texture, rotates) · thorns ring (12 additive thorn sprites around the
player) · heal column (additive cylinder + rising rune ring) · superconductor burst (additive sphere expanding 0 → superRadius in 0.35 s + ring
+ 40 sparks, blue-white 0xd8f4ff) · 8 ravens (`Models.createRaven()`). Pools at most 2 live zones (blizzard + storm), 10 projectiles; when full,
the oldest is recycled. Visible differences: rank IV bolt ≈ 1.75× glow/width + 3 strands, blizzard shard count × RANK_FX, storm cloud radius ×.

#### 22.8.7 Save section `magic`
```js
serialize() -> { v: 1, talents: { th_wrath: 5, … }, spellRanks: { bolt: 2, … }, bar: ['bolt', null, 'chain', null],
                 staff: { id: 'rune_staff_iron', sockets: ['rune_thunder', null] } | null, respecs: 1, cooldowns: { chain: 3.4 } /* only > 0 */ }
```
`deserialize(d)`: reset all state (talents, ranks, bar, staff, respecs, cooldowns, effects, zones, projectiles; ravens hidden; `_ice` off).
Missing/null/non-object `d` → fresh state. Then tolerant: unknown talent/spell/rune/staff ids dropped; ranks rounded and clamped (talent 0..max,
spell 1..4); cooldowns finite, clamped to [0, SPELLS cd]; respecs int 0..99; `bar` entries must be known, unique, learned; staff sockets length
forced to the staff's count. **Consistency**: walk tiers 1..7 — any talent violating its tier gate or `req`, or `pointsSpent() >
pointsTotal()` → `talents = {}` + `bar` cleared + notify (warn) „Deine Runen-Talente wurden zurückgesetzt (zu wenige Talentpunkte).“ (ranks
kept). `_recompute()`, then emit `'talentsChanged' { id: null, rank: 0, reason: 'load' }` and `'staffChanged'`. Runs last in
`LOOP_LOAD_ORDER` (craft level, player, creatures already restored).

#### 22.8.8 `update(dt)` order
(1) cooldowns, gcd, effect timers; (2) mana regen; (3) input: only if `G.input.gameplay()`: for i 0..3 `if (G.input.consumeChar(MAGIC.KEYS[i]))
castSlot(i)`; (4) chain sequencing, projectiles, zones (ticks), beams, rings, shards, sparks, bubble/aura/avatar look, ravens; (5) Seelenband
+ raven heal ticks. Distance-cull FX updates beyond 150 m (hidden).

### 22.9 Core input: layout-aware characters
InputManager (00-core.js:476ff) adds `_codeChar` (Map code → char, written at keydown), `_pressedChar` (Set of chars, edge, one frame):
- keydown (00-core.js:637-646, after the typing-target / repeat / Escape checks, only when `!e.ctrlKey && !e.metaKey`): `ch =
  CORE_keyChar(e)` = `e.key` lower-cased if it is one character `a`–`z` (also `ä ö ü`), else the fallback `CORE_codeChar(e.code)` (`KeyQ` →
  `'q'`, `Digit5` → `'5'`, else null) — covers Shift/CapsLock ('Z'), dead keys ('Dead'), Option/AltGr ('©'), non-Latin layouts.
  `if (ch) { _codeChar.set(code, ch); _pressedChar.add(ch); }`. The code edge `_pressed` is recorded exactly as before.
- `pressedChar(ch) -> bool` · `consumeChar(ch) -> bool` (deletes the char edge AND the `_pressed` edges of every code mapped to `ch`) ·
  `press(code, ch = CORE_codeChar(code))` (programmatic; adds the char edge) · `endFrame`, `reset`, `_releaseAll` clear `_pressedChar`.
- Result: QWERTZ key „Z“ (code `KeyY`, key 'z') → 'z'; QWERTY „Z“ (`KeyZ`, 'z') → 'z'; QWERTZ „Y“ (`KeyZ`, 'y') → 'y'. `KeyU`/`KeyG` are
  layout-independent. Both `KeyY` and `KeyZ` are otherwise unbound (verified: no `pressed('KeyY'|'KeyZ')` anywhere in src).
- **§3 input row (v5)** added: the characters `z u g y` belong to RuneMagicSystem. Never cast while `!gameplay()` (menus, pause, title).
  Digits 1–8, M, H, B, Tab/I, E, K, V, X, R, F, Q, C, T, Space, Shift, Escape stay untouched; casting does not consume them.

### 22.10 Combat (60-combat) — public helpers + player-damage hooks
```js
aimHit(maxDist, out) -> out   // out = { x, y, z, dist, kind: 'creature'|'node'|'ground'|'water'|'structure'|'sky', creature: Creature|null }
        // camera ray (getAimOrigin/getAimDir), start past the player like _aimPoint (60-combat.js:1118); tests alive untamed creatures
        // (incl. unconscious; not the mount; body spheres), nodes, terrain + sea, G.world.raycastStatic AND G.building.raycast(…, 0.03, 0)
        // (the missing piece of _aimPoint). 'sky' → the point at maxDist along the ray. No allocation (caller passes `out`).
segmentHit(ox, oy, oz, ux, uy, uz, len, out) -> out | null   // unit dir; first hit along the segment, same target set, for projectiles
spellHit(c, dmg, opts) -> res   // opts (caller-owned, reused): { elem: 'lightning'|'frost'|'nature', crit: false, knockback: 0, dirX: 0,
        // dirZ: 0, stun: 0, float: true }. → G.creatures.damage(c, dmg, { source: 'player', knockback, dirX, dirZ, float: false });
        // stun → c.stunT = max(c.stunT, stun × (c.alpha ? 0.5 : 1)) if alive; float '<n>' in elem colour (lightning '#ffe27a', frost
        // '#8fd8ff', nature '#9fe08a'), crit '<n>!' '#ffb648' (big); elem hit sparks (CMB_PAL_BOLT / _burstFrost / green). No weapon XP.
        // Returns the damage result with `crit` (reused object). Never hurts tamed / transient creatures (damage() refuses).
shockwave(x, y, z, r, opts) -> hits   // opts { dmg, knock = 0, elem = 'lightning', stun = 0, exclude = null, minFall = 0.5, crit = false }
        // every alive, conscious, !tamed creature whose body edge is within r, |dy| ≤ 6, free line from (x, y+1, z) to its body centre
        // (G.building.raycast + G.world.raycastStatic); dmg × (1 − (1−minFall)·clamp(d/r)), knock same falloff away from the centre,
        // via spellHit. No FX of its own (magic draws). lightningShockwave stays as is for the thunder mammoth.
```
`damagePlayer` (60-combat.js:2045) hooks, all `if (G.magic)` guarded: **H1** after the invulnerable return, before the shield block:
`dmg = G.magic.preHit(dmg, source)` (Permafrost: source a Creature with `chillT > 0` → × (1 − chillWeaken)). **H2** replace the cap line
(:2104): `armor = G.magic ? G.magic.armorMod(armor) : min(armor, CMB_ARMOR_CAP)`, where `armorMod(a) = min(avatar ? 0.85 : 0.75,
(a + armorAdd) × (avatar ? 1 + avatarArmor[r] : 1) + (avatar ? 0.1 : 0))`. **H3** after `if (!(dmg > 0)) dmg = 0;` (:2106), before knockback:
`dmg = G.magic.absorbHit(dmg, source, dirX, dirZ)` → thorns first (only for a living, untamed `Creature` source: reflect `dmg × reflect`
via `spellHit(source, …, { elem: 'nature', knockback: 2 })`, heal the player 50 % of the reflected amount, mana), then the shield absorbs
`min(dmg, absorb)` (float „Absorbiert <n>“ `#9fe0ff`; break → 22.8.5), returns the remainder. The mounted branch (:2051) and fall / hunger /
cold / drowning damage bypass all hooks (documented, intended). (v6: the mounted branch now runs H1 + H3 — superseded by §23.10.)

### 22.11 Player (40-player)
- `this.mana = 100` (constructor); `maxMana()` → `G.magic ? G.magic.maxMana() : 100`; `spendMana(n) -> bool` (false and unchanged when
  `mana < n`); `addMana(n) -> added` (clamped to [0, maxMana()]); `update` clamps `mana ≤ maxMana()` every frame (no allocation).
  `serialize` adds `mana` (1 decimal); `deserialize`: finite → clamp [0, 2000], missing → `maxMana()` at the next update (store NaN-safe:
  use a flag `_manaFill = true`). `'playerRespawned'` → full mana.
- Mana-Met (`_consumeSlot`, 40-player.js:1440-1504): food branch `useful ||= it.mana > 0 && mana < maxMana() − 0.5`, silent/held guard
  `|| it.mana > 0`; after eating `if (it.mana > 0) this.addMana(it.mana)` (the buff is applied by the existing `buff` path).
- `castAnim(colorHex)`: on foot and not rolling → `model.play('cast', 0.55)`, `model.castGlow(colorHex, 0.5)`, `faceCamera(0.6)`.
  `faceCamera(t)`: `_faceCam = max(_faceCam, t)` (public wrapper of the private field, 40-player.js:166).
- Staff on the model: `refreshModelEquipment()` calls `model.setStaff(G.magic && G.magic.staff ? G.magic.staff.id : null)` (null while
  swimming); `'staffChanged'` → `_eqDirty = true`.

### 22.12 Creatures (50-creatures)
- **Chill**: Creature field `chillT = 0`. `applyStatus(c, 'chill', { t })` → `chillT = max(chillT, t)` (refused for tamed / dead like the
  others); ticked in the shared timer block with `slowT`; frost tint on while `slowT > 0 || chillT > 0`, off when both end (one `_tint`
  flag). `hasStatus(c, 'slow'|'burn'|'chill') -> bool`; `clearStatus(c, kind) -> bool` (consumes; untints when nothing frosty is left);
  `_clearStatus` clears chill too. Chill itself does not slow (the spells apply `slow` separately). Not saved.
- `heal(c, n, opts) -> healed` (alive, tamed or transient; clamp maxHp; float '+n' '#8fdc7a' unless `opts.float === false`, only n ≥ 1).
- **Seelenstärke**: elementals (`c.elem`) — `setLevel` maxHp additionally × `G.magic.elemHpMult()`, `dmgValue()` × `elemDmgMult()`;
  `_restoreSpirit`'s copy of the formula likewise. On `'talentsChanged'` every live elemental re-runs `setLevel(level, false)` (hp keeps its
  ratio). Spirits' `maxHp` updates on the next summon.
- **Spirit wolves**: `summonSpiritWolves(n, { life, level, power }) -> count` — removes live spirit wolves first; for each: a free spot
  (`_summonSpot`), `spawn('wolf', x, z, { tamed: true, mode: 'aggressive', name: 'Geisterwolf', level, transient: true })` where
  `transient` skips `_tamed.push`, `_reslot`, `_pickName` and `'creaturesChanged'`; fields `transient = true`, `lifeT = life`, `spiritPower =
  power` (maxHp × power, `dmgValue()` × power); look `c._elemFx = Models.spiritLook(c.model, 0x9fffe0)`; `_appearT` 0.5; summon fx colour
  0x9fffe0, sound `spell_wolves`. Kept in `_spiritWolves` (live array, `spiritWolves()`); follow slots fixed (behind-left / behind-right 2.5 m),
  teleport to the player beyond 60 m and with `'playerTeleported'`. `lifeT` ticks in the shared timer block; `lifeT ≤ 0` or a lethal hit →
  **vanish** (deferred while `_inUpdate`): removal like `_removeAt` + `_purgeRefs`, scale-out, 'dismiss' fx — no corpse, loot, XP, notify, or
  spirit record. `dismissSpiritWolves() -> count`; `'playerDied'` dismisses. Wild `_acquire` also considers spirit wolves (like `_tamed`).
  Kills by a spirit wolf: loot to `G.inv` (never its own inv), player XP × 0.6 as a companion kill. **`transient` guards**: `serialize` (never
  saved), `_kill` wasTamed branch, `getInteractable` (no menu/mount), ritual, summon menu, `cycleMode` (not in `_tamed` anyway), and every
  `list` iteration that tests `c.tamed` in other modules (85-minimap.js:2238, :3000).
- **Chest guards**: `spawnGuards(x, z, { kind: 'wolves' | 'bear', n = 2, level }) -> Creature[]` — wild aggressive creatures (own pack)
  on land 5–9 m around (x, z), state idle, field `guard = true` (wild, not saved).
- **Alpha rare loot** (`_kill` alpha block 50-creatures.js:3476-3481, rolled with `Math.random`, `_addDrop(…, false)`, one aggregated
  notify as before): `CRT_ALPHA.bear.rare = [{ id: 'rune_tome', chance: 0.5, min: 1, max: 1 }, { id: 'rune_frost', chance: 0.35 },
  { id: 'rune_soul', chance: 0.2 }]`, `CRT_ALPHA.mammoth.rare = [{ id: 'rune_tome', chance: 0.75, min: 1, max: 2 }, { id: 'rune_thunder',
  chance: 0.4 }, { id: 'rune_soul', chance: 0.25 }]` (min/max default 1). Never in `CREATURE_DEFS.drops` (alphas ignore `chance` there).

### 22.13 World (20-world): scholar, portal, chests
- Layout (`_layoutVillage`, constructor time; candidate A of the scouting, NE yard between bench, smithy and the land-gate road):
  `village.portal = { x: −88.0, y: 2.8, z: 361.0, yaw: −0.983, r: 2.6, w: 4.0 }` (front faces the quest stone; forward (−0.832, 0.555)).
  `village.scholar = { id: 'scholar', name: 'Eyvind Runenseher', title: 'Runen-Gelehrter', x: −87.3, y: 2.8, z: 364.2, yaw: −1.206 }`
  (= portal local (+3.0, +1.2): BESIDE the arch, not in front of it; faces the stone; ≈ 3.7 m from `village.travel`, ≈ 1.6 m off the main
  road edge). Both are separate fields — **`village.npcs` stays exactly 4** (tests/village/v1.js:19, §19.6). Verify with `collide` probes +
  screenshot (as for the altar); if blocked, move the scholar along the same side (lateral 2.6–3.4 m) and note it.
- Build (`_buildVillage`, after the altar block, before the blocker freeze :3894): portal = `Models.createRunePortal()` in try/catch, own
  object (not `put()`), `root.add`; solids: posts at local (±2.0, 0) r 0.6 + centre (0, 0) r 1.3 (the sealed surface cannot be walked through);
  blockers from the model. Scholar: `Models.createVillager('scholar')`, `_addSolid(x, z, 0.45)`, a scene record pushed into the villager
  records (`vil.npcs` scene list, :3881-3887) so the existing turn/talk animation runs. Nameplate `Models.createNameplate('Runen-Gelehrter',
  'Eyvind Runenseher')` at y + 2.45 above him, visible within 30 m (opacity fades 24–30 m). No-Models branch: the same solids.
- Interaction (`getInteractable`, explicit branches BEFORE the final chest `else`): **kind 9 scholar** `d² ≤ 9.3`, `|Δy| ≤ 1.6`, `dist = max(0,
  d − 0.45)`, label „[E] Eyvind Runenseher – Runen-Gelehrter“, action `_actScholar` → `G.ui.openScholar('respec')`; **kind 10 portal** player
  in portal-local frame `lz ∈ (0.3, 4.2)`, `|lx| ≤ 2.2`, `|Δy| ≤ 2`, `dist = max(0, d − 1.8)`, label „[E] Runenportal – Runen-Dungeons“, action
  `_actPortal` → `G.ui.openScholar('dungeons')` + sound `portal_hum`. Both pre-bound in the constructor; missing UI → notify fallback.
- Animation (≤ 150 m block): `portal.update(dt, t, this._portalState)` with a reused `{ near, open: false }` (near = within 14 m).
- Ground decal: worn blob under the portal + footpath to the stone ring.
- **Chests**: `_openTreasure` adds BEFORE `_lootFits`: `r() < 0.25` → `rune_tome` 1; `r() < 0.20` → one of `rune_thunder|rune_frost|rune_soul`
  (`Math.floor(r()·3)`); `r() < 0.15` → `mana_mead` 1. Record `openedDay = this.day`. **Refill**: in the slow world tick, an opened chest
  with `this.day ≥ openedDay + 2` closes again (`opened = false`, `_guarded = false`, lid animation back). **Guards**: an unopened chest
  with the player within 30 m and `!_guarded` → `G.creatures.spawnGuards(chest x, z, { kind: player level < 6 || index even ? 'wolves' :
  'bear', n: level ≥ 20 ? 3 : 2, level: clamp(G.craft.level, 2, 40) })`, `_guarded = true`, notify warn „Runenwächter erheben sich, um die
  Truhe zu schützen!“. `_guarded` is runtime-only (reset on load and refill). `this.chestGuards = true` (runtime flag; tests/village/v2.js
  and v3.js set it false — world owner updates them).
- Save: `serialize` adds `treasureDay: [id, day, …]` (flat, opened chests); `deserialize` restores, missing day → current day.

### 22.14 Models (30-models; pure, cached geometry/materials)
```js
Models.createVillager('scholar')   // MDL_NPC_LOOK.scholar + role guard (30-models.js:4483) accepts it: long dark-blue robe with emissive
        // rune hem, hood/cowl, long white beard, rune staff in the left hand with a glowing gem, book at the belt; radius 0.45; same update()
Models.createRunePortal() -> { group, size, solids, blockers, anchors: { top, centre }, update(dt, t, { near, open }) }
        // ≈ 5.0 m wide, 5.6 m tall standing stone ring on a low 3-step dais (0.25 m, r 3 m): rough granite blocks with emissive rune
        // keystones (violet 0xb48cff / blue 0x7fd0ff), inner swirling rune disc (additive canvas spiral, rotating; 'sealed' look: slow,
        // violet, crossed by 3 rune-chain bands), floating rune sprites around the ring, ground glow decal. No lights.
        // solids [{x:-2,z:0,r:0.6},{x:2,z:0,r:0.6},{x:0,z:0,r:1.3}]; blockers: 2 pillars, arch top, the sealed surface slab.
Models.createNameplate(title, name) -> { sprite, setOpacity(a) }      // canvas sprite (title gold, name small), depthWrite false
Models.createRuneStaff(itemId) -> { group, gemMaterial }              // wood: ash shaft, bronze cap, 1 gem; iron: iron bands, 2 gems
        // MDL_makeHeldItem supports both staff ids (hotbar display); unknown ids → wood look
viking.setStaff(itemId | null)     // staff strapped diagonally on the back (torso pivot), gem glow pulses; null removes
viking.play('cast', 0.55)          // MDL_ACT_DUR.cast = 0.55 + pose: right arm thrust forward palm-out, slight lean; Models.actionImpact.cast = 0.3
viking.castGlow(colorHex, t)       // additive sprite at the right hand for t seconds (fades)
Models.spiritLook(creatureModel, colorHex) -> { update(dt, t, o), dispose() }   // translucent glowing ghost (cloned materials, cached per
        // species): emissive body, additive wisps at the legs, glowing eyes
Models.createRaven() -> { group, update(dt, t, { flap, dive }) }      // ≈ 0.9 m wingspan, black body, glowing blue-white eyes, violet
        // additive wing-trail sprite (Walküren-Rabengeist)
Models.iceArmorLook(vikingModel) -> { setActive(on), update(dt, t), dispose() }  // ice-blue tint + emissive crystal pauldrons, ice crown,
        // frost-mist sprites; toggles without allocation after the first activation
```

### 22.15 Crafting (80-crafting)
`CRF_TRADER_DEFS.inn.offers` += `{ give: { mana_mead: 1 }, price: 45 }` (after `skald_stew`). `CRF_BUFFS.mana = { id: 'mana', name: 'Runenfluss',
icon: 'buff_mana', dur: 180, melee: 1, drain: 1, desc: '+50 % Mana-Regeneration', startText: 'Runenfluss: Dein Mana kehrt 50 % schneller
zurück.', endText: 'Der Runenfluss verebbt.' }`, `CRF_BUFF_IDS` += `'mana'` (constructor buff objects follow). Level-up notify (:583):
„+1 Attributspunkt · +5 Engrammpunkte · +1 Talentpunkt“ (plural „Talentpunkte“ for `gained > 1`). Respec uses `canAfford`/`spendSilver`.

### 22.16 UI (90-ui + ui.html + ui.css), minimap
**Tab `magic`**: `UI_TABS = ['inventory','craft','engrams','character','magic','companions']`, label „Runenmagie“, icon `rune_magic`, sub
„Talente, Zauber & Runenstab“, `UI_FOOT.magic = '<span><kbd>Klick</kbd> Talent steigern</span><span>Zauber wählen, dann Leistenplatz klicken
– oder ziehen</span><span><kbd>Z</kbd> <kbd>U</kbd> <kbd>G</kbd> <kbd>Y</kbd> wirken</span>'`. `ui.html`: `<div class="view ui-hidden"
id="view-magic"></div>` (+ `d.views.magic`); dirty flag `_dMagic` (constructor, `_dirtyAll`, `_openModal`, tab click, events
`talentsChanged`, `spellRankChanged`, `spellBarChanged`, `staffChanged`, `invChanged`, `levelUp`, `walletChanged`), branch in `_renderModal`
(`_heavyT = 0.12`), badge = `G.magic.pointsAvailable()`. Six tabs must fit at 1024 px (shrink tab padding/font ≤ 1100 px). Layout ≈ 85 × 39.5 em:
```
.mag-wrap
  .mag-top: .mag-points „Runen-Talentpunkte: <b>3</b>“ · .mag-sub „1 Punkt pro Stufe · ausgegeben 12“ · .mag-mana „Mana 120 / 120 · 4,0/s“
  .mag-trees (3 columns ≈ 21 em)  .mag-tree[data-tree] (style --tc: tree colour)
      .mag-tree-head: icon · <b>Pfad des Donners</b> · <small>Thor · Zerstörung</small> · .mag-tree-pts „7 Punkte“
      .mag-grid (CSS grid 4 cols × 7 rows, position:relative; tier gutter labels „0 · 5 · 10 · 15 · 20 · 25 · 30“, `.mag-tier.locked` dims a row)
        svg.mag-links (absolute, viewBox in grid units, preserveAspectRatio none): line.mag-link[data-from][data-to] (+ arrow head), class `on`
            when the prerequisite is maxed; also faint tier-gate rails between tier rows (class `gate`, `on` when the tier is open)
        button.mag-talent[data-act="talent"][data-talent=id][data-tip="talent:id"] style="grid-row:t;grid-column:c+1"
            classes: locked | available (pulse like .ecard.available) | partial | maxed, + .spell for actives; > .ico + .rk „2/5“
  .mag-side (≈ 20 em)
      .mag-staff: <h4>Runenstab</h4> slot with the staff icon + sockets .mag-sock(.filled)[data-tip="item:<rune>"]; empty „Kein Runenstab
          angelegt“; button[data-act="staff-unequip"] „Ablegen“; per staff in G.inv: button[data-act="staff-equip"][data-idx=<inv slot>] „<Name> anlegen“
      .mag-bar: <h4>Zauberleiste</h4> 4 × .mag-bar-slot[data-act="bar-set"][data-bar=i] (kbd Z/U/G/Y, icon) + button.x[data-act="bar-clear"][data-bar=i]
      .mag-book: <h4>Zauberbuch</h4> rows .mag-spell[data-act="spell-pick"][data-spell][draggable="true"][data-tip="spell:id"] (.picked,
          .unknown greyed) icon · name · „Rang II“ · „12 Mana · 1,2 s“ · button[data-act="spell-rank"][data-spell] „Rang III erlernen“
          (+ small „2× Folianten · ab Stufe 22“; disabled with the reason as data-tip when !canRankUp.ok; hidden at rank IV)
      .mag-hint „Talente zurücksetzen und Runen sockeln: beim Runen-Gelehrten in Kattegat.“
```
Talent click → `G.magic.learn(id)` (refusal → notify reason). Spell pick + bar slot click → `setBar`; HTML5 drag from `.mag-spell` to
`.mag-bar-slot` (dataTransfer type `text/plain` = spell id) → `setBar`. Scroll positions of `.mag-trees` kept across rebuilds. Inventory
`_slotClick` (90-ui.js:3486) routes type `staff` → `G.magic.equipStaff(idx)`; `UI_TYPE_LABEL` += `staff: 'Runenstab', rune: 'Rune',
tome: 'Foliant'`; `UI_itemRows`: staff (Sockel, effects), rune (fx rows), mana_mead „Mana +60“ + buff row.
**Tooltips** (`_tipHTML`, before 'text'): `talent:<id>` = name (tree colour), „Rang 2/5“, desc, „Aktuell: +8 % Blitzschaden, +4 %
kritische Trefferchance“, „Nächster Rang: …“, red requirement lines (the `canLearn` reason), actives add the spell line of its rank
(„Rang I: 28 Blitzschaden · 12 Mana · 1,2 s Abklingzeit · 40 m“), footer „Klicken zum Steigern“; `spell:<id>` = name, „Rang II · Blitz“, desc,
values via `spellValue`, next-rank requirement.
**Scholar modal** `openScholar(tab = 'respec')` (modal kind `'scholar'`, `_canOpen`/`_clearCtx`/`_openModal`; view `#view-scholar` in ui.html
near `#view-ritual`; title „Runen-Gelehrter“, sub „Eyvind Runenseher · Kattegat“; `UI_FOOT.scholar = '<span>Zurücksetzen kostet Goldmünzen
</span><span>Runen sockelst du nur hier</span><span><kbd>Esc</kbd> schließen</span>'`; refresh on `talentsChanged`, `staffChanged`,
`spellRankChanged`, `invChanged`, `walletChanged`): greeting „Die Runen sprechen zu jenen, die zuhören. Was suchst du, Wanderer?“;
`.sch-tabs` with `button.sch-tab[data-act="sch-tab"][data-stab="respec|socket|ranks|dungeons"]` „Umskillen“ · „Runen sockeln“ ·
„Zauber-Ränge“ · „Runen-Dungeons (Portale)“ (`.on`). *respec*: points per tree („Pfad des Donners: 7 Punkte“), „Kosten: 3 Goldmünzen“
(formatMoney), ladder „1 · 3 · 5 · 10 Goldmünzen“, note „Deine Zauber-Ränge bleiben erhalten.“, `button[data-act="respec"]` „Talente
zurücksetzen“ → first click arms (class `armed`, text „Wirklich zurücksetzen? (3 Goldmünzen)“, 4 s), second executes; arm resets on tab change;
disabled with reason when nothing spent / too poor. *socket*: staff card with `.sch-sock[data-sock=i]`: filled → rune name +
`button[data-act="unsocket"][data-sock=i]` „Entfernen“; empty → „Leerer Sockel“ + per rune in `G.inv` `button[data-act="socket"]
[data-sock=i][data-rune=id]` „Donner-Rune einsetzen (×2)“ or „Keine Runen im Gepäck“; no staff → „Lege zuerst einen Runenstab an.“ +
`staff-equip` buttons. *ranks*: the `.mag-spell` rows of learned spells with `spell-rank` buttons (shared renderer). *dungeons*:
`.rd-card[data-dungeon=id]` × 3: icon, name, element, „Empfohlen ab Stufe 15“, desc, status „Versiegelt“, „Portal-Schlüssel: Schlüssel der
Draugr-Gruft“, hint `MAGIC.DUNGEON_HINT`, `button[data-act="dungeon-enter"][data-dungeon] disabled` „Portal betreten“.
**HUD**: mana bar `mp: mkBar('bar-mp', 'mana', d.bars)` created between stamina and hunger (always shown), `.bar-mp` ultramarine (`--c1
#6f7dff`, `--c2 #3f48d8`, `--c3 #1f2370`; clearly unlike thirst #74bdf0), text „62 / 120“, set per frame in `_updHud` (`set(p.mana,
p.maxMana(), 0.15)`). Spell bar `<div id="hud-spells" class="ui-hidden"></div>` in `#hud-bottom` between `#hud-held` and `#hud-hotrow`
(cached in init), built in `_buildHud`: 4 × `.spell-slot[data-bar=i]` (`pointer-events:auto`) > `.sp-ico` + `kbd` (Z U G Y) + `.sp-cost` +
`.sp-cd > i` (overlay, `transform: scaleY(cd/cdMax)`) + `.sp-cdt` (seconds: ≥ 1 → integer, else one decimal); classes `empty`, `nomana`,
`cooling`; updated from `G.magic.slotState(i)`, DOM touched only on change; shown while `G.magic.knowsAny()`. Click (pointer free,
`G.input.gameplay()`) → `G.magic.castSlot(i)`. Level badge pts (:1104) += `pointsAvailable()`; `showLevelUp` (:1591) adds „ · +1 Talentpunkt“.
Buff badges: `UI_BUFF_IDS/INFO/COLOR` += `mana` („Runenfluss“, „Mana-Regeneration +50 %“, '#6f7dff'), `_updBuffs` appends
`G.magic.activeEffects()` (`UI_BUFF_POOL` 4 → 9). Texts: `UI_CONTROLS` += `['<kbd>Z</kbd> <kbd>U</kbd> <kbd>G</kbd> <kbd>Y</kbd>',
'Runenzauber der Zauberleiste wirken']`; start legend `<span><kbd>Z</kbd><kbd>U</kbd><kbd>G</kbd><kbd>Y</kbd> Zauber</span>`.
**Minimap** (85-minimap): world-map POIs kinds `scholar` (id 'scholar', „Runen-Gelehrter“) and `portal` (id 'portal', „Runenportal
(versiegelt)“), drawn as a small rune-ring glyph inside the village badge; no travel; legend row „Runen-Gelehrter & Runenportal“; corner
minimap draws the portal glyph when the village is on screen. Companion dots skip `c.transient`.

### 22.17 Assets
Icons (`iconSVG`): `rune_magic`, `mana`, `scholar`, `portal`, `dungeon_draugr`, `dungeon_niflheim`, `dungeon_muspelheim`, `tree_thunder`,
`tree_frost`, `tree_spirit`, spells `spell_bolt`, `spell_chain`, `spell_nova`, `spell_storm`, `spell_lance`, `spell_shield`, `spell_blizzard`,
`spell_avatar`, `spell_heal`, `spell_thorns`, `spell_wolves`, `spell_ravens`, passives `tal_power`, `tal_crit`, `tal_mana`, `tal_regen`, `tal_cd`,
`tal_range`, `tal_stun`, `tal_armor`, `tal_burst`, `tal_heal`, `tal_soul`, `tal_summon`, `tal_thorns`, items `rune_staff_wood`, `rune_staff_iron`,
`rune_thunder`, `rune_frost`, `rune_soul`, `rune_tome`, `mana_mead`, buff `buff_mana`, `superconduct`. Sounds (AUD_SOUNDS + AUD_DEFS): `spell_bolt`
(sharp crackling zap, gap 0.08), `spell_chain` (zap cascade), `spell_nova` (boom + crackle, prio 2), `spell_storm` (rising wind + rumble, prio 2),
`spell_lance` (icy whoosh), `ice_hit` (glassy chime, gap 0.1), `spell_shield` (crystal shimmer), `shield_break` (glass shatter), `spell_blizzard`
(howling wind ~5 s), `spell_avatar` (deep ice crack + choir, prio 2), `spell_heal` (harp rise), `spell_thorns` (creak + rustle), `spell_wolves`
(spirit howl), `spell_ravens` (caws + wings), `superconduct` (electric crack + glass burst, prio 2), `portal_hum` (low drone, prio 0).

### 22.18 Loop (99-loop), events, debug
- Bootstrap: `G.magic = new RuneMagicSystem();` right after `G.combat`. `LOOP_INIT_STEPS` += `['magic', 'Die Runen der Magie erwachen …']`
  after `'combat'`; `LOOP_INIT_LABEL.magic = 'Runenmagie'`. `LOOP_FRAME_ORDER = ['player','craft','creatures','boats','combat','magic',
  'building','world','audio','ui','minimap']`. `LOOP_SAVE_KEYS` += `'magic'` (end); `LOOP_LOAD_ORDER` += `'magic'` (end, after `minimap`).
  tests/s7.js:77 + s7.body.js:77 order lists get `'magic'` appended (loop owner). Welcome hint unchanged.
- Events (additions to §3): `'talentsChanged' { id, rank, reason: 'learn'|'respec'|'load' }` · `'spellRankChanged' { id, rank }` ·
  `'spellBarChanged'` · `'staffChanged' { id }` · `'spellCast' { id, rank, x, y, z }` · `'superconduct' { creature, x, y, z, dmg }`.
- `G.debug`: `mage(level = 40)` → level up to `level`, give + equip `rune_staff_iron`, 6 `rune_tome`, 1 of each socket rune, full mana,
  returns `G.magic` · `learn(ids)` → learns talents in order through `learn()` (adds levels if points are missing) · `scholar()` → tp 2.0 m in
  front of the scholar facing him · `portal()` → tp 3.0 m in front of the portal facing it · `spellTarget(species = 'boar', dist = 12)` → wild
  level-1 creature `dist` m along the camera forward on land, idle, camera aimed at its body centre; returns it · `manaFull()`.

### 22.19 Tests (`node tests/local.cjs g8 g9 g10 g11`; owner 99-loop; prelude helper `keyAs(code, key)` dispatches keydown/keyup with an
explicit `key` — e.g. QWERTZ „Z“ = `keyAs('KeyY', 'z')`)
- **g8.js — talents & tab**: level 1 → `pointsTotal() 0`; `debug.levelUp(9)` → 9 available, level-up notify contains „Talentpunkt“, HUD level
  badge and tab badge include them; a save with level 20 and no `magic` section loads with 19 available (retroactive); Tab → click
  `.tab[data-tab="magic"]` → `#view-magic` visible, 3 `.mag-tree`, 18 `.mag-talent` each, `line.mag-link` ≥ 4 per tree; real clicks: `th_wrath`
  5× → `.rk` „5/5“, class `maxed`, 6th click changes nothing; T2 talent `locked` with reason „Benötigt 5 Punkte im Pfad des Donners.“ until 5
  spent; `th_chain` 'prereq' without `th_bolt`; T7: 29 spent in the tree → 'tier'; 30 spent and 0 left (level 31) → 'points';
  level 32 → learnable (the 31st point); 0 points → 'points'; `stats.lightningDmg 1.2`, `crit 0.15` after 5× Donnerzorn; Eiskalte Präzision 5 → bolt cost 12 → 10;
  learning bolt auto-fills slot 0; click `.mag-spell[data-spell="chain"]` then `.mag-bar-slot[data-bar="2"]` → `bar[2] === 'chain'`; drag &
  drop (DataTransfer) puts `heal` into slot 3; `bar-clear`; save → mutate → load, slot save/load 1, `exportText()` contains `magic`,
  `importText` roundtrip restore talents/ranks/bar/staff/respecs; `validate` with `magic: 'x'` → „… „magic“ hat ein ungültiges Format.“;
  over-budget save (20 spent at level 5) → reset + notify „zurückgesetzt“; Seelenstärke 5 → summoned elemental `maxHp` × 1.3 (ratio kept),
  `dmgValue()` × 1.3.
- **g9.js — spells & keys**: `debug.mage(40)`, `clearWild`, `spellTarget`; `keyAs('KeyY','z')` (QWERTZ Z) casts slot 0, `keyAs('KeyZ','y')`
  casts slot 3, `keyAs('KeyZ','z')` (QWERTY) casts slot 0, `tap('KeyZ')` casts slot 0, `key('KeyU')`/`key('KeyG')` slots 1/2, Shift held
  (`key 'Z'`) still casts; mana − cost, cooldown = cd, recast → „noch nicht bereit“, GCD blocks a second spell for 0.5 s; Digit1..8 still select
  the hotbar and cast nothing; M map / H / B / Tab / V / K behave as before and cast nothing; Z/U/G/Y do nothing in menus, pause, build mode
  (notify), boat, swimming, dead, mana unchanged; no staff → „Ohne Runenstab …“. Per spell with `Math.random` pinned (no crit): bolt damage =
  formula (rank I and IV ratio 64/28); chain hits 4 boars 6 m apart (5 with Donner-Rune); nova damages + pushes (`kx`) within r, not beyond;
  storm ≥ 2 strikes on each of 3 boars within 8 s, zone gone after; lance → `chillT ≈ 5`, `slowT ≈ 5`, `speedMult() 0.5`; **Supraleiter**: lance
  then bolt → event, chill consumed, damage = base × 2.5, float „Supraleiter!“, neighbour within 4 m damaged; shield absorbs a 30 wolf strike
  (hp unchanged, absorb 30 left), overflow passes, `fr_shatter` explosion damages the wolf; avatar: `damagePlayer(100)` with
  `iron_armor` (0.4) loses 30 HP (armour (0.4·1.5 + 0.1) = 0.7) instead of 60, 3 lances within 0.7 s; heal +45×lv HP and stamina; thorns reflects 25 % to the wolf, +4 mana; wolves: 2
  transient wolves in `list`, not in `tamedList()` or `serialize().tamed`, gone after life + 1 s, a save mid-summon loads without them;
  ravens: 5 ravens visible, boar damaged within 3 s, player healed, all hidden after the effect; regen 4/s out of combat, 1.5/s in combat,
  ×1.5 with Mana-Met; scene light count unchanged; no loop errors.
- **g10.js — scholar, portal, items, loot**: `village.scholar`/`portal` exist, `village.npcs.length === 4`; collide probes around both; prompt
  labels; E at the scholar opens `'scholar'` (tab respec), E at the portal opens tab dungeons with 3 `.rd-card`, names, „Versiegelt“, hint
  text, enter button disabled; respec costs 100/300/500/1000/1000 Hacksilber in a row (armed second click), talents + bar cleared, spellRanks
  kept, too poor → refused + nothing changed, nothing spent → refused, away from the scholar → refused; staff equip via inventory click,
  socket `rune_thunder` at the scholar (inventory −1, `stats.chainJumps 4`), unsocket returns it, socket away from the scholar refused,
  unequip returns staff + runes, full bag refused; staffs crafted at a workbench after unlocking the engrams (exact costs consumed); inn offer
  Mana-Met 45, buy, drink at mana 10 → 70 + buff `mana` badge; chest with `Math.random = 0.01` → tome + rune + Mana-Met in ONE notify; refill
  after day + 2; guards spawn once when approaching an unopened chest; alpha bear / mammoth with forced rolls drop `rune_tome` + their rune, a
  normal bear never a tome; rank-up refusals („Benötigt Stufe 12.“, „Benötigt 1× Uralter Runen-Foliant …“) and success (tomes consumed,
  `spellRank 2`) both from the Runenmagie tab button and the scholar ranks tab; world-map POIs `scholar`, `portal`.
- **g11.js — visual pass** (1024×640 and 1280×720): screenshots of the Runenmagie tab (lines visible), every scholar tab, portal + scholar in the
  village by day and night, every spell at rank I and IV, mana bar, spell bar with a cooldown overlay; checks: `#ui-tabs` no overflow at 1024,
  `.mag-trees` without horizontal scroll, spell bar does not overlap the hotbar / prompt, no console errors or warnings, light count unchanged
  after casting everything, village draw calls ≤ §19.6 budget + 12; an old v4 save (no `magic`, no `player.mana`) loads with full mana and
  0 talents.

### 22.20 As built (v5 integration; amendments to 22.1–22.19 — details in notes/<module>.md „v5“)
**Core** — engram costs total **116** (not 118: the v4 total was 109, §21.15's „111“ was a miscount; still all unlockable at level 17). Extra read-only
fields: `MAGIC.LABELS / RANK_NAMES / MAX_RANK / TIERS / ELEM_NAMES / CHECK` (self-check result, `[]` = consistent; nothing is logged),
`MAGIC_TREES[i].hex`, `SPELLS[id].glow / css / elemName`, `RUNE_STAFFS` / `SOCKET_RUNES` entries carry `id` + `name`, `RUNE_DUNGEONS[i].elemName`.
Raureif's fx entry has `flip: true` (UI shows `slowK −0.05` as „+5 % Verlangsamung“). Spell values the contract gives only in prose are fixed per
spell under the names listed in notes/00-core.js.md (e.g. chain `jumpRange / falloff / jumpDelay`, storm `first / interval / splashR / splash`,
avatar `armor[] / armorFlat / armorCap / lanceGap / lanceCost`, ravens `count[]` = raven count, `heal[]` = heal per second; wolves `dur` = `life`).
Input: when `e.key` is no letter (Option/AltGr symbol, dead key) keydown first reuses the letter that physical key produced before, then
`CORE_codeChar` (Option+Y on a German Mac still counts as 'y'); `press(code, ch)` records the code→char mapping.
**Icons** — every talent / spell / tree / dungeon id resolves to its table's `icon`; extra aliases `buff_shield|thorns|avatar|ravens|wolves|storm|
blizzard → spell_*`. The v4 aliases `thunder/frost/spirit/shield` keep their old targets (callers use `MAGIC_TREES[i].icon`).
**Audio** — open priorities: `spell_wolves`, `spell_ravens`, `shield_break` prio 2, every other spell prio 1; `spell_lance` gap 0.1. A replay inside a
sound's gap returns false (1.0 s for storm / blizzard / avatar / wolves / ravens / portal_hum, 0.15 s superconduct, 0.2 s shield_break).
**World** — portal collision always uses the contract's fixed circles (posts ±2 r 0.6, centre r 1.3) even when the model reports solids; the dais
(0.25 m) is not walkable height (feet may sink ≤ 0.25 m on its rim). If `createVillager('scholar')` throws / returns nothing, an innkeeper stands in.
Guard warning only when `spawnGuards` returned ≥ 1 creature (`_guarded` is set either way). `openedDay = -1` = unknown (counts from the current day);
restored days are clamped to ≤ the current day. Fallback notifies when `G.ui.openScholar` is missing. Nameplate fade uses the player's horizontal
distance (quantised 1/50). **Tests:** `tests/prelude.js` sets `G.world.chestGuards = false` for every v1–v4 scenario (they teleport next to chests,
e.g. s2's tundra spot, where guards killed the test player); g10 (guards) must set it back to `true`.
**Models** — portal `size {x:5.0, y:5.6, z:6.0}`, extra anchors `center/front`, 4 blockers tagged 'portal'; `createRuneStaff` extras (`glowMaterial,
itemId, gems, mid, length, setGlow(k)`), `createNameplate` + `dispose()`, `createRaven` + `wingspan` (model only; caller positions it, +Z forward).
**Fix pass (draw-call budget)**: villagers are ONE `SkinnedMesh` each (bones = the old pivots) whose material groups are collapsed into texture
families (`MDL_collapse`: cloth / skin / hair keep their textures, details share one untextured vertex-coloured Lambert, glow per vertex); the portal
is ONE skinned mesh (stone + runes + chains) + one fx quad mesh (floating runes, ground circle, halo) — `portal.runeGlow` (Vector3 x violet, y blue,
z chains) replaces `runeMaterials`. Measured (g11): village 146 calls (budget 152), portal + scholar + nameplate 11 (≤ 12).
`spiritLook` / `iceArmorLook` return a frozen no-op handle for invalid models; `iceArmorLook` has an `active` getter and steps itself from a sprite
render hook when `update()` is not called (65-magic additionally drives it for 2 s after the avatar ends). Held staffs: `userData.hold = 'staff'`.
**Player** — bow aiming reads its own `_faceAim` timer (set only by attacks), so a cast with a bow selected does not show the drawn-bow pose;
`faceCamera` sets `_faceCam` as specified. Mana-Met at full mana and thirst → „Dein Mana ist bereits voll.“. `spendMana(n ≤ 0 | NaN)` → true, nothing
spent; `addMana` returns the real change. `castAnim` returns a bool (false mounted / boat / dead / rolling). The equipped staff shows only on the back.
**Creatures** — `spawnGuards(kind 'bear')` spawns n bears. Guards > 300 m from the player fade (checked 1/s); guard packs never drift, recruit, count
as population or hunt at night. `heal()` refuses wild creatures. A lethal hit on a spirit wolf returns `{ killed:false, vanished:true, amount }`. Spirit wolves are summoned front-right / front-left first (fix pass)
and then heel; follow slots ±0.8 rad, 2.5 m behind (arrive/restart band 0.5 / 1.4 m); `elemDmgMult` is not applied on top of `spiritPower`. On `'talentsChanged'`
with reason 'load' the saved hp of elementals is re-applied (not the ratio). Spirit wolves: never saddled, tag colour `#9fffe0`, 'dismiss' fx + sound.
**Combat** — `aimHit` `dist` / `maxDist` count from the player's projection on the camera ray (search starts 0.8 m past the player); maxDist clamped to
[0.1, 1000]; `aimHit`/`segmentHit` also set `out.node`. `shockwave` free line uses `G.building.raycast(…, pad 0, minH 1.0)`: walls, palisades, doors,
foundations, roofs **and stations such as the workbench** shelter; chests / beds do not. `spellHit` returns its own reused result object (callers copy it before the next hit — 65-magic's Supraleiter does) and
defaults the direction to „away from the player“. H2's `armorMod` result is clamped to [0, 0.95]; non-finite hook results fall back to the
unhooked value. H1 runs before the shield block, so the shield's stamina cost uses the reduced damage. H3 runs after armour: the frost shield absorbs
the armour-reduced hit.
**Magic** — refusals of `rankUp / socket / unsocket / equipStaff / unequipStaff / respec` are silent API results `{ ok:false, code, reason }` (the UI
notifies the reason); only `cast` / `castSlot` notify. `canLearn` prereq text names the required rank as „(max/max)“ („Benötigt: Donnerzorn (5/5).“).
`respec({ free:true })` skips only the scholar distance; the gold is still charged. Extra `spellValue` keys: `falloff, knock, stun, chillT, slowK,
power, crit`. Crits: nova rolls once per cast, storm once per strike; blizzard ticks and raven pecks never crit. Storm splash and the Supraleiter
burst use `shockwave` with `minFall 1` (flat 50 %). `deserialize` also emits `'spellBarChanged'`. `slotState(i)` shows the GCD sweep when it is longer
than the spell's own cooldown; during the avatar the lance shows the avatar lance gap. Storm cloud at strike height − 1.5 (y + 17; `boltHeight` 18.5 since the fix pass — at 28 the cloud was always out of frame), dark, unfogged. Extra texts:
„In diesem Platz liegt kein Runenstab.“, „Unbekannter Zauber.“, unsocket notify „<Rune> aus dem <Stab> gelöst“. Every cross-module helper has a guarded
local fallback; a small fallback raven mesh exists if `Models.createRaven` is missing. `knowsAny()` follows the talents, so after a respec the HUD spell
bar hides until a spell talent is learned again (spell ranks are kept). Fix pass: `'superconduct'.dmg` = the hit on the target (copied before the
burst); horizontal beams bow upwards after the hand; shield / thorns / heal FX grow visibly with the rank; particles shrink near the camera.
**Crafting / Minimap** — the buff start text gets the usual „ (3:00)“. The portal glyph sits inside the village badge on the portal's true bearing; a
click there still returns the village travel POI (travel wins, §21.4); scholar/portal POIs share the glyph's `cx/cy` (x/z = world).
**UI** — tab sizing reduced at all widths (tab padding .95em, font .92em; title/right block min-width 12em) so six tabs fit at 1024 and 1280 px.
World-map legend row `['portal', 'Runen-Gelehrter & Runenportal', …]` after the altar row. Fix pass: badges keep their element
(CSS order), „(Rang I)“ never breaks in notifications, cooldowns with one decimal, tree-head subtitle spans the full head width. Extras: scholar left column (Talentpunkte, Sockel,
Folianten, wallet), rune reference list (socket tab), rank requirement chips, dungeon intro line, „Rang IV“ label at max rank; a spell dragged out
of the bar and dropped elsewhere is removed; clicking a filled bar slot with nothing picked picks that spell up; the talent tooltip adds a second red
line „Benötigt: <Name> (r/max).“ when both tier and prerequisite are missing.
**Loop** — magic is optional at boot (`LOOP_OPTIONAL = { magic: true }`): missing class → step skipped; a throwing constructor / `init()` is logged,
`G.magic = null`, the game still starts. `G.debug.learn` accepts `'th_wrath:5'` / `{ th_wrath: 5 }` and returns `{ ok, learned, levels, failed[] }`;
`spellTarget` tries nearby directions when the forward spot is water / village / blocked and returns null for unknown species; `state()` reports
`mana, maxMana, talentPoints`. `keyAs(code, key, init)` takes optional extra event fields (e.g. `{ shiftKey: true }`); tests/local.cjs injects it when
prelude.js has none. `node tests/local.cjs g11@1024x640` runs a scenario at another viewport; tools/smoke.cjs exits only after its report is flushed.
**Final fix pass (v5 review)** — binding amendments:
- *Balance* (core): `MAGIC.AVATAR_LANCE_GAP` / `SPELLS.avatar.lanceGap` **0.4 s**, `lanceCost` **× 0.75**; `SPELLS.heal.heal` **30/45/65/90**; `SPELLS.ravens.heal`
  **2/3/4/5** per s. **Supraleiter immunity**: a creature that superconducted cannot superconduct again for **2 s** (`MAG_SUPER_IMMUNE`, field
  `_magSuperT` on the creature); while immune the chill stays and the lightning hit rolls a normal crit. Storm target rule: when every valid target in
  the disc was struck in the last 2 strikes, the strike re-picks among all of them (a lone boss is struck every time).
- *Casting* (v6: the saddle refusal and the mounted H1–H3 bypass are superseded by §23.11 / §23.10 — every spell casts from every mount): Frostschild, Dornen-Aura and Gletscher-Avatar are refused in the saddle (code `'mounted'`, „Im Sattel hält dieser Zauber nicht – steig
  zuerst ab.“, after `'busy'`); the mounted branch of `damagePlayer` still bypasses H1–H3. `'playerDied'` also ends ground zones (storm, blizzard) and
  lances in flight. Dornen-Aura mana (+4 + thornsMana) only for a blow of a living wild Creature (not for source-less damage). Frostschild explosion:
  chill/slow only on creatures without a structure between them and the player (as the shockwave's damage). Ravens never pick a target sheltered by a
  structure (`structureBetween(c, 'player')`).
- *aimHit* (60-combat): after the camera-ray search, built pieces (`G.building.raycast` pad 0.03, minH 0) and `raycastStatic` are also tested on the
  line **player chest (pos + 1.4) → hit point**; a hit more than 0.15 m before the point wins (`kind 'structure'`, `dist` = chest distance). A wall the
  player stands against therefore stops bolt / chain / lance / zone aims. Zone ground point on a wall face (> 1 m above the ground) → its foot.
- *Input* (core §22.9): physical keys bound to game actions (`KeyW A S D E F Q C T R V X K B H M I J N`, `Tab`, `Space` — `CORE_CHAR_RESERVED`) never
  produce a character edge; a free key whose letter is no spell key (`CORE_SPELL_CHARS` 'zugy') stands for its US-layout character (AZERTY: the key at
  the Z position, `KeyZ` → 'w', casts slot Z; the AZERTY letter z on `KeyW` = forward never casts). Dvorak: u (on `KeyF`) is not reachable by key — the
  HUD slot click remains.
- *Save*: `deserialize` caps every spell rank at the highest rank the craft level allows (`RANK_REQ[r].level`; tomes are not refunded). SaveSystem
  `_collect`: an optional system missing this session (`G.magic` null after a failed init) writes back the section of the last applied save
  (`_carry`) instead of `null`.
- *Creatures*: spirit records keep their raw saved hp in `rec._loadHp` (creatures restore before magic) and `_refreshSoul` (every `'talentsChanged'`)
  now also recomputes `maxHp` of the records in the spirit realm (`_spiritMaxHp`; load → the saved hp, else the ratio). Never saved.
- *World*: guards spawned for a chest are kept on the chest record (`c._guards`, runtime); a refill spawns a new pack only when none of them is still
  alive (and in the creature list); while a living, conscious guard of the chest is within **30 m** of it, E is refused with „Die Runenwächter lassen
  dich nicht an die Truhe!“ (warn + error sound). Within 1.6 m of the scholar his prompt wins (`dist` 0) over the portal's front box.
- *FX*: zone discs are lifted only by the terrain rising above the fitted plane (16 samples, ≤ 0.6 m, + 0.12). Ravens orbit a centre 1.6 m ahead of
  the player (away from the camera) and shrink to nothing between 3.6 and 1.8 m from the camera. Lance head sprite 0.75 + 0.75·fx and a denser trail
  stream (× rank); nova ring stays flat (cosmetic on slopes, remaining).
- *UI*: `#hud-buffs` wraps (`flex-wrap`, `max-width: 28em`) — 8–9 badges stay in the left column, left of `#hud-feed`; cooldown overlay alpha .42 and
  the cooling icon only desaturated (no second darkening); the HUD spell bar is hidden in build mode; „Rang II“ never breaks in a notification,
  with or without parentheses; refused talent clicks notify (+ error sound) at most once per second per text.

---------------------------------------------------------------------------------------------------

## 23. v6: Ausrüstung, Bergbau, Reittiere & Bestien, Inventar-Komfort — BINDING

Five features: (A) a deep equipment system: 7 slots, per-piece stats, rarities with colour coding, compare tooltips, 2/4-piece set bonuses,
upgrades +1…+5 and gem sockets at the Waffenschmied in Kattegat; (B) mining & smithing: copper, tin, silver and rune ore veins with pickaxe
tiers, gem finds, smelting to bronze / steel / silver / rune ingots, complete leather / bronze / iron / steel / rune sets and four mount
armours; (C) mounts & beasts: auto-mount on H, saddles bound for good, bow + every spell from every mount, companion XP/levels, saddlebags,
one Space ability per rideable species, a permanent companion panel with stance buttons (J), wild-animal nameplates, six new tameable beasts
with elemental forms; (D) inventory comfort: drop with amount → loot bags in the world, permanent HUD weight, mouse wheel hotbar, sort by
type/rarity, Shift+click quick equip/store; (E) everything saved (autosave, 3 slots, JSON export/import); v1–v5 saves load.
§0 stays in force: German UI text, **no new lights** (glow = emissive / `MeshBasicMaterial` / additive sprites with `fog:false,
toneMapped:false, depthWrite:false`), no per-frame allocation, pools built once (and warmed up, §21.15), nothing may throw or warn, every
`deserialize` clears first and tolerates missing fields, pointer lock is never required.
New top-level names: core adds **`GEAR, ORES, MOUNT_ABILITIES, STANCES`** (shared, read-only by convention, not frozen; §2). No new
fragment; everything else is TAG-prefixed. Save format stays `version 1` / `v: 1`: every addition is an optional field, no new save key.
Deviations → notes/<module>.md „v6“ (§18); line numbers below are the current src (they drift — search the named function).

**Mapping notes** (deviations from the suggested mapping, decided from the scouting):
1. All pure tables and pure rules (slots, rarity, sets, gems, upgrade costs, pick tiers, ore table, mount abilities, stances, items, recipes,
   engrams, creature defs, elemental forms) live in **core** like every v1–v5 table. The set-bonus / stat **calculation is a pure core
   function** `GEAR.compute()` (the UI needs it for "what if" compare tooltips); **40-player** owns the worn state and the cached result
   `P.gear`. 80-crafting owns the upgrade/socket *service* (wallet + traders), not the slot data.
2. The chest slot **keeps its key `body`** (label „Brustpanzer“): no equip migration, the 8 existing tests that read `P.equip.body` /
   `unequip('body')` stay valid. `P.equip[slot]` stays an **item-id string**; per-instance data of worn pieces lives in `P.equipMeta[slot]`.
3. **No new NPC**: Brokk Eisenhand already *is* „Waffenschmied“ (`_npcLabel`), `village.npcs` is pinned to 4 (§19.6) and the forge/anvil
   sit ~1 m from him (a kind-11 prompt would fight his kind-5 prompt). His trade modal gets the tabs „Handel · Aufwerten · Sockeln“.
4. Armour/tools are crafted at the **workbench**, ores smelted at the **furnace** (instant, as v1). No anvil piece (building in Kattegat is
   forbidden; a station needs 70-building + UI + save work for no gameplay gain).
5. **Loot bags belong to 20-world** (world entities like treasure chests; saved in the `world` section; interaction kind 11); the model is
   30-models; the *drop action* is 40-player (`dropItem`), the UI only calls it.
6. Companion behaviour gets an **orthogonal field `stance`** (`aggressive|neutral|passive`); `mode` becomes movement only (`follow|stay`).
   Legacy mode `'aggressive'` → mode `'follow'` + stance `'aggressive'`. F toggles Folgen ⇄ Bleiben (tests/s4a updated, 23.21).
   KeyJ belongs to MountAndTamingSystem (like F).
7. **Fels-Troll / Runen-Titan are not rideable** (biped: no seat, rider pose, camera or drive feel; Space abilities are mount abilities).
   The troll is a heavy fighting companion with an AI ability. The other five new beasts are rideable quadrupeds.
8. Elemental ids: `fire` (Flammen-Säbelzahn), `shadow` (Nachtschatten-Panther), `thunder` (Sturm-Greif — the game's lightning elemental
   id is `thunder`), `frost` (Gletscher-Keiler) are **reused** with their existing combat branches; two **new ids** `nature`
   (Waldgeist-Elch) and `rune` (Runen-Titan) because nothing existing fits.
9. There are no „Hochland / Nachtwald / Gipfel / Pass“ biome ids: spawn rules = biome list + numeric terrain constraints (`def.spawn`)
   answered by a new world query `regionInfo()`.
10. HUD buttons need a free cursor: core gets **„Alt halten = Mauszeiger frei“** (gameplay continues, pointer unlocked, no attack on
    click). The companion panel sits **in `#hud-left` directly under the player bars** (as requested); `#hud-mount` is merged into it;
    `#hud-buffs` wraps at 34 em so the left column stays inside the 1280×720 budget.
11. Camera zoom moves to **Ctrl + Mausrad / trackpad pinch** (core records ctrl-wheel separately); the plain wheel cycles the hotbar outside
    build mode. Build mode keeps its wheel (tests s5, r15).
12. Worn gear still **does not count** toward carried weight (v1 rule; stated in the weight tooltip).
13. Armour values are **rebalanced for 7 slots** (`iron_armor` 0.42 → 0.24, `iron_helmet` 0.14 → 0.09); cap stays 0.75 (avatar 0.85).

### 23.1 Ownership

| File | Adds |
|---|---|
| `00-core.js` | `GEAR` (23.2), Inventory instance data (23.3), items (23.4), recipes/engrams/era 5 (23.5), `ORES` (23.6), creature defs + `ELEMENTALS` rows + `MOUNT_ABILITIES` + `STANCES` (23.7), InputManager `wheelZoom` + free cursor (23.8), `CORE_TYPE_ORDER` += `gem`, `barding` |
| `05-icons.js` | icons 23.19 |
| `10-audio.js` | sounds + creature voices 23.19 |
| `20-world.js` | ore veins (placement, meshes, tiers, gems), `regionInfo`, loot bags (entity, pool, interaction kind 11, save), treasure loot/overflow (23.12) |
| `30-models.js` | Viking armour by slot/tier + upgrade glow, new held items + shields, 5 quadrupeds + troll, saddles, mount armour, elemental looks `nature`/`rune` + 6 dressings, loot bag (23.13) |
| `40-player.js` | 7 equip slots, `equipMeta`, `gear` cache, cold/speed/stamina/hp-regen from gear, wheel hotbar, Ctrl-wheel zoom, `dropItem`, bow + abilities from the saddle, save (23.9) |
| `50-creatures.js` | 6 species (AI, ride, names, alpha, spawn), stances + J, auto-mount, bound saddles, mount armour, XP shares, saddlebags, abilities, nameplates, overflow → bags, save (23.14) |
| `55-boats.js` | nothing |
| `60-combat.js` | armour/block from `P.gear`, weapon upgrades + gems, bow from the saddle, mounted hooks H1/H3, mining tiers + gems + XP, mount attacks of new species, overflow → bags (23.10) |
| `65-magic.js` | gear feeds stats (mana, spell damage, mana regen); saddle refusal removed (23.11) |
| `70-building.js` | refund overflow → loot bag; instance-safe refunds (23.16) |
| `80-crafting.js` | smith service (upgrade/socket), trader data, `syncPlayerStats()`, quest pool entries (23.15) |
| `85-minimap.js` | loot-bag POIs, colours of the new elements (23.18) |
| `90-ui.js`, `ui.html`, `ui.css` | equip doll ×7, rarity, instance-aware grids/tooltips + compare, set rows, sort, Shift-click, drop dialog, bag modal, smith tabs, tame view (bound saddle, armour slot, stances, XP, bags), HUD weight, HUD companion panel, texts (23.17) |
| `99-loop.js` | debug helpers, tests g12–g16, updates of older tests (23.20, 23.21) |

### 23.2 Core: `GEAR` (pure; read-only data + pure helpers)
```js
const GEAR = {
  SLOTS: ['head', 'body', 'legs', 'feet', 'cloak', 'shield', 'talisman'],   // P.equip keys = UI order = data-idx of .slot[data-inv="e"]
  SLOT_LABEL: { head: 'Helm', body: 'Brustpanzer', legs: 'Beinschienen', feet: 'Stiefel', cloak: 'Umhang', shield: 'Schild', talisman: 'Talisman' },
  SLOT_GHOST: { head: 'leather_helm', body: 'leather_armor', legs: 'leather_legs', feet: 'leather_boots', cloak: 'cloak_fur',
                shield: 'round_shield', talisman: 'talisman_wolf' },               // grey placeholder icon of an empty slot
  RARITY: ['common', 'rare', 'epic', 'legendary'],
  RARITY_NAME:  { common: 'Gewöhnlich', rare: 'Selten', epic: 'Episch', legendary: 'Legendär' },
  RARITY_COLOR: { common: '#c9ccd1', rare: '#4aa3ff', epic: '#b06cff', legendary: '#ff9d2e' },
  RARITY_RANK:  { common: 0, rare: 1, epic: 2, legendary: 3 },
  RARITY_COST:  { common: 1, rare: 1.5, epic: 2, legendary: 3 },
  UP_MAX: 5, UP_PCT: 0.08, UP_BLOCK: 0.015,       // per level: +8 % of base armour / weapon damage; shields +1.5 block points
  UP_INGOTS: [2, 3, 5, 8, 12],                    // material for target level 1..5; non-ingot materials (hide, fur, wood) × 3
  UP_GOLD: [1, 2, 4, 7, 12],                      // Goldmünzen × RARITY_COST, Hacksilber = round(gold × mult × 100)
  SOCKET_FEE: 100,                                // Hacksilber per gem set (removal is free)
  GEM_IDS: ['gem_ruby', 'gem_sapphire', 'gem_emerald'],
  GEMS: {
    gem_ruby:     { fx: { dmg: 0.10 },                      color: '#e0324a', text: '+10 % Waffenschaden (Nah- und Fernkampf)' },
    gem_sapphire: { fx: { mana: 30, spellDmg: 0.05 },       color: '#3f7bff', text: '+30 maximales Mana, +5 % Zauberschaden' },
    gem_emerald:  { fx: { hpRegen: 0.5, staminaRegen: 0.10 }, color: '#2fcf6a', text: '+0,5 Leben pro Sekunde, +10 % Ausdauer-Regeneration' } },
  SETS: { /* 23.2.2 */ },
  PICK_NAMES: { 1: 'Spitzhacke', 2: 'Bronzespitzhacke', 3: 'Eisenspitzhacke', 4: 'Stahlspitzhacke' },
  LEGENDARY: ['helm_jarl', 'cloak_valkyrie', 'shield_yggdrasil', 'talisman_odin'],
  STAT_KEYS: ['armor', 'block', 'staminaRegen', 'cold', 'mana', 'speed', 'melee', 'dmg', 'spellDmg', 'manaRegen', 'maxStamina', 'carry',
              'hpRegen', 'blockStamina'],
  STAT_LABEL: { armor: 'Rüstung', block: 'Blocken', staminaRegen: 'Ausdauer-Regeneration', cold: 'Kälteschutz', mana: 'Mana',
    speed: 'Laufgeschwindigkeit', melee: 'Nahkampfschaden', dmg: 'Waffenschaden', spellDmg: 'Zauberschaden', manaRegen: 'Mana-Regeneration',
    maxStamina: 'Ausdauer', carry: 'Tragkraft', hpRegen: 'Lebensregeneration', blockStamina: 'Block-Ausdauerkosten' },
  STAT_UNIT: { armor: '%', block: '%', staminaRegen: '%', cold: '%', mana: '', speed: '%', melee: '%', dmg: '%', spellDmg: '%',
    manaRegen: '%', maxStamina: '%', carry: ' kg', hpRegen: '/s', blockStamina: '%' },      // '%' → value × 100, German comma
  STAT_BETTER: { blockStamina: -1 },              // −1 = lower is better (compare colours); everything else +1
  // ── pure helpers (no G access) ──
  rarity(id)              // ITEMS[id].rarity || 'common' ('common' for unknown ids)
  slotOf(id)              // 'shield' for type 'shield'; ITEMS[id].slot for type 'armor' when it is one of SLOTS; else null
  upgradable(id)          // !!ITEMS[id].mat && (type 'armor' (slot ≠ 'talisman') | 'shield' | 'weapon')
  socketable(id)          // type 'weapon' or (type 'armor' && slot 'talisman')
  upMult(up)              // 1 + UP_PCT × clamp(up|0, 0, UP_MAX)
  upCost(id, toLevel)     // → { mat, n, silver } | null   (null: not upgradable or toLevel ∉ 1..5)
                          //   n = UP_INGOTS[toLevel−1] × (mat ends with '_ingot' ? 1 : 3); silver = round(UP_GOLD[toLevel−1] × RARITY_COST[r] × 100)
  cleanInst(id, up, gem)  // → { up, gem } validated: up int 1..5 only if upgradable (else 0); gem ∈ GEM_IDS only if socketable (else null)
  slotCopy(s, count)      // → null | { id, count } + `up` (only if > 0) + `gem` (only if set), validated through cleanInst; count defaults to s.count
  hasInst(s)              // !!s && ((s.up | 0) > 0 || !!s.gem)
  sameStack(a, b)         // a && b && a.id === b.id && (a.up|0) === (b.up|0) && (a.gem || null) === (b.gem || null)
  instKey(s)              // '' for null, else `${id}:${count}:${up|0}:${gem||''}` (UI diff signature)
  mineNode(type)          // ORES[type] || null  (23.6; every "is this a stone/ore node" check uses it)
  pickTier(id)            // ITEMS[id].tool === 'pick' ? (ITEMS[id].pickTier || 1) : 0
  itemStats(id, up, gem, out)   // one piece: fills out[k] for every STAT_KEYS k (0 default) — armor × upMult(up), block (shields)
                                // min(0.95, block + UP_BLOCK·up), staminaRegen/cold/mana/speed as listed (cold: `warm:true` without
                                // `cold` → 1), + the gem's fx; weapons add out.weaponDmg = dmg × upMult(up). Returns out.
  compute(equip, meta, held, out)   // 23.2.1 — the whole loadout; never called per frame (allocation of small arrays allowed)
};
```

#### 23.2.1 `GEAR.compute(equip, meta, held, out) -> out`
Inputs: `equip` = `{ slot: itemId | null }` (7 keys), `meta` = `{ slot: { up, gem } | null }`, `held` = the selected hotbar slot object
(may be null). `out` gets every `STAT_KEYS` field plus `sets: { leather, bronze, iron, steel, rune }` (counts) and `bonuses: [{ set, need,
on, text }]` (every tier of every set with ≥ 1 worn piece, `on` = count ≥ need). Rules, in this order:
1. For each slot with a known id: add `itemStats(id, meta.up, slot === 'talisman' ? meta.gem : null)` — armour slots and the shield add
   `armor`; the shield sets `block` (only one shield); everything else sums.
2. Held weapon gem: if `held` is a weapon with `gem`, add that gem's fx (active only while held). The held weapon's `up` is **not** added
   here (combat multiplies the weapon damage itself, 23.10).
3. Sets: count worn ids by `ITEMS[id].set`; for every set tier with count ≥ need add its fx (cumulative: 4 pieces = 2-piece + 4-piece).
4. `armor = armor × (1 + armorPct)` (armorPct only comes from set fx; it is not kept as a field); clamps: `speed ∈ [−0.15, 0.25]`,
   `staminaRegen ≥ −0.5`, `cold ≥ 0`, `blockStamina ≥ −0.5`. The armour **cap is applied by the consumer** (combat / magic `armorMod`).
Empty loadout → every stat 0, `block` 0.

#### 23.2.2 `GEAR.SETS` (members = item ids with `set: <key>`; bonuses cumulative)

| key | name | members | 2 pieces | 4 pieces |
|---|---|---|---|---|
| `leather` | Leder-Set | leather_helm, leather_armor, leather_legs, leather_boots | `staminaRegen +0.10` „+10 % Ausdauer-Regeneration“ | `speed +0.05`, `cold +0.2` „+5 % Laufgeschwindigkeit, +20 % Kälteschutz“ |
| `bronze` | Bronze-Set | bronze_helm, bronze_armor, bronze_legs, bronze_boots | `carry +15` „+15 kg Tragkraft“ | `maxStamina +0.15` **„+15 % Ausdauer“** |
| `iron` | Eisen-Set | iron_helmet, iron_armor, iron_legs, iron_boots | `melee +0.05` „+5 % Nahkampfschaden“ | `armorPct +0.10`, `blockStamina −0.2` „+10 % Rüstung, Blocken kostet 20 % weniger Ausdauer“ |
| `steel` | Stahl-Set | steel_helm, steel_armor, steel_legs, steel_boots | `staminaRegen +0.10` „+10 % Ausdauer-Regeneration“ | `melee +0.20`, `armorPct +0.20` **„+20 % Nahkampfschaden & Rüstung“** |
| `rune` | Runen-Set | rune_helm, rune_armor, rune_legs, rune_boots, rune_cloak | `mana +20` „+20 maximales Mana“ | `spellDmg +0.25`, `manaRegen +0.25` **„+25 % Zauberschaden & Mana-Regeneration“** |

Shape: `SETS[key] = { key, name, members: [...], tiers: [{ need: 2, fx: {...}, text }, { need: 4, fx: {...}, text }] }`. The user's three
examples are the 4-piece bonuses verbatim.

### 23.3 Core: inventory slots carry instance data
**Slot shape** (every `Inventory`: player, chests, creature packs/saddlebags, loot bags): `{ id, count }` plus, only for stack-1 gear,
optional `up` (int 1..5, only if `GEAR.upgradable(id)`) and `gem` (a `GEM_IDS` id, only if `GEAR.socketable(id)`). Defaults are **omitted**
(never `up: 0`, never `gem: null`). Plain `{ id, count }` stays legal everywhere (tests write slots directly: g7.js:200/213/224, g10.js:52
with an extra `_fill`, village/v3.js:11 — unknown extra fields survive in memory but are not saved). **Rarity is fixed per id**, never per slot.
Gear never stacks (`stack: 1`). Every place that moves, copies or serializes a slot uses `GEAR.slotCopy` / `addSlot` / `putAt`.

Inventory API (00-core.js:199-475) — changed / new:
```js
add(id, count = 1, inst = null) -> leftover   // inst (a slot-like object): if GEAR.hasInst(inst) the new slots get its validated up/gem
                                               // and it never tops up existing stacks; inst === null → exactly the old behaviour,
                                               // but step 1 (top-up) only merges into stacks WITHOUT instance data
addSlot(s) -> leftover                         // = add(s.id, s.count, s)
putAt(i, s) -> bool                            // slot i must be empty (else false); stores GEAR.slotCopy(s); emits invChanged
touch()                                        // emits 'invChanged' after an in-place mutation (upgrade service, 23.15)
removeAt(i, n) -> GEAR.slotCopy(s, taken)      // carries up/gem (old: a fresh { id, count })
transferTo(other, i, n) -> moved               // other.add(s.id, n, s) — instance preserved
move(from, to)                                 // merges only when GEAR.sameStack(a, b) && !GEAR.hasInst(a); else swaps the objects
_removeRaw(id, n)                              // pass 1: slots WITHOUT instance data (back first, as before); pass 2: instance slots,
                                               // lowest `up` first — so remove()/consume()/sell/quests never eat an upgraded piece first
sort(from = 0, mode = 'type')                  // plain stacks merge per id as before; instance slots stay separate objects.
                                               // 'type': typeRank ↑, rarityRank ↓, name (de) ↑, up ↓ · 'rarity': rarityRank ↓, typeRank ↑, name ↑, up ↓
serialize()                                    // [{ id, count, up?, gem? } | null]
deserialize(data)                              // accepts { id, count, up?, gem? } and [id, count]; up/gem via GEAR.cleanInst; overflow rules unchanged
```
`spaceFor/canAdd/count/has/weight/firstIndexOf/freeSlots/clear/isEmpty` unchanged (gear is stack 1, so `spaceFor` already counts one per
free slot). `CORE_TYPE_ORDER` += `gem: 8.2, barding: 5.5` (saddle 5, barding 5.5, food 6).

**Call sites that copy/move slots** (owner fixes its own; verified list of the scouting):

| Where | Owner | v6 rule |
|---|---|---|
| `Inventory.add/removeAt/transferTo/move/sort/serialize/deserialize/_removeRaw` (00-core.js:216-470) | core | as above |
| `equipFromInventory` :1524-1552, `unequip` :1554-1568, `serialize/deserialize` equip :2066/:2112-2117 | 40-player | 23.9 (instance → `equipMeta` and back) |
| drink `becomes` :1476 | 40-player | plain (drinks carry no instance) — unchanged |
| creature death/release copies :3682/:4123, `_giveLoot` :3748, ritual return :4234-4239, pack save :4728/:4819 | 50-creatures | `GEAR.slotCopy` + `G.inv.addSlot`; overflow → `G.world.dropBag` (23.14) |
| demolish `transferTo` :2308 (ok), `_refundPiece` :3371, `_payRefund` :3386 | 70-building | chest contents with instance data are refunded as separate slot objects (`addSlot`); overflow → bag (23.16) |
| `craft` :957-973, `buy` :1141-1166, `sell` :1186-1198, quest hand-in :1495 | 80-crafting | unchanged (crafted/bought items are plain; removal by id uses the plain-first rule) |
| `_openTreasure` :4447-4489 | 20-world | plain adds; overflow → bag (23.12) |
| `_move` :4440-4483 (`{ id: a.id, count: a.count }` at :4469), split :4506, `_slotItem` :4271-4287, `UI_SlotGrid.render` :489-533 | 90-ui | `putAt`/`GEAR.slotCopy`; merge only `sameStack`; split only plain stacks; `_slotItem('e')` returns `P.equipItem(slot)`; grid diff by `GEAR.instKey` (23.17) |
| `_putSimilar` :3461-3479, `_moveAll` :4224, `_quick` :4413, `_quickHotbar` :4424 | 90-ui | already go through `transferTo`/`move` → correct once core is |
| staff equip/unequip/socket (65-magic.js:1310-1432) | 65-magic | no change: staffs are never upgradable/socketable |
| `debug.give` (99-loop.js:1377) | 99-loop | plain; new `debug.giveInst` (23.20) |

### 23.4 Core: items (`ITEMS`; names unique — 90-ui builds a name map; append in the listed groups)
New item fields (all optional): `rarity` (default common), `set` (23.2.2 key), `mat` (upgrade material item id → upgradable), `gearTier`
(model look: `'leather'|'fur'|'bronze'|'iron'|'steel'|'rune'|'wood'|'legend'`), `cold` (Kälteschutz, 1.0 = 100 %), `mana` (+max mana),
`speed` (move speed fraction), `staminaRegen` (fraction), `pickTier` (picks), `species` (saddles, barding). Stats not listed are 0.
`desc` strings below are binding (German, one or two sentences); armour % in desc = `armor × 100`.

**Changed existing items**

| id | change |
|---|---|
| `stone_pick` | `pickTier: 1` (name stays „Spitzhacke“) |
| `iron_pick` | `pickTier: 3` |
| `leather_armor` | `set: 'leather', mat: 'hide', gearTier: 'leather', cold: 0.1` (armor 0.15 unchanged) |
| `fur_armor` | `mat: 'fur', gearTier: 'fur', cold: 1.0` (armor 0.25, `warm: true` kept; no set) |
| `iron_armor` | `armor: 0.24, speed: -0.03, set: 'iron', mat: 'iron_ingot', gearTier: 'iron'`; desc „Genietetes Kettenhemd. Schwer, aber kaum zu durchdringen (24 %).“ |
| `iron_helmet` | `armor: 0.09, set: 'iron', mat: 'iron_ingot', gearTier: 'iron'`; desc „Nasalhelm aus Eisen. Schützt den Kopf (9 %).“ |
| `round_shield` | `mat: 'wood', gearTier: 'wood'` (block 0.7, stamina 8) |
| `wood_club`, `spear`, `bow` | `mat: 'wood'` |
| `iron_sword`, `war_axe`, `frostbite_axe` | `mat: 'iron_ingot'` |
| `horse_saddle`, `bear_saddle`, `mammoth_saddle` | desc + „ Wird beim Anlegen dauerhaft an das Tier gebunden.“ |

**Resources, gems, trophies** (type `resource` unless noted; stack 100 unless noted)

| id | name | weight | rarity | color | desc |
|---|---|---|---|---|---|
| `copper_ore` | Kupfererz | 1.0 | common | `#c8733a` | „Grünlich angelaufenes Erz von Küste und Hügeln. Mit Zinn im Schmelzofen wird daraus Bronze.“ |
| `tin_ore` | Zinnerz | 1.0 | common | `#b9c0c4` | „Mattgraues Erz aus Küstenfelsen und Hügeln – die zweite Hälfte der Bronze.“ |
| `silver_ore` | Silbererz | 1.1 | common | `#dfe7f2` | „Glitzerndes Erz aus dem felsigen Hochland. Silber bindet Runenkraft.“ |
| `rune_ore` | Runenerz | 1.2 | rare | `#5a8cff` | „Mithril aus der tiefen Tundra, von blauen Adern durchzogen. Nur Eisen- oder Stahlspitzhacken brechen es.“ |
| `bronze_ingot` | Bronzebarren | 0.8 | common | `#c9893f` | „Kupfer und Zinn, im Feuer vereint. Härter als Kupfer, leichter als Eisen.“ |
| `steel_ingot` | Stahlbarren | 0.8 | rare | `#cfd6e0` | „Mehrfach gefaltetes, gehärtetes Eisen – das Metall der Jarle.“ |
| `silver_ingot` | Silberbarren | 0.6 | rare | `#e8eef6` | „Reines Silber für Runen- und Magierausrüstung.“ |
| `rune_ingot` | Runenbarren | 0.7 | epic | `#6f9dff` | „Geschmolzenes Mithril mit Silber. Kalt, leicht und von Runenlicht durchzogen.“ |
| `gem_ruby` | Roher Rubin | 0.1 | rare | `#e0324a` | type `gem`, stack 20: „Ein blutroter Edelstein. Gesockelt: +10 % Waffenschaden.“ |
| `gem_sapphire` | Roher Saphir | 0.1 | rare | `#3f7bff` | type `gem`, stack 20: „Ein tiefblauer Edelstein. Gesockelt: +30 maximales Mana, +5 % Zauberschaden.“ |
| `gem_emerald` | Roher Smaragd | 0.1 | rare | `#2fcf6a` | type `gem`, stack 20: „Ein grüner Edelstein voller Lebenskraft. Gesockelt: +0,5 Leben/s, +10 % Ausdauer-Regeneration.“ |
| `sabre_fang` | Säbelzahn-Fangzahn | 0.8 | rare | `#efe6cf` | stack 20: „Ein handlanger Reißzahn. Händler und Runenpriester zahlen gut dafür.“ |
| `griffin_feather` | Greifenfeder | 0.2 | rare | `#dfe8f2` | stack 50: „Eine armlange, sturmgraue Schwungfeder eines Frost-Greifs.“ |

**Picks** (type `tool`, `tool: 'pick'`, stack 1, range 2.4, knockback 1.5, anim `chop`, stamina 5, woodMult 0)

| id | name | pickTier | dmg | stoneMult | cooldown | weight | rarity | color | desc |
|---|---|---|---|---|---|---|---|---|---|
| `bronze_pick` | Bronzespitzhacke | 2 | 12 | 1.5 | 0.68 | 2.6 | common | `#c9893f` | „Bronzene Hacke. Bricht Silberadern und gibt mehr Erz.“ |
| `steel_pick` | Stahlspitzhacke | 4 | 22 | 2.5 | 0.6 | 3.0 | rare | `#cfd6e0` | „Gehärtete Stahlhacke. Bricht jedes Erz, selbst Runenerz, im Nu.“ |

**Armour** (type `armor`, stack 1; columns: slot · armor · other stats · weight · rarity · set · mat · gearTier)

| id | name | slot | armor | other | w | rarity | set | mat | tier |
|---|---|---|---|---|---|---|---|---|---|
| `leather_helm` | Lederkappe | head | 0.04 | cold 0.1, staminaRegen 0.02 | 1.5 | common | leather | hide | leather |
| `leather_legs` | Lederbeinlinge | legs | 0.06 | cold 0.1 | 3.0 | common | leather | hide | leather |
| `leather_boots` | Lederstiefel | feet | 0.03 | cold 0.1, speed 0.03 | 1.5 | common | leather | hide | leather |
| `cloak_fur` | Fellumhang | cloak | 0.02 | cold 0.5 | 2.5 | common | — | fur | fur |
| `bronze_helm` | Bronzehelm | head | 0.07 | — | 3.0 | common | bronze | bronze_ingot | bronze |
| `bronze_armor` | Bronze-Schuppenpanzer | body | 0.20 | speed −0.02 | 10 | common | bronze | bronze_ingot | bronze |
| `bronze_legs` | Bronze-Beinschienen | legs | 0.08 | — | 5.0 | common | bronze | bronze_ingot | bronze |
| `bronze_boots` | Bronzestiefel | feet | 0.04 | staminaRegen 0.03 | 2.5 | common | bronze | bronze_ingot | bronze |
| `iron_legs` | Eisen-Beinschienen | legs | 0.10 | speed −0.01 | 6.0 | common | iron | iron_ingot | iron |
| `iron_boots` | Eisenstiefel | feet | 0.05 | — | 3.0 | common | iron | iron_ingot | iron |
| `steel_helm` | Stahlhelm | head | 0.10 | — | 4.0 | rare | steel | steel_ingot | steel |
| `steel_armor` | Stahl-Plattenpanzer | body | 0.28 | speed −0.03 | 15 | rare | steel | steel_ingot | steel |
| `steel_legs` | Stahl-Beinschienen | legs | 0.12 | speed −0.01 | 7.0 | rare | steel | steel_ingot | steel |
| `steel_boots` | Stahlstiefel | feet | 0.06 | — | 3.5 | rare | steel | steel_ingot | steel |
| `rune_helm` | Runenhelm | head | 0.10 | mana 15, cold 0.15 | 3.0 | epic | rune | rune_ingot | rune |
| `rune_armor` | Runen-Kettenpanzer | body | 0.27 | mana 25, cold 0.2 | 11 | epic | rune | rune_ingot | rune |
| `rune_legs` | Runen-Beinschienen | legs | 0.11 | mana 10, cold 0.15 | 5.0 | epic | rune | rune_ingot | rune |
| `rune_boots` | Runenstiefel | feet | 0.06 | mana 10, cold 0.15, speed 0.03 | 2.5 | epic | rune | rune_ingot | rune |
| `rune_cloak` | Runenumhang | cloak | 0.03 | mana 20, cold 0.4 | 2.0 | epic | rune | silver_ingot | rune |
| `talisman_wolf` | Wolfszahn-Amulett | talisman | 0 | staminaRegen 0.05, speed 0.02 | 0.2 | common | — | — | leather |
| `silver_ring` | Silberring | talisman | 0 | mana 20 | 0.1 | rare | — | — | steel |
| `talisman_silver` | Silberamulett | talisman | 0 | mana 15, staminaRegen 0.05, cold 0.1 | 0.3 | rare | — | — | steel |
| `rune_amulet` | Runenamulett | talisman | 0 | mana 30, staminaRegen 0.05 | 0.3 | epic | — | — | rune |
| `helm_jarl` | Jarlshelm | head | 0.12 | staminaRegen 0.10, cold 0.25, mana 10 | 4.0 | legendary | — | rune_ingot | legend |
| `cloak_valkyrie` | Walkürenumhang | cloak | 0.04 | cold 0.6, speed 0.06, staminaRegen 0.15 | 2.0 | legendary | — | rune_ingot | legend |
| `talisman_odin` | Odins Auge | talisman | 0 | mana 40, staminaRegen 0.10, speed 0.03, cold 0.2 | 0.3 | legendary | — | — | legend |

Set totals (head+body+legs+feet, +0): leather 0.28 · bronze 0.39 · iron 0.48 · steel 0.56 (×1.2 = 0.672 with 4 pieces) · rune 0.54
(+70 mana with 4 rune pieces + cloak). Talismans are not upgradable (no `mat`) but socketable; ring and amulets share the talisman slot.
Descs (binding): leather_helm „Weiche Lederkappe mit Fellfutter (4 %).“ · leather_legs „Beinlinge aus gehärtetem Leder (6 %).“ ·
leather_boots „Leichte Stiefel für schnelle Jäger (3 %, +3 % Laufgeschwindigkeit).“ · cloak_fur „Schwerer Fellumhang gegen Wind und Schnee
(+50 % Kälteschutz).“ · bronze_helm „Bronzener Spangenhelm (7 %).“ · bronze_armor „Panzer aus überlappenden Bronzeschuppen (20 %).“ ·
bronze_legs „Bronzene Beinschienen über Lederhosen (8 %).“ · bronze_boots „Bronzebeschlagene Stiefel (4 %).“ · iron_legs „Genietete
Eisen-Beinschienen (10 %).“ · iron_boots „Schwere Stiefel mit Eisenkappen (5 %).“ · steel_helm „Geschlossener Stahlhelm mit Wangenklappen
(10 %).“ · steel_armor „Plattenpanzer aus gefaltetem Stahl (28 %).“ · steel_legs „Stählerne Beinschienen (12 %).“ · steel_boots „Stahlstiefel
mit Gelenkplatten (6 %).“ · rune_helm „Runenhelm aus Mithril; die Gravuren nähren dein Mana (10 %, +15 Mana).“ · rune_armor „Leichter
Mithril-Kettenpanzer voller Runen (27 %, +25 Mana).“ · rune_legs „Runen-Beinschienen aus Mithril (11 %, +10 Mana).“ · rune_boots „Leichte
Runenstiefel (6 %, +10 Mana).“ · rune_cloak „Umhang mit eingewebten Silberrunen (+20 Mana, +40 % Kälteschutz).“ · talisman_wolf „Ein
Wolfszahn an einer Lederschnur. Hat einen Sockel.“ · silver_ring „Ein schlichter Silberring (+20 Mana). Hat einen Sockel.“ ·
talisman_silver „Silberamulett mit Runenknoten (+15 Mana). Hat einen Sockel.“ · rune_amulet „Mithril-Amulett, in dem Runen pulsieren
(+30 Mana). Hat einen Sockel.“ · helm_jarl „Der Helm eines vergessenen Jarls, goldbeschlagen. Legendär.“ · cloak_valkyrie „Federleichter
Umhang der Walküren – du läufst schneller und frierst nie. Legendär.“ · talisman_odin „Ein Bernsteinauge in Gold gefasst – Odins Blick
schärft deinen Geist. Legendär. Hat einen Sockel.“

**Shields** (type `shield`, stack 1; `block` = blocked share, `stamina` = block stamina cost base)

| id | name | block | stamina | armor | other | w | rarity | mat | tier | desc |
|---|---|---|---|---|---|---|---|---|---|---|
| `iron_shield` | Eisenbeschlagener Schild | 0.78 | 8 | 0.02 | — | 7.0 | common | iron_ingot | iron | „Rundschild mit eisernem Rand und Buckel (blockt 78 %).“ |
| `steel_shield` | Stahlschild | 0.82 | 7 | 0.03 | — | 8.0 | rare | steel_ingot | steel | „Ein Schild aus Stahlplatten (blockt 82 %).“ |
| `rune_shield` | Runenschild | 0.84 | 6 | 0.03 | mana 15 | 6.0 | epic | rune_ingot | rune | „Leichter Mithrilschild mit leuchtenden Runen (blockt 84 %, +15 Mana).“ |
| `shield_yggdrasil` | Yggdrasil-Schild | 0.90 | 5 | 0.05 | staminaRegen 0.10 | 6.0 | legendary | rune_ingot | legend | „Aus dem Holz des Weltenbaums geschnitzt (blockt 90 %). Legendär.“ |

**Saddles** (type `saddle`, stack 1) and **mount armour** (type `barding`, stack 1, `armor` = damage reduction of the creature)

| id | name | species | w | rarity | color | desc |
|---|---|---|---|---|---|---|
| `elk_saddle` | Elchsattel | elk | 12 | common | `#7a4a28` | „Breiter Ledersattel mit Geweihgriffen. Wird beim Anlegen dauerhaft an den Elch gebunden.“ |
| `sabretooth_saddle` | Säbelzahnsattel | sabretooth | 12 | rare | `#8a5a2a` | „Fellgepolsterter Sattel mit Bronzebeschlägen. Wird beim Anlegen dauerhaft gebunden.“ |
| `panther_saddle` | Panthersattel | panther | 10 | rare | `#2a2430` | „Schlanker, lautloser Sattel aus dunklem Leder. Wird beim Anlegen dauerhaft gebunden.“ |
| `griffin_saddle` | Greifensattel | griffin | 16 | epic | `#c8b07a` | „Sattel mit Steigbügeln und Haltegurten für den Flug. Wird beim Anlegen dauerhaft gebunden.“ |
| `iceboar_saddle` | Keilersattel | iceboar | 12 | common | `#6a5a4a` | „Kurzer, fester Sattel für den Rücken eines Eis-Keilers. Wird beim Anlegen dauerhaft gebunden.“ |
| `horse_armor` | Eisen-Pferdepanzer | horse | 30 | rare | `#8f98a2` | barding `armor: 0.25`: „Kettenbehang und Rossstirn aus Eisen. Dein Pferd erleidet 25 % weniger Schaden.“ |
| `bear_armor` | Runen-Bärenrüstung | bear | 40 | epic | `#5a7cff` | barding `armor: 0.30`: „Mithrilplatten mit Runen für einen Kriegsbären (−30 % Schaden).“ |
| `mammoth_armor` | Mammut-Kriegspanzer | mammoth | 80 | epic | `#7d8690` | barding `armor: 0.30`: „Stahlplatten, Kettenvorhänge und Stoßzahnkappen für ein Kriegsmammut (−30 % Schaden).“ |
| `griffin_armor` | Greifen-Brustplatte | griffin | 24 | epic | `#cfd6e0` | barding `armor: 0.25`: „Eine leichte Brustplatte aus Stahl und Silber für einen Greif (−25 % Schaden).“ |

Barding `gearTier`: horse_armor `iron`, bear_armor `rune`, mammoth_armor `steel`, griffin_armor `steel`. Barding is not upgradable.

### 23.5 Core: recipes, engrams, eras

**Recipes** (`RECIPES[outId]`; every id in exactly one engram, §4.7; `xp` in brackets)

| station | out (count) | cost | engram |
|---|---|---|---|
| furnace | bronze_ingot (1) | copper_ore 2, tin_ore 1, wood 1 [3] | e_furnace |
| furnace | steel_ingot (1) | iron_ingot 2, wood 2, flint 1 [5] | e_steel |
| furnace | silver_ingot (1) | silver_ore 2, wood 1 [4] | e_silver |
| furnace | rune_ingot (1) | rune_ore 2, silver_ingot 1, wood 2 [8] | e_rune_forge |
| workbench | bronze_pick | bronze_ingot 4, wood 4, hide 1 [16] | e_bronze_tools |
| workbench | steel_pick | steel_ingot 4, wood 4, hide 2 [36] | e_steel |
| workbench | leather_helm / leather_legs / leather_boots | hide 5 fiber 4 [10] / hide 8 fiber 6 [12] / hide 5 fiber 4 [10] | e_leather |
| workbench | talisman_wolf | wolf_pelt 1, hide 1, fiber 4 [10] | e_leather |
| workbench | cloak_fur | fur 8, hide 2, fiber 6 [14] | e_fur |
| workbench | bronze_helm / bronze_armor / bronze_legs / bronze_boots | bronze_ingot 4 hide 2 [16] / bronze_ingot 10 hide 4 fiber 6 [30] / bronze_ingot 6 hide 2 [20] / bronze_ingot 3 hide 3 [14] | e_bronze_armor |
| workbench | iron_legs / iron_boots / iron_shield | iron_ingot 8 hide 2 [26] / iron_ingot 4 hide 3 [18] / iron_ingot 6 wood 10 hide 4 [24] | e_iron_armor |
| workbench | silver_ring / talisman_silver | silver_ingot 3 [20] / silver_ingot 4, hide 1, fiber 2 [24] | e_silver |
| workbench | steel_helm / steel_armor / steel_legs / steel_boots / steel_shield | steel_ingot 6 hide 2 [30] / steel_ingot 14 hide 6 fiber 8 [60] / steel_ingot 9 hide 3 [40] / steel_ingot 5 hide 3 [26] / steel_ingot 8 wood 8 hide 4 [34] | e_steel_armor |
| workbench | rune_helm / rune_armor / rune_legs / rune_boots | rune_ingot 5 silver_ingot 2 hide 2 [40] / rune_ingot 12 silver_ingot 4 hide 6 [80] / rune_ingot 7 silver_ingot 2 hide 3 [50] / rune_ingot 4 silver_ingot 2 hide 3 [36] | e_rune_armor |
| workbench | rune_cloak / rune_shield / rune_amulet | silver_ingot 4 rune_ingot 2 fur 10 hide 4 [40] / rune_ingot 6 silver_ingot 2 wood 10 [44] / rune_ingot 2 silver_ingot 2 [30] | e_rune_armor |
| workbench | elk_saddle / iceboar_saddle | hide 14 fiber 16 wood 6 [40] / hide 12 fur 8 iron_ingot 4 [40] | e_beast_saddles |
| workbench | sabretooth_saddle / panther_saddle | hide 16 fur 10 bronze_ingot 6 sabre_fang 1 [55] / hide 14 fur 8 silver_ingot 2 [55] | e_predator_saddles |
| workbench | griffin_saddle | hide 20 fur 12 steel_ingot 6 silver_ingot 4 griffin_feather 4 [80] | e_griffin_saddle |
| workbench | horse_armor | iron_ingot 18, hide 10, fiber 10 [60] | e_horse_barding |
| workbench | bear_armor / mammoth_armor / griffin_armor | rune_ingot 10 steel_ingot 6 fur 12 [90] / steel_ingot 20 rune_ingot 6 hide 20 wood 20 [120] / steel_ingot 10 silver_ingot 6 rune_ingot 4 [90] | e_war_barding |

Legendary items, gems and trophies have **no recipe**.

**Eras**: `ERAS[2].desc` → „Bronze, Eisen und Silber: Schmelzofen, Erzadern und die ersten Rüstungssets.“; append
`{ id: 5, name: 'Stahl- & Runen-Ära', key: 'era5', desc: 'Stahl, Runenerz und Kriegspanzer – die Ausrüstung der Jarle.' }` (icon `era5`).

**Engrams** — existing engrams get extra recipes (cost unchanged): `e_furnace` += bronze_ingot · `e_leather` += leather_helm, leather_legs,
leather_boots, talisman_wolf · `e_fur` += cloak_fur · `e_iron_armor` += iron_legs, iron_boots, iron_shield. `e_rune_altar.desc` → „Erbaue
einen Runen-Opferaltar: das Seelen-Ritual verwandelt deine gezähmten Tiere in Elementar-Gefährten.“ New engrams (append after the last engram
of their era; `pieces: []`, `starter: false`):

| id | name | era | level | cost | requires | recipes | desc |
|---|---|---|---|---|---|---|---|
| `e_bronze_tools` | Bronzewerkzeug | 3 | 7 | 3 | e_furnace | bronze_pick | „Die Bronzespitzhacke bricht Silberadern.“ |
| `e_bronze_armor` | Bronzerüstung | 3 | 8 | 5 | e_furnace, e_leather | bronze_helm, bronze_armor, bronze_legs, bronze_boots | „Das Bronze-Set: Helm, Schuppenpanzer, Beinschienen und Stiefel.“ |
| `e_silver` | Silberschmelze | 3 | 11 | 5 | e_furnace | silver_ingot, silver_ring, talisman_silver | „Silberbarren, Ringe und Amulette für Runenkundige.“ |
| `e_horse_barding` | Rossharnisch | 4 | 12 | 5 | e_iron_armor, e_horse_saddle | horse_armor | „Ein eiserner Panzer für dein Pferd.“ |
| `e_beast_saddles` | Bestiensättel | 4 | 13 | 6 | e_bear_saddle | elk_saddle, iceboar_saddle | „Sättel für Urzeit-Elch und Eis-Keiler.“ |
| `e_predator_saddles` | Raubtiersättel | 4 | 15 | 6 | e_bear_saddle | sabretooth_saddle, panther_saddle | „Sättel für Säbelzahntiger und Schatten-Panther.“ |
| `e_griffin_saddle` | Greifensattel | 4 | 18 | 8 | e_predator_saddles | griffin_saddle | „Reite einen Frost-Greif und gleite über die Gipfel.“ |
| `e_steel` | Stahlschmiede | 5 | 14 | 6 | e_iron_armor | steel_ingot, steel_pick | „Stahlbarren und die Stahlspitzhacke, die jedes Erz bricht.“ |
| `e_steel_armor` | Stahlrüstung | 5 | 15 | 8 | e_steel | steel_helm, steel_armor, steel_legs, steel_boots, steel_shield | „Das Stahl-Set und der Stahlschild.“ |
| `e_rune_forge` | Runenschmiede | 5 | 18 | 8 | e_steel, e_silver | rune_ingot | „Schmilz Runenerz mit Silber zu Runenbarren.“ |
| `e_rune_armor` | Runenrüstung | 5 | 20 | 10 | e_rune_forge | rune_helm, rune_armor, rune_legs, rune_boots, rune_cloak, rune_shield, rune_amulet | „Das Runen-Set für Runenmagier, Runenumhang, Runenschild und Runenamulett.“ |
| `e_war_barding` | Kriegspanzer | 5 | 20 | 8 | e_rune_forge, e_bear_saddle | bear_armor, mammoth_armor, griffin_armor | „Runen-Bärenrüstung, Mammut-Kriegspanzer und Greifen-Brustplatte.“ |

Engram costs: 116 → **194** (+78). Points (3 + ⌊L/2⌋ per level-up): 120 at L17, 184 at L22, **198 at L23 → everything is unlockable at
level 23** (the highest engram level is 20). Update notes/00-core.js.md and the §4.7 statement accordingly.

### 23.6 Core: `ORES` and mining rules
`ORES` is keyed by **node type** (20-world `node.type`); `rock` and `iron` are listed so every stone/ore check can use `GEAR.mineNode(type)`.
```js
const ORES = {
  rock:       { tier: 1, name: 'Felsen',        ore: null },
  iron:       { tier: 1, name: 'Eisenader',     ore: 'iron_ore' },          // stays tier 1: the starter pick mines iron (tests/s1.js:62-68)
  ore_copper: { tier: 1, name: 'Kupferader',    ore: 'copper_ore', hp: 100, rate: 0.10, kill: 3, stone: 0.04, gem: null,
                count: 45, s: [0.9, 1.4], band: 0xc8733a, patina: 0x4f9a7a, xp: [2, 8], skill: [3, 10] },
  ore_tin:    { tier: 1, name: 'Zinnader',      ore: 'tin_ore',    hp: 100, rate: 0.10, kill: 3, stone: 0.04, gem: null,
                count: 35, s: [0.9, 1.4], band: 0xb9c0c4, patina: 0x8a8f94, xp: [2, 8], skill: [3, 10] },
  ore_silver: { tier: 2, name: 'Silberader',    ore: 'silver_ore', hp: 150, rate: 0.07, kill: 2, stone: 0.03, gem: { hit: 0.03, kill: 0.25 },
                count: 30, s: [0.95, 1.5], band: 0xe8f0ff, patina: 0x9aa6b8, xp: [3, 12], skill: [3, 14] },
  ore_rune:   { tier: 3, name: 'Runenerzader',  ore: 'rune_ore',   hp: 220, rate: 0.05, kill: 2, stone: 0.02, gem: { hit: 0.05, kill: 0.40 },
                count: 18, s: [1.0, 1.6], band: 0x5a8cff, patina: 0x1d2a55, glow: 0x6fa8ff, xp: [4, 16], skill: [4, 18] }
};
```
- **Tier rule**: a node of tier T is mined only with `GEAR.pickTier(held) ≥ T` (stone 1, bronze 2, iron 3, steel 4). Lower → nothing
  happens, refusal hint (23.10) „Zu hart: Silberader braucht mindestens eine Bronzespitzhacke.“ (`ORES[t].name`, `PICK_NAMES[tier]`).
- **Yield** per effective hit (like iron, 20-world.js:3273-3299): `_acc += applied × rate × ym` → whole units of `ore`; `_acc2 += applied
  × stone × ym` → stone; on destroy `+kill × ym` ore and +1 stone. `ym` = `stoneMult × skillBonus('mining')` (60-combat, unchanged).
- **Gems** (silver / rune veins only; `Math.random`, so tests can pin it): each effective hit `Math.random() < gem.hit` and the destroying
  hit additionally `Math.random() < gem.kill` → one gem `GEAR.GEM_IDS[Math.floor(Math.random() × 3)]`; reported in `res.gems` (23.12).
- XP per hit / destroy = `xp[0] / xp[1]`, mining skill XP = `skill[0] / skill[1]`.

### 23.7 Core: creatures, elemental forms, mount abilities, stances

**New optional `CREATURE_DEFS` fields** (all species may carry them; missing = old behaviour):
`levels: [min, max]` (wild level = `min + floor(rand^1.8 × (max − min + 1))`, clamped to max; species without it keep `1 + floor(rand^1.8 × 8)`),
`spawn: { minH, maxH, minNf, minPm, minForest, minSlope, maxSlope }` (23.14.2), `bags` (pack / saddlebag slots), `irritable` (boar-like warn
→ charge when the player lingers < 3.3 m), `nocturnal` (aggro × 1.5 at night, × 0.6 by day), `glider` (wild glide-leaps), `biped` (troll model
+ AI), `trophy` (item id used for the alpha trophy). Existing species get `bags`: deer 12, boar 12, wolf 12, horse 16, bear 20, mammoth 30
(never shrink an existing pack; `Inventory` of a creature = `new Inventory(def.bags || 12, c)` instead of 50-creatures.js:328).

**Six new species** (append after `mammoth`; `knockback`, `color` as listed; `torporDecay` per row; `drops` with `chance` default 1):

| id | name | hp | stam | walk / run | turn | dmg | atkR / cd | temper. | aggro | ride | saddle | diet | torpor / decay | tameNeed | xp | radius / height | carry | bags | biomes | count / pack | levels | ability | knock | color |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `elk` Urzeit-Elch | 520 | 320 | 3.0 / 13 | 2.8 | 22 | 2.4 / 1.6 | neutral | 14 | yes | elk_saddle | herb | 360 / 0.9 | 200 | 140 | 1.0 / 2.6 | 320 | 20 | forest, meadow | 6 / 2 | 3–12 | charge | 6 | `#6b5236` |
| `sabretooth` Säbelzahntiger | 380 | 260 | 3.2 / 14 | 4.5 | 34 | 2.2 / 1.3 | aggressive | 24 | yes | sabretooth_saddle | meat | 300 / 1.0 | 190 | 160 | 0.85 / 1.4 | 220 | 12 | mountain, forest, meadow | 4 / 1 | 8–18 | leap | 5 | `#c48a3c` |
| `panther` Schatten-Panther | 300 | 280 | 3.4 / 15 | 5.0 | 28 | 2.0 / 1.1 | aggressive | 20 | yes | panther_saddle | meat | 260 / 1.1 | 170 | 150 | 0.7 / 1.2 | 160 | 12 | forest | 5 / 1 | 6–16 | leap | 4 | `#1d1b24` |
| `griffin` Frost-Greif | 600 | 380 | 3.4 / 16 | 3.6 | 36 | 2.6 / 1.5 | neutral | 16 | yes | griffin_saddle | meat | 420 / 0.8 | 260 | 260 | 1.2 / 2.4 | 260 | 16 | tundra, mountain | 3 / 1 | 12–22 | glide | 6 | `#d9dde3` |
| `iceboar` Gepanzerter Eis-Keiler | 640 | 260 | 2.6 / 10 | 3.2 | 26 | 2.0 / 1.5 | neutral | 12 | yes | iceboar_saddle | herb | 380 / 0.9 | 210 | 150 | 0.95 / 1.6 | 300 | 18 | tundra | 6 / 2 | 5–14 | charge | 7 | `#9fb3c4` |
| `troll` Nordischer Fels-Troll | 2200 | 300 | 2.4 / 6.5 | 1.8 | 70 | 3.2 / 2.4 | aggressive | 16 | **no** | null | meat | 900 / 0.6 | 400 | 450 | 1.1 / 3.4 | 500 | 24 | mountain | 2 / 1 | 15–25 | smash | 12 | `#7d7a70` |

Flags / spawn: elk `spawn { minH: 12 }` · sabretooth `spawn { minH: 22, minSlope: 0.2 }`, `trophy: 'sabre_fang'` · panther
`spawn { minForest: 0.75 }`, `nocturnal: true` · griffin `spawn { minH: 30, minNf: 0.45 }`, `glider: true`, `trophy: 'griffin_feather'` ·
iceboar `spawn { maxH: 25, maxSlope: 0.25 }`, `irritable: true` · troll `spawn { minH: 25 }`, `biped: true`. All `tameable: true`.
Drops: elk raw_meat 8–12, hide 6–9, fur 2–4, hacksilver 8–15 · sabretooth raw_meat 5–8, fur 4–6, sabre_fang 1 (chance 0.6), hacksilver
12–24 · panther raw_meat 4–7, fur 4–6, hide 2–3, hacksilver 12–22 · griffin raw_meat 6–9, griffin_feather 2–4, fur 2–3, hacksilver 20–35 ·
iceboar raw_meat 8–12, hide 5–8, fur 4–6, hacksilver 10–20 · troll stone 20–30, silver_ore 4–8, rune_ore 1–3 (chance 0.5), hacksilver 40–70.
Descs: elk „Ein gewaltiger Elch aus der Urzeit. Friedlich, bis man ihn reizt – gezähmt bahnt er sich mit dem Ernte-Stoß seinen Weg.“ ·
sabretooth „Ein Einzelgänger der Hochlandfelsen mit dolchlangen Fangzähnen. Springt seine Beute aus dem Hinterhalt an.“ · panther „Ein
schwarzer Jäger des dichten Waldes – bei Nacht kaum zu sehen und doppelt gefährlich.“ · griffin „Halb Adler, halb Löwe: bewacht die Gipfel
der Tundra und segelt in weiten Gleitsprüngen.“ · iceboar „Ein Keiler mit einem Panzer aus Eis und Horn. Wer ihm zu nahe kommt, wird
überrannt.“ · troll „Ein uralter Troll aus den Gebirgspässen, stark wie ein Bergrutsch. Gezähmt ein unaufhaltsamer Kampfgefährte.“

**`ELEMENTALS`** — every row (old and new) gains `nature: null`, `rune: null`, `rideable: true`, `elemName` (fire „Feuer“, frost „Frost“,
thunder „Donner“, shadow „Schatten“, nature „Natur“, rune „Runen“). The thunder mammoth's ability label becomes **„Blitz-Stampfer“**; the
shadow wolf gets ability „Schattensprung“. New rows (hpMult 1.25 unless listed; omitted multipliers = defaults):

| species | id | name | stats | ability label | tribute items + silver | xp | color / css | icon |
|---|---|---|---|---|---|---|---|---|
| elk | `nature` | Waldgeist-Elch | speedMult 1.15, `nature: { heal: 2, r: 8, harvest: 1.5 }` | Waldgeist-Stoß | silver_ingot 2, hide 12, fur 6 + 600 | 250 | `0x7dff9a` / `#7dff9a` | elem_nature |
| sabretooth | `fire` | Flammen-Säbelzahn | speedMult 1.2, crit 0.2, critMult 1.8, `ember: { dps: 8, t: 3, r: 1.1, life: 2.5 }` | Flammensprung-Biss | bronze_ingot 6, sabre_fang 2, fur 10 + 700 | 300 | `0xff6a1e` / `#ff6a1e` | elem_fire |
| panther | `shadow` | Nachtschatten-Panther | scale 1.2, speedMult 1.4, crit 0.35, critMult 2.2 | Schattensprung-Biss | silver_ingot 3, fur 12 + 700 | 300 | `0x8a5cff` / `#8a5cff` | elem_shadow |
| griffin | `thunder` | Sturm-Greif | speedMult 1.25, `thunder: { radius: 8, dmgMult: 1.8, knock: 14 }` | Sturmflug | steel_ingot 6, griffin_feather 4 + 1000 | 450 | `0xbfe6ff` / `#bfe6ff` | elem_thunder |
| iceboar | `frost` | Gletscher-Keiler | dmgTakenMult 0.7, `frost: { k: 0.6, t: 4 }` | Gletscher-Ansturm | iron_ingot 8, fur 14 + 600 | 280 | `0x6fd0ff` / `#6fd0ff` | elem_frost |
| troll | `rune` | Runen-Titan | hpMult 1.4, dmgTakenMult 0.6, scale 1.15, `rune: { stun: 1.2 }`, **`rideable: false`** | Runen-Beben | rune_ingot 4, silver_ingot 6, stone 60 + 1500 | 600 | `0xffc85a` / `#ffc85a` | elem_rune |

Descs: nature „Ein Elch aus Moos und Licht: 15 % schneller, heilt dich und deine Gefährten in 8 m Umkreis um 2 Leben pro Sekunde, sein
Stoß erntet anderthalbfach.“ · fire (sabretooth) „Glühende Fänge: 20 % schneller, 20 % Chance auf kritische Bisse, die Glutspur verbrennt
Feinde.“ · shadow (panther) „Ein Panther aus Schatten: 40 % schneller, 35 % Chance auf kritische Bisse mit 2,2-fachem Schaden.“ · thunder
(griffin) „Sturmgefieder: 25 % schneller, jede Landung nach einem Gleitflug entlädt einen Blitzschlag im Umkreis von 8 m.“ · frost
(iceboar) „Ein Panzer aus Gletschereis: nimmt 30 % weniger Schaden, sein Ansturm und seine Hauer verlangsamen Feinde.“ · rune (troll)
„Ein Titan aus Runenstein: 40 % mehr Leben, nimmt 40 % weniger Schaden, sein Runen-Beben betäubt Feinde 1,2 s lang. Nicht reitbar.“
`Creature.canRide()` = `alive && tamed && (elem ? form().rideable !== false : def.rideable && saddled)`.

**`MOUNT_ABILITIES`** (keyed by species; `cd`/`cost` replace `CRT_RIDE[sp].cd/cost`, which stay as fallback; damage factors × `dmgValue()`):
```js
const MOUNT_ABILITIES = {
  horse:      { kind: 'jump',   name: 'Sprung',         cd: 0.9, cost: 18, airV: 8.4 },
  bear:       { kind: 'roar',   name: 'Gebrüll',        cd: 8,   cost: 35 },
  mammoth:    { kind: 'stomp',  name: 'Stampfen',       cd: 6,   cost: 60 },
  wolf:       { kind: 'leap',   name: 'Schattensprung', cd: 4,   cost: 20, airV: 6.0, push: 13, dmg: 1.2, r: 2.2, knock: 5 },   // Fenrir only (rideable as elemental)
  elk:        { kind: 'charge', name: 'Ernte-Stoß',     cd: 7,   cost: 40, t: 1.2, speed: 1.6, dmg: 0.8, r: 3.0, knock: 8, harvest: true, frost: null },
  sabretooth: { kind: 'leap',   name: 'Sprung-Biss',    cd: 5,   cost: 30, airV: 6.5, push: 14, dmg: 1.4, r: 2.4, knock: 6 },
  panther:    { kind: 'leap',   name: 'Sprung-Biss',    cd: 4,   cost: 25, airV: 7.0, push: 15, dmg: 1.2, r: 2.2, knock: 5 },
  griffin:    { kind: 'glide',  name: 'Gleitflug',      cd: 1.0, cost: 20, airV: 9.5, fall: 2.5, drain: 8 },
  iceboar:    { kind: 'charge', name: 'Eis-Ansturm',    cd: 6,   cost: 35, t: 1.0, speed: 1.5, dmg: 1.0, r: 2.6, knock: 10, harvest: false, frost: { k: 0.6, t: 3 } },
  troll:      { kind: 'smash',  name: 'Felsschlag',     cd: 8,   cost: 0,  dmg: 1.5, r: 4.0, knock: 10, ai: true }      // AI only, never on Space
};
```
Label shown = `ELEMENTALS[sp].ability` when the creature is in its form, else `MOUNT_ABILITIES[sp].name` (replaces `UI_ABILITY_LABEL`).

**`STANCES`**:
```js
const STANCES = {
  ORDER: ['aggressive', 'neutral', 'passive'],
  aggressive: { name: 'Aggressiv', sub: 'Angreifen',    color: '#e2574a', icon: 'stance_aggressive', desc: 'Greift jedes feindliche Tier in der Nähe an.' },
  neutral:    { name: 'Neutral',   sub: 'Beschützen',   color: '#e8c547', icon: 'stance_neutral',    desc: 'Verteidigt dich, deine Gefährten und sich selbst.' },
  passive:    { name: 'Passiv',    sub: 'Zurückhalten', color: '#7ecb6b', icon: 'stance_passive',    desc: 'Greift nie an und bleibt bei dir.' }
};
```

### 23.8 Core: InputManager
- **Ctrl-wheel**: the wheel listener (00-core.js:761-765) keeps the `_onGameSurface` early return and `preventDefault`; an event with
  `ctrlKey || metaKey` (trackpad pinch arrives as ctrl-wheel) adds its sign to the new field **`wheelZoom`** instead of `wheel`. `endFrame`
  and `reset` zero both. `wheel` keeps its meaning (sum of signs of plain events) — build mode and the hotbar read it.
- **Free cursor** (`cursorFree`, read-only bool): while `AltLeft` or `AltRight` is held **and** `gameplay()` is true → `cursorFree = true`,
  `exitLock()` marked as self-unlock **without** the automatic re-lock (00-core.js:786-790 skips `requestLock` while `cursorFree`) and
  without `openPause`. While `cursorFree`: mouse buttons on the game surface are **not recorded** and never call `requestLock` (00-core.js:
  729-744), mouse deltas are not accumulated (no mouse look, also not the "button held" fallback). On Alt release (or `blur`, or
  `gameplay()` turning false) → `cursorFree = false`; if `gameplay()` → `requestLock()`. Alt stays in `CORE_PREVENT_PLAIN`. Keys keep
  working while the cursor is free (WASD, digits, Z U G Y, J …). Never required: with no pointer lock the HUD is clickable anyway.

### 23.9 Player (40-player)
- **Equip**: `equip = { head, body, legs, feet, cloak, shield, talisman }` (item ids | null) and `equipMeta = { <slot>: { up: 0, gem: null } }`
  (7 objects created in the constructor, mutated in place).
  - `equipFromInventory(i) -> bool`: `slot = GEAR.slotOf(id)` (null → false). `taken = G.inv.removeAt(i, 1)`; the worn piece (if any) goes
    back **into slot i** via `G.inv.putAt(i, { id: old, count: 1, up, gem })` (always fits — slot i was just freed); `equip[slot] = taken.id`,
    `equipMeta[slot] = GEAR.cleanInst(...)`; emits `'equipChanged'`(slot); `_coldTimer = 0`; `_gearDirty = true`.
  - `unequip(slot) -> bool`: slot ∈ `GEAR.SLOTS`; `G.inv.freeSlots() < 1` → notify warn „Inventar voll“ + false; else `G.inv.addSlot({ id,
    count: 1, up, gem })`, meta reset, `'equipChanged'`(slot).
  - `equipItem(slot) -> { id, count: 1, up?, gem? } | null` (fresh object, UI only) · `setEquipMeta(slot, up, gem) -> bool` (validated via
    `cleanInst`, emits `'equipChanged'`(slot)) · `heldSlot() -> G.inv.slots[hotbarIndex] | null` (the live object; read only).
- **Gear cache** `gear` (one object, `GEAR.compute(this.equip, this.equipMeta, this.heldSlot(), this.gear)`): recomputed in `update` when
  `_gearDirty` (set by `'equipChanged'`, `'hotbarChanged'`, `'invChanged'` of `G.inv`, load). After a recompute, if the signature (7 ×
  id/up/gem + held instKey) changed: `G.craft.syncPlayerStats()` (if present), emit **`'gearChanged'`** (payload `this.gear`).
  `player.deserialize` computes it at once (no emit before `'loaded'`), then calls `G.craft.syncPlayerStats()` so magic (loads last) sees it.
- **Effects of `gear`** (all clamps in 23.2.1):
  - move speed: `maxSp × (1 + gear.speed)` on foot (after the existing factors; not swimming).
  - stamina regen (`_updateStamina` :1017): `r × (1 + gear.staminaRegen)`; HP regen (`_updateSurvival` :1006): `+ gear.hpRegen` per second
    while alive, hunger > 0 and thirst > 0 (also during `_sinceHurt < 5`).
  - **cold** (:955-973): `coldRes = gear.cold`; `fire = G.building.isWarmAt(pos)`; `cold = temperatureCold && !fire && coldRes < 1`;
    `k = cold ? 1 − coldRes : 0` (0..1); stamina regen × `(1 − 0.4k)` (old: × 0.6), hunger × `(1 + 0.25k)` (old: × 1.25), freezing (night,
    tundra/mountain) dps `0.6 × k`. Fur armour alone (cold 1.0) = old "warm". Cold note text unchanged.
  - `attr.maxStamina` / `attr.carry` include the gear through `G.craft.syncPlayerStats()` (23.15); `attr.melee` does not (combat adds
    `gear.melee`).
- **Weight**: `carryWeight()` = `G.inv.weight()` (worn gear excluded, as before); `_refreshWeight` unchanged; `_weightDirty` also on
  `'gearChanged'` (carry may change).
- **Hotbar wheel** (`_hotkeys` :384): when `G.input.wheel !== 0 && !G.building.active` → step `dir = sign(wheel)` (+1 = scroll down = next
  slot) → `selectHotbar((hotbarIndex + dir + 8) % 8)` (wrap; empty slots are not skipped). Rate limit like 70-building (own fields):
  `PLY_WHEEL_CD = 0.1` s, `PLY_WHEEL_CD_STREAM = 0.2` s when the previous wheel frame was < 0.06 s ago; one step per accepted frame.
  Works on foot, mounted, in the boat; not while dead / menus (gameplay gate as digits).
- **Camera zoom** (:1268): `if (inp.wheelZoom !== 0 && !G.building.active) zoom = clamp(zoom + inp.wheelZoom × 0.1, 0.6, 1.8)`; the plain
  wheel no longer zooms. `zoom` stays saved.
- **`dropItem(invIdx, n = Infinity) -> { ok, reason }`** (refusal order, warn notify by the caller UI): no item → „Kein Gegenstand.“ · dead
  → silent · `boat` → „Vom Boot aus kannst du nichts abwerfen.“ · `swimming` → „Im Wasser kannst du nichts abwerfen.“ · then `s =
  G.inv.removeAt(invIdx, n)` → `G.world.dropBag(x, y, z, [s])` at 0.9 m in front of the player (mounted: 0.6 m beside the mount's flank;
  y = max(terrain, building floor)); `null` from the world → re-insert with `G.inv.putAt`/`addSlot`, „Hier kannst du nichts abwerfen.“.
  Success: sound `drop`, notify `item` „Abgeworfen: 5× Stein“ (gear with `up`: „Abgeworfen: Stahlhelm +2“).
- **Mounted** (`_updateMounted` :782-814): Space edge → `G.creatures.mountAbility(m)`; **every frame** `G.creatures.mountAbilityHeld(m,
  inp.down('Space'))` (glide). LMB: held food/drink → `_useHeldFood` (unchanged); held **bow** (`tool === 'bow'`) → `G.combat.playerAttack()`
  (draw/shoot as on foot, Q ammo toggle works); everything else → `mountAttack` (unchanged). `aiming` stays false while riding.
- **Model**: `refreshModelEquipment` (:1875-1897): `_eqState = { hand, head, body, legs, feet, cloak, shield, talisman, up: { <slot>: 0..5 } }`,
  compared by a string signature (no allocation per frame), then `model.setEquipment(st)`.
- **Save** `player`: `equip` (7 keys, item ids), `equipMeta: { <slot>: { up?, gem? } }` (only non-default slots; omitted when empty).
  `deserialize`: each slot accepted only if `GEAR.slotOf(id) === slot`; meta via `cleanInst`; missing keys → null (old saves: body/head/shield
  load unchanged).

### 23.10 Combat (60-combat)
- **Armour** (`damagePlayer` :2429-2442): `armor = p.gear ? p.gear.armor : <old body+head sum>`, then H2 exactly as now (`armorMod` or
  `min(armor, CMB_ARMOR_CAP)`). **Shield**: `block = p.gear && p.gear.block > 0 ? p.gear.block : ITEMS[shield].block`; stamina cost ×
  `(1 + gear.blockStamina)`.
- **Mounted branch** (:2377-2382) — supersedes §22.10's "bypasses all hooks": compute `dirX/dirZ` like the on-foot path, `amount =
  G.magic.preHit(amount, source)` (H1), then `amount = G.magic.absorbHit(amount, source, dirX, dirZ)` (H3: thorns reflect/leech/mana,
  Frostschild absorbs); the remainder (> 0) → `G.creatures.damage(m, rem, { source })` (mount armour applies there, 23.14.6). Rider armour /
  shield / avatar armour do not protect the mount.
- **Weapon damage**: `_strikeCreature` (:944): `dmg × GEAR.upMult(held.up) × (1 + gear.melee + gear.dmg)` (held = `p.heldSlot()`; flat `frost`
  unchanged). **Bow**: arrow `dmg = (ammo.dmg + bow.dmg) × bonus × upMult(bow up) × (1 + gear.dmg)`.
- **Bow from the saddle**: `playerAttack` refuses `p.mount` **only for non-bow items**; `_startBow` / `_releaseBow` (:1098) allow riding;
  origin while riding = `(p.pos.x + fx·0.45 − fz·0.18, p.pos.y + 1.0, p.pos.z + fz·0.45 + fx·0.18)`; the arrow test already skips the mount
  (:1154). `_resolveMelee` keeps its mount refusal.
- **Mining** (`_strikeNode` :991-1054, `_pickNode` :837-866): stone/ore checks via `GEAR.mineNode(type)` (also :245 `CMB_isStoneNode`,
  :1043, the raycast spheres :1177/:1361/:2117 and 40-player camera spheres :1218). Call `G.world.damageNode(n, item.dmg, item.tool, mult,
  GEAR.pickTier(item.id))`. `res.tierLow` → hint key `tier` (gap 2 s) „Zu hart: <ORES[type].name> braucht mindestens eine
  <GEAR.PICK_NAMES[tierLow]>.“ + sound `error`; `_pickNode` scores a too-weak pick as not `suited`. XP/skill XP from `ORES[type].xp/skill`
  (iron/rock unchanged). Each id in `res.gems` → float „Rubin gefunden!“ (gem colour, big) + sound `gem` + aggregated item notify.
- **Overflow** (`_give` :682): leftovers that fit neither `G.inv` nor `spill` → `G.world.dropBag(player pos, [{ id, count: left }])` +
  hint key `full` „Inventar voll – der Rest liegt im Beutebeutel zu deinen Füßen.“ (replaces „Inventar voll“ there).
- `CMB_MOUNT` += elk `{ dmgMult 1.0, reach 2.0, arc 1.0, maxHits 2, knock 6, stamina 14, cooldown 1.2, dur 0.9, impact 0.55, nodeDmg 40,
  yieldMult 1.2, maxNodes 3, branches: false, shake 0.2, voice 'elk', voiceP 0.25, pitch 1 }`, sabretooth `{ 1.3, 1.8, 0.9, 2, 5, 12, 0.9,
  0.6, 0.45, 0, 1, 0, false, 0.14, 'sabre', 0.3, 1 }`, panther `{ 1.4, 1.6, 0.9, 1, 4, 10, 0.8, 0.55, 0.42, 0, 1, 0, false, 0.12,
  'panther', 0.3, 1 }`, griffin `{ 1.2, 2.0, 1.0, 2, 6, 14, 1.1, 0.8, 0.5, 0, 1, 0, false, 0.16, 'griffin', 0.3, 1 }`, iceboar `{ 1.1, 1.8,
  0.9, 2, 7, 14, 1.2, 0.7, 0.45, 0, 1, 0, false, 0.18, 'boar', 0.3, 0.75 }` (field order as `CMB_MOUNT_DEFAULT`).
- `elementalStrike` needs no new branch (fire ember trail / shadow crit / frost slow read the form generically); `nature` and `rune` effects
  are owned by 50-creatures (23.14.7).

### 23.11 Magic (65-magic)
- **Every spell from every mount**: the `'mounted'` refusal of `_check` (MAG_SELF_BUFF, :1196) is removed — supersedes the §22.20 final-fix
  rule. Riding origin, no cast animation and mount exclusion stay. Frostschild/Dornen-Aura protect the ridden mount through the mounted H1/H3
  path (23.10); the avatar armour bonus does not reach the mount.
- **Gear feeds the stats** (in `_recompute`, after talents/staff/runes; additive like every source): `maxMana += gear.mana`, `allDmg +=
  gear.spellDmg`, `regenMult += gear.manaRegen` (gear = `G.player.gear`, missing → 0). `'gearChanged'` → `_recompute()` (mana clamps on the
  next player update). Result: the 4-piece rune set really adds +25 % spell damage and +25 % mana regeneration (`spellValue` shows it).

### 23.12 World (20-world)
- **`regionInfo(x, z, out) -> out`** `{ biome, h, nf, pm, slope, forest, coast }` (fills the caller's object; `nf/pm` = the `WLD_oNf/WLD_oPm`
  side channel of `WLD_terrain`, `forest = WLD_forest(x, z)`, `coast = WLD_oS`). No allocation when `out` is passed.
- **Ore veins**: after the last `scatter` of `_placeNodes` (after `fiber_plant`, 20-world.js:1907-1912) a **separate `new SeededRNG(9173)`**
  places `ore_copper`, `ore_tin`, `ore_silver`, `ore_rune` (in this order; count = `ORES[t].count`, maxTries 6000, minDist 6) so every v1–v5
  node id/position stays identical (save `dead` ids). Accept `(x, z, h, s, nf, pm)`: copper/tin — `h ∈ [2.5, 24] && nf < 0.4 && pm < 0.35 &&
  (s < 90 || slope > 0.3)`, p 0.6 (tin 0.5); silver — `(pm > 0.15 || h > 38) && h ≥ 18 && slope ≤ 0.95`, p 0.7; rune — `nf ≥ 0.9 && h ≥ 10
  && slope ≤ 0.95`, p 0.9 if `pm > 0.1` else 0.6. `_addNode` case for `ore_*` like iron: `s ∈ ORES.s`, radius `0.82·s`, `hp = ORES.hp`, solid.
  `_vilClearNodes` keeps running after it. Respawn/save as every node.
- **Meshes**: `WLD_oreGeo(type)` (generalised `WLD_ironGeo` :743: same boulder, vertex-colour bands `band` + `patina`, nuggets) → one
  `InstancedMesh` kind per ore type with `this._ironMat` (+4 draws, +4 shadow draws); `ore_rune` adds an `extra` layer of crystal shards
  with an unlit `MeshBasicMaterial` 0x6fa8ff (glows at night; +1 draw, no shadow).
- **`damageNode(node, dmg, toolType, yieldMult = 1, tier = 1)`** (:3235): rock/iron/ore_* need `toolType === 'pick'`; ore tier above `tier`
  → `res.effective = false, res.tierLow = ORES[type].tier` (nothing changes); yields 23.6; `res.gems` = reused array of gem ids found by this
  hit (pushed into `drops` too); sound `'mine'`. `harvestArea` never mines ore veins.
- **Treasure chests** (`_openTreasure` :4447): after the v5 rolls, before `_lootFits`: `r() < 0.30` → one gem `GEAR.GEM_IDS[floor(r()·3)]`;
  `r() < 0.04` → one legendary `GEAR.LEGENDARY[floor(r()·4)]`. The full-bag refusal is gone: the chest opens, what does not fit goes to
  `dropBag` at the chest front, notify warn „Dein Gepäck ist voll – der Rest liegt im Beutebeutel neben der Truhe.“
- **Loot bags** (`this.bags`, pool):
  - `dropBag(x, y, z, items, opts) -> bag | null`: `items` = slot objects (instance data kept); currency never enters a bag (skipped). A bag
    within 2.5 m with room for everything takes it; else a new bag `{ id, x, y, z, day: this.day, inv: new Inventory(16), model }` (more
    than 16 stacks → several bags 0.7 m apart). Ground y = `getHeight` (pier/deck aware); over water y = `WATER_LEVEL` (bag floats, bobs).
    Max **48** bags: when full, the oldest bag is removed (notify warn „Ein alter Beutebeutel ist zerfallen.“). Returns the last bag; null
    only for invalid input. Emits `'bagsChanged'`.
  - Despawn: in the slow tick, `this.day ≥ bag.day + 3` → removed (no notify). An emptied bag is removed unless `G.ui.bag === bag`.
  - **Interaction kind 11** (explicit branch before the chest `else`): nearest bag within 1.8 m, `dist = max(0, d − 0.3)`, label
    „[E] Beutebeutel aufheben · [Shift+E] öffnen“. Action `_actBag`: Shift held → `G.ui.openBag(bag)`; else every slot → `bag.inv.transferTo
    (G.inv, i)`; sound `pickup`; one aggregated notify `item` „Aufgehoben: 3× Kupfererz, Stahlhelm +2“; leftovers → warn „Nicht alles passt
    ins Gepäck – der Rest bleibt im Beutel.“
  - Model `Models.createLootBag()` per live bag (geometry shared), visible within 90 m, bob 0.04 m / 2.4 s, glow sprite colour = best rarity
    inside (`GEAR.RARITY_COLOR`), within 150 m `update` only.
  - Save `world.bags = [{ x, y, z, day, inv: [...] }]` (≤ 48); `deserialize` clears (models back to the pool) and restores; missing → none.
- `getInteractable` stays the owner of kinds 1–10; the NPC smith keeps kind 5 (his trade modal has the new tabs).

### 23.13 Models (30-models; pure, cached, no lights)
- **Viking** `setEquipment({ hand, head, body, legs, feet, cloak, shield, talisman, up })` (ids; `up = { slot: 0..5 }`):
  look = `(slot, ITEMS[id].gearTier)`; unknown → the nearest tier (`legend` falls back to `rune`; legendary ids may have own looks in
  `MDL_LEGEND[id]`). Shapes: head `cap` (leather) · `spangen` (bronze) · `nasal` (iron, today's helmet) · `closed` (steel) · `rune` · `jarl`;
  body `leather` · `fur` · `scale` (bronze) · `mail` (iron, today's `iron`) · `plate` (steel) · `runemail`; legs `leggings` / `greaves`
  overlays on hipL/hipR + knL/knR above y 0.31; feet `boots` / `sabatons` overlays on knL/knR (r > 0.075, no z-fight with the baked boot);
  cloak on the animated `cape` pivot (fur, rune with emissive trim, valkyrie with white feathers) — **the fur armour's own cape is hidden while
  a cloak is worn**; shield `MDL_shieldParts` keyed `shield:<tier>` on `shieldMount`; talisman = pendant on the chest front (ring: none).
  Tier = material swap on shape geometry built once (placeholder-material pattern, MDL_staffPH): leather / leatherDark, bronze, iron /
  chainmail, steel = `MDL_variant('iron', 0xcfd6e0, false, 1.25)`, rune = dark iron + emissive blue trim (`userData.mdlKeep`), legend = gold
  trim. **Upgrade glow**: `up ≥ 4` → emissive trim on that piece (+4 faint, +5 strong). `placeStaff` z table includes cloaks and plate.
  iceArmorLook: a tier swap while ice is active updates `userData.mdlPreIce` instead of `material`. Budget: full 7-slot set ≤ **56** main
  draws, ≤ **24** shadow draws (overlays `castShadow = false`, ≤ 2 material groups per piece; only the cloak casts).
- **Held items**: `bronze_pick`, `steel_pick` in `MDL_itemGeo` (copy `stone_pick`/`iron_pick` with `bronze` / steel variant). Riding pose +
  `play('shoot')` must aim the bow with the upper body only (legs keep `MDL_RIDE`).
- **Creatures**: `MDL_SPECIES` entries `elk` (palmate antlers, shaggy neck mane, hooves), `sabretooth` (long upper fangs on the jaw, short
  tail, striped coat variant), `panther` (sleek, long tail with 2 segments, glowing-free eyes), `griffin` (eagle head + beak, feathered
  forelegs with talons, lion hind legs, 2 wings from `MDL_ravenWing`-style sheets ×7 with a non-emissive feather material, casting shadow),
  `iceboar` (boar body with ice-plate armour shards on the back, big tusks) — each with `seat`, `buildSaddle`, gait numbers; griffin and the
  three barded species with `buildArmor`. A generic hook `S.animate(J, t, dt, opts)` after the legs (wings, manes, tail segments); the leg loop
  tolerates `legs.length !== 4`. `update(dt, { speed, running, unconscious, dead, air, glide, charge })` — `glide` spreads the wings into the
  gliding pose, `charge` lowers the head; new one-shot `play('leap', d)` (crouch + stretch) for sabretooth/panther/wolf and `play('smash', d)`
  for the troll. **Troll**: new `MDL_makeTroll()` (biped rig `cr:troll` with Viking-like pivots, mossy stone skin, huge hands, a stone club
  optional), same handle interface `{ group, species, radius, height, seat, setSaddle (no-op), setArmor (no-op), play, update }`,
  `Models.createCreature('troll')` dispatches to it. `MDL_RIDE` poses for elk, sabretooth, panther, griffin, iceboar.
- **Mount armour** `setArmor(itemId | null)` mirroring `setSaddle` (lazy build, then visibility): horse (crinet, chanfron, mail drape),
  bear (rune plates, emissive runes), mammoth (plates + mail curtains + tusk caps), griffin (breastplate). Armour part keys are outside the
  `cr:` prefix (added by hand like `iceArmorLook._part`) so elemental/spirit looks never reset their tier materials; the parts are skipped by
  `MDL_elemClass` (like saddle/bridle).
- **Elemental looks**: `MDL_ELEM_LOOK.nature` (moss-green emissive veins, leaf/firefly sprites) and `.rune` (golden emissive rune lines,
  floating rune sprites); dressings for elk+nature, sabretooth+fire, panther+shadow, griffin+thunder, iceboar+frost, troll+rune (beside the
  four existing pairs); `MDL_elemClass` gets a generic fallback by `MDL_variant` base name (fur/hide → coat, bone → tusk, eye → eye).
- **Loot bag** `Models.createLootBag() -> { group, setGlow(hex), update(dt, t, { near }) }`: leather sack ≈ 0.45 m tall (from the `_pouch`
  look, ×3.5) with tied neck, rope and bronze clasp, collapsed to ≤ 2 draw calls + 1 additive glow sprite; no shadow (or one shadow proxy).
- **Budgets per visible creature** (main pass, incl. material groups): elk ≤ 26, sabretooth ≤ 24, panther ≤ 22, griffin ≤ 30, iceboar ≤ 24,
  troll ≤ 28; shadow casters ≤ 8 meshes per species; saddle ≤ +8, armour ≤ +8 (mammoth ≤ +10).
- 50-creatures `CRT_ALPHA[species].eye` values for the six species are reported by the models owner in notes/30-models.js.md „v6“ and copied
  into 50-creatures (until then `[0.1, 0.05, 0.15, 0.03] × species scale`).

### 23.14 Creatures (50-creatures)

#### 23.14.1 Tables (all mandatory for every new species — `CRT_AI`/`CRT_ALPHA` are read unguarded)
- `CRT_AI` (field order of the table): elk `{ 0.9, 0.55, 'elk', 1, 0, 1.8, 3.2, 'hoof', 0.4, 0.9, 1.1, 70, 4, 4 }` · sabretooth `{ 0.6, 0.45,
  'sabre', 1, 0, 1.4, 2.6, null, 0, 1, 0.6, 90, 3, 6 }` · panther `{ 0.55, 0.42, 'panther', 1, 0, 1.3, 2.5, null, 0, 1, 0.5, 90, 2, 6 }` ·
  griffin `{ 0.8, 0.5, 'griffin', 1, 0, 1.6, 3.0, null, 0, 1, 0.8, 80, 4, 5 }` · iceboar `{ 0.7, 0.45, 'boar', 0.75, 0, 1.2, 2.0, 'hoof', 0.3,
  0.8, 0.6, 55, 5, 4 }` · troll `{ 1.2, 0.55, 'troll', 1, 0, 2.0, 2.6, 'trollStep', 0.7, 1, 1.6, 50, 25, 2.2 }`.
- `CRT_RIDE`: elk `{ walk 5.0, accel 7, decel 7, turn 2.8, angAcc 9, gallopTurn 0.7, pivot 0.3, drain 10, regen 14, shake 0.04, shakeRun 0.1 }`,
  sabretooth `{ 5.4, 8, 8, 3.2, 12, 0.9, 0.3, 11, 14, 0.05, 0.14 }`, panther `{ 5.6, 9, 9, 3.4, 13, 1.0, 0.3, 10, 15, 0.04, 0.12 }`, griffin
  `{ 5.2, 7, 7, 2.9, 10, 0.8, 0.3, 11, 14, 0.03, 0.1 }`, iceboar `{ 4.4, 6, 7, 2.6, 9, 0.8, 0.3, 12, 13, 0.06, 0.16 }` (cd/cost from
  `MOUNT_ABILITIES`).
- `CRT_NAMES`: elk ['Eikþyrnir', 'Hjörtur', 'Mosi', 'Skógr', 'Vali'] · sabretooth ['Tanngrisnir', 'Skarpr', 'Raudr', 'Hildr'] · panther
  ['Nótt', 'Myrkr', 'Skuggi', 'Svala'] · griffin ['Hræsvelgr', 'Vindr', 'Gustr', 'Sviptir'] · iceboar ['Hrímnir', 'Jökull', 'Frosti', 'Bryn'] ·
  troll ['Hrungnir', 'Grjót', 'Bergi', 'Útgarðr'].
- `CRT_ALPHA`: elk `{ trophy: null, silver: [70, 100] }`, sabretooth `{ trophy: 'sabre_fang', silver: [90, 130] }`, panther `{ trophy: null,
  silver: [90, 130] }`, griffin `{ trophy: 'griffin_feather', silver: [120, 170] }`, iceboar `{ trophy: null, silver: [80, 110] }`, troll
  `{ trophy: null, silver: [200, 300] }` + `eye` (23.13). **Every** `CRT_ALPHA` entry gets `rare` += `{ id: <gem roll>, chance: 0.5 }` and
  `{ id: <legendary roll>, chance: 0.10 }` — implemented as two extra rolls in the alpha block of `_kill`: `Math.random() < 0.5` → one gem
  `GEAR.GEM_IDS[floor(Math.random()·3)]`, then `Math.random() < 0.10` → one `GEAR.LEGENDARY[floor(Math.random()·4)]` (same aggregated notify).
- `CRT_RUMOR_SPECIES` += `'sabretooth'` (weight 15 from player level 12) and `'troll'` (weight 10 from level 18), appended to the existing
  weights.
- `CRT_BAR_POOL` 10 → **14**.

#### 23.14.2 Population and spawning
`_populate` and the 1 Hz respawn treat new species like the old ones (`count`, `packSize`). `_findSpawnPoint`: after `randomPointInBiome`,
`G.world.regionInfo(x, z, CRT_ri)` must satisfy `def.spawn` (`h ≥ minH`, `h ≤ maxH`, `nf ≥ minNf`, `pm ≥ minPm`, `forest ≥ minForest`,
`slope ≥ minSlope`, `slope ≤ maxSlope`); after 10 failed tries the biome alone suffices (never no spawn). Wild level from `def.levels`.
Species AI: `irritable` (iceboar) = the boar irritation branch (50-creatures.js:2777 family, generalised to `def.irritable || species ===
'boar'`); `nocturnal` (panther) = aggro × (night ? 1.5 : 0.6), by day it prefers `idle`; sabretooth = solo chaser (no pack hunt);
`glider` (griffin) = while chasing a target > 8 m away, every 6–10 s a glide-leap toward it (jump airV 9.5 + glide physics 23.14.7,
lands ≤ 2 m before the target); troll = slow chaser, `smash` every 8 s when its target is within 4 m (23.14.7). Typical live wild count
48 → 74 (+26).

#### 23.14.3 Stances (behaviour) and modes
- Fields: `mode ∈ ['follow', 'stay']` (movement), **`stance ∈ STANCES.ORDER`** (default `'neutral'`; tame completion → neutral). `CRT_MODES =
  ['follow', 'stay']`. `setMode(c, 'aggressive')` stays accepted as a legacy alias (= mode follow + stance aggressive).
- `setStance(c, stance) -> bool` (tamed, alive, not transient; emits `'creaturesChanged'`) · `commandStance(stance) -> n` (every tamed,
  non-transient companion within 40 m, the summoned elemental and the mount; notify „Gefährten: Neutral (Beschützen)“, sound `command`, emits
  `'stanceChanged' { stance, n }`; n = 0 → notify „Keine Gefährten in der Nähe.“) · `cycleStance()` (**KeyJ**, read in `update` next to
  KeyF, gameplay gate): next of `activeCompanion().stance` (none → 'neutral') → `commandStance(next)`. `cycleMode()` (KeyF) now toggles
  Folgen ⇄ Bleiben („Gefährten: Folgen“ / „Gefährten: Bleiben“).
- AI (`_companionTarget` :3160, `damage` retaliation :3564): **passive** → never a target, never retaliates, switching to it drops the target
  (state follow/stay); below 30 % hp it moves to the player's heel. **neutral** → creatures in chase/attack whose target is the player, the
  mount or a companion within 26 m (stay 11 m) + the player's last struck target within 24 m (12 s) + retaliation. **aggressive** →
  neutral + every wild creature with temperament `aggressive` within 25 m + neutral fighters with hp ≤ 2.5× own (the old aggressive rule).
  Never unconscious / drugged (`torporHitT < 6`) / tamed targets. A ridden mount ignores its stance. Spirit wolves stay aggressive.
- `activeCompanion() -> Creature | null` (cached, recomputed 4×/s, no allocation): ridden mount → summoned elemental → nearest tamed
  non-transient companion within 60 m with mode follow → nearest within 60 m → null.

#### 23.14.4 Auto-mount, bound saddles
- `summonElemental(id, opts = {})`: after the success branch (:4329-4339), if `opts.mount && c.canRide() && !G.player.boat &&
  !G.player.swimming && !G.player.dead && !G.building.active` → skip the scale-in (`_appearT = 0`, group scale = form scale at once; the
  summon fx still plays) and `this.mount(c)` (a current mount is dismounted first by `mount`). The UI passes `{ mount: true }` from H and the
  summon menu. Tamed (non-elemental) companions are not summoned, so there is no auto-mount for them.
- **Bound saddles**: `equipSaddle(c)` unchanged (consumes the item) with notify „<Sattel> angelegt – fest an <Name> gebunden.“;
  `unequipSaddle(c)` always returns false + notify info „Der Sattel ist fest an <Name> gebunden.“; `release` and `_kill` never return or drop
  the saddle; `performRitual` keeps `saddled` (no item back, :4234-4239). Old saves: `saddled` flags load as they are; saddle items already in
  inventories stay items. Release confirm text: „Wirklich freilassen? Der gebundene Sattel geht verloren.“

#### 23.14.5 XP and levels
Existing kill/assist XP (`_gainXP` :3774, cap `CRT_MAX_LEVEL` 40) stays. Added: (a) **rider share** — a creature killed by the player
(melee, arrow, spell) while riding gives the mount 50 % of the companion kill XP that mount would have got for its own kill; (b) **escort
share** — the summoned elemental (if within 30 m and not the mount) gets 25 % of it. Ability hits of the ridden mount count as its own hits
(source = mount). Growth on top of `setLevel`: ride speeds × `(1 + 0.004·(L−1))` (in `drive`), `carry × (1 + 0.02·(L−1))`. Level-up notify
unchanged („<Name> erreicht Stufe L!“). `level`, `xp` saved as now (also in spirit records).

#### 23.14.6 Saddlebags and mount armour
- Pack = saddlebag: `new Inventory(def.bags || 12)`; mount overload rule (`inv.weight() > carry(L)` → × 0.55) unchanged. Opened through the
  tame menu (E/Shift+E as now), the HUD panel bag button and **KeyN** (23.17). Dismiss/banish keep the pack in the spirit record (as now);
  **release** → pack into `G.inv`, overflow → `dropBag` at the creature; **death** → whole pack → `dropBag` at the corpse (any distance), notify
  warn „Die Satteltaschen von <Name> liegen bei seinem Leichnam.“ (replaces „ging verloren“). `_giveLoot` overflow → bag at the player.
- **Mount armour**: field `armor` (item id | null). `equipArmor(c, invIdx) -> { ok, reason }` (refusals: „Das passt nicht zu <Name>.“ when
  `ITEMS[id].species !== c.species`, „Nur gezähmte Tiere tragen Panzerung.“) consumes that slot; an old armour goes back to `G.inv` (space
  checked first: „Inventar voll“). `unequipArmor(c) -> { ok, reason }` back to `G.inv`. `damage()` for a tamed creature with armour: after the
  elemental `dmgTakenMult`, `amount × (1 − ITEMS[armor].armor)`. `model.setArmor(id)` on equip/load. Emits `'creaturesChanged'`.

#### 23.14.7 Abilities (`mountAbility(c)` :3926 — fixed order: validate kind **before** paying stamina/cooldown)
Unknown kind / `ai: true` → false without cost. `cost = A.cost / CRT_beastBonus()`; success emits **`'mountAbility' { creature, kind }`**.
- `jump` (horse): as now (`airV = A.airV + min(1.6, speed·0.1)`).  `roar`, `stomp`: as now (thunder mammoth: „Blitz-Stampfer“ = the existing
  lightning shockwave).
- `leap` (Fenrir wolf, sabretooth, panther): `airV = A.airV`, `speed = max(speed, A.push)` for the air time, model `play('leap')`, sound `leap`;
  on landing (`c.landed`): every alive, conscious, untamed creature whose body edge is within `A.r` of the point 1.2 m ahead →
  `dmgValue()·A.dmg`, knock `A.knock` away from the mount (elementals through `G.combat.elementalStrike` so fire burns / shadow crits apply).
- `charge` (elk, iceboar): `c.chargeT = A.t`; top speed `runSpeed × A.speed` ignoring stamina drain; every 0.15 s: creatures in front (within
  `A.r` of the point 2.0 m ahead, each once per charge) take `dmgValue()·A.dmg` + knock; `A.frost` → `applyStatus(c, 'slow', A.frost)`;
  `A.harvest` → `G.world.harvestArea(front, A.r, CRT_STOMP_TYPES, ym)` (`ym` 1, Waldgeist-Elch `nature.harvest` 1.5) → `G.inv`, overflow →
  mount pack (as stomp). Model `charge: true`, sound `charge`.
- `glide` (griffin): grounded Space → takeoff `airV = A.airV` (pays cost, cd). `mountAbilityHeld(c, held)` (every mounted frame from 40-player):
  while airborne, `airV < 0` and held → **gliding**: `airV = max(airV, −A.fall)`, forward speed kept ≥ `0.8 × runSpeed`, airborne turn
  factor 0.7 (instead of 0.35), stamina −`A.drain`/s (0 → glide ends), model `glide: 1`, sound `glide` (loop-like, gap 1 s). Landing ends it;
  the Sturm-Greif after ≥ 1.5 s of gliding → `G.combat.lightningShockwave(c, x, gy, z, thunder.radius)`. The deep-water forced dismount
  (:1791) ignores creatures with `air > 0`.
- `smash` (troll, AI only): `play('smash')`, after 0.6 s every hostile within `A.r`: wild troll → the player (`G.combat.damagePlayer(dmgValue()·
  A.dmg, c)`) and companions; tamed troll → wild hostile creatures; knock `A.knock`; Runen-Titan adds `stunT = max(stunT, rune.stun)`.
- `nature` aura (Waldgeist-Elch, summoned or tamed form): every 1 s while alive — the player (if within `r`, alive) `heal(nature.heal)` and
  each companion within `r` `heal(c, nature.heal, { float: false })`.

#### 23.14.8 Nameplates (pooled `CRT_Bar`)
- Wild, awake animals within **30 m** and beyond **4 m** of the player get a plate even when unhurt (fade 26–30 m); hurt / drugged / KO /
  hunting / alpha keep the old rules (also < 4 m). Pool 14, assigned every 0.2 s by priority (taming/KO > hunting the player > hurt > alpha >
  tamed > the rest by distance), reused arrays, redraw only on change (signature += temperament, level colour, stance).
- Content: aggression symbol (canvas-drawn, no font glyphs) — temperament `aggressive` red `#e2574a` downward claw triangle, `neutral`
  (territorial) yellow `#e8c547` diamond, `skittish` (passive) green `#7ecb6b` circle — then „Name · St. L“. Level colour by `L − G.craft.level`:
  ≥ +5 `#ff5a4a`, ≥ +2 `#ffb648`, ≥ −2 `#e8e2d0`, else `#9a9a9a`. Alphas: gold name „Alpha-<Name>“ (as now). Tamed plates show the stance gem
  (`STANCES[stance].color`) instead of the mode gem.

#### 23.14.9 Save (`_saveCreature` :4719, `_restore`, `_restoreSpirit` :4888)
Record += `stance`, `armor` (id | null). Restore: `mode 'aggressive'` → mode `'follow'` + stance `'aggressive'` (if `stance` missing);
unknown stance → `'neutral'`; `armor` kept only if `ITEMS[id].type === 'barding'` and its species matches. `_restoreSpirit`'s fixed field list
gets `stance` and `armor` (otherwise banished elementals lose them). `def.bags` larger than the saved array: fine (`deserialize` overflow
rules). Wild alphas of new species save/restore like the old ones.

### 23.15 Crafting (80-crafting)
- **Smith service** (`ref` = `{ where: 'inv', idx } | { where: 'equip', slot }`; `opts.free` skips the distance check):
```js
nearSmith() -> bool                     // horizontal distance ≤ 6 m to G.world.village.npcs entry with id 'smith'
upgradeInfo(ref) -> { ok, reason, code, id, up, next, mat, n, have, silver, before, after }   // before/after = GEAR.itemStats objects
upgrade(ref, opts) -> { ok, reason, code }
socketInfo(ref) -> { ok, reason, code, id, gem, gems: [{ id, count }], silver }
socketGem(ref, gemId, opts) -> { ok, reason, code }  ·  unsocketGem(ref, opts) -> { ok, reason, code }
syncPlayerStats()                       // public alias of _syncPlayerStats (80-crafting.js:746-755), see below
```
  Refusal codes in order: `'far'` „Nur beim Waffenschmied in Kattegat.“ · `'none'` „Kein Gegenstand.“ · upgrade: `'notUpgradable'` „Dieser
  Gegenstand lässt sich nicht aufwerten.“ · `'max'` „Bereits auf +5 aufgewertet.“ · `'mats'` „Benötigt 5× Stahlbarren (du hast 2).“ · `'gold'`
  „Nicht genug Gold – du brauchst 4 Goldmünzen.“ (formatMoney of the silver). Socket: `'notSocketable'` „In diesen Gegenstand lässt sich kein
  Edelstein sockeln.“ · `'full'` „Der Sockel ist belegt – entferne zuerst den Edelstein.“ · `'unknownGem'` „Unbekannter Edelstein.“ · `'noGem'`
  „Du besitzt keinen Rohen Rubin.“ (accusative: Rohen Rubin / Rohen Saphir / Rohen Smaragd) · `'gold'`
  „Nicht genug Silber – Sockeln kostet 1 Goldmünze.“ Unsocket: `'empty'` „Der Sockel ist leer.“ · `'space'` „Kein Platz im Gepäck.“ (free).
  Success: materials via `G.inv.consume` (plain stacks first, 23.3), `spendSilver`, then `slot.up = next` + `G.inv.touch()` (inv) or
  `G.player.setEquipMeta(...)` (equip); sounds `anvil` + `upgrade`; notify `item` „Stahlhelm auf +3 aufgewertet!“ / „Roher Rubin in
  Wikinger-Schwert gesockelt.“; emits **`'itemUpgraded' { id, up, ref }`** /
  **`'gemSocketed' { id, gem, ref }`**. Deterministic (no failure chance). All refusals are silent results (the UI notifies).
- **Stats sync**: `_syncPlayerStats`: `maxStamina = round((base + inc·spent) × (1 + gear.maxStamina))`, `carry = base + inc·spent +
  gear.carry` (`gear = G.player && G.player.gear`), hp/stamina clamped as now. Still runs on `'loaded'` and in `deserialize`.
- **Traders**: smith `buys` += copper_ore 3, tin_ore 3, silver_ore 6, rune_ore 12, bronze_ingot 9, steel_ingot 18, silver_ingot 15,
  rune_ingot 30, gem_ruby 60, gem_sapphire 60, gem_emerald 60, sabre_fang 35, griffin_feather 25; smith `offers` += bronze_pick 120,
  iron_shield 160. Stable `offers` += elk_saddle 520, iceboar_saddle 560, sabretooth_saddle 700, panther_saddle 700, griffin_saddle 1400,
  horse_armor 900. (Core items must exist before the offers — `CRF_buildTrader` drops unknown ids silently.)
- Quest pool: gather += copper_ore, tin_ore (min level 4), silver_ore (min level 10); hunt += elk (6), iceboar (8), sabretooth (12).

### 23.16 Building (70-building)
`_refundPiece` (:3371) keeps chest contents with instance data as separate slot objects; `_payRefund` (:3386) uses `addSlot`; what does not
fit (today lost, :2315-2326) → `G.world.dropBag(piece x, y, z, rest)` + notify „Ein Teil der Rückerstattung liegt im Beutebeutel.“ The
`_chestFits` refusal before demolishing a chest stays (tests/g7.js:221). Nothing else.

### 23.17 UI (90-ui + ui.html + ui.css)
- **Equip doll** (ui.html:78-99): 7 `.eslot.<slot>` with `.slot[data-inv="e"][data-idx="<slot>"]` and `<b>` labels from `GEAR.SLOT_LABEL`.
  Layout (percent of the doll box, centres): head (50, 6), talisman (84, 16), cloak (16, 16), body (84, 46), shield (16, 46), legs (84, 76),
  feet (50, 92); no overlap at 1024×640. `UI_SLOT_LABEL/UI_SLOT_GHOST` → `GEAR.SLOT_LABEL/SLOT_GHOST`. Empty slot tip „<Label>|Leer. Klicke
  im Inventar auf ein passendes Teil (oder Shift+Klick), um es anzulegen.“
- **Rarity & instance on every slot grid** (`UI_SlotGrid.render` :489-533; diff key `GEAR.instKey(s)`): classes `.slot.r-common|r-rare|r-epic|
  r-legendary` (border + inner glow from CSS vars `--r-common #c9ccd1`, `--r-rare #4aa3ff`, `--r-epic #b06cff`, `--r-legendary #ff9d2e`;
  common = no glow), `.slot .up` badge „+3“ (top-left), `.slot .gem` dot in the gem colour (bottom-left). Also equip doll, HUD hotbar,
  trader rows, craft output, smith lists.
- **Tooltips** (`_tipHTML` :4514-4641): the slot instance comes from `_slotItem(inv, idx)`. Name `.tt-name.r-<rarity>` + „ +3“; type line
  „Episch · Brustpanzer“ (`GEAR.RARITY_NAME` · slot label / type label); stat rows from `GEAR.itemStats` (Rüstung 27 %, Blocken 84 %,
  Ausdauer-Regeneration +5 %, Kälteschutz +20 %, Mana +25, Laufgeschwindigkeit +3 %, Schaden 41); upgrade line „Aufwertung +3 (+24 %)“;
  gem line „Sockel: Roher Rubin – +10 % Waffenschaden“ or „Sockel: leer“; set block `.tt-set` „Runen-Set (2/5 angelegt)“ with the tier lines
  (`.on` gold / `.off` grey). **Compare** `.tt-cmp` (hovered item from `p`/`o`/`h`/trader/craft, not from `e`): header „Verglichen mit:
  <Name des angelegten Teils>“ (or „Nichts angelegt“), one row per non-zero `STAT_KEYS` value: value + delta `.tt-up` green `#6fd36f`
  „(+3 %)“ / `.tt-down` red `#ff6a5a` „(−2 %)“ (`STAT_BETTER` reverses), equal values without delta. Weapons compare `Schaden` (incl. up) and
  `Abklingzeit` with the held weapon; barding compares with the armour of the creature of the open tame view. Gem and barding types:
  `UI_TYPE_LABEL` += `gem: 'Edelstein', barding: 'Reittier-Panzerung'`; ore/ingot rows unchanged; picks add „Stufe 2 (Bronze)“.
- **Character stats** (`_renderEquip` :2307-2335): armour = `G.magic ? G.magic.armorMod(gear.armor) : min(gear.armor, 0.75)` (no hard-coded
  cap), block, Kälteschutz %, Mana, Laufgeschwindigkeit, Ausdauer-Regeneration, Nahkampfschaden, Zauberschaden, active set bonuses; tip
  „Alle angelegten Teile, Aufwertungen, Edelsteine und Set-Boni addieren sich; Rüstung höchstens 75 %.“
- **Sort**: player pane header `button[data-act="sort"]` „Sortieren“ → `G.inv.sort(8, 'type')` (hotbar untouched) and new
  `button[data-act="sort-rarity"]` „Seltenheit“ → `G.inv.sort(8, 'rarity')`; the other pane (chest, bag, tame) header gets
  `button[data-act="sort-other"]` „Sortieren“ → `other.sort(0, 'type')`.
- **Shift+click** (`_slotClick` :4378): (1) a picked slot pending → move (unchanged); (2) `e` → unequip; `s` → bound-saddle notify; `a` →
  `unequipArmor`; (3) chest/tame/bag view: barding matching the open creature (tame view, Shift or plain) → `equipArmor`, else `_quick`
  (whole stack to the other container, Shift or plain — unchanged); (4) inventory/menu + Shift: gear (`GEAR.slotOf`) → `equipFromInventory`;
  barding → notify „Panzerungen legst du im Reittier-Menü an.“; staff → `equipStaff`; anything else → `_quickHotbar` (unchanged; s8.js:70-73);
  (5) plain click as today. Trader Shift = sell all (unchanged). `_slotHint` texts updated accordingly.
- **Drop**: player pane header `button[data-act="drop"]` „Abwerfen“ (drop target for drag & drop = whole stack at once; click with a picked
  slot → dialog). **Shift + right-click** on a player slot → dialog (count 1 → drops at once). Plain right-click keeps the split / half-move
  (s8.js:66). Dialog `#ui-drop` (inside `#ui-modal`, cached): `#ui-drop-name`, `input#ui-drop-range[type=range]` + `input#ui-drop-n
  [type=number]` (1..count, default = count), `button[data-act="drop-all"]` „Alle“, `button[data-act="drop-ok"]` „Abwerfen“,
  `button[data-act="drop-cancel"]` „Abbrechen“; Enter = ok, Escape = cancel (does not close the modal). Calls `G.player.dropItem(idx, n)`,
  refusals → `notify(reason, 'warn')`. `UI_FOOT.inventory` += „<kbd>Shift</kbd>+<kbd>Rechtsklick</kbd> abwerfen“.
- **Bag modal** `openBag(bag)` (modal kind `'bag'`, `this.bag`, reuses `#view-chest` incl. take-all / put-all / sort-other; `_otherInv` returns
  `this.bag.inv`; title „Beutebeutel“, sub „Zerfällt in 3 Tagen“ / „… in 1 Tag“; `_canOpen`/`_clearCtx` know it; closes when the bag is gone).
- **Smith tabs** (`openTrader('smith', { tab = 'trade' })`, view `#view-trader` only for trader `'smith'`): `.smith-tabs` with
  `button.smith-tab[data-act="smith-tab"][data-stab="trade|upgrade|socket"]` „Handel“ · „Aufwerten“ · „Sockeln“ (`.on`). *upgrade*: list
  `.sm-item[data-act="smith-pick"][data-ref="equip:body"|"inv:12"]` of every upgradable item (worn first, then bag; rarity classes, „+2“),
  detail `.sm-detail`: name, „+2 → +3“, rows before → after (green), cost „5× Stahlbarren (du hast 7) · 4 Goldmünzen“, `button[data-act=
  "smith-upgrade"]` „Aufwerten (+3)“ (disabled with the reason as `data-tip` when `!upgradeInfo.ok`; at +5 „Höchste Stufe erreicht“). *socket*:
  list of socketable items, detail with the socket state, per gem in `G.inv` `button[data-act="smith-socket"][data-gem]` „Roher Rubin
  einsetzen (×2) · 1 Goldmünze“, `button[data-act="smith-unsocket"]` „Edelstein entfernen“. Refresh on `invChanged`, `equipChanged`,
  `walletChanged`, `itemUpgraded`, `gemSocketed`. Greeting „Bring mir Barren und Gold, und ich mache aus deinem Eisen eine Legende.“
- **Tame view** (`_renderTame` :2659): bound saddle slot `s` (label „Gebunden“; click → notify); `button[data-act="saddle"]` „Sattel anlegen
  (dauerhaft)“; armour slot `.slot[data-inv="a"][data-idx="0"]` „Panzerung“ (ghost icon `barding`; drop target; `_slotItem('a')` → `{ id:
  c.armor, count: 1 }`); movement `button.mode[data-act="mode"]` Folgen / Bleiben; stance `button.stance[data-act="stance"][data-stance]
  [data-cid]` ×3; XP line „Stufe 7 · 340 / 365 EP“ + bar; pack title „Satteltaschen · 16 Plätze · 82 / 320 kg“ (non-rideables „Gepäck“);
  pack grid up to 30 slots (10 cols ≥ 25, 8 cols ≥ 13, else 6). Companions tab rows get stance chips and the armour icon.
- **HUD weight** `#hud-weight` (in `#hud`, bottom-right: right 1.1 em, bottom 1.1 em, width 14 em): `.hw-ico` (icon `weight`),
  `#hud-weight-text` „68,5 / 140 kg“ (`UI_dec`, German comma, capacity rounded), `.hw-bar > i#hud-weight-fill` (scaleX ≤ 1); classes on
  `#hud-weight`: `warn` (yellow `#e8c547`) at ratio ≥ 0.8, `over` (red `#ff5a4a`, pulsing) at ratio > 1.0. Ratio = `P.weight / P.attr.carry`.
  DOM touched only on change (cached text/class), refreshed from `_updHud` when `_dWeight` or 4×/s. `data-tip` „Traglast|Angelegte
  Ausrüstung zählt nicht. Ab 80 % gelb; über 100 % überladen: langsamer, kein Sprint.“ Hidden like the hotbar under `.hud-modal`.
- **HUD companion panel** `#hud-comp` (in `#hud-left` **after `#hud-bars`**, i.e. directly under the player bars; min-width 20.25 em,
  ≈ 7 em tall): row `#hud-comp-icon` (form icon or species icon) · `#hud-comp-name` · `#hud-comp-lvl` „St. 7“ · `#hud-comp-elem` (chip
  `elemName` in the form colour; hidden without form) · `button#hud-comp-bag` (icon `bag`, tip „Satteltaschen [N]“); `#hud-comp-bars` HP +
  stamina (`mkBar`, 17 em × 1.05 em); `#hud-comp-xp > i` (0.25 em); `#hud-comp-ability` (`<kbd>Leertaste</kbd>`, `#hud-comp-ability-name`,
  `.cd > i`; only while the shown companion is ridden and has a Space ability); `.hud-stance` = 3 × `button.stance[data-stance]` (label
  `STANCES[s].name` + `<small>` sub, `.on` on the current stance, colours from `STANCES`) + `<kbd>J</kbd>`. Shows
  `G.creatures.activeCompanion()` (hidden when null), values per frame from the creature, DOM only on change. Buttons `pointer-events:auto`;
  click (only `G.input.gameplay()`; pointer free via Alt or no lock) → `G.creatures.commandStance(s)`; bag button → `openTameMenu(c)`.
  **`#hud-mount` is removed** (markup + cache + update block :1307-1337 move into `#hud-comp`). `#hud-buffs` `max-width: 34em`.
  While Alt is held a hint `#hud-cursor` „Mauszeiger frei“ shows above the hotbar (cached; hidden otherwise).
- **Keys** (`_keys`): **KeyN** (gate as H) → `openTameMenu(activeCompanion())` if it is ridden or within 14 m, else notify „Kein Gefährte in
  der Nähe.“; in the summon modal Digit1..9, Digit0 pick card 1..10 (`UI_SUMMON_KEYS`); H calls `summonElemental(id, { mount: true })`
  (`summonKey` :1994-2006, `_summonPick` :3322).
- **Lists**: `UI_ELEM_SPECIES` = horse, wolf, bear, mammoth, elk, sabretooth, panther, griffin, iceboar, troll (+ `UI_FORM_FALLBACK`);
  ritual empty-state text „Führe ein gezähmtes Pferd, Wolf, Bär, Mammut, Urzeit-Elch, Säbelzahntiger, Schatten-Panther, Frost-Greif,
  Eis-Keiler oder einen Fels-Troll zum Altar.“ `UI_MODES = ['follow', 'stay']`; `UI_ABILITY_LABEL` replaced by `MOUNT_ABILITIES`.
- **Texts**: `UI_CONTROLS` — `['1 – 8 · Mausrad', 'Schnellleiste wählen']`, `['Strg + Mausrad', 'Kamera-Zoom (Trackpad: zwei Finger
  spreizen)']`, `['F', 'Gefährten: Folgen / Bleiben']`, `['J', 'Gefährten-Verhalten: Aggressiv / Neutral / Passiv']`, `['N', 'Satteltaschen des
  Gefährten']`, `['Alt (halten)', 'Mauszeiger frei – Schaltflächen im HUD anklicken']`, `['Leertaste', 'Springen · Reittier-Fähigkeit (Greif:
  halten = Gleitflug)']`. Start legend: „1–8 / Rad Schnellleiste“, add „J Verhalten“. Furnace title (`UI_STATION_TITLE.furnace`) „Erz zu Barren“.
  `UI_FOOT.companions` mentions F, J, N, H.
- Every new id is in ui.html **and** cached in `UIManager.init` (missing ids abort init, 90-ui.js:701-703).

### 23.18 Minimap (85-minimap)
World map POI kind `bag` (id `'bag:<bag.id>'`, label „Beutebeutel“, small brown sack glyph, only within explored cells) + legend row „Beutebeutel“;
corner minimap draws bags within its radius as 3 px brown dots. Companion/elemental dots use `ELEMENTALS[sp].css` (nature/rune automatic).
Refresh on `'bagsChanged'`.

### 23.19 Assets
**Icons** (`iconSVG`, every new `ITEMS` id resolves; no pouch fallback for these): all 54 new item ids of 23.4, species `elk`,
`sabretooth`, `panther`, `griffin`, `iceboar`, `troll`, `elem_nature`, `elem_rune`, `stance_aggressive`, `stance_neutral`, `stance_passive`,
`weight`, `bag`, `barding`, `upgrade`, `socket`, `era5`, abilities `ab_leap`, `ab_charge`, `ab_glide`, `ab_smash`.
**Sounds** (AUD_SOUNDS + AUD_DEFS, prio 1 unless noted): `drop` (soft sack thud), `gem` (crystal clink, gap 0.1), `upgrade` (anvil ring +
rising shimmer, prio 2), `command` (short whistle, gap 0.3), `leap` (pounce whoosh), `charge` (hoof rush + snort), `glide` (wind rush, gap
1.0), `smash` (rock boom, prio 2); voices `elk` (bugle), `sabre` (roar), `panther` (snarl), `griffin` (screech), `troll` (deep growl); step
`trollStep`. Iceboar uses `boar` at pitch 0.75.

### 23.20 Loop (99-loop), events, save, debug
- No new save key, no new load-order entry (bags ride in `world`, which loads before `craft`; bags never hold currency). `SaveFormat` unchanged.
- **Events** (additions to §3): `'gearChanged'` (P.gear) · `'itemUpgraded' { id, up, ref }` · `'gemSocketed' { id, gem, ref }` ·
  `'bagsChanged'` · `'stanceChanged' { stance, n }` · `'mountAbility' { creature, kind }`.
- `G.debug`: `giveInst(id, { up, gem }, n = 1)` · `gear(set = 'steel', up = 0)` (gives + equips the 4 set pieces (+ the tier's shield) and
  returns `P.gear`) · `ore(type)` (tp next to the nearest alive node of that type, facing it; returns the node) · `smith()` (tp 2 m in front
  of Brokk, facing him) · `beast(species, dist = 12, opts)` (wild creature of any species in front, like `spellTarget`) · `tame(species, dx,
  dz)` works for all 12 species · `bag(items)` (drop bag in front) · `state()` += `weight, carry, armor (gear), stance, companion`.

### 23.21 Tests (`node tests/local.cjs g12 g13 g14 g15 g16`; owner 99-loop; real input paths wherever they exist)
- **g12.js — equipment**: Tab → inventory: 7 `.slot[data-inv="e"]` with labels Helm…Talisman; give the steel set + steel_shield +
  silver_ring and equip each **by real click** → `P.equip` all 7; `P.gear.armor` = 0.56 × 1.2 (+0.03 shield) = 0.702 → `damagePlayer(100)` loses
  `100 × (1 − min(0.75, 0.702))` (Math.random pinned); rarity classes on slots (`r-rare` steel, `r-epic` rune, `r-legendary` legendary,
  computed border colours = the 4 hex values); hover `bronze_armor` while `steel_armor` is worn → `.tt-cmp` with a red armour delta „(−8 %)“,
  hover `rune_armor` → green Mana delta; set bonuses: 1 steel piece → none, 2 → staminaRegen +0.10, 4 → melee 0.20 + armour ×1.2; bronze 4 →
  `attr.maxStamina` × 1.15; rune 4 → `G.magic.stats.allDmg` +0.25 and `regenMult` +0.25, bolt damage ratio 1.25 (via `spellValue`); smith:
  E at Brokk opens the trader, tab „Aufwerten“, upgrade steel_helm +1…+5 by clicks: material 2/3/5/8/12 steel_ingot and silver 150/300/600/1050/
  1800 consumed exactly, armour × 1.40 at +5, +6th refused „Bereits auf +5 aufgewertet.“; refusals 'mats', 'gold', 'far' (away from Brokk);
  socket a ruby into an iron_sword (inventory −1, fee 100) → melee hit × 1.10 with pinned random, unsocket returns it; sapphire into the
  talisman → maxMana +30; instance survives unequip/equip, move, sort, chest round trip, save → load, slot 1 save/load, export/import.
- **g13.js — mining & smelting**: every ore type has ≥ 50 % of `ORES.count` nodes; each node's `regionInfo` matches its rule (copper/tin
  coast/hills, silver highland, rune `nf ≥ 0.9`); v5 node ids unchanged (positions of nodes 0..N−1 equal a fixed checksum list taken before
  v6); stone pick on silver → no ore + hint „Zu hart: Silberader braucht mindestens eine Bronzespitzhacke.“, bronze pick works; iron pick on
  rune ore works, bronze refused; `Math.random` pinned 0.01 → gem on a silver hit (float + notify), pinned 0.99 → none; furnace smelts bronze
  (2 copper + 1 tin + 1 wood), steel, silver, rune ingots (exact costs); after unlocking the engrams (real clicks in the Engramme tab) every
  set piece, shield, talisman, pick, saddle and all 4 mount armours are crafted at a workbench with exact costs; engram total 194 and all
  unlockable at level 23; picks show „Stufe“ in the tooltip.
- **g14.js — mounts & beasts**: bound fire horse: H → summoned **and mounted** in the same frame (`P.mount === c`, scale = full), H again →
  dismissed; tame a horse, saddle (item consumed), `unequipSaddle` refused „… gebunden“, release confirm text; a v5 save with a saddled horse
  loads saddled and rideable; mounted with a bow: LMB draw/release → arrow spawned, ammo −1, wild boar hit; every spell (Z U G Y with all 12
  learned and swapped through the bar) casts from a horse, a bear and the Fenrir (no 'mounted' refusal); Frostschild absorbs a hit on the
  mount; mount XP: rider kill → mount `xp` +50 % share, level-up notify; saddlebag: N opens the mount's pack, 16 slots, ores moved in, weight
  shown, save → load keeps it, death → `dropBag` at the corpse; Space per species: horse jump (air > 0), bear roar, mammoth stomp, elk charge
  (trees in front harvested, wood + in `G.inv`), sabretooth/panther leap (landing damages a boar 2 m ahead), griffin glide (fall speed ≤ 2.5
  m/s while Space held, lands later than a plain jump), iceboar charge slows a target, `'mountAbility'` per use; J cycles stance (notify
  „Gefährten: Neutral (Beschützen)“), HUD buttons (`#hud-comp .stance`) clicked set it; passive wolf ignores a boar hitting the player,
  neutral wolf defends, aggressive wolf attacks an idle wolf 15 m away; nameplates: an unhurt deer at 20 m has a plate, at 34 m none, ≤ 14
  plates with 20 animals around, level colour/temperament; all 6 new species: spawn in their biome/rule (`regionInfo`), tame by torpor + food,
  ride the 5 rideables (camera distance per table), troll refuses riding (`canRide() === false`), each elemental form via ritual (nature heals
  the player 2 HP/s, rune stun, thunder glide landing shockwave), mount armour equips via the tame view (damage × 0.75 for horse_armor).
- **g15.js — inventory comfort**: Shift+right-click on 10 stone → dialog, 4 dropped → bag in the world (`G.world.bags.length`), E picks it up
  (count back), Shift+E opens the bag modal, drop gear +3 with a gem → pick up → instance intact; bag in a save loads; 3 days later it is gone;
  full inventory + kill loot → bag at the player; weight HUD text „68,5 / 140 kg“ format, `warn` at 80 %, `over` above 100 %, updates on
  pickup; wheel (`WheelEvent` deltaY 100) cycles 0→1, wrap 7→0 and 0→7 backwards, a 30-event swipe moves ≤ 6 slots, zoom unchanged by the
  plain wheel, Ctrl+wheel changes `P.zoom`, in build mode the wheel still cycles pieces and not the hotbar; sort by type and by rarity (hotbar
  untouched; gear instances kept); Shift+click: gear in the inventory equips, a worn piece Shift+click unequips, berries hotbar ⇄ backpack
  (s8 rule), chest/bag/saddlebag views move whole stacks; slot instance data preserved through `move`, `_move` drag, chest, saddlebag, bag,
  sort, save.
- **g16.js — visual/UI pass** (1024×640 and 1280×720, g11 pattern): screenshots of every armour set on the Viking (front/back, + rune glow and
  +5 trim), all 4 mount armours, the 6 beasts and their forms by day and night, nameplates, companion panel (riding + not), weight HUD warn/over,
  smith tabs, compare tooltip, drop dialog; checks: `#hud-left` does not overlap `#hud-quests` with 9 buffs + status + companion panel,
  `#hud-weight` does not overlap hotbar/ammo/feed/build bar, no console errors/warnings, light count unchanged, Viking with the full rune set ≤
  56 main draws, each new species within its budget (23.13), village ≤ 152 calls; a **v5 save** (no `equipMeta`, no `stance`, no `bags`)
  loads: equipment, inventory, companions (mode 'aggressive' → stance aggressive), magic intact.
- **Existing tests to update in the same change** (owner 99-loop): tests/s4a.js:102-106 (F now toggles: 2 presses → `'stay,follow'`, notes
  „Gefährten: Bleiben“ / „Gefährten: Folgen“; the following `key('KeyF')` → stay stays valid); tests/gameplay/g9.js:588-600 (iron_armor 0.24:
  base loss 76, avatar armour `0.24 × 1.5 + 0.1 = 0.46` → 54, `armorMod(0.24)`), g9.js:707-710 (self buffs now cast from the saddle).
  Must stay green unchanged: s1 (stone pick mines iron), s3, s5/r15 (build wheel), s8 (right-click split, Shift+click hotbar), g7:221
  (chest demolish refusal), g10 (staff/sockets).

### 23.22 Performance budget (summary)
No new lights. World: +4 ore InstancedMeshes (+4 shadow) + 1 rune crystal layer; loot bags ≤ 2 draws + 1 sprite each, max 48, culled > 90 m.
Viking ≤ 56 main / 24 shadow draws fully armoured. Creatures per 23.13; +26 wild animals (full AI/animation only within 160 m, hidden
beyond 260 m as before). Nameplates: 14 pooled 256×128 canvas sprites (redraw only on change). HUD: weight and companion panel touch the DOM
only on change. `GEAR.compute` runs on change only; combat reads `P.gear` (no per-hit summing). Shader warm-up of the tier materials, the new
elemental looks and the loot-bag glow in `init()` (§21.15).

### 23.23 As built (v6 integration; amendments to 23.1–23.22 — details in notes/<module>.md „v6“)
**New fragment (orchestrator amendment to „No new fragment“)** — the six beast models live in **`src/32-beasts.js`** (owner mod-beasts; tag `BST_`,
shared name **`MDL_BEASTS`** = `{ elk, sabretooth, panther, griffin, iceboar, troll }`, each a form-A descriptor run through `MDL_creatureFrom` or a
form-B factory — the troll is the biped factory `BST_makeTroll`). 30-models' `Models.createCreature` dispatches `MDL_SPECIES` → `MDL_BEASTS` → deer
fallback inside try/catch; a throwing builder falls back silently and is recorded in `Models.beastErrors` (`{}` in every run). Builder interface
(rig/pivots, `play('leap'|'charge'|'glide'|'smash'|'stomp'|'attack')`, `setSaddle/setArmor`, `elemClass` + `.dress` look hooks, update state
`{ air, glide, charge }`): notes/30-models.js.md „v6 – EARLY“. CRT_ALPHA eye values: notes/32-beasts.js.md „v6“ (already in 50-creatures).
**Core** — `GEAR.compute`: the set bonus `armorPct` multiplies the **armour-slot sum only**, the shield's armour is added afterwards (steel set +
steel_shield = 0.56 × 1.2 + 0.03 = **0.702**, as §23.21's g12 number; iron set + iron_shield = 0.48 × 1.1 + 0.02). Items in the wrong slot are
ignored, every stat is rounded to 6 decimals. Note: the cloaks carry armour (`cloak_fur` 0.02) — steel set + fur cloak + steel_shield = 0.726.
`GEAR.cleanInst` clamps `up > 5` to 5 (4th arg `out`); `itemStats` sets `weaponDmg = 0` for non-weapons. Extras: `GEAR.CHECK` (silent self-check,
`[]` = consistent), `GEAR.fmtStat(k, v)`. `Inventory.add` with an `inst` that validates to nothing = plain add; `putAt` of currency pays into the
wallet; `_removeRaw` second pass: unsocketed before socketed, back slots first; `sort` never splits unknown ids. Free cursor: blur / hidden tab
ends it without a lock request; re-checked in `endFrame`. Engram total **194**, everything unlockable at level 23 (not 22) — §4.7 updated.
Armour/shield/talisman colours chosen by tier (not in the contract).
**Icons** — extra `ab_jump`, `ab_roar`, `ab_stomp` (every `MOUNT_ABILITIES` kind has `'ab_' + kind`); `weight` is its own icon (no longer an
alias of `carry`); the bare id `aggressive` keeps the v4 companion-mode icon — callers use `STANCES[s].icon`.
**Audio** — optional extras beyond §23.19, now wired by the integration pass: `mine_copper|tin|silver|rune` (20-world `res.sound` per ore via
`WLD_ORE_SND`; iron/rock keep `mine`), `smelt` (80-crafting, furnace recipes instead of `craft`), `equip_<gearTier>` (40-player
`equipFromInventory`, table `PLY_EQUIP_SND`), `tick` (wheel hotbar step), `bag_open` (90-ui bag modal). `socket` stays unused (§23.15 says
`anvil` + `upgrade` for socketing too). The iceboar voice is `boar` at pitch 0.75.
**World** — tin/silver/rune ore share one extra `MeshStandardMaterial` on the plain rock texture (the iron texture's rust made them read as iron);
copper uses `_ironMat`. Placement adds two RNG-free rejections (no vein in Kattegat, none within 7 m of a runestone) so node ids 0..3430 and the
chest spots are identical to v5; veins are ids 3431..3558 at the full counts **45 / 35 / 30 / 18**. `dropBag` merging resets the bag's day; a bag
dropped on a foundation rests on its floor; single slot objects are accepted. Extra public `pickUpBag(bag)` (E action) and `oreCounts`;
`'bagsChanged'` carries the bag or null. The world positions/rotates the bag group (the model's `update` never moves it). Fallback sack without
`Models.createLootBag`.
**Models** — gear pieces are built once per (shape, tier) (`vkg:<slot>:<shape>:<sub>:<tier>`) and collapsed into ≤ 2 vertex-coloured families
(Standard for metal tiers, Lambert otherwise); only +4/+5 is a material swap (shared uniforms `MDL_UPK`). Viking eyes/beard beads, arm rings and shin
wraps are separate non-casting meshes; helms, shields, leg/feet overlays and talismans cast no shadow (body piece, cloak and fur cape do).
Measured: full steel set + rune cloak + steel shield + rune amulet + iron_sword **47 main / 22 shadow** draws (budget 56/24; v5 iron kit was 40/32).
Mount armour (no shadow casters): horse +8 (28→36), bear +5, mammoth +7, griffin +5. Generic nature look +9 draws, rune +6. Loot bag 2 draws, no
shadow. Extra API: `Models.gearLook(slot, id)`, `Models.createGearWarmup()` (99-loop attaches it for the warm-up frames only, then removes it),
`Models.beastErrors`, helpers `MDL_armorPart / MDL_saddlePart / MDL_saddleBuild / MDL_gearMat`.
**Beasts (32-beasts)** — main draws base/budget: elk 20/26, sabretooth 22/24, panther 19/22, griffin 29/30, iceboar 22/24, troll 24/28 (elemental
forms 24/23/20/30/24/28); saddles +7…+8, griffin armour +5. The panther's eyes get a subtle emissive eyeshine only (no glow sprite outside alpha /
shadow form). Troll: `setSaddle/setArmor` no-ops, `play('leap'|'glide')` ignored, `play('stomp')` = smash. Griffin saddle sits between the folded
wings (visible from above / while gliding).
**Player** — the gear signature ignores the held stack's count (no 'gearChanged' per mined stone). `refreshModelEquipment` compares field by field.
`equipFromInventory / unequip / setEquipMeta / selectHotbar` recompute `P.gear` at once ('gearChanged' fires before 'equipChanged'); `'loaded'`
recomputes and emits once. `dropItem` returns `{ ok, reason, bag }`; count 1 → „Abgeworfen: Stein“. Camera table for the new mounts
`PLY_CAM_MOUNT / _H`: elk 8 / 1.1, sabretooth 6.6 / 1.0, panther 6.2 / 1.0, griffin 8 / 1.1, iceboar 6.8 / 1.0. Ore veins block the camera.
**Creatures** — a tamed animal's death puts its barding into the corpse bag with the pack; release returns the barding too. The escort share (25 %)
applies to every player kill, not only while riding. `_boarCharge` runs for `def.irritable` (iceboar) with the species voice. A far-away
companion's silent loot overflow is dropped at that companion. Extras: `summonElemental` → `{ …, mounted }`, `abilityLabel(c)`, armour refusals
„Kein Gegenstand.“ / „Keine Panzerung angelegt.“. KeyJ from neutral goes to the next of `STANCES.ORDER` (passive). Balance as contracted: a griffin
glide from flat ground lasts ≈ 0.75 s, so the Sturm-Greif lightning (≥ 1.5 s gliding) needs a start from a height (g14 must glide down a slope).
Fix pass: while `gliding || flight`, `Creature._advance` keeps the absolute altitude (`air += previous groundY − ground`, ±4 m/step guard), so
ground falling away under the wings lengthens the glide and rising ground ends it sooner (before, `air` was height above the current ground and a
glide down a slope still ended after ≈ 0.7 s).
**Combat** — combat refuses a too-weak pick itself before calling `damageNode` (same hint as `res.tierLow`; non-picks pass tier 1); the „Zu hart“
error sound plays with the throttled (2 s) hint. A gem reported only in `res.gems` is handed over by combat (no double count). Mounted branch: H3
only when H1 left > 0; a fully absorbed hit does not shake. Missing / null `dropBag` → the old „Inventar voll“ hint.
**Magic** — `'loaded'` also runs `_recompute()` (saves without a magic section see `P.gear`). Sources add: with the iron rune staff (base `allDmg`
1.05) the 4-piece rune set gives 1.30 / 1.05 ≈ 1.238 on bolts — g12's ratio 1.25 holds only from base `allDmg` 1.
**Building** — the legacy village refund bag lies 1.4 m beside the last land-gate storage chest (or at the first refunded piece); demolish uses the
piece position as specified. Helpers `BLD_REFUND_BAG_TXT, BLD_hasInst, BLD_slotCopy, BLD_savedSlot, BLD_addSlot, BLD_dropRefund`.
**Crafting** — refs also as UI strings `'inv:12'` / `'equip:body'`; `upgradeInfo(ref, opts)`, `socketInfo(ref, gemId?, opts?)`. `socketInfo` without
any gem → code 'noGem' „Du besitzt keinen Edelstein.“; gem entries carry `name`. `unsocketGem` plays `anvil`, notifies „Roher Rubin aus <Item>
entfernt.“ and emits `'gemSocketed' { id, gem: null, removed, ref }`. Results carry `id` + `up`/`gem`. `syncPlayerStats` keeps values written
directly to `P.attr` (tests / debug) as an offset and derives invested points for saves without `stats`.
**Minimap / UI** — world-map legend row „Beutebeutel“ (kind `bag`, same sack glyph; added by the integration pass). `UI_SlotGrid` diffs by
id/count/up/gem fields (no `instKey` strings). Stance buttons carry STANCES tooltips + J hint; tooltip weapon compare without a held weapon shows
„Nichts angelegt“; the bag view hides put-all / put-similar; disabled smith buttons also show the reason as a visible line; armour/block shown as
plain percent, other stats via `GEAR.fmtStat`.
**Loop / tests** — bags ride in the `world` section (no new save key). Updated as provably outdated by §23: s4a (F toggles), g9 (iron 0.24, saddle
casts), **s4b** (LMB with the bow in hand now shoots from the saddle → the mount attack checks hold the tranq club), **v3** (full bag: the chest
opens, overflow in a bag beside it + warn; second check opens another chest with room), **g6** (10-species empty-state text / 10 form previews; H
and the summon menu auto-mount → the test dismounts with E; the summoned bear is stepped out of the altar prompt; the ritual keeps the bound saddle,
`unequipSaddle` refuses „… fest an … gebunden“). Integration walk-through (scratch, deleted): 95/95 checks through real paths — 7 slots by clicks,
set bonus, smith +1…+5 and sockets at Brokk, every ore with the wrong/right pick + gem, smelt + craft (bronze_helm, horse_armor), H auto-mount, bow
and bolt from the saddle + rider XP, Space of 8 species, J + HUD stance (Alt), N saddlebag, armour via the tame view (×0.75), nameplates 20/34 m,
elk tamed by torpor + food and ridden, ritual forms of all 6 new species, drop dialog → bag → Shift+E / E with a +3 helmet, wheel/zoom, sort,
Shift+click, save / slot 1 / export-import with instances, stances, barding and bags, v5-style save (mode 'aggressive' → follow + aggressive).
Full suite green (r13 / r16 known flakes pass on rerun); g12–g16 are not written yet.
**Fix pass after g12–g16** — UI: the engram tab subtitle reads „Wissen der fünf Ären“, `.eng-cols` lays out one column per era in a single row
(`grid-auto-flow: column`); the tame view's pack title („Satteltaschen · n Plätze · w / cap kg“) refreshes on every 'invChanged' of the open
creature's inventory; from 5 active buff / effect badges `#hud-buffs` gets `.compact` (icon + time, name hidden but kept in the DOM) so 8–9 badges +
status + bars + companion panel stay below `#hud-quests` at 1024×640 and 1280×720; up to 1100 px wide the tracker is hidden in build mode (the
column is lifted there); the ammo counter also shows while riding (bow from the saddle) — still hidden on a boat; the Alt hint `#hud-cursor` sits
just below the crosshair (no longer under the [E] prompt); a gem float („Rubin gefunden!“) gets `.ftxt.gem` (bigger, outlined, 1.8 s); the pick
tooltip compares against the pick in hand, else the best other pick in the bag (rows Abbaustufe + Schaden; „Keine andere Spitzhacke dabei“ when
there is none); the character stat tile for stamina regeneration is labelled „Ausd.-Regen.“. Models: iceboar horn plates are smaller staggered
scales in a pale ice-grey (frost form: class 'ice', no longer black); the Walkürenumhang uses a flat white family with a soft self-light
(`MDL_valkMat`) instead of the cloth weave; the rune vein shows more grey rock between the blue patina (look table only, `ORES` unchanged).
Tests adjusted as provably wrong: **g14** (thunder glide) lets go of Space after 2 s of gliding — with the altitude kept, a glide down a long
mountain side outlasts the 400-step loop; **g2** („companion follows back out“) compares the raw distance with 4.5 instead of the 2-decimal INFO
value (the run stops at hypot < 4.5, and 4.4996 rounded up to 4.5).
**Final fix pass (review findings; details in notes/<module>.md „v6 final fix“)** — amendments:
- **Input (§23.8 / §23.9)**: Ctrl rolls on the **release of a tap** (≤ 0.45 s, no Ctrl wheel in between — core `ctrlWheelUsed`); C
  still rolls on the press. Wheel: Shift+wheel uses `deltaX`; one step per notch (`deltaMode ≥ 1` or |delta| ≥ 50), pixel streams step
  at the gesture start and then per 100 px — in the new core field `wheelStep`, which the hotbar reads (the raw `wheel` keeps its
  meaning for build mode, s5 / r15); pinch zoom scales with the pixel delta (`d / 40`). Hotbar cadence: 3 fast steps per
  gesture (0.06 s, backlog ≤ 2), then 0.25 s without backlog (replaces 0.1 / 0.2 s). Ctrl / Cmd wheel is `preventDefault`ed whenever
  the game runs; it zooms only on the game surface or over the HUD during gameplay. The free cursor releases held mouse buttons, and
  focus loss while it is on opens the pause menu (as the v1–v5 lock loss did).
- **Compare tooltips (§23.17, mapping note 1)**: gear pieces add a loadout „what if“ block (`GEAR.compute` now vs. with the hovered
  piece; armour after `armorMod` / cap; set tiers lost / gained). Weapon „Schaden“ includes the socketed gem's `dmg` on both sides.
  The smith's detail icon resolves its instance by ref (no self-compare). The drop dialog refuses 0 / empty / negative amounts.
- **Economy (§23.15 / §23.6)**: Brokk sells `iron_pick` / `bronze_pick` only with `e_iron_tools` / `e_bronze_tools` learnt (offer
  field `engram`, canBuy code `'engram'`). Smith buys `silver_ore` 3, `rune_ore` 5, `bronze_ingot` 10, `steel_ingot` 24 (every ingot ≥
  its ore). Gem roll per hit = `gem.hit × applied / 15`. Silver veins regrow after 660 s, rune veins after 1320 s (`ORES[t].respawn`).
- **Bags (§23.12)**: at the 48 cap the oldest bag **by day** (ties: lowest id) crumbles — never the bag open in the bag modal, never
  one created by the same drop. `dropItem` pulls the drop point in front of a wall (0.35 m before the first structure surface).
- **Creatures (§23.14)**: one XP share per companion and kill (`max`, not the sum: a mount that bit the prey gets the 60 % assist
  share, not 50 % + 60 %; the same for the escort share). Gliding bodies (glide / wild glide-leap; plain jumps keep the ground rules) test blocking against their own height and ignore the
  deep-water rule (a griffin may glide over the sea; touching down in deep water = forced dismount / swim as usual; a fully blocked
  glide ends). Wild glide-leaps re-aim their speed every step and land ≈ 2 m before the target's body edge. Spawn-rule tries 40.
- **Nameplates (§23.14.8)**: 512 × 128 canvas, 30 px name font (outline scales with it), constant apparent size from ≈ 4.4 m to
  ≈ 24 m (then world-sized), biped plates at `hgt × 1.3 + 0.35`.
- **Models / CSS**: leather skirt panels mid-brown (leather family), Walkürenumhang plain white with tidy feather rows; stance chips
  ≥ 9 / 8 px, companion panel hidden under modals, capped beside the build bar at ≤ 1100 px.
- **Not changed (by design / open decisions)**: bags still despawn at `day ≥ bag.day + 3` (2–3 in-game days; the modal says „in 3
  Tagen“); a mounted player must dismount to pick up a bag (E = Absteigen); a single item (even a legendary) drops on Shift+right-click
  without confirmation; the bronze pick stays a short step before iron; legendary drop rates as contracted; Ctrl+W outside fullscreen
  remains a browser shortcut. `_removeRaw`'s second pass is „lowest instance weight first“ (`up·2 + (gem ? 1 : 0)`): an unsocketed +0
  before a socketed +0, a socketed +0 before an unsocketed +1 — the wording above („unsocketed before socketed“) applies at equal `up`.
- **Tests**: g12–g16 extended with checks for every fix (see notes/99-loop.js.md „v6 final fix“); s3 steps once after the Ctrl keyup.
