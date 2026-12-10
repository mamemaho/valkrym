# 00-core.js — notes (extensions / assumptions; nothing in the contract was removed or renamed)

## Data decisions
- `cooked_meat` recipe belongs to the starter engram `e_basics` (it needs the campfire piece that lives there).
- `bow.dmg = 0`: arrow damage/torpor come from the ammo item (`ITEMS.arrow.dmg = 22`, `tranq_arrow` 3 / 55 torpor).
  The bow additionally carries `ammo: ['arrow','tranq_arrow']`, `projectileSpeed: 45`.
- Fists are not an item (brief: 5 dmg) — combat owns that constant.
- `deer` is not tameable but still has non-zero `torporMax` (60) / `tameNeed` (40) so nobody divides by zero.
- `needsWorkbench: true` only for `furnace` and `karve`.
- Engram costs sum to 105 points; levels 2..15 grant 98 (`3 + floor(level/2)`), everything is unlockable at level 16.
- Extra, optional fields (safe to ignore): every item `color` (hex string); hand items `knockback`, `anim`
  (`'chop'|'swing'|'stab'|'shoot'`); `torch.light`; drinks `drinkable` (bool); `round_shield.stamina` (block cost);
  `narco_berries.torporSelf = 20`; recipes `xp`; build pieces `hp`; `ERAS[i].key` (`'era1'..`) + `desc`;
  creatures `desc`, `turnSpeed` (rad/s), `ability` (`null|'jump'|'roar'|'stomp'`), `color`.

## API extensions
- `SeededRNG`: accepts string seeds; `chance(p)`.
- `EventBus.on()` returns an unsubscribe function; `once(name, fn)`.
- `Inventory`: `size`, `owner`, `get(i)`, `spaceFor(id)`, `canAdd(id, n)`, `freeSlots()`, `sort(from = 0)`,
  `hotbarSize` (placement preference only: with `hotbarSize > 0` new stacks of resources/ammo/armor/saddles go to the
  slots behind the hotbar first, tools/weapons/food/drink go to the hotbar first; `G.inv.hotbarSize = 8`).
  `remove()` takes from the last slots first. `add()` of an unknown id warns and returns the full count.
  `consume()`/`sort()`/`deserialize()` emit `invChanged` exactly once. `deserialize` accepts `{id,count}` or `[id,count]`.
- `InputManager`: `released(code)`, `press(code)` / `release(code)` (programmatic input for tests / on-screen buttons),
  `reset()`, `lockRefused`, `mouseX/mouseY`. `wheel` sign: `+1` = wheel down. `consume()` returns whether the edge was set.
  - Mouse buttons / wheel only count when the event target is the game canvas, `#game`, or the bare page (or the pointer
    is locked). **HUD overlays must therefore be `pointer-events: none`** (interactive widgets opt back in) — clicks on
    UI widgets never reach gameplay.
  - After the browser takes the pointer lock away during gameplay, `openPause()` is called and the `Escape` *edge* is
    swallowed for 300 ms, so an Esc-driven pause toggle in the UI does not immediately close the pause menu again.
  - Thumb mouse buttons / middle click are `preventDefault`ed on the game surface once started; Alt, Backspace,
    PageUp/Down, Home/End are prevented as well (besides the keys the contract lists); Ctrl+Shift+I/J/C stay free.
- `makeCanvasTexture` options: `repeat`, plus `nearest`, `anisotropy` (default 4).
- `Mats`: `names`, `has(name)`, `texture(name)` (cached CanvasTexture behind a material, or null — clone before changing
  `repeat`), `basic(hex, {opacity, doubleSide, fog})` (cached MeshBasicMaterial), extra material `chainmail` (strong ring
  pattern; `iron` has a subtle one). `Mats.color` also accepts `emissiveIntensity`, `metal`, `opacity`, `doubleSide`.
  Unknown names warn once and return grey; a few near-miss aliases (`planks`, `metal`, `steel`, …) resolve silently.
  Metals (`iron`, `ironDark`, `bronze`, `gold`, `chainmail`) and `eye` are `MeshStandardMaterial`, everything else Lambert.
- `fbm2` rotates each octave (~37°) to hide the value-noise lattice; output stays ~0.1..0.93, mean 0.5.

## Integration pass (pointer lock)
- `InputManager._selfUnlock`: set by `exitLock()` when it really releases a lock. The following `pointerlockchange`
  (which arrives a frame or more later) is then treated as "ours": it never opens the pause menu, and if the panel
  that asked for the cursor has been closed in the meantime the lock is requested again. Without it, opening and
  closing a menu quickly ended in a spurious pause.
- A lock that is *granted* late, while a menu / the pause screen is already open, is handed straight back.
