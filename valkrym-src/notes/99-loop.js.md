# 99-loop.js — notes (extensions, assumptions, deviations, integration log)

Contract §17 / §3 is implemented (`class SaveSystem`, `class GameLoop`, `G.debug`, bootstrap). Top-level names:
`SaveSystem`, `GameLoop` + `LOOP_*` only. No lights, no scene objects besides the scene / camera themselves.

## Cross-module edits made as integrator

**None.** The 13 other fragments built, booted and ran together without a single change (no duplicate top-level
identifiers, no console errors / warnings / page errors, no three.js deprecation warnings).

## Deviations from the letter of the contract

- **`G.loop.init()` is `async`** (returns `Promise<boolean>`; the bootstrap uses top-level `await`). It yields one paint
  between the system inits so the start screen can show a status line per step ("Die Nornen heben die Insel aus dem
  Nebel …"), and it awaits up to three presented warm-up frames (shader compile + texture upload) **before**
  `G.state.ready = true; G.ui.setReady()`. "Ready" therefore means: the first visible frame is already on screen.
  The init order is exactly §3 (`world, craft, player, creatures, boats, combat, building, minimap, ui, audio`).
- **Sub-steps:** every `update(dt)` still gets `dt ≤ 0.05`, but a frame longer than 0.05 s is split into up to 4 such
  steps (same §3 order each), so the game runs in real time down to ~5 fps instead of in slow motion. Input edges and
  mouse deltas are cleared after the first sub-step (a key press is seen exactly once). While paused there is one UI
  update per frame, as before.
- **`step(dt, endFrame = true)`:** a standalone `step()` is a whole frame without rendering, i.e. it also calls
  `G.input.endFrame()` (so `G.input.press('KeyE'); G.debug.advance(1)` triggers E once, not 30 times). `frame()` calls
  `step(dt, false)` and ends the input frame after rendering.
- **`save()` returns `false` before the saga has started** (`!G.state.started`): a fresh title-screen state must never
  overwrite an existing save. As requested by 90-ui, nothing is saved / asked on `beforeunload` when `started` is false
  ("Neue Saga" path).
- Autosave is silent ("Spiel gespeichert" every minute would be noise); the first autosave of a session announces once
  "Dein Fortschritt wird automatisch gespeichert". Manual `save()` notifies "Spiel gespeichert", `load()` "Spielstand geladen".

## Things other modules should know

- **Frame:** `player → craft → creatures → boats → combat → building → world → audio → ui → minimap → render →
  input.endFrame()` (`craft` since v2, see below; a system without `update()` is left out). Each `update()` runs in its own try/catch: a throwing system is logged
  once (`console.error`), counted in `G.loop.errors` (`[{system, message, count}]`) and the loop keeps running.
- **Save file** (`localStorage[SAVE_KEY]`): `{ v:1, t, play, player, inv, craft, world, creatures, building, boats, audio }`
  (`play` = seconds played). **Restore order:** `audio, world, craft, inv, building, boats, player, creatures`, then
  `'loaded'` (payload: the save object). Rationale: floors and hulls exist before the player is placed (boats asked for
  "boats before player"), and the wild animals repopulate around the player's *restored* position. A `deserialize`
  that throws is logged and skipped; the rest still loads ("Spielstand geladen (teilweise beschädigt)").
- `load()` during a running game additionally calls `G.input.reset()` (no stuck keys from before the load).
- Sound settings (`audio` section) are applied at boot (`G.save.applySettings()`), so the title screen already
  respects mute / volume of the stored saga.
- `start({load:true})` without a usable save starts a new saga and says so ("Kein Spielstand gefunden …").
- If the browser storage refuses the write (quota / private mode), `save()` returns `false`, warns once, and keeps the
  JSON in memory so "Laden" still works until the page is closed (`G.save.persistent === false`).
- Besides `beforeunload` (save + confirmation while started) the game is saved on `pagehide` and when the tab is
  hidden (if the last save is older than 15 s). No dt accumulates while the tab is hidden.
- Renderer: `antialias`, `powerPreference: 'high-performance'`, `PCFSoftShadowMap`, `ACESFilmicToneMapping` with
  exposure **0.96** (`G.loop.exposure`), `SRGBColorSpace`, pixel ratio `min(devicePixelRatio, 1.75)`. The camera is a
  child of the scene. `webglcontextlost` pauses the loop until the context is restored.

## Extensions

- `GameLoop`: `run()` / `stop()` (rAF loop), `stepCount`, `time` (simulated seconds), `initMs`, `warmMs`, `errors`,
  `initError`, `pixelRatio`, `showStats(on)` (tiny fps / draw-call overlay, also `G.debug.showStats()`).
- **Adaptive resolution** (HiDPI only): if the smoothed fps stays below 27 the pixel ratio drops in steps of 0.25, never
  below 1 device pixel per CSS pixel; it creeps back up after increasingly long calm stretches. No effect at
  `devicePixelRatio ≤ 1`.
- **Title-screen guard for very slow renderers** (> 200 ms per frame, i.e. software rendering): the backdrop is drawn on
  every third tick only, so buttons and CSS animations stay responsive. Gameplay always draws every frame.
- **First-steps hints** are a timeline in seconds of *running* game time (stops while paused), each with an optional
  `skip()` condition (e.g. the axe hint is dropped once the player owns axe and pick). New saga: 8 short German hints
  over the first minute; continued saga: "Willkommen zurück, Wikinger · Tag N · hh:mm" + one key reminder. A horn sounds
  at the start.
- `SaveSystem`: `init()` (page listeners; called by the loop), `info()` → `{t, play, level, day} | null`,
  `applySettings()`, `tick(dt)` / `autosave()`, `playTime`, `lastSaveAt`, `persistent`, `loading`, `interval` (60),
  `save({silent})`, `load({silent})`.
- `G.debug` (contract set: `give, tp, setTime, unlockAll, levelUp, spawn, advance, heal`) plus `tame(species, dx, dz)`
  (tamed + saddled level-5 companion), `state()` (JSON snapshot), `showStats(on)`. Return values: `give` → number
  added, `tp` → `{x,y,z}`, `setTime` → wrapped time, `levelUp` → new level, `spawn` → Creature, `advance` → number of
  steps, `heal` → hp (revives a dead player via `respawn()` first, also heals the mount). `advance()` does not drive
  the autosave clock (that one runs on real frame time).

## Integration test log (headless Chromium / SwiftShader; scripts in the scratchpad `loop/` folder)

All of the following ran with 0 console errors / warnings / page errors:
- boot → start screen over the live scene → start click → gameplay (smoke, repeatedly);
- `G.debug.advance(30)`: player alive, on land, at terrain height; `G.save.save()` + `G.save.load()` round trip;
- crafting, chopping, mining, bush / pickup / spring / runestone interaction via `[E]`, eating / drinking;
- building: campfire, foundations, walls, door, window, roof, palisade, workbench, furnace, chest, bed, torch stand,
  demolish, karve (→ boat), station menus, cooking, smelting, bed spawn + sleeping;
- creatures: wolf attack on the player, tranq knock-out, taming to 100 %, companions (modes, saddle, rename, release),
  riding horse / bear / mammoth incl. ability + mount attack; boats: board, row, leave;
- death → respawn; all menu tabs, chest / station / tame menus, pause; real keyboard input through the page
  (W, Tab, B, digits, Esc) with pointer lock;
- save via pause-menu button → page reload (beforeunload) → "Saga fortsetzen" restores buildings, chest contents,
  equipment, level / attributes, time, companions and puts the player back on his bear; "Neue Saga" clears the save;
- 12 simulated minutes (day / night) and 6 seeded "monkey" runs (1 500–3 500 random inputs, teleports, spawns, UI,
  save / load each): no exception, no NaN position, `G.loop.errors` empty;
- light count stays at 10 (1 hemisphere + 2 directional + 6 building + 1 torch) before and after gameplay.

## Observations for other owners (nothing blocking; not changed)

- **Karve placement at the start beach is tight:** the south beach is so shallow that water ≥ 0.5 m deep lies > 12 m from
  where a workbench can stand unless the workbench is put right at the waterline; then the karve can be placed from the
  pier (verified). A larger workbench radius for `category: 'ship'` (70-building) would make this friendlier.
- The third-person camera does not collide with tree crowns / large animals (known limit, see 40-player notes): in dense
  forest or with a mammoth right behind the player the view can be blocked.
- Headless software rendering manages only ~2 fps for the full scene (≈ 0.7 M triangles, 200–330 draw calls); the
  JS side of a whole simulation step is ≈ 0.12–0.2 ms, so this is pure rasterisation cost and says little about a real GPU.

## v2 – Kattegat (contract §19.10)

Delivered in `99-loop.js` (new private top-level names are all `LOOP_*`; no lights, no scene objects, nothing in the
hot path — `step()` / `frame()` are unchanged):

- **Frame / step order:** `LOOP_FRAME_ORDER = player, craft, creatures, boats, combat, building, world, audio, ui,
  minimap`. `craft.update(dt)` therefore runs on the title screen and in the warm-up step too (like every system; it
  must gate on `G.state.started` itself — 80-crafting does) and not while paused (buff timers freeze in the pause menu
  and on the death screen, they keep running in modal menus). If `G.craft` has no `update()` the entry is skipped at
  init (verified with a build whose `update` was renamed: order without `craft`, no error).
- **`G.debug.village(spot = 'square', index = 0)`** → `{x, y, z}` or `null` (no `G.world.village`, unknown spot,
  missing data). Teleports with `G.debug.tp` (so it dismounts / leaves a boat and grounds through
  `PlayerController.teleport` → `G.world.getHeight`), then sets `player.yaw = player.camYaw` towards the target.
  - `'square'`: 6 m in front of the quest stone on the line to `gates[0]` when the stone is within 5 m of the centre,
    else the centre itself; faces the stone.
  - `'stone'`: 2.6 m from `questStone` on the line to `gates[0]` (south if there is no gate), facing it.
  - `'gate'`: 3.5 m outside `gates[index]` (index clamped; 0 = land side), looking through it at the centre.
  - `'pier'`: the middle of the `pier` rectangle (an array of rectangles is accepted, the first one is used), facing
    the pier head (= the end farther from the village centre). If `getHeight` there is more than 0.4 m below
    `pier.deck`, the first of the fractions 0.62 / 0.38 / 0.75 / 0.25 / 0.88 along the deck that carries is taken.
  - an NPC id (`'smith' | 'stable' | 'inn' | 'captain'`, or any other id in `village.npcs`): 1.8 m in front of him
    (`x + sin(yaw)·1.8, z + cos(yaw)·1.8`), facing him. The spot must be on the floor he stands on
    (`|getHeight − npc.y| ≤ 0.7`); otherwise the directions ±45°, ±90°, ±135°, 180° around him are tried in that order.
    That is what keeps `'captain'` on the pier deck whichever way he looks (tested with a synthetic 5 × 46 m deck over
    5 m deep water: captain facing off the pier head and captain at the deck edge facing the water → both land on the
    deck, `onGround`, not swimming, 1.8 m from him).
- **`G.debug.silver(n = 100)`** → new purse total, or `null` without a wallet (`typeof G.craft.silver !== 'number'`).
  Adds `n` through `G.craft.addSilver(n, { silent: true })`; a negative `n` takes money out through `spendSilver`,
  never below 0. (`G.debug.give('hacksilver' | 'gold_coin', n)` also works: the core redirect pays it into the purse
  and `give` reports `n`.)
- **`G.debug.quest(slot = 0)`** → `{ slot, uid, cat, target, have, need, ready }` or `null`. `slot` is 0 / 1 / 2, a
  category name (`'hunt' | 'gather' | 'tame'`) or a quest uid. Uses `G.craft.completeQuest(slot)` when the craft
  module offers it (it does; that also fires the "Auftrag erfüllt" line), otherwise the contract fields: gather →
  the missing goods via `G.inv.add`, hunt / tame → `have = need` + `'questsChanged'`. It does not hand the quest in.
- **Extras (not in the contract):** `G.debug.buff(id = 'berserker', seconds = 60)` → seconds left (`applyBuff`),
  `G.debug.alpha(species = 'wolf', dx = 8, dz = 0)` → `G.creatures.spawn(…, { alpha: true })`; `G.debug.state()`
  additionally reports `silver`, `quests` (`[{uid, cat, target, have, need, ready}]`), `buffs`
  (`{berserker, skald}` seconds) and `village` (`{x, z, safe}`) when the respective API exists.
- **Hints.** New saga: two lines at the end of the timeline (t = 74.0 s and 80.5 s, after the runestone hint — the
  list has to stay sorted by `t`): „An der Südwestküste liegt der Kattegat-Außenposten: Händler, Taverne und Aufträge“
  and „Kattegat liegt <westlich> von dir – folge dem goldenen Symbol auf der Karte“. The direction word is computed
  from the player's position at the moment the line is shown (hint entries may now carry a function as `text`).
  Continued saga: a save from before the update (`G.save.preV2`) gets „Kunde aus dem Südwesten: Händler haben den
  Kattegat-Außenposten errichtet“ (t = 12.5) + the direction line (t = 19); a v2 saga with no finished quest
  (`G.craft.questsDone === 0`) and less than 20 min played gets the one-line reminder „Der Kattegat-Außenposten liegt
  … von dir – folge dem goldenen Symbol auf der Karte“. Every village line is dropped when the build has no
  `G.world.village`, when `G.world.inSafeZone(player)` is true or the player is within `radius + 20` m of the centre.
  Kind `'info'` like all other hints (not `'quest'`, so tests that count quest notifications stay clean).
- **Save chain (verified, no code change needed in the order).** No new save key, `v` stays 1,
  `LOOP_SAVE_KEYS` / `LOOP_LOAD_ORDER` unchanged (tests/s7 hard-codes the order). The order **does** matter for the
  purse and is right as it is: `craft` is restored before every `Inventory` holder (`inv`, `building` = chests,
  `creatures` = packs). `craft.deserialize` sets the purse to the saved amount (it resets first), then
  `Inventory.deserialize` pays any currency stack still lying in a bag into the wallet on top. Checked in the page:
  saved purse 123 + injected stacks (40 Hacksilber, 2 Goldmünzen) → 363 after `load()`, 363 again after a second
  `load()` (idempotent), bag without currency, the next `save()` writes `craft.silver = 363`. The reverse order
  (bag first, craft second) ends at 123 — the swept money would be lost; the comment at `LOOP_LOAD_ORDER` pins this.
  A save without `craft.silver` (pre-v2) loads with purse 0, three fresh quests and sets `G.save.preV2 = true`
  (new public field of `SaveSystem`, only used for the hint above).

Assumptions / things the neighbours should know:

- `village.pier.deck` is an absolute height (sea level = 0) and the deck is walkable through `G.world.getHeight`
  (as §19.6 says). `debug.village('pier' | 'captain')` relies on exactly that; nothing is lifted by hand.
- `village.npcs[i].y` is the floor height under the NPC (used as the "same floor" reference; if it is not a number,
  `getHeight` at the NPC is used instead).
- The quest stone's `[E]` reach should include a point 2.6 m from its centre (a larger solid simply pushes the player
  out radially, so the stand point then is the stone's rim on the gate side).
- The private builds I tested against had no `G.world.village` yet (20-world untouched at the time); all village
  geometry was exercised against a mock object shaped like §19.6.


## v3 – Cutaway view (no code change here)
- Frame order unchanged. The cutaway of own buildings (70-building `updateCutaway`) is run by the player right before its camera
  and skipped by the later `building.update()` of the same step (once-per-step flag, cleared by `building.update()`); while the
  game is paused (pause menu, death screen) nothing of it runs, so walls / roofs keep their state until the world runs again.

## v4 – Save slots, files, settings, debug (contract §21.2, §21.13)

Delivered in `99-loop.js` (new private names `LOOP_*` only; frame / init order, autosave, `beforeunload`, `pagehide`,
`visibilitychange`, `hasSave()`, `info()`, `clear()` unchanged):
- `LOOP_SAVE_KEYS` / `LOOP_LOAD_ORDER` end with `'minimap'` (fog restored last = around the restored player).
  tests/s7.js + s7.body.js line 77 order list updated accordingly.
- `SaveSystem._collect()` → save object or `null` (a throwing `serialize()` is logged as before); `save()` now uses it.
  `_apply(data, { silent, skipAudio })` = old `load()` body; closes an open modal (`G.ui.modal` → `closeMenus()`) first;
  `this._failed` = number of sections whose `deserialize` threw. `load({ silent, slot })` (slot 0..3, default 0; slots > 0 skip `audio`).
- `_readRaw(slot = 0)` / `_read(slot = 0)`: keys via `SaveFormat.slotKey` (fallback table when core has none); lenient check
  unchanged. `_mem` fallback is slot 0 only; **change**: after a refused storage write (`persistent === false`) `_mem` is
  preferred over the (older) stored autosave — before, `load()` would have returned the stale stored save after a quota error.
- `slotInfo(i)` (0..3), `saveSlot(i)` (1..3; notifies „In Slot 2 gespeichert“ / „Speichern fehlgeschlagen“ warn),
  `loadSlot(i)` (0..3; `_apply` silent + own notify „Slot 2 geladen“ / „Spielstand geladen“, „… (teilweise beschädigt)“ warn;
  rewrites the autosave when started), `deleteSlot(i)` (1..3; „Slot 2 gelöscht“; empty slot → false + „Slot 2 ist leer“ warn).
  Slot indices may be numbers or numeric strings (`data-slot`).
- `exportText()` (wrapped `_collect()` while started, the stored autosave on the title; null = nothing),
  `importText(text)` → `{ ok, reason, pending }` (always all three fields). Invalid → nothing touched. Started → `_apply`
  silent + skipAudio, `save(LOOP_SILENT)`, notify „Spielstand aus Datei geladen“. Title → JSON of the bare save written to
  `SAVE_KEY` (in-memory fallback if storage refuses) → `pending: true`.
- `settings` `{ v:1, sens, volume, muted }`, `storeSettings()` (from `G.input.sensitivity` / `G.audio.volume|muted`; true when stored),
  `applySettings()` at boot: autosave audio first, then the record (only present fields) via `G.audio.deserialize`, then
  `G.input.sensitivity = clamp(sens, 0.3, 2.5)` (default 1).
- `GameLoop.start({ load, slot })`: `G.save.load({ silent:true, slot })`; slot > 0 and loaded → `save(LOOP_SILENT)` right after `started = true`.
- Welcome hint: „[Tab] Inventar & Handwerk · [B] Bauen · [M] Karte · [Esc] Pause & Speichern“.
- `G.debug.elemental(species = 'horse', dx = 4, dz = 0)` → Creature | null: `spawn(…, { tamed, level: 5 })`, dismisses another
  summoned elemental (`summonedElemental` / `dismissElemental` when present), `c.setElem(ELEMENTALS[sp].id, false)`, full hp,
  emits `'elementalsChanged'` + `'creaturesChanged'`. No tribute, no XP, no ritual fx.
  `G.debug.altar()` → tp 3.5 m in front of `village.altar` (along its yaw), facing it, returns `{x,y,z}` | null (world counts exactly 3.5 m as in reach).
  `G.debug.revealAll()` → `G.minimap.revealAll()` if present, else `revealAt(0, 0, WORLD_SIZE)`; returns `exploredShare()` (null without fog).
  `G.debug.slots()` → `[slotInfo(0..3)]`.

Deviations / assumptions:
- `loadSlot(0)` with no autosave notifies „Keine automatische Sicherung vorhanden“ (contract only gives the slot text).
- `importText` before `G.state.ready` / while loading → `{ ok:false, reason: 'Das Spiel lädt noch – bitte einen Moment warten.' }`.
- `load()` of slot 0 still applies the save's audio (contract "as before"), so „Saga fortsetzen“ may override a mute set on the
  title screen after the last save; UI may call `G.save.storeSettings()` / re-apply if that matters.

Verified (private build, scratch scenario `scratchpad/mod-loop/l1.body.js`, 39/39): slot save/info/load/delete incl. modal close,
`'loaded'` once, volume/mute kept on slot load, autosave rewritten, export wrapper + all keys incl. `minimap`, 7 invalid imports
refused with nothing touched, import + bare import, title import pending → `start({load:true})`, `start({load:true, slot:1})`
rewrites the autosave, title export = autosave, settings record store/apply/clamp, debug helpers (altar prompt shown).
Regression: smoke, 7, 8, v1, v2, v3, g1, rfinal all PASS, 0 errors / warnings.

v4 integration: `_apply` calls `_reapplySound()` after a load that restored the `audio` section (slot 0): volume / mute of the
per-machine settings record (`SaveFormat.SETTINGS_KEY`) win over the save's audio, so a mute chosen on the title screen survives
„Saga fortsetzen“. Slots 1..3 skip audio as before.

v4 final fix round:
- Title import (`importText` before the start) calls `storeSettings()` first: this machine's volume / mute is pinned in the settings record,
  so the slot-0 load that follows (and every later boot) overrides the file's `audio` section. Before, a file from another machine could
  start the game muted / quiet and keep it so after a reload.
- Undo copy `LOOP_PREV_KEY = 'valkrym_save_prev'` (never exported, never in a save): `backupAuto()` stores the running game (`_collectJSON`)
  or, on the title, the stored autosave before anything replaces the autosave — `load()` while started (pause „Laden“), `loadSlot`,
  `importText` (both branches), `GameLoop.start({ slot > 0 })` and a new saga started on the title (`start()` without load), „Neue Saga“ (UI). `prevInfo()` → summary (+ `bad`) | null; `restorePrev()`
  (started only) swaps: applies the copy (sound kept), autosaves it, the replaced state becomes the new copy. If the autosave write hits the
  quota, `save()` drops the copy and retries once.
- Strict slots: `loadSlot(i)` (all i) and `load({ slot > 0 })` run `SaveFormat.validate` (`LOOP_strictReason`); a failure notifies
  „Slot 2 ist beschädigt: <reason>“ (warn) and returns false — nothing applied, autosave untouched. `slotInfo(i)` adds `bad: <reason>` to the
  summary of such a slot. „Saga fortsetzen“ (`load()` slot 0) keeps the lenient check.

## v5 – Runenmagie: wiring, save, debug (contract §22.18, §22.19)

Delivered in `99-loop.js` (new private names `LOOP_*` only: `LOOP_OPTIONAL`, `LOOP_tpFront`, `LOOP_TARGET_TRY`). Autosave, slots,
undo copy, export / import, settings, `beforeunload` / `pagehide` / `visibilitychange` are unchanged.
- **Bootstrap:** `G.magic = new RuneMagicSystem()` right after `G.combat`, in its own try/catch and only when
  `typeof RuneMagicSystem === 'function'`. `LOOP_INIT_STEPS` has `['magic', 'Die Runen der Magie erwachen …']` after `combat`;
  `LOOP_INIT_LABEL.magic = 'Runenmagie'`.
- **Frame order:** `player, craft, creatures, boats, combat, magic, building, world, audio, ui, minimap` (magic is left out when it has no
  `update`, or when `G.magic` is null).
- **Save:** `LOOP_SAVE_KEYS` and `LOOP_LOAD_ORDER` both end with `'magic'` (after `minimap`). Magic loads last, so craft level, player and
  creatures already exist. With no magic system the save writes `magic: null`, which `SaveFormat` accepts (§21.15). An old save without the
  section calls `G.magic.deserialize(undefined)`, which gives a fresh state. tests/s7.js + s7.body.js line 77 list `'magic'`.
- **`G.debug` (v5):**
  - `mage(level = 40)` → `G.magic` | null: levels up to `level` and never down (`debug.levelUp`). If no iron staff is equipped, gives
    `rune_staff_iron` and equips it through `G.magic.equipStaff(G.inv.firstIndexOf(…))`. Adds `rune_tome` ×6 and one each of
    `rune_thunder|frost|soul`, then calls `manaFull()`.
  - `learn(ids)` → `{ ok, learned, levels, failed: [{ id, code, reason }] }` | null. `ids` can be a string, an array or an object.
    Each entry learns one rank through `G.magic.learn()`. **Extension:** `'th_wrath:5'` (or `{ th_wrath: 5 }`) learns up to rank 5.
    When `learn` refuses with code `'points'`, the helper levels up once and retries, up to 4 times per rank. It stops at the first other
    refusal. `levels` = level-ups it bought.
  - `scholar()` / `portal()` → `{x,y,z}` | null: teleport 2.0 m / 3.0 m in front of the placed object along its yaw, then turn player
    and camera to face it. Verified: the scholar prompt „[E] Eyvind Runenseher – Runen-Gelehrter“ and the portal prompt „[E] Runenportal –
    Runen-Dungeons“ are both shown there.
  - `spellTarget(species = 'boar', dist = 12)` → Creature | null:
    - Spot: `dist` m (clamped 2..80) along `camYaw`. If that spot is water, inside the village safe zone, or pushed by world/building
      solids, the helper tries other directions around the forward (±0.35 … π) and falls back to the plain forward point if none fits.
    - Spawn: `spawn(species, x, z, { level: 1 })`. Unknown species → null and no spawn, so no `console.warn`.
    - Held in place: `idle`, `target = null`, `speed = 0`, `stateT = 10`.
    - Aim: then `aim3`-style iterations (≤ 40 × `G.loop.step(1/30)`, creature re-held after each step) aim the crosshair ray at its body
      centre `y + hgt·0.55`, the same height 60-combat uses. Verified: `G.combat.aimHit(40)` returns that creature.
    - Paused / not ready: the creature is returned without aiming.
  - `manaFull()` → mana: `player.addMana(maxMana() + 1)` (honours a pending `_manaFill`).
  - `state()` additionally reports `mana`, `maxMana`, `talentPoints`.
- **Test runner:** `tests/local.cjs` appends the prelude helper `keyAs(code, key, init)` when `prelude.js` does not define one.
  - Like `key()`: real `KeyboardEvent` keydown on `window` → `step(1)` → keyup → `step(1)`, with an explicit `key`.
  - Optional 3rd argument = extra event init, e.g. `keyAs('KeyY', 'Z', { shiftKey: true })`.
  - Without `key` it falls back to the lower-cased code like `key()`.

Deviations / assumptions:
- **Magic is optional at boot** (`LOOP_OPTIONAL = { magic: true }`). A missing class is skipped silently. A throwing constructor or
  `init()` is logged with `console.error`, sets `G.magic = null`, and the game still starts. The other systems stay fatal at init as before,
  because every caller guards `G.magic` (§22 rule) and a missing spell layer should not cost the player the whole game.
- `learn`'s `'id:n'` / object form and `spellTarget`'s direction search are extensions; with plain ids the behaviour is exactly as the
  contract describes.

Verified:
- Real tree without `65-magic.js`: `smoke` PASS, 0 errors / warnings.
- Scratch copy of the tree plus a minimal `RuneMagicSystem` stub (scratchpad `v5-loop/tree`, scenario `v5-loop/l5.body.js`): 27/27, covering:
  - `G.magic` constructed and inited; frame order `… combat, magic, building …`; one update per step;
  - `keyAs('KeyY','z')` → slot 0, `keyAs('KeyZ','y')` → slot 3, `keyAs('KeyZ','z')` → 0, Shift+Z → 0, `key('KeyU')`/`key('KeyG')` → 1/2;
  - `mage(40)`: level 40, iron staff, tomes / runes, full mana; `manaFull`; `learn` with ranks, buying levels, unknown id;
  - `scholar`/`portal` distances + prompts; `spellTarget` idle level-1 boar ≈ 12 m, `aimHit` hits it;
  - export contains `magic`, `load` restores it last, an import without `magic` → `deserialize(undefined)`; no loop errors.
- Regression on the same stub build: `7` 31/31 and `g4` 102/102 PASS.
- At the time of writing, the real build fails at UI init („ui.html is missing the element for "spells"“). The 90-ui owner is still
  writing its v5 part, and nothing in the loop causes it.
- Later, against the real `65-magic.js`, using a scratch copy whose `ui.html` got the missing `#hud-spells`, `#view-magic` and
  `#view-scholar` (scenario `v5-loop/l6.body.js`), every loop check passed:
  - `mage(40)` and `learn(['th_wrath:5','th_bolt','fr_lance'])` left bolt in bar slot 0;
  - with `spellTarget('boar')`, `keyAs('KeyY','z')` cast the bolt: boar hp 110 → 47, mana 198 → 187;
  - save/load and export of `magic`, `state()` and `manaFull()` all worked.

  The only failures came from 90-ui, which is still in progress (`this._updSpells` / `this._spellFlash` are not functions yet).

### v5 integration (integ)
- `tests/prelude.js`: `G.world.chestGuards = false` right after `const P` (all v1–v4 scenarios teleport next to runestone chests without expecting the
  v5 guards; s2 died to them at its tundra spot). g10 must set `G.world.chestGuards = true` before testing the guards.
- Full suite (smoke 1–10, r11–rfinal, v1–v3, g1–g7) passes on the integrated build (r13 is the known coin flip).

### v5 fix pass (test tooling)
- `tools/smoke.cjs` writes the report and exits only after stdout has flushed (macOS pipes are asynchronous: reports over ≈ 8 KB were
  cut and showed up as „NO REPORT“).
- `tests/local.cjs` accepts a viewport suffix: `node tests/local.cjs g11@1024x640` (logs as `g11@1024x640`).

### v5 final fix
- `_collect`: an optional system (`LOOP_OPTIONAL`) that is missing this session writes back the section of the last applied save (`this._carry[key]`,
  filled by `_apply`) instead of `null` — a failed magic init no longer wipes talents, the equipped staff and its runes at the next autosave.
- Tests: g8 (realm hp across load, rank cap, talent-click throttle, over-budget at level 12), g9 (wall shelter for bolt / chain, AZERTY / Dvorak keys,
  Supraleiter immunity, lone-target storm, death ends zones, thorns null source, raven camera distance, mounted self buffs, new balance values),
  g10 (guard pile-up, guarded chest lock, scholar prompt priority), g11 (8 badges layout, cooldown icon, build-mode bar, rank NBSP, storm disc on a
  hillside, lance head size).

## v6 – Ausrüstung, Bergbau, Reittiere & Bestien: debug, tests (contract §23.20, §23.21)

Delivered in `99-loop.js` (new private names `LOOP_*` only: `LOOP_ORE_GAP`, `LOOP_SMITH_DIST`, `LOOP_BAG_FRONT`, `LOOP_BEAST_KEYS`,
`LOOP_gear`, `LOOP_species`, `LOOP_oreType`, `LOOP_bagItems`). Nothing else changed in the loop:
- **Save:** no new save key, no new load-order entry. `LOOP_SAVE_KEYS` / `LOOP_LOAD_ORDER` / `SaveFormat` are as in v5. Loot bags are saved
  in the `world` section, which loads before `craft`; bags never hold currency. Player gear (`equipMeta`, `gear`) is restored by
  `player.deserialize`, which runs after `craft` and calls `G.craft.syncPlayerStats()`. Magic still loads last.
- **Unchanged:** autosave (60 s, silent), the 3 slots, the undo copy, export / import, settings, the optional-system carry rule
  (`this._carry`, v5 final fix), `beforeunload` / `pagehide` / `visibilitychange`.
- **Events (§23.20):** `'gearChanged'`, `'itemUpgraded'`, `'gemSocketed'`, `'bagsChanged'`, `'stanceChanged'` and `'mountAbility'` are emitted
  by their owners. The loop neither emits nor listens to them.
- **`G.debug` (v6):**
  - `giveInst(id, { up, gem }, n = 1)` → number added.
    - up / gem are validated through `GEAR.cleanInst`. An id that cannot carry them gets a plain stack through `give()`.
    - Otherwise `G.inv.addSlot({ id, count: n, up?, gem? })`; gear is stack 1, so this makes n separate instance slots.
  - `gear(set = 'steel', up = 0)` → `P.gear` | null (unknown set / no v6 player).
    - Gives and equips (`equipFromInventory`) every member of `GEAR.SETS[set]` at `up` (pieces that cannot be upgraded stay +0).
      The rune set includes its 5th member `rune_cloak`.
    - Also gives and equips the tier's shield `<set>_shield` when it exists: iron / steel / rune (leather and bronze have no tier shield).
    - A piece already worn exactly like that is skipped. A different worn piece goes back into the bag.
    - Verified: `gear('steel')` → armour 0.702 (= 0.56 × 1.2 + 0.03); `gear('steel', 5)` → +5 metas.
  - `ore(type = 'ore_copper')` → node | null.
    - Accepts `'ore_silver'` or `'silver'`, also `'iron'` / `'rock'`.
    - Finds the nearest alive node of that type and teleports `radius + 0.9` m from its centre, on the side the viking comes from.
    - If that spot is water, more than 1.5 m above or below the node, or blocked, it tries other directions (`LOOP_TARGET_TRY`).
    - Then it faces the node. Verified for all 4 ore types and iron: edge distance 0.9 m. A stone pick mines copper there.
  - `smith()` → position | null: 2.0 m in front of Brokk (npc id `'smith'`), facing him. It uses the NPC branch of `LOOP_villageSpot`,
    which got an optional 4th parameter `npcDist`. Verified: `G.craft.nearSmith()` true; the prompt shows „[E] Brokk Eisenhand – Waffenschmied“.
  - `beast(species = 'wolf', dist = 12, opts)` → Creature | null: a **wild** creature, placed and aimed exactly like `spellTarget`.
    - `spellTarget` and `beast` now share one closure helper `front(species, dist, spawnOpts, aim)`; `spellTarget`'s behaviour is unchanged
      (`{ level: 1 }`, aimed).
    - `opts.level / alpha / yaw / name` are passed to `spawn()`; `tamed` is never passed. With no level, the species' own wild roll
      (`def.levels`) applies.
    - `opts.aim === false` skips the camera aim, so no simulation steps run.
  - `tame(species, dx, dz)`: unchanged call. It works for all 12 species; the creature system only saddles species with `def.saddle`, so the
    troll stays unsaddled.
  - `spawn`, `alpha`, `tame`, `spellTarget`, `beast`: an unknown species → null before `G.creatures.spawn`, so there is no
    `console.warn`.
  - `bag(items)` → bag | null: `G.world.dropBag` 1.2 m in front of the viking (a bag within 2.5 m that has room takes the items).
    - `items`: `[{ id, count, up?, gem? } | [id, count] | id, …]` or a single one of these. Unknown ids are dropped.
    - The default is 5× Stein.
  - `state()` additionally reports:
    - `weight` (`P.carryWeight()`, fresh; worn gear excluded), `carry` (`P.attr.carry`), and `armor` (`P.gear.armor`, before the cap).
    - `stance` and `companion` from `G.creatures.activeCompanion()` (`{ id, species, name, level, xp, stance, mode, elem, hp, ridden,
      saddled, armor }`). Both are null when there is none.
    - The creature system recomputes that cache 4×/s, so a companion spawned in the same frame shows after the next step.
- **Test runner:** `tests/local.cjs` adds the prelude helper `wheel(deltaY = 100, { ctrl, meta, shift, steps = 1 })`.
  - It dispatches a real `WheelEvent` (bubbling, cancelable) on `#game canvas`, so the InputManager's window listener sees it on the game
    surface, then runs `steps` × `G.loop.step(1/30)`.
  - Like `keyAs`, it is appended only when neither `prelude.js` nor the scenario body declares `wheel` (`const|let|var|function wheel`), so
    a scenario with its own helper never gets a duplicate declaration.
  - Verified: plain `wheel(100)` → hotbar 0 → 1; `wheel(100, { ctrl: true })` → `P.zoom` 1 → 1.1.
- **Older tests (§23.21):**
  - `tests/s4a.js` 102-106: F toggles, 2 presses → `'stay,follow'`, notes „Gefährten: Bleiben“ / „Gefährten: Folgen“. The later
    `key('KeyF')` → stay stays as it was.
  - `tests/gameplay/g9.js` 588-600: iron_armor 0.24 → base loss 76, avatar `0.24 × 1.5 + 0.1 = 0.46` → 54, `armorMod(0.24)`.
  - `tests/gameplay/g9.js` 707-717: Dornen-Aura casts from the saddle (mana spent, no „Im Sattel …“), then Heilende Runen after the 0.5 s GCD.

Verified (private build of the current tree, all modules compiling):
- `smoke` PASS. `4a` 43/43, `g9` 118/118.
- These must stay green: `1` 41/41, `3` 34/34, `5` 58/58, `8` 75/75, `r15` 15/15, `g7` 90/90, `g10` 155/155. Also passing: `v1` 79/79,
  `g4` 102/102, `g8` 141/141 (slots / export / import).
- 0 errors / warnings each.
- Scratch scenario `v6-loop/scen/body.js`: 20/20 for every new helper (giveInst, gear steel / +5 / rune, ore × 5 types + real mining,
  smith, beast × 7 species + opts, unknown species → null, tame × 12, state companion, bag, wheel / ctrl-wheel, spellTarget level 1).
- g12–g16 are not part of this assignment and were not written here.

### v6 final fix (tests)
- g12 §9 + compare / smith checks: loadout „what if“ with the lost steel 4-piece bonus, smith icon tooltip „Stahlhelm +5“ without
  compare, duplicate spirit pack merge keeps +5 / ruby. g13 §8: pick offers locked by engram (canBuy, buy, disabled card button),
  ore / ingot prices, gem chance per damage (pinned random), vein respawn 240 / 660 / 1320 s. g14 §14–16: one XP share (rider 50 %,
  bite + rider kill 60 %), griffin glide off a sea cliff (no hovering), wild glide-leap landing gap over level ground, nameplate font /
  span / distance factor; the thunder-glide slope now needs ≥ 5 m drop in the first 32 m (a flat start ended glides < 1.5 s).
  g15 §10–13: Ctrl tap vs Ctrl + wheel, long Ctrl hold, Shift+wheel, 3-notch flick, trackpad stream, pinch, Ctrl-wheel over HUD /
  panel, Alt + blur → pause, Alt releases LMB, drop amounts, bag eviction by day / open modal, drop facing a wall. g16: stance chip
  font sizes, companion panel hidden under a modal, build mode with 4 status badges + an elemental with a long name, beast shots wait
  for the nameplate. s3: one step after the Ctrl keyup (roll on release).
