# 65-magic.js — notes (rune magic, CONTRACT §22.8)

## v5

`class RuneMagicSystem` → `G.magic`. Top-level names: `RuneMagicSystem` + `MAG_*` only. No lights, no timers,
no per-frame allocations: the payloads for `slotState()`, `activeEffects()`, `spellCast` and `superconduct`, the hit and
shockwave option objects, and the aim/segment results are all reused objects. Every FX object hangs under one
`THREE.Group` named `magic` and is built once in `init()`.

### Implemented as written

- **Talents:** `pointsTotal / pointsSpent / pointsSpentIn / pointsAvailable / rank / canLearn / learn`. Tier gate and
  prerequisites follow the contract. `learn()` puts a new spell in the first free bar slot and notifies
  „Neuer Zauber: X (Rang I)“ (type `level`). `_recompute()` rebuilds `stats` from `BASE` plus all talent effects.
- **Casting:** `canCast / cast / castSlot` use the exact refusal order and the German texts of §22.8.
  Refusals notify through `G.ui` with a 1 s throttle per key (cooldown is keyed per spell) and play the `error` sound.
  Keys are read through `G.input.consumeChar(MAGIC.KEYS[i])`, and only while `G.input.gameplay()`.
- **The 12 spells** use the binding formulas through `spellValue(id, key, rank)`.
  - Soft aim (`MAG_SOFT_AIM` 1.5 m) applies to bolt and chain.
  - Chain jumps run in sequence (0.07 s apart).
  - Lances are pooled projectiles (`segmentHit`).
  - Blizzard and storm are pooled ground zones (2), and ravens are a pool of 8.
  - Supraleiter: lightning on a chilled target clears the chill, deals the burst and emits
    `superconduct {creature, x, y, z, dmg}`.
  - Overload, mana regen (in or out of combat, mana buff) and the GCD are also implemented.
- **Staff, sockets and respec:**
  - `equipStaff` and `unequipStaff` simulate the inventory first (`_fits`).
  - `socket` and `unsocket` exist; `respecCost` is implemented.
  - `respec` checks the scholar rule, refunds all points, dismisses wolves and clears zones, shots and timed effects.
- **Timed effects:** shield, thorns, avatar and ravens, plus Seelenband and the raven heal. Combat hooks:
  - `preHit`, `armorMod` and `absorbHit` serve combat's damagePlayer hooks H1–H3.
  - `elemHpMult`, `elemDmgMult` and `spiritPower` are provided for creatures.
- **Save:** `serialize` / `deserialize` are tolerant. Unknown ids are dropped and numbers are clamped.
  - A consistency check accumulates spent points per tier. If the talents are impossible, it resets them and
    notifies a warning.
  - It emits `talentsChanged {reason:'load'}`, `staffChanged` and `spellBarChanged`.
  - `loaded` clears dynamic FX, and `playerDied` ends every effect.
- **Update order** follows §22.8.8.

### FX (cheap, but rank IV is visibly bigger)

Rank scaling `fx = MAGIC.RANK_FX[r-1]` multiplies widths, radii, particle counts and flash sizes.

- **Materials:** additive `MeshBasic` / `Sprite` / `LineBasic` materials with `fog:false`, `toneMapped:false` and
  `depthWrite:false`. The frost-shield bubble is a small fresnel `ShaderMaterial` with a hex pattern.
- **Particles:** two `InstancedMesh` pools, 200 shards and 160 sparks, with colour fading to black (additive).
- **Pools:**
  - 6 beams, each made of jagged line strands, a camera-facing ribbon with a wide bright core, and end sprites
  - 10 lances: octahedron core, camera-rolled trail plane and head glow
  - 4 rings, 8 flashes, 2 zones (rune disc, cloud, columns), 8 ravens
  - 12 thorn spikes, the avatar mist, the nova dome, the heal column and the superconduct sphere
- **Textures** come from canvases (glow, ring, circle, hex, thorn, cloud, column, ribbon, trail, softDisc) and
  rune glyphs.
- **Shader warm-up:** every FX object is drawn at scale 0.0005 on the player for 3 frames after `init`. After that, the
  ice-armor look (`Models.iceArmorLook`) is forced off with a few `update(0.1)` steps. Its fade otherwise depends on
  real render time, and headless runs would keep the look on.
- **Ravens** use `Models.createRaven()`, with a small built-in fallback mesh if that function is missing.

### Deviations / extras

- The `canLearn` prerequisite text is „Benötigt: X (max/max).“.
- Refusals from `rankUp`, `socket`, `unsocket`, `equipStaff`, `unequipStaff` and `respec` are silent: they return
  `{ok:false, code, reason}` and the UI shows the message. Only `cast` notifies.
- `respec({free:true})` skips only the scholar-proximity rule. The silver cost is still charged.
- `spellValue` accepts these extra keys: `falloff, knock, stun, chillT, slowK, power, crit`.
- Extra German texts:
  - „In diesem Platz liegt kein Runenstab.“
  - „Unbekannter Zauber.“
  - the unsocket notification „<Rune> aus dem <Stab> gelöst“
- Crits on area spells:
  - Nova rolls once per cast and storm once per strike.
  - Blizzard ticks and raven pecks never crit.
- The storm splash and the Supraleiter burst use `shockwave` with `minFall: 1`, which gives a flat 50 % splash.
- `slotState(i)` shows the GCD sweep (`cdMax = MAGIC.GCD`) when the GCD is longer than the spell cooldown. During the
  avatar, lance shows the avatar lance gap instead.
- The storm cloud sits at y + 17, which is the strike origin height (`SPELLS.storm.boltHeight` 18.5, fix pass; was 28) minus 1.5. Cloud disc and sprites are darker and unfogged, so the thunderhead reads in the player's view and in wide shots.
- **Combat bridges are guarded.** Each one has a local fallback for when it is missing:
  - `aimHit` → camera ray against creatures and terrain
  - `segmentHit` → sphere test against creatures
  - `spellHit` → `G.creatures.damage`
  - `shockwave` → a loop over `G.creatures.list`
  - The status calls are also guarded.

### Verified (v5)

I ran a scratch scenario (`tests/gameplay/gscratch_magic.js`, deleted afterwards) on a private build of the real
sources: 44/44 checks passed, with 0 errors and 0 warnings.

- For each tree it ran a respec, learned the path to the T7 ultimate, then cast all 4 spells at ranks I and IV.
- Mana cost and cooldown matched `spellValue` for every spell, and every target took damage or was healed.
- Chain jumped in sequence and lances hit creatures. Chill was applied, and the Supraleiter event fired.
- The light count was unchanged, and there were no console errors.
- I checked the screenshots of every spell at ranks I and IV.
- `tests/local.cjs smoke` passes on the real private build.

### v5 integration (integ)
- The ice-armor look is now also stepped by `_updateSelfFx` for 2 s after the avatar ends (`_iceFadeT`, set in `_setIce(false)`), so the fade-out and
  material restore no longer rely only on 30-models' render-hook fallback.
- Cross-checked against the real modules (integration scenario, 88 checks): every spell cast through the QWERTZ keys, Supraleiter (lance → bolt), shield
  absorbs the **armour-reduced** hit (H3 runs after armour), thorns reflect, wolves / ravens end, respec / socket / rank-up through the scholar modal,
  save slot / export / import roundtrip, v4 save without `magic` → 0 talents + full mana. Note: a station (workbench) between the player and a creature
  shelters it from the nova (`shockwave` free-line rule, §22.20).

### v5 fix pass
- **Bug**: the `'superconduct'` event reported the neighbour's splash instead of the Supraleiter hit — `spellHit` returns 60-combat's
  reused result object and the burst's `shockwave` overwrote it. `_lightningHit` now copies the hit into `this._superRes` before the
  burst; event `dmg` and the returned result are the hit on the target.
- Storm: `SPELLS.storm.boltHeight` 28 → 18.5 (core); the cloud (y + 17) is darker and unfogged, so the thunderhead is in frame.
- Horizontal beams (bolt, chain jumps) bow upwards right after the hand (`B.arc` = min(1.5, 0.08·len), peak ≈ 30 % of the way):
  seen over the shoulder the bolt rises above the head instead of hiding along the view axis. Vertical strikes stay straight.
- Rank I → IV is now visible for shield (bubble ×1.23, brighter), thorns (ring / thorn sprites ×1.2) and heal (column ×1.3).
- Shard / spark particles shrink away within 2 m of the camera (no screen-filling streaks from the avatar burst).
- „Absorbiert n“ floats at +2.3 (+2.75 when the overflow passes) — above 60-combat's „-n“ at +1.95.
- Blizzard: rain 125·fx shards/s (was 95), rune disc opacity 0.9.

### v5 final fix
- Supraleiter: 2 s immunity per creature (`MAG_SUPER_IMMUNE`, `c._magSuperT`); an immune chilled creature keeps its chill and takes a normal hit.
- Storm: when every valid target in the disc was struck in the last 2 strikes, the strike re-picks among all of them (a lone boss is struck by every
  bolt; before only every 3rd).
- Self buffs (shield, thorns, avatar) refused in the saddle: code 'mounted', „Im Sattel hält dieser Zauber nicht – steig zuerst ab.“ (the mounted
  damage branch bypasses H1–H3, so they spent mana for nothing).
- `_onDeath` also clears zones and lances (storm kept striking after the player died). Thorns mana only from a living wild Creature's blow.
- Frostschild explosion: frost only on creatures with a free line to the player. Ravens skip sheltered targets (`structureBetween`).
- `activeEffects()` without a closure (`_putEffect(n, id, left, total)`): no per-frame allocation from the HUD.
- `deserialize`: spell ranks capped by the level (`RANK_REQ`).
- FX: the zone disc lift is the terrain above the fitted plane (16 samples, ≤ 0.6 m + 0.12; was 0.25·|Δh| → up to 3.7 m on hills); a zone aimed at
  a wall face drops to its foot. Ravens orbit a centre 1.6 m ahead of the player (away from the camera) and shrink to nothing between 3.6 m and
  1.8 m from the camera. Lance head sprite 0.75 + 0.75·fx (r1 1.5, r4 2.06) and a mist stream of 0.9·fx shards per frame.
- Remaining: the nova ring is a flat plane at the player's height (buried uphill / floating downhill on steep slopes, 0.5 s only).

### v6 (CONTRACT §23.11)
- **Every spell casts from every mount.** The `'mounted'` refusal in `_check` is removed. Frostschild, Dornen-Aura and Gletscher-Avatar now cast in the saddle.
  The riding origin (player pos + 1.0), the missing cast animation and the mount exclusion of the area spells are unchanged.
  Frostschild and Dornen-Aura protect the ridden mount through 60-combat's mounted H1/H3 path (§23.10). The avatar armour still reaches only the player (H2 is not run for the mount).
  `MAG_SELF_BUFF` and `MAG_TXT.mounted` stay in the file unused (reference only).
- **Gear feeds the stats.** At the end of `_recompute()`, after talents, staff and runes, the gear is added like every other source:
  `stats.maxMana += gear.mana`, `stats.allDmg += gear.spellDmg`, `stats.regenMult += gear.manaRegen` (`gear = G.player.gear`; a missing gear or field counts as 0).
  `maxMana()`, `manaRegen()` and `spellValue()` therefore include it.
- `'gearChanged'` → `_recompute()`. Current mana is clamped by the player's next update.
- `'loaded'` now also runs `_recompute()`, after `_clearDynamic`. Reason: a save without a `magic` section does not run `deserialize`, and `P.gear` is restored by then.
  `deserialize` already recomputes, and magic loads last.
- Verified on a private build with a scratch scenario (copy of `tests/`, not in the repo):
  - The 4-piece rune set adds `allDmg` +0.25 and `regenMult` +0.25, and `manaRegen(false)` goes from 4 to 5.
  - Max mana rises by 80 (60 from the pieces + 20 from the 2-piece bonus).
  - Bolt `spellValue` scales by (all + 0.25) / all. The baseline `allDmg` with the iron staff is 1.05, so the ratio is 1.238, not 1.25: the sources add up, they do not multiply. g12's "ratio 1.25" only holds with `allDmg` = 1.
  - With 3 pieces the 4-piece bonus is gone.
  - A silver ring with a sapphire adds +50 mana and +0.05 `allDmg`, and the values survive `_collect` → `_apply`.
  - Shield, thorns and avatar cast while riding a horse.
  - g10 passes 155/155.
