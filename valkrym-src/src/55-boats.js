// VALKRYM — 55-boats.js
// BoatSystem: the Viking karve. Rowing physics with inertia (stroke-pulsed thrust, drag, side slip, speed-dependent
// turning), buoyancy on the sea swell (bob / pitch / roll springs), shore handling (the keel grounds in the shallows,
// the hull slides along coasts and can always back off), world bounds, wake foam + spray particles (two pooled
// InstancedMeshes), interaction, disembarking and save / load.
// TAG for private top-level helpers: BOT_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tuning
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BOT_TAU = Math.PI * 2;
const BOT_MAX_SPEED = 8;                  // m/s, steady state of full forward rowing
const BOT_ACC_FWD = 3.52;                 // m/s² stroke thrust forward (pulsed, see _step) …
const BOT_ACC_BACK = 1.43;                // … and backing water (≈ 4.4 m/s astern)
const BOT_DRAG_LIN = 0.16;                // 1/s   (crewed; an empty boat uses BOT_DRAG_IDLE)
const BOT_DRAG_IDLE = 0.5;
const BOT_DRAG_QUAD = 0.028;              // 1/m
const BOT_DRAG_SIDE = 3.4;                // 1/s   keel resistance against side slip
const BOT_BOUND = WORLD_SIZE / 2 - 20;    // boats stay within |x|,|z| < BOT_BOUND
const BOT_LIMIT = BOT_BOUND - 0.5;
const BOT_FLOAT = 0.06;                   // the hull rides this far above the mean wave height (keeps the floor boards dry)
const BOT_SEAT_Z = -0.9;                  // rowing bench on the keel line (local z)
const BOT_HULL_HALF = 3.1;                // half length of the keel line used for distance tests
const BOT_SWIM_Y = WATER_LEVEL - 1.38;    // where a swimmer's origin floats (see models notes)
const BOT_FOAM_N = 220;
const BOT_DROP_N = 150;
const BOT_FX_RANGE2 = 230 * 230;          // wake / spray are only simulated this close to the camera
const BOT_FAR2 = 170 * 170;               // resting boats beyond this distance bob at a reduced rate

// Hull probes: local x, local z, highest terrain tolerated under that point. The keel line needs 0.45 m of water;
// the profile rises towards the stems and the turn of the bilge, so the bow can nose into the shallows of a beach.
const BOT_PROBES = [
  0, 0, -0.45,
  0, 1.5, -0.45,
  0, -1.5, -0.45,
  0.95, 0.5, -0.3,
  -0.95, 0.5, -0.3,
  0.95, -1.0, -0.3,
  -0.95, -1.0, -0.3,
  0.6, 2.4, -0.33,
  -0.6, 2.4, -0.33,
  0.6, -2.4, -0.33,
  -0.6, -2.4, -0.33,
  0, 3.6, -0.14,
  0, -3.6, -0.14
];

// Sea swell used when the world does not offer waveHeight(): dirX, dirZ, k (rad/m), amplitude (m), omega (rad/s), phase.
const BOT_WAVES = [
  0.80, 0.60, BOT_TAU / 23, 0.20, 1.05, 0.0,
  -0.35, 0.937, BOT_TAU / 13.5, 0.12, 1.45, 1.7,
  0.96, -0.28, BOT_TAU / 7.6, 0.07, 2.0, 4.1,
  0.20, 0.98, BOT_TAU / 4.4, 0.035, 2.7, 2.6
];

const BOT_v1 = new THREE.Vector3();

function BOT_num(v, d) { v = +v; return v === v && v !== Infinity && v !== -Infinity ? v : d; }

function BOT_wrap(a) {
  if (a > Math.PI || a < -Math.PI) {
    a = (a + Math.PI) % BOT_TAU;
    if (a < 0) a += BOT_TAU;
    a -= Math.PI;
  }
  return a;
}

function BOT_round(v, m) { return Math.round(v * m) / m; }

function BOT_noRaycast() {}

// Greyscale alpha mask of a frothy foam patch (used as alphaMap: white = foam, black = nothing).
function BOT_paintFoam(ctx, w, h) {
  const rng = new SeededRNG(5511);
  const cx = w * 0.5, cy = h * 0.5, R = w * 0.5;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, 'rgba(255,255,255,0.50)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.36)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // bubbles and froth clumps
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) {
    const a = rng.next() * BOT_TAU, r = Math.sqrt(rng.next()) * R * 0.82;
    const rad = rng.range(1.2, 5.2) * (1 - 0.5 * r / R);
    ctx.fillStyle = 'rgba(255,255,255,' + rng.range(0.14, 0.5).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, rad, 0, BOT_TAU);
    ctx.fill();
  }
  // holes where the dark water shows through
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 30; i++) {
    const a = rng.next() * BOT_TAU, r = Math.sqrt(rng.next()) * R * 0.9;
    ctx.fillStyle = 'rgba(0,0,0,' + rng.range(0.3, 0.8).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, rng.range(1.5, 6), rng.range(1.2, 4), rng.next() * Math.PI, 0, BOT_TAU);
    ctx.fill();
  }
  // soft rim so the quad border never shows
  g = ctx.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 0.98);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// BoatSystem
// ─────────────────────────────────────────────────────────────────────────────────────────────
class BoatSystem {
  constructor() {
    this.list = [];                       // { id, model, pos, yaw, speed, occupied, … private _fields }
    this._nextId = 1;
    this._ready = false;
    this._time = 0;
    this._frame = 0;
    this._hasWave = false;                // G.world.waveHeight() available
    this._mstate = { speed: 0, rowing: false, turn: 0 };
    this._wx = 0; this._wz = 0;           // world position of the worst probe of the last _hullPen()
    this._fx = 0; this._fz = 0;           // result of _findWater()
    this._near = false;                   // the boat being stepped is close enough for particles
    this._boundNote = 0;
    this._hintShown = false;

    // interaction (one reused result object, see getInteractable)
    this._itBoat = null;
    this._it = {
      dist: 0,
      label: '[E] Karve besteigen',
      action: () => {
        const b = this._itBoat, p = G.player;
        if (b && p && !b.occupied && this.list.indexOf(b) >= 0) p.setBoat(b);
      }
    };

    // wake foam pool (flat quads on the water, ring buffer)
    this._foam = null; this._foamAlpha = null;
    this._fHead = 0; this._fLive = 0;
    this._fX = new Float32Array(BOT_FOAM_N); this._fZ = new Float32Array(BOT_FOAM_N);
    this._fVX = new Float32Array(BOT_FOAM_N); this._fVZ = new Float32Array(BOT_FOAM_N);
    this._fLife = new Float32Array(BOT_FOAM_N); this._fMax = new Float32Array(BOT_FOAM_N);
    this._fS0 = new Float32Array(BOT_FOAM_N); this._fS1 = new Float32Array(BOT_FOAM_N);
    this._fRot = new Float32Array(BOT_FOAM_N); this._fSpin = new Float32Array(BOT_FOAM_N);
    this._fA = new Float32Array(BOT_FOAM_N);

    // spray droplet pool
    this._drops = null;
    this._dHead = 0; this._dLive = 0;
    this._dX = new Float32Array(BOT_DROP_N); this._dY = new Float32Array(BOT_DROP_N); this._dZ = new Float32Array(BOT_DROP_N);
    this._dVX = new Float32Array(BOT_DROP_N); this._dVY = new Float32Array(BOT_DROP_N); this._dVZ = new Float32Array(BOT_DROP_N);
    this._dLife = new Float32Array(BOT_DROP_N); this._dMax = new Float32Array(BOT_DROP_N);
    this._dSize = new Float32Array(BOT_DROP_N);
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // setup
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  init() {
    if (this._ready) return;
    const scene = G.scene;
    this._hasWave = !!G.world && typeof G.world.waveHeight === 'function';

    // ── foam: instanced quads lying on the water, per-instance alpha, lit like the sea (dark at night)
    const tex = makeCanvasTexture(64, 64, BOT_paintFoam);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    const fGeo = new THREE.PlaneGeometry(1, 1);
    fGeo.rotateX(-Math.PI / 2);
    const alpha = new THREE.InstancedBufferAttribute(new Float32Array(BOT_FOAM_N), 1);
    alpha.setUsage(THREE.DynamicDrawUsage);
    fGeo.setAttribute('aBotAlpha', alpha);
    const fMat = new THREE.MeshLambertMaterial({ alphaMap: tex, transparent: true, depthWrite: false });
    fMat.color.setRGB(0.74, 0.80, 0.82);                      // same tone as the surf foam of the sea shader
    fMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aBotAlpha;\nvarying float vBotAlpha;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBotAlpha = aBotAlpha;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vBotAlpha;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vBotAlpha;');
    };
    fMat.customProgramCacheKey = () => 'bot-foam';
    const foam = new THREE.InstancedMesh(fGeo, fMat, BOT_FOAM_N);
    foam.name = 'boatFoam';
    foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    foam.count = 0;
    foam.frustumCulled = false;
    foam.castShadow = false; foam.receiveShadow = false;
    foam.renderOrder = 1;                                      // after the (transparent) sea
    foam.matrixAutoUpdate = false;
    foam.raycast = BOT_noRaycast;
    this._foam = foam;
    this._foamAlpha = alpha;

    // ── spray: tiny faceted droplets
    const dGeo = new THREE.OctahedronGeometry(1, 0);
    const drops = new THREE.InstancedMesh(dGeo, Mats.color(0xd3e1e6), BOT_DROP_N);
    drops.name = 'boatSpray';
    drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    drops.count = 0;
    drops.frustumCulled = false;
    drops.castShadow = false; drops.receiveShadow = false;
    drops.matrixAutoUpdate = false;
    drops.raycast = BOT_noRaycast;
    this._drops = drops;

    if (scene) {
      scene.add(foam, drops);
      for (let i = 0; i < this.list.length; i++) {             // boats created before init (should not happen)
        const g = this.list[i].model.group;
        if (!g.parent) scene.add(g);
      }
    }
    this._ready = true;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // sea helpers
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Height of the sea surface at a point (the world's swell if available, otherwise the same four waves).
  _wave(x, z) {
    const w = G.world;
    let h;
    if (this._hasWave) h = w.waveHeight(x, z);
    else {
      const t = this._time, W = BOT_WAVES;
      h = 0;
      for (let i = 0; i < W.length; i += 6) h += W[i + 3] * Math.sin((x * W[i] + z * W[i + 1]) * W[i + 2] + t * W[i + 4] + W[i + 5]);
      h = WATER_LEVEL + h * smoothstep(0.05, 3, -w.getHeight(x, z));
    }
    return h === h ? h : WATER_LEVEL;
  }

  // How far the sea bed pokes above the keel profile at pose (x, z, yaw) — ≤ 0 means the hull floats freely.
  // Leaves the world position of the worst probe in _wx / _wz.
  _hullPen(x, z, sy, cy) {
    const w = G.world, P = BOT_PROBES;
    let worst = -Infinity;
    for (let i = 0; i < P.length; i += 3) {
      const lx = P[i], lz = P[i + 1];
      const px = x + lx * cy + lz * sy, pz = z - lx * sy + lz * cy;
      let h = w.getHeight(px, pz);
      if (!(h === h)) h = 10;                                  // unknown ground counts as land
      const pen = h - P[i + 2];
      if (pen > worst) { worst = pen; this._wx = px; this._wz = pz; }
    }
    return worst;
  }

  // Nearest pose (same heading) around (x, z) where the hull floats freely. Result in _fx / _fz.
  _findWater(x, z, yaw) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    x = clamp(x, -BOT_LIMIT, BOT_LIMIT); z = clamp(z, -BOT_LIMIT, BOT_LIMIT);
    if (this._hullPen(x, z, sy, cy) <= -0.03) { this._fx = x; this._fz = z; return true; }
    for (let r = 1.5; r <= 120; r += 1.5) {
      const n = Math.min(40, 8 + Math.floor(r * 1.2));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * BOT_TAU + r * 0.37;
        const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
        if (px < -BOT_LIMIT || px > BOT_LIMIT || pz < -BOT_LIMIT || pz > BOT_LIMIT) continue;
        if (this._hullPen(px, pz, sy, cy) <= -0.03) { this._fx = px; this._fz = pz; return true; }
      }
    }
    this._fx = x; this._fz = z;
    return false;
  }

  _sfx(name, volume, pitch, pos) {
    const a = G.audio;
    if (a && typeof a.play === 'function') a.play(name, { volume, pitch, pos });
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // boats
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _create(x, z, yaw, id) {
    const model = Models.createBoat();
    const g = model.group;
    g.rotation.order = 'YXZ';                                  // yaw, then pitch, then roll about the keel
    const b = {
      id, model, pos: g.position, yaw, speed: 0, occupied: false,
      _slip: 0, _yawVel: 0,                                    // side slip (m/s, + = to port), yaw rate (rad/s)
      _vy: 0, _pitch: 0, _pv: 0, _roll: 0, _rv: 0, _heel: 0,   // buoyancy springs, heel compensation
      _pen: -5,                                                // cached hull penetration (see _hullPen)
      _ph: 0, _amp: 0, _sinPrev: 0,                            // stroke phase fallback / catch detection
      _wakeS: 0, _wakeB: 0, _spray: 0,                         // particle emission accumulators
      _hitCd: 0, _slamCd: 0,
      _driven: false, _wasOcc: false, _skip: 0
    };
    g.position.set(x, WATER_LEVEL + BOT_FLOAT, z);
    g.rotation.set(0, yaw, 0);
    b._pen = this._hullPen(x, z, Math.sin(yaw), Math.cos(yaw));
    g.position.y = this._wave(x, z) + BOT_FLOAT;
    this.list.push(b);
    if (G.scene) G.scene.add(g);
    return b;
  }

  // Launches a new karve at (x, z). A spot that is too shallow is moved to the nearest floating position.
  spawn(x, z, yaw = 0) {
    x = BOT_num(x, 0); z = BOT_num(z, 0); yaw = BOT_wrap(BOT_num(yaw, 0));
    this._findWater(x, z, yaw);
    const b = this._create(this._fx, this._fz, yaw, this._nextId++);
    if (this._ready && G.state.started) {
      // slips into the water with a splash and settles
      b.pos.y += 0.4;
      b._pv = -0.25;
      b._rv = rand(-0.5, 0.5);
      this._launchFx(b);
    }
    return b;
  }

  remove(boat) {
    const i = this.list.indexOf(boat);
    if (i < 0) return false;
    const p = G.player;
    if (p && p.boat === boat && typeof p.setBoat === 'function') p.setBoat(null);   // leaves while the hull still exists
    const k = this.list.indexOf(boat);
    if (k >= 0) this.list.splice(k, 1);
    boat.occupied = false;
    const g = boat.model.group;
    if (g.parent) g.parent.remove(g);                           // geometries / materials are shared between all boats
    if (this._itBoat === boat) this._itBoat = null;
    return true;
  }

  getSeatPosition(boat, target) {
    const t = target || new THREE.Vector3();
    if (!boat || !boat.model) return t;
    const seat = boat.model.seat;
    if (seat) seat.getWorldPosition(t);
    else t.copy(boat.pos);
    if (!(t.x === t.x) || !(t.y === t.y) || !(t.z === t.z)) t.copy(boat.pos);
    return t;
  }

  // Where a rower leaving the boat ends up: the closest standable ground (dry shore preferred, else wadeable
  // shallows) within ~7 m of the hull, otherwise in the water right beside the rowing bench.
  disembarkPoint(boat, target) {
    const t = target || new THREE.Vector3();
    if (!boat || !boat.pos) return t;
    const w = G.world, pos = boat.pos;
    const yaw = BOT_num(boat.yaw, 0), sy = Math.sin(yaw), cy = Math.cos(yaw);
    let best = Infinity, bx = 0, bz = 0, bh = 0;
    for (let lz = -10.5; lz <= 10.5; lz += 0.75) {
      const cz = lz < -BOT_HULL_HALF ? -BOT_HULL_HALF : (lz > BOT_HULL_HALF ? BOT_HULL_HALF : lz);
      const dzl = lz - cz, ds = lz - BOT_SEAT_Z;
      for (let lx = -8.25; lx <= 8.25; lx += 0.75) {
        const hd2 = lx * lx + dzl * dzl;                       // squared distance to the keel line
        if (hd2 < 3.06 || hd2 > 64) continue;                  // not inside the hull, not farther than ~7 m from it
        const x = pos.x + lx * cy + lz * sy, z = pos.z - lx * sy + lz * cy;
        const h = w.getHeight(x, z);
        if (!(h > -1.05) || h > 3.2) continue;                 // deeper = swimming, higher = a cliff
        let cost = Math.sqrt(lx * lx + ds * ds);
        if (h < -0.2) cost += 1.5 + (-0.2 - h) * 3;            // wet feet only if dry land is clearly farther away
        else if (h > 1.6) cost += (h - 1.6) * 1.5;
        if (cost < best) { best = cost; bx = x; bz = z; bh = h; }
      }
    }
    if (best < Infinity) {
      t.set(bx, bh, bz);
      if (w.collide(t, 0.45)) {                                // not inside a tree / rock / dock post
        const h = w.getHeight(t.x, t.z);
        if (h > -1.05 && h <= 3.6) t.y = h; else t.set(bx, bh, bz);
      }
      return t;
    }
    // open water: over the side next to the bench — the side with more room (lower ground)
    const px = pos.x + 1.9 * cy + BOT_SEAT_Z * sy, pz = pos.z - 1.9 * sy + BOT_SEAT_Z * cy;
    const qx = pos.x - 1.9 * cy + BOT_SEAT_Z * sy, qz = pos.z + 1.9 * sy + BOT_SEAT_Z * cy;
    let hp = w.getHeight(px, pz), hq = w.getHeight(qx, qz);
    if (!(hp === hp)) hp = 99;
    if (!(hq === hq)) hq = 99;
    if (hq < hp - 0.5 && hp > -1.05) t.set(qx, hq > BOT_SWIM_Y ? hq : BOT_SWIM_Y, qz);
    else t.set(px, hp > BOT_SWIM_Y ? hp : BOT_SWIM_Y, pz);
    return t;
  }

  // "[E] Karve besteigen" for the nearest free boat whose hull is within reach (≈ 4 m of the keel line).
  // Returns one reused object — read it immediately.
  getInteractable(pos) {
    const p = G.player;
    if (!pos || (p && (p.mount || p.boat))) return null;
    const list = this.list;
    let best = null, bestD = 3.25;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.occupied) continue;
      const dx = pos.x - b.pos.x, dz = pos.z - b.pos.z;
      if (dx * dx + dz * dz > 64) continue;
      const dy = pos.y - b.pos.y;
      if (dy > 3.5 || dy < -4.5) continue;                     // not from a cliff top far above
      const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw);
      const lz = dx * sy + dz * cy, lx = dx * cy - dz * sy;
      const cz = lz < -BOT_HULL_HALF ? -BOT_HULL_HALF : (lz > BOT_HULL_HALF ? BOT_HULL_HALF : lz);
      let d = Math.sqrt(lx * lx + (lz - cz) * (lz - cz)) - 0.95;   // distance to the planking
      if (d < 0) d = 0;
      if (d < bestD) { bestD = d; best = b; }
    }
    if (!best) return null;
    const it = this._it;
    this._itBoat = best;
    it.dist = bestD * 0.85 > 0.05 ? bestD * 0.85 : 0.05;
    return it;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // simulation
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Rowing input for a crewed boat (called by the player every frame while aboard, before update()).
  // forward −1..1 (W/S), turn −1..1 (+ = to port, yaw increases). Simulates the boat's whole step right away so
  // the rower's seat is in sync with the hull in the same frame.
  drive(boat, dt, forward, turn) {
    if (!boat || !boat.model || !this._ready) return;
    dt = BOT_num(dt, 0);
    if (!(dt > 0)) return;
    if (dt > 0.05) dt = 0.05;
    if (this.list.indexOf(boat) < 0) return;
    forward = clamp(BOT_num(forward, 0), -1, 1);
    turn = clamp(BOT_num(turn, 0), -1, 1);
    boat._driven = true;
    this._step(boat, dt, forward, turn, true);
  }

  update(dt) {
    if (!this._ready) return;
    dt = BOT_num(dt, 0);
    if (!(dt > 0)) return;
    if (dt > 0.05) dt = 0.05;
    this._time += dt;
    if (this._time > 36000) this._time -= 36000;
    this._frame = (this._frame + 1) & 0xffff;
    if (this._boundNote > 0) this._boundNote -= dt;

    const list = this.list, cam = G.camera;
    const fx = cam ? cam.position.x : 0, fz = cam ? cam.position.z : 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b._driven) { b._driven = false; b._skip = 0; continue; }     // already stepped by drive() this frame
      let sdt = dt;
      const dx = b.pos.x - fx, dz = b.pos.z - fz;
      if (dx * dx + dz * dz > BOT_FAR2 && !b.occupied && b.speed === 0 && b._slip === 0 && b._yawVel === 0 && b._pen <= 0) {
        // far away and at rest: bob at a quarter of the frame rate
        b._skip += dt;
        if (((this._frame + i) & 3) !== 0) continue;
        sdt = b._skip;
      }
      b._skip = 0;
      this._step(b, sdt, 0, 0, false);
    }
    if (list.length > 1) this._separate();
    this._updateFoam(dt);
    this._updateDrops(dt);
  }

  _step(b, dt, fwd, turn, driven) {
    const w = G.world, pos = b.pos, model = b.model;
    const pdt = dt > 0.05 ? 0.05 : dt;                         // physics step (dt can be larger for far, resting boats)
    let f = BOT_num(b.speed, 0), s = BOT_num(b._slip, 0), yaw = BOT_num(b.yaw, 0);
    if (!(pos.x === pos.x) || !(pos.z === pos.z)) { pos.x = BOT_num(pos.x, 0); pos.z = BOT_num(pos.z, 0); b._pen = 1; }
    const crewed = driven || b.occupied;
    let af = f < 0 ? -f : f;

    const cam = G.camera;
    if (cam) {
      const cx = pos.x - cam.position.x, cz = pos.z - cam.position.z;
      this._near = cx * cx + cz * cz < BOT_FX_RANGE2;
    } else this._near = true;

    if (b._hitCd > 0) b._hitCd -= pdt;
    if (b._slamCd > 0) b._slamCd -= pdt;

    // ── oars: the model owns the stroke phase; thrust and the catch sound follow it ────────────
    const rowing = driven && (fwd !== 0 || (turn !== 0 && af < 2.2));
    const ms = this._mstate;
    let strokeSpeed = f;
    if (rowing) strokeSpeed = (fwd < 0 ? -1 : 1) * (4.4 + 3.6 * (af < BOT_MAX_SPEED ? af / BOT_MAX_SPEED : 1));
    ms.speed = strokeSpeed; ms.rowing = rowing; ms.turn = turn;
    model.update(dt, ms);
    let ph = model.rowPhase, amp = model.rowAmp;
    if (typeof ph !== 'number' || typeof amp !== 'number' || !(ph === ph) || !(amp === amp)) {
      // model without the rowPhase extension: keep an own stroke clock
      b._ph += pdt * 3.6 * (rowing ? clamp(strokeSpeed / BOT_MAX_SPEED, -1, 1) : 0);
      if (b._ph > 6283.1853) b._ph -= 6283.1853; else if (b._ph < -6283.1853) b._ph += 6283.1853;
      b._amp = damp(b._amp, rowing ? 1 : 0, 5, pdt);
      ph = b._ph; amp = b._amp;
    }
    const sinPh = Math.sin(ph);
    if (rowing && amp > 0.3 && b._sinPrev < 0.25 && sinPh >= 0.25) this._strokeFx(b, fwd < 0 ? -1 : 1, fwd !== 0 ? 1 : 0.6);
    b._sinPrev = sinPh;

    // ── thrust (pulsed by the blades pulling through the water) + water resistance ──────────────
    if (fwd !== 0) {
      let acc = (fwd > 0 ? BOT_ACC_FWD : BOT_ACC_BACK) * (0.65 + 0.7 * (sinPh > 0 ? sinPh * amp : 0));
      if (fwd * f < 0) acc *= 1.8;                             // backing water brakes harder
      f += fwd * acc * pdt;
    }
    let k = 1 - ((crewed ? BOT_DRAG_LIN : BOT_DRAG_IDLE) + BOT_DRAG_QUAD * af) * pdt;
    f *= k > 0 ? k : 0;
    k = 1 - BOT_DRAG_SIDE * pdt;
    s *= k > 0 ? k : 0;
    af = f < 0 ? -f : f;

    // ── steering: the oars can pivot the hull at rest, the steering oar bites with speed, wide arcs at full pace
    const rate = 0.46 + 0.46 * smoothstep(0, 3, af) - 0.24 * smoothstep(4.5, 8, af);
    b._yawVel = damp(b._yawVel, turn * rate, driven ? 2.8 : 1.5, pdt);

    let sy = Math.sin(yaw), cy = Math.cos(yaw);
    let pen = b._pen;
    let moving = af > 0.004 || s > 0.004 || s < -0.004 || b._yawVel > 0.0015 || b._yawVel < -0.0015;

    // ── stuck on the bottom (spawned too shallow, pushed, loaded from an old save): slide back to deeper water
    if (pen > 0.02) {
      this._refloat(b, pdt);
      pen = b._pen;
      f *= 1 - 2 * pdt; s *= 1 - 2 * pdt;
    }

    if (!moving) {
      f = 0; s = 0; b._yawVel = 0;
    } else {
      let vx = sy * f + cy * s, vz = cy * f - sy * s;          // world velocity (forward F = (sy, cy), port P = (cy, −sy))
      const sp = Math.sqrt(vx * vx + vz * vz);

      // ── speed limits: shallows ahead (soft beaching) and the edge of the known world ──────────
      if (sp > 0.8) {
        let cap = BOT_MAX_SPEED + 0.8;
        const look = (1.6 + 0.3 * sp) / sp;
        const ahead = this._hullPen(pos.x + vx * look, pos.z + vz * look, sy, cy);
        if (ahead > -1.0 && ahead > pen - 0.02) cap = 1.1 + (cap - 1.1) * smoothstep(0, 1.0, -ahead);
        const ax = pos.x < 0 ? -pos.x : pos.x, az = pos.z < 0 ? -pos.z : pos.z;
        const margin = BOT_LIMIT - (ax > az ? ax : az);
        if (margin < 16) {
          const out = ax > az ? (pos.x < 0 ? -vx : vx) : (pos.z < 0 ? -vz : vz);
          if (out > 0) {
            const c2 = 0.6 + (BOT_MAX_SPEED + 0.2) * smoothstep(0, 16, margin);
            if (c2 < cap) cap = c2;
            if (margin < 8 && driven && this._boundNote <= 0) {
              this._boundNote = 14;
              const ui = G.ui;
              if (ui && typeof ui.notify === 'function') ui.notify('Schwere See und dichter Nebel – hier endet die bekannte Welt.', 'warn');
            }
          }
        }
        if (sp > cap) {
          const q = damp(sp, cap, 4.5, pdt) / sp;
          f *= q; s *= q; vx *= q; vz *= q;
        }
      }
      if (f > BOT_MAX_SPEED + 1) f = BOT_MAX_SPEED + 1; else if (f < -5.5) f = -5.5;
      if (s > 4) s = 4; else if (s < -4) s = -4;

      // ── heading (rejected if it would swing the hull onto the ground) ─────────────────────────
      const dpsi = b._yawVel * pdt;
      if (dpsi !== 0) {
        const ny = yaw + dpsi, nsy = Math.sin(ny), ncy = Math.cos(ny);
        const p2 = this._hullPen(pos.x, pos.z, nsy, ncy);
        if (p2 <= 0 || p2 < pen - 1e-6) {
          // the hull keeps its momentum while the heading swings: part of the way becomes side slip
          const cd = Math.cos(dpsi), sd = Math.sin(dpsi);
          const nf = f * cd + s * sd;
          s = s * cd - f * sd; f = nf;
          yaw = ny; sy = nsy; cy = ncy; pen = p2;
        } else {
          b._yawVel *= 0.3;
        }
      }

      // ── position: free water → move; shore → slide along it; otherwise the keel grounds ────────
      vx = sy * f + cy * s; vz = cy * f - sy * s;
      let impact = 0, hitX = 0, hitZ = 0;
      if (vx !== 0 || vz !== 0) {
        let nx = pos.x + vx * pdt, nz = pos.z + vz * pdt;
        let p2 = this._hullPen(nx, nz, sy, cy);
        if (p2 <= 0 || p2 < pen - 1e-6) {
          pos.x = nx; pos.z = nz; pen = p2;
        } else {
          hitX = this._wx; hitZ = this._wz;
          let moved = false;
          // uphill direction of the sea bed at the touching point
          const e = 0.6;
          let gx = w.getHeight(hitX + e, hitZ) - w.getHeight(hitX - e, hitZ);
          let gz = w.getHeight(hitX, hitZ + e) - w.getHeight(hitX, hitZ - e);
          const gl = Math.sqrt(gx * gx + gz * gz);
          if (gl > 1e-5) {
            gx /= gl; gz /= gl;
            const vn = vx * gx + vz * gz;
            if (vn > 0) {
              impact = vn;
              vx -= vn * gx; vz -= vn * gz;
              const fr = 1 - 2.2 * pdt;                        // the bilge drags along the bottom
              vx *= fr; vz *= fr;
              nx = pos.x + vx * pdt; nz = pos.z + vz * pdt;
              p2 = this._hullPen(nx, nz, sy, cy);
              if (p2 <= 0 || p2 < pen - 1e-6) {
                pos.x = nx; pos.z = nz; pen = p2; moved = true;
                // a glancing blow deflects the leading end along the shore
                const pn = cy * gx - sy * gz;
                b._yawVel -= pn * (vn < 3 ? vn : 3) * 0.9 * pdt * (f < 0 ? -1 : 1);
              }
            }
          }
          if (!moved) {
            if (impact === 0) impact = Math.sqrt(vx * vx + vz * vz);
            else impact = sp;
            vx = 0; vz = 0;
          }
          f = vx * sy + vz * cy; s = vx * cy - vz * sy;
        }
      }

      // ── solid things standing in the water (dock posts, rocks) ────────────────────────────────
      if (af > 0.05 || s > 0.05 || s < -0.05) {
        const v = BOT_v1;
        for (let c = -1; c <= 1; c++) {
          const off = c * 2.3, r = c === 0 ? 1.0 : 0.8;
          const ox = pos.x + sy * off, oz = pos.z + cy * off;
          v.set(ox, 0, oz);
          if (!w.collide(v, r)) continue;
          const dx = v.x - ox, dz = v.z - oz, dl = Math.sqrt(dx * dx + dz * dz);
          if (!(dl > 1e-5) || dl > 3) continue;
          const p3 = this._hullPen(pos.x + dx, pos.z + dz, sy, cy);
          if (p3 <= 0 || p3 < pen) { pos.x += dx; pos.z += dz; pen = p3; }
          const ux = dx / dl, uz = dz / dl;
          let wx = sy * f + cy * s, wz = cy * f - sy * s;
          const vn = wx * ux + wz * uz;
          if (vn < 0) {
            wx -= vn * ux; wz -= vn * uz;
            f = wx * sy + wz * cy; s = wx * cy - wz * sy;
            if (-vn > impact) { impact = -vn; hitX = ox - ux * r; hitZ = oz - uz * r; }
          }
        }
      }

      // ── world bounds ──────────────────────────────────────────────────────────────────────────
      if (pos.x > BOT_LIMIT || pos.x < -BOT_LIMIT || pos.z > BOT_LIMIT || pos.z < -BOT_LIMIT) {
        pos.x = clamp(pos.x, -BOT_LIMIT, BOT_LIMIT); pos.z = clamp(pos.z, -BOT_LIMIT, BOT_LIMIT);
        f *= 0.5; s = 0;
        pen = this._hullPen(pos.x, pos.z, sy, cy);
      }

      // ── thump: hull meets ground ──────────────────────────────────────────────────────────────
      if (impact > 1.3 && b._hitCd <= 0) {
        b._hitCd = 0.9;
        const q = impact > 7 ? 1 : impact / 7;
        b._pv -= (f >= 0 ? 1 : -1) * 0.5 * q;                  // the leading end lifts
        b._rv += rand(-0.4, 0.4) * q;
        b._vy += 0.5 * q;
        this._sfx('splash', 0.3 + 0.6 * q, 0.7, pos);
        if (this._near) {
          const n = 5 + Math.floor(q * 9);
          for (let i = 0; i < n; i++) {
            this._emitDrop(hitX + rand(-0.5, 0.5), WATER_LEVEL + 0.05, hitZ + rand(-0.5, 0.5),
              rand(-1.6, 1.6), rand(1.4, 3.2) * (0.6 + q), rand(-1.6, 1.6), rand(0.5, 0.9), rand(0.04, 0.085));
          }
          this._emitFoam(hitX, hitZ, 0, 0, rand(1.6, 2.4), 0.7, 2.0, 0.55);
        }
      }
    }

    b.yaw = BOT_wrap(yaw);
    b.speed = f === f ? f : 0;
    b._slip = s === s ? s : 0;
    b._pen = pen;
    if (!(b._yawVel === b._yawVel)) b._yawVel = 0;

    this._pose(b, pdt, sy, cy);
    if (this._near && (f > 0.5 || f < -0.5)) this._wake(b, pdt, sy, cy);
  }

  // Hull aground: creep towards deeper water (or, on dry land, jump to the nearest floating spot).
  _refloat(b, dt) {
    const pos = b.pos, sy = Math.sin(b.yaw), cy = Math.cos(b.yaw);
    let best = b._pen, bx = 0, bz = 0;
    for (let i = 0; i < 8; i++) {
      const a = i * 0.78539816, dx = Math.sin(a), dz = Math.cos(a);
      const p = this._hullPen(pos.x + dx * 0.6, pos.z + dz * 0.6, sy, cy);
      if (p < best - 1e-4) { best = p; bx = dx; bz = dz; }
    }
    if (bx !== 0 || bz !== 0) {
      const step = 1.4 * dt < 0.6 ? 1.4 * dt : 0.6;
      pos.x = clamp(pos.x + bx * step, -BOT_LIMIT, BOT_LIMIT);
      pos.z = clamp(pos.z + bz * step, -BOT_LIMIT, BOT_LIMIT);
      b._pen = this._hullPen(pos.x, pos.z, sy, cy);
    } else if (this._findWater(pos.x, pos.z, b.yaw)) {
      pos.x = this._fx; pos.z = this._fz;
      b._pen = this._hullPen(pos.x, pos.z, sy, cy);
      pos.y = this._wave(pos.x, pos.z) + BOT_FLOAT;
      b._vy = 0;
    }
  }

  // Buoyancy: the hull follows the swell under bow / stern / both beams through three damped springs.
  _pose(b, dt, sy, cy) {
    const pos = b.pos, f = b.speed;
    const hB = this._wave(pos.x + sy * 2.6, pos.z + cy * 2.6), hS = this._wave(pos.x - sy * 2.6, pos.z - cy * 2.6);
    const hP = this._wave(pos.x + cy * 0.85, pos.z - sy * 0.85), hQ = this._wave(pos.x - cy * 0.85, pos.z + sy * 0.85);
    const yT = (hB + hS + hP + hQ) * 0.25 + BOT_FLOAT;
    const k = f > BOT_MAX_SPEED ? 1 : (f < -BOT_MAX_SPEED ? -1 : f / BOT_MAX_SPEED);
    const pitchT = (hS - hB) / 5.2 - 0.012 * k;                // bow lifts a little with speed
    let lean = 0.2 * b._yawVel * (k < 0 ? -k : k);             // roll into the turn (port turn → port side down)
    if (lean > 0.09) lean = 0.09; else if (lean < -0.09) lean = -0.09;
    // the model heels its inner hull outwards by turn · |speed / 8| · 0.07 on its own → cancel that, then lean inwards
    const ms = this._mstate;
    let mk = ms.speed / BOT_MAX_SPEED;
    if (mk < 0) mk = -mk;
    b._heel = damp(b._heel, ms.turn * (mk < 1 ? mk : 1) * 0.07, 3, dt);
    const rollT = (hP - hQ) / 1.7 * 0.7 - lean - b._heel;

    // boarding / leaving rocks the boat
    if (b.occupied !== b._wasOcc) {
      b._wasOcc = !!b.occupied;
      b._rv += (Math.random() < 0.5 ? -1 : 1) * 0.42;
      b._vy -= 0.28;
      if (b.occupied && !this._hintShown && G.state.started) {
        this._hintShown = true;
        const ui = G.ui;
        if (ui && typeof ui.notify === 'function') ui.notify('Karve: WASD rudert in Blickrichtung · S allein rudert rückwärts · E verlassen', 'info');
      }
    }

    let y = pos.y;
    b._vy += ((yT - y) * 38 - b._vy * 7) * dt;
    y += b._vy * dt;
    b._pv += ((pitchT - b._pitch) * 30 - b._pv * 6.5) * dt;
    b._pitch += b._pv * dt;
    b._rv += ((rollT - b._roll) * 24 - b._rv * 5.4) * dt;
    b._roll += b._rv * dt;

    if (!(y === y) || y > WATER_LEVEL + 2.5 || y < WATER_LEVEL - 1.5) { y = yT === yT ? yT : WATER_LEVEL; b._vy = 0; }
    if (!(b._pitch === b._pitch) || b._pitch > 0.35 || b._pitch < -0.35) { b._pitch = clamp(BOT_num(b._pitch, 0), -0.35, 0.35); b._pv = 0; }
    if (!(b._roll === b._roll) || b._roll > 0.26 || b._roll < -0.26) { b._roll = clamp(BOT_num(b._roll, 0), -0.26, 0.26); b._rv = 0; }
    if (!(b._vy === b._vy)) b._vy = 0;
    if (!(b._pv === b._pv)) b._pv = 0;
    if (!(b._rv === b._rv)) b._rv = 0;

    pos.y = y;
    b.model.group.rotation.set(b._pitch, b.yaw, b._roll);

    // the bow slamming into a wave at speed throws spray
    if (f > 4 && b._pv > 0.13 && b._slamCd <= 0 && this._near) {
      b._slamCd = 1.6 + Math.random() * 1.6;
      const q = (f - 4) / 4;
      this._sfx('splash', 0.16 + 0.2 * q, 1.25 + Math.random() * 0.2, pos);
      const bx = pos.x + sy * 3.0, bz = pos.z + cy * 3.0;
      for (let i = 0; i < 12; i++) {
        const side = (i & 1) ? 1 : -1, o = rand(0.9, 2.6) * side;
        this._emitDrop(bx + cy * side * 0.3, y + 0.1, bz - sy * side * 0.3,
          cy * o + sy * f * 0.55, rand(1.6, 3.4), -sy * o + cy * f * 0.55, rand(0.55, 0.9), rand(0.04, 0.08));
      }
      this._emitFoam(bx, bz, sy * f * 0.25, cy * f * 0.25, rand(1.6, 2.2), 0.8, 2.4, 0.6);
    }
  }

  // Blades catch the water: sound, two foam swirls where the oars dipped, a few drops.
  _strokeFx(b, dir, strength) {
    const pos = b.pos, f = b.speed, af = f < 0 ? -f : f;
    this._sfx('row', (0.45 + 0.35 * (af < BOT_MAX_SPEED ? af / BOT_MAX_SPEED : 1)) * strength, 0.92 + Math.random() * 0.16, pos);
    if (!this._near) return;
    const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw);
    const lz = -0.5 + dir * 0.8;
    for (let side = -1; side <= 1; side += 2) {
      const lx = side * 2.95;
      const x = pos.x + lx * cy + lz * sy, z = pos.z - lx * sy + lz * cy;
      this._emitFoam(x, z, sy * f * 0.12, cy * f * 0.12, rand(1.9, 2.6), 0.4, 1.25, 0.5 * strength);
      for (let i = 0; i < 3; i++) {
        this._emitDrop(x + rand(-0.15, 0.15), WATER_LEVEL + 0.04, z + rand(-0.15, 0.15),
          cy * side * rand(0.1, 0.9) - sy * dir * rand(0.3, 1.2), rand(0.9, 1.9), -sy * side * rand(0.1, 0.9) - cy * dir * rand(0.3, 1.2),
          rand(0.35, 0.6), rand(0.025, 0.05));
      }
    }
  }

  // V-shaped wake: turbulence behind the trailing end, a bow wave rolling off both sides of the leading end, spray.
  _wake(b, dt, sy, cy) {
    const pos = b.pos, f = b.speed, af = f < 0 ? -f : f, dir = f < 0 ? -1 : 1;
    const d = af * dt, q = smoothstep(0.5, 5.5, af);
    b._wakeS += d;
    if (b._wakeS >= 0.62) {
      b._wakeS = b._wakeS > 1.24 ? 0 : b._wakeS - 0.62;
      const lx = rand(-0.28, 0.28), lz = -dir * 3.25, o = rand(-0.22, 0.22);
      this._emitFoam(pos.x + lx * cy + lz * sy, pos.z - lx * sy + lz * cy,
        cy * o + sy * f * 0.05, -sy * o + cy * f * 0.05, rand(2.8, 4.0), 0.8, 2.0 + q * 1.1, 0.3 + 0.42 * q);
    }
    b._wakeB += d;
    if (b._wakeB >= 0.78) {
      b._wakeB = b._wakeB > 1.56 ? 0 : b._wakeB - 0.78;
      const lz = dir * 2.7;
      for (let side = -1; side <= 1; side += 2) {
        const lx = side * 0.52, o = side * (0.75 + 0.95 * q) * rand(0.85, 1.15);
        this._emitFoam(pos.x + lx * cy + lz * sy, pos.z - lx * sy + lz * cy,
          cy * o + sy * f * 0.12, -sy * o + cy * f * 0.12, rand(2.1, 3.1), 0.5, 1.5 + q * 0.8, 0.26 + 0.44 * q);
      }
    }
    if (af > 3.2) {
      b._spray += (af - 3.2) * 3.2 * dt;
      while (b._spray >= 1) {
        b._spray -= 1;
        const side = Math.random() < 0.5 ? -1 : 1, lx = side * 0.3, lz = dir * 3.05;
        const o = side * rand(0.7, 2.0), fw = f * 0.5 + dir * rand(0, 1);
        this._emitDrop(pos.x + lx * cy + lz * sy, pos.y + 0.12, pos.z - lx * sy + lz * cy,
          cy * o + sy * fw, rand(1.1, 2.5), -sy * o + cy * fw, rand(0.45, 0.75), rand(0.03, 0.06));
      }
    } else b._spray = 0;
  }

  _launchFx(b) {
    const pos = b.pos, sy = Math.sin(b.yaw), cy = Math.cos(b.yaw);
    this._sfx('splash', 0.6, 0.8, pos);                        // (the building system adds its own launch sounds)
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * BOT_TAU;
      const lx = Math.cos(a) * 1.15, lz = Math.sin(a) * 3.4;
      const x = pos.x + lx * cy + lz * sy, z = pos.z - lx * sy + lz * cy;
      const ox = lx * 1.1, oz = lz * 0.28;
      this._emitDrop(x, WATER_LEVEL + 0.05, z, (ox * cy + oz * sy) * rand(0.7, 1.4), rand(1.8, 4.2), (-ox * sy + oz * cy) * rand(0.7, 1.4),
        rand(0.6, 1.0), rand(0.045, 0.09));
      if ((i & 1) === 0) this._emitFoam(x, z, (ox * cy + oz * sy) * 0.6, (-ox * sy + oz * cy) * 0.6, rand(2.2, 3.4), 0.8, 2.6, 0.6);
    }
  }

  // Two hulls never overlap: closest points of the two keel lines, the lighter (empty) boat yields more.
  _separate() {
    const list = this.list, n = list.length, H = 2.6, MIN = 2.0;
    for (let i = 0; i < n - 1; i++) {
      const a = list[i];
      for (let j = i + 1; j < n; j++) {
        const b = list[j];
        const rx = a.pos.x - b.pos.x, rz = a.pos.z - b.pos.z;
        if (rx * rx + rz * rz > 55) continue;                  // farther apart than both half lengths + beam
        // segments A(s) = a + Fa·u, B(t) = b + Fb·v with u, v in −H..H
        const ax = Math.sin(a.yaw), az = Math.cos(a.yaw), bx = Math.sin(b.yaw), bz = Math.cos(b.yaw);
        const dot = ax * bx + az * bz, c = ax * rx + az * rz, f = bx * rx + bz * rz;
        const den = 1 - dot * dot;
        let u = den > 1e-6 ? clamp((dot * f - c) / den, -H, H) : 0;
        let v = dot * u + f;
        if (v < -H) { v = -H; u = clamp(-dot * H - c, -H, H); }
        else if (v > H) { v = H; u = clamp(dot * H - c, -H, H); }
        let ex = (b.pos.x + bx * v) - (a.pos.x + ax * u), ez = (b.pos.z + bz * v) - (a.pos.z + az * u);
        let d = Math.sqrt(ex * ex + ez * ez);
        if (d >= MIN) continue;
        if (d < 0.05) {
          // keel lines cross: part along the line between the two centres (or any direction if they coincide)
          ex = -rx; ez = -rz; d = Math.sqrt(ex * ex + ez * ez);
          if (d < 0.05) { ex = az; ez = -ax; d = 1; }
          ex /= d; ez /= d; d = 0;
        } else { ex /= d; ez /= d; }
        let push = MIN - d;
        if (push > 0.12) push = 0.12;                          // ease apart instead of popping
        const wa = a.occupied === b.occupied ? 0.5 : (a.occupied ? 0.15 : 0.85);
        this._shift(a, -ex * push * wa, -ez * push * wa);
        this._shift(b, ex * push * (1 - wa), ez * push * (1 - wa));
        a.speed *= 0.96; b.speed *= 0.96;
      }
    }
  }

  _shift(b, dx, dz) {
    const pos = b.pos, sy = Math.sin(b.yaw), cy = Math.cos(b.yaw);
    const nx = clamp(pos.x + dx, -BOT_LIMIT, BOT_LIMIT), nz = clamp(pos.z + dz, -BOT_LIMIT, BOT_LIMIT);
    const p = this._hullPen(nx, nz, sy, cy);
    if (p <= 0 || p < b._pen - 1e-6) { pos.x = nx; pos.z = nz; b._pen = p; }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // particles
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _emitFoam(x, z, vx, vz, life, s0, s1, alpha) {
    if (!(x === x) || !(z === z) || !(life > 0)) return;
    const i = this._fHead;
    this._fHead = (i + 1) % BOT_FOAM_N;
    this._fX[i] = x; this._fZ[i] = z; this._fVX[i] = vx; this._fVZ[i] = vz;
    this._fLife[i] = life; this._fMax[i] = life;
    this._fS0[i] = s0; this._fS1[i] = s1;
    this._fRot[i] = Math.random() * BOT_TAU; this._fSpin[i] = rand(-0.35, 0.35);
    this._fA[i] = alpha;
    this._fLive = BOT_FOAM_N;                                  // "something may be alive" (exact count is found in update)
  }

  _emitDrop(x, y, z, vx, vy, vz, life, size) {
    if (!(x === x) || !(y === y) || !(z === z) || !(life > 0)) return;
    const i = this._dHead;
    this._dHead = (i + 1) % BOT_DROP_N;
    this._dX[i] = x; this._dY[i] = y; this._dZ[i] = z;
    this._dVX[i] = vx; this._dVY[i] = vy; this._dVZ[i] = vz;
    this._dLife[i] = life; this._dMax[i] = life; this._dSize[i] = size;
    this._dLive = BOT_DROP_N;
  }

  _updateFoam(dt) {
    const mesh = this._foam;
    if (this._fLive === 0) { if (mesh.count !== 0) mesh.count = 0; return; }
    const m = mesh.instanceMatrix.array, al = this._foamAlpha.array;
    const X = this._fX, Z = this._fZ, VX = this._fVX, VZ = this._fVZ, L = this._fLife, M = this._fMax;
    const S0 = this._fS0, S1 = this._fS1, R = this._fRot, SP = this._fSpin, A = this._fA;
    const drag = 1 - 0.6 * dt;
    let n = 0;
    for (let i = 0; i < BOT_FOAM_N; i++) {
      let life = L[i];
      if (!(life > 0)) continue;
      life -= dt;
      L[i] = life;
      if (life <= 0) continue;
      const t = 1 - life / M[i], u = 1 - t;
      const x = (X[i] += VX[i] * dt), z = (Z[i] += VZ[i] * dt);
      VX[i] *= drag; VZ[i] *= drag;
      const rot = (R[i] += SP[i] * dt);
      const size = S0[i] + (S1[i] - S0[i]) * (1 - u * u);
      const c = Math.cos(rot) * size, s = Math.sin(rot) * size;
      const o = n * 16;
      m[o] = c; m[o + 1] = 0; m[o + 2] = -s; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = s; m[o + 9] = 0; m[o + 10] = c; m[o + 11] = 0;
      m[o + 12] = x; m[o + 13] = this._wave(x, z) + 0.04; m[o + 14] = z; m[o + 15] = 1;
      al[n] = A[i] * (t < 0.12 ? t / 0.12 : 1) * u * Math.sqrt(u);
      n++;
    }
    this._fLive = n;
    mesh.count = n;
    if (n > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      this._foamAlpha.needsUpdate = true;
    }
  }

  _updateDrops(dt) {
    const mesh = this._drops;
    if (this._dLive === 0) { if (mesh.count !== 0) mesh.count = 0; return; }
    const m = mesh.instanceMatrix.array;
    const X = this._dX, Y = this._dY, Z = this._dZ, VX = this._dVX, VY = this._dVY, VZ = this._dVZ;
    const L = this._dLife, M = this._dMax, S = this._dSize;
    const g = 9.2 * dt, floor = WATER_LEVEL - 0.12;
    let n = 0;
    for (let i = 0; i < BOT_DROP_N; i++) {
      let life = L[i];
      if (!(life > 0)) continue;
      life -= dt;
      const vy = (VY[i] -= g);
      const x = (X[i] += VX[i] * dt), y = (Y[i] += vy * dt), z = (Z[i] += VZ[i] * dt);
      if (life <= 0 || (y < floor && vy < 0)) { L[i] = 0; continue; }
      L[i] = life;
      const u = life / M[i];
      const sc = S[i] * (u > 0.5 ? 1 : u * 2);
      const o = n * 16;
      m[o] = sc; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = sc * 1.5; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = sc; m[o + 11] = 0;
      m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
      n++;
    }
    this._dLive = n;
    mesh.count = n;
    if (n > 0) mesh.instanceMatrix.needsUpdate = true;
  }

  _clearParticles() {
    this._fLife.fill(0); this._dLife.fill(0);
    this._fLive = 0; this._dLive = 0;
    if (this._foam) this._foam.count = 0;
    if (this._drops) this._drops.count = 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // save / load
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  serialize() {
    const out = [];
    for (let i = 0; i < this.list.length; i++) {
      const b = this.list[i];
      out.push({
        id: b.id,
        x: BOT_round(BOT_num(b.pos.x, 0), 1000), z: BOT_round(BOT_num(b.pos.z, 0), 1000),
        yaw: BOT_round(BOT_num(b.yaw, 0), 10000),
        occ: b.occupied ? 1 : 0
      });
    }
    return { v: 1, next: this._nextId, list: out };
  }

  deserialize(d) {
    // ── clear the fleet (the player is re-seated below, not thrown overboard) ──────────────────
    const old = this.list;
    for (let i = 0; i < old.length; i++) {
      const g = old[i].model.group;
      if (g.parent) g.parent.remove(g);
    }
    this.list = [];
    this._itBoat = null;
    this._nextId = 1;
    this._clearParticles();

    const src = Array.isArray(d) ? d : (d && Array.isArray(d.list) ? d.list : (d && Array.isArray(d.boats) ? d.boats : null));
    const seen = new Set();
    let maxId = 0, crew = null;
    if (src) {
      for (let i = 0; i < src.length && this.list.length < 64; i++) {
        const e = src[i];
        if (!e || typeof e !== 'object') continue;
        const pe = e.pos;
        let x = BOT_num(e.x, NaN), z = BOT_num(e.z, NaN);
        if (!(x === x) && pe) x = BOT_num(Array.isArray(pe) ? pe[0] : pe.x, NaN);
        if (!(z === z) && pe) z = BOT_num(Array.isArray(pe) ? pe[pe.length - 1] : pe.z, NaN);
        if (!(x === x) || !(z === z)) continue;
        const yaw = BOT_wrap(BOT_num(e.yaw, 0));
        let id = Math.floor(BOT_num(e.id, 0));
        if (!(id > 0) || seen.has(id)) id = 0;
        // v2: a karve saved where the Kattegat harbour is now (pier, longships) is moved out of the village's waters first
        const w = G.world, v = w && w.village;
        if (v && typeof w.inSafeZone === 'function' && w.inSafeZone(x, z)) {
          let dx = x - v.x, dz = z - v.z;
          const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
          for (let k = 0; k < 60 && w.inSafeZone(x, z); k++) { x += dx * 3; z += dz * 3; }
        }
        this._findWater(x, z, yaw);                            // a boat saved on (now) dry ground goes back to sea
        const b = this._create(this._fx, this._fz, yaw, id);
        if (id > 0) { seen.add(id); if (id > maxId) maxId = id; }
        if (e.occ && !crew) crew = b;
      }
    }
    for (let i = 0; i < this.list.length; i++) {              // entries without a (unique) id get fresh ones
      if (!(this.list[i].id > 0)) this.list[i].id = ++maxId;
    }
    const next = d && !Array.isArray(d) ? Math.floor(BOT_num(d.next, 0)) : 0;
    this._nextId = next > maxId ? next : maxId + 1;

    // ── the rower ───────────────────────────────────────────────────────────────────────────────
    // Whatever the order in which the save system restores player and boats, he ends up on the right bench.
    const p = G.player;
    if (p && typeof p.setBoat === 'function') {
      try {
        const pb = p.boat;
        if (pb && this.list.indexOf(pb) < 0) {
          // he sits in a hull that no longer exists → same boat of the new fleet, or over the side
          let nb = null;
          for (let i = 0; i < this.list.length; i++) if (this.list[i].id === pb.id) { nb = this.list[i]; break; }
          p.setBoat(nb);
        } else if (!pb && crew && !p.dead && !p.mount && p.pos) {
          // the player was restored first (boat list still empty then) and floats at his saved bench position
          const dx = p.pos.x - crew.pos.x, dz = p.pos.z - crew.pos.z;
          if (dx * dx + dz * dz < 16) p.setBoat(crew);
        }
      } catch (err) {
        console.error('[Boats] could not re-seat the player:', err);
      }
    }
  }
}
