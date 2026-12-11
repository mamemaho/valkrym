// VALKRYM — 40-player.js
// PlayerController: third-person character (movement, jump, dodge roll, swimming, riding, rowing), survival stats,
// hotbar / held item use, interaction scan, hand torch light and the third-person / cinematic camera.
// TAG for private top-level helpers: PLY_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tuning
// ─────────────────────────────────────────────────────────────────────────────────────────────
const PLY_TAU = Math.PI * 2;
const PLY_RADIUS = 0.4;                 // collision radius (m)
const PLY_WALK = 4.2;                   // m/s
const PLY_SPRINT = 7.0;
const PLY_BLOCK_SPEED = 2.3;            // shield raised
const PLY_SWIM = 2.5;
const PLY_SWIM_FAST = 3.6;
const PLY_GRAVITY = 22;                 // m/s²
const PLY_JUMP_V = 7.4;                 // → apex ≈ 1.25 m
const PLY_JUMP_COST = 6;
const PLY_ROLL_TIME = 0.55;             // s
const PLY_ROLL_DIST = 6;                // m
const PLY_ROLL_V0 = PLY_ROLL_DIST / (PLY_ROLL_TIME * (1 - 0.55 / 3));   // start speed of the roll's speed curve
const PLY_ROLL_IFRAMES = 0.42;          // s of invulnerability
const PLY_ROLL_COST = 22;
const PLY_SPRINT_DRAIN = 9;             // stamina / s
const PLY_SWIM_DEPTH = 1.38;            // the group origin floats this far below the surface (see models notes)
const PLY_SLOPE_SOFT = 0.75;            // gradient at which climbing starts to slow down (≈ 37°)
const PLY_SLOPE_LIMIT = 1.2;            // gradient that cannot be climbed any more; steeper ground slides (≈ 50°)
const PLY_WORLD_LIMIT = WORLD_SIZE / 2 - 12;
const PLY_REACH = 3.2;                  // max interaction distance (m)
const PLY_HAND = 0.5;                   // a target this close keeps [E] wherever the camera points (m)
const PLY_LOOKS = [0.8, 1.6];           // view samples of the interaction scan: points this far ahead along the camera heading (m)
const PLY_LOOK_TOL = 0.15;              // "faced": a view sample lies on the target or this close to it (m)
const PLY_HUNGER_RATE = 100 / 840;      // 100 → 0 in 14 min
const PLY_THIRST_RATE = 100 / 600;      // 100 → 0 in 10 min

const PLY_SENS = 0.0023;                // rad per mouse pixel
const PLY_PITCH_MIN = -0.7;
const PLY_PITCH_MAX = 1.3;
const PLY_CAM_DIST = 4.5;               // on foot
const PLY_CAM_MIN = 1.3;                // shortest arm in front of rising terrain
const PLY_CAM_NEAR = 0.2;               // shortest arm in front of walls / roofs / boulders (the viking is hidden then)
const PLY_CAM_PAD = 0.3;                // clearance the lens keeps from solid surfaces (near plane = 0.25 m)
const PLY_CAM_HIDE = 0.9;               // below this arm length the viking would fill the screen → not drawn
const PLY_CAM_LENS_W = 0.32;            // half width / half height of the lens box that has to stay clear of the static world
const PLY_CAM_LENS_H = 0.2;             // blockers (a little more than the near plane at the widest FOV)
const PLY_CAM_HOLD = 0.3;               // s the arm stays in after a village wall let go of it (no pumping at wall edges)
const PLY_CAM_BOAT = 10;
// spring-arm length (v6: + the five rideable beasts of §23.7; the troll is not rideable)
const PLY_CAM_MOUNT = { horse: 7, bear: 8, mammoth: 13, wolf: 6.2, elk: 8, sabretooth: 6.6, panther: 6.2, griffin: 8, iceboar: 6.8 };
// pivot height above the rider's hips (mammoth: low, so the animal itself is framed above the hotbar and not hidden behind it)
const PLY_CAM_MOUNT_H = { horse: 1.05, bear: 1.15, mammoth: 0.4, wolf: 1.0, elk: 1.1, sabretooth: 1.0, panther: 1.0, griffin: 1.1, iceboar: 1.0 };
const PLY_SENS_MIN = 0.3;               // v4: range of G.input.sensitivity (mouse look multiplier)
const PLY_SENS_MAX = 2.5;
const PLY_TRAVEL_RINGS = [0, 0.75, 1.5, 2.25, 3, 4, 5, 6, 7, 8];   // v4: ring radii of the fast-travel free-spot search (≤ 8 m)
const PLY_TRAVEL_WADE = 0.6;            // v4 fix round: a ridden animal deeper than this in water blocks fast travel
const PLY_NO_HIT = { noHit: true };     // v4 fix round: applyDamage option of the fall damage (not a fight)
const PLY_TRAVEL_SAFE = 8;              // v4: seconds after the last hit before travelling is allowed (fallback without inCombat)
const PLY_INTRO_BLEND = 2.0;            // s: cinematic camera → gameplay camera after the start click

const PLY_TORCH_INTENSITY = 46;
const PLY_TORCH_BACK = 0.65;            // the torch light is offset this far from the flame towards the camera (m)

// v6 (§23.9): equipment slots (= GEAR.SLOTS; kept here so the constructor never depends on core's load state),
// hotbar wheel rate limit (like 70-building's piece cycling)
const PLY_SLOTS = ['head', 'body', 'legs', 'feet', 'cloak', 'shield', 'talisman'];
const PLY_WHEEL_CD = 0.06;              // s between two hotbar steps of a brisk flick (the first PLY_WHEEL_BURST steps of a gesture)
const PLY_WHEEL_CD_STREAM = 0.25;       // … after that (free-spinning wheel): slow steps, no backlog
const PLY_WHEEL_BURST = 3;              // fast steps per gesture (a gesture ends after PLY_WHEEL_GESTURE s without wheel input)
const PLY_WHEEL_GESTURE = 0.15;
const PLY_CTRL_TAP = 0.45;              // s: Ctrl released within this rolls (a longer hold is no tap)
const PLY_DROP_FRONT = 0.9;             // dropItem: bag this far in front of the player (m) …
const PLY_DROP_FLANK = 0.6;             // … or this far beside the ridden animal's flank

const PLY_DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8'];
// dismount candidates, relative to the mount's facing: left, right, back-left, back-right, behind, front-left, front-right, front
const PLY_SIDE_ANGLES = [1.5708, -1.5708, 2.3562, -2.3562, 3.1416, 0.7854, -0.7854, 0];

// scratch objects (never hold on to them across calls)
const PLY_v1 = new THREE.Vector3();
const PLY_v2 = new THREE.Vector3();
const PLY_q1 = new THREE.Quaternion();
const PLY_sfxOpt = { volume: 1, pitch: 1, pos: null };

// v6: equip sound per ITEMS[id].gearTier (10-audio names; built once, no string concat per equip)
const PLY_EQUIP_SND = { leather: 'equip_leather', fur: 'equip_fur', wood: 'equip_wood', bronze: 'equip_bronze', iron: 'equip_iron', steel: 'equip_steel', rune: 'equip_rune', legend: 'equip_legend' };

function PLY_sfx(name, volume = 1, pitch = 1) {
  const a = G.audio;
  if (!a || typeof a.play !== 'function') return;
  PLY_sfxOpt.volume = volume; PLY_sfxOpt.pitch = pitch; PLY_sfxOpt.pos = null;
  a.play(name, PLY_sfxOpt);
}

function PLY_notify(text, kind) {
  const u = G.ui;
  if (u && typeof u.notify === 'function') u.notify(text, kind || 'info');
}

function PLY_num(v, def) { return typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity ? v : def; }

// Height differences `mid` (at half the sampling distance) and `end` (at the full one) belong to a ledge, not to a slope.
function PLY_isStep(mid, end) {
  const m = mid - end * 0.5;
  return m > 0.2 || m < -0.2;
}

function PLY_wrapAngle(a) {
  if (a > Math.PI || a < -Math.PI) {
    a = (a + Math.PI) % PLY_TAU;
    if (a < 0) a += PLY_TAU;
    a -= Math.PI;
  }
  return a;
}

// v6: GEAR is core's (same module scope); every use is guarded so a partial build / harness without it keeps v5 behaviour
function PLY_hasGear() { return typeof GEAR !== 'undefined' && !!GEAR && typeof GEAR.slotOf === 'function'; }

// equipment slot of an item id (GEAR.slotOf; v5 rule body / head / shield as fallback)
function PLY_slotOf(id) {
  if (typeof id !== 'string' || !ITEMS[id]) return null;
  if (PLY_hasGear()) return GEAR.slotOf(id);
  const it = ITEMS[id];
  if (it.type === 'shield') return 'shield';
  return it.type === 'armor' && (it.slot === 'body' || it.slot === 'head') ? it.slot : null;
}

// validated instance data (GEAR.cleanInst) written into `out` ({ up, gem }), in place
function PLY_cleanInto(out, id, up, gem) {
  let u = 0, g = null;
  if (id && PLY_hasGear() && typeof GEAR.cleanInst === 'function') {
    const c = GEAR.cleanInst(id, up, gem);
    if (c) { u = c.up | 0; g = typeof c.gem === 'string' ? c.gem : null; }
  }
  out.up = u; out.gem = g;
  return out;
}

// a stone / ore node (boulder proxy for the camera): GEAR.mineNode, v5 rule as fallback
function PLY_isRockNode(type) {
  if (typeof GEAR !== 'undefined' && GEAR && typeof GEAR.mineNode === 'function') return !!GEAR.mineNode(type);
  return type === 'rock' || type === 'iron';
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// PlayerController
// ─────────────────────────────────────────────────────────────────────────────────────────────
class PlayerController {
  constructor() {
    // ── contract fields ──────────────────────────────────────────────────────────────────────
    this.pos = new THREE.Vector3();       // replaced by model.group.position in init()
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI;                   // facing north (towards the island)
    this.camYaw = Math.PI;
    this.camPitch = 0.24;
    this.camDist = PLY_CAM_DIST;
    this.attr = { maxHp: 100, maxStamina: 100, melee: 1.0, carry: 120 };
    this.hp = 100;
    this.stamina = 100;
    this.hunger = 85;
    this.thirst = 80;
    // v6 (§23.9): 7 slots (item ids | null; the chest keeps its key `body`) + per-slot instance data, mutated in place
    this.equip = { head: null, body: null, legs: null, feet: null, cloak: null, shield: null, talisman: null };
    this.equipMeta = {};
    for (let i = 0; i < PLY_SLOTS.length; i++) this.equipMeta[PLY_SLOTS[i]] = { up: 0, gem: null };
    // v6: cached GEAR.compute() result of the worn loadout + held weapon gem (one object, recomputed on change only)
    this.gear = { sets: {}, bonuses: [] };
    if (PLY_hasGear() && Array.isArray(GEAR.STAT_KEYS)) for (let i = 0; i < GEAR.STAT_KEYS.length; i++) this.gear[GEAR.STAT_KEYS[i]] = 0;
    else { this.gear.armor = 0; this.gear.block = 0; this.gear.speed = 0; this.gear.staminaRegen = 0; this.gear.cold = 0; this.gear.hpRegen = 0; }
    if (PLY_hasGear() && typeof GEAR.compute === 'function') {
      try { GEAR.compute(this.equip, this.equipMeta, null, this.gear); } catch (e) { /* keep the zeros */ }
    }
    this.hotbarIndex = 0;
    this.ammoType = 'arrow';
    this.mount = null;
    this.boat = null;
    this.blocking = false;
    this.invulnerable = false;
    this.dead = false;
    this.cold = false;
    this.onGround = true;
    this.swimming = false;
    this.spawn = null;
    this.model = null;
    this.torchLight = null;
    this.interactTarget = null;
    // v5 (§22.11): mana is stored and clamped here; regen and every formula (max, costs) belong to G.magic
    this.mana = 100;

    // ── extra read-only state (HUD / other systems may read it) ──────────────────────────────
    this.sprinting = false;
    this.rolling = false;
    this.sliding = false;
    this.aiming = false;
    this.exhausted = false;               // stamina ran dry: no sprint / roll until it recovered a bit
    this.overweight = false;
    this.freezing = false;                // cold + tundra night: losing hp
    this.drowning = false;
    this.speed = 0;                       // horizontal speed (m/s)
    this.weight = 0;                      // cached G.inv.weight()
    this.zoom = 1;                        // camera distance factor (mouse wheel outside build mode)

    // ── private ──────────────────────────────────────────────────────────────────────────────
    this._time = 0;
    this._wx = 0; this._wz = 0; this._wl = 0;         // camera-relative wish direction (unit) and its length (0|1)
    this._ground = 0;                                  // ground height under the player
    this._floorHit = false;                            // standing on a building floor (no slope logic)
    this._slope = 0; this._slopeX = 0; this._slopeZ = 1;   // gradient magnitude + unit uphill direction
    this._coyote = 0;
    this._jumpBuf = 0;
    this._rollBuf = 0;
    this._rollT = 0; this._rollX = 0; this._rollZ = 1; this._rollCd = 0;
    this._iframes = 0;
    this._spawnProt = 0;
    this._stamDelay = 0;
    this._sinceHurt = 99;
    this._sinceHit = 99;                               // v4 fix round: only hits (creatures, projectiles, plain applyDamage) — the combat timer
    this._useCd = 0;
    this._useFails = 0;                                // refusals that cannot resolve themselves while LMB is held (no ammo)
    this._tiredTold = false;                           // the "too exhausted" hint was shown for the current press
    this._eatCd = 0;
    this._faceCam = 0;
    this._faceAim = 0;                                 // v5: bow stance after an attack (a spell cast turns the body, it does not draw the bow)
    this._manaFill = false;                            // v5: fill mana to maxMana() at the next update (old save without mana / respawn)
    this._plunge = 0;
    this._stepPh = 0; this._stepAlt = false; this._swimPh = 0;
    this._xpAcc = 0; this._xpTimer = 0;
    this._loadMult = 1;
    this._weightDirty = true;
    this._coldTimer = 0;
    this._coldNoteCd = 0;
    this._warnHunger = 0; this._warnThirst = 0; this._warnCold = 0; this._warnDrown = 0;
    this._lowHunger = false; this._lowThirst = false;
    this._rideSpeed = 0;
    this._pendingMount = null; this._pendingBoat = null;
    this._tSpot = { x: 0, y: 0, z: 0 };                // v4: result of the fast-travel spot search (reused)
    // v6: gear cache bookkeeping, cold factor, hotbar wheel
    this._gearDirty = true;
    this._gearSig = null;                              // signature of the last computed loadout (7 × id/up/gem + held id/up/gem)
    this._coldK = 0;                                   // 0..1: how cold the player is (1 − cold protection; 0 = warm)
    this._wheelCd = 0;                                 // s until the next hotbar step by wheel is accepted
    this._wheelGap = 1;                                // s since the last frame with plain wheel input
    this._wheelPend = 0;                               // v6 final fix: notches waiting for the cooldown (−2..2)
    this._wheelBurst = 0;                              // steps taken in the current wheel gesture
    this._ctrlHold = -1;                               // s Ctrl has been held (−1 = not held); the roll fires on a tap's release

    // equipment currently shown on the model
    this._eqDirty = true;
    this._eqState = { hand: null, head: null, body: null, legs: null, feet: null, cloak: null, shield: null, talisman: null,
      up: { head: 0, body: 0, legs: 0, feet: 0, cloak: 0, shield: 0, talisman: 0 } };
    this._eqInit = false;
    this._eqStaff = null;                              // v5: rune staff id shown on the back (model.setStaff)
    this._eqStaffInit = false;

    // interaction
    this._it = { label: '', action: null, dist: 0 };
    this._promptLabel = null;
    this._promptTimer = 0;

    // model animation state (reused)
    this._anim = { speed: 0, sprinting: false, grounded: true, blocking: false, swimming: false, dead: false,
      riding: null, rowing: false, rowSpeed: 0, rowPhase: undefined, rowAmp: undefined };

    // torch
    this._torchK = 0;

    // camera
    this._piv = new THREE.Vector3();
    this._pivH = 1.72;
    this._side = 0.5;
    this._sideFree = 0.5;                              // shoulder offset that is free of walls / boulders
    this._camNodes = [];                               // scratch list for node queries along the camera arm
    this._camWorldHit = false;                         // the last _camBlock() / _camLens() was limited by G.world.raycastStatic
    this._camHold = 0;                                 // > 0: a village wall pinned the arm a moment ago → do not ease out yet
    this._camPos = new THREE.Vector3(0, 5, 10);
    this._armO = new THREE.Vector3();                  // camera arm of the last frame without structures: pivot, …
    this._armD = new THREE.Vector3(0, 0, 1);           // … unit direction towards the lens, …
    this._armLen = 0;                                  // … length (see cameraArm)
    this._aimDir = new THREE.Vector3(0, 0, -1);
    this._camSnap = true;
    this._camDip = 0;
    this._trauma = 0;
    this._fov = 62; this._baseFov = 62;
    this._cineT = 0;
    this._wasStarted = false;
    this._introK = 0;
    this._introPos = new THREE.Vector3();
    this._introQuat = new THREE.Quaternion();
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // init
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  init() {
    if (this.model) return;
    const w = G.world;
    this.model = Models.createViking();
    const grp = this.model.group;
    grp.name = 'player';
    const sp = w.spawnPoint;
    const h0 = w.getHeight(sp.x, sp.z);                           // (the building system is not initialised yet)
    grp.position.set(sp.x, h0 === h0 ? h0 : sp.y, sp.z);
    grp.rotation.y = this.yaw;
    this.pos = grp.position;
    this._ground = this.pos.y;
    G.scene.add(grp);

    // the one and only player light: the hand torch (off = intensity 0, never removed)
    this.torchLight = new THREE.PointLight(0xff9a44, 0, 26, 1.5);
    this.torchLight.castShadow = false;
    this.torchLight.position.copy(this.pos);
    this.torchLight.position.y += 1.6;
    G.scene.add(this.torchLight);

    // starter kit: a handful of berries — every tool has to be crafted from what the beach offers
    if (G.inv.isEmpty()) G.inv.add('berries', 6);

    G.events.on('invChanged', (inv) => { if (!inv || inv === G.inv) { this._eqDirty = true; this._weightDirty = true; this._gearDirty = true; } });
    G.events.on('equipChanged', () => { this._eqDirty = true; this._gearDirty = true; });
    G.events.on('hotbarChanged', () => { this._eqDirty = true; this._gearDirty = true; });
    // v6: the carry limit may change with the gear (bronze set) → re-evaluate the load
    G.events.on('gearChanged', () => { this._weightDirty = true; });
    G.events.on('loaded', () => this._afterLoad());
    // v5: the rune staff on the back follows G.magic.staff; a respawn refills the mana
    G.events.on('staffChanged', () => { this._eqDirty = true; });
    G.events.on('playerRespawned', () => { this._fillMana(); });

    this.refreshModelEquipment();
    this.model.update(0, this._anim);

    const cam = G.camera;
    if (cam) {
      this._baseFov = PLY_num(cam.fov, 62);
      this._fov = this._baseFov;
    }
    this._piv.set(this.pos.x, this.pos.y + this._pivH, this.pos.z);
    this._cinematic(0);
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // update
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  update(dt) {
    if (!this.model) return;
    if (!(dt > 0)) dt = 0;
    else if (dt > 0.05) dt = 0.05;
    this._time += dt;
    if (this._time > 36000) this._time -= 36000;
    this._clampMana();
    if (this._gearDirty) this._updateGear(true);

    if (!G.state.started) {
      this._updateTitle(dt);
      return;
    }
    if (!this._wasStarted) {
      // first gameplay frame: fly from the cinematic orbit into the third-person camera
      this._wasStarted = true;
      const cam = G.camera;
      if (cam) {
        this._introPos.copy(cam.position);
        this._introQuat.copy(cam.quaternion);
        this._introK = 1;
      }
      this._camSnap = true;
    }

    const gp = G.input.gameplay() && !this.dead;
    this._tickTimers(dt);
    if (this._weightDirty) this._refreshWeight();
    if (gp) this._hotkeys();
    // v6: time since the last frame with plain wheel input (stream detection of the hotbar wheel)
    this._wheelGap = G.input.wheel !== 0 ? 0 : (this._wheelGap < 1 ? this._wheelGap + dt : 1);

    if (this.dead) this._updateDead(dt);
    else if (this.mount) this._updateMounted(dt, gp);
    else if (this.boat) this._updateBoat(dt, gp);
    else this._updateOnFoot(dt, gp);

    if (!this.dead) {
      this._updateSurvival(dt);
      this._updateStamina(dt);
    }
    this.invulnerable = this._iframes > 0 || this._spawnProt > 0;

    this._updateInteraction(gp);
    if (this._eqDirty) this.refreshModelEquipment();
    this._updateModel(dt);
    this._updateTorch(dt);
    // cutaway view of own buildings (inside detection + fold animation) before the camera, so the lens sees this step's walls
    const bl = G.building;
    if (bl && typeof bl.updateCutaway === 'function') bl.updateCutaway(dt);
    this._updateCamera(dt);
  }

  _tickTimers(dt) {
    if (this._coyote > 0) this._coyote -= dt;
    if (this._jumpBuf > 0) this._jumpBuf -= dt;
    if (this._rollBuf > 0) this._rollBuf -= dt;
    if (this._rollCd > 0) this._rollCd -= dt;
    if (this._iframes > 0) this._iframes -= dt;
    if (this._spawnProt > 0) this._spawnProt -= dt;
    if (this._stamDelay > 0) this._stamDelay -= dt;
    if (this._useCd > 0) this._useCd -= dt;
    if (this._eatCd > 0) this._eatCd -= dt;
    if (this._faceCam > 0) this._faceCam -= dt;
    if (this._faceAim > 0) this._faceAim -= dt;
    if (this._coldNoteCd > 0) this._coldNoteCd -= dt;
    if (this._wheelCd > 0) this._wheelCd -= dt;
    if (this._sinceHurt < 999) this._sinceHurt += dt;
    if (this._sinceHit < 999) this._sinceHit += dt;
  }

  // Start screen: the Viking waits on the beach while the camera drifts over the bay.
  _updateTitle(dt) {
    const pos = this.pos;
    this._wasStarted = false;
    if (!this.mount && !this.boat && !this.swimming) {
      const g = this._groundAt(pos.x, pos.z, pos.y + 0.5);
      pos.y = g;
      this._ground = g;
      this.onGround = true;
    }
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.sprinting = false; this.blocking = false;
    if (this._eqDirty) this.refreshModelEquipment();
    this._updateModel(dt);
    this._updateTorch(dt);
    this._setPrompt(null, dt);
    this.interactTarget = null;
    if (!this.model.group.visible) this.model.group.visible = true;
    this._cinematic(dt);
  }

  // ── input helpers ──────────────────────────────────────────────────────────────────────────
  _readMove(gp) {
    let ix = 0, iz = 0;
    if (gp) {
      const inp = G.input;
      if (inp.down('KeyW')) iz += 1;
      if (inp.down('KeyS')) iz -= 1;
      if (inp.down('KeyD')) ix += 1;
      if (inp.down('KeyA')) ix -= 1;
    }
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    // forward = (fx, fz), right = (−fz, fx)
    let wx = fx * iz - fz * ix, wz = fz * iz + fx * ix;
    const l = Math.sqrt(wx * wx + wz * wz);
    if (l > 1e-6) { wx /= l; wz /= l; this._wl = 1; } else { wx = 0; wz = 0; this._wl = 0; }
    this._wx = wx; this._wz = wz;
  }

  _hotkeys() {
    const inp = G.input;
    for (let i = 0; i < 8; i++) if (inp.pressed(PLY_DIGITS[i])) this.selectHotbar(i);
    if (inp.pressed('KeyQ')) this.toggleAmmo();
    // v6 (§23.9): plain wheel = one hotbar step (+1 = scroll down = next slot, wraps; empty slots are not skipped).
    // Build mode keeps the wheel for its pieces. Rate-limited: a single notch steps at once, a stream steps slowly.
    // final fix: core turns events into notch steps (pixel streams every 100 px); notches arriving during the cooldown
    // wait (up to 2), so a brisk flick of 3 notches on 3 frames gives 3 steps; after PLY_WHEEL_BURST steps of one
    // gesture (free-spinning wheel) the cadence drops to PLY_WHEEL_CD_STREAM without a backlog.
    const wh = inp.wheelStep;                    // normalised steps (the raw `wheel` only marks the gesture)
    if (G.building && G.building.active) { this._wheelPend = 0; return; }
    if (wh !== 0) {
      if (this._wheelGap > PLY_WHEEL_GESTURE) this._wheelBurst = 0;
      if (this._wheelPend !== 0 && (this._wheelPend > 0) !== (wh > 0)) this._wheelPend = 0;   // reversed: drop the backlog
      const p = this._wheelPend + wh;
      this._wheelPend = p > 2 ? 2 : (p < -2 ? -2 : p);
    } else if (this._wheelGap > PLY_WHEEL_GESTURE) this._wheelPend = 0;
    if (this._wheelPend !== 0 && this._wheelCd <= 0) {
      const dir = this._wheelPend > 0 ? 1 : -1;
      this._wheelPend -= dir;
      this._wheelBurst++;
      if (this._wheelBurst < PLY_WHEEL_BURST) this._wheelCd = PLY_WHEEL_CD;
      else { this._wheelCd = PLY_WHEEL_CD_STREAM; this._wheelPend = 0; }
      this.selectHotbar((this.hotbarIndex + dir + 8) % 8);
      PLY_sfx('tick', 0.7);                          // v6: quiet click per wheel step (10-audio)
    }
  }

  _refreshWeight() {
    this._weightDirty = false;
    const w = G.inv.weight();
    this.weight = w;
    const carry = this.attr.carry > 1 ? this.attr.carry : 1;
    const ratio = w / carry;
    const was = this.overweight;
    this.overweight = ratio > 1;
    this._loadMult = ratio <= 1 ? 1 : clamp(lerp(0.55, 0.2, (ratio - 1) / 0.5), 0.2, 0.55);
    if (this.overweight && !was && G.state.started) PLY_notify('Du bist überladen – du kommst kaum noch voran.', 'warn');
  }

  // ── world queries ──────────────────────────────────────────────────────────────────────────
  // Walkable height under (x, z) for a body whose feet are at y: terrain / pier, or a building floor.
  _groundAt(x, z, y) {
    let h = G.world.getHeight(x, z);
    if (!(h === h)) h = 0;
    const b = G.building;
    const f = b ? b.getFloorHeight(x, z, y) : -Infinity;
    if (f > h) { this._floorHit = true; return f; }
    this._floorHit = false;
    return h;
  }

  // Height of the water surface (follows the swell where the world offers it).
  _surface(x, z) {
    const w = G.world;
    if (typeof w.waveHeight === 'function') {
      const s = w.waveHeight(x, z);
      if (s === s) return s;
    }
    return WATER_LEVEL;
  }

  // Lowest allowed camera height at (x, z): above the terrain and above the wave crests.
  _camFloor(x, z) {
    const h = G.world.getHeight(x, z);
    const s = WATER_LEVEL + 0.5;
    return h > s ? h : s;
  }

  _approachVel(tx, tz, rate) {
    const v = this.vel;
    const dx = tx - v.x, dz = tz - v.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d <= rate || d < 1e-6) { v.x = tx; v.z = tz; }
    else { const k = rate / d; v.x += dx * k; v.z += dz * k; }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // on foot
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _updateOnFoot(dt, gp) {
    const inp = G.input, pos = this.pos, vel = this.vel, w = G.world, bld = G.building;
    const costMult = G.craft.staminaCostMult();
    const buildMode = !!bld.active;
    this._readMove(gp);
    let wx = this._wx, wz = this._wz;
    const moving = this._wl > 0;
    const held = this.heldItem();

    // ── buffered intents ─────────────────────────────────────────────────────────────────────
    if (gp) {
      if (inp.pressed('Space')) this._jumpBuf = 0.14;
      if (inp.pressed('KeyC')) this._rollBuf = 0.18;
      // v6 final fix: Ctrl rolls on the release of a tap, not on the press — Ctrl + wheel is the camera zoom (§23.8),
      // so a Ctrl hold that turned the wheel (core's ctrlWheelUsed) or lasted longer than a tap never rolls
      const ctrl = inp.down('ControlLeft') || inp.down('ControlRight');
      if (ctrl) this._ctrlHold = this._ctrlHold < 0 ? 0 : this._ctrlHold + dt;
      else if (this._ctrlHold >= 0) {
        if (this._ctrlHold <= PLY_CTRL_TAP && !inp.ctrlWheelUsed && (inp.released('ControlLeft') || inp.released('ControlRight'))) this._rollBuf = 0.18;
        this._ctrlHold = -1;
      }
    } else { this._jumpBuf = 0; this._rollBuf = 0; this._ctrlHold = -1; }

    // ── shield / use / attack ────────────────────────────────────────────────────────────────
    this.blocking = gp && !buildMode && !this.rolling && !this.swimming && !!this.equip.shield && inp.down('Mouse2');
    let lmbDown = false;
    if (gp && !buildMode && !this.rolling) {
      lmbDown = inp.down('Mouse0');
      const lmbPressed = inp.pressed('Mouse0');
      if (lmbPressed) { this._useFails = 0; this._tiredTold = false; }
      // a click always goes through; holding repeats. Only a refusal that cannot resolve itself (empty quiver) makes
      // the held button give up; out of breath or mid-cooldown it simply swings again as soon as it can.
      if (lmbPressed || (lmbDown && this._useCd <= 0 && this._useFails < 3)) {
        if (held && (held.type === 'food' || held.type === 'drink')) {
          const ok = this._consumeSlot(this.hotbarIndex, !lmbPressed);
          this._useCd = ok ? 1.0 : 0.5;
        } else if (!this.swimming) {
          const ok = G.combat.playerAttack(this._tiredTold);
          if (ok) {
            this._useFails = 0;
            this._useCd = Math.max(0.1, (held && held.cooldown > 0 ? held.cooldown : 0.5) - 0.03);
            this._faceCam = 0.55;
            this._faceAim = 0.55;
          } else this._attackRefused();
        }
      }
    }
    this.aiming = !!held && held.tool === 'bow' && !this.swimming && (lmbDown || this._faceAim > 0);

    // ── dodge roll ───────────────────────────────────────────────────────────────────────────
    if (this._rollBuf > 0 && !this.rolling && this._rollCd <= 0 && !this.swimming && (this.onGround || this._coyote > 0)) {
      this._rollBuf = 0;
      if (!this.exhausted && this.useStamina(PLY_ROLL_COST * costMult)) {
        this.rolling = true;
        this._rollT = 0;
        if (moving) { this._rollX = wx; this._rollZ = wz; }
        else { this._rollX = Math.sin(this.yaw); this._rollZ = Math.cos(this.yaw); }
        this._iframes = PLY_ROLL_IFRAMES;
        this.blocking = false;
        this.model.play('roll', PLY_ROLL_TIME);
        PLY_sfx('roll', 0.8, rand(0.94, 1.06));
        this._xpAcc += 0.8;
      } else {
        PLY_sfx('error', 0.35);
      }
    }

    // ── target speed ─────────────────────────────────────────────────────────────────────────
    const shift = gp && (inp.down('ShiftLeft') || inp.down('ShiftRight'));
    const sprint = shift && moving && !this.blocking && !this.exhausted && this.stamina > 0 && !this.overweight && !this.rolling && !this.aiming;
    let maxSp;
    if (this.swimming) maxSp = sprint ? PLY_SWIM_FAST : PLY_SWIM;
    else if (this.blocking) maxSp = PLY_BLOCK_SPEED;
    else if (sprint) maxSp = PLY_SPRINT;
    else maxSp = this.aiming ? PLY_WALK * 0.7 : PLY_WALK;
    maxSp *= this._loadMult;
    if (this.exhausted) maxSp *= 0.8;
    if (!this.swimming) {
      const depth = WATER_LEVEL - this._ground;                 // wading through the shallows
      if (depth > 0.25) maxSp *= lerp(1, 0.55, clamp((depth - 0.25) / 0.9, 0, 1));
      // v6: gear speed (boots, cloaks, heavy plate; clamped to −15 … +25 % by GEAR.compute) — on foot, not swimming
      const gs = PLY_num(this.gear.speed, 0);
      if (gs !== 0) maxSp *= 1 + clamp(gs, -0.15, 0.25);
    }
    this.sprinting = sprint;

    // ── slopes: climbing gets slower, then impossible ────────────────────────────────────────
    const steep = this.onGround && !this._floorHit && this._slope > PLY_SLOPE_LIMIT;
    if (this.onGround && !this._floorHit && moving && this._slope > PLY_SLOPE_SOFT) {
      const up = wx * this._slopeX + wz * this._slopeZ;
      if (up > 0) {
        const k = smoothstep(PLY_SLOPE_SOFT, PLY_SLOPE_LIMIT, this._slope);
        wx -= this._slopeX * up * k; wz -= this._slopeZ * up * k;
      }
    }

    // ── horizontal velocity ──────────────────────────────────────────────────────────────────
    if (this.rolling) {
      this._rollT += dt;
      const u = this._rollT / PLY_ROLL_TIME;
      if (u >= 1) {
        this.rolling = false;
        this._rollCd = 0.22;
        const keep = Math.min(maxSp, PLY_WALK);
        vel.x = this._rollX * keep; vel.z = this._rollZ * keep;
      } else {
        const sp = PLY_ROLL_V0 * (1 - 0.55 * u * u) * Math.max(0.6, this._loadMult);
        vel.x = this._rollX * sp; vel.z = this._rollZ * sp;
      }
    } else {
      let acc;
      if (this.swimming) acc = 9;
      else if (this.onGround) acc = moving ? 36 : 30;
      else acc = moving ? 8 : 1.5;                               // a little air control, momentum is kept
      if (steep) acc *= 0.25;
      this._approachVel(wx * maxSp, wz * maxSp, acc * dt);
    }

    // steep ground: slide downhill, never gain height
    this.sliding = false;
    if (steep) {
      const ux = this._slopeX, uz = this._slopeZ;
      const a = 6 + 14 * smoothstep(PLY_SLOPE_LIMIT, PLY_SLOPE_LIMIT + 0.6, this._slope);
      vel.x -= ux * a * dt; vel.z -= uz * a * dt;
      const up = vel.x * ux + vel.z * uz;
      if (up > 0) { const r = 1 - Math.exp(-14 * dt); vel.x -= ux * up * r; vel.z -= uz * up * r; }
      const sl = Math.sqrt(vel.x * vel.x + vel.z * vel.z);
      if (sl > 12) { vel.x *= 12 / sl; vel.z *= 12 / sl; }
      this.sliding = true;
    }

    // ── jump (buffered, with coyote time) ────────────────────────────────────────────────────
    let jumped = false;
    if (this._jumpBuf > 0 && !this.rolling && !this.swimming && !this.sliding && (this.onGround || this._coyote > 0)) {
      this._jumpBuf = 0;
      if (this.useStamina(PLY_JUMP_COST * costMult)) {
        vel.y = PLY_JUMP_V * (this.overweight ? 0.75 : 1);
        this.onGround = false;
        this._coyote = 0;
        jumped = true;
        PLY_sfx('jump', 0.6, rand(0.95, 1.08));
        this._xpAcc += 0.5;
      }
    }

    // ── move + collide ───────────────────────────────────────────────────────────────────────
    // In steps of at most 0.25 m: a roll covers up to 0.67 m per 50 ms frame, which would carry the body's centre
    // right across a 0.24 m wall (and the push-out would then finish the job on the far side).
    const ox = pos.x, oz = pos.z;
    const travel = Math.sqrt(vel.x * vel.x + vel.z * vel.z) * dt;
    const nSub = travel > 0.25 ? Math.ceil(travel / 0.25) : 1, subDt = dt / nSub;
    for (let i = 0; i < nSub; i++) {
      pos.x += vel.x * subDt; pos.z += vel.z * subDt;
      w.collide(pos, PLY_RADIUS);
      bld.collide(pos, PLY_RADIUS);
    }
    if (pos.x > PLY_WORLD_LIMIT) pos.x = PLY_WORLD_LIMIT; else if (pos.x < -PLY_WORLD_LIMIT) pos.x = -PLY_WORLD_LIMIT;
    if (pos.z > PLY_WORLD_LIMIT) pos.z = PLY_WORLD_LIMIT; else if (pos.z < -PLY_WORLD_LIMIT) pos.z = -PLY_WORLD_LIMIT;
    if (!(pos.x === pos.x) || !(pos.z === pos.z)) { pos.x = ox; pos.z = oz; vel.x = 0; vel.z = 0; }

    // ledges that are too high to step on (pier sides, deck edges) act as walls: slide along them
    const mdx = pos.x - ox, mdz = pos.z - oz;
    const moved = Math.sqrt(mdx * mdx + mdz * mdz);
    let stepMax = (this.onGround ? 0.6 : 0.4) + moved * 1.3;
    if (this.swimming) stepMax = PLY_SWIM_DEPTH + 0.45 + moved * 1.3;   // climbing out: up to knee height above the water
    let g = this._groundAt(pos.x, pos.z, pos.y);
    if (g - pos.y > stepMax && moved > 0) {
      const tx = pos.x, tz = pos.z;
      const g1 = this._groundAt(tx, oz, pos.y);
      if (g1 - pos.y <= stepMax) { pos.z = oz; vel.z = 0; g = g1; }
      else {
        const g2 = this._groundAt(ox, tz, pos.y);
        if (g2 - pos.y <= stepMax) { pos.x = ox; vel.x = 0; g = g2; }
        else { pos.x = ox; pos.z = oz; vel.x = 0; vel.z = 0; g = this._groundAt(ox, oz, pos.y); }
      }
    }
    const onFloor = this._floorHit;

    // ── vertical: ground / air / water ───────────────────────────────────────────────────────
    const surf = g < WATER_LEVEL - 0.6 ? this._surface(pos.x, pos.z) : WATER_LEVEL;
    const floatY = surf - PLY_SWIM_DEPTH;
    // hysteresis: once afloat, stay afloat until the bottom is clearly back (the swell must not flip the stance)
    const deep = g < floatY + (this.swimming ? 0.12 : -0.03);
    if (this.swimming) {
      if (!deep) {
        // feet found the bottom again
        this.swimming = false;
        this.onGround = true;
        this._eqDirty = true;
        if (pos.y < g) pos.y = g;
        vel.y = 0;
      } else {
        this._plunge = damp(this._plunge, 0, 3.2, dt);
        pos.y = damp(pos.y, floatY - this._plunge, 7, dt);
        if (pos.y < g) pos.y = g;
        vel.y = 0;
        this.onGround = false;
      }
    } else {
      if (this.onGround && !jumped) {
        const stepDown = 0.35 + moved * 1.6;
        if (pos.y - g <= stepDown) { pos.y = g; vel.y = 0; }
        else { this.onGround = false; this._coyote = 0.12; }
      }
      if (!this.onGround) {
        vel.y -= PLY_GRAVITY * dt;
        if (vel.y < -45) vel.y = -45;
        pos.y += vel.y * dt;
        if (deep && pos.y <= floatY && vel.y <= 0) {
          this._enterWater(-vel.y);
          if (pos.y < g) pos.y = g;
        } else if (pos.y <= g && vel.y <= 0) {
          const fall = -vel.y;
          pos.y = g; vel.y = 0;
          this.onGround = true;
          this._land(fall, g);
        }
      } else if (deep && pos.y < floatY) {
        this._enterWater(0);                                      // waded in until the ground fell away
      }
    }
    this._ground = g;

    // ── local slope (for the next frame) ─────────────────────────────────────────────────────
    if (this.onGround && !onFloor) this._sampleSlope(pos.x, pos.z, g);
    else this._slope = 0;

    // ── facing ───────────────────────────────────────────────────────────────────────────────
    let turnRate = 0, targetYaw = this.yaw;
    if (this.rolling) { targetYaw = Math.atan2(this._rollX, this._rollZ); turnRate = 26; }
    else if (gp && (this.blocking || this.aiming || this._faceCam > 0)) { targetYaw = this.camYaw; turnRate = 22; }
    else if (moving) { targetYaw = Math.atan2(this._wx, this._wz); turnRate = this.swimming ? 6 : (this.onGround ? 13 : 8); }
    if (turnRate > 0) this.yaw = PLY_wrapAngle(this.yaw + angleDiff(this.yaw, targetYaw) * (1 - Math.exp(-turnRate * dt)));

    // ── bookkeeping: speed, stamina drains, skill XP, sounds ─────────────────────────────────
    const sp = Math.sqrt(vel.x * vel.x + vel.z * vel.z);
    this.speed = sp;
    this.sprinting = sprint && sp > 2.6;                           // running into a wall is not sprinting
    this.drowning = false;
    if (this.swimming) {
      const drain = (sp > 0.6 ? (sprint ? 5.5 : 2.4) : 1.2) * costMult;
      this._drainStamina(drain * dt);
      if (this.stamina <= 0) this.drowning = true;
      if (sp > 0.6) {
        this._xpAcc += 0.4 * dt;
        this._swimPh += dt * (2.2 + sp * 1.5);
        if (this._swimPh > PLY_TAU) { this._swimPh -= PLY_TAU; PLY_sfx('splash', 0.16, rand(1.05, 1.3)); }
      }
    } else if (sprint && sp > PLY_WALK * 0.6) {
      if (this.onGround) this._drainStamina(PLY_SPRINT_DRAIN * costMult * dt);
      this._xpAcc += 0.35 * dt;
    }
    if (this.onGround && !this.rolling && sp > 0.7) {
      this._stepPh += dt * (1 + sp * 0.235) * 2;                  // two footfalls per gait cycle of the model
      if (this._stepPh >= 1) {
        this._stepPh -= Math.floor(this._stepPh);
        this._stepAlt = !this._stepAlt;
        if (g < WATER_LEVEL - 0.08) { if (this._stepAlt) PLY_sfx('splash', 0.13 + sp * 0.012, rand(1.1, 1.4)); }
        else PLY_sfx('step', sprint ? 0.5 : 0.32, rand(0.88, 1.12));
      }
    }
    this._flushXP(dt);
  }

  // The combat system refused the attack of a held / clicked LMB: decide when to ask again.
  _attackRefused() {
    const why = G.combat.refusal;
    if (why === 'stamina') { this._tiredTold = true; this._useCd = 0.3; }      // one hint per press, then wait for breath
    else if (why === 'ammo') { this._useFails++; this._useCd = 0.25; }
    else this._useCd = 0.1;                                                    // cooldown / swing still running
  }

  // LMB while riding or rowing with food / drink in the selected slot: eat or drink (as on foot).
  // Returns true if the held item is a consumable, i.e. the button belongs to it.
  _useHeldFood(inp) {
    const held = this.heldItem();
    if (!held || (held.type !== 'food' && held.type !== 'drink')) return false;
    if (G.building.active) return true;
    const pressed = inp.pressed('Mouse0');
    if (pressed || (inp.down('Mouse0') && this._useCd <= 0)) {
      const ok = this._consumeSlot(this.hotbarIndex, !pressed);
      this._useCd = ok ? 1.0 : 0.5;
    }
    return true;
  }

  _enterWater(fallSpeed) {
    this.swimming = true;
    this.onGround = false;
    this.rolling = false;
    this.blocking = false;
    this.vel.y = 0;
    this._plunge = clamp(fallSpeed * 0.075, 0, 1.3);
    this._eqDirty = true;
    if (fallSpeed > 3) {
      PLY_sfx('splash', clamp(0.35 + fallSpeed * 0.04, 0.35, 1), rand(0.85, 1.0));
      if (fallSpeed > 8) this.shake(0.2);
    }
  }

  _land(fall, g) {
    if (fall > 4) {
      if (g < WATER_LEVEL - 0.08) PLY_sfx('splash', 0.4, rand(0.9, 1.1));
      else PLY_sfx('land', clamp(fall * 0.07, 0.3, 1), rand(0.9, 1.08));
      this._camDip = Math.min(0.4, fall * 0.022);
    }
    if (fall > 14 && !this.rolling) {
      const dmg = (fall - 14) * 4.5;
      this.shake(0.45);
      PLY_sfx('hurt', 0.9);
      if (G.ui && typeof G.ui.flashDamage === 'function') G.ui.flashDamage();
      this.applyDamage(dmg, PLY_NO_HIT);                         // a fall is no fight: no fast-travel block
    }
  }

  // Central differences of the walkable height; ignores discontinuities (pier edge, steps) so nobody slides off a deck.
  _sampleSlope(x, z, g) {
    const w = G.world, e = 0.45, lim = e * 3.5;
    const hx1 = w.getHeight(x + e, z), hx0 = w.getHeight(x - e, z);
    const hz1 = w.getHeight(x, z + e), hz0 = w.getHeight(x, z - e);
    const a = hx1 - g, b = hx0 - g, c = hz1 - g, d = hz0 - g;
    if (a > lim || a < -lim || b > lim || b < -lim || c > lim || c < -lim || d > lim || d < -lim) { this._slope = 0; return; }
    // lower ledges are no slopes either: a deck or a ramp above a shallow bank, stair treads, a gangplank, a gunwale.
    // A slope passes half of the difference at half the distance, a step does not (natural ground never bends like that).
    const h = e * 0.5;
    if (((a > 0.4 || a < -0.4) && PLY_isStep(w.getHeight(x + h, z) - g, a)) || ((b > 0.4 || b < -0.4) && PLY_isStep(w.getHeight(x - h, z) - g, b)) ||
        ((c > 0.4 || c < -0.4) && PLY_isStep(w.getHeight(x, z + h) - g, c)) || ((d > 0.4 || d < -0.4) && PLY_isStep(w.getHeight(x, z - h) - g, d))) {
      this._slope = 0;
      return;
    }
    const gx = (hx1 - hx0) / (2 * e), gz = (hz1 - hz0) / (2 * e);
    const s = Math.sqrt(gx * gx + gz * gz);
    if (s > 1e-4 && s === s) { this._slope = s; this._slopeX = gx / s; this._slopeZ = gz / s; }
    else this._slope = 0;
  }

  _flushXP(dt) {
    this._xpTimer += dt;
    if (this._xpTimer >= 1.5) {
      this._xpTimer = 0;
      if (this._xpAcc > 0.01) {
        const n = this._xpAcc;
        this._xpAcc = 0;
        G.craft.addSkillXP('athletics', n);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // mounted
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _updateMounted(dt, gp) {
    const m = this.mount, inp = G.input, pos = this.pos;
    if (m.alive === false || m.state === 'dead' || m.state === 'unconscious') { this._dismount(); return; }
    this._readMove(gp);
    const sprint = gp && this._wl > 0 && (inp.down('ShiftLeft') || inp.down('ShiftRight'));
    m.drive(dt, this._wx, this._wz, sprint);
    const cs = G.creatures;
    if (gp) {
      if (inp.pressed('KeyE')) { inp.consume('KeyE'); this._dismount(); return; }
      if (inp.pressed('Space') && cs && typeof cs.mountAbility === 'function') cs.mountAbility(m);
    }
    // v6 (§23.9): held Space every mounted frame (griffin glide); released while menus are open
    if (this.mount === m && cs && typeof cs.mountAbilityHeld === 'function') cs.mountAbilityHeld(m, gp && inp.down('Space'));
    if (gp && this.mount === m) {
      const lmbPressed = inp.pressed('Mouse0');
      if (lmbPressed) { this._useFails = 0; this._tiredTold = false; }
      // food / drink in the hand is used from the saddle as well; v6: a held bow draws and shoots from the saddle
      // (combat's playerAttack, Q toggles the ammo); anything else lets the mount strike
      if (!this._useHeldFood(inp) && !G.building.active && (lmbPressed || (inp.down('Mouse0') && this._useCd <= 0 && this._useFails < 3))) {
        const held = this.heldItem();
        const cb = G.combat;
        if (held && held.tool === 'bow') {
          if (cb && cb.playerAttack(this._tiredTold)) {
            this._useFails = 0;
            this._useCd = Math.max(0.1, (held.cooldown > 0 ? held.cooldown : 0.5) - 0.03);
          } else this._attackRefused();
        } else if (cb && cb.mountAttack(m, this._tiredTold)) { this._useFails = 0; this._useCd = 0.3; }
        else this._attackRefused();
      }
    }
    if (this.mount !== m) return;                                  // an ability / attack callback unseated us
    const px = pos.x, pz = pos.z;
    this._seatOnMount();
    if (dt > 0) {
      const dx = pos.x - px, dz = pos.z - pz;
      const inst = Math.min(40, Math.sqrt(dx * dx + dz * dz) / dt);
      this._rideSpeed = damp(this._rideSpeed, inst, 8, dt);
      this.vel.set(dx / dt, 0, dz / dt);
    }
    this.speed = this._rideSpeed;
    const def = m.def;
    this.sprinting = sprint && !!def && this._rideSpeed > def.runSpeed * 0.55;
    this.blocking = false; this.aiming = false; this.sliding = false; this.drowning = false;
    this.onGround = true; this.swimming = false;
    this._flushXP(dt);
  }

  _seatOnMount() {
    const m = this.mount, pos = this.pos;
    if (typeof m.getSeatPosition === 'function') m.getSeatPosition(pos);
    else if (m.model && m.model.seat) m.model.seat.getWorldPosition(pos);
    else if (m.pos) pos.copy(m.pos);
    if (!(pos.x === pos.x) || !(pos.y === pos.y) || !(pos.z === pos.z)) { if (m.pos) pos.copy(m.pos); else pos.set(0, 0, 0); }
    this.yaw = PLY_wrapAngle(PLY_num(m.yaw, this.yaw));
  }

  _dismount() {
    const c = G.creatures;
    if (c && typeof c.dismount === 'function') c.dismount();
    if (this.mount) this.setMount(null);                           // the taming system did not release us → do it ourselves
  }

  // Puts the player on valid ground next to (cx, cz): not in deep water, not up a cliff, not inside a tree.
  _placeBeside(cx, cz, baseY, yaw, dist) {
    const w = G.world, bld = G.building, pos = this.pos, v = PLY_v2;
    let found = false;
    for (let pass = 0; pass < 2 && !found; pass++) {
      const d = dist + pass * 0.9;
      for (let i = 0; i < PLY_SIDE_ANGLES.length; i++) {
        const a = yaw + PLY_SIDE_ANGLES[i];
        v.set(cx + Math.sin(a) * d, baseY, cz + Math.cos(a) * d);
        w.collide(v, PLY_RADIUS);
        if (bld) bld.collide(v, PLY_RADIUS);
        const h = this._groundAt(v.x, v.z, baseY + 0.5);
        if (h < WATER_LEVEL - 0.7) continue;
        if (h - baseY > 2.4 || baseY - h > 3.2) continue;
        if (!this._floorHit && w.getSlope(v.x, v.z) > 1.05) continue;
        pos.set(v.x, h, v.z);
        found = true;
        break;
      }
    }
    if (!found) pos.set(cx, this._groundAt(cx, cz, baseY + 0.5), cz);
    this._ground = pos.y;
    this.vel.set(0, 0, 0);
    this.onGround = true;
    this.swimming = false;
    this._slope = 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // boat
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _updateBoat(dt, gp) {
    const b = this.boat, inp = G.input, boats = G.boats;
    if (boats.list && boats.list.indexOf(b) < 0) {                 // the boat was removed under us
      b.occupied = false;
      this.boat = null;
      this._eqDirty = true;
      this.onGround = false;
      return;
    }
    let fwd = 0, turn = 0;
    if (gp) {
      if (inp.pressed('KeyE')) { inp.consume('KeyE'); this.setBoat(null); return; }
      this._useHeldFood(inp);                                      // a bite / a sip on the rowing bench
    }
    // WASD is camera-relative here as well: the crew rows towards the wish direction, the hull swings round to it
    // (turn: + = to port, yaw increases). Only S, with the wish pointing astern, backs water instead of wearing round.
    this._readMove(gp);
    if (this._wl > 0) {
      const yaw = PLY_num(b.yaw, this.yaw);
      const d = angleDiff(yaw, Math.atan2(this._wx, this._wz));
      const ad = d < 0 ? -d : d;
      if (ad > 2.1 && inp.down('KeyS') && !inp.down('KeyW') && !inp.down('KeyA') && !inp.down('KeyD')) {
        fwd = -1;
        turn = clamp(angleDiff(yaw + Math.PI, Math.atan2(this._wx, this._wz)) * 1.5, -1, 1);
      } else {
        turn = clamp(d * 1.5, -1, 1);
        fwd = Math.max(Math.cos(d), 0.35);                         // keeps some way on while turning: an arc, not a spin
      }
    }
    boats.drive(b, dt, fwd, turn);
    if (this.boat !== b) return;
    this._seatInBoat();
    const bs = PLY_num(b.speed, 0);
    this.speed = bs < 0 ? -bs : bs;
    this.vel.set(Math.sin(this.yaw) * bs, 0, Math.cos(this.yaw) * bs);
    this.sprinting = false; this.blocking = false; this.aiming = false; this.sliding = false; this.drowning = false;
    this.onGround = true; this.swimming = false;
    if (fwd !== 0) this._xpAcc += 0.12 * dt;
    this._flushXP(dt);
  }

  _seatInBoat() {
    const b = this.boat, pos = this.pos, boats = G.boats;
    if (boats && typeof boats.getSeatPosition === 'function') boats.getSeatPosition(b, pos);
    else if (b.model && b.model.seat) b.model.seat.getWorldPosition(pos);
    else if (b.pos) pos.copy(b.pos);
    if (!(pos.x === pos.x) || !(pos.y === pos.y) || !(pos.z === pos.z)) { if (b.pos) pos.copy(b.pos); else pos.set(0, 0, 0); }
    this.yaw = PLY_wrapAngle(PLY_num(b.yaw, this.yaw));
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // dead
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _updateDead(dt) {
    const pos = this.pos, vel = this.vel;
    const g = this._groundAt(pos.x, pos.z, pos.y + 0.3);
    const rest = Math.max(g, WATER_LEVEL - 0.25);                  // a body floats
    vel.x = damp(vel.x, 0, 6, dt); vel.z = damp(vel.z, 0, 6, dt);
    if (pos.y > rest + 0.01) {
      vel.y -= PLY_GRAVITY * dt;
      pos.y += vel.y * dt;
      if (pos.y < rest) { pos.y = rest; vel.y = 0; }
    } else {
      pos.y = damp(pos.y, rest, 4, dt);
      vel.y = 0;
    }
    this._ground = g;
    this.speed = 0;
    this.sprinting = false; this.blocking = false; this.rolling = false; this.sliding = false; this.aiming = false;
    this.camYaw = PLY_wrapAngle(this.camYaw + dt * 0.12);          // slow mourning orbit
    this.camPitch = damp(this.camPitch, 0.55, 1.5, dt);
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // survival
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _updateSurvival(dt) {
    const pos = this.pos, w = G.world;
    // drains
    let hr = PLY_HUNGER_RATE, tr = PLY_THIRST_RATE;
    if (this.sprinting || (this.swimming && this.speed > 0.6)) { hr *= 1.3; tr *= 1.5; }
    if (this.cold) hr *= 1 + 0.25 * this._coldK;                   // v6: scaled by the missing cold protection (old: × 1.25)
    // tavern fare (skald's stew): G.craft.survivalDrainMult() < 1 while the buff lasts
    const cr = G.craft;
    if (cr && typeof cr.survivalDrainMult === 'function') {
      const dm = cr.survivalDrainMult();
      if (dm >= 0 && dm <= 4) { hr *= dm; tr *= dm; }
    }
    this.hunger = Math.max(0, this.hunger - hr * dt);
    this.thirst = Math.max(0, this.thirst - tr * dt);
    if (this.hunger > 100) this.hunger = 100;
    if (this.thirst > 100) this.thirst = 100;

    // cold: re-evaluated twice a second
    this._coldTimer -= dt;
    if (this._coldTimer <= 0) {
      this._coldTimer = 0.5;
      // v6 (§23.9): cold protection of the gear (fur armour alone = 1.0 = the old "warm"); a fire within reach warms fully
      const coldRes = this._coldRes();
      const fire = !!G.building.isWarmAt(pos);
      const cold = !!w.temperatureCold(pos.x, pos.z) && !fire && coldRes < 1;
      this._coldK = cold ? clamp(1 - coldRes, 0, 1) : 0;
      if (cold && !this.cold && this._coldNoteCd <= 0) {
        this._coldNoteCd = 90;
        PLY_notify('Dir ist kalt. Wärme dich an einem Feuer oder trage Fell.', 'warn');
      }
      this.cold = cold;
      let freezing = false;
      if (cold && w.isNight()) {
        const biome = w.getBiome(pos.x, pos.z);
        freezing = biome === 'tundra' || biome === 'mountain';
      }
      this.freezing = freezing;
    }

    // early warnings
    if (this.hunger < 25) {
      if (!this._lowHunger) { this._lowHunger = true; if (this.hunger > 0) PLY_notify('Dein Magen knurrt. Du brauchst etwas zu essen.', 'warn'); }
    } else if (this.hunger > 40) this._lowHunger = false;
    if (this.thirst < 25) {
      if (!this._lowThirst) { this._lowThirst = true; if (this.thirst > 0) PLY_notify('Deine Kehle ist trocken. Du brauchst Wasser.', 'warn'); }
    } else if (this.thirst > 40) this._lowThirst = false;

    // damage over time
    let dmg = 0;
    if (this.hunger <= 0) {
      dmg += 0.8 * dt;
      this._warnHunger -= dt;
      if (this._warnHunger <= 0) { this._warnHunger = 12; PLY_notify('Du verhungerst!', 'warn'); }
    } else this._warnHunger = 0;
    if (this.thirst <= 0) {
      dmg += 1.0 * dt;
      this._warnThirst -= dt;
      if (this._warnThirst <= 0) { this._warnThirst = 12; PLY_notify('Du verdurstest!', 'warn'); }
    } else this._warnThirst = 0;
    if (this.freezing) {
      dmg += 0.6 * this._coldK * dt;                              // v6: × missing cold protection
      this._warnCold -= dt;
      if (this._warnCold <= 0) { this._warnCold = 14; PLY_notify('Du erfrierst! Die Tundranacht ist gnadenlos.', 'warn'); }
    } else this._warnCold = 0;
    if (this.drowning) {
      dmg += 7 * dt;
      this._warnDrown -= dt;
      if (this._warnDrown <= 0) { this._warnDrown = 5; PLY_notify('Du ertrinkst!', 'warn'); PLY_sfx('hurt', 0.6, 0.85); }
    } else this._warnDrown = 0;

    if (dmg > 0) {
      this._loseHp(dmg);
    } else if (this.hp < this.attr.maxHp && this._sinceHurt > 5 && this.hunger > 30 && this.thirst > 30) {
      // well fed: wounds close slowly (and cost a little extra food)
      const rate = this.hunger > 70 && this.thirst > 70 ? 1.2 : 0.5;
      this.hp = Math.min(this.attr.maxHp, this.hp + rate * dt);
      this.hunger = Math.max(0, this.hunger - rate * dt * 0.06);
    }
    // v6: gear life regeneration (emerald gem) — per second while alive and neither starving nor parched, also right after a hit
    const ghr = PLY_num(this.gear.hpRegen, 0);
    if (ghr > 0 && !this.dead && this.hp > 0 && this.hunger > 0 && this.thirst > 0 && this.hp < this.attr.maxHp) {
      this.hp = Math.min(this.attr.maxHp, this.hp + ghr * dt);
    }
    if (this.hp > this.attr.maxHp) this.hp = this.attr.maxHp;
  }

  // v6: cold protection 0..∞ (1 = fully warm) from the gear cache; without a cache the v5 rule (warm body armour)
  _coldRes() {
    const g = this.gear;
    if (PLY_hasGear() && g && typeof g.cold === 'number' && g.cold === g.cold) return g.cold > 0 ? g.cold : 0;
    const body = this.equip.body ? ITEMS[this.equip.body] : null;
    return body && body.warm ? 1 : 0;
  }

  _updateStamina(dt) {
    const max = this.attr.maxStamina > 1 ? this.attr.maxStamina : 1;
    if (this.stamina > max) this.stamina = max;
    if (this._stamDelay <= 0 && this.stamina < max && !this.swimming && !this.rolling && !(this.sprinting && !this.mount)) {
      let r = 12 + max * 0.05;
      // v6: gear regeneration bonus (clamped ≥ −50 % by GEAR.compute); cold costs up to 40 % (old: × 0.6)
      const gsr = PLY_num(this.gear.staminaRegen, 0);
      if (gsr !== 0) r *= 1 + Math.max(-0.5, gsr);
      if (this.cold) r *= 1 - 0.4 * this._coldK;
      if (this.hunger <= 0 || this.thirst <= 0) r *= 0.4;
      if (this.blocking) r *= 0.4;
      if (!this.onGround) r *= 0.5;
      this.stamina = Math.min(max, this.stamina + r * dt);
    }
    if (this.exhausted && this.stamina >= max * 0.25) this.exhausted = false;
  }

  // continuous drain (sprint / swim): running dry means exhaustion
  _drainStamina(n) {
    if (!(n > 0)) return;
    this.stamina -= n;
    if (this.stamina <= 0) {
      this.stamina = 0;
      if (!this.exhausted) { this.exhausted = true; this._stamDelay = 2.0; }
      else if (this._stamDelay < 0.6) this._stamDelay = 0.6;
    } else if (this._stamDelay < 0.9) this._stamDelay = 0.9;
  }

  // hp loss without hit feedback (starvation, cold, drowning)
  _loseHp(n) {
    if (this.dead || !(n > 0)) return;
    this.hp -= n;
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // interaction
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _consider(c, best) {
    if (!c || typeof c.action !== 'function') return best;
    const d = c.dist;
    if (!(d < best)) return best;
    const it = this._it;
    it.label = c.label || '[E] Benutzen';
    it.action = c.action;
    it.dist = d;
    return d;
  }

  // One pass over all systems around `pos`; true when something closer than `limit` was found (→ this._it).
  _scanAt(pos, limit) {
    let best = limit;
    best = this._consider(G.world.getInteractable(pos), best);
    best = this._consider(G.creatures.getInteractable(pos), best);
    best = this._consider(G.boats.getInteractable(pos), best);
    best = this._consider(G.building.getInteractable(pos), best);
    return best < limit;
  }

  _updateInteraction(gp) {
    const it = this._it;
    it.action = null;
    let label = null;
    if (gp && !this.dead) {
      if (this.mount) label = '[E] Absteigen';
      else if (this.boat) label = '[E] Karve verlassen';
      else if (!this.rolling) {
        // The nearest thing in reach gets [E] – unless the viking plainly faces another one (the bed in front of
        // him, not the door at his back): then a point on the view line lies on that target and it wins.
        if (this._scanAt(this.pos, PLY_REACH) && it.dist > PLY_HAND) {
          const sx = Math.sin(this.camYaw), cz = Math.cos(this.camYaw);
          let faced = false;
          for (let i = 0; i < PLY_LOOKS.length && !faced; i++) {
            const k = PLY_LOOKS[i];
            faced = this._scanAt(PLY_v1.set(this.pos.x + sx * k, this.pos.y, this.pos.z + cz * k), PLY_LOOK_TOL);
          }
          // every scan re-aims the systems' actions at what it found, so the scan that won has to be the last one
          if (!faced) this._scanAt(this.pos, PLY_REACH);
        }
        if (it.action) label = it.label;
      }
    }
    this.interactTarget = it.action ? it : null;
    this._setPrompt(label, 0);
    if (it.action && G.input.pressed('KeyE')) {
      G.input.consume('KeyE');
      const act = it.action;
      if (!this.swimming) this.model.play('interact', 0.45);
      try { act(); }
      catch (err) { console.error('[Player] interaction failed:', err); }
    }
  }

  _setPrompt(label, dt) {
    const ui = G.ui;
    if (!ui || typeof ui.setPrompt !== 'function') return;
    this._promptTimer -= dt > 0 ? dt : 0.016;
    if (label !== this._promptLabel || this._promptTimer <= 0) {
      this._promptLabel = label;
      this._promptTimer = 0.25;
      ui.setPrompt(label);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // model + torch
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _updateModel(dt) {
    const st = this._anim, m = this.mount, b = this.boat;
    st.speed = this.speed;
    st.sprinting = this.sprinting;
    st.grounded = this.onGround || this.swimming;
    st.blocking = this.blocking;
    st.swimming = this.swimming;
    st.dead = this.dead;
    st.riding = m && !this.dead ? (m.species || (m.def && m.def.id) || 'horse') : null;
    if (b && !this.dead) {
      st.rowing = true;
      st.rowSpeed = PLY_num(b.speed, 0);
      const bm = b.model;
      st.rowPhase = bm && typeof bm.rowPhase === 'number' ? bm.rowPhase : undefined;
      st.rowAmp = bm && typeof bm.rowAmp === 'number' ? bm.rowAmp : undefined;
    } else {
      st.rowing = false; st.rowSpeed = 0; st.rowPhase = undefined; st.rowAmp = undefined;
    }
    this.model.group.rotation.y = this.yaw;
    this.model.update(dt, st);
  }

  _updateTorch(dt) {
    const light = this.torchLight;
    if (!light) return;
    const slot = G.inv.slots[this.hotbarIndex];
    const on = !!slot && slot.id === 'torch' && this._eqState.hand === 'torch' && !this.dead && G.state.started;
    this._torchK = damp(this._torchK, on ? 1 : 0, on ? 7 : 12, dt);
    if (this._torchK < 0.004) {
      if (light.intensity !== 0) light.intensity = 0;
      return;
    }
    const t = this._time;
    const lp = light.position;
    this.model.getHandPosition(lp);
    const flick = 0.86 + 0.08 * Math.sin(t * 11.3) + 0.05 * Math.sin(t * 23.7 + 1.3) + 0.04 * Math.sin(t * 41.9 + 4.0);
    // The light sits above the flame and a good step towards the camera: seen from behind, the viking's back and
    // shoulders catch the glow (with the light in front of him every face towards the lens stays black at night),
    // while the pool of light on the ground looks the same.
    lp.x += -Math.sin(this.camYaw) * PLY_TORCH_BACK + Math.sin(t * 17.1) * 0.02;
    lp.z += -Math.cos(this.camYaw) * PLY_TORCH_BACK + Math.sin(t * 13.3 + 2.0) * 0.02;
    lp.y += 0.7;
    // by day the flame barely tints the ground, at night it is the only warm thing far and wide
    const night = typeof G.world.nightFactor === 'function' ? clamp(G.world.nightFactor(), 0, 1) : 1;
    light.intensity = PLY_TORCH_INTENSITY * this._torchK * flick * lerp(0.4, 1, night);
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // camera
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Slow swing over the bay: dock in the foreground, the island rising behind it.
  _cinematic(dt) {
    const cam = G.camera, w = G.world;
    if (!cam || !w) return;
    this._cineT += dt;
    const t = this._cineT;
    const sp = w.spawnPoint, dk = w.dock && w.dock.pos ? w.dock.pos : sp;
    let sx = dk.x - sp.x, sz = dk.z - sp.z;                         // from the beach out to sea
    const sl = Math.sqrt(sx * sx + sz * sz);
    if (sl > 1) { sx /= sl; sz /= sl; } else { sx = 0; sz = 1; }
    const cx = lerp(sp.x, dk.x, 0.45), cz = lerp(sp.z, dk.z, 0.45);
    const base = Math.max(sp.y, WATER_LEVEL);
    const a = Math.atan2(sx, sz) + 0.3 + Math.sin(t * 0.05 + 0.6) * 0.95;
    const R = 31 + Math.sin(t * 0.033) * 5;
    const x = cx + Math.sin(a) * R, z = cz + Math.cos(a) * R;
    let y = base + 6.2 + Math.sin(t * 0.041 + 1.2) * 1.8;
    const fl = this._camFloor(x, z) + 2.2;
    if (y < fl) y = fl;
    const lx = cx - sx * 7, ly = base + 3.0, lz = cz - sz * 7;       // look past the dock, up the beach
    cam.position.set(x, y, z);
    cam.lookAt(lx, ly, lz);
    if (cam.fov !== this._baseFov) { cam.fov = this._baseFov; cam.updateProjectionMatrix(); }
    this._fov = this._baseFov;
    this._camPos.copy(cam.position);
    this._aimDir.set(lx - x, ly - y, lz - z).normalize();
  }

  // Distance along a ray (unit direction) to the first solid thing the camera must not pass or look through:
  // structures (G.building.raycast), the houses / palisade / ships of the village (G.world.raycastStatic) and
  // boulders / ore veins. Infinity if the way is free up to maxT. Sets _camWorldHit if a village blocker won.
  _camBlock(ox, oy, oz, dx, dy, dz, maxT) {
    // view = true: a building in cutaway view (roofs hidden, knee-high walls) only blocks with what is drawn of it
    let best = G.building.raycast(ox, oy, oz, dx, dy, dz, maxT, PLY_CAM_PAD, 2.2, true);
    this._camWorldHit = false;
    const w = G.world;
    if (typeof w.raycastStatic === 'function') {
      // no padding of its own: look PLY_CAM_PAD further and stop that much short of the hit
      const t = w.raycastStatic(ox, oy, oz, dx, dy, dz, maxT + PLY_CAM_PAD);
      if (t >= 0 && t <= maxT + PLY_CAM_PAD) {
        const u = t > PLY_CAM_PAD ? t - PLY_CAM_PAD : 0;
        if (u < best) { best = u; this._camWorldHit = true; }
      }
    }
    const half = maxT * 0.5;
    const list = w.nodesNear(ox + dx * half, oz + dz * half, half + 3.2, this._camNodes);
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (!PLY_isRockNode(n.type)) continue;                       // v6: every stone / ore vein (GEAR.mineNode)
      // boulder ≈ sphere sunk into the ground (same proxy the arrows use)
      const r = n.radius * 0.95;
      const mx = ox - n.pos.x, my = oy - (n.pos.y + n.radius * 0.35), mz = oz - n.pos.z;
      const b = mx * dx + my * dy + mz * dz, m2 = mx * mx + my * my + mz * mz;
      if (m2 <= r * r) continue;                                    // (cannot happen for a body outside the rock)
      let rr = r + PLY_CAM_PAD;
      if (m2 <= rr * rr) rr = r;                                    // starts inside the clearance: test the rock itself
      const disc = b * b - (m2 - rr * rr);
      if (b >= 0 || disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t >= 0 && t < best && t <= maxT) { best = t; this._camWorldHit = false; }
    }
    return best;
  }

  // The centre ray alone lets the lens slide along a village wall it meets at a flat angle until the near plane cuts
  // into it (G.world.raycastStatic has no clearance of its own). So the lens is a small box: this casts the four rays
  // pivot → box corners for an arm of length len along (bx, by, bz) and returns the arm length that keeps all of
  // them free (len if nothing is in the way). (sy, cy, sp, cp) = sin / cos of camYaw and camPitch.
  _camLens(px, py, pz, bx, by, bz, sy, cy, sp, cp, len) {
    const w = G.world;
    if (typeof w.raycastStatic !== 'function' || !(len > PLY_CAM_NEAR)) return len;
    // right = (−cy, 0, sy), up = (sy·sp, cp, cy·sp): both ⟂ to the arm and to each other
    const rx = -cy * PLY_CAM_LENS_W, rz = sy * PLY_CAM_LENS_W;
    const ux = sy * sp * PLY_CAM_LENS_H, uy = cp * PLY_CAM_LENS_H, uz = cy * sp * PLY_CAM_LENS_H;
    const cl = Math.sqrt(len * len + PLY_CAM_LENS_W * PLY_CAM_LENS_W + PLY_CAM_LENS_H * PLY_CAM_LENS_H), inv = 1 / cl;
    let best = len;
    for (let i = 0; i < 4; i++) {
      const a = i & 1 ? 1 : -1, b = i & 2 ? 1 : -1;
      const t = w.raycastStatic(px, py, pz, (bx * len + rx * a + ux * b) * inv, (by * len + uy * b) * inv, (bz * len + rz * a + uz * b) * inv, cl);
      if (!(t >= 0 && t < cl)) continue;
      // pull in to where that corner ray was stopped, and half a pad more (the box keeps its width while the fan narrows)
      const u = t * inv * len - PLY_CAM_PAD * 0.5;
      if (u < best) best = u;
    }
    return best > PLY_CAM_NEAR ? best : PLY_CAM_NEAR;
  }

  _updateCamera(dt) {
    const cam = G.camera;
    if (!cam) return;
    const inp = G.input, pos = this.pos;

    // ── mouse look + zoom ────────────────────────────────────────────────────────────────────
    if (inp.gameplay() && !this.dead) {
      // v4: per-machine mouse sensitivity (settings); the raw accumulation in core stays unscaled
      const s = clamp(PLY_num(inp.sensitivity, 1) || 1, PLY_SENS_MIN, PLY_SENS_MAX);
      this.camYaw = PLY_wrapAngle(this.camYaw - inp.mouseDX * PLY_SENS * s);
      this.camPitch = clamp(this.camPitch + inp.mouseDY * PLY_SENS * s, PLY_PITCH_MIN, PLY_PITCH_MAX);
      // v6 (§23.9): zoom = Ctrl / Meta + wheel and trackpad pinch (core's wheelZoom); the plain wheel steps the hotbar
      const wz = PLY_num(inp.wheelZoom, 0);
      if (wz !== 0 && !G.building.active) this.zoom = clamp(this.zoom + wz * 0.1, 0.6, 1.8);
    }

    // ── rig for the current stance ───────────────────────────────────────────────────────────
    let ph, side, dist, yLambda = 12;
    const m = this.mount;
    if (this.dead) { ph = 0.6; side = 0; dist = 5.5; }
    else if (m) {
      const species = m.species || (m.def && m.def.id) || '';
      ph = PLY_CAM_MOUNT_H[species] || 1.1;
      dist = PLY_CAM_MOUNT[species] || (4.5 + (m.def && m.def.height > 0 ? m.def.height : 1.8) * 1.4);
      side = 0; yLambda = 7;
    } else if (this.boat) { ph = 1.5; side = 0; dist = PLY_CAM_BOAT; yLambda = 5; }
    else {
      ph = this.swimming ? 1.6 : (this.rolling ? 1.25 : 1.72);
      side = 0.5; dist = PLY_CAM_DIST;
      if (this.aiming) dist *= 0.85;
    }
    dist *= this.zoom;

    const tx = pos.x, ty = pos.y, tz = pos.z;
    const piv = this._piv;
    const jx = tx - piv.x, jz = tz - piv.z, jy = ty + ph - piv.y;
    const snapped = this._camSnap || jx * jx + jz * jz + jy * jy > 64;
    if (snapped) {
      // start / respawn / teleport / load: no swooping across the map
      this._camSnap = false;
      this._pivH = ph; this._side = side; this.camDist = dist;
      piv.set(tx, ty + ph, tz);
      this._camDip = 0;
    } else {
      this._pivH = damp(this._pivH, ph, 6, dt);
      this._side = damp(this._side, side, 5, dt);
      piv.x = damp(piv.x, tx, 22, dt);
      piv.z = damp(piv.z, tz, 22, dt);
      piv.y = damp(piv.y, ty + this._pivH, yLambda, dt);
    }
    this._camDip = damp(this._camDip, 0, 7, dt);

    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
    const sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch);
    let py = piv.y - this._camDip;
    // over-the-shoulder pivot (right = (−cy, sy)); the offset shrinks where a wall or a boulder is beside the head
    let sd = this._side;
    if (sd > 0.02) {
      const lim = Math.min(sd, this._camBlock(piv.x, py, piv.z, -cy, 0, sy, sd));
      this._sideFree = snapped || lim < this._sideFree ? lim : damp(this._sideFree, lim, 5, dt);
      if (this._sideFree < sd) sd = this._sideFree;
    } else this._sideFree = sd;
    const px = piv.x - cy * sd, pz = piv.z + sy * sd;
    const pf = this._camFloor(px, pz) + 0.3;
    if (py < pf) py = pf;
    // direction from the pivot back to the camera
    const bx = -sy * cp, by = sp, bz = -cy * cp;

    // ── spring arm: never below the terrain / the waves ──────────────────────────────────────
    let free = dist, prev = 0;
    const STEPS = 8;
    for (let i = 1; i <= STEPS; i++) {
      const t = dist * i / STEPS;
      if (py + by * t < this._camFloor(px + bx * t, pz + bz * t) + 0.35) {
        let lo = prev, hi = t;
        for (let k = 0; k < 3; k++) {
          const mid = (lo + hi) * 0.5;
          if (py + by * mid < this._camFloor(px + bx * mid, pz + bz * mid) + 0.35) hi = mid; else lo = mid;
        }
        free = lo;
        break;
      }
      prev = t;
    }
    if (free < PLY_CAM_MIN) free = PLY_CAM_MIN;
    // the arm as it would be without structures (G.building keeps a building it just left open while it is in the way)
    this._armO.set(px, py, pz); this._armD.set(bx, by, bz); this._armLen = free;
    // … and never through walls, roofs, decks or boulders: indoors the lens stays inside the room
    const solid = this._camBlock(px, py, pz, bx, by, bz, free);
    let walled = solid < free, village = walled && this._camWorldHit;
    if (walled) free = solid > PLY_CAM_NEAR ? solid : PLY_CAM_NEAR;
    const lens = this._camLens(px, py, pz, bx, by, bz, sy, cy, sp, cp, free);
    if (lens < free) { free = lens; walled = true; village = true; }
    // A village wall that holds the arm (or held it a moment ago) keeps it in: where the ray flickers on and off a
    // wall edge, or between a near and a far wall, the camera must not pump in and out.
    if (snapped) this._camHold = 0;
    else if (village && free <= this.camDist + 0.05) this._camHold = PLY_CAM_HOLD;
    else if (this._camHold > 0) this._camHold -= dt;
    // blocked: pull in at once (a wall must never flash through); stance / zoom changes and the way back out are smooth
    if (snapped || (walled && free < this.camDist)) this.camDist = free;
    else if (this._camHold > 0 && free > this.camDist) { /* held: stay where the wall put the lens */ }
    else this.camDist = free < dist - 0.01 && free < this.camDist ? damp(this.camDist, free, 30, dt) : damp(this.camDist, free, 3.5, dt);
    if (!(this.camDist === this.camDist)) this.camDist = free;
    // with the lens right behind the head the body would only be a blur in front of it
    const grp = this.model.group;
    const show = this.camDist >= (grp.visible ? PLY_CAM_HIDE : PLY_CAM_HIDE + 0.15);
    if (grp.visible !== show) grp.visible = show;

    let cxp = px + bx * this.camDist, cyp = py + by * this.camDist, czp = pz + bz * this.camDist;
    const fl = this._camFloor(cxp, czp) + 0.3;
    if (cyp < fl) cyp = fl;                                         // the arm could not get shorter: lift the camera instead

    // aim ray (unshaken)
    let ax = px - cxp, ay = py - cyp, az = pz - czp;
    const al = Math.sqrt(ax * ax + ay * ay + az * az);
    if (al > 1e-5) { ax /= al; ay /= al; az /= al; this._aimDir.set(ax, ay, az); }
    this._camPos.set(cxp, cyp, czp);

    // ── shake ────────────────────────────────────────────────────────────────────────────────
    let roll = 0;
    if (this._trauma > 0) {
      const s = this._trauma * this._trauma, t = this._time;
      const ox = (Math.sin(t * 47.3) + Math.sin(t * 71.1 + 1.7)) * 0.5 * s * 0.22;
      const oy = (Math.sin(t * 53.9 + 0.6) + Math.sin(t * 83.3 + 2.9)) * 0.5 * s * 0.18;
      roll = Math.sin(t * 61.7 + 4.2) * s * 0.035;
      cxp += -cy * ox; czp += sy * ox; cyp += oy;
      this._trauma -= dt * 1.7;
      if (this._trauma < 0) this._trauma = 0;
    }

    cam.position.set(cxp, cyp, czp);
    cam.lookAt(px, py, pz);
    if (roll !== 0) cam.rotateZ(roll);

    // ── fly-in from the title orbit ──────────────────────────────────────────────────────────
    if (this._introK > 0) {
      this._introK -= dt / PLY_INTRO_BLEND;
      if (this._introK > 0) {
        const k = smoothstep(0, 1, 1 - this._introK);
        PLY_v1.copy(cam.position);
        PLY_q1.copy(cam.quaternion);
        cam.position.lerpVectors(this._introPos, PLY_v1, k);
        cam.quaternion.copy(this._introQuat).slerp(PLY_q1, k);
      }
    }

    // ── FOV kick ─────────────────────────────────────────────────────────────────────────────
    let fovT = this._baseFov;
    if (this.sprinting) fovT += m ? 7 : 5;
    else if (this.rolling) fovT += 3;
    this._fov = damp(this._fov, fovT, 5, dt);
    if (Math.abs(cam.fov - this._fov) > 0.02) { cam.fov = this._fov; cam.updateProjectionMatrix(); }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // public API
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Camera shake; amount ≈ 0.1 (light hit) … 1 (mammoth stomp next to you).
  shake(amount) {
    const a = PLY_num(amount, 0);
    if (a > 0) this._trauma = Math.min(1, this._trauma + a);
  }

  heldItem() {
    const s = G.inv.slots[this.hotbarIndex];
    return s ? (ITEMS[s.id] || null) : null;
  }

  // v6: the live slot object of the selected hotbar slot (with up / gem) or null — read only
  heldSlot() {
    const inv = G.inv;
    const s = inv && inv.slots ? inv.slots[this.hotbarIndex] : null;
    return s || null;
  }

  selectHotbar(i) {
    i = Math.floor(PLY_num(i, 0));
    if (i < 0) i = 0; else if (i > 7) i = 7;
    if (i === this.hotbarIndex) return;
    this.hotbarIndex = i;
    this._eqDirty = true;
    this._useCd = 0.15;
    if (this.model) this._updateGear(true);            // v6: a held weapon's gem counts at once
    G.events.emit('hotbarChanged', i);
  }

  toggleAmmo() {
    this.ammoType = this.ammoType === 'arrow' ? 'tranq_arrow' : 'arrow';
    const n = G.inv.count(this.ammoType);
    PLY_notify('Munition: ' + itemName(this.ammoType) + ' (' + n + ')', 'info');
    PLY_sfx('ui', 0.6);
    G.events.emit('hotbarChanged', this.hotbarIndex);
    return this.ammoType;
  }

  consumeHeld() { return this._consumeSlot(this.hotbarIndex, false); }

  consumeItem(itemId) {
    const inv = G.inv;
    const hs = inv.slots[this.hotbarIndex];
    const idx = hs && hs.id === itemId ? this.hotbarIndex : inv.firstIndexOf(itemId);
    if (idx < 0) return false;
    return this._consumeSlot(idx, false);
  }

  _consumeSlot(idx, silent) {
    if (this.dead) return false;
    const inv = G.inv, s = inv.slots[idx];
    if (!s) return false;
    const it = ITEMS[s.id];
    if (!it || (it.type !== 'food' && it.type !== 'drink')) return false;
    if (this._eatCd > 0) return false;

    if (it.type === 'drink') {
      if (!(it.thirst > 0) || it.drinkable === false) {
        if (!silent) {
          PLY_notify(s.id === 'waterskin_sea' ? 'Meerwasser ist ungenießbar – koche es am Lagerfeuer ab.'
            : 'Der Trinkschlauch ist leer – fülle ihn an einer Quelle.', 'warn');
          PLY_sfx('error', 0.5);
        }
        return false;
      }
      if (this.thirst >= 99.5) {
        if (!silent) PLY_notify('Du bist nicht durstig.', 'info');
        return false;
      }
      this.thirst = Math.min(100, this.thirst + it.thirst);
      const next = it.becomes && ITEMS[it.becomes] ? it.becomes : null;
      if (next && s.count <= 1) {
        inv.slots[idx] = { id: next, count: 1 };                   // the empty skin stays in the same slot
        G.events.emit('invChanged', inv);
      } else {
        inv.removeAt(idx, 1);
        if (next && inv.add(next, 1) > 0) PLY_notify('Inventar voll', 'warn');
      }
      PLY_sfx('drink', 0.9);
      this.model.play('eat', 0.9);
      this._eatCd = 0.7;
      return true;
    }

    const max = this.attr.maxHp;
    const hurt = this.hp < max - 0.5;
    // Tavern fare (§19.2). A timed effect (`buff: { id, duration }`) is worth it even on a full stomach. Costly draughts
    // are never gulped down by a held button: a buff needs a click of its own, a healing mead flows only while wounded.
    const bf = it.buff, cr = G.craft;
    const buff = !!bf && typeof bf.id === 'string' && bf.duration > 0 && !!cr && typeof cr.applyBuff === 'function';
    const solid = it.hunger > 0;                                   // something to chew (all v1 food) – mead is not
    const manaGain = it.mana > 0 ? it.mana : 0;                    // v5: Mana-Met (§22.11)
    if (silent && (buff || manaGain > 0 || (!solid && it.hp > 0 && !hurt))) return false;
    const useful = buff || (solid && this.hunger < 99.5) || (it.thirst > 0 && this.thirst < 99.5) || (it.hp > 0 && hurt) ||
      (manaGain > 0 && this.mana < this.maxMana() - 0.5);
    if (!useful) {
      if (!silent) {
        PLY_notify(solid ? 'Du bist satt.' : (manaGain > 0 ? 'Dein Mana ist bereits voll.'
          : (it.hp > 0 ? 'Du bist weder verwundet noch durstig.' : 'Du bist nicht durstig.')), 'info');
      }
      return false;
    }
    if (!inv.removeAt(idx, 1)) return false;
    this.hunger = clamp(this.hunger + (it.hunger || 0), 0, 100);
    this.thirst = clamp(this.thirst + (it.thirst || 0), 0, 100);
    if (it.hp > 0) this.heal(it.hp);
    else if (it.hp < 0) {
      this.hp = Math.max(1, this.hp + it.hp);                      // raw meat upsets the stomach but never kills
      this._sinceHurt = 0;
      if (!silent) PLY_notify(it.name + ' schlägt dir auf den Magen.', 'warn');
    }
    if (manaGain > 0) this.addMana(manaGain);
    if (buff) cr.applyBuff(bf.id, bf.duration);                    // after the meal itself; the craft system tells the player
    if (solid) PLY_sfx('eat', 0.9, rand(0.95, 1.05));
    else PLY_sfx('drink', 0.9, rand(0.96, 1.04));                  // a horn of mead is drunk, not chewed
    this.model.play('eat', 0.9);
    this._eatCd = 0.7;
    return true;
  }

  // v6 (§23.9): any of the 7 slots (GEAR.slotOf). The worn piece goes back into the freed slot i with its up / gem;
  // the new piece's instance data moves into equipMeta[slot].
  equipFromInventory(slotIndex) {
    const inv = G.inv;
    const i = Math.floor(PLY_num(slotIndex, -1));
    const s = i >= 0 && inv.slots && i < inv.slots.length ? inv.slots[i] : null;
    if (!s) return false;
    const slot = PLY_slotOf(s.id);
    if (!slot || !Object.prototype.hasOwnProperty.call(this.equip, slot)) return false;
    const old = this.equip[slot] || null;
    const om = this.equipMeta[slot];
    const oldUp = om ? om.up | 0 : 0, oldGem = om && om.gem ? om.gem : null;
    const taken = inv.removeAt(i, 1);
    if (!taken) return false;
    if (old && ITEMS[old]) {
      const back = { id: old, count: 1 };
      if (oldUp > 0) back.up = oldUp;
      if (oldGem) back.gem = oldGem;
      // slot i was just freed (gear is stack 1) → always fits; a test-made stack of several pieces keeps i occupied
      const okPut = typeof inv.putAt === 'function' ? inv.putAt(i, back) : false;
      if (!okPut) {
        const left = typeof inv.addSlot === 'function' ? inv.addSlot(back) : inv.add(old, 1);
        if (left > 0) {
          // no room for the old piece → undo (the rest of the stack still sits in slot i)
          if (inv.slots[i] && inv.slots[i].id === taken.id) inv.slots[i].count += 1;
          else if (typeof inv.putAt === 'function') inv.putAt(i, taken);
          else inv.slots[i] = taken;
          if (typeof inv.touch === 'function') inv.touch(); else G.events.emit('invChanged', inv);
          PLY_notify('Inventar voll', 'warn');
          return false;
        }
      }
    }
    this.equip[slot] = taken.id;
    PLY_cleanInto(this.equipMeta[slot], taken.id, taken.up, taken.gem);
    { const gt = ITEMS[taken.id] && ITEMS[taken.id].gearTier; PLY_sfx(PLY_EQUIP_SND[gt] || 'equip_leather', 0.8); }   // v6: per armour class
    this._eqDirty = true;
    this._updateGear(true);                         // P.gear is current right after the call
    this._coldTimer = 0;
    G.events.emit('equipChanged', slot);
    return true;
  }

  unequip(slot) {
    if (PLY_SLOTS.indexOf(slot) < 0) return false;
    const id = this.equip[slot];
    if (!id) return false;
    const meta = this.equipMeta[slot];
    if (ITEMS[id]) {
      const inv = G.inv;
      if (inv.freeSlots() < 1) {
        PLY_notify('Inventar voll', 'warn');
        return false;
      }
      const s = { id, count: 1 };
      if (meta && (meta.up | 0) > 0) s.up = meta.up | 0;
      if (meta && meta.gem) s.gem = meta.gem;
      const left = typeof inv.addSlot === 'function' ? inv.addSlot(s) : inv.add(id, 1);
      if (left > 0) {
        PLY_notify('Inventar voll', 'warn');
        return false;
      }
    }
    this.equip[slot] = null;
    if (meta) { meta.up = 0; meta.gem = null; }
    if (slot === 'shield') this.blocking = false;
    this._eqDirty = true;
    this._updateGear(true);                         // P.gear is current right after the call
    this._coldTimer = 0;
    G.events.emit('equipChanged', slot);
    return true;
  }

  // v6: the worn piece of a slot as a fresh slot-like object (UI only) or null
  equipItem(slot) {
    const id = Object.prototype.hasOwnProperty.call(this.equip, slot) ? this.equip[slot] : null;
    if (!id) return null;
    const out = { id, count: 1 };
    const m = this.equipMeta[slot];
    if (m && (m.up | 0) > 0) out.up = m.up | 0;
    if (m && m.gem) out.gem = m.gem;
    return out;
  }

  // v6: instance data of a worn piece (smith service); validated through GEAR.cleanInst. false: empty / unknown slot.
  setEquipMeta(slot, up, gem) {
    if (PLY_SLOTS.indexOf(slot) < 0) return false;
    const id = this.equip[slot];
    if (!id || !ITEMS[id]) return false;
    PLY_cleanInto(this.equipMeta[slot], id, up, gem);
    this._eqDirty = true;
    this._updateGear(true);                         // P.gear is current right after the call
    G.events.emit('equipChanged', slot);
    return true;
  }

  // v6: carried weight = the inventory (worn gear does not count, v1 rule)
  carryWeight() {
    const inv = G.inv;
    const w = inv && typeof inv.weight === 'function' ? inv.weight() : 0;
    return w === w ? w : 0;
  }

  // v6 (§23.9): drops n items (default: the whole stack) of inventory slot invIdx as a loot bag (G.world.dropBag).
  // → { ok, reason } (German reason; '' when ok or silent). Refusals are notified by the calling UI.
  dropItem(invIdx, n = Infinity) {
    const inv = G.inv;
    const idx = Math.floor(PLY_num(invIdx, -1));
    const s = inv && inv.slots && idx >= 0 && idx < inv.slots.length ? inv.slots[idx] : null;
    if (!s || !ITEMS[s.id]) return { ok: false, reason: 'Kein Gegenstand.' };
    if (this.dead) return { ok: false, reason: '' };
    if (this.boat) return { ok: false, reason: 'Vom Boot aus kannst du nichts abwerfen.' };
    if (this.swimming) return { ok: false, reason: 'Im Wasser kannst du nichts abwerfen.' };
    let cnt = n === Infinity ? Infinity : Math.floor(PLY_num(n, Infinity));
    if (!(cnt >= 1)) return { ok: false, reason: 'Kein Gegenstand.' };
    const w = G.world;
    if (!w || typeof w.dropBag !== 'function') return { ok: false, reason: 'Hier kannst du nichts abwerfen.' };
    // where: 0.9 m in front of the player, or 0.6 m beside the ridden animal's flank (right side)
    const m = this.mount, pos = this.pos;
    let x, z, refY;
    if (m && m.pos) {
      const yaw = PLY_num(m.yaw, this.yaw);
      const r = clamp(m.model && m.model.radius > 0 ? m.model.radius : (m.def && m.def.radius > 0 ? m.def.radius : 0.7), 0.3, 2.5);
      const d = r + PLY_DROP_FLANK;
      x = m.pos.x - Math.cos(yaw) * d; z = m.pos.z + Math.sin(yaw) * d;
      refY = PLY_num(m.pos.y, pos.y);
    } else {
      x = pos.x + Math.sin(this.yaw) * PLY_DROP_FRONT; z = pos.z + Math.cos(this.yaw) * PLY_DROP_FRONT;
      refY = pos.y;
    }
    // v6 final fix: never through a wall / closed door — the drop point is pulled back to 0.35 m in front of the
    // first structure surface between the body and the drop point (else the player's / mount's feet)
    {
      const ox = m && m.pos ? m.pos.x : pos.x, oz = m && m.pos ? m.pos.z : pos.z;
      const ddx = x - ox, ddz = z - oz, dl = Math.sqrt(ddx * ddx + ddz * ddz);
      const bl = G.building;
      if (dl > 1e-3 && bl && typeof bl.raycast === 'function') {
        let t = Infinity;
        try { t = bl.raycast(ox, refY + 0.6, oz, ddx / dl, 0, ddz / dl, dl + 0.35, 0, 0.5); } catch (e) { t = Infinity; }
        if (t < dl + 0.35) {
          const k = Math.max(0, t - 0.35) / dl;
          x = ox + ddx * k; z = oz + ddz * k;
        }
      }
    }
    x = clamp(PLY_num(x, pos.x), -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT);
    z = clamp(PLY_num(z, pos.z), -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT);
    const fh = this._floorHit;
    const y = this._groundAt(x, z, refY + 0.5);                   // max(terrain, building floor)
    this._floorHit = fh;
    const taken = inv.removeAt(idx, cnt);
    if (!taken) return { ok: false, reason: 'Kein Gegenstand.' };
    let bag = null;
    try { bag = w.dropBag(x, y, z, [taken]); } catch (e) { bag = null; }
    if (!bag) {
      // the world refused: everything goes back where it was
      const okPut = typeof inv.putAt === 'function' && inv.putAt(idx, taken);
      if (!okPut) {
        if (typeof inv.addSlot === 'function') inv.addSlot(taken); else inv.add(taken.id, taken.count);
      }
      return { ok: false, reason: 'Hier kannst du nichts abwerfen.' };
    }
    PLY_sfx('drop', 0.8);
    const name = typeof itemName === 'function' ? itemName(taken.id) : (ITEMS[taken.id].name || taken.id);
    const up = taken.up | 0;
    PLY_notify('Abgeworfen: ' + (taken.count > 1 ? taken.count + '× ' : '') + name + (up > 0 ? ' +' + up : ''), 'item');
    return { ok: true, reason: '', bag };
  }

  // v6 (§23.9): recomputes the gear cache. When the loadout signature changed: G.craft.syncPlayerStats() and, if
  // `emit`, 'gearChanged' (payload this.gear). Returns whether the signature changed.
  _updateGear(emit) {
    this._gearDirty = false;
    if (!PLY_hasGear() || typeof GEAR.compute !== 'function') return false;
    const held = this.heldSlot();
    try { GEAR.compute(this.equip, this.equipMeta, held, this.gear); } catch (e) { return false; }
    const sig = this._gearSignature(held);
    if (sig === this._gearSig) return false;
    this._gearSig = sig;
    this._coldTimer = 0;
    this._weightDirty = true;
    this._syncStats();
    if (emit) G.events.emit('gearChanged', this.gear);
    return true;
  }

  // 7 × id/up/gem + the held item's id/up/gem (its count does not change any stat). Only built on a recompute.
  _gearSignature(held) {
    let s = '';
    for (let i = 0; i < PLY_SLOTS.length; i++) {
      const k = PLY_SLOTS[i], m = this.equipMeta[k];
      s += (this.equip[k] || '') + ':' + (m ? m.up | 0 : 0) + ':' + (m && m.gem ? m.gem : '') + '|';
    }
    if (held) s += held.id + ':' + (held.up | 0) + ':' + (held.gem || '');
    return s;
  }

  _syncStats() {
    const cr = G.craft;
    if (!cr) return;
    try {
      if (typeof cr.syncPlayerStats === 'function') cr.syncPlayerStats();
      else if (typeof cr._syncPlayerStats === 'function') cr._syncPlayerStats();
    } catch (e) { /* crafting not initialised yet: it syncs itself on init / 'loaded' */ }
  }

  // Raw damage (after all reductions). Handles hit feedback and death. opts.noHit (fall damage): pauses the
  // regeneration like any damage but does not count as a hit for timeSinceHurt() (the fast-travel combat block).
  applyDamage(amount, opts) {
    if (this.dead) return;
    const n = PLY_num(amount, 0);
    if (!(n > 0)) return;
    this.hp -= n;
    this._sinceHurt = 0;
    if (!(opts && opts.noHit)) this._sinceHit = 0;
    if (n >= 2) {
      this.shake(clamp(n / 70, 0.08, 0.5));
      if (!this.rolling && this.model) this.model.play('hurt', 0.35);
    }
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  }

  heal(n) {
    if (this.dead) return;
    n = PLY_num(n, 0);
    if (n > 0) this.hp = Math.min(this.attr.maxHp, this.hp + n);
  }

  // ── v5: mana (§22.11) — stored and clamped here; G.magic owns max / regen / costs ─────────────
  maxMana() {
    const m = G.magic;
    if (m && typeof m.maxMana === 'function') {
      let v = NaN;
      try { v = m.maxMana(); } catch (e) { v = NaN; }        // magic not initialised yet → base pool
      if (typeof v === 'number' && v > 0 && v < 1e6) return v;
    }
    return 100;
  }

  // false and nothing spent when the pool is too low (n ≤ 0 costs nothing → true)
  spendMana(n) {
    n = PLY_num(n, 0);
    if (!(n > 0)) return true;
    if (this._manaFill) this._clampMana();
    if (!(this.mana >= n)) return false;
    this.mana -= n;
    return true;
  }

  // → the amount really added (clamped to [0, maxMana()]; negative n drains)
  addMana(n) {
    n = PLY_num(n, 0);
    if (this._manaFill) this._clampMana();
    const before = this.mana;
    const max = this.maxMana();
    let v = before + n;
    if (v > max) v = max;
    if (v < 0) v = 0;
    if (v === before) return 0;
    this.mana = v;
    return v - before;
  }

  _fillMana() {
    this.mana = this.maxMana();
    this._manaFill = true;                             // G.magic may not be restored yet (load order): fill again next frame
  }

  // every frame (no allocation): pending fill, NaN guard, cap at maxMana()
  _clampMana() {
    const max = this.maxMana();
    if (this._manaFill) { this._manaFill = false; this.mana = max; return; }
    const m = this.mana;
    if (!(m >= 0)) this.mana = 0;
    else if (m > max) this.mana = max;
  }

  // v5: a spell was cast (called by G.magic on foot): cast pose, glowing hand, body turns to the camera
  castAnim(colorHex) {
    const md = this.model;
    if (!md || this.dead || this.mount || this.boat || this.rolling) return false;
    if (typeof md.play === 'function') md.play('cast', 0.55);
    if (typeof md.castGlow === 'function') md.castGlow(PLY_num(colorHex, 0x9fd4ff), 0.5);
    this.faceCamera(0.6);
    return true;
  }

  // v5: turn the body towards the camera heading for at least t seconds (on foot)
  faceCamera(t) {
    t = PLY_num(t, 0);
    if (t > this._faceCam) this._faceCam = t;
  }

  // Spends stamina if there is enough of it. `force` spends whatever is left (and still reports whether it sufficed).
  useStamina(n, force = false) {
    n = PLY_num(n, 0);
    if (!(n > 0)) return true;
    if (this.dead) return false;
    if (this.stamina < n) {
      if (force) {
        this.stamina = 0;
        if (!this.exhausted) { this.exhausted = true; this._stamDelay = 2.0; }
      }
      return false;
    }
    this.stamina -= n;
    if (this._stamDelay < 1.0) this._stamDelay = 1.0;
    return true;
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.hp = 0;
    this.blocking = false; this.rolling = false; this.sprinting = false; this.aiming = false; this.sliding = false;
    this.swimming = false; this.drowning = false;
    this._iframes = 0; this._spawnProt = 0;
    this.invulnerable = false;
    if (this.mount) this._dismount();
    let inBoat = false;
    if (this.boat) {
      // the body stays slumped on the rowing bench
      inBoat = true;
      this.boat.occupied = false;
      this.boat = null;
    }
    this.onGround = false;
    this._eqDirty = true;
    this.interactTarget = null;
    PLY_sfx('death', 1);
    this.shake(0.5);
    G.events.emit('playerDied');
    const ui = G.ui;
    if (ui && typeof ui.setPrompt === 'function') { ui.setPrompt(null); this._promptLabel = null; }
    if (ui && typeof ui.showDeath === 'function') ui.showDeath();
    if (G.state.paused && this.model) {
      // the death screen freezes the simulation: lay the body down right away instead of leaving it standing
      const pos = this.pos;
      if (!inBoat) {
        const g = this._groundAt(pos.x, pos.z, pos.y + 0.3);
        pos.y = Math.max(g, WATER_LEVEL - 0.25);
        this._ground = g;
      }
      this.vel.set(0, 0, 0);
      this.speed = 0;
      this.refreshModelEquipment();
      for (let i = 0; i < 12; i++) this._updateModel(0.05);
    }
  }

  // Back to the bed (if one is set and still standing) or to the beach; keeps the inventory.
  respawn() {
    const w = G.world, bld = G.building, pos = this.pos;
    if (this.mount) this._dismount();
    if (this.boat) { this.boat.occupied = false; this.boat = null; }

    let x = w.spawnPoint.x, z = w.spawnPoint.z, atBed = false;
    const s = this.spawn;
    if (s && PLY_num(s.x, null) !== null && PLY_num(s.z, null) !== null) {
      atBed = true;
      if (bld && typeof bld.beds === 'function') {
        const beds = bld.beds();
        if (Array.isArray(beds)) {
          atBed = false;
          for (let i = 0; i < beds.length; i++) {
            const dx = beds[i].x - s.x, dz = beds[i].z - s.z;
            if (dx * dx + dz * dz < 9) { atBed = true; break; }
          }
        }
      }
      if (atBed) { x = s.x; z = s.z; }
      else this.spawn = null;                                       // the bed is gone
    }
    let y = w.getHeight(x, z);
    if (!(y === y)) y = 0;
    if (atBed && bld) {
      // the bed may stand on a foundation: probe upwards for a floor
      for (let k = 0; k <= 12; k++) {
        const f = bld.getFloorHeight(x, z, y + k * 0.5);
        if (f > y) { y = f; break; }
      }
    }
    pos.set(x, y, z);
    w.collide(pos, PLY_RADIUS);
    if (bld) bld.collide(pos, PLY_RADIUS);
    const g = this._groundAt(pos.x, pos.z, y + 0.3);
    pos.y = atBed ? Math.max(g, Math.min(y, g + 0.6)) : g;
    if (pos.y < WATER_LEVEL - PLY_SWIM_DEPTH) pos.y = WATER_LEVEL - PLY_SWIM_DEPTH;
    this._ground = g;

    this.vel.set(0, 0, 0);
    this.dead = false;
    this.hp = Math.max(1, this.attr.maxHp * 0.5);
    this.hunger = 50;
    this.thirst = 50;
    this.stamina = this.attr.maxStamina;
    this.exhausted = false; this.rolling = false; this.blocking = false; this.sprinting = false; this.sliding = false;
    this.swimming = false; this.drowning = false; this.freezing = false; this.cold = false; this.aiming = false;
    this._coldK = 0;
    this.onGround = true;
    this._slope = 0;
    this._spawnProt = 3;
    this.invulnerable = true;
    this._iframes = 0; this._stamDelay = 0; this._sinceHurt = 99; this._sinceHit = 99; this._coldTimer = 0; this._plunge = 0;
    this._warnHunger = 0; this._warnThirst = 0; this._warnCold = 0; this._warnDrown = 0;
    this._lowHunger = false; this._lowThirst = false;
    this._jumpBuf = 0; this._rollBuf = 0; this._useCd = 0.3;
    if (!atBed) { this.yaw = Math.PI; this.camYaw = Math.PI; this.camPitch = 0.24; }
    this._camSnap = true;
    this._trauma = 0;
    this._eqDirty = true;
    G.events.emit('playerRespawned');
  }

  // Called by the taming system (mount / dismount). null = get off: lands beside the animal on valid ground.
  setMount(creature) {
    const c = creature || null;
    const old = this.mount;
    if (c === old) return;
    if (c) {
      if (this.boat) this.setBoat(null);
      this.mount = c;
      this.rolling = false; this.blocking = false; this.swimming = false; this.sliding = false; this.sprinting = false;
      this.aiming = false;
      this.vel.set(0, 0, 0);
      this.onGround = true;
      this._rideSpeed = 0;
      this._useCd = 0.25;
      this._seatOnMount();
    } else {
      this.mount = null;
      const mp = old.pos || this.pos;
      const r = (old.model && old.model.radius > 0 ? old.model.radius : (old.def && old.def.radius > 0 ? old.def.radius : 0.7));
      this._placeBeside(mp.x, mp.z, PLY_num(mp.y, this.pos.y), PLY_num(old.yaw, this.yaw), r + 0.85);
      this._rideSpeed = 0;
      this.sprinting = false;
      this._useCd = 0.25;
    }
    this._eqDirty = true;
  }

  // Called by the boat system's interaction. null = leave: steps onto the nearest shore / shallows (or into the water).
  setBoat(boat) {
    const b = boat || null;
    const old = this.boat;
    if (b === old) return;
    if (old) old.occupied = false;
    if (b) {
      if (this.mount) this._dismount();
      this.boat = b;
      b.occupied = true;
      this.rolling = false; this.blocking = false; this.swimming = false; this.sliding = false; this.sprinting = false;
      this.aiming = false;
      this.vel.set(0, 0, 0);
      this.onGround = true;
      this._useCd = 0.25;
      this._seatInBoat();
      PLY_sfx('step', 0.5, 0.8);
    } else {
      this.boat = null;
      const pos = this.pos, boats = G.boats, v = PLY_v2;
      v.copy(pos);
      if (boats && typeof boats.disembarkPoint === 'function') {
        const r = boats.disembarkPoint(old, v);
        if (r && r !== v && r.x === r.x && r.z === r.z) v.copy(r);
      }
      if (!(v.x === v.x) || !(v.z === v.z)) v.copy(pos);
      const g = this._groundAt(v.x, v.z, Math.max(PLY_num(v.y, 0), 0) + 0.5);
      const floatY = WATER_LEVEL - PLY_SWIM_DEPTH;
      this.vel.set(0, 0, 0);
      if (g < floatY - 0.03) {
        pos.set(v.x, floatY, v.z);
        this.swimming = true; this.onGround = false;
        this._plunge = 0.5;
        PLY_sfx('splash', 0.5);
      } else {
        pos.set(v.x, g, v.z);
        this.swimming = false; this.onGround = true;
        PLY_sfx(g < WATER_LEVEL - 0.08 ? 'splash' : 'land', 0.4);
      }
      this._ground = g;
      this._slope = 0;
      this._useCd = 0.25;
    }
    this._eqDirty = true;
  }

  // Camera-flat forward (unit, y = 0).
  getForward(target) {
    const t = target || new THREE.Vector3();
    return t.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
  }

  // Camera arm of the last frame as the terrain alone allows it (walls / roofs not applied): writes the pivot into o and
  // the unit direction pivot → lens into d, returns the length (0 before the first camera frame). Read-only for others.
  cameraArm(o, d) {
    o.copy(this._armO); d.copy(this._armD);
    return this._armLen;
  }

  // Camera ray for the bow and the build ghost.
  getAimOrigin(target) {
    const t = target || new THREE.Vector3();
    return t.copy(this._camPos);
  }

  getAimDir(target) {
    const t = target || new THREE.Vector3();
    return t.copy(this._aimDir);
  }

  // Syncs the visible gear with hotbar + equipment. Only touches the model when the visible set really changed.
  refreshModelEquipment() {
    this._eqDirty = false;
    if (!this.model) return;
    const it = this.heldItem();
    let hand = null;
    // rowing needs both hands — except for the torch, which stays lit in the fist (night sailing); nothing is held while swimming
    if (it && !this.swimming && (!this.boat || it.tool === 'torch') &&
      (it.type === 'tool' || it.type === 'weapon' || it.type === 'food' || it.type === 'drink')) hand = it.id;
    // v5: the equipped rune staff rides on the back (not while swimming)
    const mg = G.magic, ms = mg && mg.staff;
    const staff = !this.swimming && ms && typeof ms.id === 'string' ? ms.id : null;
    if ((!this._eqStaffInit || staff !== this._eqStaff) && typeof this.model.setStaff === 'function') {
      this._eqStaff = staff;
      this._eqStaffInit = true;
      this.model.setStaff(staff);
    }
    // v6 (§23.9): all 7 slots + upgrade levels; field-by-field compare (no allocation), the model is touched on change only
    const eq = this.equip, st = this._eqState, up = st.up;
    let same = this._eqInit && st.hand === hand;
    for (let i = 0; i < PLY_SLOTS.length; i++) {
      const k = PLY_SLOTS[i];
      const id = eq[k] || null;
      const m = this.equipMeta[k];
      const u = id && m ? clamp(m.up | 0, 0, 5) : 0;
      if (st[k] !== id || up[k] !== u) { same = false; st[k] = id; up[k] = u; }
    }
    if (same) return;
    st.hand = hand;
    this._eqInit = true;
    if (typeof this.model.setEquipment === 'function') this.model.setEquipment(st);
  }

  // Extension: move the player somewhere (debug / scripted events). Lands on the ground, camera snaps.
  teleport(x, z) {
    x = clamp(PLY_num(x, this.pos.x), -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT);
    z = clamp(PLY_num(z, this.pos.z), -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT);
    if (this.mount) this._dismount();
    if (this.boat) { this.boat.occupied = false; this.boat = null; }
    const g = this._groundAt(x, z, G.world.getHeight(x, z) + 0.5);
    const floatY = WATER_LEVEL - PLY_SWIM_DEPTH;
    this.pos.set(x, g < floatY ? floatY : g, z);
    this.swimming = g < floatY - 0.03;
    this.onGround = !this.swimming;
    this.vel.set(0, 0, 0);
    this.rolling = false;
    this._ground = g;
    this._slope = 0;
    this._camSnap = true;
    this._eqDirty = true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // v4: fast travel (world map)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Seconds since the player was last HIT (creature / projectile / plain applyDamage; 99 after load / respawn).
  // Fall damage and raw meat pause the regeneration (_sinceHurt) but are no fight, so they do not count here.
  timeSinceHurt() { return this._sinceHit; }

  // Whether the world map may send the player somewhere right now. Fresh { ok, reason } (German reason, '' when ok).
  canFastTravel() {
    let reason = '';
    if (this.dead) reason = 'Im Tod gibt es keine Reise.';
    else if (this.boat) reason = 'Nicht vom Boot aus – geh erst an Land.';
    else if (this.swimming || this._mountWading()) reason = 'Nicht im Wasser.';
    else if (G.building && G.building.active) reason = 'Beende zuerst den Baumodus.';
    else {
      const cb = G.combat;
      const fight = cb && typeof cb.inCombat === 'function' ? !!cb.inCombat() : this._sinceHit < PLY_TRAVEL_SAFE;
      if (fight) reason = 'Im Kampf ist keine Schnellreise möglich!';
    }
    return { ok: reason === '', reason };
  }

  // The ridden animal stands in water deeper than PLY_TRAVEL_WADE (a mammoth wades up to ≈ 2.3 m without the rider
  // swimming): counts as „im Wasser“ for fast travel. A mount on a deck / bridge above the water is not wading.
  _mountWading() {
    const m = this.mount, w = G.world;
    if (!m || !m.pos || !w || typeof w.getHeight !== 'function') return false;
    const h = PLY_num(w.getHeight(m.pos.x, m.pos.z), 0);
    return h < WATER_LEVEL - PLY_TRAVEL_WADE && PLY_num(m.pos.y, 0) < WATER_LEVEL + 0.1;
  }

  // Free standable spot for a body of radius rw (world) / rb (structures) within 8 m of (x, z): rings around the
  // target, first candidate ahead along yaw. Not in water, not on a cliff side, not pushed by trees / rocks /
  // village solids / own buildings. Result in this._tSpot; false if there is none.
  _findTravelSpot(x, z, yaw, rw, rb) {
    const w = G.world, bld = G.building, v = PLY_v2, out = this._tSpot;
    const canBld = !!bld && typeof bld.collide === 'function';
    const canFloor = !!bld && typeof bld.getFloorHeight === 'function';
    const canSlope = typeof w.getSlope === 'function';
    const canCol = typeof w.collide === 'function';
    for (let ri = 0; ri < PLY_TRAVEL_RINGS.length; ri++) {
      const r = PLY_TRAVEL_RINGS[ri];
      const n = r === 0 ? 1 : Math.max(8, Math.ceil(PLY_TAU * r / 0.9));
      for (let i = 0; i < n; i++) {
        const a = yaw + i * PLY_TAU / n;
        const cx = clamp(x + Math.sin(a) * r, -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT);
        const cz = clamp(z + Math.cos(a) * r, -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT);
        let h = PLY_num(w.getHeight(cx, cz), NaN);
        if (!(h === h)) continue;
        // a bed may stand on a foundation: probe upwards for the first floor above the terrain
        let floor = false;
        if (canFloor) {
          for (let k = 0; k <= 12; k++) {
            const f = bld.getFloorHeight(cx, cz, h + k * 0.5);
            if (f > h) { h = f; floor = true; break; }
          }
        }
        if (!floor) {
          if (h < WATER_LEVEL + 0.05) continue;                          // water / wet shallows
          if (canSlope && PLY_num(w.getSlope(cx, cz), 0) > 1.05) continue;
        }
        v.set(cx, h, cz);
        if (canCol) w.collide(v, rw);
        if (canBld) bld.collide(v, rb);
        const dx = v.x - cx, dz = v.z - cz;
        if (!(dx * dx + dz * dz < 1e-4)) continue;                         // something solid is here
        out.x = cx; out.y = h; out.z = cz;
        return true;
      }
    }
    return false;
  }

  // Moves the player (and the animal he rides) to a free spot within 8 m of (x, z). Re-checks canFastTravel().
  fastTravel(x, z, yaw = this.yaw) {
    if (!this.model) return false;
    if (!this.canFastTravel().ok) return false;
    x = PLY_num(x, NaN); z = PLY_num(z, NaN);
    if (!(x === x) || !(z === z)) return false;
    yaw = PLY_wrapAngle(PLY_num(yaw, this.yaw));
    const m = this.mount, pos = this.pos;
    let rw = PLY_RADIUS, rb = PLY_RADIUS;
    if (m) {
      const dr = m.def && m.def.radius > 0 ? m.def.radius : 0.7;
      rw = clamp(PLY_num(m.collR, dr * 0.6), PLY_RADIUS, 1.2);
      rb = clamp(PLY_num(m.bldR, rw), rw, 1.8);
    }
    if (!this._findTravelSpot(clamp(x, -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT), clamp(z, -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT), yaw, rw, rb)) {
      PLY_notify('Am Ziel ist kein freier Platz – die Reise ist nicht möglich.', 'warn');
      return false;
    }
    const s = this._tSpot;
    // not on the target itself (a bed, a crowded spot): face the target — the traveller looks at the bed / house and
    // the camera behind him stays clear of its walls (beds travel with yaw 0, which would face away from many huts)
    {
      const tx = clamp(x, -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT) - s.x, tz = clamp(z, -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT) - s.z;
      if (tx * tx + tz * tz > 1) yaw = Math.atan2(tx, tz);
    }
    const fromX = m && m.pos ? m.pos.x : pos.x, fromZ = m && m.pos ? m.pos.z : pos.z;
    if (m && m.pos) {
      // the animal travels along: put it down on the spot, all motion stopped, then reseat the rider
      m.pos.set(s.x, s.y, s.z);
      if (typeof m.groundY === 'number') m.groundY = s.y;
      if (typeof m.speed === 'number') m.speed = 0;
      if (typeof m.kx === 'number') m.kx = 0;
      if (typeof m.kz === 'number') m.kz = 0;
      if (typeof m.air === 'number') m.air = 0;
      if (typeof m.airV === 'number') m.airV = 0;
      if (typeof m.yawVel === 'number') m.yawVel = 0;
      if (typeof m._ayaw === 'number') m._ayaw = NaN;              // (structure guard: no "previous yaw" from the old place)
      m.yaw = yaw;
      if (m.model && m.model.group) m.model.group.rotation.y = yaw;
      this._seatOnMount();
      this._rideSpeed = 0;
    } else {
      pos.set(s.x, s.y, s.z);
      this.yaw = yaw;
      this._ground = s.y;
    }
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.onGround = true; this.swimming = false; this.drowning = false; this.sliding = false;
    this.rolling = false; this.sprinting = false;
    this._slope = 0; this._coyote = 0; this._jumpBuf = 0; this._rollBuf = 0; this._plunge = 0;
    this.interactTarget = null;
    // camera snapped behind the traveller
    this.camYaw = this.yaw;
    this._camSnap = true;
    this._trauma = 0;
    G.events.emit('playerTeleported', { fromX, fromZ, x: s.x, z: s.z });
    PLY_sfx('travel', 0.9);
    return true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // save / load
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  serialize() {
    const p = this.pos, m = this.mount, b = this.boat, a = this.attr, e = this.equip;
    // while riding, the saved position is the animal's spot on the ground (the seat is up in the air)
    const sx = m && m.pos ? m.pos.x : p.x, sy = m && m.pos ? m.pos.y : p.y, sz = m && m.pos ? m.pos.z : p.z;
    // v6: 7 slots (item ids) + equipMeta with only the non-default slots (omitted when there is none)
    const equip = {};
    let meta = null;
    for (let i = 0; i < PLY_SLOTS.length; i++) {
      const k = PLY_SLOTS[i];
      const id = e[k] || null;
      equip[k] = id;
      const em = this.equipMeta[k];
      if (!id || !em) continue;
      const u = em.up | 0, g = em.gem || null;
      if (u > 0 || g) {
        const o = {};
        if (u > 0) o.up = u;
        if (g) o.gem = g;
        (meta || (meta = {}))[k] = o;
      }
    }
    const out = {
      v: 1,
      pos: [PLY_num(sx, 0), PLY_num(sy, 0), PLY_num(sz, 0)],
      yaw: PLY_num(this.yaw, 0), camYaw: PLY_num(this.camYaw, 0), camPitch: PLY_num(this.camPitch, 0.24), zoom: PLY_num(this.zoom, 1),
      hp: this.hp, stamina: this.stamina, hunger: this.hunger, thirst: this.thirst,
      mana: Math.round(PLY_num(this.mana, 0) * 10) / 10,
      attr: { maxHp: a.maxHp, maxStamina: a.maxStamina, melee: a.melee, carry: a.carry },
      equip,
      hotbarIndex: this.hotbarIndex,
      ammoType: this.ammoType,
      spawn: this.spawn && PLY_num(this.spawn.x, null) !== null && PLY_num(this.spawn.z, null) !== null
        ? { x: this.spawn.x, z: this.spawn.z } : null,
      dead: this.dead,
      mountId: m && m.id !== undefined ? m.id : null,
      boatId: b && b.id !== undefined ? b.id : null
    };
    if (meta) out.equipMeta = meta;
    return out;
  }

  deserialize(d) {
    d = d && typeof d === 'object' ? d : {};
    const w = G.world;

    // ── clear dynamic state ──────────────────────────────────────────────────────────────────
    if (this.boat) this.boat.occupied = false;
    this.mount = null; this.boat = null;
    this.vel.set(0, 0, 0);
    this.rolling = false; this.blocking = false; this.sprinting = false; this.sliding = false; this.aiming = false;
    this.swimming = false; this.drowning = false; this.exhausted = false; this.cold = false; this.freezing = false;
    this._coldK = 0; this._wheelCd = 0; this._wheelGap = 1; this._wheelPend = 0; this._wheelBurst = 0; this._ctrlHold = -1;
    this.invulnerable = false; this.dead = false;
    this._iframes = 0; this._spawnProt = 0; this._stamDelay = 0; this._sinceHurt = 99; this._sinceHit = 99; this._useCd = 0.3; this._eatCd = 0;
    this._jumpBuf = 0; this._rollBuf = 0; this._rollCd = 0; this._coyote = 0; this._faceCam = 0; this._plunge = 0;
    this._coldTimer = 0; this._coldNoteCd = 0; this._xpAcc = 0; this._rideSpeed = 0; this._trauma = 0; this._slope = 0;
    this._warnHunger = 0; this._warnThirst = 0; this._warnCold = 0; this._warnDrown = 0;
    this._lowHunger = false; this._lowThirst = false;
    this.interactTarget = null; this._it.action = null;

    // ── attributes & stats ───────────────────────────────────────────────────────────────────
    const a = this.attr, da = d.attr && typeof d.attr === 'object' ? d.attr : {};
    a.maxHp = Math.max(1, PLY_num(da.maxHp, 100));
    a.maxStamina = Math.max(1, PLY_num(da.maxStamina, 100));
    a.melee = Math.max(0.1, PLY_num(da.melee, 1.0));
    a.carry = Math.max(1, PLY_num(da.carry, 120));
    this.hp = clamp(PLY_num(d.hp, a.maxHp), 0, a.maxHp);
    this.stamina = clamp(PLY_num(d.stamina, a.maxStamina), 0, a.maxStamina);
    this.hunger = clamp(PLY_num(d.hunger, 85), 0, 100);
    this.thirst = clamp(PLY_num(d.thirst, 80), 0, 100);
    // v5: mana — a save without it (v4 and older) starts full; maxMana() depends on G.magic, which loads after the
    // player, so the fill happens at the next update / 'loaded' (_manaFill)
    const dm = PLY_num(d.mana, NaN);
    if (dm === dm) { this.mana = clamp(dm, 0, 2000); this._manaFill = false; }
    else this._fillMana();

    // ── equipment / hotbar ───────────────────────────────────────────────────────────────────
    const de = d.equip && typeof d.equip === 'object' ? d.equip : {};
    const e = this.equip;
    // v6: 7 slots; an id is accepted only in its own slot; meta through GEAR.cleanInst; missing keys → empty
    // (v1–v5 saves: body / head / shield load unchanged, no equipMeta → +0, no gem)
    const dmeta = d.equipMeta && typeof d.equipMeta === 'object' ? d.equipMeta : {};
    for (let i = 0; i < PLY_SLOTS.length; i++) {
      const k = PLY_SLOTS[i];
      const id = typeof de[k] === 'string' && PLY_slotOf(de[k]) === k ? de[k] : null;
      e[k] = id;
      const sm = dmeta[k] && typeof dmeta[k] === 'object' ? dmeta[k] : null;
      PLY_cleanInto(this.equipMeta[k], id, sm ? sm.up : 0, sm ? sm.gem : null);
    }
    this.hotbarIndex = clamp(Math.floor(PLY_num(d.hotbarIndex, 0)), 0, 7);
    this.ammoType = d.ammoType === 'tranq_arrow' ? 'tranq_arrow' : 'arrow';
    const ds = d.spawn;
    this.spawn = ds && PLY_num(ds.x, null) !== null && PLY_num(ds.z, null) !== null ? { x: ds.x, z: ds.z } : null;
    this.zoom = clamp(PLY_num(d.zoom, 1), 0.6, 1.8);
    // v6: gear cache at once (no 'gearChanged' before 'loaded'), then the crafting stat sync (maxStamina / carry incl.
    // gear) — crafting restored itself before the inventory and the player, so it still had the old loadout
    this._gearSig = null;
    this._updateGear(false);
    this._gearDirty = false;

    // ── position ─────────────────────────────────────────────────────────────────────────────
    const sp = w.spawnPoint;
    const dp = Array.isArray(d.pos) ? d.pos : null;
    let x = dp ? PLY_num(dp[0], sp.x) : sp.x, z = dp ? PLY_num(dp[2], sp.z) : sp.z;
    x = clamp(x, -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT); z = clamp(z, -PLY_WORLD_LIMIT, PLY_WORLD_LIMIT);
    let y = dp ? PLY_num(dp[1], NaN) : NaN;
    const terrain = PLY_num(w.getHeight(x, z), 0);
    if (!(y === y)) y = terrain;
    const g = this._groundAt(x, z, y + 0.3);
    const floatY = WATER_LEVEL - PLY_SWIM_DEPTH;
    if (g < floatY - 0.03 && y <= floatY + 0.5) { y = floatY; this.swimming = true; this.onGround = false; }
    else {
      // keep a saved height above the terrain: it is a building floor that may not be restored yet (see _afterLoad)
      y = y > g && y - g < 40 ? y : g;
      this.onGround = true;
    }
    this.pos.set(x, y, z);
    this._ground = g;
    this.yaw = PLY_wrapAngle(PLY_num(d.yaw, Math.PI));
    this.camYaw = PLY_wrapAngle(PLY_num(d.camYaw, this.yaw));
    this.camPitch = clamp(PLY_num(d.camPitch, 0.24), PLY_PITCH_MIN, PLY_PITCH_MAX);

    this._pendingMount = d.mountId !== undefined ? d.mountId : null;
    this._pendingBoat = d.boatId !== undefined ? d.boatId : null;

    // a save written on the death screen continues at the respawn point
    if (d.dead || this.hp <= 0) this.respawn();

    this._camSnap = true;
    this._eqDirty = true;
    this._weightDirty = true;
    this._eqInit = false;
    if (this.model) this.refreshModelEquipment();
    G.events.emit('equipChanged');
    G.events.emit('hotbarChanged', this.hotbarIndex);
  }

  // 'loaded' fires after every system restored itself: get back into the saddle / onto the rowing bench.
  _afterLoad() {
    const mid = this._pendingMount, bid = this._pendingBoat;
    this._pendingMount = null; this._pendingBoat = null;
    const a = this.attr;
    if (this.hp > a.maxHp) this.hp = a.maxHp;
    if (this.stamina > a.maxStamina) this.stamina = a.maxStamina;
    this._clampMana();                                 // v5: G.magic is restored now → pending fill / cap with the real maxMana()
    // v6: every system is restored → tell listeners (magic, UI) about the loaded gear once
    this._updateGear(false);
    try { G.events.emit('gearChanged', this.gear); } catch (e) { /* a listener failed: the next change re-emits */ }
    this._weightDirty = true;
    this._eqDirty = true;
    if (!this.swimming && !this.dead) {
      // buildings are back now: settle on the floor / terrain that is really there
      const p = this.pos;
      const g = this._groundAt(p.x, p.z, p.y + 0.3);
      if (p.y < g || p.y - g < 0.7) p.y = g;
      this._ground = g;
    }
    try {
      if (mid !== null && mid !== undefined && !this.mount && !this.dead) {
        const cs = G.creatures, list = cs && cs.list;
        if (Array.isArray(list) && typeof cs.mount === 'function') {
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            if (!c || c.id !== mid) continue;
            // v4: elementals ride without a saddle → ask the creature (canRide), fall back to the v1 rule
            const ride = typeof c.canRide === 'function' ? !!c.canRide() : (c.tamed && c.saddled);
            if (ride && c.alive !== false) cs.mount(c);
            break;
          }
        }
      } else if (bid !== null && bid !== undefined && !this.boat && !this.dead) {
        const list = G.boats && G.boats.list;
        if (Array.isArray(list)) {
          for (let i = 0; i < list.length; i++) {
            if (list[i] && list[i].id === bid) { this.setBoat(list[i]); break; }
          }
        }
      }
    } catch (err) {
      console.error('[Player] could not restore mount/boat:', err);
    }
    this._camSnap = true;
  }
}
