# 10-audio.js — notes (extensions / assumptions; nothing in the contract was removed or renamed)

Contract §6 is implemented as written (`class AudioEngine`; top-level names: `AudioEngine` + `AUD_*` only).

## Things other modules should know

- **`init()` without a user gesture is a silent no-op that "arms" the engine.** Browsers refuse to start an
  AudioContext created outside a gesture and log a console warning, so `init()` only creates the context when
  `navigator.userActivation` reports an activation (or a gesture was seen). Calling it at page load (loop init) is
  therefore safe; the start click's `init()` creates the context. If `init()` was called too early, the first real
  gesture (pointerdown / mousedown / keydown / touchend) creates it. `init()` returns `true` once a context exists.
- For that the engine binds **passive, capturing window listeners** (`pointerdown`, `mousedown`, `keydown`,
  `touchend`) and `visibilitychange`. They read no gameplay input: they only create / resume the AudioContext, and a
  hidden tab suspends the audio clock (resumed when the tab is visible again).
- Consequence: after the first gesture the **ambience (surf / wind / drone) is already audible behind the start
  screen** (driven from `G.player.pos` at the spawn). Wildlife calls only happen once `G.state.started`.
- `play()` returns `true` if a voice was actually started (`false`: unknown name, muted, rate-limited, out of range,
  voice cap, context not running). `opts` may be `undefined`/`null`; `undefined` fields fall back to the defaults.
- Rate limit per name (30 ms … 2 s, e.g. `step` 90 ms, `horn` 1.2 s): repeated `horn` calls for multi-level-ups /
  level-up + taming in one frame collapse into one horn. Voice cap 24; signature sounds (`horn`, `levelup`,
  `skillup`, `rune`, `hurt`, `death`, `stomp`, `treefall`, `bearRoar`, `trumpet`, `torporDown`) may steal a voice from
  chatter (`step`, `hoof`, `swing`, …).
- **Range**: positional sounds fade out at 60 m as the contract says, except sounds that are meant to carry:
  `growl`/`torporDown` 72 m, `mammothStep`/`neigh` 78 m, `treefall` 90 m, `stomp`/`bearRoar` 96 m, `trumpet` 120 m,
  `howl`/`horn`/`levelup` 132 m. Distant sounds are duller and wetter (reverb), and panned left/right relative to
  `G.camera` (listener position = `G.player.pos`).
- `treefall` is timed to the world's falling animation: creak for ~1.4 s, crash when the trunk lands (+1.45 s).
- Master volume uses a perceptual curve (`gain = volume^1.6`); default `volume = 0.8`. `setVolume`, `setMuted`
  return the new value; `toggleMute()` returns the new muted state (contract).

## What `update(dt)` reads (all optional / guarded)

`G.player.pos`, `G.player.boat`, `G.player.swimming`, `G.player.torchLight.intensity` (a burning hand torch crackles
quietly), `G.world.getHeight` (40 samples every 0.2 s on 5 rings around the player; falls back to the distance from
the island centre vs `WORLD_RADIUS`), `G.world.springs` (ponds are not surf), `G.world.getBiome`,
`G.world.nightFactor`, `G.building.nearestFireDistance(pos)`, `G.camera.matrixWorld` (the surf is louder on the side
where the sea lies), `G.state.started`.

## Extensions

- Extra sound names (used by the ambience, also valid for `play()`): `farHowl`, `owl`, `raven`, `gull`.
  Ambient wildlife: owl / distant howl at night (every ~25–75 s, on land), raven or — near the coast — gulls by day
  (every ~50–140 s).
- `running` (getter: context exists and runs), `activeVoices` (getter), `available` (false if Web Audio is unusable),
  `ctx`, `stopAll()` (fades all one-shots), `renderOffline(name, {pitch, volume, seconds, sampleRate, pan, distance})`
  → `Promise<AudioBuffer|null>` (renders one sound through the full chain in an `OfflineAudioContext`; used by tests).
- Reverb is a ConvolverNode with a procedurally generated impulse response (fjord valley, RT60 ≈ 2.4 s) plus one
  damped feedback echo, instead of a pure feedback-delay network (sounds far less metallic, still asset-free).

## v2 – Kattegat (CONTRACT §19.4)

Three new one-shots, built exactly like the old ones (`AUD_SOUNDS.<name>` + `AUD_DEFS.<name>`; valid for `play()` and
`renderOffline()`, with or without `pos`). No API change, nothing renamed, no new top-level names besides the `AUD_`
constants `AUD_COIN`, `AUD_COIN_NOTES`, `AUD_ANVIL`.

| name | what you hear | length | gap | range | reverb | prio |
|---|---|---|---|---|---|---|
| `coin` | 3–4 bright clinks (free-disc partials at ≈ 2.6–3.5 kHz, each piece ±4 % off, the last rings out) over a faint pouch rustle | ≈ 0.45 s | 80 ms | 60 m | 0.04 | 1 |
| `anvil` | hard steel-on-steel strike + low thud of the block, inharmonic ring at ≈ 1.18 kHz with slow beating, one hammer rebound after ≈ 0.14 s | ring ≈ 0.8–1.0 s | 150 ms | 72 m | 0.22 | 1 |
| `chest` | iron clasp click, low slow lid creak (≈ 0.5 s, 380–660 Hz — an octave below `door`), soft thump + puff of dust | ≈ 0.85 s | 300 ms | 60 m | 0.12 | 1 |

- **Rate limits** as everywhere: a second `play('coin')` within 80 ms (e.g. buying several stacks in one frame) is
  dropped and returns `false` — that is intended, not an error. `anvil` 150 ms, `chest` 300 ms.
- **`anvil` with `pos`** (smith, world plays it only within 40 m): range is 72 m (`range` 1.2) so the strike is still
  faintly audible at the 40 m limit (gain ≈ 10 %), clear from ≈ 20 m, full next to the smithy. The ring's fundamental
  sits low enough to survive the distance low-pass; far strikes get duller and wetter like every positional sound.
- Mix levels were matched offline (`renderOffline` through the whole chain) against `mine`, `door`, `build`:
  `coin` is deliberately a little quieter (bright sounds read louder, and it fires on every trade).
- **Fire ambience and village fires**: no change was needed. `update()` only reads
  `G.building.nearestFireDistance(G.player.pos)`; the crackle fades in below 24 m (full below 1.5 m) and ignores
  `Infinity` / `NaN` / `undefined`. Once the building system counts `G.world.village.fires`, the tavern hearth and the
  braziers crackle automatically.
- No village ambience layer (murmur / creaking) was added — optional in the task, skipped to keep the mix clean.
- Deviation from §19.4: none. (The name list in §6 does not mention the three new names; they are listed in §19.4.)

## v4 – Elementare, Weltkarte, Schnellreise (CONTRACT §21.12)

Eight new one-shots, built like the old ones (`AUD_SOUNDS.<name>` + `AUD_DEFS.<name>`; valid for `play()` with or
without `pos`, and for `renderOffline()`). No API change, nothing renamed. New top-level names (all `AUD_`):
`AUD_SUMMON_NOTES` (D-minor rune chord), `AUD_RITUAL_BELLS`, `AUD_CHANT_FORM`.

| name | what you hear | length | gap | range | reverb | prio | vol |
|---|---|---|---|---|---|---|---|
| `summon` | low war horn (D, short hold) swelling up + staggered D-minor rune chord + chime glints + pink "flame column" whoosh 180→1900→420 Hz + sub thump + ember crackles | ≈ 2.1 s | 0.5 s | 96 m (1.6) | 0.55 | 2 | 0.85 |
| `dismiss` | reverse-swelling chord gliding down ~1.5 octaves (tremolo shimmer), noise rushing inwards 6.5 k→0.7 kHz, soft implosion pop | ≈ 1.05 s | 0.3 s | 72 m (1.2) | 0.45 | 2 | 0.75 |
| `ritual` | deep saw drone (A 55 Hz + fifth, beating, sub) through an opening low-pass, two chanting male voices A–C–A ("ooo → aah → ooo"), three deep bell strokes, rune glints, rising breath | ≈ 3.5 s | 1.0 s | 96 m (1.6) | 0.6 | 2 | 0.8 |
| `thunder` | broadband crack + 7 branching snaps, concussion sine 95→30 Hz, long rolling brown-noise rumble (two LFOs) with an echo roll + sub | ≈ 3 s | 0.35 s | 150 m (2.5) | 0.5 | 2 | 0.95 |
| `frost` | glassy chime (G6 + D7 glint), rising icy whistle, 6 crisp crystal cracks, cold breath, small bite thump | ≈ 0.6 s | 0.15 s | 60 m | 0.3 | 1 | 0.6 |
| `flame` | soft pink fire whoosh 260→1100→380 Hz, low roar puff, 3 embers | ≈ 0.55 s | 0.25 s | 60 m | 0.05 | 0 | 0.6 |
| `parchment` | dry swish of the sheet + 7 paper crinkles + soft flap at 0.3 s | ≈ 0.4 s | 0.12 s | 60 m | 0 | 1 | 0.8 |
| `travel` | rising pink whoosh 160→3200 Hz with highpass air, sine/triangle fifth sweeping 110/165→440/660 Hz, chime at the top | ≈ 1.5 s | 0.5 s | 60 m | 0.35 | 2 | 0.7 |

- Mix checked offline (`renderOffline` through the full chain; RMS dB): horn −15, ritual −17.6, summon −18, thunder −19.7,
  stomp −21.6, rune −22, travel −25, dismiss −28.5, door −31, mine −33, parchment −35, frost −36, flame −39 (deliberately
  quiet: combat plays it repeatedly while the fire horse trails embers). No NaN, peaks ≤ 0.71.
- `travel` and `dismiss` got prio 2 (player-triggered feedback should never be dropped at the voice cap); `flame` is
  prio 0 (chatter, may be stolen). The contract fixed prio only for summon/ritual/thunder.
- Rate limits are intentional: `ritual` twice within 1 s, `summon` within 0.5 s etc. return `false`.
- `ritual` and `summon` are played together by `performRitual` (21.6.2): they are separate names, both start; the summon
  horn sits under the chant.
- Silent-safe: without Web Audio (`window.AudioContext` missing) `init()` returns `false`, `available = false`, and every
  `play()` of the new names returns `false` without throwing or logging (verified with tools/harness.cjs).
- Deviation from §21.12: none.

## v5 – Runenmagie (CONTRACT §22.17)

Sixteen new one-shots, built like every other sound (`AUD_SOUNDS.<name>` + `AUD_DEFS.<name>`; valid for `play()` with or
without `pos`, and for `renderOffline()`). No API change, nothing renamed. New top-level names (all `AUD_`): `AUD_GLASS`,
`AUD_ICE_NOTES`, `AUD_SHIELD_NOTES`, `AUD_HEAL_NOTES`, `AUD_CHOIR_NOTES`, `AUD_CHOIR_FORM`, `AUD_CAW_FORM`, `AUD_SPIRIT_NOTES`,
`AUD_PORTAL_NOTES` (constant tables, never allocated per play) and the helper `AUD_noiseSrc(v, kind, t, dur, dest)` (raw looping
noise without an envelope, for the steady 5 s blizzard bed). Per play only the usual Web Audio nodes of one voice are created
(the existing pattern); no arrays/objects are built inside the sound functions.

| name | what you hear | length | gap | range | reverb | prio | vol |
|---|---|---|---|---|---|---|---|
| `spell_bolt` | snap + highpass crack, saw/square arc chopped by a 63 Hz square AM through a band-pass falling 3.8→0.9 kHz, zap 2.6→0.7 kHz, 5 sparks, small thump | ≈ 0.35 s | 0.08 s | 72 m (1.2) | 0.2 | 1 | 2.2 |
| `spell_chain` | four zaps 65 ms apart (≈ the 0.06 s jump sequencing), each a little higher and quieter, AM sizzle tail + sparks | ≈ 0.65 s | 0.2 s | 72 m (1.2) | 0.25 | 1 | 2.2 |
| `spell_nova` | crack, boom 110→32 Hz + sub, brown blast, pink "ring" rushing outwards 0.4→3.5 kHz, AM electric crackle, falling saw zap, 8 sparks | ≈ 1.1 s | 0.3 s | 96 m (1.6) | 0.4 | 2 | 0.9 |
| `spell_storm` | gusting pink wind rising 300→1400 Hz + whistle, brown rumble rolling in (two LFOs), 42 Hz pressure, three distant snaps in the cloud | ≈ 3 s | 1.0 s | 120 m (2.0) | 0.6 | 2 | 0.85 |
| `spell_lance` | icy whoosh (band-pass 1.8→7→3.5 kHz), airy hiss, glassy whistle 3.1→4.7 kHz, glint, 3 crystal ticks, release push | ≈ 0.4 s | 0.1 s | 60 m | 0.15 | 1 | 1.6 |
| `ice_hit` | impact crack, glass-plate ring on one of C7/D7/E7/G7 + a fifth glint, 4 splinters, small thump | ≈ 0.55 s | 0.1 s | 60 m | 0.2 | 1 | 0.8 |
| `spell_shield` | G–D open-fifth chord gliding up into tune with fast tremolo shimmer, 8 glints, ice crystallising ticks, frosty air, low 196 Hz ward hum | ≈ 1.3 s | 0.3 s | 60 m | 0.4 | 1 | 0.6 |
| `shield_break` | snap + highpass shatter, falling band-pass spray, thump, 14 glass shards raining down over 0.6 s | ≈ 0.9 s | 0.2 s | 72 m (1.2) | 0.35 | 2 | 1.15 |
| `spell_blizzard` | 5 s howling wind: two resonant pink-noise howls with slowly wandering centre (±30 %), gusting low-passed body, blown snow hiss, 16 ice pellets | ≈ 5 s | 1.0 s | 96 m (1.6) | 0.45 | 1 | 0.65 |
| `spell_avatar` | deep ice crack (branching), glacier thump + groan, grinding creak, then a 4-voice D-minor "aah" choir swelling with vibrato, glints, cold breath | ≈ 2.8 s | 1.0 s | 96 m (1.6) | 0.6 | 2 | 0.85 |
| `spell_heal` | rising harp run D–F#–A–d–f#–a–d' (triangle plucks + octave, pluck noise), shimmer, soft D/A pad | ≈ 1.5 s | 0.3 s | 60 m | 0.45 | 1 | 0.65 |
| `spell_thorns` | low living-wood creak (stick-slip saw through moving band-pass), leaf rustle bed + 10 rustles, 3 thorns snapping out, growth swell | ≈ 1.1 s | 0.3 s | 60 m | 0.2 | 1 | 0.7 |
| `spell_wolves` | two wolf howls (second a minor third up, +0.35 s) over a tremolo spirit shimmer (D–A–d), ghost breath | ≈ 3.2 s | 1.0 s | 120 m (2.0) | 0.6 | 2 | 0.22 |
| `spell_ravens` | 5 rough caws (formant voice, AM 61–81 Hz), 9 wing beats, Valkyrie shimmer, chime | ≈ 2.2 s | 1.0 s | 84 m (1.4) | 0.45 | 2 | 0.6 |
| `superconduct` | snap + crack + 5 branching zaps, AM buzzing arc, concussion thump, glass burst (highpass spray + 10 shards), G6 chime | ≈ 1.1 s | 0.15 s | 96 m (1.6) | 0.45 | 2 | 1.25 |
| `portal_hum` | low pulsing saw drone (G1 49 Hz, beating, fifth, sub) through an opening/closing low-pass, 3.3 Hz pulse, faint violet overtones, air drawn through the ring | ≈ 2.6 s | 1.0 s | 60 m | 0.4 | 0 | 0.2 |

- Prio/gap/range values the contract fixed are used as written (`spell_bolt` gap 0.08, `ice_hit` gap 0.1, prio 2 for
  `spell_nova`, `spell_storm`, `spell_avatar`, `superconduct`, prio 0 for `portal_hum`). Open values chosen: the other ultimates
  and summons (`spell_wolves`, `spell_ravens`) and `shield_break` prio 2 (feedback that must not be dropped at the voice cap); all
  other spells prio 1. `spell_lance` gap 0.1 s is below the avatar lance spacing (≥ 0.2 s), so every avatar lance sounds.
- Rate limits are intentional: a replay inside a sound's gap returns `false` (e.g. two `spell_storm` within 1 s).
  The storm's per-strike `thunder` (§22.4, ≥ 0.3 s apart) uses the existing `thunder` (gap 0.35 s).
- Mix checked offline (`renderOffline` through the full chain; loudest 100 ms window, dB): horn −8.7, thunder −10.7,
  avatar −11.3, storm −11.6, nova −12.2, superconduct −14.1, wolves −15.2, ravens −17.4, shield_break −18.1, heal −18.6,
  hit −18.7, thorns −19.3, shield −19.9, blizzard −21.2, bolt −21.6, chain −23.2, lance −23.4, ice_hit −23.4, portal_hum −23.3,
  frost −24.3. The frequent spells (bolt, lance, ice_hit) sit at the level of `hit`/`mine`/`frost`; peaks ≤ 0.78, no NaN.
- Verified in the built game (tools/smoke.cjs --eval): all 16 names start with and without `pos`, far `pos` (> range) returns
  false, voices are released afterwards, no console errors/warnings. Silent-safe: without `window.AudioContext` `init()` returns
  false and every `play()` of the new names returns false without throwing or logging (tools/harness.cjs).
- Deviation from §22.17: none.

## v6 – Ausrüstung, Bergbau, Reittiere & Bestien (CONTRACT §23.19)

All §23.19 names exist, built like every other sound (`AUD_SOUNDS.<name>` + `AUD_DEFS.<name>`; valid for `play()` with or
without `pos`, and for `renderOffline()`). No API change, nothing renamed. New top-level names (all `AUD_`): constant tables
`AUD_UPGRADE_NOTES`, `AUD_ELK_FORM`, `AUD_GRUNT_FORM`, `AUD_SABRE_FORM`, `AUD_PANTHER_FORM`, `AUD_GRIFFIN_FORM`, `AUD_TROLL_FORM`,
`AUD_RUNE_ORE_NOTES`, `AUD_EQUIP_ALIAS`, helpers `AUD_strike(v, t, p, f, ring, dur, ratios, grit)` (pick strike with a vein's own
ring) and `AUD_jingle(v, t, p, n, spread, gain)` (chain links). No arrays/objects are built inside the sound functions.

### Contract names (§23.19)

| name | what you hear | length | gap | range | reverb | prio | vol |
|---|---|---|---|---|---|---|---|
| `drop` | soft sack thud (sine 118→52 Hz + brown puff), leather folds, 3 muffled contents settling | ≈ 0.3 s | 0.12 s | 60 m | 0.05 | 1 | 0.8 |
| `gem` | crystal clink (glass-plate ring ≈ 2.5 kHz + fifth glint), one bounce, 4 glitter glints, sparkle | ≈ 0.7 s | **0.1 s** | 60 m | 0.3 | 1 | 0.6 |
| `upgrade` | anvil ring (lighter than `anvil`, slow beating), rising D-major chime run, soft major pad, glow sweep 1.5→8 kHz | ≈ 1.6 s | 0.3 s | 60 m | 0.4 | **2** | 0.7 |
| `command` | two-note finger whistle (≈ 1.63→1.85 kHz, break, up a fourth), vibrato, breath | ≈ 0.45 s | **0.3 s** | 60 m | 0.25 | 1 | 0.3 |
| `leap` | push-off thump, claws scraping, pounce whoosh 320→1700→450 Hz, short exhaled snarl | ≈ 0.55 s | 0.25 s | 60 m | 0.08 | 1 | 0.9 |
| `charge` | fluttering snort, then 8 heavy hoof strikes accelerating + swelling ground rumble | ≈ 1.1 s | 0.5 s | 78 m (1.3) | 0.12 | 1 | 0.85 |
| `glide` | wind rush over wings: pink body (wandering band-pass), feather whistle, 17–21 Hz flutter, low gust; 0.32 s fade-in / 0.45 s fade-out so the 1 s repeats overlap seamlessly | 1.35 s | **1.0 s** | 60 m | 0.1 | 1 | 0.6 |
| `smash` | crack, boom 72→22 Hz + triangle, brown rumble, grinding, 10 rock chunks clattering | ≈ 1.3 s | 0.4 s | 96 m (1.6) | 0.4 | **2** | 1.0 |
| `elk` | bugle: throaty rise (formant voice 120→260 Hz) into a long whistle 420→≈1 kHz→760 Hz with vibrato, 3 chuckle grunts | ≈ 2 s | 0.6 s | 96 m (1.6) | 0.45 | 1 | 0.6 |
| `sabre` | big-cat roar: gruff onset, "aa→orrh" formant glide, hard-clipped rough throat (AM 33 Hz), chest sub | ≈ 1.3 s | 0.45 s | 90 m (1.5) | 0.3 | 1 | 0.8 |
| `panther` | snarl: hiss, rattling growl (AM 47 Hz, bright formants), breath rasp, spit | ≈ 0.8 s | 0.3 s | 60 m | 0.12 | 1 | 0.75 |
| `griffin` | eagle screech (two keening cries ≈ 1.5→2.1 kHz with raptor quaver + rasp) over a low leonine rumble | ≈ 1.1 s | 0.5 s | 120 m (2.0) | 0.5 | 1 | 0.5 |
| `troll` | deep growl 52→66→44 Hz, hard-clipped, sub 26 Hz, grinding brown rumble, trickling pebbles | ≈ 1.7 s | 0.5 s | 96 m (1.6) | 0.4 | 1 | 0.85 |
| `trollStep` | heavy stone foot: sine 70→30 Hz, brown thud, gravel crunch | ≈ 0.4 s | 0.18 s | 78 m (1.3) | 0.12 | 0 | 0.75 |

Iceboar uses `boar` at pitch 0.75 (contract; rendered clean, no new name). Fixed values of §23.19 are used as written (gem gap
0.1, upgrade/smash prio 2, command gap 0.3, glide gap 1.0, everything else prio 1); open values chosen: `trollStep` prio 0
(chatter like `step`/`hoof`/`mammothStep`); ranges of the voices carry like the existing big animals.

### Optional extra names (the orchestrator's task list; harmless if nobody calls them — callers may opt in)

| name | use | caller idiom |
|---|---|---|
| `mine_copper`, `mine_tin`, `mine_silver`, `mine_rune` | per-vein pick strike instead of the generic `mine` (copper warm, tin dull + crackling "tin cry", silver bright long ring, rune crystalline + faint fifth hum) | 20-world `damageNode`: `A.play(type.startsWith('ore_') ? 'mine_' + type.slice(4) : 'mine', o)` |
| `smelt` | furnace: bellows whoomp, crackles, molten hiss, ingot clink (≈ 1.3 s, gap 0.25) | 80-crafting / 90-ui on a furnace craft (instead of `craft`) |
| `socket` | gem set into metal: prong clicks + glass chime (≈ 0.9 s, gap 0.15) | 80-crafting `socketGem` success (with or instead of `upgrade`) |
| `equip_<gearTier>` — `equip_leather`, `equip_fur`, `equip_wood`, `equip_bronze`, `equip_iron`, `equip_steel`, `equip_rune`, `equip_legend` (+ base names `equip_mail`, `equip_plate`) | equip per armour class: leather rustle + buckle · wooden shield knock · chain/scale jingle · heavy plate clank · mithril clank + rune shimmer | 40-player `equipFromInventory`: `A.play('equip_' + (ITEMS[id].gearTier || 'leather'))` (aliases: fur→leather, bronze/iron→mail, steel→plate, legend→rune; each alias has its own rate limit) |
| `bag_open` | drawstring + sack opening (≈ 0.4 s) | 90-ui `openBag` |
| `tick` | tiny bone click for a hotbar wheel step (gap 0.03, prio 0, quiet) | 40-player wheel hotbar step |

`play()` returns false for unknown names, but also on rate limit / range — a fallback chain `play(a) || play(b)` can therefore
double up when `a` is merely rate-limited; prefer the explicit `startsWith` idiom above.

### Mix / verification
- Offline (`renderOffline` through the full chain; loudest 100 ms window, dB): smash −10.6 (stomp −10), troll −12.1, sabre −12.4,
  elk −13.2, griffin −13.5 (neigh −14.1, bearRoar −11.2), trollStep −15 (mammothStep −13.9), charge −16.8, smelt −18.7, drop −19.3,
  mine_silver −19.5, socket −19.9, panther −19.9, command −20, upgrade −20.3 (mine −20.4, anvil −19.4), mine_rune −20.7,
  mine_copper −21.3, leap −21.9, glide −22.6, equip_plate −23.2, gem −23.3, mine_tin −24.2, equip_wood −24.6, equip_rune −25.3,
  equip_mail −25.9, equip_leather −26.3 (pickup −26.3), bag_open −27.1, tick −33. Peaks ≤ 0.68, no NaN (also at pitch 0.75–1.25).
- Live (harness, running AudioContext, stub `G.player`): every new name starts with `pos`, a replay inside its gap returns false,
  a `pos` beyond `60 m × range` returns false, voices are released afterwards (22 → 1), voice stealing works with 30+ starts/s.
- Silent-safe: without `window.AudioContext` `init()` returns false, `available = false`, every `play()` of the new names returns
  false without throwing or logging (tools/harness.cjs, no console output).
- Deviation from §23.19: none.
