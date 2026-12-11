// VALKRYM — 30-models.js
// Procedural low-poly models: the Viking, the six creatures, the karve, held items, arrows.
// v2 (CONTRACT §19.7): the Kattegat outpost — village props (createVillageProp), longships, villagers, five more held items.
// Pure factories (no scene / G access). Every model: forward = +Z, up = +Y, ground contact at y = 0.
// Static primitives of one rigid part are merged per material into ONE multi-material mesh; the merged geometries are
// cached at module level (keyed by model + part) and shared between all instances.
// TAG for private top-level helpers: MDL_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Caches & scratch objects
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MDL_GEO = new Map();            // key → { geometry, materials[] }
const MDL_VAR = new Map();            // material variants (tinted / double-sided clones of Mats materials)
const MDL_TAU = Math.PI * 2;
const MDL_HPI = Math.PI / 2;
const MDL_TILE = 0.8;                 // metres covered by one texture tile
const MDL_NOSTATE = Object.freeze({});
const MDL_m4 = new THREE.Matrix4();
const MDL_q = new THREE.Quaternion();
const MDL_eu = new THREE.Euler();
const MDL_p = new THREE.Vector3();
const MDL_sc = new THREE.Vector3();
const MDL_a = new THREE.Vector3();
const MDL_b = new THREE.Vector3();
const MDL_c = new THREE.Vector3();
const MDL_Y = new THREE.Vector3(0, 1, 0);
const MDL_WHITE = new THREE.Color(0xffffff);

// Cached clone of a Mats material with a colour tint (optionally brightened beyond 1) and/or double-sided rendering.
function MDL_variant(name, hex, doubleSide, boost) {
  const hasHex = hex !== undefined && hex !== null;
  const key = name + '|' + (hasHex ? hex : '-') + '|' + (doubleSide ? 1 : 0) + '|' + (boost || 1);
  let m = MDL_VAR.get(key);
  if (!m) {
    m = Mats.get(name).clone();
    if (hasHex) m.color.set(hex);
    if (boost) m.color.multiplyScalar(boost);
    if (doubleSide) m.side = THREE.DoubleSide;
    m.name = key;
    MDL_VAR.set(key, m);
  }
  return m;
}

function MDL_ease(x) { x = x < 0 ? 0 : (x > 1 ? 1 : x); return x * x * (3 - 2 * x); }

// Smooth 0→1→0 window: rises between a..b, falls between c..d.
function MDL_win(x, a, b, c, d) { return smoothstep(a, b, x) * (1 - smoothstep(c, d, x)); }

function MDL_cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
}

function MDL_wrapUV(r, k) { return Math.max(1, Math.round(MDL_TAU * r / MDL_TILE * k)); }

function MDL_scaleUV(g, su, sv) {
  const a = g.attributes.uv;
  if (!a) return;
  const arr = a.array;
  for (let i = 0; i < arr.length; i += 2) { arr[i] *= su; arr[i + 1] *= sv; }
}

// Per-face UV scale for boxes; strands/grain (texture V) always run along the longer face edge.
function MDL_boxUV(g, w, h, d, k) {
  const uv = g.attributes.uv.array;
  for (let f = 0; f < 6; f++) {
    const a = f < 2 ? d : w, b = f < 2 ? h : (f < 4 ? d : h);
    const swap = a > b * 1.25;
    const su = Math.max(0.12, (swap ? b : a) / MDL_TILE * k), sv = Math.max(0.12, (swap ? a : b) / MDL_TILE * k);
    for (let i = 0; i < 4; i++) {
      const o = (f * 4 + i) * 2, u0 = uv[o], v0 = uv[o + 1];
      if (swap) { uv[o] = v0 * su; uv[o + 1] = u0 * sv; } else { uv[o] = u0 * su; uv[o + 1] = v0 * sv; }
    }
  }
}

// Tapered tube along a polyline. pts = flat [x, y, z, radius, ...]; sub > 1 smooths with Catmull-Rom.
function MDL_tubeGeo(pts, seg, sub, cap, uvk) {
  const n0 = (pts.length / 4) | 0;
  const C = [];
  if (sub > 1 && n0 > 2) {
    for (let i = 0; i < n0 - 1; i++) {
      const i0 = Math.max(0, i - 1) * 4, i1 = i * 4, i2 = (i + 1) * 4, i3 = Math.min(n0 - 1, i + 2) * 4;
      for (let j = 0; j < sub; j++) {
        const t = j / sub;
        for (let c = 0; c < 4; c++) C.push(MDL_cr(pts[i0 + c], pts[i1 + c], pts[i2 + c], pts[i3 + c], t));
      }
    }
    for (let c = 0; c < 4; c++) C.push(pts[(n0 - 1) * 4 + c]);
  } else {
    for (let i = 0; i < n0 * 4; i++) C.push(pts[i]);
  }
  const n = (C.length / 4) | 0, ring = seg + 1;
  let rAvg = 0;
  for (let k = 0; k < n; k++) { C[k * 4 + 3] = Math.max(0.0006, C[k * 4 + 3]); rAvg += C[k * 4 + 3]; }
  rAvg /= n;
  const capS = cap && C[3] > 0.004, capE = cap && C[(n - 1) * 4 + 3] > 0.004;
  const nv = n * ring + (capS ? 1 : 0) + (capE ? 1 : 0);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const idx = [];
  const T = MDL_a, N = MDL_b, B = MDL_c;
  const su = MDL_wrapUV(rAvg, uvk);
  let len = 0, t0x = 0, t0y = 0, t0z = 0, tnx = 0, tny = 0, tnz = 0;
  for (let k = 0; k < n; k++) {
    const ka = Math.max(0, k - 1) * 4, kb = Math.min(n - 1, k + 1) * 4, kc = k * 4;
    T.set(C[kb] - C[ka], C[kb + 1] - C[ka + 1], C[kb + 2] - C[ka + 2]);
    if (T.lengthSq() < 1e-12) T.set(0, 1, 0);
    T.normalize();
    if (k === 0) {
      if (Math.abs(T.y) < 0.9) N.set(0, 1, 0); else N.set(1, 0, 0);
      t0x = T.x; t0y = T.y; t0z = T.z;
    } else {
      const dx = C[kc] - C[kc - 4], dy = C[kc + 1] - C[kc - 3], dz = C[kc + 2] - C[kc - 2];
      len += Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    N.addScaledVector(T, -N.dot(T));
    if (N.lengthSq() < 1e-10) { N.set(T.y, T.z, T.x); N.addScaledVector(T, -N.dot(T)); }
    N.normalize();
    B.crossVectors(T, N);
    tnx = T.x; tny = T.y; tnz = T.z;
    const r = C[kc + 3], v = len / MDL_TILE * uvk;
    for (let s = 0; s <= seg; s++) {
      const a = s / seg * MDL_TAU, ca = Math.cos(a), sa = Math.sin(a);
      const nx = ca * N.x + sa * B.x, ny = ca * N.y + sa * B.y, nz = ca * N.z + sa * B.z;
      const o = (k * ring + s) * 3;
      pos[o] = C[kc] + nx * r; pos[o + 1] = C[kc + 1] + ny * r; pos[o + 2] = C[kc + 2] + nz * r;
      nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
      const u = (k * ring + s) * 2;
      uv[u] = s / seg * su; uv[u + 1] = v;
    }
    if (k > 0) {
      for (let s = 0; s < seg; s++) {
        const v00 = (k - 1) * ring + s, v01 = v00 + 1, v10 = k * ring + s, v11 = v10 + 1;
        idx.push(v00, v01, v10, v01, v11, v10);
      }
    }
  }
  let extra = n * ring;
  if (capS) {
    pos[extra * 3] = C[0]; pos[extra * 3 + 1] = C[1]; pos[extra * 3 + 2] = C[2];
    nor[extra * 3] = -t0x; nor[extra * 3 + 1] = -t0y; nor[extra * 3 + 2] = -t0z;
    for (let s = 0; s < seg; s++) idx.push(extra, s + 1, s);
    extra++;
  }
  if (capE) {
    const kc = (n - 1) * 4, base = (n - 1) * ring;
    pos[extra * 3] = C[kc]; pos[extra * 3 + 1] = C[kc + 1]; pos[extra * 3 + 2] = C[kc + 2];
    nor[extra * 3] = tnx; nor[extra * 3 + 1] = tny; nor[extra * 3 + 2] = tnz;
    for (let s = 0; s < seg; s++) idx.push(extra, base + s, base + s + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Geometry builder: collects transformed primitives per material and merges them into one geometry with groups.
// Coordinates are given in model space; `at()` sets the pivot that becomes the local origin of the merged part.
// ─────────────────────────────────────────────────────────────────────────────────────────────
class MDL_Builder {
  constructor() {
    this.mats = []; this.lists = []; this.cur = -1;
    this.ox = 0; this.oy = 0; this.oz = 0;
    this.uvk = 1;
    this.px = null;
    this.stack = [];
    this._sx = 1; this._sy = 1; this._sz = 1;
  }

  at(x, y, z) { this.ox = x; this.oy = y; this.oz = z; return this; }

  // Select the material for the following primitives: Mats name, hex colour number, or a material object.
  m(mat) {
    if (typeof mat === 'string') mat = Mats.get(mat);
    else if (typeof mat === 'number') mat = Mats.color(mat);
    let i = this.mats.indexOf(mat);
    if (i < 0) { i = this.mats.length; this.mats.push(mat); this.lists.push([]); }
    this.cur = i;
    return this;
  }

  uv(k) { this.uvk = k; return this; }

  // Non-uniform scale for the NEXT primitive only.
  sc(x, y, z) { this._sx = x; this._sy = y === undefined ? x : y; this._sz = z === undefined ? x : z; return this; }

  // Parent transform for the following primitives. Nests: an inner push() is relative to the outer one, pop() restores it.
  push(x, y, z, rx, ry, rz, s) {
    MDL_eu.set(rx || 0, ry || 0, rz || 0, 'XYZ');
    MDL_q.setFromEuler(MDL_eu);
    const k = s || 1;
    const m = new THREE.Matrix4().compose(MDL_p.set(x, y, z), MDL_q, MDL_sc.set(k, k, k));
    if (this.px) m.premultiply(this.px);
    this.stack.push(this.px);
    this.px = m;
    return this;
  }

  pop() { this.px = this.stack.length ? this.stack.pop() : null; return this; }

  _fin(g) {
    if (this.px) MDL_m4.premultiply(this.px);
    g.applyMatrix4(MDL_m4);
    if (this.ox !== 0 || this.oy !== 0 || this.oz !== 0) g.translate(-this.ox, -this.oy, -this.oz);
    this._sx = 1; this._sy = 1; this._sz = 1;
    this.lists[this.cur].push(g);
    return this;
  }

  _add(g, x, y, z, rx, ry, rz) {
    MDL_eu.set(rx || 0, ry || 0, rz || 0, 'XYZ');
    MDL_q.setFromEuler(MDL_eu);
    MDL_m4.compose(MDL_p.set(x || 0, y || 0, z || 0), MDL_q, MDL_sc.set(this._sx, this._sy, this._sz));
    return this._fin(g);
  }

  _dir(g, x0, y0, z0, x1, y1, z1) {
    MDL_a.set(x1 - x0, y1 - y0, z1 - z0).normalize();
    MDL_q.setFromUnitVectors(MDL_Y, MDL_a);
    MDL_m4.compose(MDL_p.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), MDL_q, MDL_sc.set(this._sx, this._sy, this._sz));
    return this._fin(g);
  }

  box(w, h, d, x, y, z, rx, ry, rz) {
    const g = new THREE.BoxGeometry(w, h, d);
    MDL_boxUV(g, w * this._sx, h * this._sy, d * this._sz, this.uvk);
    return this._add(g, x, y, z, rx, ry, rz);
  }

  // Frustum box along Y: bottom face wb × db, top face wt × dt.
  taper(wb, db, wt, dt, h, x, y, z, rx, ry, rz) {
    const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const top = p[i + 1] > 0;
      p[i] *= top ? wt : wb; p[i + 1] *= h; p[i + 2] *= top ? dt : db;
    }
    g.computeVertexNormals();
    MDL_boxUV(g, Math.max(wb, wt), h, Math.max(db, dt), this.uvk);
    return this._add(g, x, y, z, rx, ry, rz);
  }

  cyl(rt, rb, h, x, y, z, rx, ry, rz, seg = 8, open = false, t0 = 0) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, t0);
    MDL_scaleUV(g, MDL_wrapUV(Math.max(rt, rb) * Math.max(this._sx, this._sz), this.uvk), Math.max(0.12, h * this._sy / MDL_TILE * this.uvk));
    return this._add(g, x, y, z, rx, ry, rz);
  }

  // Partial cylinder shell / pie slice (theta 0 = +Z, growing towards +X).
  arc(rt, rb, h, t0, tl, x, y, z, rx, ry, rz, seg = 6, open = true) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, t0, tl);
    MDL_scaleUV(g, Math.max(1, Math.round(tl * Math.max(rt, rb) * Math.max(this._sx, this._sz) / MDL_TILE * this.uvk)), Math.max(0.12, h * this._sy / MDL_TILE * this.uvk));
    return this._add(g, x, y, z, rx, ry, rz);
  }

  cone(r, h, x, y, z, rx, ry, rz, seg = 6) {
    const g = new THREE.ConeGeometry(r, h, seg, 1, false);
    MDL_scaleUV(g, MDL_wrapUV(r * Math.max(this._sx, this._sz), this.uvk), Math.max(0.12, h * this._sy / MDL_TILE * this.uvk));
    return this._add(g, x, y, z, rx, ry, rz);
  }

  sph(r, x, y, z, rx, ry, rz, ws = 8, hs = 6) {
    const g = new THREE.SphereGeometry(r, ws, hs);
    MDL_scaleUV(g, MDL_wrapUV(r * Math.max(this._sx, this._sz), this.uvk), Math.max(0.25, Math.PI * r * this._sy / MDL_TILE * this.uvk));
    return this._add(g, x, y, z, rx, ry, rz);
  }

  // v4: flat regular polygon facing +Y (vertices at t0 + k·2π/seg from +X) with planar, metre-scaled UVs.
  disc(r, seg, x, y, z, t0) {
    const g = new THREE.CircleGeometry(r, seg, t0 || 0);
    g.rotateX(-MDL_HPI);
    MDL_scaleUV(g, 2 * r / MDL_TILE * this.uvk, 2 * r / MDL_TILE * this.uvk);
    return this._add(g, x, y, z, 0, 0, 0);
  }

  // Upper hemisphere (open at the bottom).
  dome(r, x, y, z, rx, ry, rz, ws = 8, hs = 4) {
    const g = new THREE.SphereGeometry(r, ws, hs, 0, MDL_TAU, 0, MDL_HPI);
    MDL_scaleUV(g, MDL_wrapUV(r * Math.max(this._sx, this._sz), this.uvk), Math.max(0.25, MDL_HPI * r * this._sy / MDL_TILE * this.uvk));
    return this._add(g, x, y, z, rx, ry, rz);
  }

  // Torus whose axis is +Y (a ring around a vertical limb) before rx/ry/rz are applied.
  ring(R, r, x, y, z, rx, ry, rz, ts = 10, rs = 4) {
    const g = new THREE.TorusGeometry(R, r, rs, ts);
    g.rotateX(MDL_HPI);
    MDL_scaleUV(g, MDL_wrapUV(R, this.uvk), 1);
    return this._add(g, x, y, z, rx, ry, rz);
  }

  // Tapered cylinder from p0 (radius r0) to p1 (radius r1).
  limb(x0, y0, z0, x1, y1, z1, r0, r1, seg = 6, open = false) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(len > 1e-6)) return this;
    const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open);
    MDL_scaleUV(g, MDL_wrapUV(Math.max(r0, r1), this.uvk), Math.max(0.12, len / MDL_TILE * this.uvk));
    return this._dir(g, x0, y0, z0, x1, y1, z1);
  }

  // Box whose long axis runs from p0 to p1 (w = local x, d = local z cross-section; roll about the axis).
  beam(x0, y0, z0, x1, y1, z1, w, d, roll) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(len > 1e-6)) return this;
    const g = new THREE.BoxGeometry(w, len, d);
    MDL_boxUV(g, w, len, d, this.uvk);
    if (roll) g.rotateY(roll);
    return this._dir(g, x0, y0, z0, x1, y1, z1);
  }

  tube(pts, seg = 6, sub = 1, cap = true) {
    const g = MDL_tubeGeo(pts, seg, sub, cap, this.uvk);
    return this._add(g, 0, 0, 0, 0, 0, 0);
  }

  // Lathe around +Y; profile = flat [radius, y, ...] from bottom to top.
  lathe(profile, seg, x, y, z, rx, ry, rz) {
    const v = [];
    let rMax = 0, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < profile.length; i += 2) {
      v.push(new THREE.Vector2(Math.max(0.0005, profile[i]), profile[i + 1]));
      rMax = Math.max(rMax, profile[i]); y0 = Math.min(y0, profile[i + 1]); y1 = Math.max(y1, profile[i + 1]);
    }
    const g = new THREE.LatheGeometry(v, seg);
    MDL_scaleUV(g, MDL_wrapUV(rMax * Math.max(this._sx, this._sz), this.uvk), Math.max(0.12, (y1 - y0) * this._sy / MDL_TILE * this.uvk));
    return this._add(g, x, y, z, rx, ry, rz);
  }

  // Flat plate cut from a 2D outline (flat [a, y, ...]); plate thickness along local X, outline `a` along local Z.
  // The plate thins to a sharp edge between a = e0 and a = e1 (pass e0 >= e1 to keep it uniform).
  plate(outline, thick, e0, e1, x, y, z, rx, ry, rz) {
    const shape = new THREE.Shape();
    for (let i = 0; i < outline.length; i += 2) {
      if (i === 0) shape.moveTo(outline[i], outline[i + 1]); else shape.lineTo(outline[i], outline[i + 1]);
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, steps: 1 });
    g.translate(0, 0, -thick / 2);
    g.rotateY(-MDL_HPI);                 // outline x → +Z, extrusion → X
    if (e1 > e0) {
      const p = g.attributes.position.array;
      for (let i = 0; i < p.length; i += 3) p[i] *= 1 - 0.94 * smoothstep(e0, e1, p[i + 2]);
      g.computeVertexNormals();
    }
    MDL_scaleUV(g, 1 / MDL_TILE * this.uvk, 1 / MDL_TILE * this.uvk);
    return this._add(g, x, y, z, rx, ry, rz);
  }

  // Parametric surface: fn(u, v, outVector3) for u, v in 0..1 (nu × nv quads); ou / ov shift the texture (in tiles).
  sheet(nu, nv, fn, su = 1, sv = 1, ou = 0, ov = 0) {
    const cols = nu + 1, rows = nv + 1;
    const pos = new Float32Array(cols * rows * 3), uv = new Float32Array(cols * rows * 2), idx = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const u = i / nu, v = j / nv, o = j * cols + i;
        fn(u, v, MDL_c);
        pos[o * 3] = MDL_c.x; pos[o * 3 + 1] = MDL_c.y; pos[o * 3 + 2] = MDL_c.z;
        uv[o * 2] = (u * su + ou) * this.uvk; uv[o * 2 + 1] = (v * sv + ov) * this.uvk;
        if (i < nu && j < nv) idx.push(o, o + 1, o + cols, o + 1, o + cols + 1, o + cols);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return this._add(g, 0, 0, 0, 0, 0, 0);
  }

  finish() {
    let nv = 0, ni = 0;
    for (const list of this.lists) {
      for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const out = new THREE.BufferGeometry(), mats = [];
    let vo = 0, io = 0;
    for (let m = 0; m < this.lists.length; m++) {
      const list = this.lists[m];
      if (!list.length) continue;
      const start = io;
      for (const g of list) {
        const gp = g.attributes.position, gn = g.attributes.normal, gu = g.attributes.uv, n = gp.count;
        pos.set(gp.array.subarray(0, n * 3), vo * 3);
        if (gn) nor.set(gn.array.subarray(0, n * 3), vo * 3);
        if (gu) uv.set(gu.array.subarray(0, n * 2), vo * 2);
        if (g.index) { const gi = g.index.array; for (let k = 0; k < gi.length; k++) idx[io++] = gi[k] + vo; }
        else { for (let k = 0; k < n; k++) idx[io++] = vo + k; }
        vo += n;
        g.dispose();
      }
      out.addGroup(start, io - start, mats.length);
      mats.push(this.mats[m]);
    }
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    this.lists = [];
    return { geometry: out, materials: mats };
  }
}

// Cached merged part { geometry, materials } (geometry local to (ox, oy, oz) when given).
function MDL_geoEntry(key, build, ox, oy, oz) {
  let e = MDL_GEO.get(key);
  if (!e) {
    const b = new MDL_Builder();
    if (ox !== undefined) b.at(ox, oy, oz);
    build(b);
    e = b.finish();
    e.geometry.userData.mdlKey = key;            // v4: lets elementalLook classify parts by their original materials
    e.geometry.userData.mdlMats = e.materials;
    MDL_GEO.set(key, e);
  }
  return e;
}

// Cached merged part → new Mesh sharing geometry + materials.
function MDL_mesh(key, build, shadow, ox, oy, oz) {
  const e = MDL_geoEntry(key, build, ox, oy, oz);
  const mesh = new THREE.Mesh(e.geometry, e.materials.length === 1 ? e.materials[0] : e.materials);
  mesh.castShadow = !!shadow;
  mesh.receiveShadow = false;
  return mesh;
}

// ── v5 draw-call diet (§22.20 Models): material families ──────────────────────────────────────
// A merged part costs one draw call per material group. MDL_collapse folds the groups of one or more parts into
// "families": every material whose base texture is in `keep` shares ONE vertex-coloured Lambert with that texture
// (tint → vertex colour; `alias` maps a texture onto another, e.g. rock → stone, tone preserved); everything else
// (small leather / wood / metal / hair details) becomes ONE untextured vertex-coloured Lambert (colour × the average
// texel of its texture). Emissive materials keep their glow through a per-vertex emissive attribute `mdlGlow`
// (rgb, a = pulse class 0 static / 1..3 → uniform mdlK.x..z), so glowing runes cost no extra call either.
const MDL_AVG = new Map();                     // texture uuid → linear average texel colour
const MDL_cl1 = new THREE.Color();
const MDL_cl2 = new THREE.Color();
function MDL_texAvg(tex) {
  if (!tex) return MDL_WHITE;
  let c = MDL_AVG.get(tex.uuid);
  if (c) return c;
  c = new THREE.Color(0.6, 0.6, 0.6);
  try {
    const img = tex.image;
    const w = img && img.width | 0, h = img && img.height | 0;
    let ctx = null;
    if (w > 0 && h > 0) {
      if (typeof img.getContext === 'function') ctx = img.getContext('2d');
      else if (typeof document !== 'undefined') {
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        ctx = cv.getContext('2d');
        if (ctx) ctx.drawImage(img, 0, 0);
      }
    }
    if (ctx) {
      const d = ctx.getImageData(0, 0, w, h).data, step = Math.max(1, Math.floor(w * h / 4096)) * 4;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += step) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      if (n) c.setRGB(r / n / 255, g / n / 255, b / n / 255, tex.colorSpace === THREE.SRGBColorSpace ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace);
    }
  } catch (e) { /* tainted / missing canvas: neutral grey */ }
  MDL_AVG.set(tex.uuid, c);
  return c;
}

function MDL_glowCompile(shader) {
  shader.uniforms.mdlK = this.userData.mdlK;
  shader.vertexShader = 'attribute vec4 mdlGlow;\nvarying vec4 vMdlGlow;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvMdlGlow = mdlGlow;');
  shader.fragmentShader = 'uniform vec3 mdlK;\nvarying vec4 vMdlGlow;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vMdlGlow.rgb * ( vMdlGlow.a < 0.5 ? 1.0 : ( vMdlGlow.a < 1.5 ? mdlK.x : ' +
    '( vMdlGlow.a < 2.5 ? mdlK.y : mdlK.z ) ) );');
}

// Family material (vertex colours + per-vertex glow); `k` = shared { value: Vector3 } pulse uniform.
function MDL_glowMat(fam, k) {
  const m = new THREE.MeshLambertMaterial({ map: fam.map || null, vertexColors: true, flatShading: true,
    side: fam.double ? THREE.DoubleSide : THREE.FrontSide });
  m.name = 'vc|' + (fam.map ? (fam.map.name || 'map') : 'flat');
  m.userData.mdlK = k || { value: new THREE.Vector3(1, 1, 1) };
  m.onBeforeCompile = MDL_glowCompile;
  return m;
}

// parts: [{ e: { geometry, materials }, ox, oy, oz, bone }] (geometry local to (ox, oy, oz)); opts: { keep: { texName: 1 },
// alias: { texName: texName }, flatInto: texName (no flat family: details join that texture's family), glow: Map(material →
// 1..3), skin: bool } → { geometry, fams: [{ map, double }] }
function MDL_collapse(parts, opts) {
  const o = opts || MDL_NOSTATE;
  const fams = [], famBy = new Map(), info = new Map();
  const res = (m) => {
    let r = info.get(m);
    if (r) return r;
    const base = String((m && m.name) || '').split('|')[0];
    const kb = o.alias && o.alias[base] ? o.alias[base] : base;
    let fm = o.keep && o.keep[kb] && m && m.isMeshLambertMaterial && m.map && Mats.has(kb) ? Mats.get(kb) : null, into = false;
    if (!(fm && fm.map) && o.flatInto && Mats.has(o.flatInto) && Mats.get(o.flatInto).map) { fm = Mats.get(o.flatInto); into = true; }
    const fk = fm && fm.map ? 'map|' + (into ? o.flatInto : kb) : 'flat';
    let f = famBy.get(fk);
    if (f === undefined) { f = fams.length; famBy.set(fk, f); fams.push({ map: fm ? fm.map : null, double: false, idx: [] }); }
    if (m && m.side === THREE.DoubleSide) fams[f].double = true;
    const c = MDL_cl1.setRGB(1, 1, 1), e = MDL_cl2.setRGB(0, 0, 0);
    const cls = o.glow && o.glow.get(m) ? o.glow.get(m) : 0;
    if (m && m.isMeshBasicMaterial) {
      c.setRGB(0, 0, 0);
      if (m.color) e.copy(m.color);
    } else if (m) {
      if (m.color) c.copy(m.color);
      if (!fm || into) {
        if (m.map) c.multiply(MDL_texAvg(m.map));
        if (m.metalness > 0) c.multiplyScalar(1 - 0.5 * m.metalness);
        if (into) {                                 // shown through the family texture: divide its average back out
          const b = MDL_texAvg(fm.map);
          c.r = Math.min(3 * c.r + 0.02, c.r / Math.max(0.02, b.r)); c.g = Math.min(3 * c.g + 0.02, c.g / Math.max(0.02, b.g));
          c.b = Math.min(3 * c.b + 0.02, c.b / Math.max(0.02, b.b));
        }
      } else if (m.map !== fm.map) {
        const a = MDL_texAvg(m.map), b = MDL_texAvg(fm.map);
        c.r *= Math.min(3, a.r / Math.max(0.02, b.r)); c.g *= Math.min(3, a.g / Math.max(0.02, b.g)); c.b *= Math.min(3, a.b / Math.max(0.02, b.b));
      }
      if (m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0) {
        e.copy(m.emissive);
        if (m.emissiveMap) e.multiply(MDL_texAvg(m.emissiveMap));
        if (!cls) e.multiplyScalar(m.emissiveIntensity === undefined ? 1 : m.emissiveIntensity);
      }
    }
    r = { f, r: c.r, g: c.g, b: c.b, er: e.r, eg: e.g, eb: e.b, ea: cls };
    info.set(m, r);
    return r;
  };
  let nv = 0;
  for (const p of parts) nv += p.e.geometry.attributes.position.count;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const col = new Float32Array(nv * 3), glow = new Float32Array(nv * 4);
  const sIdx = o.skin ? new Uint16Array(nv * 4) : null, sW = o.skin ? new Float32Array(nv * 4) : null;
  let vo = 0;
  for (const p of parts) {
    const g = p.e.geometry, mats = p.e.materials, P = g.attributes.position.array, N = g.attributes.normal ? g.attributes.normal.array : null;
    const U = g.attributes.uv ? g.attributes.uv.array : null, n = g.attributes.position.count;
    const ox = p.ox || 0, oy = p.oy || 0, oz = p.oz || 0;
    for (let i = 0; i < n; i++) {
      const s = i * 3, d = (vo + i) * 3;
      pos[d] = P[s] + ox; pos[d + 1] = P[s + 1] + oy; pos[d + 2] = P[s + 2] + oz;
      if (N) { nor[d] = N[s]; nor[d + 1] = N[s + 1]; nor[d + 2] = N[s + 2]; } else nor[d + 1] = 1;
      if (U) { uv[(vo + i) * 2] = U[i * 2]; uv[(vo + i) * 2 + 1] = U[i * 2 + 1]; }
      if (sIdx) { sIdx[(vo + i) * 4] = p.bone | 0; sW[(vo + i) * 4] = 1; }
    }
    const I = g.index ? g.index.array : null, ic = I ? I.length : n;
    const groups = g.groups.length ? g.groups : [{ start: 0, count: ic, materialIndex: 0 }];
    for (const gr of groups) {
      const r = res(mats[gr.materialIndex] || mats[0]), list = fams[r.f].idx;
      for (let k = gr.start, ke = Math.min(ic, gr.start + gr.count); k < ke; k++) {
        const v = (I ? I[k] : k) + vo;
        list.push(v);
        col[v * 3] = r.r; col[v * 3 + 1] = r.g; col[v * 3 + 2] = r.b;
        glow[v * 4] = r.er; glow[v * 4 + 1] = r.eg; glow[v * 4 + 2] = r.eb; glow[v * 4 + 3] = r.ea;
      }
    }
    vo += n;
  }
  let ni = 0;
  for (const f of fams) ni += f.idx.length;
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const out = new THREE.BufferGeometry();
  let io = 0;
  for (let i = 0; i < fams.length; i++) {
    const L = fams[i].idx, start = io;
    for (let k = 0; k < L.length; k++) idx[io++] = L[k];
    out.addGroup(start, io - start, i);
    fams[i].idx = null;
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('mdlGlow', new THREE.BufferAttribute(glow, 4));
  if (sIdx) { out.setAttribute('skinIndex', new THREE.BufferAttribute(sIdx, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return { geometry: out, fams: fams.map((f) => ({ map: f.map, double: f.double })) };
}

// Joint hierarchy helper: pivots are declared with their rest position in MODEL space; parts are authored in model
// space too and automatically become local to their pivot.
class MDL_Rig {
  constructor(prefix, root) {
    this.prefix = prefix;
    this.root = root;
    this.j = {};
    this.abs = {};
  }

  pivot(name, parent, x, y, z, order) {
    const g = new THREE.Group();
    g.name = name;
    const pa = parent ? this.abs[parent] : null;
    g.position.set(x - (pa ? pa[0] : 0), y - (pa ? pa[1] : 0), z - (pa ? pa[2] : 0));
    if (order) g.rotation.order = order;
    (parent ? this.j[parent] : this.root).add(g);
    this.j[name] = g;
    this.abs[name] = [x, y, z];
    return g;
  }

  part(pivot, key, build, shadow = true) {
    const a = this.abs[pivot];
    const mesh = MDL_mesh(this.prefix + ':' + key, build, shadow, a[0], a[1], a[2]);
    this.j[pivot].add(mesh);
    return mesh;
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Held items (grip at the origin, tool extends along +Y, working edge faces +Z), arrows, shields
// ─────────────────────────────────────────────────────────────────────────────────────────────
function MDL_lash(b, y0, y1, r) {
  b.m('rope');
  b.ring(r, 0.008, 0, y0, 0, 0.12, 0, 0, 8, 4);
  b.ring(r, 0.008, 0, y1, 0, -0.1, 0.5, 0, 8, 4);
  b.ring(r * 0.98, 0.007, 0, (y0 + y1) / 2, 0, 0.5, 0, 0.3, 8, 4);
  b.ring(r * 0.98, 0.007, 0, (y0 + y1) / 2, 0, -0.5, 0, -0.3, 8, 4);
}

function MDL_clubBody(b, mat) {
  b.m(mat).lathe([0.001, -0.165, 0.022, -0.155, 0.027, -0.12, 0.02, -0.03, 0.022, 0.15, 0.034, 0.33, 0.056, 0.5, 0.067, 0.61, 0.054, 0.69, 0.001, 0.72], 7, 0, 0, 0);
  b.m('leather').cyl(0.0235, 0.0225, 0.15, 0, 0.02, 0, 0, 0, 0, 7);
  b.ring(0.024, 0.006, 0, -0.085, 0, 0, 0, 0, 8, 4);
}

function MDL_arrowParts(b, tranq, zOff) {
  const z = zOff || 0;
  b.m('wood').limb(0, 0, z - 0.39, 0, 0, z + 0.33, 0.0065, 0.0065, 5);
  b.m(tranq ? Mats.color(0x8a4fb0, { emissive: 0x3a1458, emissiveIntensity: 0.7 }) : 'rockDark');
  b.sc(1, 1, 0.35).cone(0.026, 0.085, 0, 0, z + 0.365, MDL_HPI, 0, 0, 4);
  if (tranq) b.cyl(0.011, 0.011, 0.05, 0, 0, z + 0.3, MDL_HPI, 0, 0, 5);
  else b.m('rope').cyl(0.0095, 0.0095, 0.035, 0, 0, z + 0.315, MDL_HPI, 0, 0, 5);
  b.m(tranq ? 0x7a48a0 : 0xd6cfbf);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * MDL_TAU + 0.5;
    b.box(0.003, 0.036, 0.13, Math.sin(a) * 0.02, Math.cos(a) * 0.02, z - 0.31, 0, 0, -a);
  }
}

// One painted round shield, face towards +Z of the current parent transform. variant 0..3 = paint scheme.
function MDL_shieldParts(b, variant, r) {
  const schemes = [[0x9c2f24, 0xd9c9a2], [0x2e3138, 0xc9983a], [0x4a6a84, 0xd9c9a2], [0x3f5a36, 0x1e1f22]];
  const sch = schemes[variant % schemes.length];
  const A = MDL_variant('plank', sch[0], false, 2.3), B = MDL_variant('plank', sch[1], false, 2.3);
  for (let q = 0; q < 4; q++) {
    b.m(q % 2 ? B : A).arc(r, r, 0.035, q * MDL_HPI + 0.39, MDL_HPI, 0, 0, 0, MDL_HPI, 0, 0, 3, false);
  }
  b.m('iron');
  b.sc(1, 1, 0.55).sph(r * 0.2, 0, 0, 0.02, 0, 0, 0, 8, 5);
  b.ring(r, 0.016, 0, 0, 0, MDL_HPI, 0, 0, 16, 4);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * MDL_TAU;
    b.box(0.05, 0.022, 0.012, Math.sin(a) * (r - 0.03), Math.cos(a) * (r - 0.03), 0.02, 0, 0, -a);
  }
  b.m('leather').box(0.05, r * 1.5, 0.02, 0, 0, -0.03);
}

function MDL_itemGeo(id) {
  const key = 'item:' + id;
  let e = MDL_GEO.get(key);
  if (e) return e;
  const b = new MDL_Builder();
  switch (id) {
    case 'stone_axe': {
      b.m('wood').cyl(0.018, 0.024, 0.78, 0, 0.22, 0, 0, 0, 0, 6);
      b.sc(1, 0.7, 1).sph(0.03, 0, -0.17, 0, 0, 0, 0, 6, 4);
      b.m('rockDark').taper(0.058, 0.1, 0.007, 0.185, 0.25, 0, 0.5, 0.08, MDL_HPI, 0, 0);
      b.taper(0.05, 0.085, 0.03, 0.05, 0.04, 0, 0.5, -0.06, -MDL_HPI, 0, 0);
      MDL_lash(b, 0.405, 0.6, 0.03);
      b.m('leather').cyl(0.026, 0.027, 0.15, 0, 0.0, 0, 0, 0, 0, 6);
      break;
    }
    case 'iron_axe': {
      b.m('woodDark').cyl(0.019, 0.025, 0.88, 0, 0.25, 0, 0, 0, 0, 6);
      b.m('leather').cyl(0.027, 0.028, 0.2, 0, 0.0, 0, 0, 0, 0, 6);
      b.ring(0.028, 0.006, 0, -0.09, 0, 0, 0, 0, 8, 4);
      b.ring(0.027, 0.006, 0, 0.11, 0, 0, 0, 0, 8, 4);
      b.m('iron').plate([-0.035, 0.665, 0.05, 0.672, 0.17, 0.735, 0.215, 0.62, 0.2, 0.47, 0.165, 0.425, 0.065, 0.555, -0.035, 0.565], 0.034, 0.07, 0.215, 0, 0, 0);
      b.m('ironDark').box(0.046, 0.115, 0.052, 0, 0.615, 0);
      b.cyl(0.027, 0.027, 0.03, 0, -0.18, 0, 0, 0, 0, 6);
      break;
    }
    case 'stone_pick': {
      b.m('wood').cyl(0.018, 0.024, 0.78, 0, 0.22, 0, 0, 0, 0, 6);
      b.sc(1, 0.7, 1).sph(0.03, 0, -0.17, 0, 0, 0, 0, 6, 4);
      b.m('rock').taper(0.055, 0.075, 0.01, 0.012, 0.27, 0, 0.52, 0.135, MDL_HPI, 0, 0);
      b.taper(0.055, 0.075, 0.016, 0.02, 0.2, 0, 0.52, -0.1, -MDL_HPI, 0, 0);
      MDL_lash(b, 0.43, 0.61, 0.03);
      b.m('leather').cyl(0.026, 0.027, 0.15, 0, 0.0, 0, 0, 0, 0, 6);
      break;
    }
    case 'iron_pick': {
      b.m('woodDark').cyl(0.019, 0.025, 0.86, 0, 0.24, 0, 0, 0, 0, 6);
      b.m('leather').cyl(0.027, 0.028, 0.2, 0, 0.0, 0, 0, 0, 0, 6);
      b.m('iron').tube([0, 0.47, -0.27, 0.005, 0, 0.575, -0.13, 0.02, 0, 0.615, 0, 0.03, 0, 0.59, 0.14, 0.022, 0, 0.47, 0.32, 0.004], 4, 3, true);
      b.m('ironDark').box(0.048, 0.085, 0.07, 0, 0.61, 0);
      b.cyl(0.027, 0.027, 0.03, 0, -0.18, 0, 0, 0, 0, 6);
      break;
    }
    case 'bronze_pick': {                           // v6 (§23.13): bronze head, ash haft, rope + leather grip
      b.m('wood').cyl(0.019, 0.025, 0.84, 0, 0.23, 0, 0, 0, 0, 6);
      b.m('leather').cyl(0.027, 0.028, 0.18, 0, 0.0, 0, 0, 0, 0, 6);
      b.ring(0.028, 0.006, 0, -0.08, 0, 0, 0, 0, 8, 4);
      b.m('bronze').tube([0, 0.48, -0.25, 0.006, 0, 0.575, -0.12, 0.022, 0, 0.612, 0, 0.032, 0, 0.585, 0.13, 0.024, 0, 0.47, 0.3, 0.005], 4, 3, true);
      b.box(0.05, 0.09, 0.072, 0, 0.608, 0);
      b.cyl(0.026, 0.026, 0.03, 0, -0.17, 0, 0, 0, 0, 6);
      MDL_lash(b, 0.52, 0.56, 0.026);
      break;
    }
    case 'steel_pick': {                            // v6: bright steel head with a back spike, dark haft, brass bands
      b.m('woodDark').cyl(0.019, 0.025, 0.9, 0, 0.25, 0, 0, 0, 0, 6);
      b.m('leatherDark').cyl(0.027, 0.028, 0.22, 0, 0.0, 0, 0, 0, 0, 6);
      b.m(MDL_variant('iron', 0xcfd6e0, false, 1.25));
      b.tube([0, 0.46, -0.3, 0.004, 0, 0.58, -0.14, 0.021, 0, 0.632, 0, 0.032, 0, 0.6, 0.15, 0.024, 0, 0.47, 0.34, 0.003], 4, 3, true);
      b.box(0.052, 0.1, 0.075, 0, 0.63, 0);
      b.cone(0.012, 0.06, 0, 0.7, 0, 0, 0, 0, 4);
      b.m('bronze');
      b.ring(0.03, 0.006, 0, 0.56, 0, 0, 0, 0, 8, 4);
      b.ring(0.028, 0.006, 0, 0.12, 0, 0, 0, 0, 8, 4);
      b.cyl(0.028, 0.028, 0.03, 0, -0.2, 0, 0, 0, 0, 6);
      break;
    }
    case 'wood_club': {
      MDL_clubBody(b, 'wood');
      b.m('woodDark');
      b.sph(0.022, 0.05, 0.55, 0.02, 0, 0, 0, 5, 4);
      b.sph(0.02, -0.04, 0.62, 0.035, 0, 0, 0, 5, 4);
      b.sph(0.02, -0.02, 0.5, -0.045, 0, 0, 0, 5, 4);
      b.sph(0.018, 0.03, 0.66, -0.03, 0, 0, 0, 5, 4);
      b.m('iron').ring(0.06, 0.008, 0, 0.56, 0, 0, 0, 0, 8, 4);
      break;
    }
    case 'tranq_club': {
      MDL_clubBody(b, 'woodDark');
      b.m(0x5a3378).cyl(0.07, 0.058, 0.2, 0, 0.58, 0, 0, 0, 0, 7);
      b.sc(1, 0.55, 1).sph(0.066, 0, 0.685, 0, 0, 0, 0, 7, 4);
      b.box(0.03, 0.13, 0.006, 0.05, 0.43, 0.03, 0, 0.5, 0.25);
      b.m('rope');
      b.ring(0.066, 0.008, 0, 0.5, 0, 0.1, 0, 0, 8, 4);
      b.ring(0.07, 0.008, 0, 0.585, 0, -0.1, 0, 0.08, 8, 4);
      b.ring(0.066, 0.008, 0, 0.66, 0, 0.06, 0, -0.08, 8, 4);
      b.m(Mats.color(0x9a5cc8, { emissive: 0x5a1f8a, emissiveIntensity: 0.8 }));
      b.sph(0.017, 0.06, 0.56, 0.035, 0, 0, 0, 5, 4);
      b.sph(0.014, -0.05, 0.62, 0.045, 0, 0, 0, 5, 4);
      b.sph(0.016, -0.03, 0.53, -0.06, 0, 0, 0, 5, 4);
      b.sph(0.013, 0.04, 0.64, -0.052, 0, 0, 0, 5, 4);
      b.sph(0.012, 0.0, 0.47, 0.058, 0, 0, 0, 5, 4);
      break;
    }
    case 'spear': {
      b.m('wood').cyl(0.0155, 0.018, 1.9, 0, 0.11, 0, 0, 0, 0, 6);
      b.m('rockDark');
      b.sc(0.3, 1, 1).cone(0.058, 0.3, 0, 1.235, 0, 0, 0, 0, 4);
      b.sc(0.3, 1, 1).cone(0.058, 0.075, 0, 1.05, 0, Math.PI, 0, 0, 4);
      b.m('rope');
      b.ring(0.02, 0.007, 0, 0.96, 0, 0.1, 0, 0, 8, 4);
      b.ring(0.02, 0.007, 0, 0.985, 0, -0.1, 0, 0, 8, 4);
      b.ring(0.02, 0.007, 0, 1.01, 0, 0.08, 0, 0.1, 8, 4);
      b.m('leather').cyl(0.021, 0.021, 0.2, 0, 0.0, 0, 0, 0, 0, 6);
      b.m('clothRed').box(0.004, 0.16, 0.035, 0.012, 0.88, -0.03, 0.25, 0, 0);
      b.box(0.004, 0.12, 0.03, -0.012, 0.89, -0.028, 0.35, 0, 0);
      break;
    }
    case 'iron_sword': {
      b.m('iron').taper(0.015, 0.068, 0.009, 0.042, 0.66, 0, 0.47, 0);
      b.taper(0.009, 0.042, 0.002, 0.004, 0.1, 0, 0.85, 0);
      b.m('ironDark').box(0.018, 0.5, 0.017, 0, 0.42, 0);
      b.m('bronze').box(0.03, 0.03, 0.2, 0, 0.125, 0);
      b.box(0.034, 0.045, 0.03, 0, 0.125, 0.105, 0.4, 0, 0);
      b.box(0.034, 0.045, 0.03, 0, 0.125, -0.105, -0.4, 0, 0);
      b.sc(0.75, 0.8, 1.35).sph(0.032, 0, -0.045, 0, 0, 0, 0, 6, 4);
      b.box(0.028, 0.018, 0.07, 0, -0.012, 0);
      b.m('leather').cyl(0.0165, 0.0185, 0.125, 0, 0.05, 0, 0, 0, 0, 6);
      b.ring(0.018, 0.005, 0, 0.02, 0, 0, 0, 0, 6, 4);
      b.ring(0.018, 0.005, 0, 0.08, 0, 0, 0, 0, 6, 4);
      break;
    }
    case 'bow': {
      const pts = [];
      const ys = [-0.66, -0.6, -0.47, -0.3, -0.12, 0.12, 0.3, 0.47, 0.6, 0.66];
      for (const y of ys) {
        const a = Math.abs(y) / 0.66;
        const z = -0.2 * Math.pow(a, 1.7) + Math.max(0, a - 0.84) * 0.42;
        pts.push(0, y, z, lerp(0.021, 0.008, a));
      }
      b.m('wood').tube(pts, 5, 2, true);
      b.m('leather').cyl(0.026, 0.026, 0.16, 0, 0, -0.004, 0, 0, 0, 6);
      b.m('bone').sph(0.013, 0, 0.665, -0.132, 0, 0, 0, 5, 4);
      b.sph(0.013, 0, -0.665, -0.132, 0, 0, 0, 5, 4);
      break;
    }
    case 'torch': {
      b.m('wood').cyl(0.02, 0.025, 0.64, 0, 0.17, 0, 0, 0, 0, 6);
      b.m(0x241a12).cyl(0.047, 0.036, 0.18, 0, 0.5, 0, 0, 0, 0, 7);
      b.m('rope');
      b.ring(0.04, 0.007, 0, 0.44, 0, 0.1, 0, 0, 8, 4);
      b.ring(0.045, 0.007, 0, 0.52, 0, -0.12, 0, 0.1, 8, 4);
      b.m('ember').sc(1, 0.8, 1).sph(0.043, 0, 0.595, 0, 0, 0, 0, 6, 4);
      break;
    }
    case 'berries': case 'narco_berries': {
      b.m(id === 'berries' ? 0xb0283c : Mats.color(0x6a3690, { emissive: 0x2a0c44, emissiveIntensity: 0.5 }));
      const o = [0, 0.07, 0, 0.03, 0.05, 0.015, -0.028, 0.055, 0.012, 0.005, 0.045, -0.03, -0.012, 0.1, -0.012, 0.022, 0.095, 0.02, -0.02, 0.085, 0.03];
      for (let i = 0; i < o.length; i += 3) b.sph(0.022, o[i], o[i + 1], o[i + 2], 0, 0, 0, 5, 4);
      b.m('leaf').box(0.05, 0.004, 0.03, 0.02, 0.125, 0, 0, 0.4, 0.3);
      b.m('wood').cyl(0.004, 0.004, 0.06, 0, 0.12, 0, 0, 0, 0.2, 4);
      break;
    }
    case 'apple': {
      b.m(0xb83a2a).sc(1, 0.92, 1).sph(0.05, 0, 0.065, 0, 0, 0, 0, 7, 5);
      b.m('wood').cyl(0.004, 0.004, 0.035, 0, 0.12, 0, 0, 0, 0.25, 4);
      b.m('leaf').box(0.04, 0.004, 0.022, 0.02, 0.13, 0, 0, 0.3, 0.3);
      break;
    }
    case 'raw_meat': case 'cooked_meat': {
      b.m('bone').limb(0, -0.05, 0, 0, 0.1, 0, 0.011, 0.013, 5);
      b.sph(0.02, 0.008, -0.055, 0, 0, 0, 0, 5, 4);
      b.sph(0.02, -0.008, -0.055, 0, 0, 0, 0, 5, 4);
      b.m(id === 'raw_meat' ? 0xb0413e : 0x7a4222).sc(0.85, 1.3, 0.75).sph(0.062, 0, 0.14, 0, 0, 0, 0, 7, 5);
      b.m(id === 'raw_meat' ? 0xe0c8b8 : 0x4a2814).sc(0.6, 0.5, 0.5).sph(0.05, 0.02, 0.185, 0.02, 0, 0, 0, 5, 4);
      break;
    }
    case 'waterskin_empty': case 'waterskin_sea': case 'waterskin_full': {
      const full = id !== 'waterskin_empty';
      b.m('hide').sc(full ? 0.85 : 0.7, 1.25, full ? 0.6 : 0.3).sph(0.075, 0, -0.09, 0, 0, 0, 0, 7, 5);
      b.cyl(0.018, 0.03, 0.06, 0, 0.015, 0, 0, 0, 0, 6);
      b.m('wood').cyl(0.014, 0.016, 0.03, 0, 0.055, 0, 0, 0, 0, 5);
      b.m('rope').ring(0.021, 0.006, 0, 0.03, 0, 0, 0, 0, 8, 4);
      b.m('leather').box(0.012, 0.2, 0.004, 0.05, -0.06, 0, 0, 0, 0.25);
      break;
    }
    case 'war_axe': {
      // long-hafted bearded battle axe: back spike, langets, red wrapping, bronze pommel
      b.m('woodDark').cyl(0.02, 0.027, 1.1, 0, 0.35, 0, 0, 0, 0, 6);
      b.m('leather').cyl(0.028, 0.029, 0.2, 0, 0.0, 0, 0, 0, 0, 6);
      b.ring(0.029, 0.006, 0, -0.09, 0, 0, 0, 0, 8, 4);
      b.ring(0.028, 0.006, 0, 0.11, 0, 0, 0, 0, 8, 4);
      b.m('clothRed').cyl(0.0255, 0.027, 0.13, 0, 0.49, 0, 0, 0, 0, 6);
      b.box(0.004, 0.13, 0.03, 0.012, 0.39, -0.03, 0.3, 0, 0);
      b.m('iron').plate([-0.04, 0.83, 0.06, 0.835, 0.2, 0.895, 0.285, 0.955, 0.312, 0.82, 0.3, 0.65, 0.262, 0.47, 0.205, 0.535, 0.095, 0.69, -0.04, 0.705], 0.042, 0.11, 0.312, 0, 0, 0);
      b.sc(0.45, 1, 1).cone(0.04, 0.15, 0, 0.768, -0.1, -MDL_HPI, 0, 0, 4);
      b.m('ironDark').box(0.054, 0.16, 0.062, 0, 0.768, 0);
      b.box(0.034, 0.2, 0.008, 0, 0.61, 0.024);
      b.box(0.034, 0.2, 0.008, 0, 0.61, -0.024);
      b.beam(0, 0.8, 0.06, 0, 0.86, 0.19, 0.048, 0.012);
      b.cyl(0.024, 0.021, 0.03, 0, 0.905, 0, 0, 0, 0, 6);
      b.m('bronze').sc(1, 0.8, 1).sph(0.036, 0, -0.205, 0, 0, 0, 0, 6, 4);
      for (const s of [-1, 1]) { b.sph(0.011, s * 0.028, 0.81, 0, 0, 0, 0, 5, 3); b.sph(0.011, s * 0.028, 0.725, 0, 0, 0, 0, 5, 3); b.sph(0.009, s * 0.018, 0.54, 0.024, 0, 0, 0, 5, 3); }
      break;
    }
    case 'frostbite_axe': {
      // rune axe: steel crescent with a glowing ice-blue edge, runes on both cheeks, icicle beard, crystal poll and pommel
      const ICE = Mats.color(0x9ad8ff, { emissive: 0x2a8cff, emissiveIntensity: 0.8 });
      b.m('woodDark').cyl(0.02, 0.026, 1.06, 0, 0.33, 0, 0, 0, 0, 6);
      b.m('leather').cyl(0.028, 0.029, 0.2, 0, 0.0, 0, 0, 0, 0, 6);
      b.m('iron');
      b.cyl(0.03, 0.03, 0.03, 0, 0.125, 0, 0, 0, 0, 6);
      b.cyl(0.028, 0.028, 0.03, 0, 0.38, 0, 0, 0, 0, 6);
      b.cyl(0.027, 0.027, 0.03, 0, 0.56, 0, 0, 0, 0, 6);
      b.cyl(0.031, 0.031, 0.03, 0, -0.115, 0, 0, 0, 0, 6);
      b.plate([-0.04, 0.81, 0.05, 0.815, 0.16, 0.875, 0.245, 0.955, 0.268, 0.81, 0.262, 0.67, 0.232, 0.5, 0.16, 0.6, 0.07, 0.68, -0.04, 0.69], 0.04, 0.17, 0.268, 0, 0, 0);
      b.m('ironDark').box(0.052, 0.15, 0.06, 0, 0.75, 0);
      b.cyl(0.023, 0.021, 0.03, 0, 0.865, 0, 0, 0, 0, 6);
      b.m(ICE);
      b.plate([0.236, 0.94, 0.258, 0.81, 0.252, 0.67, 0.224, 0.515, 0.245, 0.45, 0.298, 0.655, 0.305, 0.81, 0.262, 0.995], 0.03, 0.25, 0.305, 0, 0, 0);
      b.sc(0.35, 1, 1).cone(0.02, 0.085, 0, 0.51, 0.2, Math.PI, 0, 0, 4);                    // icicles under the beard
      b.sc(0.35, 1, 1).cone(0.016, 0.06, 0, 0.585, 0.15, Math.PI, 0, 0, 4);
      b.sc(0.5, 1, 1).cone(0.03, 0.13, 0, 0.75, -0.09, -MDL_HPI, 0, 0, 4);                      // crystal poll
      b.sc(0.5, 1, 1).cone(0.02, 0.08, 0, 0.8, -0.06, -1.0, 0, 0, 4);
      b.sc(0.5, 1, 1).cone(0.018, 0.07, 0, 0.7, -0.06, -2.1, 0, 0, 4);
      b.cone(0.027, 0.05, 0, -0.155, 0, Math.PI, 0, 0, 4);                                       // crystal pommel
      b.cone(0.027, 0.03, 0, -0.195, 0, 0, 0, 0, 4);
      b.cone(0.02, 0.05, 0, 0.905, 0, 0, 0, 0, 4);
      b.push(0, 0, 0, 0, MDL_HPI, 0);                                                            // runes (drawn in the blade plane)
      for (const s of [-1, 1]) {
        MDL_vpRune(b, 6, -0.075, 0.7, s * 0.0215, 0.085, 0.011, 0.005);
        MDL_vpRune(b, 2, -0.125, 0.69, s * 0.0215, 0.1, 0.011, 0.005);
        MDL_vpRune(b, 4, -0.17, 0.72, s * 0.017, 0.085, 0.01, 0.005);
      }
      b.pop();
      break;
    }
    case 'heal_mead': {
      // wooden tankard, golden mead with foam, a sprig of healing herbs; the hand closes around the handle
      b.m('wood');
      b.cyl(0.05, 0.044, 0.135, 0, 0.03, 0.072, 0, 0, 0, 8);
      b.ring(0.03, 0.0085, 0, 0.03, 0.012, 0, 0, MDL_HPI, 8, 4);
      b.m('ironDark');
      b.ring(0.05, 0.006, 0, 0.078, 0.072, 0, 0, 0, 8, 3);
      b.ring(0.046, 0.006, 0, -0.018, 0.072, 0, 0, 0, 8, 3);
      b.m(0xe0a23a).cyl(0.045, 0.045, 0.006, 0, 0.097, 0.072, 0, 0, 0, 8);
      b.m(0xf3e8c8);
      b.sc(1, 0.55, 1).sph(0.022, 0.016, 0.102, 0.06, 0, 0, 0, 5, 3);
      b.sc(1, 0.55, 1).sph(0.019, -0.016, 0.102, 0.082, 0, 0, 0, 5, 3);
      b.sc(1, 0.5, 1).sph(0.015, 0.012, 0.101, 0.096, 0, 0, 0, 5, 3);
      b.m('leaf');
      b.limb(-0.02, 0.095, 0.1, -0.035, 0.17, 0.115, 0.004, 0.003, 4);
      b.box(0.034, 0.004, 0.018, -0.045, 0.165, 0.108, 0.3, 0.4, 0.5);
      b.box(0.03, 0.004, 0.016, -0.02, 0.15, 0.122, -0.3, -0.5, -0.4);
      b.box(0.026, 0.004, 0.014, -0.04, 0.185, 0.12, 0.2, 1.2, 0.3);
      break;
    }
    case 'berserker_mead': {
      // drinking horn with bronze fittings, filled with blood-red mead; held just below the rim
      b.m('bone').tube([0, 0.115, 0.04, 0.047, 0, 0.05, 0.022, 0.04, 0, -0.03, 0.0, 0.03, 0, -0.1, -0.045, 0.02, 0, -0.15, -0.11, 0.011, 0, -0.165, -0.175, 0.005], 7, 2, true);
      b.m('bronze');
      b.ring(0.047, 0.007, 0, 0.115, 0.04, 0.27, 0, 0, 9, 4);
      b.cyl(0.0475, 0.045, 0.03, 0, 0.096, 0.035, 0.27, 0, 0, 8, true);
      b.sph(0.011, 0, -0.166, -0.186, 0, 0, 0, 5, 4);
      b.cyl(0.0125, 0.017, 0.03, 0, -0.135, -0.085, -2.2, 0, 0, 6);
      b.m(Mats.color(0xb02a22, { emissive: 0x5a0c08, emissiveIntensity: 0.5 })).cyl(0.0415, 0.0415, 0.005, 0, 0.1185, 0.041, 0.27, 0, 0, 8);
      b.m('leather');
      b.ring(0.034, 0.006, 0, 0.0, 0.008, 0.3, 0, 0, 8, 3);
      b.box(0.01, 0.11, 0.004, 0.034, -0.05, -0.02, -0.55, 0, 0);
      break;
    }
    case 'skald_stew': {
      // steaming wooden bowl resting on the palm, with a spoon
      b.m('wood');
      b.lathe([0.03, 0.0, 0.05, 0.004, 0.078, 0.03, 0.092, 0.065, 0.086, 0.066, 0.07, 0.03, 0.03, 0.018], 9, 0, 0.012, 0.06, 0, 0, 0);
      b.cyl(0.03, 0.034, 0.012, 0, 0.012, 0.06, 0, 0, 0, 8);
      b.limb(0.03, 0.07, 0.085, 0.085, 0.16, 0.13, 0.006, 0.005, 4);
      b.sc(1, 0.5, 1.3).sph(0.015, 0.024, 0.062, 0.08, 0, 0, 0, 5, 3);
      b.m(0xb47a3c).cyl(0.08, 0.08, 0.006, 0, 0.066, 0.06, 0, 0, 0, 9);
      b.m(0xd89a50);
      b.sc(1, 0.6, 1).sph(0.018, -0.03, 0.07, 0.045, 0, 0, 0, 5, 3);
      b.sc(1, 0.6, 1).sph(0.015, 0.02, 0.07, 0.03, 0, 0, 0, 5, 3);
      b.box(0.026, 0.014, 0.022, -0.012, 0.072, 0.09, 0, 0.5, 0);
      b.m('leaf');
      b.sc(1, 0.6, 1).sph(0.012, 0.036, 0.071, 0.07, 0, 0, 0, 5, 3);
      b.sc(1, 0.6, 1).sph(0.011, -0.045, 0.071, 0.08, 0, 0, 0, 5, 3);
      b.box(0.022, 0.004, 0.008, 0.0, 0.074, 0.05, 0, 0.8, 0);
      break;
    }
    case 'rune_staff_wood':                       // v5 (§22.14): the staffs in the hand (gem with a steady glow)
    case 'rune_staff_iron': {
      const iron = id === 'rune_staff_iron';
      MDL_staffBuild(b, iron, MDL_staffGemStatic(iron));
      break;
    }
    default: {
      b.m('leather').sc(1, 0.9, 0.8).sph(0.065, 0, -0.03, 0, 0, 0, 0, 7, 5);
      b.cyl(0.02, 0.034, 0.05, 0, 0.035, 0, 0, 0, 0, 6);
      b.cyl(0.03, 0.02, 0.03, 0, 0.07, 0, 0, 0, 0, 6);
      b.m('rope').ring(0.023, 0.006, 0, 0.055, 0, 0, 0, 0, 8, 4);
      b.m('bronze').sph(0.012, 0, -0.02, 0.052, 0, 0, 0, 5, 4);
    }
  }
  e = b.finish();
  MDL_GEO.set(key, e);
  return e;
}

// Items carried upright (drinks, bowls) instead of pointing forward like a tool: userData.hold = 'cup' (see MDL_HOLD).
const MDL_UPRIGHT = { heal_mead: 1, berserker_mead: 1, skald_stew: 1 };
// Models that exist even when ITEMS has no entry for the id (the v2 items; the tool type is the fallback for the hold pose).
const MDL_ITEM_TOOL = { war_axe: 'axe', frostbite_axe: 'axe', heal_mead: null, berserker_mead: null, skald_stew: null,
  rune_staff_wood: null, rune_staff_iron: null };
// v5: rune staffs are carried upright like a walking staff (userData.hold = 'staff', MDL_HOLD.staff).
const MDL_STAFF_IDS = { rune_staff_wood: 1, rune_staff_iron: 1 };

function MDL_makeHeldItem(itemId) {
  const def = ITEMS[itemId] || null;
  const known = !def && Object.prototype.hasOwnProperty.call(MDL_ITEM_TOOL, itemId);
  let gid = def || known ? itemId : '_pouch';
  if (def && def.type === 'staff' && MDL_STAFF_IDS[gid] !== 1) gid = 'rune_staff_wood';     // unknown staff ids → wood look
  const e = MDL_itemGeo(gid);
  const mesh = new THREE.Mesh(e.geometry, e.materials.length === 1 ? e.materials[0] : e.materials);
  mesh.castShadow = true;
  const tool = def ? (def.tool ? def.tool : null) : (known ? MDL_ITEM_TOOL[itemId] : null);
  if (tool !== 'torch' && tool !== 'bow') {
    mesh.name = 'held:' + gid;
    mesh.userData.itemId = itemId;
    mesh.userData.tool = tool;
    if (MDL_UPRIGHT[gid] === 1) mesh.userData.hold = 'cup';
    else if (MDL_STAFF_IDS[gid] === 1) mesh.userData.hold = 'staff';
    return mesh;
  }
  const g = new THREE.Group();
  g.name = 'held:' + gid;
  g.userData.itemId = itemId;
  g.userData.tool = tool;
  g.add(mesh);
  if (tool === 'torch') {
    const flame = MDL_mesh('item:torchFlame', (b) => {
      b.m(Mats.basic(0xffd25a)).cone(0.036, 0.2, 0, 0.1, 0, 0, 0, 0, 5);
      b.m(Mats.basic(0xfff3c0)).sph(0.024, 0, 0.035, 0, 0, 0, 0, 5, 4);
      b.m(Mats.basic(0xff6a10, { opacity: 0.8 })).cone(0.064, 0.32, 0, 0.16, 0, 0, 0, 0, 6);
      b.cone(0.03, 0.16, 0.035, 0.1, 0.01, 0, 0, -0.35, 5);
      b.cone(0.026, 0.14, -0.03, 0.09, -0.02, 0.2, 0, 0.4, 5);
    }, false);
    flame.position.y = 0.6;
    g.add(flame);
    g.userData.flame = flame;
    // Cheap flicker: call with a running time in seconds.
    g.userData.flicker = (t) => {
      const a = Math.sin(t * 17.3) * 0.5 + Math.sin(t * 29.7 + 1.3) * 0.3 + Math.sin(t * 7.1 + 0.4) * 0.2;
      flame.scale.set(1 + a * 0.12, 1 + a * 0.22 + Math.sin(t * 11.9) * 0.08, 1 - a * 0.1);
      flame.rotation.y = t * 3.1;
      flame.rotation.z = Math.sin(t * 9.4) * 0.09;
      flame.rotation.x = Math.sin(t * 6.7 + 2) * 0.07;
    };
  } else {
    // Bow string: two halves pivoting at the limb tips, meeting at the nock point; plus a nocked arrow.
    const half = 0.665, zs = -0.132;
    const sGeo = MDL_GEO.get('item:bowString') || (() => {
      const b = new MDL_Builder();
      b.m(0xd8d0bc).limb(0, 0, 0, 0, -half, 0, 0.0035, 0.0035, 4);
      const s = b.finish();
      MDL_GEO.set('item:bowString', s);
      return s;
    })();
    const up = new THREE.Mesh(sGeo.geometry, sGeo.materials[0]);
    up.position.set(0, half, zs);
    const lo = new THREE.Mesh(sGeo.geometry, sGeo.materials[0]);
    lo.position.set(0, -half, zs);
    lo.rotation.z = Math.PI;
    lo.rotation.order = 'ZXY';
    g.add(up, lo);
    const arrow = MDL_mesh('item:bowArrow', (b) => MDL_arrowParts(b, false, 0.39), false);
    arrow.position.set(0.012, 0.02, zs);
    arrow.visible = false;
    g.add(arrow);
    g.userData.arrow = arrow;
    // d = draw length in metres (0 = at rest).
    g.userData.setDraw = (d) => {
      d = d > 0 ? d : 0;
      const a = Math.atan2(d, half), s = Math.sqrt(half * half + d * d) / half;
      up.rotation.x = a; up.scale.y = s;
      lo.rotation.x = a; lo.scale.y = s;
      arrow.position.z = zs - d;
    };
  }
  return g;
}

function MDL_makeArrow(tranq) {
  const mesh = MDL_mesh(tranq ? 'arrow:tranq' : 'arrow', (b) => MDL_arrowParts(b, !!tranq, 0), false);
  mesh.name = tranq ? 'arrow:tranq' : 'arrow';
  return mesh;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// The Viking
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MDL_ik = [0, 0];

// Planar two-bone arm IK. (dy, dz) = hand target relative to the shoulder in the spine frame.
// Writes [shoulder pitch, elbow pitch] into MDL_ik.
function MDL_armIK(dy, dz) {
  const L1 = 0.31, L2 = 0.335;
  let D = Math.sqrt(dy * dy + dz * dz);
  D = D < 0.14 ? 0.14 : (D > L1 + L2 - 0.004 ? L1 + L2 - 0.004 : D);
  const cg = clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1);
  const ca = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
  MDL_ik[0] = Math.atan2(-dz, -dy) + Math.acos(ca);
  MDL_ik[1] = -(Math.PI - Math.acos(cg));
}

// tool type → [tool pitch tau (0 = upright, π/2 = pointing forward), shoulder pitch, elbow pitch, shoulder roll]
const MDL_HOLD = {
  axe: [0.85, -0.08, -0.6, -0.12], pick: [0.85, -0.08, -0.6, -0.12], club: [0.85, -0.08, -0.6, -0.12],
  sword: [1.0, -0.1, -0.62, -0.14], spear: [0.07, 0.02, -0.3, -0.16], bow: [1.35, -0.08, -0.5, -0.12],
  torch: [0.22, -0.5, -1.15, -0.28], other: [1.0, 0, -0.55, -0.1],
  cup: [0.1, -0.22, -1.2, -0.14],               // v2: mugs, horns and bowls stay upright
  staff: [0.12, -0.06, -0.62, -0.12]            // v5: rune staff carried upright beside the body
};
const MDL_RIDE = { horse: [0.5, -1.0, 1.2, -0.3], bear: [0.8, -1.12, 1.25, -0.5], mammoth: [0.36, -1.36, 1.38, -0.12], wolf: [0.46, -1.3, 2.0, -0.36],
  // v6 defaults for the beasts of 32-beasts.js (a descriptor's `ride` wins, see MDL_ridePose)
  elk: [0.62, -1.05, 1.25, -0.36], sabretooth: [0.55, -1.18, 1.55, -0.38], panther: [0.48, -1.25, 1.8, -0.36],
  griffin: [0.6, -1.1, 1.45, -0.4], iceboar: [0.66, -1.2, 1.6, -0.42] };   // wolf: knees drawn up (jockey seat) – the feet hung down to the paws
const MDL_ACT_DUR = { swing: 0.5, chop: 0.6, stab: 0.5, shoot: 0.75, roll: 0.6, eat: 1.1, hurt: 0.35, interact: 0.5, cast: 0.55 };
const MDL_E8 = Math.PI / 8;

function MDL_vikingTorso(b, mat, rt, rb) {
  b.uv(mat === 'chainmail' ? 2.2 : 1).m(mat);
  b.sc(1, 1, 0.58).cyl(rt, rb, 0.4, 0, 1.32, 0, 0, 0, 0, 8, false, MDL_E8);
  b.sc(1, 1, 0.62).cyl(0.13, rt - 0.004, 0.075, 0, 1.556, 0, 0, 0, 0, 8, false, MDL_E8);
  b.cyl(0.08, 0.094, 0.04, 0, 1.6, 0, 0, 0, 0, 8);
  b.uv(1);
}

function MDL_vikingBelt(b, r, h, big) {
  b.m('leather').sc(1, 1, 0.66).cyl(r, r, h, 0, 1.115, 0, 0, 0, 0, 8, false, MDL_E8);
  b.box(0.036, 0.18, 0.012, 0.06, 1.02, r * 0.66 - 0.004, 0, 0, -0.1);
  b.box(0.08, 0.1, 0.065, -r + 0.01, 1.045, 0.05, 0, 0.25, 0);
  b.box(0.084, 0.045, 0.07, -r + 0.008, 1.085, 0.052, 0, 0.25, 0);
  b.m('bronze').box(big ? 0.085 : 0.066, big ? 0.075 : 0.06, 0.02, 0, 1.115, r * 0.66 - 0.006);
  b.box(0.03, 0.03, 0.026, 0, 1.115, r * 0.66 - 0.002, 0, 0, 0.785);
  b.sph(0.012, -r + 0.03, 1.07, 0.088, 0, 0, 0, 5, 4);
}

// ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
//  v6 (§23.13): Viking armour by slot and tier. Every piece is a cached merged geometry per (shape, tier), collapsed into
//  ≤ 2 material families (MDL_collapse) with per-vertex glow: class 1 = upgrade trim (scaled by mdlK.x: 0 / +4 faint /
//  +5 strong), class 2 = rune / legend glow lines (mdlK.y, pulsing). Upgrade level = family material swap (cached).
// ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
const MDL_UPK = [{ value: new THREE.Vector3(0, 1, 1) }, { value: new THREE.Vector3(0.42, 1.35, 1) }, { value: new THREE.Vector3(1.1, 1.9, 1) }];
const MDL_UPK_BASE = [1, 1.35, 1.9];
const MDL_GEAR_GLOW = { rune: 0x7fb8ff, legend: 0xffd27a };          // upgrade trim glow per tier (default warm gold)
const MDL_METAL_TEX = { iron: 1, chainmail: 1, bronze: 1, gold: 1, ironDark: 1 };
// Legendary ids with own looks (others of tier 'legend' use the rune shapes with gold trim).
const MDL_LEGEND = { helm_jarl: 'jarl', cloak_valkyrie: 'valkyrie', shield_yggdrasil: 'yggdrasil', talisman_odin: 'odin' };
const MDL_TIER_OF = { leather_armor: 'leather', fur_armor: 'fur', iron_armor: 'iron', iron_helmet: 'iron', round_shield: 'wood' };
const MDL_SHAPE_BY_TIER = {
  head: { leather: 'cap', fur: 'cap', wood: 'cap', bronze: 'spangen', iron: 'nasal', steel: 'closed', rune: 'rune', legend: 'rune' },
  body: { leather: 'leather', fur: 'fur', wood: 'leather', bronze: 'scale', iron: 'mail', steel: 'plate', rune: 'runemail', legend: 'runemail' },
  legs: { leather: 'leggings', fur: 'leggings', wood: 'leggings', bronze: 'greaves', iron: 'greaves', steel: 'greaves', rune: 'greaves', legend: 'greaves' },
  feet: { leather: 'boots', fur: 'boots', wood: 'boots', bronze: 'sabatons', iron: 'sabatons', steel: 'sabatons', rune: 'sabatons', legend: 'sabatons' },
  cloak: { leather: 'fur', fur: 'fur', wood: 'fur', bronze: 'fur', iron: 'fur', steel: 'fur', rune: 'rune', legend: 'rune' },
  shield: { leather: 'wood', fur: 'wood', wood: 'wood', bronze: 'iron', iron: 'iron', steel: 'steel', rune: 'rune', legend: 'rune' },
  talisman: { leather: 'tooth', fur: 'tooth', wood: 'tooth', bronze: 'silver', iron: 'silver', steel: 'silver', rune: 'rune', legend: 'odin' }
};
const MDL_TALI_ID = { talisman_wolf: 'tooth', silver_ring: null, talisman_silver: 'silver', rune_amulet: 'rune', talisman_odin: 'odin' };
// z of the chest front at y ≈ 1.4 per body shape (talisman pendant) and of the back (staff strap)
const MDL_BODY_FRONT = { tunic: 0.148, leather: 0.165, fur: 0.185, mail: 0.162, scale: 0.182, plate: 0.19, runemail: 0.178 };
const MDL_BODY_BACK = { tunic: -0.215, leather: -0.235, fur: -0.3, mail: -0.235, scale: -0.25, plate: -0.26, runemail: -0.245 };
const MDL_CLOAK_BACK = { fur: -0.33, rune: -0.29, valkyrie: -0.32 };

// slot + item id → { shape, tier } (null = nothing visible); unknown tiers fall back to the nearest look.
function MDL_gearLook(slot, id) {
  if (typeof id !== 'string' || !id) return null;
  const tab = MDL_SHAPE_BY_TIER[slot];
  if (!tab) return null;
  const it = typeof ITEMS !== 'undefined' && ITEMS ? ITEMS[id] : null;
  let tier = it && typeof it.gearTier === 'string' ? it.gearTier : (MDL_TIER_OF[id] || null);
  if (!tier || !tab[tier]) {
    const m = /(leather|fur|bronze|iron|steel|rune|wood)/.exec(id);
    tier = m ? m[1] : (slot === 'shield' ? 'wood' : (slot === 'talisman' ? 'leather' : (slot === 'head' ? 'iron' : 'leather')));
  }
  if (slot === 'talisman' && Object.prototype.hasOwnProperty.call(MDL_TALI_ID, id)) {
    const sh = MDL_TALI_ID[id];
    return sh ? { shape: sh, tier } : null;
  }
  const L = MDL_LEGEND[id];
  if (L && MDL_VK_SHAPES[slot] && MDL_VK_SHAPES[slot][L]) return { shape: L, tier: 'legend' };
  return { shape: tab[tier], tier };
}

// Lambert copy of a (metal / trim) material: same map + colour, base name kept (MDL_collapse keeps textures by base name).
function MDL_lamOf(m, glowHex) {
  const key = 'lam|' + m.uuid + '|' + (glowHex || 0);
  let l = MDL_VAR.get(key);
  if (l) return l;
  l = new THREE.MeshLambertMaterial({ map: m.map || null, flatShading: true, side: m.side });
  if (m.color) l.color.copy(m.color);
  if (glowHex) l.emissive.setHex(glowHex);
  else if (m.emissive) { l.emissive.copy(m.emissive); l.emissiveIntensity = m.emissiveIntensity; }
  l.name = String(m.name || '').split('|')[0] + '|lam';
  MDL_VAR.set(key, l);
  return l;
}

// fix: Walkürenumhang feathers / sheet — plain white (flat family, no cloth weave) with a soft self-light (glow class 0, always on), so the
// legendary cloak reads as white feathers even on its shaded side instead of a grey mesh. Cached per colour pair.
function MDL_valkMat(hex, em) {
  const key = 'valk|' + hex + '|' + em;
  let m = MDL_VAR.get(key);
  if (!m) {
    m = Mats.get('cloth').clone();
    m.map = null;                         // final fix: no texture — the family collapse multiplied white by the cloth average (grey)
    m.color.setHex(hex);
    if (m.emissive) m.emissive.setHex(em);
    m.side = THREE.DoubleSide;
    m.name = key;
    MDL_VAR.set(key, m);
  }
  return m;
}

// Emissive line material carrying its glow class (2 = rune / legend lines, always on).
function MDL_glowLine(hex) {
  const key = 'gl|' + hex;
  let m = MDL_VAR.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: 0x0c1420, emissive: hex, emissiveIntensity: 1, flatShading: true });
    m.name = 'gl|' + hex;
    m.userData.mdlGlowCls = 2;
    m.userData.mdlKeep = true;
    MDL_VAR.set(key, m);
  }
  return m;
}

// Tier material set (cached). Pieces author with T.main / T.alt / T.trim / T.mail / T.glow (+ T.fur, T.cloth).
const MDL_GEAR_T = new Map();
function MDL_gearT(tier) {
  let T = MDL_GEAR_T.get(tier);
  if (T) return T;
  const v = MDL_variant;
  const glowHex = MDL_GEAR_GLOW[tier] || 0xffb45a;
  const D = {
    leather: { main: v('leather', 0xf2dcc4, false, 1.05), alt: 'leatherDark', trim: 'bronze', mainTex: 'leather', altTex: 'leatherDark', metal: false },
    fur: { main: 'fur', alt: 'leather', trim: 'bronze', mainTex: 'fur', altTex: 'leather', metal: false },
    bronze: { main: 'bronze', alt: 'leatherDark', trim: v('bronze', 0xffe4b8, false, 1.3), mainTex: 'bronze', altTex: 'leatherDark', metal: true },
    iron: { main: 'iron', alt: 'leatherDark', trim: 'bronze', mainTex: 'iron', altTex: 'leatherDark', metal: true },
    steel: { main: v('iron', 0xcfd6e0, false, 1.25), alt: 'leatherDark', trim: v('gold', 0xe0cca0), mainTex: 'iron', altTex: 'leatherDark', metal: true },
    rune: { main: v('iron', 0x5a6478, false, 1.0), alt: 'leatherDark', trim: v('iron', 0xd2dcec, false, 1.3), mainTex: 'iron', altTex: 'leatherDark', metal: true },
    legend: { main: v('iron', 0xe2e6ec, false, 1.18), alt: 'leatherDark', trim: 'gold', mainTex: 'iron', altTex: 'leatherDark', metal: true },
    wood: { main: 'plank', alt: 'iron', trim: 'iron', mainTex: 'plank', altTex: 'iron', metal: false }
  }[tier] || null;
  if (!D) return MDL_gearT('iron');
  const get = (m) => (typeof m === 'string' ? Mats.get(m) : m);
  T = { tier, main: get(D.main), alt: get(D.alt), trim: get(D.trim), mainTex: D.mainTex, altTex: D.altTex, metal: D.metal, glowHex };
  T.mail = tier === 'steel' ? v('chainmail', 0xdfe4ec, false, 1.15) : (tier === 'rune' ? v('chainmail', 0x66748e) :
    (tier === 'legend' ? v('chainmail', 0xe8ecf2, false, 1.1) : (tier === 'bronze' ? v('chainmail', 0xd8b890) : Mats.get('chainmail'))));
  T.mailDS = tier === 'steel' ? v('chainmail', 0xdfe4ec, true, 1.15) : (tier === 'rune' ? v('chainmail', 0x66748e, true) :
    (tier === 'legend' ? v('chainmail', 0xe8ecf2, true, 1.1) : (tier === 'bronze' ? v('chainmail', 0xd8b890, true) : v('chainmail', null, true))));
  T.glow = tier === 'rune' ? MDL_glowLine(0x4f9cff) : (tier === 'legend' ? MDL_glowLine(0xffbf48) : null);
  T.fur = Mats.get('furGrey');
  // materials whose vertices take the upgrade glow (never the piece's main material)
  T.trimSet = new Set([T.trim]);
  for (const n of ['bronze', 'gold']) { const m = Mats.get(n); if (m !== T.main) T.trimSet.add(m); }
  MDL_GEAR_T.set(tier, T);
  return T;
}

function MDL_isMetalTex(map) { return !!(map && MDL_METAL_TEX[String(map.name || '').split('|')[0]]); }

// Family material per (texture, side, glow level, metal) — vertex colours + per-vertex glow (MDL_glowCompile).
function MDL_gearFamMat(fam, lvl, metal) {
  const key = 'gf|' + (fam.map ? fam.map.uuid : 'flat') + '|' + (fam.double ? 1 : 0) + '|' + lvl + '|' + (metal ? 1 : 0);
  let m = MDL_VAR.get(key);
  if (m) return m;
  const p = { map: fam.map || null, vertexColors: true, flatShading: true, side: fam.double ? THREE.DoubleSide : THREE.FrontSide };
  if (metal) { p.roughness = 0.46; p.metalness = 0.34; m = new THREE.MeshStandardMaterial(p); }
  else m = new THREE.MeshLambertMaterial(p);
  m.name = 'vc|gear|' + (fam.map ? fam.map.name : 'flat');
  m.userData.mdlK = MDL_UPK[lvl] || MDL_UPK[0];
  m.onBeforeCompile = MDL_glowCompile;
  MDL_VAR.set(key, m);
  return m;
}

// Collapsed geometry of one gear sub-mesh (cached per key + tier). fam = { keep: [texNames], into: texName }.
function MDL_gearGeo(key, T, abs, build, fam) {
  const ck = 'vkg:' + key + ':' + T.tier;
  let e = MDL_GEO.get(ck);
  if (e) return e;
  const b = new MDL_Builder();
  b.at(abs[0], abs[1], abs[2]);
  build(b, T);
  const raw = b.finish();
  const glow = new Map();
  const mats = raw.materials.map((m) => {
    let cls = m.userData && m.userData.mdlGlowCls ? m.userData.mdlGlowCls : 0;
    let r = m;
    if (!cls && T.trimSet.has(m)) { cls = 1; r = MDL_lamOf(m, T.glowHex); }
    else if (!cls && m.isMeshStandardMaterial) r = MDL_lamOf(m, 0);
    if (cls) glow.set(r, cls);
    return r;
  });
  const keep = {}, tex = (k) => (k === '$main' ? T.mainTex : (k === '$alt' ? T.altTex : k));
  if (fam && fam.keep) for (const k of fam.keep) keep[tex(k)] = 1;
  const into = fam && fam.into ? tex(fam.into) : null;
  if (into) keep[into] = 1;
  const col = MDL_collapse([{ e: { geometry: raw.geometry, materials: mats } }], { keep, flatInto: into, glow });
  raw.geometry.dispose();
  col.geometry.userData.mdlKey = ck;
  e = { geometry: col.geometry, fams: col.fams, metal: col.fams.map((f) => (f.map ? MDL_isMetalTex(f.map) : T.metal)), mats: [] };
  MDL_GEO.set(ck, e);
  return e;
}

function MDL_gearMats(e, lvl) {
  let a = e.mats[lvl];
  if (!a) {
    const arr = e.fams.map((f, i) => MDL_gearFamMat(f, lvl, e.metal[i]));
    a = e.mats[lvl] = arr.length === 1 ? arr[0] : arr;
  }
  return a;
}

// ── shape helpers ────────────────────────────────────────────────────────────────────────────
// Tube points of a band following a lathe profile [r, y, ...] at azimuth phi (0 = front), radial offset off.
function MDL_profBand(prof, phi, sx, sz, cz, off, rad, from, to) {
  const out = [], s = Math.sin(phi), c = Math.cos(phi);
  const i0 = from || 0, i1 = to === undefined ? prof.length : to;
  for (let i = i0; i < i1; i += 2) { const r = prof[i] + off; out.push(s * r * sx, prof[i + 1], cz + c * r * sz, rad); }
  return out;
}

// Studs around a lathe profile ring at height index k
function MDL_studRing(b, r, y, cz, sx, sz, n, sr, skipBack) {
  for (let i = 0; i < n; i++) {
    const a = i / n * MDL_TAU;
    if (skipBack && Math.cos(a) < -0.5) continue;
    b.sph(sr, Math.sin(a) * r * sx, y, cz + Math.cos(a) * r * sz, 0, 0, 0, 4, 3);
  }
}

const MDL_HELM_DOME = [0.144, 1.738, 0.143, 1.79, 0.135, 1.84, 0.115, 1.885, 0.085, 1.922, 0.045, 1.948, 0.001, 1.958];
const MDL_HELM_ROUND = [0.142, 1.735, 0.142, 1.785, 0.134, 1.835, 0.115, 1.875, 0.085, 1.905, 0.045, 1.922, 0.001, 1.926];

function MDL_aventail(b, mat, r, y, h, back) {
  b.uv(2.2).m(mat);
  b.sc(1, 1, 1.06).arc(r, r + 0.025, h, back ? Math.PI - 2.0 : Math.PI - 2.4, back ? 4.0 : 4.8, 0, y, -0.004, 0, 0, 0, 8);
  b.uv(1);
}

// Viking torso shell (like MDL_vikingTorso) with explicit radii; mat any material.
function MDL_vkShell(b, mat, rt, rb, uvk) {
  b.uv(uvk || 1).m(mat);
  b.sc(1, 1, 0.58).cyl(rt, rb, 0.4, 0, 1.32, 0, 0, 0, 0, 10, false, MDL_E8);
  b.sc(1, 1, 0.62).cyl(0.135, rt - 0.004, 0.075, 0, 1.556, 0, 0, 0, 0, 10, false, MDL_E8);
  b.cyl(0.082, 0.096, 0.04, 0, 1.6, 0, 0, 0, 0, 8);
  b.uv(1);
}

// Overlapping scale rows on the torso (bronze Schuppenpanzer).
function MDL_vkScales(b, mat, rows, y0, dy, rt, rb, n) {
  b.m(mat);
  for (let r = 0; r < rows; r++) {
    const y = y0 - r * dy, f = clamp((y - 1.12) / 0.4, 0, 1), R = lerp(rb, rt, f) + 0.014;
    for (let i = 0; i < n; i++) {
      const a = (i + (r & 1 ? 0.5 : 0)) / n * MDL_TAU;
      const x = Math.sin(a) * R, z = Math.cos(a) * R * 0.58, ry = Math.atan2(0.58 * Math.sin(a), Math.cos(a));
      b.sc(1.15, 1.35, 0.32).sph(0.034, x, y, z, 0.32, ry, 0, 5, 3);
    }
  }
}

// (final fix: the leather skirt's alternate panels are a mid-brown tint of the leather family — leatherDark merged into the
// leather family read as two black holes beside the buckle)
function MDL_tassets(b, back, A, B, T) {
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.55 + (back ? Math.PI : 0), dark = (i & 1) !== 0;
    const x = Math.sin(a) * 0.235, z = Math.cos(a) * 0.235 * 0.68;
    b.m(dark ? B : A).box(0.11, 0.2 + (dark ? 0 : 0.03), 0.016, x, 0.985 - (dark ? 0 : 0.015), z, 0, a, 0);
    b.m(T).box(0.03, 0.03, 0.02, x, 0.91, z + (back ? -0.004 : 0.004), 0, a, 0.785);
  }
}

const MDL_TUNIC = () => MDL_variant('cloth', 0xe6ecdc, false, 1.5);
const MDL_TUNIC_DS = () => MDL_variant('cloth', 0xe6ecdc, true, 1.5);

// Sub-mesh: { p: pivot, k: key, s: casts shadow, f: { keep, into }, b(b, T), o: built at the origin (no pivot offset),
//   ry: mesh rotation y, tag }
const MDL_VK_SHAPES = {
  body: {
    tunic: [
      { p: 'spine', k: 'torso', s: true, f: { keep: ['cloth'], into: 'cloth' }, b: (b) => {
        MDL_vikingTorso(b, MDL_TUNIC(), 0.265, 0.197);
        b.m('leather');
        b.beam(-0.2, 1.565, 0.1, 0.17, 1.14, 0.125, 0.05, 0.014);
        b.beam(-0.2, 1.565, -0.1, 0.17, 1.14, -0.125, 0.05, 0.014);
        b.box(0.05, 0.03, 0.2, -0.2, 1.585, 0);
        b.box(0.012, 0.1, 0.012, 0, 1.52, 0.152, 0, 0, 0);
        b.box(0.05, 0.01, 0.012, 0, 1.545, 0.153, 0, 0, 0.5);
        b.box(0.05, 0.01, 0.012, 0, 1.51, 0.153, 0, 0, -0.5);
      } },
      { p: 'hips', k: 'belt', f: { keep: ['leather'], into: 'leather' }, b: (b) => MDL_vikingBelt(b, 0.208, 0.062, false) },
      { p: 'flapF', k: 'flapF', f: { keep: ['cloth'], into: 'cloth' }, b: (b) => { b.m(MDL_TUNIC_DS()).sc(1, 1, 0.68).arc(0.2, 0.248, 0.27, -1.75, 3.5, 0, 0.965, 0, 0, 0, 0, 6); } },
      { p: 'flapB', k: 'flapB', f: { keep: ['cloth'], into: 'cloth' }, b: (b) => { b.m(MDL_TUNIC_DS()).sc(1, 1, 0.68).arc(0.2, 0.248, 0.27, Math.PI - 1.75, 3.5, 0, 0.965, 0, 0, 0, 0, 6); } },
      { p: 'shL', k: 'sleeve', f: { keep: ['cloth'], into: 'cloth' }, b: (b) => { b.m(MDL_TUNIC()).cyl(0.093, 0.086, 0.2, 0.295, 1.42, 0, 0, 0, 0, 7); b.sph(0.096, 0.295, 1.5, 0, 0, 0, 0, 7, 5); } },
      { p: 'shR', k: 'sleeve', f: { keep: ['cloth'], into: 'cloth' }, same: 'shL' }
    ],
    leather: [
      { p: 'spine', k: 'torso', s: true, f: { keep: ['leather', 'leatherDark'], into: 'leather' }, b: (b, T) => {
        MDL_vikingTorso(b, 'leather', 0.277, 0.206);
        b.m('leatherDark');
        b.sc(1, 1, 0.58).cyl(0.2575, 0.251, 0.035, 0, 1.4, 0, 0, 0, 0, 8, false, MDL_E8);
        b.sc(1, 1, 0.58).cyl(0.236, 0.2295, 0.035, 0, 1.275, 0, 0, 0, 0, 8, false, MDL_E8);
        b.sc(1, 1, 0.58).cyl(0.2145, 0.21, 0.03, 0, 1.155, 0, 0, 0, 0, 8, false, MDL_E8);
        for (const s of [-1, 1]) {
          b.beam(s * 0.135, 1.6, 0.06, s * 0.115, 1.42, 0.158, 0.06, 0.016);
          b.beam(s * 0.135, 1.6, -0.06, s * 0.115, 1.42, -0.158, 0.06, 0.016);
          b.box(0.065, 0.02, 0.13, s * 0.135, 1.6, 0);
        }
        b.m('bronze');
        for (const s of [-1, 1]) {
          for (let k = 0; k < 3; k++) b.box(0.022, 0.022, 0.014, s * 0.085, 1.34 - k * 0.065, 0.142 - k * 0.006, 0, 0, 0.785);
          b.box(0.026, 0.026, 0.016, s * 0.12, 1.47, 0.162, 0, 0, 0.785);
        }
        b.m(MDL_TUNIC()).cyl(0.086, 0.1, 0.03, 0, 1.612, 0, 0, 0, 0, 8);
      } },
      { p: 'hips', k: 'belt', f: { keep: ['leather'], into: 'leather' }, b: (b) => MDL_vikingBelt(b, 0.215, 0.075, true) },
      { p: 'flapF', k: 'flapF', f: { keep: ['cloth', 'leather'], into: 'leather' }, b: (b) => { b.m(MDL_TUNIC_DS()).sc(1, 1, 0.68).arc(0.2, 0.235, 0.2, -1.75, 3.5, 0, 1.0, 0, 0, 0, 0, 6); MDL_tassets(b, false, 'leather', MDL_variant('leather', 0xc89f78), 'bronze'); } },
      { p: 'flapB', k: 'flapB', f: { keep: ['cloth', 'leather'], into: 'leather' }, b: (b) => { b.m(MDL_TUNIC_DS()).sc(1, 1, 0.68).arc(0.2, 0.235, 0.2, Math.PI - 1.75, 3.5, 0, 1.0, 0, 0, 0, 0, 6); MDL_tassets(b, true, 'leather', MDL_variant('leather', 0xc89f78), 'bronze'); } },
      { p: 'shL', k: 'sleeve', f: { keep: ['leather'], into: 'leather' }, b: (b) => {
        b.m(MDL_TUNIC()).cyl(0.09, 0.084, 0.2, 0.295, 1.41, 0, 0, 0, 0, 7);
        b.m('leatherDark').sc(1.08, 0.72, 1.12).sph(0.108, 0.3, 1.505, 0, 0, 0, 0, 7, 5);
        b.m('leather').cyl(0.104, 0.1, 0.07, 0.297, 1.435, 0, 0, 0, 0, 7);
        b.m('bronze').sph(0.016, 0.295, 1.52, 0.108, 0, 0, 0, 5, 4);
      } },
      { p: 'shR', k: 'sleeve', same: 'shL' }
    ],
    fur: [
      { p: 'spine', k: 'torso', s: true, f: { keep: ['fur', 'furGrey'], into: 'fur' }, b: (b) => {
        MDL_vikingTorso(b, 'fur', 0.287, 0.216);
        b.m('furGrey');
        b.sc(1, 0.42, 0.72).sph(0.31, 0, 1.56, -0.012, 0, 0, 0, 9, 5);
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * MDL_TAU + 0.39;
          b.sc(1.1, 0.85, 1).sph(0.085, Math.sin(a) * 0.17, 1.6 - Math.abs(Math.sin(a)) * 0.025, Math.cos(a) * 0.12 - 0.01, 0, a, 0, 6, 4);
        }
        b.cone(0.07, 0.2, 0.1, 1.47, 0.155, Math.PI, 0, -0.2, 5);
        b.cone(0.07, 0.2, -0.1, 1.47, 0.155, Math.PI, 0, 0.2, 5);
        b.m('leather');
        b.beam(-0.19, 1.5, 0.165, 0.16, 1.15, 0.136, 0.045, 0.016);
        b.beam(0.19, 1.5, 0.165, -0.16, 1.15, 0.136, 0.045, 0.016);
        b.m('bronze').cyl(0.042, 0.042, 0.022, 0, 1.325, 0.166, MDL_HPI, 0, 0, 8);
        b.cyl(0.02, 0.02, 0.03, 0, 1.325, 0.17, MDL_HPI, 0, 0, 6);
      } },
      { p: 'hips', k: 'belt', f: { keep: ['leather'], into: 'leather' }, b: (b) => MDL_vikingBelt(b, 0.224, 0.07, true) },
      { p: 'flapF', k: 'flapF', f: { keep: ['fur'], into: 'fur' }, b: (b) => MDL_furKilt(b, false) },
      { p: 'flapB', k: 'flapB', f: { keep: ['fur'], into: 'fur' }, b: (b) => MDL_furKilt(b, true) },
      { p: 'shL', k: 'sleeve', f: { keep: ['furGrey', 'fur'], into: 'furGrey' }, b: (b) => {
        b.m('furGrey').sc(1.12, 0.92, 1.18).sph(0.128, 0.305, 1.5, 0, 0, 0, 0, 7, 5);
        b.cone(0.06, 0.16, 0.355, 1.4, 0.02, Math.PI, 0, 0.3, 5);
        b.cone(0.055, 0.15, 0.3, 1.39, 0.085, Math.PI - 0.3, 0, 0.05, 5);
        b.cone(0.055, 0.15, 0.3, 1.39, -0.085, Math.PI + 0.3, 0, 0.05, 5);
        b.m('fur').cyl(0.092, 0.086, 0.14, 0.295, 1.36, 0, 0, 0, 0, 7);
      } },
      { p: 'shR', k: 'sleeve', same: 'shL' },
      { p: 'cape', k: 'cape', s: true, tag: 'furCape', f: { keep: ['fur', 'furGrey'], into: 'fur' }, b: (b) => {
        b.m(MDL_variant('fur', null, true)).uv(1.2).sheet(6, 5, (u, v, out) => {
          const w = lerp(0.58, 0.8, v), x = (u - 0.5) * w, c = 1 - (2 * u - 1) * (2 * u - 1);
          const jag = v === 1 ? ((Math.round(u * 6) & 1) ? 0.07 : 0) : 0;
          out.set(x, 1.56 - v * 0.98 + jag, -0.135 - v * 0.07 - c * 0.07 * (0.4 + v));
        }, 1, 1.4);
        b.uv(1).m('furGrey').sc(1, 0.6, 0.5).sph(0.2, 0, 1.56, -0.13, 0, 0, 0, 7, 4);
      } }
    ],
    mail: [
      { p: 'spine', k: 'torso', s: true, f: { keep: ['chainmail', 'leather'], into: 'chainmail' }, b: (b, T) => {
        MDL_vkShell(b, T.mail, 0.277, 0.208, 2.2);
        b.m('leather');
        b.beam(-0.2, 1.57, 0.105, 0.18, 1.15, 0.13, 0.055, 0.016);
        b.beam(-0.2, 1.57, -0.105, 0.18, 1.15, -0.13, 0.055, 0.016);
        b.box(0.055, 0.03, 0.21, -0.2, 1.59, 0);
        b.m('bronze').cyl(0.04, 0.04, 0.02, -0.03, 1.375, 0.158, MDL_HPI, 0, 0, 8);
        b.sph(0.016, -0.03, 1.375, 0.168, 0, 0, 0, 5, 4);
        b.m(T.main);
        for (const s of [-1, 1]) b.sc(1.1, 0.5, 1.2).dome(0.1, s * 0.275, 1.545, 0, 0, 0, -s * 0.5, 7, 3);
      } },
      { p: 'hips', k: 'belt', f: { keep: ['leather'], into: 'leather' }, b: (b) => MDL_vikingBelt(b, 0.218, 0.085, true) },
      { p: 'flapF', k: 'flapF', f: { keep: ['chainmail'], into: 'chainmail' }, b: (b, T) => { b.uv(2.2).m(T.mailDS).sc(1, 1, 0.68).arc(0.208, 0.268, 0.4, -1.75, 3.5, 0, 0.9, 0, 0, 0, 0, 6); } },
      { p: 'flapB', k: 'flapB', f: { keep: ['chainmail'], into: 'chainmail' }, b: (b, T) => { b.uv(2.2).m(T.mailDS).sc(1, 1, 0.68).arc(0.208, 0.268, 0.4, Math.PI - 1.75, 3.5, 0, 0.9, 0, 0, 0, 0, 6); } },
      { p: 'shL', k: 'sleeve', f: { keep: ['chainmail'], into: 'chainmail' }, b: (b, T) => {
        b.uv(2.2).m(T.mail).cyl(0.097, 0.088, 0.28, 0.295, 1.385, 0, 0, 0, 0, 7);
        b.sph(0.1, 0.295, 1.5, 0, 0, 0, 0, 7, 5);
        b.uv(1).m('leather').ring(0.09, 0.01, 0.295, 1.25, 0, 0, 0, 0, 8, 4);
      } },
      { p: 'shR', k: 'sleeve', same: 'shL' }
    ],
    scale: [
      { p: 'spine', k: 'torso', s: true, f: { keep: ['bronze', 'leatherDark'], into: 'bronze' }, b: (b, T) => {
        MDL_vkShell(b, T.alt, 0.27, 0.203);
        MDL_vkScales(b, T.main, 7, 1.5, 0.056, 0.27, 0.203, 18);
        b.m(T.main);
        b.sc(1, 1, 0.62).cyl(0.142, 0.268, 0.07, 0, 1.556, 0, 0, 0, 0, 10, false, MDL_E8);        // bronze collar plate
        b.m(T.trim);
        b.sc(1, 1, 0.62).ring(0.205, 0.012, 0, 1.528, 0, 0, 0, 0, 14, 3);
        b.sc(1, 1, 0.6).ring(0.215, 0.01, 0, 1.13, 0, 0, 0, 0, 14, 3);
        b.cyl(0.03, 0.03, 0.02, 0, 1.43, 0.168, MDL_HPI, 0, 0, 8);
        b.m(T.alt);
        for (const s of [-1, 1]) b.box(0.07, 0.02, 0.24, s * 0.15, 1.6, 0);
      } },
      { p: 'hips', k: 'belt', f: { keep: ['leatherDark'], into: 'leatherDark' }, b: (b, T) => {
        b.m(T.alt).sc(1, 1, 0.66).cyl(0.222, 0.222, 0.085, 0, 1.115, 0, 0, 0, 0, 10, false, MDL_E8);
        b.m(T.main);
        for (let i = 0; i < 10; i++) { const a = i / 10 * MDL_TAU; b.box(0.04, 0.05, 0.012, Math.sin(a) * 0.224, 1.115, Math.cos(a) * 0.224 * 0.66, 0, a, 0); }
        b.m(T.trim).box(0.09, 0.08, 0.02, 0, 1.115, 0.152);
      } },
      { p: 'flapF', k: 'flapF', f: { keep: ['bronze', 'leatherDark'], into: 'bronze' }, b: (b, T) => MDL_lamellar(b, T, false) },
      { p: 'flapB', k: 'flapB', f: { keep: ['bronze', 'leatherDark'], into: 'bronze' }, b: (b, T) => MDL_lamellar(b, T, true) },
      { p: 'shL', k: 'sleeve', f: { keep: ['bronze'], into: 'bronze' }, b: (b, T) => {
        b.m(T.alt).cyl(0.094, 0.086, 0.2, 0.295, 1.41, 0, 0, 0, 0, 7);
        b.m(T.main);
        for (let k = 0; k < 3; k++) b.sc(1.1, 0.55, 1.15).dome(0.122 - k * 0.006, 0.302, 1.53 - k * 0.055, 0, 0, 0, 0, 9, 3);
        b.m(T.trim).sc(1.1, 1, 1.15).ring(0.12, 0.008, 0.302, 1.42, 0, 0, 0, 0, 10, 3);
      } },
      { p: 'shR', k: 'sleeve', same: 'shL' }
    ],
    plate: [
      { p: 'spine', k: 'torso', s: true, f: { keep: ['iron', 'chainmail'], into: 'iron' }, b: (b, T) => {
        MDL_vkShell(b, T.mail, 0.274, 0.206, 2.2);
        b.m(T.main);
        b.sc(1, 1, 0.62).arc(0.296, 0.236, 0.31, -1.42, 2.84, 0, 1.385, 0, 0, 0, 0, 9);          // breastplate
        b.sc(1, 1, 0.6).arc(0.288, 0.232, 0.3, Math.PI - 1.3, 2.6, 0, 1.39, 0, 0, 0, 0, 7);      // backplate
        b.beam(0, 1.235, 0.15, 0, 1.53, 0.188, 0.022, 0.016);                                   // ridge
        for (let k = 0; k < 3; k++) b.sc(1, 1, 0.62).arc(0.238 - k * 0.008, 0.232 - k * 0.008, 0.045, -1.5, 3.0, 0, 1.205 - k * 0.04, 0.004, 0, 0, 0, 8);   // fauld lames
        b.sc(1, 1, 0.75).cyl(0.118, 0.152, 0.07, 0, 1.585, 0, 0, 0, 0, 10);                     // gorget
        b.m(T.trim);
        b.sc(1, 1, 0.62).arc(0.298, 0.298, 0.014, -1.42, 2.84, 0, 1.535, 0, 0, 0, 0, 9);
        b.sc(1, 1, 0.75).ring(0.152, 0.009, 0, 1.553, 0, 0, 0, 0, 12, 3);
        for (const s of [-1, 1]) for (let k = 0; k < 4; k++) b.sph(0.011, s * (0.08 + k * 0.045), 1.5 - k * 0.012, 0.18 - k * 0.012, 0, 0, 0, 4, 3);
        b.m(T.alt);
        for (const s of [-1, 1]) b.box(0.035, 0.18, 0.02, s * 0.24, 1.36, 0.06, 0, 0, s * 0.12);
      } },
      { p: 'hips', k: 'belt', f: { keep: ['leatherDark'], into: 'leatherDark' }, b: (b, T) => {
        b.m(T.alt).sc(1, 1, 0.66).cyl(0.22, 0.22, 0.07, 0, 1.115, 0, 0, 0, 0, 10, false, MDL_E8);
        b.m(T.trim).box(0.085, 0.075, 0.02, 0, 1.115, 0.15);
        b.m(T.main);
        for (const s of [-1, 1]) b.box(0.05, 0.05, 0.014, s * 0.12, 1.115, 0.132, 0, s * 0.45, 0);
      } },
      { p: 'flapF', k: 'flapF', f: { keep: ['iron', 'chainmail'], into: 'iron' }, b: (b, T) => MDL_tassetPlates(b, T, false) },
      { p: 'flapB', k: 'flapB', f: { keep: ['iron', 'chainmail'], into: 'iron' }, b: (b, T) => MDL_tassetPlates(b, T, true) },
      { p: 'shL', k: 'sleeve', f: { keep: ['iron', 'chainmail'], into: 'iron' }, b: (b, T) => {
        b.uv(2.2).m(T.mail).cyl(0.097, 0.088, 0.24, 0.295, 1.39, 0, 0, 0, 0, 7);
        b.uv(1).m(T.main);
        b.sc(1.12, 0.62, 1.2).dome(0.135, 0.305, 1.535, 0, 0, 0, -0.12, 10, 4);
        for (let k = 0; k < 3; k++) b.sc(1.1, 1, 1.18).arc(0.128 - k * 0.006, 0.134 - k * 0.006, 0.05, -2.2, 4.4, 0.305, 1.49 - k * 0.042, 0, 0, MDL_HPI, 0, 8);
        b.cyl(0.098, 0.092, 0.11, 0.295, 1.29, 0, 0, 0, 0, 8);
        b.m(T.trim).sc(1.12, 0.62, 1.2).ring(0.136, 0.008, 0.305, 1.535, 0, 0, 0, -0.12, 12, 3);
        b.ring(0.099, 0.006, 0.295, 1.235, 0, 0, 0, 0, 10, 3);
      } },
      { p: 'shR', k: 'sleeve', same: 'shL' }
    ],
    runemail: [
      { p: 'spine', k: 'torso', s: true, f: { keep: ['chainmail', 'iron'], into: 'chainmail' }, b: (b, T) => {
        MDL_vkShell(b, T.mail, 0.276, 0.207, 2.2);
        b.m(T.main);
        b.sc(1, 1, 0.62).arc(0.29, 0.25, 0.2, -1.05, 2.1, 0, 1.43, 0, 0, 0, 0, 8);             // chest plate
        b.sc(1, 1, 0.75).cyl(0.116, 0.148, 0.06, 0, 1.585, 0, 0, 0, 0, 10);
        b.m(T.alt);
        for (const s of [-1, 1]) {
          b.beam(s * 0.14, 1.6, 0.06, s * 0.17, 1.33, 0.155, 0.045, 0.014);
          b.beam(s * 0.14, 1.6, -0.06, s * 0.17, 1.33, -0.155, 0.045, 0.014);
        }
        b.m(T.trim);
        b.sc(1, 1, 0.62).arc(0.292, 0.292, 0.012, -1.05, 2.1, 0, 1.53, 0, 0, 0, 0, 8);
        b.sc(1, 1, 0.62).arc(0.254, 0.254, 0.012, -1.05, 2.1, 0, 1.33, 0, 0, 0, 0, 8);
        if (T.glow) {
          b.m(T.glow);
          MDL_vpRune(b, 6, 0, 1.36, 0.177, 0.13, 0.013, 0.01);
          for (const s of [-1, 1]) { MDL_vpRune(b, s > 0 ? 2 : 9, s * 0.115, 1.38, 0.163, 0.08, 0.01, 0.01); }
          b.sc(1, 1, 0.6).ring(0.236, 0.006, 0, 1.17, 0, 0, 0, 0, 16, 3);
        }
      } },
      { p: 'hips', k: 'belt', f: { keep: ['leatherDark'], into: 'leatherDark' }, b: (b, T) => {
        b.m(T.alt).sc(1, 1, 0.66).cyl(0.22, 0.22, 0.075, 0, 1.115, 0, 0, 0, 0, 10, false, MDL_E8);
        b.m(T.trim).box(0.09, 0.08, 0.02, 0, 1.115, 0.15);
        if (T.glow) { b.m(T.glow); MDL_vpRune(b, 4, 0, 1.085, 0.162, 0.06, 0.008, 0.008); }
      } },
      { p: 'flapF', k: 'flapF', f: { keep: ['chainmail'], into: 'chainmail' }, b: (b, T) => MDL_runeSkirt(b, T, false) },
      { p: 'flapB', k: 'flapB', f: { keep: ['chainmail'], into: 'chainmail' }, b: (b, T) => MDL_runeSkirt(b, T, true) },
      { p: 'shL', k: 'sleeve', f: { keep: ['iron', 'chainmail'], into: 'iron' }, b: (b, T) => {
        b.uv(2.2).m(T.mail).cyl(0.097, 0.088, 0.26, 0.295, 1.39, 0, 0, 0, 0, 7);
        b.uv(1).m(T.main);
        b.sc(1.1, 0.6, 1.18).dome(0.13, 0.305, 1.53, 0, 0, 0, -0.1, 10, 4);
        b.sc(1.1, 1, 1.18).arc(0.128, 0.132, 0.06, -2.2, 4.4, 0.305, 1.48, 0, 0, MDL_HPI, 0, 8);
        b.m(T.trim).sc(1.1, 0.6, 1.18).ring(0.131, 0.007, 0.305, 1.53, 0, 0, 0, -0.1, 12, 3);
        if (T.glow) { b.m(T.glow); b.push(0.43, 1.5, 0, 0, MDL_HPI, 0); MDL_vpRune(b, 1, 0, -0.04, 0, 0.08, 0.01, 0.01); b.pop(); }
      } },
      { p: 'shR', k: 'sleeveR', f: { keep: ['iron', 'chainmail'], into: 'iron' }, b: (b, T) => {
        b.uv(2.2).m(T.mail).cyl(0.097, 0.088, 0.26, -0.295, 1.39, 0, 0, 0, 0, 7);
        b.uv(1).m(T.main);
        b.sc(1.1, 0.6, 1.18).dome(0.13, -0.305, 1.53, 0, 0, 0, 0.1, 10, 4);
        b.sc(1.1, 1, 1.18).arc(0.128, 0.132, 0.06, -2.2, 4.4, -0.305, 1.48, 0, 0, -MDL_HPI, 0, 8);
        b.m(T.trim).sc(1.1, 0.6, 1.18).ring(0.131, 0.007, -0.305, 1.53, 0, 0, 0, 0.1, 12, 3);
        if (T.glow) { b.m(T.glow); b.push(-0.43, 1.5, 0, 0, -MDL_HPI, 0); MDL_vpRune(b, 1, 0, -0.04, 0, 0.08, 0.01, 0.01); b.pop(); }
      } }
    ]
  },

  head: {
    cap: [{ p: 'neck', k: 'cap', s: false, f: { keep: ['leather', 'furGrey', 'fur'], into: 'leather' }, b: (b, T) => {
      b.m(T.tier === 'fur' ? T.alt : T.main).sc(1.03, 1.0, 1.09).dome(0.136, 0, 1.775, 0.004, -0.1, 0, 0, 10, 4);
      b.m(T.tier === 'fur' ? T.main : T.fur).sc(1.0, 1, 1.09).ring(0.14, 0.026, 0, 1.765, 0.006, -0.1, 0, 0, 14, 5);    // fur brim
      b.m(T.tier === 'fur' ? T.alt : T.main);
      for (const s of [-1, 1]) b.sc(1, 1, 1).box(0.022, 0.1, 0.075, s * 0.136, 1.705, 0.0, 0, 0, s * 0.12);           // ear flaps
      b.m(T.alt);
      b.tube(MDL_profBand(MDL_HELM_ROUND, 0, 1.03, 1.09, 0.004, 0.004, 0.008, 2, 14), 4, 2, true);
      b.tube(MDL_profBand(MDL_HELM_ROUND, Math.PI, 1.03, 1.09, 0.004, 0.004, 0.008, 2, 14), 4, 2, true);
      b.m(T.trim);
      for (let i = 1; i < 6; i++) b.sph(0.009, 0, MDL_HELM_ROUND[i * 2 + 1] + 0.004, 0.004 + MDL_HELM_ROUND[i * 2] * 1.09 + 0.006, 0, 0, 0, 4, 3);
      b.sph(0.016, 0, 1.935, 0.004, 0, 0, 0, 5, 4);
    } }],
    spangen: [{ p: 'neck', k: 'spangen', s: false, f: { keep: ['bronze', 'chainmail'], into: 'bronze' }, b: (b, T) => {
      b.m(T.main).sc(1.0, 1.0, 1.09).lathe(MDL_HELM_DOME, 10, 0, 0, 0.004);
      b.m(T.trim);
      for (let k = 0; k < 4; k++) b.tube(MDL_profBand(MDL_HELM_DOME, k * MDL_HPI + 0.785, 1.0, 1.09, 0.004, 0.006, 0.013, 0, 12), 4, 2, true);
      b.sc(1.0, 1, 1.09).ring(0.147, 0.016, 0, 1.748, 0.004, 0, 0, 0, 14, 4);
      b.sph(0.018, 0, 1.962, 0.004, 0, 0, 0, 5, 4);
      for (let i = 0; i < 10; i++) { const a = i / 10 * MDL_TAU; b.sph(0.008, Math.sin(a) * 0.152, 1.748, 0.004 + Math.cos(a) * 0.166, 0, 0, 0, 4, 3); }
      b.m(T.main).box(0.028, 0.11, 0.014, 0, 1.70, 0.164, -0.1, 0, 0);
      MDL_aventail(b, T.mailDS, 0.142, 1.68, 0.16, true);
    } }],
    nasal: [{ p: 'neck', k: 'nasal', s: false, f: { keep: ['iron', 'chainmail'], into: 'iron' }, b: (b, T) => {
      b.m(T.main);
      b.sc(1.0, 1.1, 1.09).dome(0.138, 0, 1.785, 0.004, -0.1, 0, 0, 10, 4);
      b.box(0.026, 0.115, 0.014, 0, 1.742, 0.152, -0.08, 0, 0);
      b.box(0.02, 0.085, 0.07, 0.132, 1.745, 0.06, 0, 0, -0.08);
      b.box(0.02, 0.085, 0.07, -0.132, 1.745, 0.06, 0, 0, 0.08);
      b.m(T.trim);
      b.sc(1.0, 1, 1.09).cyl(0.141, 0.141, 0.034, 0, 1.79, 0.004, -0.1, 0, 0, 10, true);
      b.tube([0, 1.8, 0.153, 0.012, 0, 1.895, 0.11, 0.013, 0, 1.94, 0.0, 0.014, 0, 1.895, -0.11, 0.013, 0, 1.8, -0.15, 0.012], 4, 3, true);
      b.sph(0.02, 0, 1.955, 0, 0, 0, 0, 5, 4);
      b.uv(2.2).m(T.mailDS);
      b.sc(1, 1, 1.06).arc(0.138, 0.16, 0.15, Math.PI - 2.0, 4.0, 0, 1.71, -0.004, 0, 0, 0, 7);
      b.uv(1);
    } }],
    closed: [{ p: 'neck', k: 'closed', s: false, f: { keep: ['iron'], into: 'iron' }, b: (b, T) => {
      b.m(T.main).sc(1.0, 1.0, 1.09).lathe(MDL_HELM_ROUND, 12, 0, 0, 0.004);
      b.sc(1, 1, 1.09).arc(0.146, 0.15, 0.16, -1.15, 2.3, 0, 1.66, 0.004, 0, 0, 0, 8);            // face plate
      for (const s of [-1, 1]) b.sc(1, 1, 1).box(0.018, 0.13, 0.11, s * 0.142, 1.675, 0.045, 0, s * 0.12, s * 0.06);   // cheek guards
      b.sc(1, 1, 1.09).arc(0.148, 0.17, 0.11, Math.PI - 1.5, 3.0, 0, 1.69, 0.004, 0, 0, 0, 8);   // neck guard, flared
      b.m(Mats.get('black'));
      for (const s of [-1, 1]) b.box(0.05, 0.014, 0.02, s * 0.045, 1.77, 0.158, 0, s * 0.3, 0);   // eye slits
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.sph(0.005, s * (0.02 + i * 0.016), 1.705, 0.161, 0, 0, 0, 4, 3);  // breaths
      b.m(T.trim);
      b.tube(MDL_profBand(MDL_HELM_ROUND, 0, 1.0, 1.09, 0.004, 0.006, 0.012, 0, 14), 4, 2, true);
      b.tube(MDL_profBand(MDL_HELM_ROUND, Math.PI, 1.0, 1.09, 0.004, 0.006, 0.012, 0, 14), 4, 2, true);
      b.sc(1, 1, 1.09).ring(0.147, 0.011, 0, 1.738, 0.004, 0, 0, 0, 14, 3);
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) b.sph(0.008, s * 0.152, 1.725 - k * 0.04, 0.07, 0, 0, 0, 4, 3);
    } }],
    rune: [{ p: 'neck', k: 'runehelm', s: false, f: { keep: ['iron', 'chainmail'], into: 'iron' }, b: (b, T) => {
      b.m(T.main).sc(1.0, 1.04, 1.09).lathe(MDL_HELM_DOME, 12, 0, 0, 0.004);
      for (const s of [-1, 1]) {                                                         // spectacle guard (Gjermundbu)
        b.sc(1, 0.8, 0.5).ring(0.034, 0.009, s * 0.046, 1.775, 0.152, MDL_HPI, 0, 0, 10, 3);
        b.box(0.024, 0.02, 0.05, s * 0.098, 1.79, 0.13, 0, s * 0.5, 0);
      }
      b.box(0.022, 0.07, 0.014, 0, 1.74, 0.158, -0.08, 0, 0);
      b.m(T.trim);
      b.tube(MDL_profBand(MDL_HELM_DOME, 0, 1.0, 1.09, 0.004, 0.006, 0.012, 0, 14), 4, 2, true);
      b.tube(MDL_profBand(MDL_HELM_DOME, Math.PI, 1.0, 1.09, 0.004, 0.006, 0.012, 0, 14), 4, 2, true);
      b.tube(MDL_profBand(MDL_HELM_DOME, MDL_HPI, 1.0, 1.09, 0.004, 0.006, 0.012, 0, 14), 4, 2, true);
      b.tube(MDL_profBand(MDL_HELM_DOME, -MDL_HPI, 1.0, 1.09, 0.004, 0.006, 0.012, 0, 14), 4, 2, true);
      b.sc(1, 1, 1.09).cyl(0.149, 0.149, 0.036, 0, 1.76, 0.004, 0, 0, 0, 14, true);
      b.sph(0.02, 0, 1.966, 0.004, 0, 0, 0, 5, 4);
      if (T.glow) {
        b.m(T.glow);
        for (let i = -2; i <= 2; i++) {
          const a = i * 0.42, x = Math.sin(a) * 0.152, z = 0.004 + Math.cos(a) * 0.166;
          b.push(x, 1.746, z + 0.006, 0, a, 0); MDL_vpRune(b, i + 5, 0, 0, 0, 0.03, 0.005, 0.006); b.pop();
        }
      }
      MDL_aventail(b, T.mailDS, 0.144, 1.68, 0.16, true);
    } }],
    jarl: [{ p: 'neck', k: 'jarl', s: false, f: { keep: ['iron', 'gold'], into: 'iron' }, b: (b, T) => {
      b.m(T.main).sc(1.0, 1.04, 1.09).lathe(MDL_HELM_ROUND, 12, 0, 0, 0.004);
      for (const s of [-1, 1]) {
        b.m(T.trim).sc(1, 0.82, 0.5).ring(0.036, 0.011, s * 0.046, 1.775, 0.152, MDL_HPI, 0, 0, 10, 3);
        b.m(T.main).sc(1, 1, 1).box(0.02, 0.11, 0.09, s * 0.145, 1.69, 0.05, 0, s * 0.12, s * 0.05);  // cheek plates
      }
      b.m(T.trim);
      for (let k = 0; k < 4; k++) b.tube(MDL_profBand(MDL_HELM_ROUND, k * MDL_HPI, 1.0, 1.09, 0.004, 0.007, 0.016, 0, 14), 4, 2, true);
      b.sc(1, 1, 1.09).cyl(0.15, 0.15, 0.042, 0, 1.755, 0.004, 0, 0, 0, 14, true);
      b.box(0.026, 0.08, 0.016, 0, 1.735, 0.16, -0.08, 0, 0);
      // golden boar crest (Sutton-Hoo style)
      b.sc(0.6, 0.62, 1.35).sph(0.04, 0, 1.97, 0.0, 0, 0, 0, 7, 5);
      b.cone(0.016, 0.04, 0, 1.968, 0.06, MDL_HPI, 0, 0, 5);
      for (const s of [-1, 1]) b.cone(0.006, 0.03, s * 0.012, 1.958, 0.07, MDL_HPI - 0.6, 0, 0, 4);
      b.limb(0, 1.94, 0.0, 0, 1.97, 0, 0.012, 0.012, 5);
      if (T.glow) {
        b.m(T.glow);
        for (let i = -3; i <= 3; i++) {
          const a = i * 0.36, x = Math.sin(a) * 0.153, z = 0.004 + Math.cos(a) * 0.167;
          b.push(x, 1.742, z + 0.008, 0, a, 0); MDL_vpRune(b, i + 8, 0, 0, 0, 0.026, 0.005, 0.006); b.pop();
        }
      }
      MDL_aventail(b, T.mailDS, 0.146, 1.68, 0.17, true);
    } }]
  },

  legs: {
    leggings: [
      { p: 'hipL', k: 'legThigh', f: { keep: ['leather', 'fur'], into: 'leather' }, b: (b, T) => {
        const M = T.tier === 'fur' ? Mats.get('leather') : T.main;
        b.m(M).limb(0.11, 0.985, 0, 0.11, 0.56, 0, 0.12, 0.092, 9);
        b.m(T.alt);
        for (let k = 0; k < 4; k++) {                                                   // criss-cross straps
          const y = 0.92 - k * 0.1;
          b.ring(lerp(0.12, 0.094, (0.985 - y) / 0.43) + 0.004, 0.007, 0.11, y, 0, 0.32, 0, 0, 10, 3);
          b.ring(lerp(0.12, 0.094, (0.985 - y + 0.05) / 0.43) + 0.004, 0.007, 0.11, y - 0.05, 0, -0.32, 0, 0, 10, 3);
        }
        if (T.tier === 'fur') { b.m(T.main).ring(0.122, 0.024, 0.11, 0.975, 0, 0, 0, 0, 10, 4); }
        b.m(T.trim);
        for (let k = 0; k < 3; k++) b.sph(0.01, 0.11, 0.9 - k * 0.11, 0.105 - k * 0.006, 0, 0, 0, 4, 3);
      } },
      { p: 'hipR', k: 'legThigh', same: 'hipL' },
      { p: 'knL', k: 'legShin', f: { keep: ['leather', 'fur'], into: 'leather' }, b: (b, T) => {
        const M = T.tier === 'fur' ? Mats.get('leather') : T.main;
        b.m(M).limb(0.11, 0.53, 0, 0.11, 0.325, 0, 0.088, 0.077, 9);
        b.sc(1.1, 1, 0.8).sph(0.06, 0.11, 0.53, 0.05, 0, 0, 0, 7, 5);                     // knee pad
        b.m(T.alt);
        for (let k = 0; k < 3; k++) b.ring(0.084 - k * 0.003, 0.007, 0.11, 0.48 - k * 0.06, 0, (k & 1) ? 0.3 : -0.3, 0, 0, 10, 3);
        b.m(T.trim).sph(0.012, 0.11, 0.53, 0.1, 0, 0, 0, 4, 3);
      } },
      { p: 'knR', k: 'legShin', same: 'knL' }
    ],
    greaves: [
      { p: 'hipL', k: 'grvThigh', f: { keep: [], into: '$main' }, b: (b, T) => {
        b.m(T.main);
        b.arc(0.126, 0.104, 0.36, -1.6, 3.2, 0.11, 0.79, 0.004, 0, 0, 0, 9, true);           // cuisse
        b.arc(0.128, 0.126, 0.05, -1.65, 3.3, 0.11, 0.955, 0.004, 0, 0, 0, 9, true);
        b.m(T.alt);
        for (const y of [0.9, 0.68]) b.ring(lerp(0.118, 0.096, (0.985 - y) / 0.43), 0.009, 0.11, y, 0, 0, 0, 0, 10, 3);
        b.m(T.trim);
        b.arc(0.129, 0.129, 0.012, -1.6, 3.2, 0.11, 0.98, 0.004, 0, 0, 0, 9, false);
        b.arc(0.106, 0.106, 0.012, -1.6, 3.2, 0.11, 0.61, 0.004, 0, 0, 0, 9, false);
        if (T.glow) { b.m(T.glow); b.beam(0.11, 0.66, 0.112, 0.11, 0.93, 0.13, 0.008, 0.006); }
      } },
      { p: 'hipR', k: 'grvThigh', same: 'hipL' },
      { p: 'knL', k: 'grvShin', f: { keep: [], into: '$main' }, b: (b, T) => {
        b.m(T.main);
        b.sc(1.15, 1, 1).dome(0.07, 0.11, 0.52, 0.045, MDL_HPI - 0.15, 0, 0, 8, 3);         // poleyn
        for (const s of [-1, 1]) b.sc(0.4, 1, 1).sph(0.05, 0.11 + s * 0.072, 0.52, 0.02, 0, 0, 0, 6, 4);
        b.arc(0.093, 0.082, 0.19, -1.7, 3.4, 0.11, 0.405, 0.004, 0, 0, 0, 9, true);          // greave
        b.m(T.alt);
        b.ring(0.084, 0.008, 0.11, 0.36, 0, 0, 0, 0, 10, 3);
        b.m(T.trim);
        b.arc(0.095, 0.095, 0.011, -1.7, 3.4, 0.11, 0.497, 0.004, 0, 0, 0, 9, false);
        b.arc(0.084, 0.084, 0.011, -1.7, 3.4, 0.11, 0.312, 0.004, 0, 0, 0, 9, false);
        b.sph(0.012, 0.11, 0.535, 0.112, 0, 0, 0, 4, 3);
        if (T.glow) { b.m(T.glow); MDL_vpRune(b, 3, 0.11, 0.35, 0.093, 0.1, 0.01, 0.008); }
      } },
      { p: 'knR', k: 'grvShin', same: 'knL' }
    ]
  },

  feet: {
    boots: [
      { p: 'knL', k: 'boot', f: { keep: ['leather', 'fur', 'furGrey'], into: 'leather' }, b: (b, T) => {
        const M = T.tier === 'fur' ? Mats.get('leather') : T.main;
        b.m(M).limb(0.11, 0.335, 0, 0.11, 0.07, 0, 0.083, 0.076, 9);
        b.taper(0.118, 0.11, 0.1, 0.066, 0.29, 0.11, 0.058, 0.062, MDL_HPI, 0, 0);
        b.m(T.alt).box(0.118, 0.026, 0.3, 0.11, 0.013, 0.06);
        b.m(T.tier === 'fur' ? T.main : T.fur).ring(0.087, 0.022, 0.11, 0.33, 0, 0, 0, 0, 10, 4);   // fur cuff
        b.m(T.alt);
        for (let k = 0; k < 3; k++) b.ring(0.082 - k * 0.002, 0.006, 0.11, 0.26 - k * 0.06, 0, 0, 0, 0, 10, 3);
        b.m(T.trim);
        for (let k = 0; k < 3; k++) b.sph(0.009, 0.11, 0.26 - k * 0.06, 0.084, 0, 0, 0, 4, 3);
      } },
      { p: 'knR', k: 'boot', same: 'knL' }
    ],
    sabatons: [
      { p: 'knL', k: 'sabaton', f: { keep: [], into: '$main' }, b: (b, T) => {
        b.m(T.main);
        b.arc(0.087, 0.08, 0.2, -1.8, 3.6, 0.11, 0.22, 0.004, 0, 0, 0, 9, true);             // ankle plate
        for (let k = 0; k < 4; k++) b.sc(1, 0.75, 1).arc(0.066 - k * 0.002, 0.066 - k * 0.002, 0.075, -MDL_HPI, Math.PI, 0.11, 0.055, 0.02 + k * 0.058, MDL_HPI, 0, 0, 8, true);  // lames
        b.sc(1, 0.6, 1.2).dome(0.058, 0.11, 0.035, 0.205, 0, 0, 0, 8, 3);                    // toe cap
        b.m(T.trim);
        b.arc(0.089, 0.089, 0.012, -1.8, 3.6, 0.11, 0.322, 0.004, 0, 0, 0, 9, false);
        for (const s of [-1, 1]) b.sph(0.01, 0.11 + s * 0.072, 0.12, 0.03, 0, 0, 0, 4, 3);
        if (T.glow) { b.m(T.glow); b.beam(0.11, 0.14, 0.089, 0.11, 0.3, 0.084, 0.008, 0.006); }
      } },
      { p: 'knR', k: 'sabaton', same: 'knL' }
    ]
  },

  cloak: {
    fur: [
      { p: 'cape', k: 'cloakFur', s: true, f: { keep: ['fur', 'furGrey'], into: 'fur' }, b: (b, T) => {
        b.m(MDL_variant('fur', null, true)).uv(1.2).sheet(7, 6, (u, v, out) => {
          const w = lerp(0.62, 0.98, v), x = (u - 0.5) * w, c = 1 - (2 * u - 1) * (2 * u - 1);
          const jag = v === 1 ? ((Math.round(u * 7) & 1) ? 0.08 : 0) : 0;
          out.set(x, 1.57 - v * 1.12 + jag, -0.15 - v * 0.08 - c * 0.08 * (0.4 + v));
        }, 1.2, 1.6);
        b.uv(1).m('furGrey').sc(1.25, 0.62, 0.62).sph(0.22, 0, 1.565, -0.14, 0, 0, 0, 8, 4);
      } },
      { p: 'spine', k: 'cloakFurCollar', f: { keep: ['furGrey'], into: 'furGrey' }, b: (b, T) => {
        b.m('furGrey').sc(1, 0.5, 0.78).ring(0.2, 0.06, 0, 1.585, -0.02, 0, 0, 0, 12, 5);
        b.m(T.trim);
        for (const s of [-1, 1]) { b.cyl(0.03, 0.03, 0.014, s * 0.15, 1.56, 0.13, MDL_HPI, 0, 0, 8); b.sph(0.013, s * 0.15, 1.56, 0.14, 0, 0, 0, 4, 3); }
        b.beam(-0.15, 1.56, 0.135, 0.15, 1.56, 0.135, 0.008, 0.006);
      } }
    ],
    rune: [
      { p: 'cape', k: 'cloakRune', s: true, f: { keep: ['cloth'], into: 'cloth' }, b: (b, T) => {
        const sheetFn = (u, v, out) => {
          const w = lerp(0.6, 0.94, v), x = (u - 0.5) * w, c = 1 - (2 * u - 1) * (2 * u - 1);
          out.set(x, 1.57 - v * 1.15, -0.15 - v * 0.08 - c * 0.08 * (0.4 + v));
        };
        b.m(MDL_variant('cloth', 0x34467e, true, 1.25)).sheet(7, 6, sheetFn, 1.2, 1.6);
        b.m(T.trim);
        b.tube([-0.47, 0.43, -0.235, 0.008, -0.25, 0.425, -0.32, 0.008, 0, 0.42, -0.335, 0.008, 0.25, 0.425, -0.32, 0.008, 0.47, 0.43, -0.235, 0.008], 4, 3, false);
        b.m(T.glow || MDL_glowLine(0x4f9cff));
        for (let i = 0; i < 7; i++) {                                                     // embroidered rune band near the hem
          const u = 0.12 + i * 0.127, v = 0.9;
          sheetFn(u, v, MDL_b);
          const yaw = Math.atan2(-(u - 0.5) * 0.6, 1) + Math.PI;
          b.push(MDL_b.x, MDL_b.y, MDL_b.z - 0.006, 0, yaw, 0);
          MDL_vpRune(b, i * 2 + 1, 0, 0, 0, 0.06, 0.008, 0.004);
          b.pop();
        }
      } },
      { p: 'spine', k: 'cloakRuneCollar', f: { keep: ['cloth'], into: 'cloth' }, b: (b, T) => {
        b.m(MDL_variant('cloth', 0x2a3866, true, 1.25)).sc(1, 0.45, 0.78).ring(0.2, 0.05, 0, 1.59, -0.02, 0, 0, 0, 12, 5);
        b.m(T.trim);
        for (const s of [-1, 1]) b.cyl(0.032, 0.032, 0.014, s * 0.15, 1.56, 0.13, MDL_HPI, 0, 0, 8);
        b.beam(-0.15, 1.56, 0.135, 0.15, 1.56, 0.135, 0.008, 0.006);
        b.m(T.glow || MDL_glowLine(0x4f9cff));
        for (const s of [-1, 1]) MDL_vpRune(b, s > 0 ? 5 : 11, s * 0.15, 1.545, 0.139, 0.03, 0.005, 0.004);
      } }
    ],
    valkyrie: [
      { p: 'cape', k: 'cloakValk', s: true, f: { keep: [] }, b: (b, T) => {         // fix: flat family — the cloth weave read as grey mesh
        const sheetFn = (u, v, out) => {
          const w = lerp(0.62, 0.86, v), x = (u - 0.5) * w, c = 1 - (2 * u - 1) * (2 * u - 1);
          out.set(x, 1.57 - v * 1.12, -0.15 - v * 0.08 - c * 0.08 * (0.4 + v));
        };
        b.m(MDL_valkMat(0xf6f4ee, 0x70747c)).sheet(7, 6, sheetFn, 1.2, 1.6);
        // final fix: rounder, overlapping feathers (flattened 7-sided cones, pale silver tips instead of dark spikes) in rows that
        // end at the hem and stay inside the cloak's outline — no grey spikes beside the legs seen from the front
        const F = MDL_valkMat(0xffffff, 0x767a82), TIP = MDL_valkMat(0xe2e8f0, 0x5a606a);
        for (let r = 0; r < 4; r++) {                                                    // feather rows, longest at the hem
          const v = 0.5 + r * 0.13, n = 7 + r;
          for (let i = 0; i < n; i++) {
            const u = (i + 0.5) / n;
            sheetFn(u, v, MDL_b);
            const len = 0.14 + r * 0.02, yaw = Math.atan2(-(u - 0.5) * 0.6, 1) + Math.PI;
            b.push(MDL_b.x * 0.94, MDL_b.y, MDL_b.z - 0.012 - r * 0.004, -0.1, yaw, (u - 0.5) * 0.12);
            b.m(F).sc(1, 1, 0.22).cone(0.06, len, 0, -len * 0.45, 0, Math.PI, 0, 0, 7);
            b.m(TIP).sc(1, 1, 0.22).cone(0.03, len * 0.22, 0, -len * 0.9, 0.002, Math.PI, 0, 0, 6);
            b.pop();
          }
        }
        b.m(T.trim);
        b.tube([-0.31, 1.565, -0.13, 0.012, -0.15, 1.575, -0.2, 0.012, 0, 1.578, -0.21, 0.012, 0.15, 1.575, -0.2, 0.012, 0.31, 1.565, -0.13, 0.012], 4, 3, false);
      } },
      { p: 'spine', k: 'cloakValkCollar', f: { keep: [] }, b: (b, T) => {
        const F = MDL_valkMat(0xffffff, 0x6a6e76);
        b.m(F);
        for (let i = 0; i < 14; i++) {                                                    // feather mantle over the shoulders
          const a = (i / 13 - 0.5) * 3.6, x = Math.sin(a) * 0.24, z = -0.02 + Math.cos(a) * 0.16;
          b.push(x, 1.6, z, 0.25, a, 0);
          b.sc(1, 1, 0.3).cone(0.04, 0.2, 0, -0.08, 0, Math.PI, 0, 0, 4);
          b.pop();
        }
        b.m(T.trim);
        for (const s of [-1, 1]) { b.cyl(0.036, 0.036, 0.016, s * 0.15, 1.56, 0.135, MDL_HPI, 0, 0, 10); }
        b.beam(-0.15, 1.56, 0.14, 0.15, 1.56, 0.14, 0.009, 0.007);
        if (T.glow) { b.m(T.glow); for (const s of [-1, 1]) b.sph(0.014, s * 0.15, 1.56, 0.146, 0, 0, 0, 5, 4); }
      } }
    ]
  },

  shield: {
    wood: [{ p: 'shieldMount', k: 'shWood', s: false, o: true, ry: MDL_HPI, f: { keep: ['plank', 'iron'], into: 'plank' }, b: (b) => MDL_shieldParts(b, 0, 0.4) }],
    iron: [{ p: 'shieldMount', k: 'shIron', s: false, o: true, ry: MDL_HPI, f: { keep: ['plank', 'iron'], into: 'iron' }, b: (b, T) => {
      const A = MDL_variant('plank', 0x34465e, false, 2.0), B = MDL_variant('plank', 0xd9c9a2, false, 2.2);
      for (let q = 0; q < 8; q++) b.m(q % 2 ? B : A).arc(0.41, 0.41, 0.036, q * MDL_TAU / 8 + 0.2, MDL_TAU / 8, 0, 0, 0, MDL_HPI, 0, 0, 2, false);
      b.m(T.main);
      b.ring(0.41, 0.026, 0, 0, 0, MDL_HPI, 0, 0, 20, 4);
      for (let i = 0; i < 4; i++) { const a = i / 4 * MDL_TAU + 0.2; b.beam(Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0.022, Math.sin(a) * 0.39, Math.cos(a) * 0.39, 0.022, 0.04, 0.008); }
      b.sc(1, 1, 0.6).sph(0.1, 0, 0, 0.02, 0, 0, 0, 10, 6);
      b.m(T.trim);
      b.ring(0.1, 0.012, 0, 0, 0.024, MDL_HPI, 0, 0, 12, 3);
      for (let i = 0; i < 12; i++) { const a = i / 12 * MDL_TAU; b.sph(0.011, Math.sin(a) * 0.39, Math.cos(a) * 0.39, 0.03, 0, 0, 0, 4, 3); }
      b.m('leather').box(0.05, 0.6, 0.02, 0, 0, -0.03);
    } }],
    steel: [{ p: 'shieldMount', k: 'shSteel', s: false, o: true, ry: MDL_HPI, f: { keep: ['iron'], into: 'iron' }, b: (b, T) => {
      b.m(T.main);
      for (let q = 0; q < 8; q++) b.arc(0.42, 0.42, 0.03, q * MDL_TAU / 8 + 0.01, MDL_TAU / 8 - 0.02, 0, 0, 0.004 * (q & 1), MDL_HPI, 0, 0, 2, false);
      b.sc(1, 1, 0.55).sph(0.12, 0, 0, 0.02, 0, 0, 0, 12, 6);
      b.cone(0.03, 0.06, 0, 0, 0.09, MDL_HPI, 0, 0, 6);
      b.m(T.trim);
      b.ring(0.42, 0.02, 0, 0, 0, MDL_HPI, 0, 0, 22, 4);
      b.ring(0.12, 0.012, 0, 0, 0.022, MDL_HPI, 0, 0, 12, 3);
      for (let i = 0; i < 8; i++) { const a = i / 8 * MDL_TAU + 0.01; b.beam(Math.sin(a) * 0.13, Math.cos(a) * 0.13, 0.02, Math.sin(a) * 0.41, Math.cos(a) * 0.41, 0.02, 0.014, 0.008); }
      b.m('leatherDark').box(0.05, 0.62, 0.02, 0, 0, -0.03);
    } }],
    rune: [{ p: 'shieldMount', k: 'shRune', s: false, o: true, ry: MDL_HPI, f: { keep: ['iron'], into: 'iron' }, b: (b, T) => {
      b.m(T.main);
      b.cyl(0.41, 0.41, 0.032, 0, 0, 0, MDL_HPI, 0, 0, 20);
      b.sc(1, 1, 0.5).sph(0.11, 0, 0, 0.02, 0, 0, 0, 10, 6);
      b.m(T.trim);
      b.ring(0.41, 0.018, 0, 0, 0, MDL_HPI, 0, 0, 22, 4);
      b.ring(0.3, 0.008, 0, 0, 0.018, MDL_HPI, 0, 0, 20, 3);
      b.ring(0.21, 0.008, 0, 0, 0.018, MDL_HPI, 0, 0, 18, 3);
      b.m(T.glow || MDL_glowLine(0x4f9cff));
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * MDL_TAU, r = 0.255;
        b.push(Math.sin(a) * r, Math.cos(a) * r, 0.02, 0, 0, -a);
        MDL_vpRune(b, i, 0, -0.03, 0, 0.06, 0.008, 0.006);
        b.pop();
      }
      MDL_vpRune(b, 6, 0, -0.04, 0.075, 0.08, 0.01, 0.008);
      b.m('leatherDark').box(0.05, 0.6, 0.02, 0, 0, -0.03);
    } }],
    yggdrasil: [{ p: 'shieldMount', k: 'shYgg', s: false, o: true, ry: MDL_HPI, f: { keep: ['plank', 'gold'], into: 'plank' }, b: (b, T) => {
      b.m(MDL_variant('plank', 0xf0e2c4, false, 1.5)).cyl(0.42, 0.42, 0.04, 0, 0, 0, MDL_HPI, 0, 0, 22);
      b.m(T.trim);
      b.ring(0.42, 0.024, 0, 0, 0, MDL_HPI, 0, 0, 22, 4);
      // world tree relief: trunk, branches and roots
      b.limb(0, -0.2, 0.024, 0, 0.12, 0.024, 0.03, 0.022, 6);
      const BR = [0, 0.1, -0.2, 0.26, 0, 0.1, 0.2, 0.26, 0, 0.06, -0.28, 0.12, 0, 0.06, 0.28, 0.12, 0, 0.12, -0.08, 0.33, 0, 0.12, 0.08, 0.33];
      for (let i = 0; i < BR.length; i += 4) b.limb(BR[i], BR[i + 1], 0.024, BR[i + 2], BR[i + 3], 0.024, 0.014, 0.006, 5);
      const RT = [0, -0.18, -0.25, -0.3, 0, -0.18, 0.25, -0.3, 0, -0.2, -0.1, -0.36, 0, -0.2, 0.1, -0.36];
      for (let i = 0; i < RT.length; i += 4) b.limb(RT[i], RT[i + 1], 0.024, RT[i + 2], RT[i + 3], 0.024, 0.013, 0.005, 5);
      b.sc(1, 1, 0.5).sph(0.07, 0, 0, 0.03, 0, 0, 0, 8, 5);
      b.m(MDL_glowLine(0x9fff7a));
      const LV = [-0.2, 0.26, 0.2, 0.26, -0.28, 0.12, 0.28, 0.12, -0.08, 0.33, 0.08, 0.33, 0, 0.3, -0.14, 0.2, 0.14, 0.2];
      for (let i = 0; i < LV.length; i += 2) b.sc(1, 1, 0.4).sph(0.024, LV[i], LV[i + 1], 0.03, 0, 0, 0, 5, 3);
      b.m('leatherDark').box(0.05, 0.6, 0.02, 0, 0, -0.03);
    } }]
  },

  talisman: {
    tooth: [{ p: 'spine', k: 'taliTooth', tali: true, f: {}, b: (b) => {
      b.m('leather').sc(1, 1, 0.8).ring(0.11, 0.004, 0, 1.53, 0.07, 0.62, 0, 0, 14, 3);
      b.m('bone').tube([0, 1.415, 0.15, 0.014, 0.005, 1.385, 0.155, 0.011, 0.012, 1.36, 0.152, 0.006, 0.016, 1.345, 0.146, 0.001], 5, 2, true);
      b.m('bronze').cyl(0.014, 0.014, 0.014, 0, 1.422, 0.15, 0, 0, 0, 6);
    } }],
    silver: [{ p: 'spine', k: 'taliSilver', tali: true, f: {}, b: (b) => {
      const SIL = MDL_variant('iron', 0xeef2f8, false, 1.4);
      b.m(SIL).sc(1, 1, 0.8).ring(0.11, 0.0035, 0, 1.53, 0.07, 0.62, 0, 0, 14, 3);
      b.cyl(0.03, 0.03, 0.008, 0, 1.39, 0.152, MDL_HPI, 0, 0, 10);
      b.ring(0.03, 0.005, 0, 1.39, 0.157, MDL_HPI, 0, 0, 10, 3);
      b.ring(0.012, 0.004, 0, 1.43, 0.15, 0, 0, MDL_HPI, 6, 3);
      b.m(0x2a3038);
      MDL_vpRune(b, 7, 0, 1.372, 0.158, 0.036, 0.005, 0.003);
    } }],
    rune: [{ p: 'spine', k: 'taliRune', tali: true, f: {}, b: (b, T) => {
      b.m(T.trim).sc(1, 1, 0.8).ring(0.11, 0.0035, 0, 1.53, 0.07, 0.62, 0, 0, 14, 3);
      b.m(T.main).cyl(0.032, 0.032, 0.01, 0, 1.39, 0.152, MDL_HPI, 0, 0, 6);
      b.m(T.trim).ring(0.033, 0.005, 0, 1.39, 0.158, MDL_HPI, 0, 0, 6, 3);
      b.m(T.glow || MDL_glowLine(0x4f9cff));
      MDL_vpRune(b, 3, 0, 1.37, 0.159, 0.04, 0.006, 0.004);
    } }],
    odin: null
  }
};
// Shape table fixes that need functions defined below (kept out of the literal for readability).
MDL_VK_SHAPES.talisman.odin = [{ p: 'spine', k: 'taliOdin', tali: true, f: {}, b: (b) => {
  b.m('gold').sc(1, 1, 0.8).ring(0.11, 0.004, 0, 1.53, 0.07, 0.62, 0, 0, 14, 3);
  b.ring(0.034, 0.008, 0, 1.39, 0.152, MDL_HPI, 0, 0, 12, 3);
  for (let i = 0; i < 8; i++) { const a = i / 8 * MDL_TAU; b.cone(0.007, 0.024, Math.sin(a) * 0.046, 1.39 + Math.cos(a) * 0.046, 0.152, 0, 0, -a, 4); }
  b.m(MDL_glowLine(0xffa22a)).sc(1, 1, 0.55).sph(0.024, 0, 1.39, 0.156, 0, 0, 0, 8, 5);
  b.m(0x1a0e04).sc(0.45, 1, 0.5).sph(0.01, 0, 1.39, 0.169, 0, 0, 0, 5, 4);
} }];

function MDL_furKilt(b, back) {
  const o = back ? Math.PI : 0;
  b.m(MDL_variant('fur', null, true)).sc(1, 1, 0.68).arc(0.215, 0.268, 0.25, o - 1.75, 3.5, 0, 0.975, 0, 0, 0, 0, 6);
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.6 + o;
    b.cone(0.065, 0.14, Math.sin(a) * 0.255, 0.8, Math.cos(a) * 0.255 * 0.68, Math.PI, a, 0, 4);
  }
}

// Bronze lamellar skirt: leather base + rows of narrow plates.
function MDL_lamellar(b, T, back) {
  const o = back ? Math.PI : 0;
  b.m(MDL_variant('leatherDark', null, true)).sc(1, 1, 0.68).arc(0.212, 0.26, 0.28, o - 1.75, 3.5, 0, 0.96, 0, 0, 0, 0, 6);
  b.m(T.main);
  for (let r = 0; r < 2; r++) for (let i = -5; i <= 5; i++) {
    const a = i * 0.29 + o + (r ? 0.145 : 0), R = 0.232 + r * 0.02, y = 1.02 - r * 0.12;
    b.box(0.05, 0.13, 0.008, Math.sin(a) * R, y, Math.cos(a) * R * 0.68, 0, a, 0);
  }
  b.m(T.trim);
  for (let i = -5; i <= 5; i++) { const a = i * 0.29 + o; b.sph(0.007, Math.sin(a) * 0.236, 1.07, Math.cos(a) * 0.236 * 0.68 + (back ? -0.004 : 0.004), 0, 0, 0, 4, 3); }
}

// Steel tassets over a mail skirt.
function MDL_tassetPlates(b, T, back) {
  const o = back ? Math.PI : 0;
  b.uv(2.2).m(T.mailDS).sc(1, 1, 0.68).arc(0.208, 0.262, 0.36, o - 1.75, 3.5, 0, 0.92, 0, 0, 0, 0, 6);
  b.uv(1).m(T.main);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const a = o + s * 0.62, R = 0.236 + k * 0.006, y = 1.04 - k * 0.075;
    b.box(0.17, 0.085, 0.012, Math.sin(a) * R, y, Math.cos(a) * R * 0.68, 0.06 * (back ? -1 : 1), a, 0);
  }
  b.m(T.trim);
  for (const s of [-1, 1]) { const a = o + s * 0.62; b.box(0.172, 0.01, 0.014, Math.sin(a) * 0.25, 0.86, Math.cos(a) * 0.25 * 0.68, 0, a, 0); }
}

// Dark rune mail skirt with a glowing hem line.
function MDL_runeSkirt(b, T, back) {
  const o = back ? Math.PI : 0;
  b.uv(2.2).m(T.mailDS).sc(1, 1, 0.68).arc(0.208, 0.27, 0.42, o - 1.75, 3.5, 0, 0.89, 0, 0, 0, 0, 6);
  b.uv(1).m(T.trim).sc(1, 1, 0.68).arc(0.271, 0.271, 0.014, o - 1.75, 3.5, 0, 0.685, 0, 0, 0, 0, 8, false);
  if (T.glow) {
    b.m(T.glow).sc(1, 1, 0.68).arc(0.268, 0.268, 0.008, o - 1.7, 3.4, 0, 0.71, 0, 0, 0, 0, 8, false);
    for (let i = -1; i <= 1; i++) {
      const a = o + i * 0.7, R = 0.262;
      b.push(Math.sin(a) * R, 0.75, Math.cos(a) * R * 0.68 + (back ? -0.004 : 0.004), 0, a, 0);
      MDL_vpRune(b, i + 4 + (back ? 3 : 0), 0, 0, 0, 0.05, 0.007, 0.004);
      b.pop();
    }
  }
}

// Warm-up group: one tiny mesh per gear family material program (shader compile before the first equip).
function MDL_gearWarmup() {
  const g = new THREE.Group();
  g.name = 'mdlGearWarmup';
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0]), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(9), 3));
  geo.setAttribute('mdlGlow', new THREE.BufferAttribute(new Float32Array(12), 4));
  const map = Mats.texture('iron');
  for (const metal of [false, true]) for (const dbl of [false, true]) for (const m of [map, null]) {
    const mesh = new THREE.Mesh(geo, MDL_gearFamMat({ map: m, double: dbl }, 0, metal));
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    g.add(mesh);
  }
  return g;
}

function MDL_makeViking() {
  const group = new THREE.Group();
  group.name = 'viking';
  const rig = new MDL_Rig('vk', group);
  const pv = rig.pivot('pv', null, 0, 1.0, 0);
  const hips = rig.pivot('hips', 'pv', 0, 1.0, 0);
  const spine = rig.pivot('spine', 'hips', 0, 1.1, 0);
  const neck = rig.pivot('neck', 'spine', 0, 1.585, 0.01);
  const shL = rig.pivot('shL', 'spine', 0.295, 1.5, 0, 'YXZ');
  const shR = rig.pivot('shR', 'spine', -0.295, 1.5, 0, 'YXZ');
  const elL = rig.pivot('elL', 'shL', 0.295, 1.19, 0, 'YXZ');
  const elR = rig.pivot('elR', 'shR', -0.295, 1.19, 0, 'YXZ');
  const hand = rig.pivot('hand', 'elR', -0.295, 0.852, 0.02);
  const shieldMount = rig.pivot('shieldMount', 'elL', 0.372, 1.03, 0.01);
  const hipL = rig.pivot('hipL', 'hips', 0.11, 0.97, 0);
  const hipR = rig.pivot('hipR', 'hips', -0.11, 0.97, 0);
  const knL = rig.pivot('knL', 'hipL', 0.11, 0.52, 0);
  const knR = rig.pivot('knR', 'hipR', -0.11, 0.52, 0);
  const flapF = rig.pivot('flapF', 'hips', 0, 1.1, 0);
  const flapB = rig.pivot('flapB', 'hips', 0, 1.1, 0);
  const capeP = rig.pivot('cape', 'spine', 0, 1.545, -0.125);

  const TUNIC = MDL_variant('cloth', 0xe6ecdc, false, 1.5);
  const TUNIC_DS = MDL_variant('cloth', 0xe6ecdc, true, 1.5);
  const TROUSER = MDL_variant('cloth', 0xc89a70, false, 1.7);

  // ── head ─────────────────────────────────────────────────────────────────────────────────────
  rig.part('neck', 'head', (b) => {
    b.m('skin');
    b.cyl(0.06, 0.072, 0.13, 0, 1.615, 0, 0, 0, 0, 7);
    b.sc(0.93, 1.1, 1.02).sph(0.118, 0, 1.775, 0.012, 0, 0, 0, 9, 7);
    b.taper(0.115, 0.11, 0.185, 0.17, 0.1, 0, 1.705, 0.03);
    b.taper(0.034, 0.03, 0.022, 0.016, 0.07, 0, 1.762, 0.126, -0.32, 0, 0);
    b.sc(1.15, 0.8, 1).sph(0.02, 0, 1.737, 0.139, 0, 0, 0, 5, 4);
    b.box(0.02, 0.052, 0.032, 0.112, 1.765, 0.0);
    b.box(0.02, 0.052, 0.032, -0.112, 1.765, 0.0);
    b.m('hair');
    b.box(0.072, 0.022, 0.03, 0.047, 1.812, 0.107, 0.2, 0, -0.24);
    b.box(0.072, 0.022, 0.03, -0.047, 1.812, 0.107, 0.2, 0, 0.24);
    b.sc(1.0, 0.8, 0.95).sph(0.113, 0, 1.69, 0.036, 0, 0, 0, 8, 6);                              // cheek / jaw beard
    b.tube([0, 1.7, 0.085, 0.078, 0, 1.63, 0.125, 0.068, 0, 1.555, 0.168, 0.046, 0, 1.49, 0.19, 0.03], 6, 2, true);
    b.sph(0.031, 0, 1.452, 0.196, 0, 0, 0, 6, 4);
    b.sph(0.027, 0, 1.408, 0.198, 0, 0, 0, 6, 4);
    b.cone(0.023, 0.07, 0, 1.362, 0.198, Math.PI, 0, 0, 6);
    for (const s of [-1, 1]) {
      b.tube([s * 0.008, 1.728, 0.128, 0.017, s * 0.052, 1.712, 0.12, 0.016, s * 0.082, 1.66, 0.105, 0.007], 5, 2, true);   // moustache
      b.tube([s * 0.088, 1.695, 0.05, 0.03, s * 0.102, 1.61, 0.085, 0.023, s * 0.108, 1.53, 0.125, 0.015], 5, 2, true);    // side braid
      b.cone(0.016, 0.05, s * 0.109, 1.485, 0.132, Math.PI, 0, 0, 5);
    }
    b.sc(1.0, 1.0, 0.75).sph(0.118, 0, 1.73, -0.045, 0, 0, 0, 8, 5);                               // nape hair mass
    for (const s of [-1, 0, 1]) {
      b.tube([s * 0.075, 1.74, -0.1, 0.05, s * 0.085, 1.63, -0.125, 0.045, s * 0.08, 1.53, -0.15, 0.03, s * 0.07, 1.46, -0.16, 0.012], 5, 2, true);
    }
    b.tube([0, 1.56, -0.15, 0.036, 0, 1.47, -0.178, 0.03, 0, 1.385, -0.186, 0.02], 5, 2, true);
    b.cone(0.022, 0.07, 0, 1.335, -0.186, Math.PI, 0, 0, 5);
  });
  // v6 shadow diet: eyes + beard beads are their own non-casting mesh (same main draws, 2 fewer shadow draws)
  rig.part('neck', 'headTrim', (b) => {
    b.m('eye');
    b.sph(0.0155, 0.046, 1.781, 0.106, 0, 0, 0, 6, 4);
    b.sph(0.0155, -0.046, 1.781, 0.106, 0, 0, 0, 6, 4);
    b.m('bronze');
    b.cyl(0.031, 0.031, 0.024, 0, 1.478, 0.192, 0, 0, 0, 6);
    b.cyl(0.018, 0.018, 0.02, 0.108, 1.515, 0.128, 0, 0, 0, 5);
    b.cyl(0.018, 0.018, 0.02, -0.108, 1.515, 0.128, 0, 0, 0, 5);
    b.cyl(0.025, 0.025, 0.022, 0, 1.385, -0.186, 0, 0, 0, 5);
  }, false);
  const hairTop = rig.part('neck', 'hairTop', (b) => {
    b.m('hair');
    b.sc(1.0, 1.06, 1.07).dome(0.127, 0, 1.772, 0.004, -0.5, 0, 0, 9, 4);
    b.box(0.03, 0.13, 0.1, 0.112, 1.735, -0.035);
    b.box(0.03, 0.13, 0.1, -0.112, 1.735, -0.035);
    b.box(0.1, 0.03, 0.04, 0.03, 1.868, 0.1, 0.5, 0, 0.2);
  }, false);

  // ── always-present body ──────────────────────────────────────────────────────────────────────
  rig.part('hips', 'pelvis', (b) => { b.m(TROUSER).sc(1, 0.62, 0.7).sph(0.2, 0, 0.985, 0, 0, 0, 0, 8, 5); });
  const buildUpperArm = (b) => {
    b.m('skin');
    b.limb(0.295, 1.5, 0, 0.295, 1.19, 0, 0.073, 0.058, 7);
    b.sph(0.083, 0.295, 1.495, 0, 0, 0, 0, 7, 5);
    b.sph(0.058, 0.295, 1.19, 0, 0, 0, 0, 6, 4);
  };
  const buildArmRing = (b) => {
    b.m('bronze').ring(0.066, 0.012, 0.295, 1.3, 0, 0.08, 0, 0, 9, 4);
    b.ring(0.064, 0.008, 0.295, 1.275, 0, -0.06, 0, 0, 9, 4);
  };
  const buildForearm = (b) => {
    b.m('skin');
    b.limb(0.295, 1.19, 0, 0.295, 0.9, 0.006, 0.056, 0.04, 7);
    b.sc(0.82, 1.1, 1.0).sph(0.05, 0.295, 0.85, 0.016, 0, 0, 0, 6, 5);
    b.box(0.03, 0.05, 0.03, 0.295, 0.868, 0.055, 0.3, 0, 0);
    b.m('leather');
    b.cyl(0.05, 0.058, 0.17, 0.295, 1.03, 0.003, 0, 0, 0, 7);
    b.ring(0.056, 0.008, 0.295, 1.09, 0.002, 0, 0, 0, 8, 4);
    b.ring(0.051, 0.008, 0.295, 0.975, 0.004, 0, 0, 0, 8, 4);
  };
  const buildThigh = (b) => {
    b.m(TROUSER);
    b.limb(0.11, 0.995, 0, 0.11, 0.52, 0, 0.106, 0.078, 7);
    b.sph(0.081, 0.11, 0.52, 0.006, 0, 0, 0, 6, 4);
  };
  const buildShin = (b) => {
    b.m(TROUSER).limb(0.11, 0.52, 0, 0.11, 0.28, 0, 0.077, 0.062, 7);
    b.m('leather');
    b.limb(0.11, 0.31, 0, 0.11, 0.05, 0, 0.071, 0.06, 7);
    b.ring(0.07, 0.015, 0.11, 0.31, 0, 0, 0, 0, 8, 4);
    b.taper(0.105, 0.095, 0.088, 0.052, 0.28, 0.11, 0.05, 0.058, MDL_HPI, 0, 0);
    b.box(0.104, 0.022, 0.285, 0.11, 0.011, 0.058);
    b.ring(0.058, 0.009, 0.11, 0.07, 0.06, MDL_HPI, 0, 0, 8, 4);
  };
  rig.part('shL', 'uarm', buildUpperArm);
  rig.part('shR', 'uarm', buildUpperArm);
  rig.part('elL', 'farm', buildForearm);
  rig.part('elR', 'farm', buildForearm);
  rig.part('hipL', 'thigh', buildThigh);
  rig.part('hipR', 'thigh', buildThigh);
  rig.part('knL', 'shin', buildShin);
  rig.part('knR', 'shin', buildShin);
  const buildWraps = (b) => {
    b.m('rope');
    b.ring(0.07, 0.009, 0.11, 0.455, 0, 0.3, 0, 0, 8, 4);
    b.ring(0.066, 0.009, 0.11, 0.4, 0, -0.3, 0, 0, 8, 4);
    b.ring(0.064, 0.009, 0.11, 0.345, 0, 0.3, 0, 0, 8, 4);
  };
  rig.part('shL', 'uarmRing', buildArmRing, false);
  rig.part('shR', 'uarmRing', buildArmRing, false);
  rig.part('knL', 'wraps', buildWraps, false);
  rig.part('knR', 'wraps', buildWraps, false);

  // ── v6 (§23.13): gear by slot / tier (built lazily per shape + tier, toggled by visibility) ─────
  const gearSlots = {};                         // slot → { key, meshes, lvl, look }
  const gearCache = {};                         // 'slot|shape|tier' → meshes[]
  let curBodyShape = 'tunic', curCloak = null, hasShield = false, taliMeshes = null;
  function buildPiece(slot, look) {
    const subs = MDL_VK_SHAPES[slot] && MDL_VK_SHAPES[slot][look.shape];
    const out = [];
    if (!subs) return out;
    const T = MDL_gearT(look.tier);
    for (const sub of subs) {
      const src = sub.same ? (subs.find((x) => x.p === sub.same) || sub) : sub;
      if (typeof src.b !== 'function') continue;
      const par = rig.j[sub.p];
      if (!par) continue;
      const abs = src.o ? [0, 0, 0] : rig.abs[src.p];
      const e = MDL_gearGeo(slot + ':' + look.shape + ':' + src.k, T, abs, src.b, src.f);
      const mesh = new THREE.Mesh(e.geometry, MDL_gearMats(e, 0));
      mesh.castShadow = !!src.s;
      mesh.receiveShadow = false;
      mesh.name = 'gear:' + slot;
      mesh.userData.mdlGear = e;
      if (src.tag) mesh.userData.mdlTag = src.tag;
      if (src.tali) mesh.userData.mdlTali = true;
      if (sub.ry) mesh.rotation.y = sub.ry;
      mesh.visible = false;
      par.add(mesh);
      out.push(mesh);
    }
    return out;
  }
  function setLvl(mesh, lvl) {
    const m = MDL_gearMats(mesh.userData.mdlGear, lvl);
    if (mesh.userData.mdlPreIce !== undefined) mesh.userData.mdlPreIce = m;     // iceArmorLook active: swap under the ice
    else mesh.material = m;
  }
  function showGear(slot, look, up) {
    const lvl = up >= 5 ? 2 : (up >= 4 ? 1 : 0);
    const key = look ? look.shape + '|' + look.tier : '';
    let cur = gearSlots[slot];
    if (!cur) cur = gearSlots[slot] = { key: '', meshes: null, lvl: 0, look: null };
    if (cur.key !== key) {
      if (cur.meshes) for (const m of cur.meshes) m.visible = false;
      cur.meshes = null;
      if (look) {
        const ck = slot + '|' + key;
        cur.meshes = gearCache[ck] || (gearCache[ck] = buildPiece(slot, look));
        for (const m of cur.meshes) m.visible = true;
      }
      cur.key = key; cur.look = look; cur.lvl = -1;
    }
    if (cur.meshes && cur.lvl !== lvl) { for (const m of cur.meshes) setLvl(m, lvl); cur.lvl = lvl; }
    return cur;
  }

  // ── equipment ────────────────────────────────────────────────────────────────────────────────
  let curHand;
  let held = null, heldTool = null;
  let hold = MDL_HOLD.other;
  const NOUP = MDL_NOSTATE;

  function setEquipment(eq) {
    eq = eq || MDL_NOSTATE;
    const up = eq.up && typeof eq.up === 'object' ? eq.up : NOUP;
    const lv = (s) => (typeof up[s] === 'number' && up[s] === up[s] ? up[s] : 0);
    // body: always something (tunic when nothing is worn)
    const bLook = MDL_gearLook('body', eq.body) || { shape: 'tunic', tier: 'leather' };
    showGear('body', bLook, lv('body'));
    curBodyShape = bLook.shape;
    const hLook = MDL_gearLook('head', eq.head);
    showGear('head', hLook, lv('head'));
    hairTop.visible = !hLook;
    showGear('legs', MDL_gearLook('legs', eq.legs), lv('legs'));
    showGear('feet', MDL_gearLook('feet', eq.feet), lv('feet'));
    const cLook = MDL_gearLook('cloak', eq.cloak);
    showGear('cloak', cLook, lv('cloak'));
    curCloak = cLook ? cLook.shape : null;
    const bs = gearSlots.body;                                  // the fur armour's own cape gives way to a cloak
    if (bs && bs.meshes) for (const m of bs.meshes) if (m.userData.mdlTag === 'furCape') m.visible = !curCloak;
    let sLook = MDL_gearLook('shield', eq.shield);
    if (!sLook && eq.shield) sLook = { shape: 'wood', tier: 'wood' };
    showGear('shield', sLook, lv('shield'));
    hasShield = !!sLook;
    const tLook = MDL_gearLook('talisman', eq.talisman);
    const ts = showGear('talisman', tLook, 0);
    taliMeshes = ts.meshes;
    if (taliMeshes) {
      const dz = (MDL_BODY_FRONT[curBodyShape] || 0.15) - 0.152;
      for (const m of taliMeshes) m.position.z = dz;
    }
    placeStaff();
    const h = eq.hand ? eq.hand : null;
    if (h !== curHand) {
      if (held) { hand.remove(held); held = null; }
      heldTool = null;
      if (h) {
        held = MDL_makeHeldItem(h);
        hand.add(held);
        heldTool = held.userData.tool || 'other';
      }
      hold = (held && MDL_HOLD[held.userData.hold]) || MDL_HOLD[heldTool] || MDL_HOLD.other;
      curHand = h;
    }
  }

  // ── v5 (§22.14): rune staff strapped diagonally on the back, cast glow at the right hand ───────
  group.userData.mdlAbs = rig.abs;              // model-space pivot rest positions (used by iceArmorLook)
  let staffId = null, staffH = null;
  const staffs = {};                            // id → createRuneStaff handle (built once, toggled by visibility)
  // Staff centre on the back (spine-local), its axis leaning from the left hip up over the right shoulder.
  function placeStaff() {
    if (!staffH) return;
    const g = staffH.group;
    let z = MDL_BODY_BACK[curBodyShape] || -0.235;
    if (curCloak && MDL_CLOAK_BACK[curCloak] < z) z = MDL_CLOAK_BACK[curCloak];
    g.rotation.order = 'XZY';
    g.rotation.set(-0.12, Math.PI, 0.52);
    MDL_a.set(0, staffH.mid, 0).applyEuler(g.rotation);
    g.position.set(-MDL_a.x, 0.32 - MDL_a.y, z - MDL_a.z);
  }
  function setStaff(itemId) {
    const id = itemId ? (itemId === 'rune_staff_iron' ? 'rune_staff_iron' : 'rune_staff_wood') : null;
    if (id === staffId) return;
    if (staffH) staffH.group.visible = false;
    staffH = null;
    if (id) {
      staffH = staffs[id] || (staffs[id] = MDL_makeRuneStaff(id));
      if (staffH.group.parent !== spine) spine.add(staffH.group);
      staffH.group.visible = true;
      placeStaff();
    }
    staffId = id;
  }
  let cg = null, cgT = 0, cgDur = 0.5;
  function castGlow(colorHex, secs) {
    if (!cg) {
      const halo = MDL_fxSpriteMat('glow', 0x9fd4ff, 0), core = MDL_fxSpriteMat('spark', 0xffffff, 0), rune = MDL_fxSpriteMat('rune3', 0x9fd4ff, 0);
      cg = { mats: [halo, core, rune], sp: [] };
      cg.sp.push(MDL_fxSprite(halo, hand, 0, 0.03, 0.06, 0.6), MDL_fxSprite(core, hand, 0, 0.03, 0.07, 0.3), MDL_fxSprite(rune, hand, 0, 0.05, 0.12, 0.4));
      for (const s of cg.sp) { s.visible = false; s.renderOrder = 5; }
    }
    const hex = typeof colorHex === 'number' && colorHex === colorHex ? colorHex : (typeof colorHex === 'string' ? colorHex : 0x9fd4ff);
    cg.mats[0].color.set(hex);
    cg.mats[1].color.set(hex).lerp(MDL_WHITE, 0.6);
    cg.mats[2].color.set(hex).lerp(MDL_WHITE, 0.3);
    cgDur = secs > 0.05 ? (secs < 5 ? +secs : 5) : 0.5;
    cgT = cgDur;
    for (const s of cg.sp) s.visible = true;
  }

  // ── animation ────────────────────────────────────────────────────────────────────────────────
  const P = {
    pvY: 0, pvZ: 0, pvRx: 0, hRy: 0, hRz: 0, spX: 0, spY: 0, spZ: 0, nkX: 0, nkY: 0, nkZ: 0,
    aRx: 0, aRy: 0, aRz: 0, eR: 0, eRy: 0, aLx: 0, aLy: 0, aLz: 0, eL: 0, eLy: 0,
    lLx: 0, lLz: 0, kL: 0, kLz: 0, lRx: 0, lRz: 0, kR: 0, kRz: 0, tau: 1, wrY: 0
  };
  const mix = (k, v, w) => { P[k] += (v - P[k]) * w; };
  let t = Math.random() * 20, phase = 0, swimPh = 0, ridePh = 0, rowPh = 0;
  let wMove = 0, wRun = 0, wAir = 0, wBlock = 0, wSwim = 0, wProne = 0, wRide = 0, wRow = 0, wDead = 0, wHold = 0, rowAmp = 0;
  let rideAb = 0.5, rideTh = -1.0, rideKn = 1.2, rideKz = -0.3;
  let tauS = 1.0, capeX = 0;
  let act = null, actT = 0, actDur = 1;

  function play(action, duration) {
    if (!Object.prototype.hasOwnProperty.call(MDL_ACT_DUR, action)) return;
    act = action;
    actT = 0;
    actDur = duration > 0.05 ? duration : MDL_ACT_DUR[action];
  }

  function update(dt, st) {
    dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0;
    st = st || MDL_NOSTATE;
    t += dt;
    const speed = st.speed > 0 ? (st.speed < 30 ? st.speed : 30) : 0;
    const dead = !!st.dead;
    const riding = !dead && st.riding ? st.riding : null;
    const rowing = !dead && !riding && !!st.rowing;
    const seated = !!riding || rowing;
    const swimming = !dead && !seated && !!st.swimming;
    const grounded = st.grounded !== false || seated || swimming || dead;

    wMove = damp(wMove, (seated || swimming || dead) ? 0 : clamp(speed / 1.6, 0, 1), 10, dt);
    wRun = damp(wRun, (st.sprinting && speed > 3) ? 1 : smoothstep(4.8, 6.6, speed), 7, dt);
    wAir = damp(wAir, grounded ? 0 : 1, grounded ? 14 : 9, dt);
    wBlock = damp(wBlock, st.blocking && !dead && !rowing ? 1 : 0, 14, dt);
    wSwim = damp(wSwim, swimming ? 1 : 0, 6, dt);
    wProne = damp(wProne, swimming ? clamp(speed / 1.2, 0, 1) : 0, 4, dt);
    wRide = damp(wRide, riding ? 1 : 0, 9, dt);
    wRow = damp(wRow, rowing ? 1 : 0, 9, dt);
    wDead = damp(wDead, dead ? 1 : 0, 5.5, dt);
    wHold = damp(wHold, held ? 1 : 0, 10, dt);
    tauS = damp(tauS, hold[0], 10, dt);
    if (riding) {
      const R = MDL_ridePose(riding);
      rideAb = damp(rideAb, R[0], 8, dt); rideTh = damp(rideTh, R[1], 8, dt);
      rideKn = damp(rideKn, R[2], 8, dt); rideKz = damp(rideKz, R[3], 8, dt);
    }
    phase += dt * MDL_TAU * (1.0 + speed * 0.235) * (speed > 0.05 ? 1 : 0);
    if (phase > 6283.1853) phase -= 6283.1853;
    swimPh += dt * (2.2 + speed * 1.5);
    ridePh += dt * (2.5 + speed * 1.15);
    let rate = st.rowSpeed || 0;
    if (!(rate === rate)) rate = 0;
    if (rate > 1.5 || rate < -1.5) rate /= 8;
    rate = clamp(rate, -1, 1);
    if (typeof st.rowPhase === 'number' && st.rowPhase === st.rowPhase) {
      rowPh = st.rowPhase;
      rowAmp = damp(rowAmp, typeof st.rowAmp === 'number' ? clamp(st.rowAmp, 0, 1) : clamp(Math.abs(rate) * 2.5, 0, 1), 5, dt);
    } else {
      rowPh += dt * 3.6 * rate;
      rowAmp = damp(rowAmp, clamp(Math.abs(rate) * 2.5, 0, 1), 5, dt);
    }

    // idle base
    const br = Math.sin(t * 1.6);
    P.pvY = br * 0.004; P.pvZ = 0; P.pvRx = 0; P.hRy = 0; P.hRz = Math.sin(t * 0.5) * 0.012;
    P.spX = 0.03 + br * 0.012; P.spY = Math.sin(t * 0.33) * 0.04; P.spZ = 0;
    P.nkX = -0.03 - br * 0.008 + Math.sin(t * 0.21 + 2) * 0.03; P.nkY = Math.sin(t * 0.27 + 1.3) * 0.16; P.nkZ = 0;
    P.aRx = 0.04 + br * 0.012; P.aRy = 0; P.aRz = -0.1 - br * 0.012; P.eR = -0.22; P.eRy = 0;
    P.aLx = 0.04 + br * 0.012; P.aLy = 0; P.aLz = 0.1 + br * 0.012; P.eL = -0.22; P.eLy = 0;
    P.lLx = -0.03; P.lLz = 0.04; P.kL = 0.05; P.kLz = 0;
    P.lRx = 0.03; P.lRz = -0.04; P.kR = 0.04; P.kRz = 0;
    P.tau = tauS; P.wrY = 0;
    if (hasShield) { P.aLz = 0.24; P.eL = -0.4; P.eLy = -0.3; P.aLx = -0.05; }

    // walk / run
    if (wMove > 0.001) {
      const m = wMove, r = wRun, s = Math.sin(phase), c = Math.cos(phase);
      const A = lerp(0.52, 0.95, r), kb = lerp(0.12, 0.3, r), kl = lerp(0.85, 1.6, r), fb = lerp(0.05, 0.25, r);
      mix('lLx', -A * s - fb, m); mix('lRx', A * s - fb, m);
      mix('kL', kb + kl * (c > 0 ? c : 0), m); mix('kR', kb + kl * (c < 0 ? -c : 0), m);
      mix('pvY', Math.cos(2 * phase) * lerp(0.022, 0.05, r) - lerp(0.012, 0.045, r), m);
      mix('spX', lerp(0.07, 0.3, r), m); mix('spY', s * lerp(0.1, 0.2, r), m);
      mix('hRy', -s * lerp(0.08, 0.14, r), m); mix('hRz', c * 0.03, m);
      mix('nkX', -lerp(0.04, 0.2, r), m); mix('nkY', -s * lerp(0.05, 0.1, r), m);
      const arm = lerp(0.5, 1.0, r), aR = held ? 0.4 : 1, aL = hasShield ? 0.35 : 1, eb = lerp(0.3, 1.45, r);
      mix('aRx', -s * arm * aR - r * 0.1, m); mix('aLx', s * arm * aL - r * 0.1, m);
      mix('eR', -eb - (s > 0 ? s : 0) * 0.25, m); mix('eL', -eb + (s < 0 ? s : 0) * 0.25, m);
    }
    // carried item
    if (wHold > 0.001) {
      const w = wHold;
      mix('aRx', P.aRx * 0.5 + hold[1], w);
      mix('eR', hold[2] - wRun * wMove * 0.35, w);
      mix('aRz', hold[3], w);
    }
    // airborne
    if (wAir > 0.001) {
      const w = wAir;
      mix('lLx', -0.75, w); mix('kL', 1.15, w); mix('lRx', 0.3, w); mix('kR', 0.6, w);
      mix('aRx', held ? -0.35 : -0.6, w); mix('aRz', -0.55, w); mix('eR', -0.75, w);
      mix('aLx', -0.4, w); mix('aLz', 0.62, w); mix('eL', -0.65, w);
      mix('spX', 0.14, w); mix('pvY', 0, w); mix('nkX', -0.1, w);
    }
    // shield block
    if (wBlock > 0.001) {
      const w = wBlock;
      mix('aLx', -0.8, w); mix('aLy', 0, w); mix('aLz', 0.12, w); mix('eL', -1.45, w); mix('eLy', -1.1, w);
      mix('aRx', 0.25, w * 0.7); mix('eR', -1.3, w * 0.7);
      P.spX += 0.1 * w; P.spY -= 0.22 * w; P.nkY += 0.2 * w; P.nkX += 0.05 * w;
      P.kL += 0.55 * w; P.kR += 0.55 * w; P.lLx -= 0.36 * w; P.lRx -= 0.2 * w; P.pvY -= 0.045 * w;
    }
    // swimming
    if (wSwim > 0.001) {
      const w = wSwim, pr = wProne, cs = Math.cos(swimPh), k = (1 - cs) * 0.5, s2 = Math.sin(swimPh * 2);
      mix('pvRx', lerp(0.3, 1.3, pr), w); mix('pvY', lerp(0.02, 0.27, pr), w);
      const ax = lerp(-0.9 + 0.15 * cs, lerp(-2.75, -1.3, k), pr);
      const az = lerp(0.85 + 0.25 * Math.sin(swimPh), lerp(0.15, 1.0, Math.sin(k * Math.PI)), pr);
      const ae = -lerp(0.5, lerp(0.15, 1.2, k * k), pr);
      mix('aRx', ax, w); mix('aRz', -az, w); mix('eR', ae, w); mix('aRy', 0, w);
      mix('aLx', ax, w); mix('aLz', az, w); mix('eL', ae, w); mix('eLy', 0, w);
      mix('lLx', -0.1 + 0.32 * s2, w); mix('lRx', -0.1 - 0.32 * s2, w);
      mix('kL', 0.4 + 0.25 * Math.sin(swimPh * 2 + 1), w); mix('kR', 0.4 - 0.25 * Math.sin(swimPh * 2 + 1), w);
      mix('nkX', lerp(-0.15, -0.95, pr), w); mix('spX', -0.1 * pr, w); mix('spY', 0, w); mix('hRy', 0, w);
    }
    // riding
    if (wRide > 0.001) {
      const w = wRide, gait = clamp(speed / 3, 0, 1), bob = Math.sin(ridePh * 2);
      const lean = 0.08 + clamp(speed / 14, 0, 1) * 0.22 + bob * 0.025 * gait;
      mix('pvY', -0.985 + Math.abs(Math.sin(ridePh)) * 0.025 * gait, w); mix('pvRx', 0, w);
      mix('lLx', rideTh, w); mix('lLz', rideAb, w); mix('kL', rideKn + bob * 0.04 * gait, w); mix('kLz', rideKz, w);
      mix('lRx', rideTh, w); mix('lRz', -rideAb, w); mix('kR', rideKn + bob * 0.04 * gait, w); mix('kRz', -rideKz, w);
      mix('spX', lean, w); mix('spY', 0, w); mix('hRy', 0, w); mix('hRz', 0, w);
      mix('nkX', -lean * 0.7, w);
      const shY = 0.1 + 0.4 * Math.cos(lean), shZ = 0.4 * Math.sin(lean);
      const ty = 0.26 + bob * 0.015 * gait - shY, tz = 0.36 - shZ, cl = Math.cos(lean), sl = Math.sin(lean);
      MDL_armIK(ty * cl + tz * sl, -ty * sl + tz * cl);
      mix('aLx', MDL_ik[0], w); mix('eL', MDL_ik[1], w); mix('aLz', hasShield ? 0.3 : 0.06, w); mix('eLy', hasShield ? -0.5 : -0.25, w);
      if (!held) { mix('aRx', MDL_ik[0], w); mix('eR', MDL_ik[1], w); mix('aRz', -0.06, w); mix('eRy', 0.25, w); }
      else { mix('aRx', hold[1] - 0.35, w); mix('eR', hold[2] - 0.35, w); mix('aRz', hold[3] - 0.12, w); }
    }
    // rowing bench
    if (wRow > 0.001) {
      const w = wRow, a = rowAmp, cph = -Math.cos(rowPh), sph = Math.sin(rowPh);
      const lean = 0.12 + 0.2 * cph * a;
      mix('pvY', -0.985, w); mix('pvRx', 0, w);
      mix('lLx', -1.28 - 0.06 * cph * a, w); mix('lLz', 0.16, w); mix('kL', 0.8 + 0.12 * cph * a, w); mix('kLz', 0, w);
      mix('lRx', -1.28 - 0.06 * cph * a, w); mix('lRz', -0.16, w); mix('kR', 0.8 + 0.12 * cph * a, w); mix('kRz', 0, w);
      mix('spX', lean, w); mix('spY', 0, w); mix('hRy', 0, w); mix('hRz', 0, w);
      mix('nkX', -lean * 0.6, w);
      const shY = 0.1 + 0.4 * Math.cos(lean), shZ = 0.4 * Math.sin(lean);
      const ty = 0.36 + 0.09 * sph * a - shY, tz = 0.4 + 0.3 * cph * a - shZ, cl = Math.cos(lean), sl = Math.sin(lean);
      MDL_armIK(ty * cl + tz * sl, -ty * sl + tz * cl);
      mix('aRx', MDL_ik[0], w); mix('eR', MDL_ik[1], w); mix('aRz', 0, w); mix('aRy', 0, w); mix('eRy', 0, w);
      mix('aLx', MDL_ik[0], w); mix('eL', MDL_ik[1], w); mix('aLz', 0, w); mix('aLy', 0, w); mix('eLy', 0, w);
    }
    // dead: lies on the back
    if (wDead > 0.001) {
      const w = wDead, buckle = Math.sin(w * Math.PI);
      mix('pvRx', -MDL_HPI, w); mix('pvY', -0.84, w);
      mix('aRx', 0.12, w); mix('aRz', -0.95, w); mix('eR', -0.3, w); mix('aRy', 0, w);
      mix('aLx', 0.1, w); mix('aLz', 0.8, w); mix('eL', -0.45, w); mix('aLy', 0, w); mix('eLy', 0, w);
      mix('lLx', 0.04 - buckle * 0.5, w); mix('lRx', -0.08 - buckle * 0.4, w); mix('lLz', 0.2, w); mix('lRz', -0.16, w);
      mix('kL', 0.1 + buckle * 0.9, w); mix('kR', 0.3 + buckle * 0.8, w);
      mix('spX', -0.04, w); mix('spY', 0, w); mix('hRy', 0, w); mix('nkX', 0.12, w); mix('nkY', 0.55, w);
    }

    // one-shot action overlay
    let draw = 0, arrowOn = false;
    if (act) {
      actT += dt;
      const u = actT / actDur;
      if (u >= 1) { act = null; }
      else {
        const w = MDL_win(u, 0, 0.14, 0.76, 1);
        switch (act) {
          case 'swing': {
            const k = u < 0.3 ? -MDL_ease(u / 0.3) : lerp(-1, 1, MDL_ease((u - 0.3) / 0.27));
            mix('aRx', -1.38 + 0.08 * k, w); mix('aRy', k * 1.05 - 0.15, w); mix('aRz', -0.22, w);
            mix('eR', -0.3 - 0.55 * (1 - Math.abs(k)), w); mix('eRy', 0, w);
            mix('spY', k * 0.55, w); mix('spX', 0.12, w); mix('hRy', k * 0.16, w); mix('nkY', -k * 0.32, w);
            if (!hasShield) { mix('aLx', -0.25 - 0.3 * k, w); mix('aLz', 0.4, w); mix('eL', -0.8, w); }
            mix('tau', 0.78, w); mix('wrY', MDL_HPI, w);
            break;
          }
          case 'chop': {
            const r = MDL_ease(u / 0.36), s = MDL_ease((u - 0.36) / 0.2);
            mix('aRx', lerp(lerp(-0.4, -2.85, r), -0.72, s), w); mix('aRy', 0.12 * s, w); mix('aRz', -0.14, w);
            mix('eR', lerp(lerp(-0.5, -1.5, r), -0.22, s), w); mix('eRy', 0, w);
            mix('spX', lerp(lerp(0.02, -0.2, r), 0.42, s), w); mix('spY', lerp(-0.25 * r, 0.22, s), w);
            mix('nkX', lerp(0.1 * r, -0.2, s), w);
            if (!hasShield) { mix('aLx', lerp(-0.5 * r, 0.35, s), w); mix('eL', -0.7, w); mix('aLz', 0.25, w); }
            mix('tau', lerp(lerp(1.2, -0.75, r), 1.68, s), w);
            P.kL += 0.3 * s * w; P.kR += 0.3 * s * w; P.lLx -= 0.15 * s * w; P.lRx -= 0.15 * s * w;
            break;
          }
          case 'stab': {
            const d = MDL_ease(u / 0.3), th = MDL_ease((u - 0.3) / 0.18);
            mix('aRx', lerp(lerp(-0.2, 0.5, d), -1.28, th), w); mix('aRy', lerp(0, 0.18, th), w); mix('aRz', -0.2, w);
            mix('eR', lerp(lerp(-0.6, -1.9, d), -0.16, th), w); mix('eRy', 0, w);
            mix('spY', lerp(-0.5 * d, 0.5, th), w); mix('spX', lerp(0.05, 0.3, th), w); mix('hRy', lerp(-0.12 * d, 0.14, th), w);
            mix('nkY', lerp(0.4 * d, -0.4, th), w);
            if (!hasShield) { mix('aLx', lerp(-0.9 * d, 0.3, th), w); mix('eL', -0.6, w); mix('aLz', 0.2, w); }
            mix('tau', MDL_HPI + 0.03, w);
            P.pvZ += 0.08 * th * w; P.kL += 0.25 * th * w; P.lLx -= 0.3 * th * w; P.lRx += 0.2 * th * w;
            break;
          }
          case 'shoot': {
            draw = MDL_win(u, 0.14, 0.52, 0.575, 0.61);
            arrowOn = u > 0.08 && u < 0.585;
            const yaw = 0.78;
            mix('spY', yaw, w); mix('spX', 0.02, w); mix('hRy', 0.3 * (1 - wRide), w);   // v6: mounted → hips (legs) stay in MDL_RIDE mix('nkY', -yaw * 0.92, w); mix('nkX', 0, w);
            mix('aRx', -1.5, w); mix('aRy', -yaw + 0.02, w); mix('aRz', -0.04, w); mix('eR', -0.07, w); mix('eRy', 0, w);
            mix('aLx', -1.46, w); mix('aLy', -yaw - lerp(0.62, 0.1, draw), w); mix('aLz', 0.05, w);
            mix('eL', -lerp(0.75, 2.25, draw), w); mix('eLy', -0.3 * draw, w);
            mix('tau', -0.02, w);
            break;
          }
          case 'roll': {
            const tuck = Math.pow(Math.sin(Math.PI * u), 0.7), w2 = tuck;
            P.pvRx += MDL_TAU * (u * u * (3 - 2 * u));
            mix('pvY', -0.52, w2); mix('spX', 0.95, w2); mix('spY', 0, w2); mix('nkX', 0.5, w2); mix('nkY', 0, w2);
            mix('lLx', -1.95, w2); mix('lRx', -1.85, w2); mix('kL', 2.25, w2); mix('kR', 2.15, w2);
            mix('aRx', -1.0, w2); mix('aLx', -1.0, w2); mix('eR', -1.9, w2); mix('eL', -1.9, w2);
            mix('aRz', -0.25, w2); mix('aLz', 0.25, w2); mix('aLy', 0, w2); mix('eLy', 0, w2);
            break;
          }
          case 'eat': {
            const chew = Math.sin(u * 22);
            mix('aRx', -1.32, w); mix('aRy', 0.62, w); mix('aRz', -0.1, w); mix('eR', -2.2 + chew * 0.05, w); mix('eRy', 0, w);
            mix('nkX', 0.16 + chew * 0.03, w); mix('nkY', 0, w); mix('spX', 0.08, w);
            mix('tau', 0.45, w);
            break;
          }
          case 'hurt': {
            const h = MDL_win(u, 0, 0.12, 0.2, 1), sgn = Math.sin(u * 19);
            mix('spX', -0.36, h); mix('spZ', sgn * 0.08, h); mix('nkX', -0.3, h);
            mix('aRx', -0.35, h * 0.8); mix('aRz', -0.55, h * 0.8); mix('aLx', -0.35, h * 0.8); mix('aLz', 0.55, h * 0.8);
            P.pvY -= 0.05 * h; P.pvZ -= 0.06 * h; P.kL += 0.25 * h; P.kR += 0.25 * h; P.lLx -= 0.12 * h; P.lRx -= 0.12 * h;
            break;
          }
          case 'cast': {
            // v5: hand drawn to the chest (torso twisted back), then thrust straight forward palm-out with a slight lean;
            // the arm is fully extended at u = 0.3 (Models.actionImpact.cast) and held until the blend-out
            const wd = MDL_ease(u / 0.15), th = MDL_ease((u - 0.15) / 0.15);
            mix('aRx', lerp(lerp(-0.35, -0.85, wd), -1.8, th), w); mix('aRy', lerp(0.4 * wd, -0.22, th), w); mix('aRz', lerp(-0.3, -0.06, th), w);
            mix('eR', lerp(lerp(-0.5, -2.0, wd), -0.06, th), w); mix('eRy', 0, w);
            mix('spY', lerp(-0.2 * wd, 0.26, th), w); mix('spX', lerp(0.03, 0.17, th), w); mix('hRy', lerp(-0.06 * wd, 0.1, th), w);
            mix('nkY', lerp(0.18 * wd, -0.24, th), w); mix('nkX', lerp(0, -0.08, th), w);
            if (!hasShield) { mix('aLx', lerp(-0.15, 0.4, th), w); mix('aLz', lerp(0.22, 0.45, th), w); mix('eL', lerp(-0.7, -0.45, th), w); }
            mix('tau', 0.35, w);
            P.kL += 0.2 * th * w; P.lLx -= 0.25 * th * w; P.lRx += 0.14 * th * w; P.pvY -= 0.025 * th * w; P.pvZ += 0.045 * th * w;
            break;
          }
          default: {   // interact
            const reach = MDL_win(u, 0.05, 0.4, 0.55, 0.95);
            mix('aRx', -1.15, reach); mix('aRy', 0.2, reach); mix('eR', -0.45, reach); mix('aRz', -0.08, reach);
            mix('spX', 0.3, reach); mix('nkX', 0.08, reach);
            P.kL += 0.2 * reach; P.kR += 0.2 * reach; P.lLx -= 0.1 * reach; P.lRx -= 0.1 * reach;
          }
        }
      }
    }

    // write the pose
    pv.position.set(0, 1.0 + P.pvY, P.pvZ);
    pv.rotation.x = P.pvRx;
    hips.rotation.set(0, P.hRy, P.hRz);
    spine.rotation.set(P.spX, P.spY - P.hRy, P.spZ - P.hRz);
    neck.rotation.set(P.nkX, P.nkY, P.nkZ);
    shR.rotation.set(P.aRx, P.aRy, P.aRz); elR.rotation.set(P.eR, P.eRy, 0);
    shL.rotation.set(P.aLx, P.aLy, P.aLz); elL.rotation.set(P.eL, P.eLy, 0);
    hipL.rotation.set(P.lLx, 0, P.lLz); knL.rotation.set(P.kL, 0, P.kLz);
    hipR.rotation.set(P.lRx, 0, P.lRz); knR.rotation.set(P.kR, 0, P.kRz);
    hand.rotation.set(P.tau - (P.spX + P.aRx + P.eR), P.wrY, 0);
    const fwd = P.lLx < P.lRx ? P.lLx : P.lRx, back = P.lLx > P.lRx ? P.lLx : P.lRx;
    flapF.rotation.x = fwd < 0 ? (fwd > -1.75 ? fwd * 0.86 : -1.5) : 0;
    flapB.rotation.x = (back > 0 ? back * 0.86 : 0) + (wRide + wRow) * 0.95;
    const capeT = (P.spX < 0 ? -P.spX : 0) + wMove * lerp(0.16, 0.5, wRun) + wAir * 0.5 + (wRide + wRow) * 0.22 + Math.sin(t * 2.3) * 0.025 + Math.sin(phase * 2) * 0.03 * wMove;
    capeX = damp(capeX, capeT, 7, dt);
    capeP.rotation.x = capeX;
    // v6: rune / legend glow lines of the gear breathe (shared uniforms, no allocation)
    const rp = 0.84 + 0.16 * Math.sin(t * 2.1);
    MDL_UPK[0].value.y = MDL_UPK_BASE[0] * rp; MDL_UPK[1].value.y = MDL_UPK_BASE[1] * rp; MDL_UPK[2].value.y = MDL_UPK_BASE[2] * rp;
    MDL_UPK[1].value.x = 0.42 * (0.85 + 0.15 * Math.sin(t * 3.0)); MDL_UPK[2].value.x = 1.1 * (0.85 + 0.15 * Math.sin(t * 3.0));
    if (held) {
      if (heldTool === 'torch') held.userData.flicker(t);
      else if (heldTool === 'bow') { held.userData.setDraw(draw * 0.46); held.userData.arrow.visible = arrowOn; }
    }
    // v5: cast glow at the hand (fades out), the gem of the strapped staff pulses and flares while casting
    let cgk = 0;
    if (cg && cgT > 0) {
      cgT -= dt;
      if (cgT <= 0) { cgT = 0; for (const s of cg.sp) s.visible = false; }
      else {
        const f = cgT / cgDur;                                   // 1 → 0
        cgk = smoothstep(0, 0.45, f) * (1 - smoothstep(0.85, 1, f) * 0.5);
        const fl = 1 + 0.12 * Math.sin(t * 31) + 0.08 * Math.sin(t * 17.3);
        cg.mats[0].opacity = 0.85 * cgk; cg.mats[1].opacity = cgk; cg.mats[2].opacity = 0.75 * cgk;
        cg.mats[2].rotation += dt * 3.2;
        const s0 = (0.45 + 0.3 * cgk) * fl, s1 = 0.22 + 0.16 * cgk * fl, s2 = 0.3 + 0.22 * (1 - f);
        cg.sp[0].scale.set(s0, s0, s0); cg.sp[1].scale.set(s1, s1, s1); cg.sp[2].scale.set(s2, s2, s2);
      }
    }
    if (staffH) staffH.setGlow(0.85 + 0.18 * Math.sin(t * 2.1) + 0.07 * Math.sin(t * 5.3) + 1.3 * cgk);
  }

  function getHandPosition(target) {
    return hand.getWorldPosition(target || new THREE.Vector3());
  }

  setEquipment(null);
  update(0, null);
  return { group, height: 1.95, setEquipment, play, update, getHandPosition, setStaff, castGlow };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Creatures
// ─────────────────────────────────────────────────────────────────────────────────────────────
// Two-segment quadruped leg pair. o = { hip:[x,y,z], knee:[y,z], footZ, r:[top,knee,ankle], mat, lowMat, foot, footMat,
//   haunch, uv, fetlock }. Left and right legs share their geometry (authored symmetric about the hip pivot).
function MDL_quadLegs(rig, name, o, front, out) {
  const x = o.hip[0], hy = o.hip[1], hz = o.hip[2], ky = o.knee[0], kz = o.knee[1], fz = o.footZ;
  const r0 = o.r[0], r1 = o.r[1], r2 = o.r[2];
  for (const side of [1, -1]) {
    const hn = name + (side > 0 ? 'L' : 'R'), kn = hn + 'k';
    const hip = rig.pivot(hn, 'body', side * x, hy, hz);
    const knee = rig.pivot(kn, hn, side * x, ky, kz);
    rig.part(hn, name + ':up', (b) => {
      b.uv(o.uv || 1).m(o.mat);
      b.limb(x, hy, hz, x, ky, kz, r0, r1, 7);
      if (o.haunch) b.sc(0.72, 1.2, 1.25).sph(o.haunch, x, hy - o.haunch * 0.2, hz, 0, 0, 0, 7, 5);
      b.sph(r1 * 1.06, x, ky, kz, 0, 0, 0, 6, 4);
    });
    rig.part(kn, name + ':lo', (b) => {
      b.uv(o.uv || 1).m(o.lowMat || o.mat);
      if (o.foot === 'hoof') {
        const hh = r2 * 2.1;
        b.limb(x, ky, kz, x, hh, fz, r1 * 0.95, r2, 7);
        if (o.fetlock) { b.m(o.fetlock); b.cone(r2 * 1.5, r2 * 3.6, x, hh + r2 * 0.9, fz - r2 * 0.5, Math.PI + 0.25, 0, 0, 6); }
        b.m(o.footMat).cyl(r2 * 1.12, r2 * 1.5, hh, x, hh / 2, fz + r2 * 0.25, 0, 0, 0, 6);
      } else if (o.foot === 'paw') {
        b.limb(x, ky, kz, x, r2 * 0.8, fz, r1 * 0.95, r2, 7);
        b.sc(1.15, 0.62, 1.55).sph(r2 * 1.25, x, r2 * 0.75, fz + r2 * 0.7, 0, 0, 0, 7, 4);
        b.m(o.footMat);
        for (let c = -1; c <= 1; c++) b.cone(r2 * 0.2, r2 * 0.75, x + c * r2 * 0.75, r2 * 0.32, fz + r2 * 2.45 - Math.abs(c) * r2 * 0.25, MDL_HPI + 0.35, 0, 0, 4);
      } else {
        b.limb(x, ky, kz, x, 0.25, fz, r1 * 0.97, r2, 9);
        b.m(o.footMat).cyl(r2 * 1.0, r2 * 1.13, 0.3, x, 0.15, fz, 0, 0, 0, 9);
        b.m('bone');
        for (let c = -1; c <= 1; c++) b.sc(1, 1, 0.6).sph(r2 * 0.24, x + c * r2 * 0.55, 0.11, fz + r2 * (1.02 - Math.abs(c) * 0.16), 0, 0, 0, 5, 4);
      }
    });
    out.push({ hip, knee, front, side, x, len: hy, offW: 0, offR: 0 });
  }
}

// Draped blanket over an elliptical back (cross-section rx × ry around height cy), from z0 to z1.
function MDL_blanket(b, mat, rx, ry, cy, z0, z1, spread, jag) {
  b.m(mat).sheet(8, 3, (u, v, out) => {
    const a = (u - 0.5) * 2 * spread, z = lerp(z0, z1, v);
    const edge = (u === 0 || u === 1) ? (((Math.round(v * 3) & 1) ? jag : 0)) : 0;
    out.set(Math.sin(a) * rx, cy + Math.cos(a) * ry - edge, z);
  }, 2, 2);
}

const MDL_SPECIES = {
  // ── Hirsch ─────────────────────────────────────────────────────────────────────────────────
  deer: {
    id: 'deer', cy: 1.0, halfW: 0.25, hz: 0.46, seat: [0, 1.42, 0],
    strideW: 1.5, strideR: 3.6, swingW: 0.42, swingR: 0.8, liftW: 0.75, liftR: 1.35, bobW: 0.018, bobR: 0.09, pitchR: 0.09,
    neckRun: 0.2, neckLie: 0.55, neckLieY: 0.25, headLie: 0.15, look: 0.35, tailRate: 2.2, tailSway: 0.35, tailRun: -0.9, tailLie: 0.2,
    breath: 2.0, attack: 'butt', atkDur: 0.6, lunge: 0.45, eatNeck: 1.15, eatHead: 0.35, rear: 0.5,
    build(rig) {
      const COAT = MDL_variant('hide', 0xf0bc8c, false, 1.1), LEG = MDL_variant('hide', 0xa07a58);
      const J = { legs: [] };
      J.torso = rig.part('body', 'torso', (b) => {
        b.m(COAT).sc(0.82, 1, 1).tube([0, 1.0, -0.76, 0.07, 0, 1.03, -0.62, 0.25, 0, 1.02, -0.4, 0.295, 0, 0.99, -0.1, 0.285, 0, 0.985, 0.2, 0.3, 0, 1.0, 0.45, 0.31, 0, 1.05, 0.62, 0.23, 0, 1.1, 0.72, 0.12], 10, 2, true);
        b.m('furWhite');
        b.sc(0.6, 1, 1).tube([0, 0.95, -0.56, 0.12, 0, 0.9, -0.3, 0.23, 0, 0.89, 0.1, 0.245, 0, 0.92, 0.42, 0.24, 0, 1.0, 0.6, 0.13], 8, 2, true);
        b.sc(0.8, 0.95, 0.5).sph(0.2, 0, 1.03, -0.7, 0, 0, 0, 7, 5);
      });
      J.neck = rig.pivot('neck', 'body', 0, 1.1, 0.58);
      rig.part('neck', 'neck', (b) => {
        b.m(COAT).sc(0.85, 1, 1).tube([0, 1.02, 0.46, 0.24, 0, 1.2, 0.66, 0.165, 0, 1.38, 0.78, 0.125, 0, 1.53, 0.85, 0.105], 8, 2, true);
        b.m('furWhite').sc(0.6, 1, 0.5).sph(0.12, 0, 1.22, 0.8, -0.5, 0, 0, 6, 4);
      });
      J.head = rig.pivot('head', 'neck', 0, 1.54, 0.85);
      rig.part('head', 'head', (b) => {
        b.m(COAT);
        b.sc(0.92, 0.95, 1.3).sph(0.115, 0, 1.575, 0.91, 0, 0, 0, 8, 6);
        b.tube([0, 1.57, 0.97, 0.088, 0, 1.525, 1.11, 0.062, 0, 1.49, 1.21, 0.046], 6, 1, true);
        for (const s of [-1, 1]) b.sc(1, 1, 0.45).cone(0.055, 0.19, s * 0.13, 1.67, 0.83, -0.35, 0, -s * 0.95, 5);
        b.m('furWhite').sc(0.8, 0.5, 1).sph(0.055, 0, 1.48, 1.12, 0, 0, 0, 5, 4);
        b.m(0x1a1512).sph(0.032, 0, 1.495, 1.235, 0, 0, 0, 5, 4);
        b.m('eye');
        for (const s of [-1, 1]) b.sph(0.023, s * 0.092, 1.6, 0.955, 0, 0, 0, 5, 4);
        b.m('bone');
        for (const s of [-1, 1]) {
          b.tube([s * 0.05, 1.65, 0.87, 0.03, s * 0.13, 1.82, 0.8, 0.026, s * 0.27, 2.0, 0.72, 0.021, s * 0.34, 2.17, 0.76, 0.008], 5, 2, true);
          b.limb(s * 0.09, 1.74, 0.83, s * 0.1, 1.9, 1.01, 0.019, 0.005, 4);
          b.limb(s * 0.21, 1.93, 0.75, s * 0.39, 2.05, 0.88, 0.018, 0.005, 4);
          b.limb(s * 0.245, 1.97, 0.73, s * 0.16, 2.14, 0.57, 0.018, 0.005, 4);
        }
      });
      J.tail = rig.pivot('tail', 'body', 0, 1.15, -0.7);
      rig.part('tail', 'tail', (b) => {
        b.m(COAT).limb(0, 1.16, -0.69, 0, 1.0, -0.8, 0.05, 0.02, 5);
        b.m('furWhite').limb(0, 1.14, -0.72, 0, 0.99, -0.82, 0.04, 0.018, 5);
      }, false);
      MDL_quadLegs(rig, 'fl', { hip: [0.13, 0.9, 0.42], knee: [0.5, 0.43], footZ: 0.42, r: [0.078, 0.043, 0.03], mat: COAT, lowMat: LEG, foot: 'hoof', footMat: Mats.color(0x15120f), haunch: 0.12 }, true, J.legs);
      MDL_quadLegs(rig, 'hl', { hip: [0.14, 0.94, -0.46], knee: [0.5, -0.6], footZ: -0.52, r: [0.095, 0.045, 0.03], mat: COAT, lowMat: LEG, foot: 'hoof', footMat: Mats.color(0x15120f), haunch: 0.15 }, false, J.legs);
      return J;
    }
  },

  // ── Wildschwein ────────────────────────────────────────────────────────────────────────────
  boar: {
    id: 'boar', cy: 0.6, halfW: 0.3, hz: 0.4, seat: [0, 1.0, -0.05],
    strideW: 0.95, strideR: 2.1, swingW: 0.45, swingR: 0.8, liftW: 0.7, liftR: 1.1, bobW: 0.012, bobR: 0.05, pitchR: 0.07,
    neckRun: 0.12, neckLie: 0.15, neckLieY: 0.2, headLie: 0.1, look: 0.25, tailRate: 5.0, tailSway: 0.5, tailRun: -1.0, tailLie: 0.3,
    breath: 2.4, attack: 'gore', atkDur: 0.6, lunge: 0.5, eatNeck: 0.35, eatHead: 0.25, rear: 0.35,
    build(rig) {
      const COAT = MDL_variant('furGrey', 0xb89472), LOW = MDL_variant('furGrey', 0x6a5444), DARK = Mats.get('furDark'), HOOF = Mats.color(0x15120f);
      const J = { legs: [] };
      J.torso = rig.part('body', 'torso', (b) => {
        b.m(COAT).sc(0.86, 1, 1).tube([0, 0.62, -0.7, 0.09, 0, 0.62, -0.54, 0.3, 0, 0.6, -0.2, 0.345, 0, 0.62, 0.1, 0.36, 0, 0.67, 0.32, 0.355, 0, 0.68, 0.52, 0.27], 10, 2, true);
        b.m(DARK);
        for (let i = 0; i < 8; i++) {
          const z = 0.5 - i * 0.135, y = 1.0 - i * 0.012 - (i > 5 ? (i - 5) * 0.04 : 0);
          b.sc(0.55, 1, 1).cone(0.075, 0.2 - i * 0.012, 0, y, z, -0.55, 0, 0, 4);
        }
      });
      J.neck = rig.pivot('neck', 'body', 0, 0.64, 0.42);
      rig.part('neck', 'neck', (b) => { b.m(COAT).sc(0.92, 0.98, 0.8).sph(0.3, 0, 0.65, 0.48, 0, 0, 0, 8, 6); });
      J.head = rig.pivot('head', 'neck', 0, 0.63, 0.58);
      rig.part('head', 'head', (b) => {
        b.m(COAT);
        b.tube([0, 0.64, 0.52, 0.255, 0, 0.56, 0.8, 0.165, 0, 0.49, 0.98, 0.098, 0, 0.46, 1.07, 0.082], 7, 2, true);
        for (const s of [-1, 1]) b.sc(1, 1, 0.4).cone(0.065, 0.14, s * 0.165, 0.86, 0.6, -0.25, 0, -s * 0.55, 5);
        b.m(DARK);
        b.sc(0.6, 1, 1).cone(0.07, 0.17, 0, 0.9, 0.62, -0.5, 0, 0, 4);
        b.sc(0.6, 1, 1).cone(0.06, 0.14, 0, 0.82, 0.74, -0.7, 0, 0, 4);
        b.sc(0.9, 0.6, 1.2).sph(0.11, 0, 0.42, 0.72, 0, 0, 0, 6, 4);
        b.m(0x4a3530).cyl(0.078, 0.084, 0.03, 0, 0.458, 1.085, MDL_HPI + 0.3, 0, 0, 7);
        b.m('eye');
        for (const s of [-1, 1]) b.sph(0.019, s * 0.135, 0.665, 0.8, 0, 0, 0, 5, 4);
        b.m('bone');
        for (const s of [-1, 1]) {
          b.tube([s * 0.07, 0.43, 0.94, 0.023, s * 0.118, 0.455, 1.0, 0.021, s * 0.135, 0.545, 1.01, 0.013, s * 0.118, 0.625, 0.975, 0.003], 5, 2, true);
          b.limb(s * 0.085, 0.5, 0.9, s * 0.125, 0.56, 0.93, 0.014, 0.004, 4);
        }
      });
      J.tail = rig.pivot('tail', 'body', 0, 0.74, -0.66);
      rig.part('tail', 'tail', (b) => {
        b.m(COAT).limb(0, 0.74, -0.66, 0, 0.52, -0.76, 0.02, 0.012, 4);
        b.m(DARK).sc(0.8, 1.4, 0.8).sph(0.03, 0, 0.49, -0.77, 0, 0, 0, 5, 4);
      }, false);
      MDL_quadLegs(rig, 'fl', { hip: [0.17, 0.46, 0.28], knee: [0.24, 0.28], footZ: 0.28, r: [0.1, 0.052, 0.04], mat: COAT, lowMat: LOW, foot: 'hoof', footMat: HOOF, haunch: 0.13 }, true, J.legs);
      MDL_quadLegs(rig, 'hl', { hip: [0.17, 0.48, -0.4], knee: [0.25, -0.48], footZ: -0.42, r: [0.11, 0.052, 0.04], mat: COAT, lowMat: LOW, foot: 'hoof', footMat: HOOF, haunch: 0.16 }, false, J.legs);
      return J;
    }
  },

  // ── Schattenwolf ───────────────────────────────────────────────────────────────────────────
  wolf: {
    id: 'wolf', cy: 0.7, halfW: 0.19, hz: 0.5, seat: [0, 0.98, -0.05],
    strideW: 1.2, strideR: 2.9, swingW: 0.5, swingR: 0.95, liftW: 0.7, liftR: 1.25, bobW: 0.012, bobR: 0.075, pitchR: 0.1,
    neckRun: 0.38, neckLie: 0.3, neckLieY: 0.25, headLie: 0.1, look: 0.4, tailRate: 1.7, tailSway: 0.3, tailRun: -0.75, tailLie: 0.3,
    breath: 2.6, attack: 'bite', atkDur: 0.55, lunge: 0.6, eatNeck: 0.75, eatHead: 0.4, rear: 0.4,
    build(rig) {
      const COAT = MDL_variant('furGrey', 0xc4c8d6, false, 1.25), GREY = MDL_variant('furWhite', 0xb9bac4), CLAW = Mats.color(0x0d0c0b);
      const J = { legs: [] };
      J.torso = rig.part('body', 'torso', (b) => {
        b.uv(1.3).m(COAT);
        b.sc(0.8, 1, 1).tube([0, 0.73, -0.72, 0.06, 0, 0.71, -0.57, 0.175, 0, 0.735, -0.3, 0.17, 0, 0.72, -0.05, 0.2, 0, 0.7, 0.2, 0.25, 0, 0.72, 0.38, 0.245, 0, 0.77, 0.5, 0.17], 10, 2, true);
        b.m(MDL_variant('furGrey', 0x74767f)).sc(0.5, 1, 1).tube([0, 0.83, -0.6, 0.06, 0, 0.84, -0.2, 0.1, 0, 0.86, 0.2, 0.13, 0, 0.9, 0.46, 0.08], 6, 2, true);
        for (let i = 0; i < 2; i++) b.sc(0.6, 1, 1).cone(0.06, 0.12, 0, 0.99 - i * 0.02, 0.36 - i * 0.14, -1.05, 0, 0, 4);
        b.m(GREY).sc(0.55, 1, 1).tube([0, 0.6, -0.1, 0.1, 0, 0.6, 0.15, 0.17, 0, 0.66, 0.42, 0.14], 8, 2, true);
      });
      J.neck = rig.pivot('neck', 'body', 0, 0.8, 0.44);
      rig.part('neck', 'neck', (b) => {
        b.uv(1.3).m(COAT).tube([0, 0.75, 0.38, 0.18, 0, 0.86, 0.58, 0.145, 0, 0.935, 0.73, 0.118], 7, 2, true);
        b.m(GREY).sc(0.7, 1, 0.6).sph(0.13, 0, 0.74, 0.52, -0.5, 0, 0, 6, 4);
        b.m(COAT);
        for (const s of [-1, 1]) b.cone(0.055, 0.16, s * 0.12, 0.8, 0.52, 2.2, 0, s * 0.5, 4);
      });
      J.head = rig.pivot('head', 'neck', 0, 0.94, 0.73);
      rig.part('head', 'head', (b) => {
        b.uv(1.3).m(COAT);
        b.sc(1.0, 0.88, 1.15).sph(0.125, 0, 0.962, 0.8, 0, 0, 0, 8, 6);
        b.tube([0, 0.95, 0.87, 0.08, 0, 0.932, 0.98, 0.06, 0, 0.922, 1.085, 0.046], 6, 1, true);
        for (const s of [-1, 1]) {
          b.sc(1, 1, 0.5).cone(0.058, 0.16, s * 0.078, 1.1, 0.745, -0.15, 0, -s * 0.22, 4);
          b.box(0.07, 0.02, 0.05, s * 0.06, 1.012, 0.868, 0.3, 0, s * 0.45);
        }
        b.m(GREY);
        for (const s of [-1, 1]) b.cone(0.05, 0.14, s * 0.105, 0.9, 0.8, 2.6, 0, s * 0.6, 4);
        b.m(0x0a0909).sph(0.028, 0, 0.935, 1.105, 0, 0, 0, 5, 4);
        b.m(Mats.basic(0xffb428));
        for (const s of [-1, 1]) b.sc(1, 0.7, 1).sph(0.021, s * 0.064, 0.988, 0.878, 0, 0, 0, 5, 4);
        b.m('bone');
        for (const s of [-1, 1]) b.cone(0.01, 0.045, s * 0.032, 0.878, 1.05, Math.PI, 0, 0, 4);
      });
      J.jaw = rig.pivot('jaw', 'head', 0, 0.905, 0.86);
      rig.part('jaw', 'jaw', (b) => {
        b.m(GREY).taper(0.09, 0.036, 0.05, 0.024, 0.21, 0, 0.888, 0.965, MDL_HPI, 0, 0);
        b.m(0x7a2424).box(0.034, 0.008, 0.13, 0, 0.902, 0.975);
        b.m('bone');
        for (const s of [-1, 1]) b.cone(0.009, 0.04, s * 0.024, 0.915, 1.05, 0, 0, 0, 4);
      }, false);
      J.tail = rig.pivot('tail', 'body', 0, 0.78, -0.7);
      rig.part('tail', 'tail', (b) => {
        b.uv(1.3).m(COAT).tube([0, 0.78, -0.68, 0.05, 0, 0.69, -0.92, 0.09, 0, 0.56, -1.13, 0.075, 0, 0.47, -1.27, 0.015], 6, 2, true);
      });
      MDL_quadLegs(rig, 'fl', { hip: [0.12, 0.64, 0.34], knee: [0.33, 0.36], footZ: 0.35, r: [0.075, 0.042, 0.036], mat: COAT, foot: 'paw', footMat: CLAW, haunch: 0.11, uv: 1.3 }, true, J.legs);
      MDL_quadLegs(rig, 'hl', { hip: [0.12, 0.67, -0.5], knee: [0.33, -0.66], footZ: -0.58, r: [0.09, 0.042, 0.036], mat: COAT, foot: 'paw', footMat: CLAW, haunch: 0.13, uv: 1.3 }, false, J.legs);
      return J;
    }
  },

  // ── Nordisches Wildpferd ───────────────────────────────────────────────────────────────────
  horse: {
    id: 'horse', cy: 1.24, halfW: 0.29, hz: 0.62, seat: [0, 1.77, 0.02],
    strideW: 1.9, strideR: 4.6, swingW: 0.4, swingR: 0.82, liftW: 0.8, liftR: 1.45, bobW: 0.02, bobR: 0.1, pitchR: 0.075,
    neckRun: 0.32, neckLie: 0.6, neckLieY: 0.22, headLie: 0.2, look: 0.3, tailRate: 1.3, tailSway: 0.22, tailRun: -0.7, tailLie: 0.25,
    breath: 1.5, attack: 'rear', atkDur: 0.9, lunge: 0.3, eatNeck: 1.25, eatHead: 0.3, rear: 0.7,
    build(rig) {
      const COAT = MDL_variant('hide', 0xe8c4a0, false, 1.0), DARK = Mats.get('furDark'), HOOF = Mats.color(0x1c1814);
      const J = { legs: [] };
      J.torso = rig.part('body', 'torso', (b) => {
        b.m(COAT);
        b.sc(0.8, 1, 1).tube([0, 1.3, -0.97, 0.1, 0, 1.31, -0.8, 0.3, 0, 1.3, -0.55, 0.36, 0, 1.25, -0.2, 0.34, 0, 1.24, 0.15, 0.35, 0, 1.27, 0.48, 0.375, 0, 1.31, 0.68, 0.3, 0, 1.36, 0.8, 0.19], 10, 2, true);
        b.sc(0.5, 0.6, 1.1).sph(0.2, 0, 1.52, 0.45, 0, 0, 0, 7, 4);
      });
      J.neck = rig.pivot('neck', 'body', 0, 1.42, 0.72);
      rig.part('neck', 'neck', (b) => {
        b.m(COAT).sc(0.72, 1, 1).tube([0, 1.27, 0.58, 0.33, 0, 1.5, 0.87, 0.235, 0, 1.72, 1.07, 0.175, 0, 1.87, 1.19, 0.145], 8, 2, true);
        b.m(DARK);
        for (let i = 0; i < 7; i++) {
          const f = i / 6;
          b.box(0.055, 0.17, 0.15, 0, lerp(1.69, 2.0, f), lerp(0.66, 1.1, f) - 0.02, -0.75, 0, 0);
        }
        b.m(MDL_variant('furWhite', 0xe8dcc0));
        for (let i = 0; i < 7; i++) {
          const f = i / 6;
          b.box(0.085, 0.1, 0.14, 0, lerp(1.63, 1.94, f), lerp(0.7, 1.14, f) - 0.02, -0.75, 0, 0);
        }
      });
      J.head = rig.pivot('head', 'neck', 0, 1.88, 1.18);
      rig.part('head', 'head', (b) => {
        b.m(COAT);
        b.tube([0, 1.91, 1.2, 0.125, 0, 1.79, 1.37, 0.118, 0, 1.63, 1.52, 0.088, 0, 1.53, 1.61, 0.074], 7, 2, true);
        b.sc(0.72, 1, 1.05).sph(0.125, 0, 1.76, 1.3, 0, 0, 0, 7, 5);
        for (const s of [-1, 1]) b.sc(1, 1, 0.5).cone(0.046, 0.15, s * 0.075, 2.04, 1.17, 0.1, 0, -s * 0.18, 5);
        b.m(DARK);
        b.sc(1, 0.92, 1).sph(0.078, 0, 1.51, 1.63, 0, 0, 0, 7, 5);
        b.box(0.07, 0.2, 0.05, 0, 1.92, 1.3, -0.95, 0, 0);
        b.m('eye');
        for (const s of [-1, 1]) b.sph(0.025, s * 0.103, 1.83, 1.34, 0, 0, 0, 5, 4);
      });
      J.tail = rig.pivot('tail', 'body', 0, 1.44, -0.92);
      rig.part('tail', 'tail', (b) => { b.m(DARK).tube([0, 1.45, -0.9, 0.06, 0, 1.33, -1.07, 0.095, 0, 0.98, -1.15, 0.09], 6, 2, true); });
      J.tail2 = rig.pivot('tail2', 'tail', 0, 0.98, -1.15);
      rig.part('tail2', 'tail2', (b) => { b.m(DARK).tube([0, 1.0, -1.15, 0.088, 0, 0.62, -1.13, 0.075, 0, 0.36, -1.07, 0.02], 6, 2, true); }, false);
      MDL_quadLegs(rig, 'fl', { hip: [0.17, 1.08, 0.5], knee: [0.57, 0.51], footZ: 0.5, r: [0.108, 0.056, 0.045], mat: COAT, lowMat: DARK, foot: 'hoof', footMat: HOOF, haunch: 0.15, fetlock: DARK }, true, J.legs);
      MDL_quadLegs(rig, 'hl', { hip: [0.18, 1.14, -0.62], knee: [0.62, -0.8], footZ: -0.72, r: [0.135, 0.06, 0.045], mat: COAT, lowMat: DARK, foot: 'hoof', footMat: HOOF, haunch: 0.19, fetlock: DARK }, false, J.legs);
      J.buildSaddle = (out) => {
        const m = rig.part('body', 'saddle', (b) => {
          MDL_blanket(b, MDL_variant('clothRed', 0xffffff, true, 1.5), 0.292, 0.362, 1.24, -0.42, 0.46, 1.25, 0.05);
          b.m('leather');
          b.sc(0.78, 0.36, 1.5).sph(0.2, 0, 1.6, 0.04, 0, 0, 0, 8, 5);
          b.sc(1.0, 1, 0.5).sph(0.085, 0, 1.69, 0.31, 0, 0, 0, 6, 4);
          b.sc(1.5, 1, 0.42).sph(0.105, 0, 1.685, -0.24, 0, 0, 0, 7, 4);
          for (const s of [-1, 1]) {
            b.box(0.02, 0.24, 0.26, s * 0.275, 1.42, 0.04, 0, 0, s * 0.2);
            b.beam(s * 0.28, 1.36, 0.1, s * 0.325, 1.02, 0.14, 0.035, 0.012);
            b.box(0.09, 0.17, 0.2, s * 0.3, 1.42, -0.33, 0, 0, s * 0.18);
            b.box(0.095, 0.05, 0.21, s * 0.31, 1.49, -0.33, 0, 0, s * 0.18);
          }
          b.m('leatherDark');
          b.sc(0.82, 1, 1).ring(0.353, 0.022, 0, 1.25, 0.2, MDL_HPI, 0, 0, 14, 4);
          b.sc(0.81, 1, 1).ring(0.352, 0.018, 0, 1.245, -0.12, MDL_HPI, 0, 0, 14, 4);
          b.m('iron');
          for (const s of [-1, 1]) {
            b.ring(0.06, 0.012, s * 0.33, 0.96, 0.145, 0, 0, MDL_HPI, 8, 4);
            b.box(0.04, 0.04, 0.02, s * 0.29, 1.3, 0.2);
          }
          b.m('bronze').sph(0.03, 0, 1.75, 0.32, 0, 0, 0, 5, 4);
        }, true);
        out.push(m);
        const h = rig.part('head', 'bridle', (b) => {
          b.m('leatherDark');
          b.ring(0.092, 0.012, 0, 1.6, 1.545, 0.95, 0, 0, 10, 4);
          b.ring(0.128, 0.012, 0, 1.84, 1.3, 0.3, 0, 0, 10, 4);
          for (const s of [-1, 1]) b.limb(s * 0.09, 1.61, 1.54, s * 0.118, 1.86, 1.27, 0.011, 0.011, 4);
          b.limb(0, 1.68, 1.59, 0, 1.94, 1.36, 0.011, 0.011, 4);
          b.m('bronze');
          for (const s of [-1, 1]) b.ring(0.025, 0.008, s * 0.095, 1.585, 1.555, 0, 0, MDL_HPI, 6, 4);
        }, false);
        out.push(h);
      };
      // v6 (§23.13): Eisen-Pferdepanzer — crinet (neck lames), chanfron (face plate), mail flank drapes, peytral + crupper
      J.buildArmor = (out) => {
        const IRON = MDL_gearMat('iron', 'plate'), MAIL = MDL_gearMat('iron', 'mail'), TRIM = MDL_gearMat('iron', 'trim'), LEA = MDL_gearMat('iron', 'leather');
        out.push(MDL_armorPart(rig, 'body', 'horse:body', (b) => {
          b.uv(2).m(MAIL);
          for (const s of [-1, 1]) {                           // mail drapes on both flanks, open over the saddle
            b.sheet(7, 3, (u, v, o) => {
              const z = lerp(-0.78, 0.72, u), a = s * lerp(0.95, 1.62, v), rz = 0.37 + 0.03 * Math.sin(u * Math.PI);
              const hem = v === 1 ? (((Math.round(u * 14) & 1) ? 0.05 : 0)) : 0;
              o.set(Math.sin(a) * rz * 0.84 + s * v * 0.05, 1.27 + Math.cos(a) * rz - v * 0.16 - hem, z);
            }, 3, 1.2);
          }
          b.uv(1).m(IRON);
          b.sc(0.9, 1, 0.55).dome(0.36, 0, 1.18, 0.72, MDL_HPI - 0.25, 0, 0, 10, 4);        // peytral over the chest
          b.sc(0.84, 0.95, 1).arc(0.375, 0.39, 0.42, Math.PI - 1.45, 2.9, 0, 1.33, -0.74, MDL_HPI, 0, 0, 8);   // crupper over the croup
          b.m(TRIM);
          b.sc(0.9, 1, 0.55).ring(0.36, 0.014, 0, 1.18, 0.72, MDL_HPI - 0.25, 0, 0, 14, 3);
          for (const s of [-1, 1]) for (let k = 0; k < 3; k++) b.sph(0.022, s * (0.12 + k * 0.08), 1.32 - k * 0.07, 0.86 - k * 0.025, 0, 0, 0, 5, 4);
          b.sph(0.05, 0, 1.24, 0.92, 0, 0, 0, 6, 4);
          b.m(LEA);
          b.sc(0.82, 1, 1).ring(0.37, 0.02, 0, 1.29, -0.52, MDL_HPI, 0, 0, 14, 3);
        }));
        out.push(MDL_armorPart(rig, 'neck', 'horse:crinet', (b) => {
          b.m(IRON);
          for (let i = 0; i < 6; i++) {                        // overlapping lames along the crest
            const f = i / 5, y = lerp(1.5, 1.93, f), z = lerp(0.7, 1.12, f);
            b.sc(1, 1, 0.75).arc(0.19 - f * 0.05, 0.2 - f * 0.05, 0.16, Math.PI - 1.2, 2.4, 0, y, z, -0.75, 0, 0, 7);
          }
          b.m(TRIM);
          for (let i = 0; i < 6; i++) { const f = i / 5; b.sph(0.018, 0, lerp(1.6, 2.02, f), lerp(0.63, 1.04, f), 0, 0, 0, 4, 3); }
        }));
        out.push(MDL_armorPart(rig, 'head', 'horse:chanfron', (b) => {
          b.m(IRON);
          b.push(0, 1.76, 1.39, -0.86, 0, 0);
          b.sc(1, 1, 0.45).cyl(0.075, 0.115, 0.42, 0, 0, 0, 0, 0, 0, 8, true, -0.9);
          b.pop();
          for (const s of [-1, 1]) {
            b.sc(1, 1, 0.6).dome(0.05, s * 0.105, 1.84, 1.34, 0, 0, s * 1.2, 7, 3);          // eye guards
            b.cone(0.035, 0.12, s * 0.075, 2.06, 1.17, 0.1, 0, -s * 0.18, 5);                // ear cups
          }
          b.m(TRIM);
          b.cone(0.03, 0.16, 0, 1.98, 1.36, -0.55, 0, 0, 5);                                  // forehead spike
          b.cyl(0.04, 0.04, 0.02, 0, 1.86, 1.33, -0.86 + MDL_HPI, 0, 0, 8);
        }));
      };
      return J;
    }
  },

  // ── Nordischer Bär ─────────────────────────────────────────────────────────────────────────
  bear: {
    id: 'bear', cy: 0.98, halfW: 0.5, hz: 0.72, seat: [0, 1.69, -0.12],
    strideW: 1.7, strideR: 3.4, swingW: 0.36, swingR: 0.7, liftW: 0.6, liftR: 1.0, bobW: 0.022, bobR: 0.1, pitchR: 0.09,
    neckRun: 0.1, neckLie: 0.2, neckLieY: 0.25, headLie: 0.1, look: 0.3, tailRate: 1.0, tailSway: 0.1, tailRun: 0, tailLie: 0,
    breath: 1.3, attack: 'swipe', atkDur: 0.9, lunge: 0.5, eatNeck: 0.5, eatHead: 0.4, rear: 0.55,
    build(rig) {
      const COAT = MDL_variant('fur', 0xe6ccb4, false, 1.25), MUZZ = MDL_variant('fur', 0xffe2c2, false, 1.6), CLAW = Mats.color(0x16120e);
      const J = { legs: [] };
      J.torso = rig.part('body', 'torso', (b) => {
        b.uv(0.85).m(COAT);
        b.sc(0.9, 1, 1).tube([0, 0.98, -1.22, 0.18, 0, 0.98, -0.98, 0.46, 0, 0.97, -0.6, 0.545, 0, 0.99, -0.2, 0.56, 0, 1.1, 0.2, 0.6, 0, 1.19, 0.5, 0.56, 0, 1.15, 0.78, 0.44], 10, 2, true);
        b.sc(0.75, 0.6, 1.1).sph(0.42, 0, 1.58, 0.38, 0, 0, 0, 8, 5);
        for (const s of [-1, 1]) {
          b.cone(0.12, 0.3, s * 0.36, 1.32, 0.55, -2.4, 0, s * 0.9, 4);
          b.cone(0.11, 0.28, s * 0.44, 0.85, -0.6, -2.6, 0, s * 1.0, 4);
        }
      });
      J.neck = rig.pivot('neck', 'body', 0, 1.1, 0.85);
      rig.part('neck', 'neck', (b) => {
        b.uv(0.85).m(COAT).tube([0, 1.13, 0.68, 0.43, 0, 1.09, 1.0, 0.34, 0, 1.06, 1.22, 0.285], 8, 2, true);
        for (const s of [-1, 1]) b.cone(0.1, 0.26, s * 0.25, 0.92, 1.0, 2.6, 0, s * 0.5, 4);
      });
      J.head = rig.pivot('head', 'neck', 0, 1.06, 1.18);
      rig.part('head', 'head', (b) => {
        b.uv(0.85).m(COAT);
        b.sc(1.08, 0.92, 1.0).sph(0.27, 0, 1.07, 1.3, 0, 0, 0, 9, 6);
        for (const s of [-1, 1]) {
          b.sc(1, 1, 0.5).sph(0.078, s * 0.2, 1.3, 1.2, 0, 0, 0, 6, 4);
          b.box(0.12, 0.03, 0.06, s * 0.11, 1.19, 1.5, 0.5, 0, s * 0.35);
        }
        b.m(MUZZ).tube([0, 1.03, 1.43, 0.155, 0, 1.0, 1.58, 0.128, 0, 0.99, 1.69, 0.108], 7, 1, true);
        b.m(0x0c0a09).sc(1.25, 0.8, 0.8).sph(0.05, 0, 1.025, 1.765, 0, 0, 0, 6, 4);
        b.m('eye');
        for (const s of [-1, 1]) b.sph(0.026, s * 0.118, 1.14, 1.515, 0, 0, 0, 5, 4);
        b.m('bone');
        for (const s of [-1, 1]) b.cone(0.02, 0.075, s * 0.06, 0.915, 1.67, Math.PI, 0, 0, 4);
      });
      J.jaw = rig.pivot('jaw', 'head', 0, 0.98, 1.4);
      rig.part('jaw', 'jaw', (b) => {
        b.uv(0.85).m(COAT).taper(0.21, 0.075, 0.13, 0.05, 0.32, 0, 0.935, 1.55, MDL_HPI, 0, 0);
        b.m(0x7a2424).box(0.08, 0.012, 0.2, 0, 0.965, 1.56);
        b.m('bone');
        for (const s of [-1, 1]) b.cone(0.018, 0.065, s * 0.05, 0.99, 1.68, 0, 0, 0, 4);
      }, false);
      J.tail = rig.pivot('tail', 'body', 0, 1.08, -1.2);
      rig.part('tail', 'tail', (b) => { b.m(COAT).sc(1, 0.9, 0.9).sph(0.095, 0, 1.06, -1.22, 0, 0, 0, 6, 4); }, false);
      MDL_quadLegs(rig, 'fl', { hip: [0.34, 0.9, 0.5], knee: [0.45, 0.53], footZ: 0.5, r: [0.23, 0.165, 0.14], mat: COAT, foot: 'paw', footMat: CLAW, haunch: 0.3, uv: 0.85 }, true, J.legs);
      MDL_quadLegs(rig, 'hl', { hip: [0.34, 0.9, -0.72], knee: [0.43, -0.83], footZ: -0.7, r: [0.26, 0.165, 0.14], mat: COAT, foot: 'paw', footMat: CLAW, haunch: 0.33, uv: 0.85 }, false, J.legs);
      J.buildSaddle = (out) => {
        const m = rig.part('body', 'saddle', (b) => {
          MDL_blanket(b, MDL_variant('hide', null, true), 0.525, 0.55, 0.98, -0.62, 0.3, 1.2, 0.1);
          b.m('furWhite');
          for (let i = -3; i <= 3; i++) {
            const a = i * 0.36;
            b.sc(1.2, 0.8, 1).sph(0.085, Math.sin(a) * 0.54, 0.98 + Math.cos(a) * 0.565, 0.31, 0, 0, 0, 5, 4);
            b.sc(1.2, 0.8, 1).sph(0.085, Math.sin(a) * 0.54, 0.98 + Math.cos(a) * 0.565, -0.63, 0, 0, 0, 5, 4);
          }
          b.m('leather');
          b.sc(1.05, 0.34, 1.5).sph(0.24, 0, 1.52, -0.14, 0, 0, 0, 8, 5);
          b.sc(1.6, 1.1, 0.45).sph(0.12, 0, 1.6, -0.47, 0, 0, 0, 7, 4);
          b.taper(0.1, 0.1, 0.07, 0.07, 0.17, 0, 1.63, 0.19, 0.2, 0, 0);
          for (const s of [-1, 1]) {
            b.box(0.13, 0.22, 0.26, s * 0.56, 1.02, -0.5, 0, 0, s * 0.12);
            b.box(0.135, 0.07, 0.27, s * 0.565, 1.11, -0.5, 0, 0, s * 0.12);
          }
          b.m('leatherDark');
          b.sc(0.9, 0.96, 1).ring(0.585, 0.04, 0, 0.96, 0.16, MDL_HPI, 0, 0, 14, 4);
          b.sc(0.92, 0.96, 1).ring(0.585, 0.035, 0, 0.96, -0.36, MDL_HPI, 0, 0, 14, 4);
          b.m('bone');
          b.cone(0.035, 0.13, 0, 1.76, 0.2, 0.2, 0, 0, 5);
          for (const s of [-1, 1]) b.limb(s * 0.5, 1.2, 0.2, s * 0.56, 1.02, 0.24, 0.02, 0.008, 4);
          b.m('bronze');
          for (const s of [-1, 1]) {
            b.ring(0.05, 0.014, s * 0.5, 1.22, 0.18, MDL_HPI, 0, 0, 7, 4);
            b.sph(0.022, s * 0.63, 1.03, -0.5, 0, 0, 0, 5, 4);
          }
        }, true);
        out.push(m);
        const h = rig.part('head', 'bridle', (b) => {
          b.m('leatherDark');
          b.ring(0.14, 0.018, 0, 1.01, 1.52, MDL_HPI + 0.1, 0, 0, 10, 4);
          b.sc(1.08, 1, 1).ring(0.275, 0.02, 0, 1.08, 1.3, MDL_HPI - 0.25, 0, 0, 10, 4);
          for (const s of [-1, 1]) b.limb(s * 0.14, 1.02, 1.52, s * 0.285, 1.1, 1.28, 0.016, 0.016, 4);
          b.m('bronze');
          for (const s of [-1, 1]) b.ring(0.035, 0.01, s * 0.15, 1.0, 1.53, 0, 0, MDL_HPI, 6, 4);
        }, false);
        out.push(h);
      };
      // v6 (§23.13): Runen-Bärenrüstung — dark mithril plates with glowing runes (shoulders, chest, haunches, brow)
      J.buildArmor = (out) => {
        const PL = MDL_gearMat('rune', 'plate'), RUNE = MDL_gearMat('rune', 'rune'), LEA = MDL_gearMat('rune', 'leather');
        out.push(MDL_armorPart(rig, 'body', 'bear:plates', (b) => {
          b.m(PL);
          for (const s of [-1, 1]) {
            b.sc(1.1, 0.75, 1.2).dome(0.3, s * 0.42, 1.36, 0.5, 0, 0, s * 0.85, 9, 4);          // pauldrons
            b.sc(1.0, 0.7, 1.1).dome(0.24, s * 0.5, 1.15, 0.52, 0, 0, s * 1.3, 8, 3);
            b.sc(1.05, 0.8, 1.25).dome(0.33, s * 0.4, 1.28, -0.86, 0, 0, s * 0.95, 9, 4);        // haunch plates
          }
          b.sc(0.8, 0.5, 1.05).dome(0.42, 0, 1.72, 0.42, 0, 0, 0, 10, 4);                      // hump plate
          b.sc(1.0, 1, 0.5).dome(0.36, 0, 1.0, 0.86, MDL_HPI - 0.2, 0, 0, 10, 4);             // chest plate
          b.m(RUNE);
          for (const s of [-1, 1]) {
            MDL_elemRune(b, 4, s * 0.62, 1.36, 0.5, s * MDL_HPI, 0.55, 0.2);
            MDL_elemRune(b, 7, s * 0.66, 1.3, -0.86, s * MDL_HPI, 0.45, 0.22);
          }
          MDL_elemRune(b, 1, 0, 1.04, 1.04, 0, -0.2, 0.22);
          b.sc(0.8, 0.5, 1.05).ring(0.425, 0.012, 0, 1.73, 0.42, 0, 0, 0, 14, 3);
          b.m(LEA);
          b.sc(0.9, 0.96, 1).ring(0.6, 0.03, 0, 1.0, 0.62, MDL_HPI, 0, 0, 14, 3);
          b.sc(0.92, 0.96, 1).ring(0.6, 0.03, 0, 0.97, -0.85, MDL_HPI, 0, 0, 14, 3);
        }));
        out.push(MDL_armorPart(rig, 'head', 'bear:brow', (b) => {
          b.m(PL);
          b.sc(1.15, 0.6, 1).dome(0.21, 0, 1.24, 1.36, -0.5, 0, 0, 9, 3);
          b.m(RUNE);
          MDL_elemRune(b, 5, 0, 1.34, 1.52, 0, -0.9, 0.12);
        }));
      };
      return J;
    }
  },

  // ── Wollmammut ─────────────────────────────────────────────────────────────────────────────
  mammoth: {
    id: 'mammoth', cy: 3.15, halfW: 1.2, hz: 1.6, seat: [0, 5.12, 0.42],
    strideW: 4.2, strideR: 6.4, swingW: 0.3, swingR: 0.48, liftW: 0.5, liftR: 0.8, bobW: 0.05, bobR: 0.12, pitchR: 0.03,
    neckRun: 0.05, neckLie: 0.12, neckLieY: 0.12, headLie: 0.05, look: 0.18, tailRate: 1.1, tailSway: 0.3, tailRun: -0.3, tailLie: 0.1,
    breath: 0.9, attack: 'tusk', atkDur: 1.1, lunge: 0.7, eatNeck: 0.06, eatHead: 0.04, rear: 0.4,
    trunkRest: [0.06, 0.03, 0, -0.04, -0.12, -0.22, -0.32],
    trunkEat: [0.18, 0.32, 0.46, 0.56, 0.6, 0.55, 0.4],
    build(rig) {
      const COAT = MDL_variant('fur', 0xe8d4c2), COAT_DS = MDL_variant('fur', 0xe8d4c2, true), SHAG = MDL_variant('fur', 0x9c8a7c, true);
      const SKIN = Mats.color(0x4c4038), DARK = MDL_variant('fur', 0xa89684);
      const J = { legs: [], trunk: [], ears: [] };
      J.torso = rig.part('body', 'torso', (b) => {
        b.uv(0.55).m(COAT);
        b.sc(0.94, 1, 1).tube([0, 2.85, -2.9, 0.35, 0, 2.95, -2.5, 0.95, 0, 3.05, -1.8, 1.15, 0, 3.15, -0.9, 1.22, 0, 3.25, 0, 1.25, 0, 3.4, 0.8, 1.2, 0, 3.5, 1.5, 1.05, 0, 3.55, 2.05, 0.8], 12, 2, true);
        b.sc(0.72, 0.62, 1.15).sph(0.85, 0, 4.25, 0.95, 0, 0, 0, 9, 6);
        // shaggy double skirt hanging to the knees
        b.m(COAT_DS).sheet(26, 1, (u, v, out) => {
          const a = u * MDL_TAU, jag = (Math.round(u * 26) & 1) ? 0.3 : 0;
          const rx = lerp(1.1, 1.3, v), rz = lerp(2.25, 2.55, v);
          out.set(Math.sin(a) * rx, lerp(3.7, 2.45 + jag, v), -0.25 + Math.cos(a) * rz);
        }, 9, 1.6);
        b.m(SHAG).sheet(26, 1, (u, v, out) => {
          const a = (u + 0.5 / 26) * MDL_TAU, jag = (Math.round(u * 26) & 1) ? 0 : 0.42;
          const rx = lerp(1.22, 1.12, v), rz = lerp(2.45, 2.3, v);
          out.set(Math.sin(a) * rx, lerp(2.95, 1.35 + jag, v), -0.25 + Math.cos(a) * rz);
        }, 9, 2);
      });
      J.neck = rig.pivot('neck', 'body', 0, 3.6, 1.8);
      J.head = rig.pivot('head', 'neck', 0, 3.75, 2.1);
      rig.part('head', 'head', (b) => {
        b.uv(0.55).m(COAT);
        b.sc(0.9, 1.12, 0.95).sph(0.78, 0, 4.05, 2.5, 0, 0, 0, 10, 7);
        b.sc(0.82, 0.75, 0.82).sph(0.5, 0, 4.66, 2.44, 0, 0, 0, 8, 6);
        b.sc(0.86, 1.0, 0.9).sph(0.62, 0, 3.5, 2.66, 0, 0, 0, 9, 6);
        b.tube([0, 3.8, 2.98, 0.43, 0, 3.48, 3.1, 0.39, 0, 3.2, 3.05, 0.35], 8, 2, true);
        for (const s of [-1, 1]) {
          b.limb(s * 0.36, 3.5, 2.78, s * 0.41, 3.02, 3.0, 0.23, 0.2, 7);
          b.cone(0.16, 0.42, s * 0.45, 3.4, 2.55, Math.PI, 0, s * 0.35, 4);
          b.box(0.22, 0.06, 0.1, s * 0.5, 4.06, 3.02, 0.4, s * 0.5, s * 0.3);
        }
        b.sc(0.8, 0.8, 0.8).sph(0.5, 0, 4.82, 2.3, 0, 0, 0, 8, 5);
        b.cone(0.2, 0.55, 0, 3.0, 2.5, Math.PI + 0.3, 0, 0, 5);
        b.m('eye');
        for (const s of [-1, 1]) b.sph(0.065, s * 0.56, 3.94, 2.96, 0, 0, 0, 6, 4);
        b.uv(0.45).m('bone');
        for (const s of [-1, 1]) {
          b.tube([s * 0.4, 3.12, 2.94, 0.165, s * 0.52, 2.45, 3.4, 0.165, s * 0.8, 1.75, 4.2, 0.148, s * 1.02, 1.5, 5.1, 0.122, s * 0.92, 1.85, 5.85, 0.088, s * 0.56, 2.5, 6.2, 0.048, s * 0.3, 2.98, 6.12, 0.01], 7, 3, true);
        }
      });
      for (const s of [-1, 1]) {
        const en = s > 0 ? 'earL' : 'earR';
        const ear = rig.pivot(en, 'head', s * 0.66, 4.02, 2.3);
        rig.part(en, en, (b) => {
          b.uv(0.55).m(COAT).sc(0.22, 1, 0.85).sph(0.34, s * 0.76, 3.9, 2.2, 0, s * 0.25, s * 0.15, 7, 5);
          b.cone(0.1, 0.3, s * 0.78, 3.55, 2.18, Math.PI, 0, 0, 4);
        }, false);
        J.ears.push(ear);
      }
      let prev = 'head';
      for (let k = 0; k < 7; k++) {
        const name = 'trunk' + k;
        const y0 = 3.2 - 0.42 * k, z0 = 3.05 + 0.05 * k, y1 = y0 - 0.42, z1 = z0 + 0.05;
        const r0 = 0.345 - 0.036 * k, r1 = r0 - 0.036;
        const seg = rig.pivot(name, prev, 0, y0, z0);
        rig.part(name, name, (b) => {
          b.uv(0.7).m(k < 3 ? COAT : (k < 5 ? DARK : SKIN));
          b.limb(0, y0, z0, 0, y1, z1, r0, r1, 8);
          b.sph(r0 * 1.02, 0, y0, z0, 0, 0, 0, 8, 5);
          if (k === 6) { b.sph(r1 * 1.05, 0, y1, z1, 0, 0, 0, 6, 4); b.cone(r1 * 0.6, 0.12, 0, y1 - 0.05, z1 + 0.07, 2.2, 0, 0, 5); }
        }, k < 4);
        J.trunk.push(seg);
        prev = name;
      }
      J.tail = rig.pivot('tail', 'body', 0, 3.35, -2.82);
      rig.part('tail', 'tail', (b) => {
        b.m(COAT).limb(0, 3.35, -2.8, 0, 2.35, -3.02, 0.1, 0.045, 5);
        b.m(SHAG).cone(0.14, 0.6, 0, 2.1, -3.05, Math.PI, 0, 0, 5);
      }, false);
      MDL_quadLegs(rig, 'fl', { hip: [0.72, 2.6, 1.05], knee: [1.3, 1.08], footZ: 1.05, r: [0.48, 0.37, 0.38], mat: COAT, lowMat: DARK, foot: 'pad', footMat: SKIN, haunch: 0.6, uv: 0.6 }, true, J.legs);
      MDL_quadLegs(rig, 'hl', { hip: [0.72, 2.5, -1.6], knee: [1.25, -1.68], footZ: -1.6, r: [0.52, 0.37, 0.38], mat: COAT, lowMat: DARK, foot: 'pad', footMat: SKIN, haunch: 0.66, uv: 0.6 }, false, J.legs);
      J.buildSaddle = (out, banners) => {
        const RED = MDL_variant('clothRed', 0xffffff, true, 1.6);
        const m = rig.part('body', 'saddle', (b) => {
          // blanket with gold hem, girth ropes
          b.uv(0.6);
          MDL_blanket(b, RED, 1.25, 1.25, 3.15, -1.75, 0.35, 1.38, 0.22);
          b.m('gold');
          for (const s of [-1, 1]) b.beam(s * 1.228, 3.385, -1.75, s * 1.228, 3.385, 0.35, 0.05, 0.09);
          b.uv(1).m('rope');
          b.sc(0.925, 0.94, 1).ring(1.335, 0.055, 0, 3.15, 0.18, MDL_HPI, 0, 0, 18, 5);
          b.sc(0.925, 0.94, 1).ring(1.335, 0.055, 0, 3.15, -1.45, MDL_HPI, 0, 0, 18, 5);
          // war platform
          b.m('plank').box(2.3, 0.1, 2.5, 0, 4.52, -0.6);
          b.m('woodDark');
          b.box(2.4, 0.14, 0.16, 0, 4.42, 0.5);
          b.box(2.4, 0.14, 0.16, 0, 4.42, -1.7);
          b.box(0.16, 0.16, 2.6, 1.12, 4.44, -0.6);
          b.box(0.16, 0.16, 2.6, -1.12, 4.44, -0.6);
          for (const s of [-1, 1]) {
            b.limb(s * 1.12, 4.4, 0.5, s * 1.2, 3.55, 0.3, 0.07, 0.06, 5);
            b.limb(s * 1.12, 4.4, -1.7, s * 1.2, 3.5, -1.5, 0.07, 0.06, 5);
            for (const z of [0.55, -0.6, -1.75]) b.limb(s * 1.1, 4.55, z, s * 1.1, z === 0.55 ? 5.0 : 5.25, z, 0.055, 0.045, 5);
            b.limb(s * 1.1, 4.97, 0.55, s * 1.1, 5.2, -0.6, 0.04, 0.04, 5);
            b.limb(s * 1.1, 5.2, -0.6, s * 1.1, 5.2, -1.75, 0.04, 0.04, 5);
            b.limb(s * 1.1, 4.88, -0.6, s * 1.1, 4.88, -1.75, 0.03, 0.03, 5);
            b.limb(s * 1.1, 4.55, -1.75, s * 1.1, 7.3, -1.75, 0.05, 0.035, 5);        // banner pole
            b.limb(s * 1.1 - 0.34, 7.18, -1.75, s * 1.1 + 0.34, 7.18, -1.75, 0.025, 0.025, 4);
          }
          b.limb(-1.1, 5.2, -1.75, 1.1, 5.2, -1.75, 0.04, 0.04, 5);
          b.limb(-1.1, 4.88, -1.75, 1.1, 4.88, -1.75, 0.03, 0.03, 5);
          // rider's seat with back rest
          b.m('wood').box(0.7, 0.42, 0.5, 0, 4.78, 0.36);
          b.box(0.74, 0.5, 0.07, 0, 5.2, 0.09, -0.12, 0, 0);
          b.m('furGrey').sc(1, 0.3, 0.75).sph(0.37, 0, 5.0, 0.36, 0, 0, 0, 7, 4);
          b.sc(1, 0.5, 0.3).sph(0.38, 0, 5.46, 0.06, 0, 0, 0, 7, 4);
          // cargo: chest + rolled hides
          b.m('woodDark').box(0.7, 0.4, 0.45, 0.45, 4.77, -1.25);
          b.m('iron').box(0.72, 0.05, 0.47, 0.45, 4.9, -1.25);
          b.box(0.08, 0.1, 0.03, 0.45, 4.82, -1.02);
          b.m('hide').cyl(0.16, 0.16, 0.8, -0.5, 4.73, -1.3, 0, 0.3, MDL_HPI, 7);
          b.cyl(0.14, 0.14, 0.75, -0.45, 4.98, -1.27, 0, 0.2, MDL_HPI, 7);
          b.m('rope');
          for (const s of [-1, 1]) {
            b.ring(0.075, 0.02, s * 1.1, 4.6, 0.55, 0, 0, 0, 7, 4);
            b.ring(0.075, 0.02, s * 1.1, 4.6, -1.75, 0, 0, 0, 7, 4);
            b.ring(0.05, 0.015, s * 1.1, 7.18, -1.75, 0, 0, 0, 6, 4);
          }
          b.m('bone');
          for (const s of [-1, 1]) b.sc(0.8, 1, 0.9).sph(0.09, s * 1.1, 7.36, -1.75, 0, 0, 0, 5, 4);
          for (const s of [-1, 1]) {
            b.push(s * 1.17, 4.9, -1.18, 0, s * MDL_HPI, 0);
            MDL_shieldParts(b, s > 0 ? 0 : 1, 0.4);
            b.pop();
            b.push(s * 1.17, 4.88, -0.1, 0, s * MDL_HPI, 0);
            MDL_shieldParts(b, s > 0 ? 2 : 0, 0.4);
            b.pop();
          }
        }, true);
        out.push(m);
        for (const s of [1, -1]) {                 // + side first: the shared banner geometry is authored at x = +1.1
          const bn = s > 0 ? 'bannerL' : 'bannerR';
          const piv = rig.pivot(bn, 'body', s * 1.1, 7.18, -1.75);
          rig.part(bn, 'banner', (b) => {
            b.m(RED).sheet(3, 4, (u, v, out2) => {
              const tail = v === 1 ? Math.abs(u - 0.5) * 0.5 - 0.1 : 0;
              out2.set(1.1 + (u - 0.5) * 0.62, 7.18 - v * 1.0 - tail, -1.75 - Math.sin(v * 2.4) * 0.05);
            }, 1, 1.5);
            b.m('gold');
            b.cyl(0.13, 0.13, 0.012, 1.1, 6.82, -1.79, MDL_HPI, 0, 0, 8);
            b.cyl(0.13, 0.13, 0.012, 1.1, 6.82, -1.72, MDL_HPI, 0, 0, 8);
          }, true);
          out.push(piv);
          banners.push(piv);
        }
        const h = rig.part('head', 'harness', (b) => {
          b.m('bronze');
          b.sc(0.7, 1.0, 0.3).sph(0.34, 0, 4.42, 3.12, -0.35, 0, 0, 7, 5);
          b.sph(0.1, 0, 4.42, 3.25, 0, 0, 0, 6, 4);
          for (const s of [-1, 1]) {
            b.ring(0.168, 0.035, s * 0.63, 2.1, 3.8, 0.75, 0, s * 0.3, 9, 4);
            b.ring(0.125, 0.03, s * 1.0, 1.62, 5.4, 1.75, 0, 0, 9, 4);
          }
          b.m('leatherDark');
          b.sc(0.92, 1, 1).ring(0.8, 0.04, 0, 4.25, 2.55, 0.5, 0, 0, 14, 4);
          b.m(RED);
          for (const s of [-1, 1]) b.cone(0.07, 0.4, s * 0.3, 4.2, 3.14, Math.PI, 0, 0, 5);
        }, false);
        out.push(h);
      };
      // v6 (§23.13): Mammut-Kriegspanzer — steel shoulder + forehead plates, mail curtains on the flanks, tusk caps
      J.buildArmor = (out) => {
        const ST = MDL_gearMat('steel', 'plate'), MAIL = MDL_gearMat('steel', 'mail'), TRIM = MDL_gearMat('steel', 'trim'), LEA = MDL_gearMat('steel', 'leather');
        out.push(MDL_armorPart(rig, 'body', 'mammoth:barding', (b) => {
          b.uv(0.8).m(MAIL);
          for (const s of [-1, 1]) {
            b.sheet(9, 2, (u, v, o) => {
              const z = lerp(-2.1, 1.25, u), hem = v === 1 ? (((Math.round(u * 18) & 1) ? 0.14 : 0)) : 0;
              o.set(s * (1.36 + 0.06 * Math.sin(u * Math.PI) + v * 0.08), lerp(3.55, 2.05, v) - hem, z);
            }, 5, 1.2);
          }
          b.uv(0.7).m(ST);
          for (const s of [-1, 1]) {
            b.sc(0.55, 1, 1.1).dome(0.9, s * 1.0, 3.85, 1.05, 0, 0, s * 0.75, 10, 4);             // shoulder plates
            b.sc(0.5, 0.95, 1.0).dome(0.75, s * 1.08, 3.55, 1.35, 0, 0, s * 1.05, 9, 3);
          }
          b.m(TRIM);
          for (const s of [-1, 1]) {
            b.beam(s * 1.39, 3.56, -2.1, s * 1.39, 3.56, 1.25, 0.08, 0.06);
            for (let k = 0; k < 5; k++) b.cone(0.07, 0.24, s * (1.1 + k * 0.05), 4.35 - k * 0.12, 0.7 + k * 0.17, -0.2, 0, -s * 0.9, 5);
          }
          b.m(LEA);
          b.sc(0.95, 0.94, 1).ring(1.36, 0.05, 0, 3.15, 1.2, MDL_HPI, 0, 0, 18, 3);
        }));
        out.push(MDL_armorPart(rig, 'head', 'mammoth:head', (b) => {
          b.uv(0.7).m(ST);
          b.sc(0.95, 1.15, 0.45).dome(0.62, 0, 4.2, 2.98, -0.55, 0, 0, 10, 4);                  // forehead plate
          b.sc(0.8, 1, 0.5).cyl(0.26, 0.34, 0.6, 0, 3.45, 3.12, 0.15, 0, 0, 8, true, 0);       // trunk root guard
          b.m(TRIM);
          b.cone(0.09, 0.42, 0, 4.72, 3.0, -0.45, 0, 0, 6);                                    // crest spike
          for (const s of [-1, 1]) {
            b.ring(0.19, 0.04, s * 0.53, 2.45, 3.4, 0.75, 0, s * 0.3, 10, 4);
            b.ring(0.17, 0.04, s * 0.85, 1.7, 4.4, 1.5, 0, s * 0.1, 10, 4);
            // tusk caps over the last segment + a steel point
            b.limb(s * 0.92, 1.85, 5.85, s * 0.56, 2.5, 6.2, 0.11, 0.07, 7);
            b.limb(s * 0.56, 2.5, 6.2, s * 0.25, 3.05, 6.12, 0.07, 0.006, 6);
          }
          b.m(LEA);
          b.sc(0.92, 1, 1).ring(0.82, 0.045, 0, 4.22, 2.56, 0.5, 0, 0, 14, 3);
        }));
      };
      return J;
    }
  }
};

// ── v6: beasts of src/32-beasts.js (orchestrator amendment to §23.13) ─────────────────────────
// MDL_BEASTS (declared by 32-beasts.js, resolved lazily at call time) maps a species to either a descriptor shaped like an
// MDL_SPECIES entry (runs through MDL_makeCreature) or a full factory function (species) → creature handle (troll).
const MDL_BEAST_ERR = {};                        // species → message of a builder that threw (fallback: deer); see notes
function MDL_beastEntry(species) {
  if (typeof species !== 'string' || !species) return null;
  if (typeof MDL_BEASTS === 'undefined' || !MDL_BEASTS || typeof MDL_BEASTS !== 'object') return null;
  return Object.prototype.hasOwnProperty.call(MDL_BEASTS, species) ? MDL_BEASTS[species] : null;
}

// Fills the parts of the handle contract a factory may have left out (never throws later in 50-creatures).
function MDL_fixHandle(h, species) {
  if (!h.group.userData.mdlSpecies) h.group.userData.mdlSpecies = species;
  if (!h.species) h.species = species;
  const def = (typeof CREATURE_DEFS !== 'undefined' && CREATURE_DEFS[species]) || MDL_NOSTATE;
  if (!(h.radius > 0)) h.radius = def.radius > 0 ? def.radius : 0.8;
  if (!(h.height > 0)) h.height = def.height > 0 ? def.height : 2;
  if (!h.seat || !h.seat.isObject3D) { h.seat = new THREE.Object3D(); h.seat.name = 'seat'; h.seat.position.y = h.height * 0.6; h.group.add(h.seat); }
  for (const k of ['setSaddle', 'setArmor', 'play', 'update']) if (typeof h[k] !== 'function') h[k] = MDL_NOOP;
  return h;
}

function MDL_makeCreature(species) {
  let S = MDL_SPECIES[species] || null;
  if (!S) {
    const B = MDL_beastEntry(species);
    if (typeof B === 'function') {
      try {
        const h = B(species);
        if (h && h.group && h.group.isObject3D) return MDL_fixHandle(h, species);
        MDL_BEAST_ERR[species] = 'factory returned no handle';
      } catch (e) { MDL_BEAST_ERR[species] = String(e && e.message || e); }
    } else if (B && typeof B === 'object' && typeof B.build === 'function') S = B;
  }
  if (S && !MDL_SPECIES[species]) {
    try { return MDL_creatureFrom(S, species); } catch (e) { MDL_BEAST_ERR[species] = String(e && e.message || e); }
  }
  return MDL_creatureFrom(S && MDL_SPECIES[species] ? S : MDL_SPECIES.deer, null);
}

// Rider leg pose for a species ([abduct, thigh, knee, kneeZ]); the beast descriptor's `ride` wins over the defaults.
function MDL_ridePose(riding) {
  const B = MDL_SPECIES[riding] ? null : MDL_beastEntry(riding);
  if (B && Array.isArray(B.ride) && B.ride.length >= 4) return B.ride;
  return MDL_RIDE[riding] || MDL_RIDE.horse;
}

// Armour / saddle parts of a rig with keys OUTSIDE the 'cr:' prefix (elemental / spirit looks never convert them), no shadow.
function MDL_armorPart(rig, pivot, key, build, shadow) {
  const a = rig && rig.abs[pivot], par = rig && rig.j[pivot];
  if (!a || !par) return null;
  const mesh = MDL_mesh('arm:' + key, build, !!shadow, a[0], a[1], a[2]);
  mesh.userData.mdlArmor = true;
  par.add(mesh);
  return mesh;
}
function MDL_saddlePart(rig, pivot, key, build, shadow) {
  const a = rig && rig.abs[pivot], par = rig && rig.j[pivot];
  if (!a || !par) return null;
  const mesh = MDL_mesh('sad:' + key, build, !!shadow, a[0], a[1], a[2]);
  mesh.userData.mdlSaddle = true;
  par.add(mesh);
  return mesh;
}

// Generic Nordic riding saddle (MODEL space): o = { y: seat top, z: seat centre, rx: barrel half width, ry: barrel half height
// (centre cy = y − ry), len: blanket length, cloth: hex | material, horn: 'antler' | 'bone' | null, stirrup: drop below the barrel
// side (m), fur: bool (fur roll on the cantle), metal: 'bronze' | 'iron' | 'gold', bags: bool }
function MDL_saddleBuild(b, o) {
  o = o || MDL_NOSTATE;
  const y = o.y || 1.5, z = o.z || 0, rx = o.rx || 0.3, ry = o.ry || 0.35, len = o.len || 0.9, cy = y - ry;
  const CLOTH = o.cloth && o.cloth.isMaterial ? o.cloth : MDL_variant('clothRed', typeof o.cloth === 'number' ? o.cloth : 0xffffff, true, 1.4);
  const METAL = o.metal || 'bronze';
  MDL_blanket(b, CLOTH, rx * 1.02, ry * 1.04, cy, z - len * 0.5, z + len * 0.5, 1.25, 0.05 * Math.max(0.6, rx / 0.3));
  b.m('leather');
  b.sc(rx * 2.6, 0.36 * Math.max(0.8, rx / 0.3), 1.5).sph(0.2, 0, y + 0.02, z, 0, 0, 0, 8, 5);
  b.sc(1.0, 1, 0.5).sph(0.085 * Math.max(0.8, rx / 0.3), 0, y + 0.1, z + 0.27, 0, 0, 0, 6, 4);
  b.sc(1.5, 1, 0.42).sph(0.105 * Math.max(0.8, rx / 0.3), 0, y + 0.09, z - 0.27, 0, 0, 0, 7, 4);
  for (const s of [-1, 1]) {
    b.box(0.02, 0.24, 0.26, s * (rx * 0.92), cy + ry * 0.5, z, 0, 0, s * 0.2);
    const sd = o.stirrup || 0.4;
    b.beam(s * rx * 0.95, cy + ry * 0.3, z + 0.06, s * (rx * 1.08), cy + ry * 0.3 - sd, z + 0.1, 0.035, 0.012);
    if (o.bags) { b.box(0.09, 0.17, 0.2, s * rx * 1.0, cy + ry * 0.5, z - 0.33, 0, 0, s * 0.18); b.box(0.095, 0.05, 0.21, s * rx * 1.02, cy + ry * 0.7, z - 0.33, 0, 0, s * 0.18); }
  }
  b.m('leatherDark');
  b.sc(rx / 0.36, ry / 0.36, 1).ring(0.36, 0.022, 0, cy, z + 0.16, MDL_HPI, 0, 0, 14, 4);
  b.m(METAL);
  for (const s of [-1, 1]) {
    const sd = o.stirrup || 0.4;
    b.ring(0.06, 0.012, s * (rx * 1.1), cy + ry * 0.3 - sd - 0.04, z + 0.105, 0, 0, MDL_HPI, 8, 4);
    b.box(0.04, 0.04, 0.02, s * rx * 0.97, cy + ry * 0.75, z + 0.16);
  }
  b.sph(0.03, 0, y + 0.16, z + 0.28, 0, 0, 0, 5, 4);
  if (o.horn === 'antler' || o.horn === 'bone') {
    b.m('bone');
    for (const s of [-1, 1]) b.tube([0, y + 0.1, z + 0.28, 0.022, s * 0.07, y + 0.22, z + 0.33, 0.016, s * 0.14, y + 0.27, z + 0.3, 0.006], 5, 2, true);
  }
  if (o.fur) { b.m('furGrey').sc(1.6, 0.7, 0.7).sph(0.1, 0, y + 0.1, z - 0.32, 0, 0, 0, 7, 4); }
}

// Material for a mount armour / saddle part of a gear tier (cached): kind 'plate' | 'mail' | 'trim' | 'rune' | 'leather' | 'cloth'.
function MDL_gearMat(tier, kind) {
  const key = 'gm|' + tier + '|' + kind;
  let m = MDL_VAR.get(key);
  if (m) return m;
  if (kind === 'rune' || (kind === 'trim' && tier === 'rune')) {
    m = new THREE.MeshLambertMaterial({ color: 0x0a1a2c, emissive: tier === 'legend' ? 0xffc860 : 0x4f9cff, emissiveIntensity: 1.25, flatShading: true });
    m.userData.mdlKeep = true;
  } else if (kind === 'mail') m = MDL_variant('chainmail', tier === 'rune' ? 0x7a86a8 : (tier === 'steel' ? 0xd8dee8 : null), true, tier === 'steel' ? 1.15 : 1);
  else if (kind === 'leather') m = Mats.get('leatherDark');
  else if (kind === 'cloth') m = MDL_variant('clothRed', tier === 'rune' ? 0x5a6cb0 : 0xffffff, true, 1.3);
  else if (kind === 'trim') m = tier === 'legend' || tier === 'steel' ? MDL_variant('gold', tier === 'steel' ? 0xe8d0a0 : null) : Mats.get('bronze');
  else {
    const T = { leather: ['leather', null, 1], fur: ['fur', null, 1], bronze: ['bronze', null, 1], iron: ['iron', null, 1],
      steel: ['iron', 0xcfd6e0, 1.25], rune: ['ironDark', 0x6a7690, 1.1], legend: ['iron', 0xe0e4ea, 1.2], wood: ['plank', null, 1] }[tier] || ['iron', null, 1];
    m = T[1] === null && T[2] === 1 ? Mats.get(T[0]) : MDL_variant(T[0], T[1], false, T[2]);
  }
  if (!m.name) m.name = key;
  MDL_VAR.set(key, m);
  return m;
}

function MDL_creatureFrom(S, beastKey) {
  const def = CREATURE_DEFS[S.id] || MDL_NOSTATE;
  const group = new THREE.Group();
  group.name = 'creature:' + S.id;
  const rig = new MDL_Rig('cr:' + S.id, group);
  const tilt = rig.pivot('tilt', null, 0, S.cy, 0);
  const body = rig.pivot('body', 'tilt', 0, S.cy, 0);
  const J = S.build(rig);
  group.userData.mdlSpecies = S.id;              // v4: rest positions of the pivots (model space) for elementalLook
  group.userData.mdlAbs = rig.abs;
  if (beastKey) group.userData.mdlBeast = beastKey;
  const torso = J.torso || new THREE.Object3D(), neck = J.neck || new THREE.Object3D(), head = J.head || new THREE.Object3D();
  const jaw = J.jaw || null, tail = J.tail || new THREE.Object3D(), tail2 = J.tail2 || null;
  const legs = Array.isArray(J.legs) ? J.legs : [], trunk = J.trunk || null, ears = J.ears || null;
  const nLegs = legs.length;
  const offW = [0, Math.PI, Math.PI + 0.3, 0.3], offR = [0, 0.7, 3.5, 2.9];
  for (let i = 0; i < nLegs; i++) {
    const lg = legs[i];
    lg.offW = offW[i % 4]; lg.offR = offR[i % 4];
    lg.lieUp = Math.atan2(2 * lg.x, lg.len) + 0.06;
    lg.lieLow = Math.asin(clamp((S.halfW - lg.x) / lg.len, -0.5, 0.5)) * 0.8;
  }
  const seat = new THREE.Object3D();
  seat.name = 'seat';
  seat.position.set(S.seat[0], S.seat[1] - S.cy, S.seat[2]);
  body.add(seat);

  const walk = def.walkSpeed > 0 ? def.walkSpeed : 3, run = def.runSpeed > walk ? def.runSpeed : walk * 2.5;
  const big = S.cy;                       // size scale for positional offsets
  const lieSide = Math.random() < 0.5 ? 1 : -1;
  const seed = Math.random() * 60;
  let t = 0, phase = Math.random() * 6, move = 0, runW = 0, lie = 0;
  let act = null, actT = 0, actDur = 1;
  let saddleParts = null, banners = null, saddled = false;
  let wAir = 0, wGlide = 0, wCharge = 0;
  const armorSets = {};
  let armorId = null;
  const AO = { speed: 0, move: 0, runW: 0, lie: 0, up: 1, phase: 0, air: 0, glide: 0, charge: 0, act: null, actU: 0, dead: false, down: false };
  const animate = typeof S.animate === 'function' ? S.animate : (typeof J.animate === 'function' ? J.animate : null);
  const leapK = S.leap || MDL_NOSTATE, crouchK = leapK.crouch > 0 ? leapK.crouch : 1, stretchK = leapK.stretch > 0 ? leapK.stretch : 1;

  function setSaddle(on) {
    on = !!on;
    if (on && !saddleParts && J.buildSaddle) {
      saddleParts = []; banners = [];
      J.buildSaddle(saddleParts, banners);
    }
    if (saddleParts) for (const o of saddleParts) if (o) o.visible = on;
    saddled = on && !!saddleParts;
  }

  // v6 (§23.13): mount armour, built lazily per item id, then toggled by visibility. Unknown / foreign ids → nothing shown.
  function setArmor(itemId) {
    const id = typeof itemId === 'string' && itemId ? itemId : null;
    if (id === armorId) return;
    if (armorId && armorSets[armorId]) for (const o of armorSets[armorId]) if (o) o.visible = false;
    armorId = id;
    if (!id) return;
    let list = armorSets[id];
    if (!list) {
      list = [];
      const it = typeof ITEMS !== 'undefined' && ITEMS ? ITEMS[id] : null;
      const okSpecies = !it || !it.species || it.species === S.id;
      if (okSpecies && typeof J.buildArmor === 'function') {
        try { J.buildArmor(list, id, (it && it.gearTier) || null); } catch (e) { MDL_BEAST_ERR[S.id + ':armor'] = String(e && e.message || e); }
      }
      armorSets[id] = list;
    }
    for (const o of list) if (o) o.visible = true;
  }

  function play(action, duration) {
    let d;
    switch (action) {
      case 'attack': d = S.atkDur; break;
      case 'hurt': d = 0.4; break;
      case 'stomp': d = 1.3; break;
      case 'eat': d = 2.4; break;
      case 'leap': d = 0.9; break;
      case 'charge': d = 1.0; break;
      case 'glide': d = 1.2; break;
      case 'smash': d = 1.1; break;
      default: return;
    }
    act = action;
    actT = 0;
    actDur = duration > 0.05 ? duration : d;
  }

  function update(dt, st) {
    dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0;
    st = st || MDL_NOSTATE;
    t += dt;
    const tt = t + seed;
    const speed = st.speed > 0 ? (st.speed < 40 ? st.speed : 40) : 0;
    const dead = !!st.dead, down = dead || !!st.unconscious;
    move = damp(move, down ? 0 : clamp(speed / (walk * 0.45), 0, 1), 9, dt);
    const runT = down ? 0 : (st.running ? clamp((speed - walk * 0.9) / (walk * 0.5), 0, 1) : smoothstep(walk * 1.5, Math.max(walk * 1.7, run * 0.8), speed));
    runW = damp(runW, runT, 6, dt);
    lie = damp(lie, down ? 1 : 0, down ? 3.2 : 2.4, dt);
    // v6: airborne / gliding / charging weights (state flags or the matching one-shot)
    const airT = down ? 0 : ((st.air === true || st.air > 0) ? 1 : 0);
    const gl = down ? 0 : (st.glide === true ? 1 : (st.glide > 0 ? (st.glide < 1 ? st.glide : 1) : 0));
    const ch = down ? 0 : (st.charge === true ? 1 : (st.charge > 0 ? (st.charge < 1 ? st.charge : 1) : 0));
    wAir = damp(wAir, Math.max(airT, gl), airT ? 10 : 7, dt);
    wGlide = damp(wGlide, gl, 5, dt);
    wCharge = damp(wCharge, ch, 6, dt);
    phase += dt * MDL_TAU * speed / (lerp(S.strideW, S.strideR, runW) * (1 + 0.25 * wCharge));
    if (phase > 6283.1853) phase -= 6283.1853;
    const L = MDL_ease(lie), up = 1 - L;

    // one-shot action → pose modifiers
    let aPitch = 0, aLunge = 0, aY = 0, aNeckX = 0, aHeadX = 0, aHeadY = 0, aJaw = 0, aFrontHip = 0, aFrontKnee = 0;
    let aRaise = 0, aStrike = 0, aTrunk = 0, aCurl = 0, aRoll = 0, aHindHip = 0, aHindKnee = 0, actU = 0;
    let aGlide = 0, aCharge = 0;
    if (act) {
      actT += dt;
      const u = actT / actDur;
      actU = u < 1 ? u : 1;
      if (u >= 1) act = null;
      else if (act === 'leap') {
        // crouch (0–25 %), launch + stretched flight (25–75 %), landing absorb (75–100 %)
        const c = MDL_win(u, 0, 0.2, 0.24, 0.32), f = MDL_win(u, 0.24, 0.36, 0.62, 0.78), l = MDL_win(u, 0.72, 0.8, 0.86, 1);
        aY = (-0.12 * c * crouchK - 0.07 * l) * big; aPitch = 0.1 * c * crouchK - 0.16 * f * stretchK * MDL_win(u, 0.24, 0.32, 0.45, 0.62) + 0.08 * f * MDL_win(u, 0.5, 0.65, 0.7, 0.78) + 0.05 * l;
        aFrontHip = 0.35 * c - 1.0 * f * stretchK + 0.25 * l; aFrontKnee = 0.6 * c + 0.25 * f + 0.4 * l;
        aHindHip = -0.45 * c * crouchK + 0.95 * f * stretchK - 0.2 * l; aHindKnee = -0.7 * c * crouchK - 0.15 * f - 0.35 * l;
        aNeckX = 0.25 * c - 0.3 * f + 0.15 * l; aHeadX = -0.15 * f; aJaw = 0.7 * MDL_win(u, 0.4, 0.6, 0.72, 0.82);
        aLunge = S.lunge * 0.5 * f;
      } else if (act === 'charge') {
        aCharge = MDL_win(u, 0, 0.15, 0.85, 1);
      } else if (act === 'glide') {
        aGlide = MDL_win(u, 0, 0.18, 0.8, 1);
      } else if (act === 'smash') {
        const r = MDL_win(u, 0, 0.4, 0.5, 0.58), slam = MDL_win(u, 0.52, 0.56, 0.62, 0.9);
        aPitch = -S.rear * 1.1 * r + 0.1 * slam; aFrontHip = -0.8 * r + 0.25 * slam; aFrontKnee = 1.2 * MDL_win(u, 0, 0.3, 0.42, 0.56);
        aNeckX = -0.35 * r + 0.3 * slam; aHeadX = 0.2 * slam; aY = -0.06 * big * slam; aJaw = 0.6 * r; aTrunk = r;
      } else if (act === 'attack') {
        switch (S.attack) {
          case 'bite': {
            const c = MDL_win(u, 0, 0.2, 0.25, 0.45), l = MDL_win(u, 0.22, 0.42, 0.55, 0.95);
            aY = -0.08 * big * c; aLunge = S.lunge * l - 0.12 * c; aNeckX = 0.25 * c - 0.3 * l; aHeadX = -0.2 * l;
            aJaw = 0.8 * MDL_win(u, 0.12, 0.36, 0.44, 0.5); aFrontHip = -0.5 * l; aPitch = -0.08 * l;
            break;
          }
          case 'gore': {
            const d = MDL_win(u, 0, 0.25, 0.3, 0.45), h = MDL_win(u, 0.3, 0.45, 0.6, 0.95);
            aNeckX = 0.45 * d - 0.5 * h; aHeadX = 0.3 * d - 0.4 * h; aLunge = S.lunge * MDL_win(u, 0.2, 0.45, 0.6, 1); aPitch = 0.06 * d - 0.12 * h;
            break;
          }
          case 'butt': {
            const d = MDL_win(u, 0, 0.3, 0.6, 1);
            aNeckX = 0.9 * d; aHeadX = 0.5 * d; aLunge = S.lunge * MDL_win(u, 0.25, 0.45, 0.6, 1); aPitch = 0.05 * d;
            break;
          }
          case 'rear': {
            const r = MDL_win(u, 0, 0.35, 0.5, 0.68);
            aPitch = -S.rear * r; aFrontHip = -0.95 * r + Math.sin(u * 38) * 0.28 * r; aFrontKnee = 1.3 * MDL_win(u, 0, 0.3, 0.4, 0.62);
            aLunge = S.lunge * MDL_win(u, 0.5, 0.66, 0.75, 1); aNeckX = -0.2 * r;
            break;
          }
          case 'swipe': {
            const r = MDL_win(u, 0, 0.3, 0.45, 0.78);
            aRaise = MDL_win(u, 0.04, 0.3, 0.36, 0.5); aStrike = MDL_win(u, 0.36, 0.5, 0.62, 0.92);
            aPitch = -0.34 * r; aJaw = 0.7 * r; aLunge = S.lunge * aStrike; aNeckX = -0.25 * r + 0.25 * aStrike; aHeadY = 0.2 * aRaise - 0.25 * aStrike;
            break;
          }
          default: {  // tusk sweep
            const w = MDL_win(u, 0, 0.15, 0.8, 1);
            const k = u < 0.35 ? -MDL_ease(u / 0.35) : lerp(-1, 1, MDL_ease((u - 0.35) / 0.3));
            aHeadY = k * 0.5 * w; aNeckX = (0.2 * (1 - Math.abs(k)) - 0.28 * (k > 0 ? k : 0)) * w; aTrunk = 0.65 * w;
            aLunge = S.lunge * MDL_win(u, 0.3, 0.55, 0.7, 1); aPitch = -0.05 * (k > 0 ? k : 0) * w;
          }
        }
      } else if (act === 'stomp') {
        const r = MDL_win(u, 0, 0.42, 0.5, 0.6), bounce = MDL_win(u, 0.58, 0.63, 0.68, 0.92);
        aPitch = -S.rear * r + 0.05 * bounce; aFrontHip = -0.6 * r; aFrontKnee = 1.15 * MDL_win(u, 0, 0.33, 0.44, 0.58);
        aTrunk = r; aNeckX = -0.3 * r + 0.1 * bounce; aY = -0.03 * big * bounce; aJaw = 0.5 * r;
      } else if (act === 'hurt') {
        const h = MDL_win(u, 0, 0.15, 0.25, 1);
        aLunge = -0.12 * big * h; aRoll = Math.sin(u * 25) * 0.07 * h; aNeckX = -0.25 * h; aHeadY = Math.sin(u * 20) * 0.2 * h;
        aY = -0.04 * big * h; aJaw = 0.4 * h;
      } else {  // eat
        const e = MDL_win(u, 0, 0.18, 0.82, 1), chew = Math.sin(actT * 9);
        aNeckX = S.eatNeck * e; aHeadX = S.eatHead * e + chew * 0.05 * e; aJaw = (chew > 0 ? chew : 0) * 0.3 * e;
        aCurl = e * (0.5 - 0.5 * Math.cos(actT * 2.6));
      }
    }
    if (down) { aPitch = 0; aLunge *= 0.3; aFrontHip = 0; aFrontKnee = 0; aRaise = 0; aStrike = 0; aTrunk = 0; aCurl = 0; aNeckX *= 0.3; aHindHip = 0; aHindKnee = 0; aGlide = 0; aCharge = 0; }
    // v6: charge (head low, ears back), airborne (legs tucked), glide (level body, legs trailing)
    const kCh = Math.max(wCharge, aCharge) * up, kGl = Math.max(wGlide, aGlide) * up, kAir = wAir * up;
    if (kCh > 0.001) { aNeckX += 0.45 * kCh; aHeadX += 0.3 * kCh; aPitch += 0.05 * kCh; aY -= 0.04 * big * kCh; }
    if (kAir > 0.001) {
      const tuck = kAir * (1 - kGl);
      aFrontHip += -0.55 * tuck + 0.75 * kGl; aFrontKnee += 0.95 * tuck + 0.6 * kGl;
      aHindHip += 0.55 * tuck + 0.9 * kGl; aHindKnee += -0.6 * tuck - 0.2 * kGl;
      aNeckX -= 0.12 * kAir; aPitch -= 0.04 * tuck;
    }
    const gaitK = 1 - kAir;

    // body
    const s1 = Math.sin(phase);
    const gbob = (Math.cos(2 * phase) * S.bobW * (1 - runW) + Math.sin(phase + 0.7) * S.bobR * runW) * move * gaitK;
    const gpitch = Math.cos(phase + 0.7) * S.pitchR * runW * move * gaitK;
    const pitch = (gpitch + aPitch) * up;
    const breathe = dead ? 0 : Math.sin(tt * S.breath * (down ? 0.55 : 1));
    tilt.position.y = lerp(S.cy, S.halfW, L);
    tilt.rotation.z = lieSide * L * 1.5;
    body.position.set(0, (gbob + aY) * up + (pitch < 0 ? -Math.sin(pitch) * S.hz : 0), aLunge * up);
    body.rotation.set(pitch, 0, aRoll);
    const bs = 1 + breathe * (down ? 0.022 : 0.012);
    torso.scale.set(bs, bs, 1);

    // neck, head, jaw, tail, ears
    const idle = (1 - move) * up;
    const look = (Math.sin(tt * 0.31) + Math.sin(tt * 0.53 + 1.7)) * 0.5;
    neck.rotation.set(
      ((Math.sin(2 * phase + 0.5) * 0.035 * (1 - runW) - Math.cos(phase + 0.7) * 0.06 * runW + S.neckRun * runW) * move + aNeckX) * up + S.neckLie * L + breathe * 0.008,
      look * S.look * 0.5 * idle - lieSide * S.neckLieY * L,
      0);
    head.rotation.set(
      Math.sin(tt * 0.23 + 0.6) * 0.05 * idle + aHeadX * up + S.headLie * L - gpitch * 0.5,
      look * S.look * idle + aHeadY * up,
      Math.sin(tt * 0.41) * 0.04 * idle);
    if (jaw) jaw.rotation.x = aJaw + (dead ? 0.3 * L : 0) + (runW * move * 0.12) * (0.6 + 0.4 * Math.sin(tt * 9));
    tail.rotation.set(
      S.tailRun * runW * move * up + S.tailLie * L + Math.sin(tt * S.tailRate * 0.7 + 1) * 0.05 * up,
      (Math.sin(tt * S.tailRate) * S.tailSway * (1 - 0.5 * move) + s1 * 0.12 * move) * up,
      0);
    if (tail2) tail2.rotation.set((Math.sin(tt * S.tailRate - 0.8) * 0.1 - S.tailRun * 0.6 * runW * move) * up, Math.sin(tt * S.tailRate - 0.9) * S.tailSway * 1.2 * up, 0);
    if (ears) {
      for (let i = 0; i < ears.length; i++) {
        const sgn = i === 0 ? -1 : 1, f = Math.sin(tt * 1.1 + i * 0.4);
        ears[i].rotation.y = sgn * (0.12 + f * 0.12 + (f > 0.6 ? (f - 0.6) * 0.8 : 0)) * up;
      }
    }

    // legs
    const A = lerp(S.swingW, S.swingR, runW) * move * gaitK * (1 + 0.15 * kCh), K = lerp(S.liftW, S.liftR, runW) * move * gaitK;
    for (let i = 0; i < nLegs; i++) {
      const lg = legs[i];
      const ph = phase + lerp(lg.offW, lg.offR, runW), s = Math.sin(ph), c = Math.cos(ph), lift = c > 0 ? c : 0;
      let hx = -A * s - lift * A * 0.25 - pitch;
      let kx = lg.front ? lift * K : -lift * K * 0.85;
      let hzr = 0;
      if (lg.front) {
        hx += aFrontHip; kx += aFrontKnee;
        if (lg.side < 0 && (aRaise > 0 || aStrike > 0)) { hx += -1.7 * aRaise - 0.55 * aStrike; kx += 0.7 * aRaise; hzr = -0.5 * aRaise + 0.35 * aStrike; }
      } else { hx += aHindHip; kx += aHindKnee; }
      if (L > 0.001) {
        const buckle = Math.sin(L * Math.PI);
        hx = lerp(hx, lg.front ? -0.32 : 0.28, L);
        kx = lerp(kx, lg.front ? 0.42 : -0.38, L) + buckle * (lg.front ? 0.7 : -0.6);
        hzr = lerp(hzr, -lieSide * (lg.side * lieSide > 0 ? lg.lieUp : lg.lieLow), L);
      }
      lg.hip.rotation.set(hx, 0, hzr);
      lg.knee.rotation.x = kx;
    }

    // mammoth trunk
    if (trunk) {
      const n = trunk.length;
      for (let k = 0; k < n; k++) {
        const f = k / (n - 1);
        let rx = S.trunkRest[k] + Math.sin(tt * 0.8 + k * 0.6) * 0.035 * (0.3 + f) + Math.sin(2 * phase - k * 0.5) * 0.05 * move * f;
        if (aTrunk > 0) rx = lerp(rx, -0.46 + 0.12 * f, aTrunk);
        if (aCurl > 0) rx = lerp(rx, S.trunkEat[k], aCurl);
        rx = lerp(rx, 0.05, L);
        trunk[k].rotation.set(rx, 0, Math.sin(tt * 0.6 + k * 0.7) * 0.035 * f * up - lieSide * 0.11 * L);
      }
    }
    // saddle banners
    if (saddled && banners) {
      for (let i = 0; i < banners.length; i++) {
        const bn = banners[i];
        bn.rotation.y = Math.sin(tt * 1.9 + i * 1.3) * 0.28 + Math.sin(tt * 3.7 + i) * 0.08;
        bn.rotation.x = clamp(speed * 0.045, 0, 0.5) + Math.sin(tt * 2.6 + i * 2) * 0.06;
      }
    }
    // v6: per-species hook (wings, manes, tail segments) — one reused state object, no allocation
    if (animate) {
      AO.speed = speed; AO.move = move; AO.runW = runW; AO.lie = L; AO.up = up; AO.phase = phase;
      AO.air = kAir; AO.glide = kGl; AO.charge = kCh; AO.act = act; AO.actU = actU; AO.dead = dead; AO.down = down;
      animate(J, tt, dt, AO);
    }
  }

  update(0, null);
  return {
    group, species: S.id,
    radius: def.radius > 0 ? def.radius : 0.6,
    height: def.height > 0 ? def.height : S.cy * 1.5,
    seat, setSaddle, setArmor, play, update
  };
}

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
//  KARVE — small clinker-built rowing boat. Origin at the waterline amidships, bow towards +Z.
// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

const MDL_HULL_L = 3.75;                 // half length between the stems
const MDL_BOAT_SEAT = Object.freeze([0, 0.56, -0.9]);

function MDL_hullBeam(t) { const a = Math.abs(t); return a >= 1 ? 0 : 1.08 * Math.pow(1 - Math.pow(a, 2.4), 0.75); }
function MDL_hullSheer(t) { const a = Math.abs(t); return 0.62 + 0.8 * a * a * a; }
function MDL_hullKeel(t) { const q = t * t; return -0.36 + 0.9 * q * q; }
// Half width of the hull at height y for station t (-1..1).
function MDL_hullX(t, y) {
  const k = MDL_hullKeel(t), q = clamp((y - k) / (MDL_hullSheer(t) - k), 0, 1);
  const c = 1 - Math.pow(q, 1 / 1.1);
  return MDL_hullBeam(t) * Math.pow(Math.max(0, 1 - c * c), 0.4);
}
// Cross-section point for station t at girth parameter s (0 = keel, 1 = sheer); writes x into MDL_ik[0], y into MDL_ik[1].
function MDL_hullSect(t, s) {
  const a = s * MDL_HPI, k = MDL_hullKeel(t);
  MDL_ik[0] = MDL_hullBeam(t) * Math.pow(Math.sin(a), 0.8);
  MDL_ik[1] = k + (MDL_hullSheer(t) - k) * Math.pow(1 - Math.cos(a), 1.1);
}

function MDL_boatHull(b) {
  const L = MDL_HULL_L;
  const PLANK = MDL_variant('plank', 0xc9a476, true, 1.5), PAINT = MDL_variant('plank', 0x9c2f24, true, 2.2);
  const DECK = MDL_variant('plank', 0xa98e6c, true, 1.2);
  // clinker strakes
  const NS = 6;
  for (const side of [-1, 1]) {
    for (let k = 0; k < NS; k++) {
      b.uv(1).m(k === NS - 1 ? PAINT : PLANK).sheet(1, 22, (u, v, out) => {
        const t = (v * 2 - 1) * 0.999;
        MDL_hullSect(t, (k + u) / NS);
        let x = MDL_ik[0], y = MDL_ik[1];
        if (u < 0.5 && k > 0) { const lap = Math.min(1, x * 5); x += 0.032 * lap; y -= 0.014 * lap; }
        out.set(side * x, y, t * L);
      }, 0.4, 9.5);
    }
  }
  // floor boards (hide the water plane inside the hull)
  b.m(DECK).sheet(2, 16, (u, v, out) => {
    const t = (v * 2 - 1) * 0.845;
    out.set((u * 2 - 1) * MDL_hullX(t, 0.12), 0.12, t * L);
  }, 2.4, 8);

  // keel, stems, gunwales
  const TRIM = MDL_variant('wood', 0xb0937a);
  b.m(TRIM);
  const keel = [];
  for (let i = 0; i <= 14; i++) { const t = (i / 7 - 1) * 0.985; keel.push(0, MDL_hullKeel(t) - 0.035, t * L, 0.062); }
  b.sc(0.8, 1, 1).tube(keel, 5, 1, true);
  for (const side of [-1, 1]) {
    const rail = [];
    for (let i = 0; i <= 16; i++) { const t = (i / 8 - 1) * 0.985; rail.push(side * (MDL_hullBeam(t) + 0.012), MDL_hullSheer(t) + 0.015, t * L, 0.042); }
    b.tube(rail, 5, 1, true);
  }
  // bow stem + dragon neck
  b.sc(0.75, 1, 1).tube([0, 0.34, 3.6, 0.07, 0, 0.6, 3.76, 0.09, 0, 1.42, 3.82, 0.1, 0, 2.02, 4.02, 0.1, 0, 2.52, 4.0, 0.1, 0, 2.86, 4.1, 0.115], 6, 3, true);
  // stern post + spiral curl
  const curl = [0, 0.34, -3.6, 0.07, 0, 0.6, -3.76, 0.09, 0, 1.42, -3.84, 0.1, 0, 1.95, -3.98, 0.095];
  for (let i = 0; i <= 13; i++) {
    const f = i / 13, th = f * 2.55 * Math.PI, r = lerp(0.4, 0.07, Math.pow(f, 0.8));
    curl.push(0, 2.42 + Math.sin(th) * r, -3.6 - Math.cos(th) * r, lerp(0.092, 0.03, f));
  }
  b.sc(0.75, 1, 1).tube(curl, 6, 2, true);
  // crest plates down the dragon's neck and the stern post
  for (let i = 0; i < 5; i++) {
    const f = i / 4;
    b.box(0.03, 0.11, 0.13, 0, lerp(1.62, 2.72, f), lerp(3.72, 3.9, f) + Math.sin(f * 3.1) * 0.07, -0.5 + f * 0.25, 0, 0);
  }

  // ribs + thwarts
  b.m('wood');
  for (let i = -3; i <= 3; i++) {
    const t = i * 0.245 + 0.03, rib = [];
    for (let j = -4; j <= 4; j++) {
      MDL_hullSect(t, Math.abs(j) / 4);
      rib.push(Math.sign(j) * Math.max(0, MDL_ik[0] - 0.035), MDL_ik[1] + (j === 0 ? 0.05 : 0.02), t * L, 0.034);
    }
    b.tube(rib, 4, 2, true);
  }
  const seatZ = MDL_BOAT_SEAT[2];
  for (const z of [-2.35, seatZ, 1.75, 2.75]) {
    const w = MDL_hullX(z / L, 0.44) * 2 + 0.03;
    b.box(w, 0.045, z === seatZ ? 0.32 : 0.24, 0, 0.4375, z);
    b.box(0.07, 0.3, 0.07, 0, 0.27, z);
  }
  // oarlocks (tholes) beside the rowing bench
  const lockZ = seatZ + 0.4, lockX = MDL_hullBeam(lockZ / L);
  for (const s of [-1, 1]) {
    b.box(0.09, 0.07, 0.34, s * (lockX - 0.02), 0.665, lockZ);
    b.box(0.045, 0.14, 0.045, s * (lockX - 0.02), 0.74, lockZ - 0.075, 0.25, 0, 0);
    b.box(0.045, 0.14, 0.045, s * (lockX - 0.02), 0.74, lockZ + 0.075, -0.25, 0, 0);
  }
  // mast, mast fish, yard
  const mz = 0.62;
  b.box(0.3, 0.12, 0.9, 0, 0.18, mz);
  b.cyl(0.055, 0.085, 4.35, 0, 0.12 + 2.175, mz, 0, 0, 0, 6);
  b.cyl(0.03, 0.03, 0.34, 0, 4.6, mz, 0, 0, 0, 5);
  b.limb(-1.75, 3.86, mz + 0.1, 0, 3.92, mz + 0.1, 0.03, 0.045, 5);
  b.limb(0, 3.92, mz + 0.1, 1.75, 3.86, mz + 0.1, 0.045, 0.03, 5);
  // furled sail lashed under the yard
  b.m(MDL_variant('cloth', 0xe9dcc0, false, 1.55));
  b.tube([-1.55, 3.71, mz + 0.12, 0.07, -1.2, 3.72, mz + 0.13, 0.13, -0.5, 3.75, mz + 0.14, 0.145, 0.5, 3.75, mz + 0.14, 0.145, 1.2, 3.72, mz + 0.13, 0.13, 1.55, 3.71, mz + 0.12, 0.07], 7, 1, true);
  b.m(MDL_variant('clothRed', null, false, 1.3));
  for (const x of [-0.85, 0, 0.85]) b.cyl(0.15, 0.15, 0.22, x, 3.75 - Math.abs(x) * 0.025, mz + 0.14, 0, 0, MDL_HPI, 7, true);
  // rigging
  b.m('rope');
  for (const x of [-1.3, -0.43, 0.43, 1.3]) b.ring(0.15, 0.014, x, 3.77 - Math.abs(x) * 0.03, mz + 0.13, 0, 0, MDL_HPI, 8, 3);
  b.limb(0, 4.38, mz, 0, 2.3, 3.98, 0.012, 0.012, 3);
  b.limb(0, 4.38, mz, 0, 2.05, -3.96, 0.012, 0.012, 3);
  for (const s of [-1, 1]) {
    b.limb(0, 4.3, mz, s * MDL_hullBeam((mz + 0.5) / L), MDL_hullSheer((mz + 0.5) / L) + 0.03, mz + 0.5, 0.012, 0.012, 3);
    b.limb(0, 4.3, mz, s * MDL_hullBeam((mz - 0.6) / L), MDL_hullSheer((mz - 0.6) / L) + 0.03, mz - 0.6, 0.012, 0.012, 3);
    b.limb(s * 1.7, 3.87, mz + 0.1, s * MDL_hullBeam(-2.3 / L), MDL_hullSheer(-2.3 / L) + 0.03, -2.3, 0.009, 0.009, 3);
  }
  b.ring(0.19, 0.035, 0.42, 0.16, -2.75, 0, 0, 0, 9, 4);
  b.ring(0.15, 0.035, 0.42, 0.21, -2.75, 0, 0.5, 0, 9, 4);

  // dragon head
  b.push(0, 2.97, 4.14, -0.12, 0, 0);
  b.m(TRIM);
  b.sc(0.82, 0.92, 1.25).sph(0.17, 0, 0, 0.02, 0, 0, 0, 8, 6);
  b.taper(0.24, 0.2, 0.13, 0.085, 0.44, 0, 0.0, 0.33, MDL_HPI, 0, 0);
  b.taper(0.2, 0.07, 0.1, 0.04, 0.4, 0, -0.165, 0.26, MDL_HPI + 0.36, 0, 0);
  b.box(0.15, 0.05, 0.1, 0, 0.065, 0.5, 0.25, 0, 0);
  for (const s of [-1, 1]) {
    b.box(0.05, 0.05, 0.14, s * 0.1, 0.12, 0.1, -0.25, s * 0.3, 0);
    b.tube([s * 0.09, 0.1, -0.03, 0.045, s * 0.15, 0.24, -0.24, 0.036, s * 0.19, 0.3, -0.5, 0.022, s * 0.17, 0.42, -0.68, 0.006], 5, 2, true);
    b.sc(0.4, 1, 1).cone(0.07, 0.2, s * 0.15, 0.02, -0.1, -1.9, 0, s * 0.5, 4);
  }
  b.m(Mats.basic(0xffa02a));
  for (const s of [-1, 1]) b.sph(0.03, s * 0.118, 0.065, 0.12, 0, 0, 0, 5, 4);
  b.m('bone');
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) {
      b.cone(0.016, 0.07, s * (0.1 - i * 0.012), -0.065, 0.2 + i * 0.085, Math.PI, 0, 0, 4);
      if (i < 3) b.cone(0.013, 0.055, s * (0.075 - i * 0.012), -0.155 - i * 0.027, 0.22 + i * 0.08, 0.36, 0, 0, 4);
    }
  }
  b.m(0x8c1f1a).box(0.05, 0.012, 0.3, 0, -0.165, 0.24, 0.36, 0, 0);
  b.pop();
  b.m('bronze').ring(0.118, 0.022, 0, 2.6, 4.02, 0.2, 0, 0, 8, 4);
  b.ring(0.105, 0.02, 0, 1.9, -3.965, -0.25, 0, 0, 8, 4);

  // shields hung along the gunwale
  const sz = [-2.75, -1.95, 1.55, 2.35];
  for (let i = 0; i < sz.length; i++) {
    const z = sz[i], t = z / L, dz = 0.05;
    const yaw = Math.atan2(MDL_hullBeam((z + dz) / L) - MDL_hullBeam((z - dz) / L), 2 * dz);
    for (const s of [-1, 1]) {
      b.push(s * (MDL_hullBeam(t) + 0.085), MDL_hullSheer(t) - 0.2, z, 0, s * (MDL_HPI + yaw), 0, 0.86);
      MDL_shieldParts(b, (i + (s > 0 ? 0 : 1)) % 2, 0.4);
      b.pop();
    }
  }
  // cargo: barrel, chest, sacks
  b.m('wood').lathe([0.17, 0, 0.215, 0.14, 0.225, 0.28, 0.215, 0.42, 0.17, 0.56], 9, -0.38, 0.12, 2.25, 0, 0, 0);
  b.cyl(0.165, 0.165, 0.02, -0.38, 0.67, 2.25, 0, 0, 0, 9);
  b.m('iron').cyl(0.212, 0.205, 0.035, -0.38, 0.23, 2.25, 0, 0, 0, 9, true);
  b.cyl(0.205, 0.212, 0.035, -0.38, 0.57, 2.25, 0, 0, 0, 9, true);
  b.m('plank').box(0.5, 0.3, 0.34, -0.36, 0.27, -2.0, 0, 0.2, 0);
  b.m('iron').box(0.52, 0.03, 0.36, -0.36, 0.36, -2.0, 0, 0.2, 0);
  b.box(0.06, 0.08, 0.02, -0.325, 0.33, -1.83, 0, 0.2, 0);
  b.m('hide').sc(1, 0.7, 1.2).sph(0.2, 0.36, 0.25, 2.2, 0, 0.4, 0, 7, 5);
  b.sc(1, 0.7, 1.1).sph(0.17, 0.3, 0.43, 2.32, 0.2, 1.1, 0, 7, 5);
}

function MDL_boatOar(b) {
  // pivot (oarlock) at the origin; blade outboard along +X, handle inboard along -X
  b.m('wood').limb(-0.8, 0, 0, 1.7, 0, 0, 0.026, 0.03, 6);
  b.m('leather').limb(-0.8, 0, 0, -0.56, 0, 0, 0.031, 0.031, 6);
  b.limb(-0.07, 0, 0, 0.07, 0, 0, 0.036, 0.036, 6);
  b.m('wood').taper(0.05, 0.03, 0.19, 0.022, 0.3, 1.82, 0, 0, 0, 0, -MDL_HPI);
  b.box(0.36, 0.19, 0.022, 2.14, 0, 0);
  b.taper(0.19, 0.022, 0.11, 0.012, 0.08, 2.36, 0, 0, 0, 0, -MDL_HPI);
}

function MDL_boatSteer(b) {
  // steering oar: pivot at the origin on the starboard quarter, blade down into the water, tiller inboard
  b.m('wood').limb(0, 0.42, 0.05, 0, -0.55, -0.1, 0.03, 0.034, 6);
  b.limb(0, 0.36, 0.04, 0.62, 0.42, 0.1, 0.022, 0.026, 5);
  b.m('plank').box(0.035, 0.85, 0.3, 0, -0.9, -0.2, 0.17, 0, 0);
  b.taper(0.035, 0.3, 0.03, 0.14, 0.14, 0, -0.42, -0.115, 0.17, 0, 0);
  b.m('iron').ring(0.045, 0.012, 0, 0, 0, 0, 0, 0, 6, 3);
}

function MDL_makeBoat() {
  const group = new THREE.Group();
  group.name = 'karve';
  const inner = new THREE.Group();
  group.add(inner);
  inner.add(MDL_mesh('boat:hull', MDL_boatHull, true));

  const seat = new THREE.Object3D();
  seat.name = 'seat';
  seat.position.set(MDL_BOAT_SEAT[0], MDL_BOAT_SEAT[1], MDL_BOAT_SEAT[2]);
  inner.add(seat);

  const lockZ = MDL_BOAT_SEAT[2] + 0.4, lockX = 1.04, lockY = MDL_BOAT_SEAT[1] + 0.16;
  const oarL = new THREE.Group(), oarR = new THREE.Group();
  oarL.rotation.order = 'YZX'; oarR.rotation.order = 'YZX';
  oarL.position.set(lockX, lockY, lockZ);
  oarR.position.set(-lockX, lockY, lockZ);
  oarL.add(MDL_mesh('boat:oar', MDL_boatOar, true));
  oarR.add(MDL_mesh('boat:oar', MDL_boatOar, true));
  inner.add(oarL, oarR);

  const steer = new THREE.Group();
  const stz = -2.95;
  steer.position.set(-(MDL_hullBeam(stz / MDL_HULL_L) + 0.07), MDL_hullSheer(stz / MDL_HULL_L) - 0.02, stz);
  steer.add(MDL_mesh('boat:steer', MDL_boatSteer, true));
  inner.add(steer);

  const pennant = new THREE.Group();
  pennant.position.set(0, 4.66, 0.62);
  pennant.add(MDL_mesh('boat:pennant', (b) => {
    b.m(MDL_variant('clothRed', null, true, 1.4)).sheet(4, 1, (u, v, out) => {
      out.set(Math.sin(u * 5) * 0.035 * u, (v - 0.5) * 0.3 * (1 - u * 0.85), -0.02 - u * 0.95);
    }, 1.2, 0.4);
  }, false));
  inner.add(pennant);

  let t = Math.random() * 10, roll = 0, pitch = 0, steerA = 0;
  const api = {
    group, seat, length: 8.4,
    rowPhase: 0, rowAmp: 0,
    update(dt, state) {
      const st = state || MDL_NOSTATE;
      dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0;
      let sp = +st.speed || 0, turn = +st.turn || 0;
      sp = clamp(sp, -30, 30); turn = clamp(turn, -1, 1);
      const rowing = !!st.rowing;
      t += dt;
      if (t > 3600) t -= 3600;
      let rate = 0;
      if (rowing) {
        rate = clamp(sp / 8, -1, 1);
        if (rate >= 0 && rate < 0.3) rate = 0.3; else if (rate < 0 && rate > -0.3) rate = -0.3;
      }
      let ph = api.rowPhase + dt * 3.6 * rate;
      if (ph > 6283.1853) ph -= 6283.1853; else if (ph < -6283.1853) ph += 6283.1853;
      api.rowPhase = ph;
      const amp = api.rowAmp = damp(api.rowAmp, rowing ? 1 : 0, 5, dt);
      const a = Math.asin(clamp(-0.4 * Math.cos(ph) * amp, -0.9, 0.9));
      const dip = 0.27 + 0.12 * Math.sin(ph) * amp;
      oarL.rotation.set(0, a, -dip);
      oarR.rotation.set(0, Math.PI - a, -dip);

      const k = clamp(sp / 8, -1, 1);
      steerA = damp(steerA, -turn * 0.5, 6, dt);
      steer.rotation.y = steerA;
      roll = damp(roll, turn * Math.abs(k) * 0.07, 3, dt);
      pitch = damp(pitch, -k * 0.022 - Math.sin(ph) * 0.006 * amp, 3, dt);
      inner.rotation.set(pitch + Math.sin(t * 1.1) * 0.008, 0, roll + Math.sin(t * 0.83) * 0.014);
      inner.position.y = Math.sin(t * 1.37) * 0.015;
      pennant.rotation.y = Math.sin(t * 2.3) * 0.3 + Math.sin(t * 5.1) * 0.1 - turn * 0.4 * Math.abs(k);
      pennant.rotation.x = Math.sin(t * 3.1) * 0.08;
    }
  };
  api.update(0, null);
  return api;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Kattegat outpost (CONTRACT §19.7): shared helpers for village props, longships and villagers
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MDL_NOOP = () => {};

// Deterministic 0..1 noise for hand-made irregularities (log heights, plank lengths, leans).
function MDL_rnd(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

// Invisible stand-in that casts the shadow of a whole multi-material prop: 1 draw call in the shadow pass (+1 no-op
// draw in the colour pass) instead of one per material group. The material is front-sided, so three.js writes only the
// proxy's BACK faces into the shadow map: closed boxes inside a shape, or single sheets whose front faces point away from
// the sky (roofs), put the shadow depth well behind every lit surface → no acne on props that also receive shadows.
function MDL_shadowProxy(key, build) {
  let m = MDL_VAR.get('vp|shadow');
  if (!m) {
    m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    m.name = 'vp|shadow';
    MDL_VAR.set('vp|shadow', m);
  }
  const mesh = MDL_mesh(key, (b) => { b.m(m); build(b); }, true);
  mesh.name = 'shadowProxy';
  return mesh;
}

// Vertex-coloured unlit flame: pale core at the base, orange body, tips fading to transparent. ONE draw call per mesh.
// tongues = flat [x, y, z, radius, height, leanX, leanZ, core(0|1), ...]
const MDL_FLAME_STOPS = [0, 0xffe9a0, 0xfffbe6, 0.96, 0.3, 0xffb23a, 0xffe590, 0.92, 0.65, 0xff6a14, 0xffb040, 0.66, 1, 0xc92c06, 0xff7a1c, 0];
const MDL_FLAME_STD = [
  0, 0, 0, 0.2, 1.0, 0.05, 0.02, 0,
  0, 0.02, 0, 0.11, 0.62, 0.02, 0, 1,
  0.14, 0, 0.05, 0.12, 0.62, 0.12, 0.03, 0,
  -0.12, 0, -0.08, 0.11, 0.55, -0.1, -0.05, 0,
  0.02, 0, 0.15, 0.09, 0.46, 0, 0.1, 0,
  -0.03, 0, -0.16, 0.08, 0.4, 0.02, -0.09, 0
];

function MDL_flameMesh(key, tongues) {
  let e = MDL_GEO.get(key);
  if (!e) {
    const S = MDL_FLAME_STOPS, SEG = 6, NV = 5, ring = SEG + 1, per = ring * (NV + 1);
    const n = (tongues.length / 8) | 0;
    const pos = new Float32Array(n * per * 3), col = new Float32Array(n * per * 4), idx = [];
    const ca = new THREE.Color(), cb = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const o = k * 8, r = tongues[o + 3], h = tongues[o + 4], core = tongues[o + 7] > 0 ? 2 : 1;
      for (let j = 0; j <= NV; j++) {
        const v = j / NV;
        const rad = r * (v < 0.22 ? lerp(0.62, 1, v / 0.22) : Math.pow(1 - (v - 0.22) / 0.78, 0.85));
        let si = 0;
        while (si < 2 && v > S[(si + 1) * 4]) si++;
        const a = si * 4, c = a + 4, f = clamp((v - S[a]) / (S[c] - S[a]), 0, 1);
        ca.setHex(S[a + core]); cb.setHex(S[c + core]); ca.lerp(cb, f);
        const al = lerp(S[a + 3], S[c + 3], f);
        for (let s = 0; s <= SEG; s++) {
          const an = s / SEG * MDL_TAU + v * 1.3 + k, vi = k * per + j * ring + s;
          pos[vi * 3] = tongues[o] + tongues[o + 5] * v * v + Math.cos(an) * rad;
          pos[vi * 3 + 1] = tongues[o + 1] + v * h;
          pos[vi * 3 + 2] = tongues[o + 2] + tongues[o + 6] * v * v + Math.sin(an) * rad;
          col[vi * 4] = ca.r; col[vi * 4 + 1] = ca.g; col[vi * 4 + 2] = ca.b; col[vi * 4 + 3] = al;
          if (j < NV && s < SEG) idx.push(vi, vi + ring, vi + 1, vi + 1, vi + ring, vi + ring + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    g.setIndex(idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    let m = MDL_VAR.get('vp|flame');
    if (!m) {
      m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
      m.name = 'vp|flame';
      MDL_VAR.set('vp|flame', m);
    }
    e = { geometry: g, materials: [m] };
    MDL_GEO.set(key, e);
  }
  const mesh = new THREE.Mesh(e.geometry, e.materials[0]);
  mesh.name = 'flame';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

// Flicker of one flame mesh around its base scale s (ph = per-flame phase; spin = radially symmetric flames only).
function MDL_flicker(f, t, s, ph, spin) {
  const a = Math.sin(t * 13.1 + ph) * 0.5 + Math.sin(t * 22.7 + ph * 1.7) * 0.3 + Math.sin(t * 6.3 + ph * 0.6) * 0.2;
  f.scale.set(s * (1 + a * 0.1), s * (1 + a * 0.2 + Math.sin(t * 9.1 + ph) * 0.07), s * (1 - a * 0.08));
  if (spin) f.rotation.y = t * 2.3 + ph;
  f.rotation.z = Math.sin(t * 7.4 + ph) * 0.06;
}

// Village palette: cached variants of the core materials (warm, not too dark).
function MDL_vpDark() { return MDL_variant('woodDark', null, false, 1.9); }                 // tarred / weathered timber
function MDL_vpCloth(hex) { return MDL_variant('cloth', hex, true, 2.9); }                   // dyed homespun, double-sided
function MDL_vpCream() { return MDL_variant('cloth', 0xe2d6b4, true, 2.3); }
function MDL_vpThatch() { return MDL_variant('thatch', 0xb09a72, true, 1.2); }                // roofs and hay

function MDL_prop(kind, sx, sy, sz) {
  const group = new THREE.Group();
  group.name = 'prop:' + kind;
  return { group, kind, size: { x: sx, y: sy, z: sz }, solids: [], blockers: [], anchors: {}, flames: [], update: MDL_NOOP };
}

// Collision circles along a segment (both ends included), at most `step` apart.
function MDL_chain(list, x0, z0, x1, z1, r, step) {
  const dx = x1 - x0, dz = z1 - z0, n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dz * dz) / step));
  for (let i = 0; i <= n; i++) list.push({ x: x0 + dx * i / n, z: z0 + dz * i / n, r });
}

function MDL_blocker(list, x, y, z, hx, hy, hz, ry, tag) { list.push({ x, y, z, hx, hy, hz, ry: ry || 0, tag: tag || 'wall' }); }

// Standing barrel, origin = bottom centre.
function MDL_vpBarrel(b, r, h, WOOD, HOOP) {
  b.m(WOOD).lathe([r * 0.8, 0, r * 0.95, h * 0.2, r, h * 0.5, r * 0.95, h * 0.8, r * 0.8, h], 10, 0, 0, 0);
  b.cyl(r * 0.77, r * 0.77, 0.03, 0, h - 0.05, 0, 0, 0, 0, 10);
  b.cyl(r * 0.77, r * 0.77, 0.03, 0, 0.05, 0, 0, 0, 0, 10);
  b.m(HOOP);
  b.cyl(r * 0.93, r * 0.875, h * 0.07, 0, h * 0.12, 0, 0, 0, 0, 10, true);
  b.cyl(r * 0.875, r * 0.93, h * 0.07, 0, h * 0.88, 0, 0, 0, 0, 10, true);
  b.cyl(r * 1.005, r * 0.99, h * 0.06, 0, h * 0.37, 0, 0, 0, 0, 10, true);
  b.cyl(r * 0.99, r * 1.005, h * 0.06, 0, h * 0.63, 0, 0, 0, 0, 10, true);
}

// Crate with corner battens and a diagonal brace, origin = bottom centre.
function MDL_vpCrate(b, w, h, d, WOOD, TRIM) {
  const t = 0.055;
  b.m(WOOD).box(w, h, d, 0, h / 2, 0);
  b.m(TRIM);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(t, h + 0.012, t, sx * (w / 2 - t / 2 + 0.014), h / 2, sz * (d / 2 - t / 2 + 0.014));
  for (const sz of [-1, 1]) {
    b.box(w - t, t, 0.022, 0, h - t / 2, sz * (d / 2 + 0.004));
    b.box(w - t, t, 0.022, 0, t / 2, sz * (d / 2 + 0.004));
    b.beam(-w / 2 + t, t, sz * (d / 2 + 0.004), w / 2 - t, h - t, sz * (d / 2 + 0.004), t, 0.02);
  }
  for (const sx of [-1, 1]) {
    b.box(0.022, t, d - t, sx * (w / 2 + 0.004), h - t / 2, 0);
    b.box(0.022, t, d - t, sx * (w / 2 + 0.004), t / 2, 0);
  }
}

// Light round shield facing +Z: style 0 = plain, 1 = halves, 2 = quarters (A / B = painted materials).
function MDL_vpShield(b, r, A, B, style, IRON) {
  if (!style) b.m(A).cyl(r, r, 0.04, 0, 0, 0, MDL_HPI, 0, 0, 12);
  else {
    const n = style === 1 ? 2 : 4;
    for (let q = 0; q < n; q++) b.m(q % 2 ? B : A).arc(r, r, 0.04, q * MDL_TAU / n + 0.4, MDL_TAU / n, 0, 0, 0, MDL_HPI, 0, 0, n === 2 ? 6 : 3, false);
  }
  b.m(IRON);
  b.sc(1, 1, 0.6).sph(r * 0.22, 0, 0, 0.02, 0, 0, 0, 7, 4);
  b.ring(r, r * 0.05, 0, 0, 0, MDL_HPI, 0, 0, 12, 3);
}

// Flat carved dragon head (gable / lintel ornament): profile in the local YZ plane, snout towards +Z, ~1.2 units tall.
const MDL_DRAGON_OUTLINE = [0, 0, 0.26, 0.3, 0.46, 0.32, 0.78, 0.25, 0.52, 0.43, 0.43, 0.5, 0.56, 0.57, 0.88, 0.6, 0.82, 0.74, 0.52, 0.83,
  0.4, 0.96, 0.08, 1.22, 0.2, 0.9, -0.02, 0.76, -0.14, 0.36, -0.16, 0];
function MDL_vpDragonPlate(b, WOOD, EYE, thick) {
  b.m(WOOD).plate(MDL_DRAGON_OUTLINE, thick, 0, 0, 0, 0, 0);
  b.m(EYE);
  b.sph(0.045, thick / 2, 0.7, 0.56, 0, 0, 0, 5, 4);
  b.sph(0.045, -thick / 2, 0.7, 0.56, 0, 0, 0, 5, 4);
}

// Futhark-like glyphs as stroke lists [x0, y0, x1, y1, ...] in a unit cell (x -0.5..0.5, y 0..1).
const MDL_RUNES = [
  [0, 0, 0, 1, 0, 0.5, 0.36, 0.76, 0, 0.74, 0.36, 1],
  [-0.28, 0, -0.28, 1, -0.28, 1, 0.28, 0.6, 0.28, 0.6, 0.28, 0],
  [0, 0, 0, 1, 0, 0.76, 0.34, 0.5, 0.34, 0.5, 0, 0.24],
  [-0.2, 0, -0.2, 1, -0.2, 1, 0.26, 0.76, 0.26, 0.76, -0.2, 0.52, -0.2, 0.52, 0.3, 0],
  [0.24, 0.92, -0.2, 0.5, -0.2, 0.5, 0.24, 0.08],
  [-0.26, 0, -0.26, 1, 0.26, 0, 0.26, 1, -0.26, 0.66, 0.26, 0.34],
  [0, 0, 0, 1, 0, 1, -0.36, 0.64, 0, 1, 0.36, 0.64],
  [0, 1, -0.3, 0.62, 0, 1, 0.3, 0.62, 0.3, 0.62, -0.3, 0, -0.3, 0.62, 0.3, 0],
  [0, 0, 0, 1, 0, 0.5, -0.36, 0.98, 0, 0.5, 0.36, 0.98],
  [-0.3, 0, -0.3, 1, 0.3, 0, 0.3, 1, -0.3, 1, 0.3, 0.5, 0.3, 1, -0.3, 0.5]
];
// One glyph in the plane z = const of the current transform (cell origin x, y; size s; stroke width w; relief d).
function MDL_vpRune(b, i, x, y, z, s, w, d) {
  const g = MDL_RUNES[((i % MDL_RUNES.length) + MDL_RUNES.length) % MDL_RUNES.length];
  for (let k = 0; k < g.length; k += 4) b.beam(x + g[k] * s, y + g[k + 1] * s, z, x + g[k + 2] * s, y + g[k + 3] * s, z, w, d);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Village props
// ─────────────────────────────────────────────────────────────────────────────────────────────
function MDL_vpBrazier() {
  const p = MDL_prop('brazier', 1.25, 2.2, 1.25);
  const mesh = MDL_mesh('vp:brazier', (b) => {
    b.m('stone');
    b.cyl(0.56, 0.62, 0.85, 0, -0.165, 0, 0, MDL_E8, 0, 8);
    b.cyl(0.47, 0.52, 0.1, 0, 0.3, 0, 0, 0, 0, 8);
    b.m('ironDark');
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * MDL_TAU + 0.5, c = Math.cos(a), s = Math.sin(a);
      b.limb(c * 0.4, 0.33, s * 0.4, c * 0.13, 0.86, s * 0.13, 0.034, 0.028, 5);
      b.limb(c * 0.13, 0.86, s * 0.13, c * 0.34, 1.12, s * 0.34, 0.028, 0.026, 5);
      b.sph(0.05, c * 0.4, 0.37, s * 0.4, 0, 0, 0, 5, 3);
    }
    b.ring(0.15, 0.022, 0, 0.86, 0, 0, 0, 0, 8, 3);
    b.lathe([0.06, 0.9, 0.26, 0.95, 0.4, 1.08, 0.46, 1.24, 0.49, 1.26], 10, 0, 0, 0);
    b.ring(0.48, 0.028, 0, 1.255, 0, 0, 0, 0, 12, 4);
    for (const s of [-1, 1]) b.ring(0.07, 0.014, s * 0.5, 1.1, 0, 0, 0, MDL_HPI + s * 0.3, 7, 3);
    b.m('ember');
    b.sc(1, 0.36, 1).dome(0.445, 0, 1.19, 0, 0, 0, 0, 9, 3);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.9, q = 0.1 + MDL_rnd(i) * 0.2;
      b.sc(1, 0.7, 1.2).sph(0.085 + MDL_rnd(i + 9) * 0.03, Math.cos(a) * q, 1.31, Math.sin(a) * q, 0, a, 0, 5, 3);
    }
  }, false);
  const flame = MDL_flameMesh('vp:flame', MDL_FLAME_STD);
  flame.position.set(0, 1.27, 0);
  p.group.add(mesh, flame);
  p.flames.push(flame);
  p.solids.push({ x: 0, z: 0, r: 0.58 });
  p.anchors.flame = { x: 0, y: 1.3, z: 0, ry: 0 };
  const ph = Math.random() * 20;
  p.update = (dt, t) => { MDL_flicker(flame, t > 0 ? t : 0, 0.95, ph, true); };
  p.update(0, 0);
  return p;
}

function MDL_vpTorch() {
  const p = MDL_prop('torch', 0.7, 3.15, 0.7);
  const mesh = MDL_mesh('vp:torch', (b) => {
    b.m(MDL_vpDark());
    b.cyl(0.045, 0.062, 3.0, 0, 0.8, 0, 0, 0, 0, 6);
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * MDL_TAU + 0.3;
      b.limb(Math.cos(a) * 0.3, -0.1, Math.sin(a) * 0.3, Math.cos(a) * 0.03, 0.62, Math.sin(a) * 0.03, 0.04, 0.032, 5);
    }
    b.ring(0.07, 0.016, 0, 0.6, 0, 0, 0, 0, 8, 3);
    b.cyl(0.1, 0.065, 0.3, 0, 2.38, 0, 0, 0, 0, 7);
    b.ring(0.085, 0.016, 0, 2.3, 0, 0.15, 0, 0, 8, 3);
    b.ring(0.098, 0.016, 0, 2.44, 0, -0.12, 0, 0.1, 8, 3);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * MDL_TAU;
      b.limb(Math.cos(a) * 0.075, 2.24, Math.sin(a) * 0.075, Math.cos(a) * 0.125, 2.6, Math.sin(a) * 0.125, 0.012, 0.012, 4);
    }
    b.m('ember').sc(1, 0.75, 1).sph(0.1, 0, 2.54, 0, 0, 0, 0, 7, 4);
  }, false);
  const flame = MDL_flameMesh('vp:flame', MDL_FLAME_STD);
  flame.position.set(0, 2.56, 0);
  p.group.add(mesh, flame);
  p.flames.push(flame);
  p.solids.push({ x: 0, z: 0, r: 0.22 });
  p.anchors.flame = { x: 0, y: 2.6, z: 0, ry: 0 };
  const ph = Math.random() * 20;
  p.update = (dt, t) => { MDL_flicker(flame, t > 0 ? t : 0, 0.52, ph, true); };
  p.update(0, 0);
  return p;
}

function MDL_vpBarrels(o) {
  const v = ((o.variant | 0) % 3 + 3) % 3;
  const p = MDL_prop('barrels', v === 2 ? 1.5 : 1.8, v === 1 ? 1.55 : 1.0, v === 2 ? 1.0 : 1.5);
  const L = [
    [[-0.38, 0.1, 0.34, 0.9, 0], [0.4, -0.12, 0.3, 0.8, 1], [0.02, 0.55, 0.24, 0.6, 2]],
    [[-0.4, -0.2, 0.34, 0.9, 0], [0.36, -0.22, 0.34, 0.9, 1], [0.0, 0.42, 0.32, 0.85, 2]],
    [[-0.3, 0, 0.36, 0.95, 0], [0.42, 0.1, 0.22, 0.42, 3]]
  ][v];
  const mesh = MDL_mesh('vp:barrels:' + v, (b) => {
    for (const q of L) {
      b.push(q[0], -0.03, q[1], 0, q[4] * 1.7, 0);
      if (q[4] === 3) {                                        // open bucket
        b.m('plank').cyl(q[2], q[2] * 0.86, q[3], 0, q[3] / 2, 0, 0, 0, 0, 9, true);
        b.cyl(q[2] * 0.84, q[2] * 0.84, 0.03, 0, 0.08, 0, 0, 0, 0, 9);
        b.m('ironDark').cyl(q[2] * 1.02, q[2] * 1.0, 0.04, 0, q[3] * 0.82, 0, 0, 0, 0, 9, true);
        b.cyl(q[2] * 0.92, q[2] * 0.9, 0.04, 0, q[3] * 0.22, 0, 0, 0, 0, 9, true);
        b.ring(q[2] * 0.95, 0.012, 0, q[3] + 0.02, 0, MDL_HPI - 0.5, 0, 0, 8, 3);
      } else MDL_vpBarrel(b, q[2], q[3], 'plank', 'ironDark');
      b.pop();
    }
    if (v === 1) {                                             // a keg lying on top of the three
      b.push(-0.02, 1.12, -0.02, 0, 0.4, MDL_HPI);
      b.push(0, -0.36, 0, 0, 0, 0);
      MDL_vpBarrel(b, 0.27, 0.72, 'plank', 'ironDark');
      b.pop(); b.pop();
    }
  }, true);
  p.group.add(mesh);
  for (const q of L) p.solids.push({ x: q[0], z: q[1], r: q[2] + 0.04 });
  return p;
}

function MDL_vpCrates(o) {
  const v = ((o.variant | 0) % 2 + 2) % 2;
  const p = MDL_prop('crates', 1.9, v ? 1.45 : 1.3, 1.3);
  const L = v
    ? [[-0.42, 0, 0, 0.8, 0.7, 0.8, 0.1], [0.44, 0.05, 0, 0.75, 0.6, 0.75, -0.2], [0.02, 0.0, 0.7, 0.7, 0.62, 0.7, 0.45]]
    : [[-0.3, 0, 0, 0.95, 0.8, 0.9, 0.12], [0.55, 0.2, 0, 0.6, 0.5, 0.6, -0.3], [-0.25, -0.02, 0.8, 0.6, 0.48, 0.6, 0.6]];
  const mesh = MDL_mesh('vp:crates:' + v, (b) => {
    for (const q of L) {
      b.push(q[0], q[2] - (q[2] > 0 ? 0 : 0.03), q[1], 0, q[6], 0);
      MDL_vpCrate(b, q[3], q[4], q[5], 'plank', MDL_vpDark());
      b.pop();
    }
  }, true);
  p.group.add(mesh);
  for (const q of L) if (q[2] === 0) p.solids.push({ x: q[0], z: q[1], r: Math.max(q[3], q[5]) * 0.6 });
  return p;
}

function MDL_vpBench() {
  const p = MDL_prop('bench', 2.0, 0.5, 0.5);
  const mesh = MDL_mesh('vp:bench', (b) => {
    b.m('wood');
    b.box(2.0, 0.09, 0.44, 0, 0.455, 0);
    b.sc(1, 0.5, 1).cyl(0.2, 0.2, 1.7, 0, 0.36, 0, 0, 0, MDL_HPI, 7);
    for (const s of [-1, 1]) {
      b.cyl(0.11, 0.13, 0.6, s * 0.72, 0.1, 0.1, 0.12, 0, 0, 6);
      b.cyl(0.11, 0.13, 0.6, s * 0.72, 0.1, -0.1, -0.12, 0, 0, 6);
    }
  }, true);
  p.group.add(mesh);
  MDL_chain(p.solids, -0.65, 0, 0.65, 0, 0.36, 0.66);
  return p;
}

function MDL_vpBanner(o) {
  const hex = typeof o.color === 'number' ? o.color : 0xa8322a;
  const p = MDL_prop('banner', 1.3, 4.9, 0.5);
  const pole = MDL_mesh('vp:bannerPole', (b) => {
    b.m(MDL_vpDark());
    b.cyl(0.05, 0.075, 5.3, 0, 2.05, 0, 0, 0, 0, 6);
    b.limb(-0.62, 4.36, 0.06, 0.62, 4.36, 0.06, 0.035, 0.035, 5);
    b.cone(0.07, 0.24, 0, 4.82, 0, 0, 0, 0, 5);
    b.ring(0.06, 0.018, 0, 4.36, 0.03, MDL_HPI, 0, 0, 7, 3);
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * MDL_TAU;
      b.limb(Math.cos(a) * 0.34, -0.1, Math.sin(a) * 0.34, Math.cos(a) * 0.04, 0.6, Math.sin(a) * 0.04, 0.045, 0.035, 5);
    }
  }, true);
  const cloth = MDL_mesh('vp:bannerCloth:' + hex, (b) => {
    const A = MDL_vpCloth(hex), B = MDL_vpCream();
    // pivot = the cross bar; the cloth hangs along -Y with a swallow tail
    b.m(A).sheet(4, 6, (u, v, out) => {
      const tail = v === 1 ? Math.abs(u - 0.5) * 0.7 - 0.02 : 0;
      out.set((u - 0.5) * 1.04, -v * 2.1 - tail * 0.9, Math.sin(v * 2.6) * 0.07 + Math.sin(u * 3.1) * 0.03 * v);
    }, 1.3, 2.6);
    b.m(B);
    for (const z of [0.022, -0.022]) {
      b.box(1.04, 0.09, 0.006, 0, -0.16, z + 0.02);
      b.box(1.04, 0.05, 0.006, 0, -1.72, z - 0.02);
      b.ring(0.24, 0.035, 0, -0.95, z + 0.045, MDL_HPI, 0, 0, 10, 3);
      MDL_vpRune(b, 6, 0, -1.2, z + 0.045, 0.5, 0.06, 0.008);
    }
  }, false);
  cloth.position.set(0, 4.36, 0.1);
  p.group.add(pole, cloth);
  p.solids.push({ x: 0, z: 0, r: 0.2 });
  p.anchors.top = { x: 0, y: 4.9, z: 0, ry: 0 };
  const ph = Math.random() * 10;
  p.update = (dt, t) => {
    t = t > 0 ? t : 0;
    cloth.rotation.x = 0.05 + Math.sin(t * 1.3 + ph) * 0.07 + Math.sin(t * 2.9 + ph * 2) * 0.025;
    cloth.rotation.y = Math.sin(t * 0.8 + ph) * 0.1;
  };
  p.update(0, 0);
  return p;
}

function MDL_vpRack() {
  const p = MDL_prop('rack', 3.2, 2.3, 1.3);
  const mesh = MDL_mesh('vp:rack', (b) => {
    b.m('wood');
    for (const s of [-1, 1]) {
      b.limb(s * 1.4, -0.2, 0.55, s * 1.4, 2.25, -0.06, 0.05, 0.04, 5);
      b.limb(s * 1.4, -0.2, -0.55, s * 1.4, 2.25, 0.06, 0.05, 0.04, 5);
      b.limb(s * 1.4, 0.95, 0.3, s * 1.4, 0.95, -0.3, 0.03, 0.03, 4);
    }
    b.limb(-1.6, 2.08, 0, 1.6, 2.08, 0, 0.04, 0.035, 5);
    b.limb(-1.5, 1.2, 0.2, 1.5, 1.2, 0.2, 0.03, 0.03, 5);
    // stretching frame for the pelt
    b.limb(-0.2, 0.25, -0.3, -0.2, 1.75, -0.14, 0.025, 0.025, 4);
    b.limb(1.15, 0.25, -0.3, 1.15, 1.75, -0.14, 0.025, 0.025, 4);
    b.limb(-0.25, 1.7, -0.145, 1.2, 1.7, -0.145, 0.025, 0.025, 4);
    b.limb(-0.25, 0.4, -0.285, 1.2, 0.4, -0.285, 0.025, 0.025, 4);
    // stockfish in pairs on the top pole
    b.m('hide');
    for (let i = 0; i < 6; i++) {
      const x = -1.2 + i * 0.3 + (i % 2) * 0.04, len = 0.5 + MDL_rnd(i) * 0.14, tw = (MDL_rnd(i + 3) - 0.5) * 0.7;
      b.push(x, 2.04, 0, 0, tw, 0);
      b.sc(0.3, 1, 1).sph(0.1, 0, -len * 0.42 - 0.04, 0, 0, 0, 0, 6, 5);
      b.sc(0.3, 1, 1).cone(0.085, len * 0.5, 0, -len * 0.7 - 0.02, 0, Math.PI, 0, 0, 5);
      b.sc(0.14, 1, 1).cone(0.1, 0.16, 0, -len - 0.07, 0, 0, 0, 0, 4);
      b.limb(0, 0, 0, 0, -0.06, 0, 0.012, 0.012, 4);
      b.pop();
    }
    b.m(MDL_variant('fur', null, true));
    b.sheet(4, 4, (u, v, out) => {
      const w = 1.05 + Math.sin(v * Math.PI) * 0.12 + (v === 0 || v === 1 ? ((Math.round(u * 4) & 1) ? 0.0 : 0.14) : 0);
      out.set(0.475 + (u - 0.5) * w * (0.86 + 0.14 * Math.abs(v * 2 - 1)), 0.5 + v * 1.12, -0.27 + v * 0.115 + Math.sin(u * Math.PI) * 0.03);
    }, 1.4, 1.4);
  }, true);
  p.group.add(mesh);
  MDL_chain(p.solids, -1.3, 0, 1.3, 0, 0.42, 0.66);
  return p;
}

function MDL_vpWell() {
  const p = MDL_prop('well', 2.3, 3.0, 2.3);
  const ROOF = MDL_variant('plank', 0x9a7858, false, 1.5);
  const mesh = MDL_mesh('vp:well', (b) => {
    b.m('stone');
    b.lathe([0.68, 0.3, 0.68, 0.86, 0.98, 0.86, 1.04, 0.72, 1.06, -0.5], 10, 0, 0, 0);
    for (let i = 0; i < 10; i++) {
      const a = (i + 0.5) / 10 * MDL_TAU;
      b.box(0.5, 0.1, 0.36, Math.sin(a) * 0.84, 0.9, Math.cos(a) * 0.84, 0, a, 0);
    }
    b.m(MDL_vpDark());
    for (const s of [-1, 1]) {
      b.box(0.16, 3.1, 0.16, s * 1.0, 1.05, 0);
      b.beam(s * 1.0, 1.5, 0.08, s * 1.0, 2.5, 0.75, 0.09, 0.09);
      b.beam(s * 1.0, 1.5, -0.08, s * 1.0, 2.5, -0.75, 0.09, 0.09);
    }
    b.cyl(0.09, 0.09, 2.3, 0, 1.72, 0, 0, 0, MDL_HPI, 7);
    b.limb(1.15, 1.72, 0, 1.33, 1.72, 0, 0.03, 0.03, 5);
    b.limb(1.33, 1.72, 0, 1.33, 1.45, 0.12, 0.03, 0.03, 5);
    b.limb(1.33, 1.45, 0.12, 1.5, 1.45, 0.12, 0.03, 0.03, 5);
    b.box(2.4, 0.1, 0.12, 0, 2.6, 0);
    b.cyl(0.19, 0.16, 0.3, 0.1, 1.18, 0, 0, 0, 0, 8, true);
    b.cyl(0.155, 0.155, 0.03, 0.1, 1.06, 0, 0, 0, 0, 8);
    b.m(ROOF);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) b.box(2.56 - k * 0.04, 0.06, 0.4, 0, 2.3 + k * 0.2, s * (0.78 - k * 0.27), s * 0.62, 0, 0);
    }
    b.m('rope');
    b.cyl(0.12, 0.12, 0.5, 0.1, 1.72, 0, 0, 0, MDL_HPI, 8);
    b.limb(0.1, 1.62, 0, 0.1, 1.36, 0, 0.014, 0.014, 4);
    b.ring(0.165, 0.012, 0.1, 1.34, 0, MDL_HPI, 0, 0, 8, 3);
    b.m(Mats.color(0x13232b, { rough: 0.15 }));
    b.cyl(0.69, 0.69, 0.02, 0, 0.36, 0, 0, 0, 0, 10);
  }, false);
  mesh.receiveShadow = true;
  const proxy = MDL_shadowProxy('vp:well:shadow', (b) => {
    b.cyl(0.95, 1.0, 1.2, 0, 0.2, 0, 0, 0, 0, 8);
    b.box(0.12, 2.6, 0.12, -1.0, 1.3, 0); b.box(0.12, 2.6, 0.12, 1.0, 1.3, 0);
    b.box(2.4, 0.3, 1.5, 0, 2.2, 0);
  });
  p.group.add(mesh, proxy);
  p.solids.push({ x: 0, z: 0, r: 1.12 });
  return p;
}

function MDL_vpStall(o) {
  const hex = typeof o.color === 'number' ? o.color : 0xa8322a;
  const p = MDL_prop('stall', 3.5, 2.9, 2.6);
  const mesh = MDL_mesh('vp:stall:' + hex, (b) => {
    const A = MDL_vpCloth(hex), B = MDL_vpCream();
    b.m(MDL_vpDark());
    for (const s of [-1, 1]) {
      b.box(0.12, 2.75, 0.12, s * 1.55, 1.07, 1.0);
      b.box(0.12, 3.2, 0.12, s * 1.55, 1.3, -1.0);
      b.beam(s * 1.55, 2.4, 1.0, s * 1.55, 2.86, -1.0, 0.09, 0.09);
      b.beam(s * 1.55, 0.5, -1.0, s * 1.55, 1.5, 0.0, 0.07, 0.07);
    }
    b.box(3.3, 0.1, 0.1, 0, 2.42, 1.0);
    b.box(3.3, 0.1, 0.1, 0, 2.88, -1.0);
    for (const x of [-1.35, 0, 1.35]) b.box(0.1, 1.0, 0.1, x, 0.45, 0.55);
    for (const x of [-1.35, 1.35]) b.box(0.1, 1.0, 0.1, x, 0.45, -0.1);
    // pottery
    b.lathe([0.07, 0, 0.13, 0.08, 0.15, 0.2, 0.09, 0.3, 0.07, 0.36, 0.09, 0.4], 8, -1.15, 1.02, 0.1, 0, 0, 0);
    b.lathe([0.06, 0, 0.1, 0.06, 0.11, 0.15, 0.07, 0.22, 0.08, 0.26], 8, -0.88, 1.02, 0.32, 0, 0, 0);
    b.lathe([0.09, 0, 0.17, 0.06, 0.19, 0.1], 8, -0.55, 1.02, 0.08, 0, 0, 0);
    b.m('plank');
    b.box(3.2, 0.07, 0.95, 0, 0.985, 0.22);
    b.box(3.1, 0.6, 0.05, 0, 0.6, 0.66);
    b.box(3.1, 0.05, 0.6, 0, 0.3, 0.2);
    // baskets / trays with wares
    b.cyl(0.26, 0.2, 0.2, 0.2, 1.12, 0.28, 0, 0, 0, 9, true);
    b.cyl(0.26, 0.2, 0.2, 0.85, 1.12, 0.14, 0, 0, 0, 9, true);
    b.box(0.5, 0.05, 0.36, 1.25, 1.045, 0.45, 0, 0.2, 0);
    for (let i = 0; i < 4; i++) b.sc(1, 0.55, 0.62).sph(0.14, 1.12 + (i % 2) * 0.24, 1.13, 0.38 + (i >> 1) * 0.14, 0, 0.5 + i, 0, 6, 4);   // loaves
    MDL_vpBarrel(b.push(1.1, -0.03, -0.62, 0, 0.6, 0), 0.3, 0.8, 'plank', MDL_vpDark());
    b.pop();
    b.m(A);
    for (let i = 0; i < 9; i++) {                             // apples
      const a = i * 2.4, q = 0.05 + (i % 3) * 0.06;
      b.sph(0.062, 0.2 + Math.cos(a) * q, 1.21 + (i % 2) * 0.05, 0.28 + Math.sin(a) * q, 0, 0, 0, 5, 4);
    }
    for (let i = 0; i < 6; i++) {                             // awning stripes
      b.m(i % 2 ? B : A).sheet(1, 4, (u, v, out) => {
        const x = -1.72 + (i + u) * (3.44 / 6), sag = Math.sin(v * Math.PI) * 0.09 + Math.sin(((i + u) / 6) * Math.PI) * 0.05 * Math.sin(v * Math.PI);
        const drop = v === 1 ? 0.16 + (u === 0 || u === 1 ? 0 : 0.0) : 0;
        out.set(x, 2.98 - v * 0.52 - sag - drop * 0.9, -1.12 + v * 2.32 + drop * 0.25);
      }, 0.7, 2.8);
      b.m(i % 2 ? B : A).sheet(1, 1, (u, v, out) => {       // scalloped valance
        const x = -1.72 + (i + u) * (3.44 / 6);
        out.set(x, 2.3 - v * (0.26 - Math.abs(u - 0.5) * 0.0) - (v === 1 ? (0.5 - Math.abs(u - 0.5)) * 0.0 : 0), 1.245 + v * 0.02);
      }, 0.7, 0.4);
    }
    b.m(B);
    b.sc(1, 0.8, 1).sph(0.25, -0.75, 0.2, -0.55, 0, 0, 0, 7, 5);     // sacks behind the counter
    b.sc(1, 0.8, 1).sph(0.22, -0.35, 0.17, -0.7, 0, 1, 0, 7, 5);
    b.sc(0.9, 0.7, 0.9).sph(0.2, -0.6, 0.45, -0.66, 0.3, 0, 0, 7, 5);
    b.sc(1, 0.35, 1).dome(0.22, 0.85, 1.19, 0.14, 0, 0, 0, 8, 3);    // flour / grain heap in the second basket
  }, false);
  mesh.receiveShadow = true;
  const proxy = MDL_shadowProxy('vp:stall:shadow', (b) => {
    b.box(3.3, 0.3, 2.3, 0, 2.42, 0.02, 0.22, 0, 0);
    b.box(3.1, 0.95, 0.9, 0, 0.5, 0.22);
    for (const s of [-1, 1]) { b.box(0.1, 2.3, 0.1, s * 1.55, 1.15, 1.0); b.box(0.1, 2.7, 0.1, s * 1.55, 1.35, -1.0); }
  });
  p.group.add(mesh, proxy);
  MDL_chain(p.solids, -1.25, 0.25, 1.25, 0.25, 0.58, 0.84);
  p.solids.push({ x: -1.55, z: -1.0, r: 0.2 }, { x: 1.55, z: -1.0, r: 0.2 }, { x: 1.1, z: -0.62, r: 0.36 });
  p.anchors.npc = { x: -0.1, y: 0, z: -0.62, ry: 0 };
  p.anchors.front = { x: 0, y: 0, z: 1.7, ry: Math.PI };
  return p;
}

// Iron-bound treasure chest. update(dt, t, { open }) swings the lid; once open the hoard is "taken" (sinks to a few coins).
function MDL_vpChest(o) {
  const p = MDL_prop('treasureChest', 1.05, 0.78, 0.66);
  const body = MDL_mesh('vp:chest:body', (b) => {
    b.m('wood');
    b.box(1.0, 0.05, 0.6, 0, 0.045, 0);
    b.box(1.0, 0.4, 0.045, 0, 0.24, 0.2775);
    b.box(1.0, 0.4, 0.045, 0, 0.24, -0.2775);
    b.box(0.045, 0.4, 0.51, 0.4775, 0.24, 0);
    b.box(0.045, 0.4, 0.51, -0.4775, 0.24, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.09, 0.07, 0.09, sx * 0.44, -0.0, sz * 0.25);
    b.m('ironDark');
    for (const x of [-0.36, 0, 0.36]) {
      b.box(0.075, 0.4, 0.012, x, 0.24, 0.305);
      b.box(0.075, 0.4, 0.012, x, 0.24, -0.305);
      b.box(0.075, 0.012, 0.62, x, 0.02, 0);
    }
    for (const sx of [-1, 1]) {
      b.box(0.012, 0.075, 0.6, sx * 0.505, 0.4, 0);
      b.box(0.012, 0.075, 0.6, sx * 0.505, 0.09, 0);
      b.ring(0.07, 0.014, sx * 0.525, 0.25, 0, 0, 0, MDL_HPI, 8, 3);
      for (const sz of [-1, 1]) b.box(0.03, 0.42, 0.03, sx * 0.495, 0.24, sz * 0.295);
    }
    b.box(0.15, 0.17, 0.02, 0, 0.33, 0.315);
    b.m('gold');
    b.box(0.05, 0.07, 0.012, 0, 0.32, 0.328);
    for (const x of [-0.36, 0.36]) for (const y of [0.1, 0.38]) b.sph(0.02, x, y, 0.312, 0, 0, 0, 5, 3);
  }, false);
  const lid = MDL_mesh('vp:chest:lid', (b) => {
    // pivot = hinge line at the upper back edge; closed lid extends towards +Z
    b.m('wood');
    b.sc(0.62, 1, 1).arc(0.3, 0.3, 1.0, 0, Math.PI, 0, 0.0, 0.3, 0, 0, MDL_HPI, 7, false);
    b.box(1.0, 0.03, 0.6, 0, 0.012, 0.3);
    b.m('ironDark');
    for (const x of [-0.36, 0, 0.36]) b.sc(0.635, 1, 1).arc(0.308, 0.308, 0.075, 0, Math.PI, x, 0.0, 0.3, 0, 0, MDL_HPI, 7, true);
    for (const sx of [-1, 1]) b.sc(0.63, 1, 1).arc(0.306, 0.306, 0.02, 0, Math.PI, sx * 0.495, 0.0, 0.3, 0, 0, MDL_HPI, 7, false);
    b.box(0.12, 0.09, 0.02, 0, 0.0, 0.612);
    b.box(1.0, 0.03, 0.014, 0, 0.012, 0.606);
  }, false);
  lid.position.set(0, 0.44, -0.3);
  const gold = MDL_mesh('vp:chest:gold', (b) => {
    b.m('gold');
    b.sheet(5, 3, (u, v, out) => {
      const hgt = 0.2 + Math.sin(u * 3.1) * Math.sin(v * 3.1) * 0.13 + Math.sin(u * 17) * 0.015 + Math.cos(v * 13) * 0.012;
      out.set((u - 0.5) * 0.9, hgt, (0.5 - v) * 0.5);
    }, 1.5, 1);
    for (let i = 0; i < 16; i++) {
      const x = (MDL_rnd(i) - 0.5) * 0.74, z = (MDL_rnd(i + 20) - 0.5) * 0.38;
      const hy = 0.2 + Math.sin((x / 0.9 + 0.5) * 3.1) * Math.sin((0.5 - z / 0.5) * 3.1) * 0.13;
      b.cyl(0.045, 0.045, 0.014, x, hy + 0.012, z, (MDL_rnd(i + 40) - 0.5) * 1.2, i, (MDL_rnd(i + 60) - 0.5) * 1.2, 7);
    }
    b.lathe([0.04, 0, 0.012, 0.03, 0.012, 0.08, 0.05, 0.11, 0.06, 0.17], 7, 0.24, 0.3, 0.02, 0.5, 0, 0.3);
    b.ring(0.08, 0.014, -0.22, 0.34, -0.03, 0.9, 0.3, 0, 9, 3);
  }, false);
  gold.position.set(0, 0.07, 0);
  const glint = MDL_mesh('vp:chest:glint', (b) => {
    b.m(Mats.basic(0xfff3c4));
    for (let i = 0; i < 3; i++) {
      b.sc(0.12, 1, 0.12).sph(0.19, 0, 0, 0, i === 1 ? MDL_HPI : 0, 0, i === 2 ? MDL_HPI : 0, 4, 2);
    }
  }, false);
  glint.position.set(0.05, 0.62, 0.04);
  glint.visible = false;
  p.group.add(body, lid, gold, glint, MDL_shadowProxy('vp:chest:shadow', (b) => { b.box(0.96, 0.62, 0.56, 0, 0.33, 0); }));
  p.solids.push({ x: 0, z: 0, r: 0.5 });
  p.anchors.front = { x: 0, y: 0, z: 1.1, ry: Math.PI };
  let k = o.open ? 1 : 0, vel = 0, taken = k, sp = 0, tt = 0, openT = o.open ? 9 : 0;
  const apply = () => {
    lid.rotation.x = -1.95 * k;
    gold.scale.y = 1 - 0.8 * taken;
    const s = sp * (0.55 + 0.45 * Math.sin(tt * 9)) * (1 - taken * 0.7);
    glint.visible = s > 0.03;
    if (glint.visible) { glint.scale.setScalar(s); glint.rotation.set(tt * 1.3, tt * 2.1, 0); }
  };
  p.update = (dt, t, st) => {
    dt = dt > 0 ? dt : 0;
    const open = !!(st && st.open);
    // spring-damped lid (settles with a small bounce); large dt snaps
    if (dt > 0.5) { k = open ? 1 : 0; vel = 0; taken = k; sp = 0; openT = open ? 9 : 0; }
    else {
      const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
      for (let i = 0; i < n; i++) { vel += ((open ? 1 : 0) - k) * 60 * h - vel * 9 * h; k += vel * h; }
      if (k > 1.04) { k = 1.04; vel = -vel * 0.3; } else if (k < 0) { k = 0; vel = 0; }
      openT = open ? openT + dt : 0;
      taken = damp(taken, openT > 1.6 ? 1 : 0, 1.5, dt);
      sp = damp(sp, open && k > 0.3 && taken < 0.85 ? 1 : 0, 6, dt);
    }
    tt += dt;
    apply();
  };
  apply();
  return p;
}

// Rune monolith on a stepped base. The rune material is per instance: update(dt, t, { ready }) pulses it
// (calm blue normally, bright gold while a quest reward is waiting).
function MDL_vpQuestStone() {
  const p = MDL_prop('questStone', 5.4, 3.75, 5.4);
  const RING = [];
  for (let i = 1; i < 8; i++) RING.push(i / 8 * MDL_TAU);          // seven small stones; the gap faces +Z
  const key = 'vp:questStone';
  const mesh = MDL_mesh(key, (b) => {
    b.m('stone');
    b.cyl(1.56, 1.7, 0.75, 0, -0.125, 0, 0, MDL_E8, 0, 8);
    b.cyl(1.08, 1.2, 0.26, 0, 0.375, 0, 0, MDL_E8, 0, 8);
    b.box(0.9, 0.12, 0.5, 0, 0.3, 1.25, 0.05, 0, 0);               // offering slab in front
    b.m('rock');
    b.taper(1.12, 0.5, 0.8, 0.5, 2.5, 0, 1.72, 0);
    b.taper(0.8, 0.5, 0.36, 0.42, 0.62, -0.06, 3.27, 0, 0, 0, 0.1);
    b.taper(0.5, 0.44, 0.2, 0.3, 0.42, 0.2, 3.1, 0, 0, 0, -0.5);
    b.taper(1.22, 0.62, 1.1, 0.54, 0.22, 0, 0.6, 0);
    for (let i = 0; i < RING.length; i++) {
      const a = RING[i], q = MDL_rnd(i + 2);
      b.push(Math.sin(a) * 2.45, 0, Math.cos(a) * 2.45, (q - 0.5) * 0.16, a, (MDL_rnd(i + 11) - 0.5) * 0.2);
      b.taper(0.36 + q * 0.1, 0.28, 0.24 + q * 0.06, 0.18, 0.95 + q * 0.3, 0, 0.3 + q * 0.12, 0);
      b.pop();
    }
    b.m('runeBlue');                                               // placeholder: replaced by the per-instance material
    for (const s of [1, -1]) {
      b.push(0, 0, 0, 0, s > 0 ? 0 : Math.PI, 0);
      for (let i = 0; i < 5; i++) MDL_vpRune(b, i + (s > 0 ? 0 : 5), 0, 0.92 + i * 0.4, 0.252, 0.3, 0.045, 0.012);
      b.ring(0.2, 0.024, 0, 3.14, 0.25, MDL_HPI, 0, 0, 12, 3);
      b.beam(-0.2, 3.14, 0.252, 0.2, 3.14, 0.252, 0.04, 0.012);
      b.beam(0, 2.94, 0.252, 0, 3.34, 0.252, 0.04, 0.012);
      b.pop();
    }
    for (const s of [-1, 1]) {                                     // serpent line up the narrow sides
      const pts = [];
      for (let i = 0; i <= 8; i++) { const y = 0.9 + i * 0.27; pts.push(s * (lerp(0.56, 0.4, i / 8.5) + 0.004), y, Math.sin(i * 1.6) * 0.12, 0.018); }
      b.tube(pts, 4, 2, true);
    }
    for (let i = 0; i < RING.length; i++) {
      const a = RING[i], q = MDL_rnd(i + 2);
      b.push(Math.sin(a) * 2.45, 0, Math.cos(a) * 2.45, 0, a, 0);
      MDL_vpRune(b, i + 3, 0, 0.42 + q * 0.1, 0.146, 0.24, 0.035, 0.012);
      b.pop();
    }
  }, false);
  const e = MDL_GEO.get(key), ph = Mats.get('runeBlue');
  const rune = new THREE.MeshLambertMaterial({ color: 0x0a1e30, emissive: 0x2f9dff, emissiveIntensity: 1.0 });
  rune.name = 'vp|questRune';
  mesh.material = e.materials.map((m) => (m === ph ? rune : m));
  mesh.receiveShadow = true;
  const proxy = MDL_shadowProxy('vp:questStone:shadow', (b) => {
    b.taper(1.0, 0.4, 0.7, 0.4, 2.5, 0, 1.72, 0);
    b.taper(0.7, 0.4, 0.3, 0.3, 0.6, -0.06, 3.25, 0);
    b.cyl(1.0, 1.1, 0.5, 0, 0.22, 0, 0, MDL_E8, 0, 8);
  });
  p.group.add(mesh, proxy);
  p.solids.push({ x: 0, z: 0, r: 1.5 });
  for (const a of RING) p.solids.push({ x: Math.sin(a) * 2.45, z: Math.cos(a) * 2.45, r: 0.3 });
  p.anchors.top = { x: 0, y: 3.75, z: 0, ry: 0 };
  p.anchors.front = { x: 0, y: 0, z: 2.4, ry: Math.PI };
  p.runeMaterial = rune;
  const BLUE = new THREE.Color(0x2f9dff), GOLD = new THREE.Color(0xffb52e), CB = new THREE.Color(0x0a1e30), CG = new THREE.Color(0x3a2606);
  let k = 0;
  p.update = (dt, t, st) => {
    dt = dt > 0 ? dt : 0; t = t > 0 ? t : 0;
    k = damp(k, st && st.ready ? 1 : 0, 3, dt);
    rune.emissive.copy(BLUE).lerp(GOLD, k);
    rune.color.copy(CB).lerp(CG, k);
    const calm = 0.95 + Math.sin(t * 1.25) * 0.22, hot = 1.9 + Math.sin(t * 4.4) * 0.75 + Math.sin(t * 9.1) * 0.12;
    rune.emissiveIntensity = lerp(calm, hot, k);
  };
  p.update(0, 0, null);
  return p;
}

function MDL_vpGangplank(o) {
  const L = clamp(o.length > 0 ? +o.length : 4.2, 1, 14), W = clamp(o.width > 0 ? +o.width : 1.2, 0.6, 3);
  const p = MDL_prop('gangplank', W, 0.16, L);
  const mesh = MDL_mesh('vp:gangplank:' + L.toFixed(2) + ':' + W.toFixed(2), (b) => {
    const n = Math.max(2, Math.round(W / 0.3)), pw = W / n;
    b.m('plank');
    for (let i = 0; i < n; i++) b.box(pw - 0.015, 0.06, L + (MDL_rnd(i) - 0.5) * 0.12, -W / 2 + (i + 0.5) * pw, -0.03 - MDL_rnd(i + 7) * 0.008, L / 2);
    b.m(MDL_vpDark());
    for (const s of [-1, 1]) b.box(0.09, 0.1, L - 0.1, s * (W / 2 - 0.1), -0.105, L / 2);
    const nc = Math.max(2, Math.round(L / 0.5));
    for (let i = 0; i <= nc; i++) b.box(W + 0.04, 0.035, 0.07, 0, 0.012, 0.12 + (L - 0.24) * i / nc);
  }, false);
  mesh.receiveShadow = true;
  p.group.add(mesh);
  p.anchors.start = { x: 0, y: 0, z: 0, ry: 0 };
  p.anchors.end = { x: 0, y: 0, z: L, ry: 0 };
  return p;
}

// Palisade run. Straight: { length } along X, centred on the origin, outside = +Z.
// Curved:  { radius, arc (radians) | length (arc length) } — the origin is the RING CENTRE, the run is centred on +Z.
function MDL_vpPalisade(o) {
  const R = o.radius > 0 ? clamp(+o.radius, 4, 400) : 0;
  let L = o.length > 0 ? +o.length : 8;
  if (R && o.arc > 0) L = Math.min(+o.arc, MDL_TAU) * R;
  L = clamp(L, 0.8, R ? MDL_TAU * R : 400);
  const H = 3.4, n = Math.max(2, Math.round(L / 0.345)), step = L / n;
  const px = (s, d) => (R ? Math.sin(s / R) * (R + d) : s), pz = (s, d) => (R ? Math.cos(s / R) * (R + d) : d);
  const p = MDL_prop('palisade', R ? 2 * R * Math.sin(Math.min(MDL_HPI, L / R / 2)) + 0.6 : L, H + 0.36, R ? R * (1 - Math.cos(Math.min(Math.PI, L / R / 2))) + 0.9 : 0.9);
  const mesh = MDL_mesh('vp:palisade:' + L.toFixed(2) + ':' + R.toFixed(2), (b) => {
    b.m('wood');
    for (let i = 0; i < n; i++) {
      const s = -L / 2 + (i + 0.5) * step, q = MDL_rnd(i * 3.1 + 1), q2 = MDL_rnd(i * 7.7 + 5);
      const r = 0.177 + q2 * 0.03, h = H - 0.32 + q * 0.62 - (i % 7 === 3 ? 0.22 : 0), d = (MDL_rnd(i * 1.3) - 0.5) * 0.08;
      const x = px(s, d), z = pz(s, d);
      b.cyl(r * 0.9, r, h + 0.5, x, (h - 1.3) / 2, z, 0, q * 6, 0, 6, true);
      b.cone(r * 0.9, 0.46, x, h - 0.17, z, 0, q * 6, 0, 6);
    }
    // cross rails and support posts on the inside
    const ns = Math.max(1, Math.round(L / 2.4));
    for (let i = 0; i < ns; i++) {
      const s0 = -L / 2 + 0.1 + (L - 0.2) * i / ns, s1 = -L / 2 + 0.1 + (L - 0.2) * (i + 1) / ns;
      for (const y of [1.0, 2.4]) b.limb(px(s0, -0.25), y, pz(s0, -0.25), px(s1, -0.25), y + (i % 2 ? 0.03 : -0.03), pz(s1, -0.25), 0.075, 0.07, 5);
      if (i % 2 === 0) {
        const sm = (s0 + s1) / 2;
        b.limb(px(sm, -0.42), -0.6, pz(sm, -0.42), px(sm, -0.4), 2.7, pz(sm, -0.4), 0.11, 0.095, 5);
        b.limb(px(sm, -1.5), -0.25, pz(sm, -1.5), px(sm, -0.48), 2.1, pz(sm, -0.48), 0.075, 0.07, 5);
      }
    }
  }, true);
  p.group.add(mesh);
  const nc = Math.max(1, Math.ceil(L / 0.7));
  for (let i = 0; i <= nc; i++) { const s = -L / 2 + L * i / nc; p.solids.push({ x: px(s, 0), z: pz(s, 0), r: 0.45 }); }
  const nb = R ? Math.max(1, Math.ceil(L / Math.min(6, R * 0.35))) : 1;
  for (let i = 0; i < nb; i++) {
    const s0 = -L / 2 + L * i / nb, s1 = -L / 2 + L * (i + 1) / nb, sm = (s0 + s1) / 2;
    const cx = (px(s0, 0) + px(s1, 0)) / 2, cz = (pz(s0, 0) + pz(s1, 0)) / 2;
    const hl = Math.sqrt((px(s1, 0) - px(s0, 0)) ** 2 + (pz(s1, 0) - pz(s0, 0)) ** 2) / 2;
    MDL_blocker(p.blockers, cx, 1.75, cz, hl + 0.05, 1.85, 0.3, R ? sm / R : 0, 'palisade');
  }
  return p;
}

// Village gate: two log towers, lintel walkway, open leaves (swung inwards, towards -Z), two banners.
// Passage along Z through the origin, outside = +Z. Clear width ≈ 4.9 m, clear height 4.8 m; outer width 8.8 m.
function MDL_vpGate(o) {
  const hex = typeof o.color === 'number' ? o.color : 0xa8322a;
  const p = MDL_prop('gate', 8.8, 6.7, 3.9);
  const TX = 3.55, HINGE = 2.68, OPEN = 1.5;                       // tower centre, hinge x, leaf swing (rad)
  const mesh = MDL_mesh('vp:gate', (b) => {
    for (const s of [-1, 1]) {
      b.m('wood');
      for (const cx of [-1, 1]) for (const cz of [-1, 1]) {
        const i = (s + 1) * 2 + (cx + 1) + (cz + 1) / 2, h = 6.0 + MDL_rnd(i) * 0.4;
        b.cyl(0.25, 0.29, h + 0.8, s * TX + cx * 0.6, (h - 0.8) / 2, cz * 0.6, 0, i, 0, 7, true);
        b.cone(0.25, 0.6, s * TX + cx * 0.6, h + 0.3, cz * 0.6, 0, i, 0, 7);
      }
      for (const y of [1.3, 3.0, 4.55]) {
        for (const cz of [-1, 1]) b.box(1.5, 0.2, 0.16, s * TX, y, cz * 0.78);
        for (const cx of [-1, 1]) b.box(0.16, 0.2, 1.5, s * TX + cx * 0.78, y, 0);
      }
      b.beam(s * TX - 0.6, 3.1, 0.8, s * TX + 0.6, 4.45, 0.8, 0.13, 0.1);
      b.beam(s * TX + 0.6, 1.4, 0.8, s * TX - 0.6, 2.9, 0.8, 0.13, 0.1);
      b.m('plank');
      b.box(1.2, 5.6, 1.2, s * TX, 2.4, 0);
      b.box(1.7, 0.1, 1.7, s * TX, 5.25, 0);
    }
    // lintel: two heavy beams, plank walkway, stake parapet
    b.m('wood');
    b.cyl(0.2, 0.2, 7.9, 0, 5.0, -0.5, 0, 0, MDL_HPI, 7);
    b.cyl(0.2, 0.2, 9.5, 0, 5.0, 0.5, 0, 0, MDL_HPI, 7);
    for (let i = 0; i < 13; i++) {
      const x = -2.4 + i * 0.4, h = 0.82 + MDL_rnd(i + 30) * 0.22;
      b.cyl(0.09, 0.1, h, x, 5.25 + h / 2, 0.72, 0, 0, 0, 5, true);
      b.cone(0.09, 0.2, x, 5.25 + h + 0.1, 0.72, 0, 0, 0, 5);
    }
    b.limb(-2.75, 5.7, 0.61, 2.75, 5.7, 0.61, 0.05, 0.05, 5);
    for (const s of [-1, 1]) {
      b.m('wood').beam(s * 2.72, 3.9, 0.5, s * 1.75, 4.82, 0.5, 0.16, 0.16);
      b.push(s * 4.6, 4.72, 0.5, 0, 0, -s * 0.5);             // carved dragon heads on the lintel beam ends
      b.push(0, 0, 0, 0, s * MDL_HPI, 0, 1.0);
      MDL_vpDragonPlate(b, 'wood', 'ember', 0.16);
      b.pop(); b.pop();
    }
    b.m('plank');
    b.box(5.5, 0.08, 1.3, 0, 5.24, 0);
    // leaves
    for (const s of [-1, 1]) {
      b.push(s * HINGE, 0, -0.62, 0, s > 0 ? Math.PI - OPEN : OPEN, 0);
      // local: the leaf extends along +X from the hinge
      b.m('plank');
      for (let i = 0; i < 6; i++) b.box(0.405, 4.3 + (i === 0 || i === 5 ? -0.14 : (i === 2 || i === 3 ? 0.12 : 0)), 0.1, 0.22 + i * 0.415, 2.2, 0);
      b.m('wood');
      for (const z of [-0.075, 0.075]) {
        b.box(2.5, 0.2, 0.06, 1.26, 0.8, z);
        b.box(2.5, 0.2, 0.06, 1.26, 3.5, z);
        b.beam(0.14, 0.95, z, 2.4, 3.36, z, 0.18, 0.06);
      }
      b.cyl(0.09, 0.09, 4.5, 0.0, 2.2, 0, 0, 0, 0, 6);
      b.m('ironDark');
      for (const y of [0.8, 3.5]) for (const z of [-0.11, 0.11]) b.box(1.5, 0.11, 0.014, 0.78, y, z);
      b.ring(0.14, 0.022, 2.2, 2.0, s * 0.13, MDL_HPI, 0, 0, 9, 3);
      b.pop();
    }
    b.m('ironDark');
    b.push(0, 5.02, 0.74, 0, 0, 0);
    MDL_vpShield(b, 0.62, 'plank', 'wood', 2, 'ironDark');
    b.pop();
  }, false);
  const banners = MDL_mesh('vp:gateBanners:' + hex, (b) => {
    const A = MDL_vpCloth(hex), B = MDL_vpCream();
    for (const s of [-1, 1]) {
      b.m(A).sheet(3, 4, (u, v, out) => {
        const tail = v === 1 ? Math.abs(u - 0.5) * 0.5 : 0;
        out.set(s * 1.28 + (u - 0.5) * 0.8, -v * 1.42 - tail, Math.sin(v * 2.4) * 0.05);
      }, 1, 1.8);
      b.m(B);
      for (const z of [0.03, -0.03]) {
        b.box(0.8, 0.07, 0.006, s * 1.28, -0.12, z + 0.005);
        MDL_vpRune(b, s > 0 ? 6 : 8, s * 1.28, -1.02, z + 0.03, 0.56, 0.06, 0.008);
      }
    }
  }, false);
  banners.position.set(0, 4.78, 0.74);
  const proxy = MDL_shadowProxy('vp:gate:shadow', (b) => {
    for (const s of [-1, 1]) {
      b.box(1.5, 6.0, 1.5, s * TX, 3.0, 0);
      b.push(s * HINGE, 0, -0.62, 0, s > 0 ? Math.PI - OPEN : OPEN, 0);
      b.box(2.45, 4.2, 0.06, 1.26, 2.1, 0);
      b.pop();
    }
    b.box(5.6, 0.5, 1.2, 0, 5.0, 0);
    b.box(5.2, 0.8, 0.1, 0, 5.6, 0.72);
  });
  p.group.add(mesh, banners, proxy);
  for (const s of [-1, 1]) {
    p.solids.push({ x: s * TX, z: 0, r: 1.08 });
    const ex = s * (HINGE - Math.cos(OPEN) * 2.5), ez = -0.62 - Math.sin(OPEN) * 2.5;
    MDL_chain(p.solids, s * HINGE, -0.62, ex, ez, 0.26, 0.48);
    MDL_blocker(p.blockers, s * TX, 3.1, 0, 0.85, 3.1, 0.85, 0, 'tower');
    MDL_blocker(p.blockers, (s * HINGE + ex) / 2, 2.15, (-0.62 + ez) / 2, 1.25, 2.15, 0.1, s > 0 ? Math.PI - OPEN : OPEN, 'leaf');
  }
  MDL_blocker(p.blockers, 0, 5.45, 0.05, 2.75, 0.65, 0.75, 0, 'lintel');
  p.anchors.passage = { x: 0, y: 0, z: 0, ry: 0 };
  p.anchors.outside = { x: 0, y: 0, z: 3.4, ry: 0 };
  p.anchors.inside = { x: 0, y: 0, z: -3.8, ry: Math.PI };
  p.anchors.torchL = { x: 3.55, y: 0, z: 1.75, ry: 0 };
  p.anchors.torchR = { x: -3.55, y: 0, z: 1.75, ry: 0 };
  const ph = Math.random() * 10;
  p.update = (dt, t) => {
    t = t > 0 ? t : 0;
    banners.rotation.x = 0.04 + Math.sin(t * 1.2 + ph) * 0.06 + Math.sin(t * 2.7 + ph) * 0.02;
  };
  p.update(0, 0);
  return p;
}

// Stepped roof courses (thick thatch / shingle rows) between an eave and a ridge: pt(f, v, out) returns the surface point
// (f = 0 eave .. 1 ridge, v = 0..1 along the eave). Double-sided material: the underside is visible from inside.
function MDL_vpRoof(b, ROOF, NC, nv, pt, sv) {
  for (let k = 0; k < NC; k++) {
    b.m(ROOF).sheet(2, nv, (u, v, out) => {
      pt(u < 0.75 ? k / NC : Math.min(1, (k + 1) / NC + 0.012), v, out);
      if (u > 0.25 && u < 0.75) out.y += 0.12;
    }, 1, sv, 0, k * 0.37);
  }
}

// Mead hall / tavern: 9 × 16 m longhouse, ridge along Z with a bowed ridge line, open gable front (+Z, 4.4 m wide, 3.2 m high),
// crossed dragon-head barge boards on both gables, aisled interior with a long central hearth, tables, benches and a bar.
function MDL_vpTavern() {
  const HW = 4.5, HL = 8, WH = 2.6, R0 = 6.9, RB = 0.75, EX = 5.12, EY = 2.25, ZF = HL + 0.9, ZB = -HL - 0.6;
  const ridge = (z) => { const q = clamp(z / HL, -1, 1); return R0 + RB * (1 - q * q); };
  const roofY = (x, z) => EY + (EX - Math.abs(x)) * (ridge(z) - EY) / EX;
  const PX = 2.85, PZ = [-5.6, -1.9, 1.9, 5.6], TZ = [-3.75, 0, 3.75], KX = [-1.35, 0, 1.35];
  const p = MDL_prop('tavern', 2 * HW, 8.7, 2 * HL);
  const mesh = MDL_mesh('vp:tavern', (b) => {
    const DARK = MDL_vpDark(), ROOF = MDL_vpThatch(), RED = MDL_variant('plank', 0xa8322a, false, 2.4);
    // ── stone footing, threshold, hearth ──
    b.m('stone');
    for (const s of [-1, 1]) {
      b.box(0.36, 1.1, 2 * HL + 0.12, s * (HW - 0.07), -0.1, 0);
      b.box(HW - 2.2 + 0.1, 1.1, 0.42, s * (2.2 + (HW - 2.2) / 2 + 0.05), -0.1, HL - 0.1);
      b.box(0.2, 0.44, 5.2, s * 0.53, 0.15, -0.2);
      for (const z of PZ) b.box(0.46, 0.16, 0.46, s * PX, 0.05, z);
    }
    b.box(2 * HW, 1.1, 0.42, 0, -0.1, -HL + 0.1);
    b.box(4.5, 0.16, 0.6, 0, -0.03, HL - 0.05);
    for (const s of [-1, 1]) {
      b.box(1.26, 0.44, 0.2, 0, 0.15, -0.2 + s * 2.6);
      for (const sx of [-1, 1]) b.cyl(0.19, 0.22, 0.5, sx * 0.56, 0.2, -0.2 + s * 2.62, 0, 0.4, 0, 6);
    }
    // ── plank walls, floor, table tops, benches, bar ──
    b.m('plank');
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) b.box(0.14, WH - 0.4, 1.98, s * (HW - 0.09), 0.43 + (WH - 0.4) / 2, -HL + 1 + i * 2);
      b.box(1.98, WH - 0.4, 0.14, s * 3.5, 0.43 + (WH - 0.4) / 2, HL - 0.09);
    }
    for (let i = 0; i < 4; i++) b.box(2.23, WH - 0.4, 0.14, -3.375 + i * 2.25, 0.43 + (WH - 0.4) / 2, -HL + 0.09);
    b.plate([-4.45, WH - 0.03, 4.45, WH - 0.03, 0, R0 - 0.05], 0.12, 0, 0, 0, 0, -HL + 0.09, 0, MDL_HPI, 0);
    b.plate([-4.45, WH - 0.03, -2.5, WH - 0.03, -2.5, 3.5, 2.5, 3.5, 2.5, WH - 0.03, 4.45, WH - 0.03, 0, R0 - 0.05], 0.12, 0, 0, 0, 0, HL - 0.09, 0, MDL_HPI, 0);
    b.box(2 * HW - 0.5, 0.1, 2 * HL - 0.3, 0, -0.02, 0);
    for (const s of [-1, 1]) {
      for (const tz of TZ) {
        b.box(0.66, 0.07, 2.9, s * 3.6, 0.8, tz);
        b.box(0.3, 0.06, 2.9, s * 4.17, 0.47, tz);
        b.box(0.28, 0.06, 2.6, s * 3.06, 0.47, tz);
        b.sc(1, 0.5, 0.7).sph(0.15, s * 3.62, 0.86, tz + 0.75, 0, 0, 0, 6, 4);                 // loaf
        b.cyl(0.17, 0.12, 0.05, s * 3.58, 0.86, tz - 0.5, 0, 0, 0, 8);                        // platter
      }
    }
    b.box(4.0, 1.0, 0.55, 0, 0.5, -6.05);
    for (const x of KX) {                                             // big kegs on their side behind the bar
      b.push(x, 0.98, -7.28, MDL_HPI, 0, 0);
      b.push(0, -0.5, 0, 0, x * 0.7, 0);
      MDL_vpBarrel(b, 0.42, 1.0, 'plank', 'ironDark');
      b.pop(); b.pop();
    }
    b.push(1.45, 1.3, -6.05, MDL_HPI, 0, 0.3);
    b.push(0, -0.24, 0, 0, 0, 0);
    MDL_vpBarrel(b, 0.2, 0.48, 'plank', 'ironDark');
    b.pop(); b.pop();
    MDL_vpBarrel(b.push(-3.75, 0.03, 7.05, 0, 0.3, 0), 0.34, 0.9, 'plank', 'ironDark');
    b.pop();
    MDL_vpBarrel(b.push(-3.1, 0.03, 7.35, 0, 1.3, 0), 0.3, 0.8, 'plank', 'ironDark');
    b.pop();
    MDL_vpBarrel(b.push(3.7, 0.03, 7.2, 0, 2.3, 0), 0.34, 0.9, 'plank', 'ironDark');
    b.pop();
    // ── timber frame ──
    b.m(DARK);
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 8; i++) b.box(0.24, WH - 0.2, 0.24, s * HW, 0.45 + (WH - 0.2) / 2, -HL + i * 2);
      b.box(0.26, 0.22, ZF - ZB - 0.3, s * (HW - 0.04), WH + 0.1, (ZF + ZB) / 2);
      b.box(0.2, 0.2, ZF - ZB - 0.3, s * PX, 3.82, (ZF + ZB) / 2);
      b.box(0.34, 3.3, 0.34, s * 2.37, 1.6, HL);
      b.box(2.25, 0.22, 0.2, s * 3.5, WH + 0.1, HL + 0.02);
      for (const z of PZ) {
        b.box(0.24, 3.75, 0.24, s * PX, 1.9, z);
        b.beam(s * PX, 2.7, z, s * (PX - 0.75), 3.4, z, 0.12, 0.12);
        b.box(1.5, 0.14, 0.14, s * 3.62, 2.95, z);
      }
      for (const z of [ZB + 0.3, -7, -5.6, -3.75, -1.9, 0, 1.9, 3.75, 5.6, 7, ZF - 0.4]) {
        b.beam(s * (HW - 0.03), roofY(HW, z) - 0.29, z, s * 0.06, ridge(z) - 0.29, z, 0.13, 0.13);
      }
    }
    for (const x of [-2.25, 0, 2.25]) b.box(0.2, WH - 0.2, 0.2, x, 0.45 + (WH - 0.2) / 2, -HL);
    b.box(2 * HW + 0.3, 0.22, 0.2, 0, WH + 0.1, -HL - 0.02);
    b.box(5.5, 0.38, 0.38, 0, 3.4, HL);
    b.box(0.2, 0.2, ZF - ZB - 0.3, 0, R0 - 0.42, (ZF + ZB) / 2);
    for (const z of PZ) b.box(2 * PX + 0.5, 0.22, 0.2, 0, 3.46, z);
    // front gable carving: king post, sun wheel, struts
    b.box(0.2, R0 - 3.7, 0.12, 0, (R0 + 3.5) / 2, HL + 0.03);
    b.ring(0.56, 0.065, 0, 4.85, HL + 0.06, MDL_HPI, 0, 0, 12, 4);
    b.box(1.18, 0.1, 0.08, 0, 4.85, HL + 0.05);
    for (const s of [-1, 1]) {
      b.beam(s * 2.6, 3.62, HL + 0.03, s * 0.12, 5.95, HL + 0.03, 0.14, 0.1);
      b.beam(s * 2.37, 2.7, HL + 0.06, s * 1.75, 3.24, HL + 0.06, 0.16, 0.16);
    }
    b.box(0.2, R0 - WH - 0.3, 0.12, 0, (R0 + WH) / 2 - 0.05, -HL - 0.03);
    b.ring(0.52, 0.06, 0, 4.7, -HL - 0.06, MDL_HPI, 0, 0, 12, 4);
    for (const s of [-1, 1]) b.beam(s * 3.3, WH + 0.25, -HL - 0.03, s * 0.12, 5.6, -HL - 0.03, 0.14, 0.1);
    // ridge cap following the bow, smoke louvre
    const cap = [];
    for (let i = 0; i <= 10; i++) { const z = lerp(ZB - 0.05, ZF + 0.05, i / 10); cap.push(0, ridge(z) + 0.05, z, 0.13); }
    b.tube(cap, 6, 1, true);
    for (const s of [-1, 1]) for (const z of [-1.15, 1.15]) b.box(0.1, 0.62, 0.1, s * 0.34, ridge(z) + 0.24, z);
    // crossed barge boards with carved dragon heads on both gables
    const m0 = (R0 - EY) / EX;
    for (const gz of [ZF - 0.06, ZB + 0.06]) {
      for (const s of [-1, 1]) {
        const zz = gz + s * 0.055;
        b.m(DARK).beam(s * (EX + 0.2), EY - 0.15, zz, -s * 0.95, R0 + 0.95 * m0, zz, 0.3, 0.1);
        b.push(-s * 0.9, R0 + 0.9 * m0 - 0.08, zz, 0, 0, s * 0.5);
        b.push(0, 0, 0, 0, -s * MDL_HPI, 0, 0.95);
        MDL_vpDragonPlate(b, DARK, 'ember', 0.1);
        b.pop(); b.pop();
      }
    }
    b.m(DARK);
    // trestles, bench legs, mugs, bar top, keg rack, hearth logs
    for (const s of [-1, 1]) {
      for (const tz of TZ) {
        for (const e of [-1.05, 1.05]) {
          const x = s * 3.6, z = tz + e;
          b.box(0.56, 0.07, 0.1, x, 0.735, z);
          b.beam(x - 0.27, 0, z, x - 0.09, 0.72, z, 0.09, 0.09);
          b.beam(x + 0.27, 0, z, x + 0.09, 0.72, z, 0.09, 0.09);
          b.box(0.26, 0.44, 0.08, s * 4.17, 0.22, z);
          b.box(0.24, 0.44, 0.08, s * 3.06, 0.22, tz + e * 0.9);
        }
        b.box(0.07, 0.07, 2.1, s * 3.6, 0.32, tz);
        for (let i = 0; i < 4; i++) {
          const mx = s * (3.6 + ((i % 2) ? 0.17 : -0.17)), mz = tz - 1.05 + i * 0.62 + (i % 2) * 0.1;
          b.cyl(0.05, 0.045, 0.13, mx, 0.9, mz, 0, 0, 0, 7);
          b.ring(0.035, 0.009, mx, 0.9, mz + 0.06, 0, 0, MDL_HPI, 6, 3);
        }
        b.cyl(0.035, 0.045, 0.06, s * 3.6, 0.865, tz + 0.12, 0, 0, 0, 6);
      }
    }
    b.box(4.3, 0.08, 0.82, 0, 1.04, -6.05);
    b.box(4.0, 0.12, 0.14, 0, 0.5, -6.95);
    b.box(4.0, 0.12, 0.14, 0, 0.5, -7.6);
    for (const x of [-1.9, 1.9]) { b.box(0.14, 0.5, 0.14, x, 0.22, -6.95); b.box(0.14, 0.5, 0.14, x, 0.22, -7.6); }
    for (const x of [-1.3, -0.9, -0.2, 0.5]) {
      b.cyl(0.055, 0.05, 0.14, x, 1.15, -6.0 + Math.sin(x * 5) * 0.14, 0, 0, 0, 7);
      b.ring(0.038, 0.01, x + 0.062, 1.15, -6.0 + Math.sin(x * 5) * 0.14, MDL_HPI, 0, 0, 6, 3);
    }
    b.lathe([0.08, 0, 0.14, 0.09, 0.15, 0.22, 0.08, 0.33, 0.07, 0.4, 0.1, 0.44], 8, -0.55, 1.08, -6.2, 0, 0, 0);
    b.box(0.5, 0.1, 0.36, 1.45, 1.12, -6.05);
    for (let i = 0; i < 7; i++) {
      const z = -2.3 + i * 0.7, q = MDL_rnd(i + 70) - 0.5;
      b.limb(-0.3 + q * 0.2, 0.38, z - 0.18, 0.3 + q * 0.2, 0.47 + (i % 2) * 0.07, z + 0.24, 0.085, 0.07, 6);
    }
    b.cyl(0.29, 0.29, 0.02, 0, 1.07, 1.9, 0, 0, 0, 9);                                       // stew in the cauldron
    // ── roof: stepped courses (double-sided, seen from inside too) ──
    for (const s of [-1, 1]) {
      MDL_vpRoof(b, ROOF, 8, 10, (f, v, out) => { const z = lerp(ZB, ZF, v); out.set(s * lerp(EX, 0, f), lerp(EY, ridge(z), f), z); }, 21);
      b.box(0.82, 0.07, 2.9, s * 0.33, ridge(0) + 0.42, 0, 0, 0, -s * 0.72);
    }
    // ── iron: cauldron, chain, sconces, shield fittings ──
    b.m('ironDark');
    b.lathe([0.06, 0.66, 0.25, 0.72, 0.34, 0.9, 0.31, 1.08, 0.335, 1.12], 9, 0, 0, 1.9, 0, 0, 0);
    b.ring(0.32, 0.016, 0, 1.14, 1.9, MDL_HPI, 0, 0, 10, 3);
    b.limb(0, 1.46, 1.9, 0, 3.36, 1.9, 0.016, 0.016, 4);
    for (const s of [-1, 1]) {
      for (const z of PZ) {
        b.limb(s * (PX - 0.11), 2.18, z, s * (PX - 0.32), 2.3, z, 0.016, 0.016, 4);
        b.cyl(0.07, 0.04, 0.09, s * (PX - 0.32), 2.34, z, 0, 0, 0, 6, true);
      }
      b.limb(s * 2.37, 2.3, HL + 0.17, s * 2.37, 2.42, HL + 0.36, 0.018, 0.018, 4);
      b.cyl(0.08, 0.045, 0.1, s * 2.37, 2.46, HL + 0.36, 0, 0, 0, 6, true);
    }
    // ── painted shields: three per side wall inside, two beside the door ──
    for (const s of [-1, 1]) {
      for (let i = 0; i < TZ.length; i++) {
        b.push(s * (HW - 0.2), 1.92, TZ[i], 0, -s * MDL_HPI, 0);
        MDL_vpShield(b, 0.42, RED, 'plank', 1 + ((i + (s > 0 ? 1 : 0)) % 2), 'ironDark');
        b.pop();
      }
      b.push(s * 3.5, 1.72, HL + 0.02, 0, 0, s * 0.3);
      MDL_vpShield(b, 0.5, RED, 'plank', s > 0 ? 2 : 1, 'ironDark');
      b.pop();
    }
    // ── embers: hearth bed, sconces ──
    b.m('ember');
    b.box(0.88, 0.14, 5.0, 0, 0.26, -0.2);
    for (let i = 0; i < 9; i++) b.sc(1.3, 0.6, 1).sph(0.16, (MDL_rnd(i + 50) - 0.5) * 0.5, 0.34, -2.4 + i * 0.55, 0, i, 0, 5, 3);
    for (const s of [-1, 1]) {
      for (const z of PZ) b.sc(1, 1.25, 1).sph(0.062, s * (PX - 0.32), 2.4, z, 0, 0, 0, 5, 4);
      b.sc(1, 1.25, 1).sph(0.075, s * 2.37, 2.53, HL + 0.36, 0, 0, 0, 5, 4);
    }
  }, false);
  mesh.receiveShadow = true;
  const proxy = MDL_shadowProxy('vp:tavern:shadow', (b) => {
    for (const s of [-1, 1]) {
      b.sheet(1, 6, (u, v, out) => {                          // front faces point down / inwards
        const z = lerp(ZB + 0.12, ZF - 0.12, v), x = lerp(s > 0 ? 0 : -(EX - 0.12), s > 0 ? EX - 0.12 : 0, u);
        out.set(x, roofY(x, z) - 0.2, z);
      });
      b.box(0.12, WH + 0.5, 2 * HL - 0.3, s * (HW - 0.09), (WH - 0.5) / 2, 0);
      b.box(2.15, WH + 0.5, 0.12, s * 3.42, (WH - 0.5) / 2, HL - 0.09);
    }
    b.box(2 * HW - 0.3, WH + 0.5, 0.12, 0, (WH - 0.5) / 2, -HL + 0.09);
    b.plate([-4.3, WH - 0.1, 4.3, WH - 0.1, 0, R0 - 0.3], 0.1, 0, 0, 0, 0, -HL + 0.09, 0, MDL_HPI, 0);
    b.plate([-4.3, WH - 0.1, -2.5, WH - 0.1, -2.5, 3.5, 2.5, 3.5, 2.5, WH - 0.1, 4.3, WH - 0.1, 0, R0 - 0.3], 0.1, 0, 0, 0, 0, HL - 0.09, 0, MDL_HPI, 0);
  });
  // two flame clusters along the hearth
  const ROW = [
    0, 0, -0.8, 0.2, 0.86, 0.03, 0.06, 0, 0, 0.02, -0.8, 0.11, 0.52, 0, 0.03, 1,
    0.08, 0, -0.25, 0.22, 1.02, -0.05, 0.02, 0, 0.06, 0.02, -0.25, 0.12, 0.62, 0, 0, 1,
    -0.1, 0, 0.3, 0.19, 0.8, 0.06, -0.04, 0, -0.08, 0.02, 0.3, 0.1, 0.5, 0, 0, 1,
    0.04, 0, 0.85, 0.17, 0.66, -0.03, 0.08, 0,
    -0.2, 0, -0.55, 0.11, 0.45, -0.1, 0, 0, 0.22, 0, 0.55, 0.1, 0.42, 0.1, 0, 0
  ];
  const fA = MDL_flameMesh('vp:flameRow', ROW), fB = MDL_flameMesh('vp:flameRow', ROW);
  fA.position.set(0, 0.36, -1.45);
  fB.position.set(0, 0.36, 0.45);
  fB.rotation.y = Math.PI;
  p.group.add(mesh, proxy, fA, fB);
  p.flames.push(fA, fB);
  // ── collision ──
  for (const s of [-1, 1]) {
    MDL_chain(p.solids, s * (HW - 0.08), -HL + 0.1, s * (HW - 0.08), HL - 0.1, 0.45, 0.7);
    MDL_chain(p.solids, s * 2.85, HL - 0.1, s * 3.8, HL - 0.1, 0.45, 0.7);
    for (const z of PZ) p.solids.push({ x: s * PX, z, r: 0.25 });
    for (const tz of TZ) MDL_chain(p.solids, s * 3.6, tz - 1.2, s * 3.6, tz + 1.2, 0.5, 0.7);
  }
  MDL_chain(p.solids, -HW + 0.7, -HL + 0.1, HW - 0.7, -HL + 0.1, 0.45, 0.7);
  MDL_chain(p.solids, 0, -2.5, 0, 2.1, 0.62, 0.75);
  MDL_chain(p.solids, -1.8, -6.05, 1.8, -6.05, 0.48, 0.72);
  for (const x of KX) p.solids.push({ x, z: -7.2, r: 0.55 });
  p.solids.push({ x: -3.75, z: 7.05, r: 0.38 }, { x: -3.1, z: 7.35, r: 0.34 }, { x: 3.7, z: 7.2, r: 0.38 });
  // ── camera / arrow blockers: walls, gables, roof as a staircase of boxes (nothing across the doorway) ──
  const B = p.blockers, zc = (ZF + ZB) / 2, hzR = (ZF - ZB) / 2, X1 = 3.42, X2 = 1.7;
  const y1a = roofY(X1, HL), y1b = roofY(X1, 0), y2a = roofY(X2, HL), y2b = roofY(X2, 0), yTop = ridge(0) + 0.2;
  for (const s of [-1, 1]) {
    MDL_blocker(B, s * (HW - 0.07), 1.35, 0, 0.13, 1.35, HL, 0, 'wall');
    MDL_blocker(B, s * 3.36, 1.63, HL - 0.09, 1.16, 1.63, 0.12, 0, 'wall');
    MDL_blocker(B, s * (X1 + EX) / 2, (EY + y1b) / 2, zc, (EX - X1) / 2, (y1b - EY) / 2, hzR, 0, 'roof');
    MDL_blocker(B, s * (X2 + X1) / 2, (y1a + y2b) / 2, zc, (X1 - X2) / 2, (y2b - y1a) / 2, hzR, 0, 'roof');
  }
  MDL_blocker(B, 0, (y2a + yTop) / 2, zc, X2, (yTop - y2a) / 2, hzR, 0, 'roof');
  MDL_blocker(B, 0, 1.35, -HL + 0.09, HW, 1.35, 0.12, 0, 'wall');
  MDL_blocker(B, 0, (WH + y1a) / 2, -HL + 0.09, X1, (y1a - WH) / 2, 0.12, 0, 'gable');
  MDL_blocker(B, 0, (y1a + y2a) / 2, -HL + 0.09, X2, (y2a - y1a) / 2, 0.12, 0, 'gable');
  MDL_blocker(B, 0, (3.25 + y1a) / 2, HL - 0.09, X1, (y1a - 3.25) / 2, 0.12, 0, 'gable');
  MDL_blocker(B, 0, (y1a + y2a) / 2, HL - 0.09, X2, (y2a - y1a) / 2, 0.12, 0, 'gable');
  // ── anchors ──
  p.anchors.npc = { x: 0, y: 0, z: -4.3, ry: 0 };
  p.anchors.hearth = { x: 0, y: 0.4, z: -0.2, ry: 0 };
  p.anchors.door = { x: 0, y: 0, z: HL, ry: 0 };
  p.anchors.inside = { x: 0, y: 0, z: 5.2, ry: Math.PI };
  p.anchors.bar = { x: 0, y: 0, z: -5.3, ry: Math.PI };
  const ph = Math.random() * 20;
  p.update = (dt, t) => {
    t = t > 0 ? t : 0;
    MDL_flicker(fA, t, 1, ph, false);
    MDL_flicker(fB, t, 1, ph + 2.6, false);
  };
  p.update(0, 0);
  return p;
}

// Smithy: open-sided timber shed (6 × 6 m, gable towards +Z) with a stone forge and chimney, bellows, anvil on a stump with a
// glowing workpiece, quench barrel, tool wall and a work bench with finished arms.
function MDL_vpSmithy() {
  const HS = 2.9, EX = 3.5, EY = 2.42, RY = 4.4, ZF = 3.55, ZB = -3.35;
  const roofY = (x) => EY + (EX - Math.abs(x)) * (RY - EY) / EX;
  const AX = 0.55, AZ = 0.45;                                      // anvil
  const p = MDL_prop('smithy', 2 * HS, 5.3, 2 * HS);
  const mesh = MDL_mesh('vp:smithy', (b) => {
    const DARK = MDL_vpDark(), ROOF = MDL_vpThatch();
    // ── stone: floor flags, forge, chimney ──
    b.m('stone');
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {       // flagstone floor
      const q = MDL_rnd(i * 5 + j);
      b.box(1.08 + q * 0.08, 0.5, 1.08 + MDL_rnd(i + j * 7) * 0.08, -2.4 + i * 1.2, -0.22 + q * 0.03, -2.4 + j * 1.2, 0, (q - 0.5) * 0.12, 0);
    }
    b.cyl(0.4, 0.4, 0.14, 2.05, 0.6, 1.9, MDL_HPI, 0, 0, 12);       // grindstone wheel
    b.box(1.9, 1.5, 1.3, -1.45, 0.25, -2.05);
    b.box(2.0, 0.14, 1.4, -1.45, 0.93, -2.05);
    b.box(1.9, 1.05, 0.3, -1.45, 1.5, -2.6);
    for (const s of [-1, 1]) b.box(0.3, 1.05, 0.9, -1.45 + s * 0.8, 1.5, -2.25);
    b.taper(1.9, 1.3, 0.8, 0.75, 1.3, -1.45, 2.65, -2.1);
    b.box(0.8, 1.9, 0.75, -1.45, 4.2, -2.1);
    b.box(0.96, 0.16, 0.9, -1.45, 5.18, -2.1);
    b.cyl(0.42, 0.46, 0.1, 2.05, 0.08, 1.9, 0, 0, 0, 8);            // grindstone base
    // ── planks: back wall, left half wall, bench, barrel, bellows boards ──
    b.m('plank');
    for (let i = 0; i < 3; i++) b.box(1.92, 2.5, 0.12, -1.93 + i * 1.93, 1.25, -HS + 0.06);
    b.plate([-2.85, 2.5, 2.85, 2.5, 0, RY - 0.42], 0.1, 0, 0, 0, 0, -HS + 0.06, 0, MDL_HPI, 0);
    for (let i = 0; i < 3; i++) b.box(0.12, 1.25, 1.9, -HS + 0.06, 0.62, -1.93 + i * 1.93);
    b.box(1.5, 0.08, 0.75, 2.0, 0.9, -2.4);
    b.box(1.4, 0.05, 0.6, 2.0, 0.35, -2.4);
    MDL_vpBarrel(b.push(2.2, 0.03, -0.75, 0, 0.4, 0), 0.36, 0.85, 'plank', 'iron');
    b.pop();
    b.m('plank');
    b.push(0.3, 0.98, -2.15, 0, MDL_HPI + 0.25, 0);                 // bellows: nozzle towards -X (the forge)
    b.taper(0.7, 0.06, 0.2, 0.06, 0.95, 0, 0.0, 0, MDL_HPI, 0, 0);
    b.taper(0.7, 0.06, 0.2, 0.06, 0.95, 0, 0.3, 0.02, MDL_HPI - 0.3, 0, 0);
    b.pop();
    // ── dark timber ──
    b.m(DARK);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) b.box(0.26, 2.6, 0.26, sx * HS, 1.3, sz * HS);
      b.box(0.26, 2.6, 0.26, sx * HS, 1.3, 0);
      b.box(0.24, 0.22, ZF - ZB - 0.2, sx * (HS + 0.02), 2.62, (ZF + ZB) / 2);
      for (const z of [ZB + 0.25, -1.45, 0, 1.45, ZF - 0.3]) b.beam(sx * (HS + 0.1), roofY(HS + 0.1) - 0.28, z, sx * 0.05, RY - 0.28, z, 0.12, 0.12);
      for (const sz of [-1, 1]) b.beam(sx * HS, 1.9, sz * HS, sx * (HS - 0.75), 2.55, sz * HS, 0.13, 0.13);
      b.beam(sx * HS, 1.9, 0.14, sx * HS, 2.55, 0.8, 0.13, 0.13);
      b.beam(sx * HS, 1.9, -0.14, sx * HS, 2.55, -0.8, 0.13, 0.13);
    }
    for (const z of [-HS, 0, HS]) b.box(2 * HS + 0.5, 0.22, 0.22, 0, 2.62, z);
    b.box(0.18, RY - 2.9, 0.14, 0, (RY + 2.5) / 2 - 0.2, HS);
    b.box(0.18, 0.18, ZF - ZB - 0.2, 0, RY - 0.42, (ZF + ZB) / 2);
    const m0 = (RY - EY) / EX;
    for (const s of [-1, 1]) {                                      // crossed barge boards on the front gable
      b.beam(s * (EX + 0.15), EY - 0.12, ZF - 0.05 + s * 0.05, -s * 0.6, RY + 0.6 * m0, ZF - 0.05 + s * 0.05, 0.24, 0.09);
      b.beam(s * (EX + 0.15), EY - 0.12, ZB + 0.05 + s * 0.05, -s * 0.3, RY + 0.3 * m0, ZB + 0.05 + s * 0.05, 0.24, 0.09);
    }
    b.cyl(0.34, 0.38, 0.62, AX, 0.3, AZ, 0, 0.3, 0, 8);            // anvil stump
    b.box(0.1, 1.3, 0.1, 0.05, 0.4, -1.75);                         // bellows stand + lever
    b.box(0.1, 1.3, 0.1, 0.55, 0.4, -2.45);
    b.limb(0.3, 1.02, -2.12, 0.3, 1.02, -2.12 + 0.001, 0.05, 0.05, 5);
    b.limb(-0.25, 1.75, -2.3, 1.3, 1.45, -1.85, 0.035, 0.03, 5);
    b.limb(1.3, 1.45, -1.85, 1.3, 1.05, -1.85, 0.02, 0.02, 4);
    for (let i = 0; i < 5; i++) {                                   // bellows folds
      const f = i / 4;
      b.push(0.3, 0.98, -2.15, 0, MDL_HPI + 0.25, 0);
      b.box(lerp(0.2, 0.66, f), 0.05 + f * 0.24, 0.05, 0, 0.03 + f * 0.11, -0.4 + f * 0.75);
      b.pop();
    }
    for (const x of [1.35, 2.65]) for (const z of [-2.7, -2.1]) b.box(0.09, 0.9, 0.09, x, 0.45, z);
    b.limb(-HS + 0.12, 1.95, -2.6, -HS + 0.12, 1.95, 2.6, 0.04, 0.04, 5);      // tool rail on the left wall
    b.box(0.16, 0.1, 5.6, -HS + 0.06, 1.3, 0);
    // tool handles
    for (let i = 0; i < 5; i++) b.limb(-HS + 0.2, 1.9, -1.9 + i * 0.85, -HS + 0.22, 1.25 + (i % 2) * 0.12, -1.9 + i * 0.85, 0.02, 0.022, 5);
    b.limb(AX + 0.28, 0.66, AZ - 0.34, AX + 0.42, 1.0, AZ - 0.5, 0.022, 0.022, 5);          // sledge leaning on the stump
    for (const s of [-1, 1]) { b.box(0.09, 0.72, 0.09, 2.05, 0.36, 1.9 + s * 0.14); }             // grindstone frame
    b.limb(2.05, 0.6, 1.7, 2.05, 0.6, 2.2, 0.025, 0.025, 5);
    b.limb(2.05, 0.6, 2.2, 2.05, 0.75, 2.26, 0.02, 0.02, 4);
    b.sc(1, 0.55, 1).sph(0.4, 2.3, 0.1, -1.75, 0, 0, 0, 7, 4);                             // charcoal heap
    b.sc(1, 0.6, 1).sph(0.3, 1.75, 0.08, -1.55, 0, 0, 0, 6, 4);
    // ── roof ──
    for (const s of [-1, 1]) MDL_vpRoof(b, ROOF, 5, 2, (f, v, out) => out.set(s * lerp(EX, 0, f), lerp(EY, RY, f), lerp(ZB, ZF, v)), 8.6);
    // ── iron: anvil, tools, arms ──
    b.m('iron');
    b.push(AX, 0.61, AZ, 0, 0.3, 0, 1.3);
    b.taper(0.34, 0.24, 0.2, 0.16, 0.14, 0, 0.07, 0);
    b.box(0.14, 0.1, 0.16, 0, 0.18, 0);
    b.box(0.52, 0.12, 0.2, 0.02, 0.29, 0);
    b.cone(0.085, 0.3, -0.38, 0.3, 0, 0, 0, MDL_HPI, 6);
    b.box(0.1, 0.07, 0.2, 0.3, 0.3, 0);
    b.pop();
    for (let i = 0; i < 5; i++) {                                   // hammer heads / tongs on the wall rail
      const z = -1.9 + i * 0.85, y = 1.22 + (i % 2) * 0.12;
      if (i % 2) { b.limb(-HS + 0.2, y + 0.03, z - 0.02, -HS + 0.22, y - 0.32, z - 0.07, 0.012, 0.012, 4); b.limb(-HS + 0.2, y + 0.03, z + 0.02, -HS + 0.22, y - 0.32, z + 0.07, 0.012, 0.012, 4); }
      else b.box(0.08, 0.09, 0.22, -HS + 0.22, y, z);
    }
    b.box(0.09, 0.1, 0.24, AX + 0.44, 1.03, AZ - 0.52, 0.5, 0.3, 0);                         // sledge head
    b.limb(0.3, 1.0, -2.15, -0.42, 1.02, -2.05, 0.05, 0.03, 6);                              // bellows nozzle
    b.ring(0.37, 0.012, 2.2, 0.9, -0.75, 0, 0, 0, 10, 3);
    b.cyl(0.33, 0.33, 0.02, 2.2, 0.8, -0.75, 0, 0, 0, 10);                                   // water in the quench barrel
    // finished arms on the bench and the back wall: swords, axe heads, helmet, ingots
    for (let i = 0; i < 3; i++) {
      const x = 1.55 + i * 0.42;
      b.taper(0.07, 0.014, 0.035, 0.008, 0.85, x, 1.75, -HS + 0.16, 0, 0, Math.PI);
      b.box(0.2, 0.035, 0.035, x, 2.2, -HS + 0.16);
      b.cyl(0.018, 0.018, 0.14, x, 2.29, -HS + 0.16, 0, 0, 0, 5);
    }
    b.sc(1, 1.05, 1.1).dome(0.14, 1.6, 0.95, -2.3, 0, 0, 0, 8, 3);
    b.box(0.02, 0.1, 0.02, 1.6, 0.98, -2.15);
    for (let i = 0; i < 4; i++) b.box(0.22, 0.05, 0.08, 2.25 + (i % 2) * 0.05, 0.965 + (i >> 1) * 0.05, -2.5 + (i % 2) * 0.1, 0, 0.2 * i, 0);
    b.plate([-0.02, 0, 0.09, 0.02, 0.2, 0.1, 0.22, -0.08, 0.1, -0.02, -0.02, -0.06], 0.03, 0.1, 0.22, 2.35, 0.97, -2.2, MDL_HPI, 0.5, 0);
    for (const s of [-1, 1]) {
      b.push(s * 0.95, 3.05, HS + 0.14, 0, 0, s * 0.2);
      MDL_vpShield(b, 0.4, 'plank', DARK, 2, 'iron');
      b.pop();
    }
    b.ring(0.3, 0.03, 0, 3.4, HS + 0.14, MDL_HPI, 0, 0, 10, 3);                              // horseshoe-like ring + hammer sign
    b.box(0.09, 0.5, 0.05, 0, 3.4, HS + 0.14, 0, 0, 0.6);
    b.box(0.26, 0.12, 0.07, 0.14, 3.6, HS + 0.14, 0, 0, 0.6);
    // ── embers: forge bed, glowing workpiece on the anvil, hot iron in the fire ──
    b.m('ember');
    b.box(1.5, 0.1, 0.9, -1.45, 1.0, -2.0);
    for (let i = 0; i < 7; i++) b.sc(1.2, 0.6, 1).sph(0.15, -2.0 + (i % 4) * 0.36 + MDL_rnd(i) * 0.1, 1.07, -2.2 + (i >> 2) * 0.36 + MDL_rnd(i + 5) * 0.1, 0, i, 0, 5, 3);
    b.push(AX, 0.61, AZ, 0, 0.3, 0, 1.3);
    b.taper(0.075, 0.03, 0.04, 0.014, 0.62, 0.1, 0.375, 0.02, MDL_HPI, 0.9, 0);
    b.pop();
    b.box(0.05, 0.03, 0.5, -1.0, 1.1, -1.7, 0.15, 0.4, 0);
  }, false);
  mesh.receiveShadow = true;
  const proxy = MDL_shadowProxy('vp:smithy:shadow', (b) => {
    for (const s of [-1, 1]) {
      b.sheet(1, 1, (u, v, out) => {
        const x = lerp(s > 0 ? 0 : -(EX - 0.1), s > 0 ? EX - 0.1 : 0, u);
        out.set(x, roofY(x) - 0.2, lerp(ZB + 0.1, ZF - 0.1, v));
      });
    }
    b.box(2 * HS, 2.6, 0.1, 0, 1.3, -HS + 0.06);
    b.plate([-2.8, 2.5, 2.8, 2.5, 0, RY - 0.55], 0.08, 0, 0, 0, 0, -HS + 0.06, 0, MDL_HPI, 0);
    b.box(0.1, 1.2, 2 * HS, -HS + 0.06, 0.6, 0);
    b.box(0.7, 1.7, 0.65, -1.45, 4.3, -2.1);
    b.box(1.7, 1.3, 1.1, -1.45, 0.4, -2.05);
  });
  const flame = MDL_flameMesh('vp:flame', MDL_FLAME_STD);
  flame.position.set(-1.5, 1.08, -2.05);
  p.group.add(mesh, proxy, flame);
  p.flames.push(flame);
  // collision: posts, back wall, low left wall, forge, bellows, anvil, quench barrel, bench, grindstone
  for (const sx of [-1, 1]) for (const z of [-HS, 0, HS]) if (!(sx < 0 || z === -HS)) p.solids.push({ x: sx * HS, z, r: 0.24 });
  MDL_chain(p.solids, -HS + 0.25, -HS + 0.1, HS - 0.1, -HS + 0.1, 0.45, 0.7);
  MDL_chain(p.solids, -HS + 0.1, -HS + 0.8, -HS + 0.1, HS - 0.1, 0.4, 0.66);
  p.solids.push({ x: -1.9, z: -2.0, r: 0.8 }, { x: -1.0, z: -2.0, r: 0.8 }, { x: 0.25, z: -2.15, r: 0.55 }, { x: AX, z: AZ, r: 0.45 },
    { x: 2.2, z: -0.75, r: 0.42 }, { x: 1.65, z: -2.35, r: 0.5 }, { x: 2.35, z: -2.35, r: 0.5 }, { x: 2.05, z: 1.9, r: 0.45 });
  const B = p.blockers, zc = (ZF + ZB) / 2, hz = (ZF - ZB) / 2;
  MDL_blocker(B, 0, 1.3, -HS + 0.06, HS, 1.3, 0.12, 0, 'wall');
  MDL_blocker(B, 0, 3.05, -HS + 0.06, 1.75, 0.55, 0.12, 0, 'gable');
  MDL_blocker(B, -HS + 0.06, 0.62, 0, 0.12, 0.62, HS, 0, 'wall');
  for (const s of [-1, 1]) MDL_blocker(B, s * 2.62, (EY + roofY(1.75)) / 2, zc, 0.88, (roofY(1.75) - EY) / 2, hz, 0, 'roof');
  MDL_blocker(B, 0, (roofY(1.75) + RY + 0.2) / 2, zc, 1.75, (RY + 0.2 - roofY(1.75)) / 2, hz, 0, 'roof');
  MDL_blocker(B, -1.45, 2.6, -2.1, 0.95, 2.6, 0.65, 0, 'forge');
  p.anchors.npc = { x: AX, y: 0, z: AZ - 0.95, ry: 0 };
  p.anchors.anvil = { x: AX, y: 1.07, z: AZ, ry: 0 };
  p.anchors.forge = { x: -1.45, y: 1.1, z: -2.0, ry: 0 };
  p.anchors.front = { x: AX, y: 0, z: 2.3, ry: Math.PI };
  const ph = Math.random() * 20;
  p.update = (dt, t) => { MDL_flicker(flame, t > 0 ? t : 0, 0.62, ph, true); };
  p.update(0, 0);
  return p;
}

// Stable: lean-to shelter (6 × 5 m, open towards +Z) behind a fenced pen (9 × 8 m) with a gate in the front fence.
// Footprint 9 × 13 m, origin in its centre.
function MDL_vpStable() {
  const SX = 3, SZ0 = -6.5, SZ1 = -1.5, PXh = 4.5, PZ1 = 6.5, GW = 1.3;        // shelter half width / depth range, pen half width, pen front, gate half width
  const roofY = (z) => lerp(2.05, 3.25, (z - (SZ0 - 0.5)) / (SZ1 + 0.7 - (SZ0 - 0.5)));
  const p = MDL_prop('stable', 2 * PXh, 4.1, PZ1 - SZ0);
  const fence = [];                                                 // [x0, z0, x1, z1]
  fence.push([-PXh, SZ1, -PXh, PZ1], [PXh, SZ1, PXh, PZ1], [-PXh, PZ1, -GW, PZ1], [GW, PZ1, PXh, PZ1], [-PXh, SZ1, -SX, SZ1], [SX, SZ1, PXh, SZ1]);
  const mesh = MDL_mesh('vp:stable', (b) => {
    const DARK = MDL_vpDark(), ROOF = MDL_vpThatch();
    // ── plank walls of the shelter, trough, stall partition ──
    b.m('plank');
    for (let i = 0; i < 3; i++) b.box(1.96, 2.05, 0.12, -2 + i * 2, 0.95, SZ0 + 0.06);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 2; i++) b.box(0.12, 2.05, 2.42, s * (SX - 0.06), 0.95, SZ0 + 1.25 + i * 2.5);
      b.plate([SZ0, 1.95, SZ1, 1.95, SZ1, roofY(SZ1) - 0.25, SZ0, roofY(SZ0) - 0.25], 0.1, 0, 0, s * (SX - 0.06), 0, 0);
    }
    b.box(0.08, 1.2, 2.6, 0, 0.6, SZ0 + 1.4);
    b.push(-3.2, 0, 2.2, 0, 0.0, 0);                               // water trough
    b.box(0.6, 0.06, 2.2, 0, 0.2, 0);
    for (const s of [-1, 1]) { b.box(0.06, 0.4, 2.2, s * 0.3, 0.4, 0, 0, 0, -s * 0.18); b.box(0.66, 0.42, 0.06, 0, 0.4, s * 1.1); }
    b.pop();
    b.box(0.5, 0.05, 0.36, 2.55, 0.62, -2.6, 0, 0.3, 0);           // step stool
    // ── dark timber: shelter frame, fence posts, gate, racks ──
    b.m(DARK);
    for (const s of [-1, 1]) {
      b.box(0.24, 3.3, 0.24, s * SX, 1.45, SZ1);
      b.box(0.22, 2.2, 0.22, s * SX, 0.9, SZ0);
      b.box(0.2, 2.6, 0.2, s * SX, 1.1, (SZ0 + SZ1) / 2);
      b.beam(s * SX, roofY(SZ0 - 0.4) - 0.28, SZ0 - 0.4, s * SX, roofY(SZ1 + 0.6) - 0.28, SZ1 + 0.6, 0.16, 0.16);
      b.beam(s * SX, 2.4, SZ1, s * (SX - 0.8), 3.02, SZ1, 0.13, 0.13);
      for (const g of [-1, 1]) if (g !== 0) b.box(0.26, 3.4, 0.26, s * GW, 1.5, PZ1);
    }
    b.box(0.24, 3.3, 0.24, 0, 1.45, SZ1);
    b.box(2 * SX + 0.6, 0.24, 0.22, 0, 3.02, SZ1);
    b.box(2 * SX + 0.6, 0.2, 0.2, 0, 2.02, SZ0);
    for (const x of [-1.5, 0, 1.5]) b.beam(x, roofY(SZ0 - 0.4) - 0.28, SZ0 - 0.4, x, roofY(SZ1 + 0.6) - 0.28, SZ1 + 0.6, 0.12, 0.12);
    b.box(2 * GW + 0.9, 0.24, 0.22, 0, 3.0, PZ1);                   // gate lintel with carved heads
    for (const s of [-1, 1]) {
      b.push(s * (GW + 0.4), 2.9, PZ1, 0, 0, -s * 0.35);
      b.push(0, 0, 0, 0, s * MDL_HPI, 0, 0.7);
      MDL_vpDragonPlate(b, DARK, DARK, 0.12);
      b.pop(); b.pop();
    }
    b.m(DARK);
    for (const f of fence) {
      const dx = f[2] - f[0], dz = f[3] - f[1], len = Math.sqrt(dx * dx + dz * dz), n = Math.max(1, Math.round(len / 2.2));
      for (let i = 0; i <= n; i++) {
        const x = f[0] + dx * i / n, z = f[1] + dz * i / n;
        if (Math.abs(x) === GW && z === PZ1) continue;
        if (Math.abs(x) === SX && z === SZ1) continue;
        b.cyl(0.085, 0.1, 1.9, x, 0.45, z, 0, i, 0, 6);
      }
      for (const y of [0.42, 0.82, 1.22]) b.limb(f[0], y, f[1], f[2], y + 0.02, f[3], 0.05, 0.045, 5);
    }
    for (const s of [-1, 1]) {                                      // open gate leaves, swung outwards
      b.push(s * GW, 0, PZ1 + 0.1, 0, s > 0 ? -1.25 : 1.25 - Math.PI, 0);
      for (const y of [0.4, 0.8, 1.2]) b.limb(0.05, y, 0, 1.25, y, 0, 0.04, 0.04, 5);
      b.limb(0.05, 0.4, 0, 1.25, 1.2, 0, 0.035, 0.035, 5);
      b.limb(1.25, 0.25, 0, 1.25, 1.35, 0, 0.045, 0.045, 5);
      b.pop();
    }
    // saddle rack, hay fork, hitching rail
    b.limb(1.2, 1.05, SZ0 + 0.7, 2.6, 1.05, SZ0 + 0.7, 0.07, 0.07, 6);
    for (const x of [1.25, 2.55]) { b.limb(x, 1.05, SZ0 + 0.7, x, 0, SZ0 + 0.45, 0.04, 0.045, 5); b.limb(x, 1.05, SZ0 + 0.7, x, 0, SZ0 + 0.95, 0.04, 0.045, 5); }
    b.limb(-2.75, 0, SZ0 + 0.5, -2.6, 1.75, SZ0 + 0.22, 0.022, 0.022, 5);
    for (const s of [-1, 0, 1]) b.limb(-2.6 + s * 0.09, 1.75, SZ0 + 0.22, -2.58 + s * 0.11, 2.1, SZ0 + 0.17, 0.012, 0.01, 4);
    b.limb(-2.69, 1.75, SZ0 + 0.22, -2.51, 1.75, SZ0 + 0.22, 0.014, 0.014, 4);
    b.limb(2.2, 1.05, 3.6, 4.0, 1.05, 3.6, 0.06, 0.06, 6);
    for (const x of [2.3, 3.9]) b.cyl(0.07, 0.085, 1.5, x, 0.4, 3.6, 0, 0, 0, 6);
    b.cyl(0.3, 0.3, 0.02, -3.2, 0.55, 2.2, 0, 0, 0, 4);
    b.box(0.5, 0.02, 2.0, -3.2, 0.5, 2.2);                         // water surface (dark)
    b.cyl(0.17, 0.14, 0.3, 2.9, 0.15, 3.0, 0, 0, 0, 8);            // bucket
    // ── thatch: roof, hay ──
    MDL_vpRoof(b, ROOF, 5, 2, (f, v, out) => { const z = lerp(SZ0 - 0.5, SZ1 + 0.7, f); out.set(lerp(-SX - 0.5, SX + 0.5, v), roofY(z), z); }, 8.6);
    b.m(ROOF);
    b.sc(1.25, 0.62, 1).sph(1.05, -1.6, 0.0, SZ0 + 1.35, 0, 0.3, 0, 8, 5);
    b.sc(1, 0.6, 1.1).sph(0.6, -0.75, 0.0, SZ0 + 2.3, 0, 0, 0, 7, 4);
    for (let i = 0; i < 3; i++) b.box(0.95, 0.5, 0.6, 1.0 + (i === 2 ? 0.3 : i * 1.0), 0.25 + (i === 2 ? 0.5 : 0), SZ0 + 2.0 + (i === 2 ? 0.05 : 0), 0, i === 2 ? 0.3 : 0.05 * i, 0);
    b.sc(1, 0.4, 1).sph(0.7, 3.2, 0, 2.0, 0, 0, 0, 7, 4);
    b.sc(1, 0.5, 1).sph(0.42, 3.0, 0.2, 2.2, 0, 0, 0, 6, 4);
    // ── leather: saddles, bridles, feed sacks ──
    b.m('leather');
    for (const x of [1.55, 2.25]) {
      b.sc(1, 0.55, 1.3).sph(0.24, x, 1.15, SZ0 + 0.7, 0, 0, 0, 7, 4);
      b.box(0.3, 0.4, 0.03, x, 0.95, SZ0 + 0.92, 0.25, 0, 0);
      b.box(0.3, 0.4, 0.03, x, 0.95, SZ0 + 0.48, -0.25, 0, 0);
      b.sc(1, 1.2, 0.5).sph(0.09, x, 1.28, SZ0 + 0.47, 0, 0, 0, 5, 4);
    }
    b.ring(0.22, 0.025, SX - 0.16, 1.7, SZ0 + 1.6, 0, 0, MDL_HPI, 9, 3);
    b.ring(0.18, 0.02, SX - 0.16, 1.62, SZ0 + 2.3, 0.3, 0, MDL_HPI, 9, 3);
    b.limb(SX - 0.16, 1.5, SZ0 + 1.6, SX - 0.18, 1.0, SZ0 + 1.66, 0.014, 0.014, 4);
    b.sc(1, 1.1, 0.8).sph(0.3, -2.5, 0.3, SZ1 - 0.55, 0, 0.4, 0, 7, 5);
    b.sc(1, 1.0, 0.8).sph(0.27, -1.95, 0.26, SZ1 - 0.5, 0, 1.2, 0, 7, 5);
  }, false);
  mesh.receiveShadow = true;
  const proxy = MDL_shadowProxy('vp:stable:shadow', (b) => {
    b.sheet(1, 1, (u, v, out) => { const z = lerp(SZ0 - 0.4, SZ1 + 0.6, v); out.set(lerp(SX + 0.4, -SX - 0.4, u), roofY(z) - 0.2, z); });
    b.box(2 * SX, 2.0, 0.1, 0, 1.0, SZ0 + 0.06);
    for (const s of [-1, 1]) { b.box(0.1, 2.0, SZ1 - SZ0, s * (SX - 0.06), 1.0, (SZ0 + SZ1) / 2); b.box(0.2, 3.3, 0.2, s * GW, 1.6, PZ1); }
    b.box(2 * GW + 0.8, 0.2, 0.2, 0, 3.0, PZ1);
  });
  p.group.add(mesh, proxy);
  // collision: shelter walls, fence (the 2.6 m gate and the pen stay free), trough, hay, racks
  MDL_chain(p.solids, -SX + 0.1, SZ0 + 0.1, SX - 0.1, SZ0 + 0.1, 0.45, 0.7);
  for (const s of [-1, 1]) MDL_chain(p.solids, s * (SX - 0.08), SZ0 + 0.7, s * (SX - 0.08), SZ1, 0.42, 0.68);
  for (const f of fence) {
    const gate = f[1] === PZ1 && f[3] === PZ1;
    MDL_chain(p.solids, f[0] + (gate && f[0] === GW ? 0.02 : 0), f[1], f[2] - (gate && f[2] === -GW ? 0.02 : 0), f[3], 0.3, 0.5);
  }
  MDL_chain(p.solids, -3.2, 1.3, -3.2, 3.1, 0.45, 0.65);
  p.solids.push({ x: -1.6, z: SZ0 + 1.35, r: 1.1 }, { x: 1.5, z: SZ0 + 2.0, r: 0.75 }, { x: 2.0, z: SZ0 + 0.7, r: 0.6 }, { x: 0, z: SZ1, r: 0.25 },
    { x: 3.2, z: 2.1, r: 0.65 }, { x: 2.4, z: 3.6, r: 0.3 }, { x: 3.1, z: 3.6, r: 0.3 }, { x: 3.8, z: 3.6, r: 0.3 });
  for (const s of [-1, 1]) {                                        // opened gate leaves
    MDL_chain(p.solids, s * (GW + 0.2), PZ1 + 0.45, s * (GW + 0.42), PZ1 + 1.25, 0.26, 0.45);
  }
  const B = p.blockers;
  MDL_blocker(B, 0, 1.0, SZ0 + 0.06, SX, 1.0, 0.12, 0, 'wall');
  for (const s of [-1, 1]) MDL_blocker(B, s * (SX - 0.06), 1.1, (SZ0 + SZ1) / 2, 0.12, 1.1, (SZ1 - SZ0) / 2, 0, 'wall');
  MDL_blocker(B, 0, 2.35, SZ0 + 1.0, SX + 0.5, 0.35, 1.5, 0, 'roof');
  MDL_blocker(B, 0, 2.95, SZ0 + 4.1, SX + 0.5, 0.35, 1.6, 0, 'roof');
  p.anchors.npc = { x: 2.6, y: 0, z: PZ1 + 1.1, ry: 0 };
  p.anchors.penCenter = { x: 0, y: 0, z: 2.6, ry: 0 };
  p.anchors.gate = { x: 0, y: 0, z: PZ1, ry: 0 };
  p.anchors.shelter = { x: 0.9, y: 0, z: SZ1 - 1.6, ry: 0 };
  return p;
}

// Harbour pier. Origin = centre of the land end, deck top at y = 0, runs along +Z. opts: length (48), width (5),
// stairs (default true; false = none), stairsZ (start of the flight, default 0.24 · length), stairsSide (+1 = +X, default; -1 = -X).
// Extra fields: stairs = { x0, x1, z0, z1, zLanding, yLanding } (walkable ramp z0 → zLanding from y 0 down to yLanding, then flat to z1),
// lanterns = [ { x, y, z } ].
function MDL_vpPier(o) {
  const L = clamp(o.length > 0 ? +o.length : 48, 8, 120), W = clamp(o.width > 0 ? +o.width : 5, 2.4, 10);
  const hasSt = o.stairs !== false && L >= 16, sSide = o.stairsSide < 0 ? -1 : 1;
  const sZ = hasSt ? clamp(typeof o.stairsZ === 'number' ? o.stairsZ : L * 0.24, 1, L - 6) : 0;
  const DEEP = -4.7, EXg = W / 2 - 0.16;
  const rows = Math.max(2, Math.round(L / 4)), rz = (i) => 0.5 + (L - 1.0) * i / rows;
  const BZ = [L - 21, L - 12, L - 3].filter((z) => z > 3);         // mooring bollards (bow line, midship, stern line)
  const lanterns = [];
  for (let z = 6, i = 0; z < L - 4; z += 12, i++) lanterns.push({ x: (i % 2 ? -1 : 1) * (W / 2 - 0.3), y: 2.45, z });
  const cargo = L >= 30 ? [[-(W / 2 - 1.0), L * 0.5 - 1, 0], [W / 2 - 1.05, L - 7.5, 1], [-(W / 2 - 0.9), L * 0.5 + 0.6, 2]] : [];
  const p = MDL_prop('pier', W, 3.4, L);
  const key = 'vp:pier:' + L.toFixed(2) + ':' + W.toFixed(2) + ':' + (hasSt ? sSide + '@' + sZ.toFixed(2) : 'n');
  const mesh = MDL_mesh(key, (b) => {
    const DARK = MDL_vpDark();
    // ── deck planks ──
    b.m('plank');
    const np = Math.round(L / 0.33), pw = L / np;
    for (let i = 0; i < np; i++) {
      const q = MDL_rnd(i * 1.7 + 3), q2 = MDL_rnd(i * 5.3 + 1);
      b.box(W + 0.22 + (q - 0.5) * 0.14, 0.07, pw - 0.016, (q2 - 0.5) * 0.08, -0.035 - (i % 9 === 4 ? 0.012 : 0) - q * 0.006, (i + 0.5) * pw, 0, (q2 - 0.5) * 0.012, 0);
    }
    for (const c of cargo) {
      b.push(c[0], 0, c[1], 0, c[2] * 0.6, 0);
      if (c[2] === 1) { MDL_vpCrate(b, 0.95, 0.75, 0.9, 'plank', DARK); b.push(0.1, 0.75, 0, 0, 0.5, 0); MDL_vpCrate(b, 0.6, 0.5, 0.6, 'plank', DARK); b.pop(); }
      else if (c[2] === 0) { MDL_vpBarrel(b, 0.34, 0.9, 'plank', 'ironDark'); b.push(0.72, 0, 0.2, 0, 1, 0); MDL_vpBarrel(b, 0.3, 0.8, 'plank', 'ironDark'); b.pop(); }
      else MDL_vpCrate(b, 0.8, 0.6, 0.8, 'plank', DARK);
      b.pop();
    }
    if (hasSt) {                                                   // stair flight + low landing for swimmers
      const x = sSide * (W / 2 + 0.7);
      for (let i = 0; i < 5; i++) b.m('plank').box(1.32, 0.07, 0.62, x, -0.3 * (i + 1) - 0.035, sZ + 0.3 + i * 0.6);
      for (let i = 0; i < 5; i++) b.box(1.32, 0.07, 0.31, x, -1.535, sZ + 3.16 + i * 0.32);
    }
    // ── substructure ──
    b.m(DARK);
    for (const x of [-(W / 2 - 0.45), 0, W / 2 - 0.45]) b.box(0.22, 0.26, L - 0.2, x, -0.2, L / 2);
    for (let i = 0; i <= rows; i++) {
      const z = rz(i), tall = i % 2 === 1 && i < rows;
      for (const s of [-1, 1]) {
        const q = MDL_rnd(i * 2 + s + 40), top = tall ? 0.78 + q * 0.2 : -0.07;
        b.cyl(0.15 + q * 0.02, 0.19, top - DEEP, s * EXg, (top + DEEP) / 2, z, 0, q * 5, 0, 6, !tall);
        if (tall) b.cyl(0.2, 0.2, 0.06, s * EXg, top - 0.14, z, 0, 0, 0, 6);
      }
      b.box(W + 0.36, 0.2, 0.24, 0, -0.43, z);
      b.limb((i % 2 ? -1 : 1) * EXg, -0.75, z + 0.2, (i % 2 ? 1 : -1) * EXg, -2.7, z + 0.2, 0.07, 0.07, 5);
    }
    for (const z of BZ) for (const s of [-1, 1]) {                 // mooring bollards
      b.cyl(0.2, 0.23, 1.5, s * (W / 2 - 0.42), 0.1, z, 0, 0.3, 0, 7);
      b.cyl(0.26, 0.26, 0.09, s * (W / 2 - 0.42), 0.82, z, 0, 0.3, 0, 7);
      b.limb(s * (W / 2 - 0.42) - 0.34, 0.55, z, s * (W / 2 - 0.42) + 0.34, 0.55, z, 0.045, 0.045, 5);
    }
    for (const q of lanterns) {                                    // lantern posts with a curved arm
      const s = Math.sign(q.x);
      b.cyl(0.065, 0.085, 3.4, q.x, 1.0, q.z, 0, 0, 0, 6);
      b.tube([q.x, 2.55, q.z, 0.045, q.x - s * 0.1, 2.85, q.z, 0.04, q.x - s * 0.4, 2.95, q.z, 0.035, q.x - s * 0.62, 2.78, q.z, 0.03], 5, 2, true);
      b.beam(q.x, 1.9, q.z, q.x - s * 0.38, 2.6, q.z, 0.06, 0.06);
    }
    for (const s of [-1, 1]) {                                     // carved head posts at the pier head
      b.cyl(0.17, 0.21, 3.1 - DEEP, s * (W / 2 - 0.2), (3.1 + DEEP) / 2, L - 0.35, 0, 0, 0, 7);
      b.push(s * (W / 2 - 0.2), 2.95, L - 0.35, 0.25, 0, 0, 0.8);
      MDL_vpDragonPlate(b, DARK, 'ironDark', 0.2);
      b.pop();
      b.m(DARK);
    }
    if (hasSt) {
      const x0 = sSide * (W / 2 + 0.12), x1 = sSide * (W / 2 + 1.28);
      for (const x of [x0, x1]) {
        b.beam(x, -0.2, sZ + 0.05, x, -1.7, sZ + 3.05, 0.1, 0.24);
        b.box(0.1, 0.2, 1.7, x, -1.67, sZ + 3.9);
      }
      for (const z of [sZ + 1.6, sZ + 3.1, sZ + 4.6]) b.cyl(0.13, 0.16, 5.6, x1, -2.0, z, 0, 0, 0, 6);
      b.cyl(0.13, 0.16, 3.2, x0, -3.2, sZ + 4.6, 0, 0, 0, 6);
      b.limb(x1, 0.7, sZ + 1.6, x1, -0.6, sZ + 4.6, 0.04, 0.04, 5);              // hand rail
    }
    // ── rope: coils, bollard wraps ──
    b.m('rope');
    for (const z of BZ) for (const s of [-1, 1]) {
      const x = s * (W / 2 - 0.42);
      for (let k = 0; k < 3; k++) b.ring(0.235, 0.035, x, 0.3 + k * 0.07, z, 0, 0, 0, 9, 4);
      for (let k = 0; k < 3; k++) b.ring(0.34 - k * 0.05, 0.045, x - s * 0.75, 0.045 + k * 0.08, z + 0.5, 0, k, 0, 10, 4);
    }
    for (const q of lanterns) b.limb(q.x - Math.sign(q.x) * 0.62, 2.78, q.z, q.x - Math.sign(q.x) * 0.62, 2.6, q.z, 0.012, 0.012, 4);
    // ── iron: lantern cages ──
    b.m('ironDark');
    for (const q of lanterns) {
      const x = q.x - Math.sign(q.x) * 0.62;
      b.cone(0.17, 0.14, x, 2.58, q.z, 0, MDL_E8 * 2, 0, 4);
      b.box(0.24, 0.035, 0.24, x, 2.22, q.z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.025, 0.3, 0.025, x + sx * 0.105, 2.37, q.z + sz * 0.105);
      b.ring(0.035, 0.008, x, 2.67, q.z, MDL_HPI, 0, 0, 6, 3);
    }
    // ── lantern glow ──
    b.m(Mats.color(0xffc670, { emissive: 0xffa53c, emissiveIntensity: 1.7 }));
    for (const q of lanterns) b.box(0.17, 0.25, 0.17, q.x - Math.sign(q.x) * 0.62, 2.365, q.z);
  }, false);
  mesh.receiveShadow = true;
  const proxy = MDL_shadowProxy(key + ':shadow', (b) => {
    b.box(W, 0.4, L - 0.1, 0, -0.3, L / 2);
    for (const s of [-1, 1]) b.box(0.3, 3.0, 0.3, s * (W / 2 - 0.2), 1.5, L - 0.35);
    if (hasSt) b.box(1.2, 0.3, 4.6, sSide * (W / 2 + 0.7), -1.75, sZ + 2.3);
  });
  p.group.add(mesh, proxy);
  for (let i = 1; i < rows; i += 2) for (const s of [-1, 1]) p.solids.push({ x: s * EXg, z: rz(i), r: 0.24 });
  for (const z of BZ) for (const s of [-1, 1]) p.solids.push({ x: s * (W / 2 - 0.42), z, r: 0.32 });
  for (const q of lanterns) p.solids.push({ x: q.x, z: q.z, r: 0.2 });
  for (const s of [-1, 1]) p.solids.push({ x: s * (W / 2 - 0.2), z: L - 0.35, r: 0.28 });
  for (const c of cargo) {
    const cs = Math.cos(c[2] * 0.6), sn = Math.sin(c[2] * 0.6);
    p.solids.push({ x: c[0], z: c[1], r: c[2] === 0 ? 0.4 : 0.62 });
    if (c[2] === 0) p.solids.push({ x: c[0] + 0.72 * cs + 0.2 * sn, z: c[1] - 0.72 * sn + 0.2 * cs, r: 0.36 });
  }
  p.anchors.head = { x: 0, y: 0, z: L - 2.2, ry: Math.PI };
  p.anchors.land = { x: 0, y: 0, z: 0, ry: 0 };
  const mid = BZ.length > 1 ? BZ[1] : BZ[0] || L / 2;
  p.anchors.bollardL = { x: W / 2 - 0.42, y: 0.85, z: mid, ry: 0 };
  p.anchors.bollardR = { x: -(W / 2 - 0.42), y: 0.85, z: mid, ry: 0 };
  for (let i = 0; i < BZ.length; i++) {
    p.anchors['bollardL' + i] = { x: W / 2 - 0.42, y: 0.85, z: BZ[i], ry: 0 };
    p.anchors['bollardR' + i] = { x: -(W / 2 - 0.42), y: 0.85, z: BZ[i], ry: 0 };
  }
  for (let i = 0; i < lanterns.length; i++) p.anchors['lantern' + i] = { x: lanterns[i].x - Math.sign(lanterns[i].x) * 0.62, y: 2.37, z: lanterns[i].z, ry: 0 };
  p.lanterns = lanterns.map((q) => ({ x: q.x - Math.sign(q.x) * 0.62, y: 2.37, z: q.z }));
  p.stairs = hasSt ? { x0: sSide > 0 ? W / 2 : -(W / 2 + 1.36), x1: sSide > 0 ? W / 2 + 1.36 : -W / 2, z0: sZ, z1: sZ + 4.7, zLanding: sZ + 3.0, yLanding: -1.5 } : null;
  return p;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Longship (moored trading / war ship of the Kattegat outpost)
// ─────────────────────────────────────────────────────────────────────────────────────────────
// Carved figurehead: origin = top of the neck, snout towards +Z, ≈ 0.8 long at scale 1.
function MDL_dragonHead(b, WOOD, TOOTH, EYE) {
  b.m(WOOD);
  b.sc(0.86, 0.95, 1.2).sph(0.19, 0, 0.02, 0.02, 0, 0, 0, 8, 6);
  b.taper(0.27, 0.23, 0.16, 0.1, 0.52, 0, 0.03, 0.36, MDL_HPI, 0, 0);                    // snout
  b.taper(0.23, 0.09, 0.12, 0.045, 0.46, 0, -0.19, 0.27, MDL_HPI + 0.44, 0, 0);          // open lower jaw
  b.box(0.17, 0.05, 0.1, 0, 0.085, 0.57, 0.3, 0, 0);
  b.sc(1, 0.7, 1).sph(0.05, 0, -0.3, 0.44, 0, 0, 0, 5, 4);                               // chin knob
  for (const s of [-1, 1]) {
    b.sc(1, 0.7, 1.2).sph(0.04, s * 0.055, 0.1, 0.59, 0, 0, 0, 5, 4);                    // nostrils
    b.box(0.06, 0.06, 0.2, s * 0.115, 0.14, 0.13, -0.3, s * 0.32, 0);                    // brow ridges
    b.tube([s * 0.1, 0.12, -0.03, 0.05, s * 0.17, 0.27, -0.26, 0.04, s * 0.22, 0.34, -0.55, 0.026, s * 0.2, 0.47, -0.76, 0.006], 5, 2, true);   // horns
    b.sc(0.35, 1, 1).cone(0.08, 0.24, s * 0.17, 0.03, -0.12, -1.9, 0, s * 0.5, 4);       // ear fins
    b.sc(0.4, 1, 1).cone(0.06, 0.18, s * 0.15, -0.1, -0.06, -2.3, 0, s * 0.6, 4);
    b.box(0.03, 0.09, 0.4, s * 0.118, -0.04, 0.33, 0.1, s * 0.11, 0);                    // lip line
  }
  for (let i = 0; i < 3; i++) b.box(0.035, 0.13, 0.15, 0, 0.2 - i * 0.02, -0.02 - i * 0.16, -0.45 - i * 0.12, 0, 0);   // crest
  b.tube([0, -0.17, 0.2, 0.035, 0, -0.14, 0.42, 0.03, 0, -0.06, 0.58, 0.024, 0, 0.04, 0.63, 0.012], 5, 2, true);        // curled tongue
  b.m(TOOTH);
  for (let i = 0; i < 5; i++) {
    for (const s of [-1, 1]) {
      b.cone(i === 4 ? 0.024 : 0.017, i === 4 ? 0.12 : 0.075, s * (0.105 - i * 0.012), -0.07 - (i === 4 ? 0.02 : 0), 0.2 + i * 0.085, Math.PI, 0, 0, 4);
      if (i < 4) b.cone(0.014, 0.06, s * (0.08 - i * 0.012), -0.16 - i * 0.03, 0.22 + i * 0.085, 0.44, 0, 0, 4);
    }
  }
  b.m(EYE);
  for (const s of [-1, 1]) b.sph(0.034, s * 0.125, 0.07, 0.13, 0, 0, 0, 6, 4);
}

function MDL_makeLongship(opts) {
  const o = opts || MDL_NOSTATE;
  const num = (v, d) => (typeof v === 'number' && v === v ? v : d);
  const sl = Array.isArray(o.sail) ? o.sail : [];
  const cA = num(sl[0], 0xa8322a), cB = num(sl[1], 0xe6dcc0);
  const shIn = Array.isArray(o.shields) ? o.shields.filter((v) => typeof v === 'number' && v === v) : [];
  const sh = (shIn.length ? shIn : [cA, 0xe6dcc0, 0x2e3138]).slice(0, 3);
  const L = 11.2, B = 2.5, DECK = 0.5, MZ = 0.9, MAST = 13.1, YARD = 11.3;
  const beam = (t) => { const a = Math.abs(t); return a >= 1 ? 0 : B * Math.pow(1 - Math.pow(a, 2.3), 0.72); };
  const sheer = (t) => 1.2 + 1.7 * Math.pow(Math.abs(t), 3.2);
  const keel = (t) => { const q = t * t; return -0.95 + 2.2 * q * q; };
  const sect = (t, s, out) => {                                   // s: 0 keel .. 1 sheer
    const a = s * MDL_HPI, k = keel(t);
    out[0] = beam(t) * Math.pow(Math.sin(a), 0.75);
    out[1] = k + (sheer(t) - k) * Math.pow(1 - Math.cos(a), 1.15);
  };
  const hullX = (t, y) => {                                       // half width at height y
    const k = keel(t), q = clamp((y - k) / (sheer(t) - k), 0, 1), c = 1 - Math.pow(q, 1 / 1.15);
    return beam(t) * Math.pow(Math.max(0, 1 - c * c), 0.375);
  };
  const deckW = (z) => Math.max(0, hullX(z / L, DECK) - 0.06);
  const yawAt = (z) => Math.atan2(beam((z + 0.05) / L) - beam((z - 0.05) / L), 0.1);
  const SZ = [];
  for (let i = 0; i < 10; i++) SZ.push(-6.75 + i * 1.5);          // shield / oar stations
  const key = 'ls:' + cA + ':' + cB + ':' + sh.join(',');
  const group = new THREE.Group();
  group.name = 'longship';

  const hull = MDL_mesh(key + ':hull', (b) => {
    const PLANK = MDL_variant('plank', 0xc4a074, true, 1.45), TRIM = MDL_variant('wood', 0xc9a686, false, 1.55);
    const SH = sh.map((c) => MDL_variant('plank', c, true, 2.4));
    const tmp = [0, 0];
    // ── clinker strakes (top strake painted) ──
    const NS = 9;
    for (const side of [-1, 1]) {
      for (let k = 0; k < NS; k++) {
        b.uv(1).m(k === NS - 1 ? SH[0] : PLANK).sheet(1, 40, (u, v, out) => {
          const t = (v * 2 - 1) * 0.999;
          sect(t, (k + u) / NS, tmp);
          let x = tmp[0], y = tmp[1];
          if (u < 0.5 && k > 0) { const lap = Math.min(1, x * 3); x += 0.055 * lap; y -= 0.03 * lap; }
          out.set(side * x, y, t * L);
        }, 0.5, 28, 0, k * 0.31);
      }
    }
    // ── deck ──
    b.m(PLANK).sheet(4, 26, (u, v, out) => {
      const t = (v * 2 - 1) * 0.9;
      out.set((u * 2 - 1) * (hullX(t, DECK) + 0.02), DECK, t * L);
    }, 6, 25);
    // dragon teeth are carved from the pale plank wood
    // ── trim: keel, gunwales, stems, ribs, sea chests, mast, yard, steering oar ──
    b.m(TRIM);
    const kl = [];
    for (let i = 0; i <= 24; i++) { const t = (i / 12 - 1) * 0.992; kl.push(0, keel(t) - 0.07, t * L, 0.12); }
    b.sc(0.75, 1, 1).tube(kl, 5, 1, true);
    for (const side of [-1, 1]) {
      const rail = [];
      for (let i = 0; i <= 28; i++) { const t = (i / 14 - 1) * 0.992; rail.push(side * (beam(t) + 0.02), sheer(t) + 0.03, t * L, 0.075); }
      b.tube(rail, 5, 1, true);
    }
    b.sc(0.72, 1, 1).tube([0, 1.12, 11.0, 0.14, 0, 2.0, 11.33, 0.18, 0, 2.95, 11.36, 0.2, 0, 3.9, 11.62, 0.2, 0, 4.8, 12.02, 0.2, 0, 5.5, 12.2, 0.2, 0, 6.02, 12.42, 0.22], 6, 3, true);
    const curl = [0, 1.12, -11.0, 0.14, 0, 2.0, -11.33, 0.18, 0, 2.95, -11.42, 0.2, 0, 3.9, -11.8, 0.19, 0, 4.7, -12.12, 0.18];
    for (let i = 0; i <= 15; i++) {
      const f = i / 15, th = f * 2.5 * Math.PI, r = lerp(0.85, 0.14, Math.pow(f, 0.8));
      curl.push(0, 5.0 + Math.sin(th) * r, -11.3 - Math.cos(th) * r, lerp(0.17, 0.05, f));
    }
    b.sc(0.72, 1, 1).tube(curl, 6, 2, true);
    const NECK = [1.12, 11.0, 2.0, 11.33, 2.95, 11.36, 3.9, 11.62, 4.8, 12.02, 5.5, 12.2, 6.02, 12.42];
    const neckZ = (y) => { let i = 0; while (i < NECK.length - 4 && y > NECK[i + 2]) i += 2; return lerp(NECK[i + 1], NECK[i + 3], clamp((y - NECK[i]) / (NECK[i + 2] - NECK[i]), 0, 1)); };
    for (let i = 0; i < 8; i++) {                                 // crest plates down the back of the dragon's neck
      const y = 3.0 + i * 0.37, sl = Math.atan2(neckZ(y + 0.2) - neckZ(y - 0.2), 0.4);
      b.box(0.055, 0.26, 0.3, 0, y, neckZ(y) - 0.2, sl - 0.5, 0, 0);
    }
    for (let i = -5; i <= 5; i++) {                               // rib tops above the deck
      const t = i * 0.15 + 0.01, z = t * L;
      for (const side of [-1, 1]) {
        const pts = [];
        for (let j = 0; j <= 3; j++) { const y = lerp(DECK - 0.05, sheer(t) - 0.02, j / 3); pts.push(side * (hullX(t, y) - 0.07), y, z, 0.06); }
        b.tube(pts, 4, 1, true);
      }
    }
    for (const z of SZ) {                                         // sea chests = rowing benches along both sides
      if (Math.abs(z - MZ) < 0.5) continue;
      for (const side of [-1, 1]) {
        const w = deckW(z);
        b.box(0.72, 0.4, 0.5, side * (w - 0.52), DECK + 0.2, z + 0.3, 0, -side * yawAt(z), 0);
      }
    }
    b.box(0.55, 0.3, 2.0, 0, DECK + 0.15, MZ);                    // mast fish
    b.box(0.34, 0.5, 0.5, 0, DECK + 0.45, MZ);
    b.cyl(0.115, 0.17, MAST - DECK, 0, (MAST + DECK) / 2, MZ, 0, 0, 0, 7);
    b.cyl(0.05, 0.06, 0.5, 0, MAST + 0.2, MZ, 0, 0, 0, 5);
    b.limb(-5.9, YARD - 0.1, MZ + 0.2, 0, YARD, MZ + 0.2, 0.06, 0.1, 6);
    b.limb(0, YARD, MZ + 0.2, 5.9, YARD - 0.1, MZ + 0.2, 0.1, 0.06, 6);
    // steering oar on the starboard quarter (-X)
    const stz = -8.7, stx = -(beam(stz / L) + 0.12), sty = sheer(stz / L);
    b.limb(stx, sty + 0.7, stz + 0.1, stx - 0.05, sty - 1.3, stz - 0.2, 0.06, 0.07, 6);
    b.limb(stx, sty + 0.6, stz + 0.08, stx + 1.5, sty + 0.75, stz + 0.3, 0.045, 0.05, 5);
    b.box(0.07, 2.2, 0.62, stx - 0.08, sty - 2.2, stz - 0.34, 0.14, 0, 0);
    b.taper(0.07, 0.62, 0.06, 0.2, 0.35, stx - 0.06, sty - 0.95, stz - 0.15, 0.14, 0, 0);
    b.box(0.3, 0.16, 0.5, stx + 0.2, sty - 0.05, stz, 0, 0, 0);
    for (const z of SZ) {                                         // oar ports
      const t = z / L, y = sheer(t) - 0.5;
      for (const side of [-1, 1]) b.cyl(0.085, 0.085, 0.03, side * (hullX(t, y) + 0.035), y, z, 0, side * yawAt(z) * -1, side * MDL_HPI * 0.92, 7);
    }
    // crutches carrying the shipped oars
    for (const z of [-5.6, -2.6, 3.4, 6.2]) {
      for (const side of [-1, 1]) {
        const x = side * (deckW(z) - 1.25);
        b.box(0.1, 1.0, 0.1, x, DECK + 0.5, z);
        b.box(0.5, 0.08, 0.1, x, DECK + 1.0, z);
        b.box(0.08, 0.2, 0.1, x - 0.24, DECK + 1.12, z);
        b.box(0.08, 0.2, 0.1, x + 0.24, DECK + 1.12, z);
      }
    }
    // figurehead
    b.push(0, 6.12, 12.5, -0.16, 0, 0, 2.3);
    MDL_dragonHead(b, TRIM, PLANK, Mats.basic(0xffa02a));
    b.pop();
    // ── pale wood details: shipped oars, cargo ──
    b.m(PLANK);
    for (const side of [-1, 1]) {
      for (const zc of [-4.1, 4.8]) {
        const x = side * (deckW(zc - 1.4) - 1.25);
        for (let i = 0; i < 4; i++) {
          const ox = x + (i % 2 ? 0.1 : -0.1) * (i < 2 ? 1 : 0.4), oy = DECK + 1.09 + (i >> 1) * 0.085, dz = (i % 2) * 0.3 - 0.1;
          b.limb(ox, oy, zc - 2.5 + dz, ox, oy, zc + 2.3 + dz, 0.04, 0.035, 5);
          b.box(0.2, 0.03, 0.9, ox, oy, zc + 2.7 + dz, 0, 0, (i - 1.5) * 0.25);
        }
      }
    }
    MDL_vpBarrel(b.push(-0.75, DECK, -7.6, 0, 0.3, 0), 0.34, 0.9, PLANK, 'iron'); b.pop();
    MDL_vpBarrel(b.push(0.0, DECK, -8.15, 0, 1.3, 0), 0.34, 0.9, PLANK, 'iron'); b.pop();
    MDL_vpBarrel(b.push(0.7, DECK, -7.55, 0, 2.3, 0), 0.3, 0.8, PLANK, 'iron'); b.pop();
    MDL_vpCrate(b.push(-0.55, DECK, 7.7, 0, 0.2, 0), 0.9, 0.7, 0.9, PLANK, TRIM); b.pop();
    MDL_vpCrate(b.push(0.5, DECK, 8.2, 0, -0.3, 0), 0.75, 0.55, 0.75, PLANK, TRIM); b.pop();
    // ── rope: standing and running rigging, coils ──
    b.m('rope');
    const top = MAST - 0.25;
    b.limb(0, top, MZ, 0, 4.65, 11.95, 0.024, 0.024, 4);
    b.limb(0, top, MZ, 0, 4.2, -11.95, 0.024, 0.024, 4);
    for (const side of [-1, 1]) {
      for (const z of [MZ - 2.6, MZ - 1.0, MZ + 0.9]) b.limb(0, top - 0.3, MZ, side * (beam(z / L) + 0.01), sheer(z / L) + 0.05, z, 0.022, 0.022, 4);
      b.limb(side * 5.85, YARD - 0.08, MZ + 0.2, side * (beam(-7.4 / L) + 0.01), sheer(-7.4 / L) + 0.05, -7.4, 0.018, 0.018, 4);     // braces
      b.limb(side * 5.1, YARD - 7.45, MZ + 0.75, side * (beam(-3.6 / L) + 0.01), sheer(-3.6 / L) + 0.05, -3.6, 0.018, 0.018, 4);   // sheets
      b.limb(side * 5.1, YARD - 7.45, MZ + 0.75, side * (beam(5.2 / L) + 0.01), sheer(5.2 / L) + 0.05, 5.2, 0.018, 0.018, 4);     // tacks
      b.limb(side * 3.0, YARD + 0.02, MZ + 0.2, 0, top - 0.2, MZ, 0.018, 0.018, 4);                                               // lifts
    }
    b.ring(0.2, 0.05, 0, YARD, MZ + 0.1, MDL_HPI, 0, 0, 8, 4);
    for (let k = 0; k < 3; k++) b.ring(0.42 - k * 0.07, 0.06, 0.9, DECK + 0.06 + k * 0.1, 9.3, 0, k, 0, 10, 4);
    for (let k = 0; k < 2; k++) b.ring(0.36 - k * 0.07, 0.055, -0.9, DECK + 0.06 + k * 0.1, -5.9, 0, k, 0, 10, 4);
    // ── iron: shield bosses and rims (see below), anchor, fittings ──
    b.m('iron');
    b.push(-0.7, DECK + 0.05, 9.6, MDL_HPI - 0.15, 0.5, 0);
    b.cyl(0.04, 0.05, 1.3, 0, 0.3, 0, 0, 0, 0, 6);
    b.tube([-0.5, -0.05, 0, 0.03, -0.38, -0.3, 0, 0.045, 0, -0.38, 0, 0.055, 0.38, -0.3, 0, 0.045, 0.5, -0.05, 0, 0.03], 5, 2, true);
    b.ring(0.09, 0.02, 0, 0.98, 0, MDL_HPI, 0, 0, 8, 3);
    b.pop();
    b.ring(0.24, 0.04, 0, 5.62, 12.24, 0.3, 0, 0, 8, 4);          // collar under the dragon's head
    b.ring(0.2, 0.035, 0, 4.2, -11.95, -0.35, 0, 0, 8, 4);
    // ── shields along both gunwales ──
    for (let i = 0; i < SZ.length; i++) {
      const z = SZ[i], t = z / L, yaw = yawAt(z);
      for (const side of [-1, 1]) {
        const j = i + (side > 0 ? 0 : 1);
        b.push(side * (beam(t) + 0.13), sheer(t) - 0.3, z, 0, side * (MDL_HPI + yaw * -1 * 1), 0);
        MDL_vpShield(b, 0.47, SH[j % SH.length], SH[(j + 1) % SH.length], j % 3, 'iron');
        b.pop();
      }
    }
  }, false);
  hull.receiveShadow = true;

  // striped sail (own mesh: billows by scaling its belly). Pivot = middle of the yard.
  const SW = 5.5, SHT = 7.5, NST = 8;
  const sail = MDL_mesh('ls:sail:' + cA + ':' + cB, (b) => {
    const A = MDL_vpCloth(cA), C = MDL_vpCloth(cB);
    for (let i = 0; i < NST; i++) {
      b.m(i % 2 ? C : A).sheet(2, 8, (u, v, out) => {
        const uu = (i + u) / NST, w = lerp(SW, SW - 0.35, v);
        const belly = Math.sin(uu * Math.PI) * Math.sin(Math.pow(v, 0.8) * Math.PI * 0.9 + 0.12) * 1.25;
        const scallop = v === 1 ? Math.sin(uu * Math.PI) * 0.28 : 0;
        out.set((uu * 2 - 1) * w, -0.12 - v * SHT + scallop * 0.9 - Math.sin(uu * Math.PI) * 0.1 * v, 0.06 + belly + Math.sin(uu * 25) * 0.025 * v);
      }, 1.4, 9);
    }
  }, false);
  const sailPivot = new THREE.Group();
  sailPivot.position.set(0, YARD - 0.02, MZ + 0.28);
  sailPivot.add(sail);
  const pennant = MDL_mesh('ls:pennant:' + cA, (b) => {
    b.m(MDL_vpCloth(cA)).sheet(5, 1, (u, v, out) => {
      out.set(Math.sin(u * 5) * 0.09 * u, (v - 0.5) * 0.62 * (1 - u * 0.85), -0.04 - u * 2.3);
    }, 2.4, 0.6);
  }, false);
  const pennantPivot = new THREE.Group();
  pennantPivot.position.set(0, MAST + 0.3, MZ);
  pennantPivot.add(pennant);
  const proxy = MDL_shadowProxy('ls:shadow', (b) => {
    for (const side of [-1, 1]) {
      // hull sides, 0.25 m inside the planking, front faces pointing inboard
      b.sheet(1, 10, (u, v, out) => {
        const t = (v * 2 - 1) * 0.97, y = lerp(keel(t) + 0.15, sheer(t) - 0.2, side > 0 ? u : 1 - u);
        out.set(side * Math.max(0.02, hullX(t, y) - 0.25), y, t * L);
      });
    }
    b.box(0.2, MAST - 1, 0.2, 0, (MAST + 1) / 2, MZ);
    b.box(2 * SW - 0.4, SHT - 0.5, 0.5, 0, YARD - SHT / 2 - 0.2, MZ + 0.9);
    b.box(0.3, 4.6, 0.5, 0, 4.0, 11.8, 0.2, 0, 0);
    b.box(0.5, 1.0, 1.6, 0, 6.0, 12.9);
    b.box(0.3, 3.4, 0.5, 0, 3.6, -11.75, -0.2, 0, 0);
  });
  group.add(hull, sailPivot, pennantPivot, proxy);

  // ── collision ──
  const solids = [], deckSolids = [], blockers = [];
  for (let z = -10.4; z <= 10.41; z += 1.3) solids.push({ x: 0, z, r: Math.min(2.4, Math.max(0.6, beam(z / L) * 0.97 + 0.08)) });
  for (const side of [-1, 1]) {
    for (let z = -9.9; z <= 9.91; z += 0.55) deckSolids.push({ x: side * (beam(z / L) - 0.02), z, r: 0.3, kind: 'rail' });
  }
  deckSolids.push({ x: 0, z: MZ, r: 0.42, kind: 'mast' }, { x: -0.75, z: -7.6, r: 0.4, kind: 'cargo' }, { x: 0, z: -8.15, r: 0.4, kind: 'cargo' },
    { x: 0.7, z: -7.55, r: 0.36, kind: 'cargo' }, { x: -0.55, z: 7.7, r: 0.6, kind: 'cargo' }, { x: 0.5, z: 8.2, r: 0.5, kind: 'cargo' });
  MDL_blocker(blockers, 0, (DECK - 0.95) / 2, 0, 2.3, (DECK + 0.95) / 2, 7.2, 0, 'hull');
  MDL_blocker(blockers, 0, 0.55, 9.3, 1.25, 0.9, 2.1, 0, 'hull');
  MDL_blocker(blockers, 0, 0.55, -9.3, 1.25, 0.9, 2.1, 0, 'hull');
  MDL_blocker(blockers, 0, (MAST + DECK) / 2, MZ, 0.17, (MAST - DECK) / 2, 0.17, 0, 'mast');
  MDL_blocker(blockers, 0, YARD - SHT / 2 - 0.1, MZ + 0.9, SW - 0.1, SHT / 2, 0.55, 0, 'sail');

  const ph = Math.random() * 10;
  const api = {
    group, length: 26.3, beam: 2 * B, deckY: DECK, solids, deckSolids, blockers,
    hullLength: 2 * L, mastZ: MZ, mastTop: MAST,
    deck: { y: DECK, z0: -0.88 * L, z1: 0.88 * L, halfWidth: deckW },
    update(dt, t) {
      t = (t > 0 ? t : 0) + ph;
      const g = Math.sin(t * 0.7) * 0.5 + Math.sin(t * 1.9 + 1) * 0.3 + Math.sin(t * 0.23) * 0.2;
      sailPivot.scale.z = 1 + g * 0.16;
      sailPivot.rotation.y = Math.sin(t * 0.31) * 0.035;
      sailPivot.rotation.x = Math.sin(t * 0.53 + 2) * 0.012;
      pennantPivot.rotation.y = Math.sin(t * 2.1) * 0.35 + Math.sin(t * 4.7) * 0.12;
      pennantPivot.rotation.x = Math.sin(t * 3.1) * 0.08;
    }
  };
  api.update(0, 0);
  return api;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Villagers (standing NPCs): the Viking's proportions on a light rig — legs and the left arm are static, the right arm,
// spine and head are animated. 5 merged meshes (11–12 draw calls) + 1 shadow proxy (1 no-op main draw + 1 shadow draw).
// ─────────────────────────────────────────────────────────────────────────────────────────────
// arm: rest pose [shoulder pitch, shoulder yaw, shoulder roll, elbow]; talk: [shoulder pitch, elbow]; idle: occasional gesture
// [shoulder pitch, elbow, head pitch, head yaw]; gRate = gestures per second.
const MDL_NPC_LOOK = {
  smith:   { scale: [1.08, 1.0, 1.1], trouser: 0x8a7458, tunic: 0x6a5c4e, hair: 0x4a382c, hairBoost: 1.35, beard: 1,
             arm: [-0.18, 0, -0.14, -0.5], talk: [-0.3, -0.75], idle: [-0.55, -1.35, 0.22, -0.25], gRate: 0.085 },
  stable:  { scale: [1.0, 0.985, 1.0], trouser: 0x9c8660, tunic: 0x6f7a48, hair: 0x9a7448, hairBoost: 1.3, beard: 0,
             arm: [0.04, 0, -0.12, -0.3], talk: [-0.55, -1.1], idle: [-0.75, -2.25, 0.1, 0.2], gRate: 0.07 },
  inn:     { scale: [1.14, 0.97, 1.2], trouser: 0x86705a, tunic: 0xb0622c, hair: 0xd06a2c, hairBoost: 1.35, beard: 2,
             arm: [-0.38, 0.1, -0.12, -1.45], talk: [-0.75, -1.5], idle: [-1.15, -2.1, -0.2, 0], gRate: 0.06 },
  captain: { scale: [1.03, 1.04, 1.03], trouser: 0x5a6c8c, tunic: 0x3f5f8c, hair: 0xd6cdbc, hairBoost: 1.15, beard: 1,
             arm: [0.03, 0, -0.1, -0.28], talk: [-0.6, -1.2], idle: [-0.9, -2.15, -0.06, 0.5], gRate: 0.05 },
  // v5 (§22.14): Eyvind Runenseher — long dark-blue robe with a glowing rune hem, cowl, long white beard, rune staff, book
  scholar: { scale: [0.98, 1.02, 0.98], trouser: 0x3c56a6, tunic: 0x3c56a6, hair: 0xf4f2ec, hairBoost: 1.12, hairTex: 'furWhite', tunicBoost: 2.7, beard: 3,
             arm: [0.06, 0.05, -0.1, -0.42], talk: [-0.72, -1.35], idle: [-1.0, -2.05, 0.14, -0.12], gRate: 0.055 }
};

function MDL_npcLegs(b, TROUSER, BOOT, tall) {
  for (const s of [-1, 1]) {
    const x = s * 0.118;
    b.m(TROUSER);
    b.limb(x, 0.995, 0, x * 1.06, 0.52, 0.004, 0.106, 0.078, 7);
    b.limb(x * 1.06, 0.52, 0.004, x * 1.1, 0.28, 0, 0.078, 0.062, 7);
    b.m(BOOT);
    b.limb(x * 1.1, tall ? 0.5 : 0.33, 0, x * 1.12, 0.05, 0, tall ? 0.084 : 0.073, 0.062, 7);
    b.ring(tall ? 0.084 : 0.072, 0.015, x * 1.1, tall ? 0.5 : 0.33, 0, 0, 0, 0, 8, 4);
    b.push(x * 1.12, 0, 0, 0, s * 0.24, 0);
    b.taper(0.105, 0.095, 0.088, 0.052, 0.28, 0, 0.05, 0.058, MDL_HPI, 0, 0);
    b.box(0.104, 0.022, 0.285, 0, 0.011, 0.058);
    b.pop();
  }
  b.m(TROUSER).sc(1, 0.62, 0.7).sph(0.2, 0, 0.985, 0, 0, 0, 0, 8, 5);
}

// Static left arm: shoulder → elbow E → hand H (model space). UP / FORE / HAND = materials; sleeve = wide upper arm.
function MDL_npcArmL(b, UP, FORE, HAND, sleeve, ex, ey, ez, hx, hy, hz) {
  b.m(UP);
  b.limb(0.295, 1.5, 0, ex, ey, ez, sleeve ? 0.092 : 0.073, sleeve ? 0.08 : 0.058, 7);
  b.sph(sleeve ? 0.096 : 0.083, 0.295, 1.495, 0, 0, 0, 0, 7, 5);
  b.m(FORE);
  b.sph(sleeve ? 0.07 : 0.058, ex, ey, ez, 0, 0, 0, 6, 4);
  b.limb(ex, ey, ez, hx, hy, hz, 0.056, 0.042, 7);
  b.m(HAND).sc(0.9, 1.05, 1.05).sph(0.052, hx + (hx - ex) * 0.12, hy + (hy - ey) * 0.12, hz + (hz - ez) * 0.12, 0, 0, 0, 6, 5);
}

// Head in model space (neck pivot at 0, 1.585, 0.01). beard: 0 short, 1 full with braid, 2 bushy forked;
// gear: 'band' | 'hood' | 'cap' | 'helmet'; DARK = eyes + leather headgear.
function MDL_npcHead(b, HAIR, DARK, beard, gear, HOOD) {
  b.m('skin');
  b.cyl(0.06, 0.072, 0.13, 0, 1.615, 0, 0, 0, 0, 7);
  b.sc(0.93, 1.1, 1.02).sph(0.118, 0, 1.775, 0.012, 0, 0, 0, 9, 7);
  b.taper(0.115, 0.11, 0.185, 0.17, 0.1, 0, 1.705, 0.03);
  b.taper(0.034, 0.03, 0.022, 0.016, 0.07, 0, 1.762, 0.126, -0.32, 0, 0);
  b.sc(1.15, 0.8, 1).sph(0.02, 0, 1.737, 0.139, 0, 0, 0, 5, 4);
  b.box(0.02, 0.052, 0.032, 0.112, 1.765, 0.0);
  b.box(0.02, 0.052, 0.032, -0.112, 1.765, 0.0);
  if (beard === 2) { b.sc(1, 0.8, 0.7).sph(0.05, 0.06, 1.74, 0.09, 0, 0, 0, 5, 4); b.sc(1, 0.8, 0.7).sph(0.05, -0.06, 1.74, 0.09, 0, 0, 0, 5, 4); }   // round cheeks
  b.m(DARK);
  b.sph(0.0155, 0.046, 1.781, 0.106, 0, 0, 0, 6, 4);
  b.sph(0.0155, -0.046, 1.781, 0.106, 0, 0, 0, 6, 4);
  b.m(HAIR);
  b.box(0.072, 0.022, 0.03, 0.047, 1.812, 0.107, 0.2, 0, -0.2 + (beard === 2 ? 0.3 : 0));
  b.box(0.072, 0.022, 0.03, -0.047, 1.812, 0.107, 0.2, 0, 0.2 - (beard === 2 ? 0.3 : 0));
  for (const s of [-1, 1]) b.tube([s * 0.008, 1.728, 0.128, 0.017, s * 0.052, 1.712, 0.12, 0.016, s * 0.082, 1.66, 0.105, 0.007], 5, 2, true);      // moustache
  if (beard === 0) {
    b.sc(1.0, 0.72, 0.93).sph(0.111, 0, 1.692, 0.036, 0, 0, 0, 8, 6);
    b.sc(1, 1, 0.8).sph(0.05, 0, 1.63, 0.1, 0, 0, 0, 6, 4);
  } else if (beard === 1) {
    b.sc(1.0, 0.8, 0.95).sph(0.113, 0, 1.69, 0.036, 0, 0, 0, 8, 6);
    b.tube([0, 1.7, 0.085, 0.078, 0, 1.63, 0.125, 0.068, 0, 1.555, 0.168, 0.046, 0, 1.49, 0.19, 0.03], 6, 2, true);
    b.sph(0.031, 0, 1.452, 0.196, 0, 0, 0, 6, 4);
    b.cone(0.024, 0.08, 0, 1.4, 0.198, Math.PI, 0, 0, 6);
  } else if (beard === 3) {
    // v5 scholar: long flowing sage's beard down to the chest, drooping moustache ends
    b.sc(1.04, 0.86, 1.0).sph(0.116, 0, 1.69, 0.04, 0, 0, 0, 8, 6);
    b.sc(1.08, 1, 0.9).tube([0, 1.7, 0.09, 0.084, 0, 1.6, 0.145, 0.086, 0, 1.47, 0.18, 0.072, 0, 1.34, 0.2, 0.05, 0, 1.22, 0.205, 0.026, 0, 1.15, 0.2, 0.006], 7, 2, true);
    for (const s of [-1, 1]) {
      b.tube([s * 0.055, 1.64, 0.12, 0.04, s * 0.075, 1.5, 0.155, 0.034, s * 0.07, 1.36, 0.175, 0.022, s * 0.055, 1.27, 0.18, 0.006], 5, 2, true);
      b.tube([s * 0.075, 1.68, 0.115, 0.012, s * 0.098, 1.6, 0.13, 0.01, s * 0.1, 1.5, 0.13, 0.004], 4, 2, true);           // moustache ends
    }
  } else {
    b.sc(1.08, 0.86, 1.0).sph(0.118, 0, 1.685, 0.04, 0, 0, 0, 8, 6);
    b.sc(1.25, 1, 1).tube([0, 1.69, 0.09, 0.085, 0, 1.6, 0.14, 0.085, 0, 1.5, 0.175, 0.07], 6, 2, true);
    for (const s of [-1, 1]) { b.tube([s * 0.04, 1.52, 0.17, 0.055, s * 0.07, 1.43, 0.185, 0.04, s * 0.085, 1.36, 0.18, 0.014], 5, 2, true); }
  }
  // back hair
  b.sc(1.0, 1.0, 0.75).sph(0.118, 0, 1.73, -0.045, 0, 0, 0, 8, 5);
  if (gear !== 'hood') {
    for (const s of [-1, 0, 1]) b.tube([s * 0.075, 1.74, -0.1, 0.05, s * 0.085, 1.63, -0.125, 0.045, s * 0.08, 1.54, -0.15, 0.03, s * 0.07, 1.48, -0.16, 0.012], 5, 2, true);
  }
  if (gear === 'band' || gear === 'cap') {
    b.sc(1.0, gear === 'cap' ? 0.8 : 1.06, 1.07).dome(0.127, 0, 1.772, 0.004, -0.5, 0, 0, 9, 4);
    b.box(0.03, 0.13, 0.1, 0.112, 1.735, -0.035);
    b.box(0.03, 0.13, 0.1, -0.112, 1.735, -0.035);
  }
  if (gear === 'band') {
    b.tube([0, 1.56, -0.15, 0.036, 0, 1.47, -0.178, 0.03, 0, 1.385, -0.186, 0.02], 5, 2, true);                      // tied-back tail
    b.m(DARK).sc(1, 1, 1.08).cyl(0.126, 0.128, 0.034, 0, 1.826, 0.006, -0.1, 0, 0, 10, true);
    b.box(0.02, 0.1, 0.012, 0.03, 1.75, -0.142, 0.2, 0, 0.25);
    b.box(0.02, 0.09, 0.012, -0.02, 1.755, -0.142, 0.2, 0, -0.2);
  } else if (gear === 'cap') {
    b.m(DARK).sc(1.02, 0.62, 1.08).dome(0.132, 0, 1.842, 0.0, -0.12, 0, 0, 9, 3);
    b.sc(1, 1, 1.08).cyl(0.136, 0.134, 0.03, 0, 1.842, 0.002, -0.12, 0, 0, 10, true);
  } else if (gear === 'hood') {
    b.m(HOOD || DARK);
    b.sc(1.04, 1.12, 1.16).dome(0.135, 0, 1.765, -0.012, -0.3, 0, 0, 9, 4);
    b.sc(1, 1, 1.1).arc(0.135, 0.15, 0.2, Math.PI - 2.15, 4.3, 0, 1.69, -0.012, 0, 0, 0, 7);
    b.sc(1, 1, 0.8).cyl(0.11, 0.25, 0.17, 0, 1.585, -0.005, 0, 0, 0, 9, true);
    b.cone(0.07, 0.24, 0, 1.76, -0.19, -1.9, 0, 0, 5);
  } else if (gear === 'helmet') {
    b.m('iron');
    b.sc(1.0, 1.1, 1.09).dome(0.138, 0, 1.785, 0.004, -0.1, 0, 0, 10, 4);
    b.box(0.026, 0.115, 0.014, 0, 1.742, 0.152, -0.08, 0, 0);
    b.sc(1.0, 1, 1.09).cyl(0.142, 0.142, 0.034, 0, 1.79, 0.004, -0.1, 0, 0, 10, true);
    b.tube([0, 1.8, 0.153, 0.012, 0, 1.895, 0.11, 0.013, 0, 1.94, 0.0, 0.014, 0, 1.895, -0.11, 0.013, 0, 1.8, -0.15, 0.012], 4, 3, true);
    b.sph(0.02, 0, 1.955, 0, 0, 0, 0, 5, 4);
    b.m(DARK);
    b.sc(1, 1, 1.06).arc(0.139, 0.158, 0.13, Math.PI - 1.9, 3.8, 0, 1.715, -0.004, 0, 0, 0, 7);
  }
}

function MDL_makeVillager(role) {
  const R = role === 'smith' || role === 'stable' || role === 'captain' || role === 'scholar' ? role : 'inn';
  const C = MDL_NPC_LOOK[R];
  const group = new THREE.Group();
  group.name = 'villager:' + R;
  // v5 draw-call diet: the five rigid parts are ONE skinned mesh (bones = the old pivots, weight 1) whose material groups
  // are collapsed into families (MDL_collapse): cloth / skin (/ hair / fur) keep their textures, details share one call.
  const body = new THREE.Bone(), spine = new THREE.Bone(), neck = new THREE.Bone(), shR = new THREE.Bone(), elR = new THREE.Bone();
  spine.position.set(0, 1.1, 0);
  neck.position.set(0, 0.485, 0.01);
  shR.position.set(-0.295, 0.4, 0);
  shR.rotation.order = 'YXZ';
  elR.position.set(0, -0.31, 0);
  body.add(spine); spine.add(neck, shR); shR.add(elR);
  const k = 'npc:' + R + ':';
  const TROUSER = MDL_variant('cloth', C.trouser, false, 2.9), TUNIC = MDL_variant('cloth', C.tunic, true, C.tunicBoost || 2.4);
  const HAIR = MDL_variant(C.hairTex || 'hair', C.hair, false, C.hairBoost), LD = Mats.get('leatherDark'), WOODD = MDL_vpDark();
  const rest = C.arm[0] + C.arm[3] + 0.03;                         // forearm pitch at rest (for props that must stay level)
  const SCH = R === 'scholar', GLOW = SCH ? MDL_scholarGlow() : null;

  const P = [];
  const part = (bone, key, build, ox, oy, oz) => P.push({ bone, key, build, ox, oy, oz });
  part(0, 'lower', (b) => {
    if (SCH) { MDL_scholarLower(b, TUNIC, GLOW); return; }
    MDL_npcLegs(b, TROUSER, 'leather', R === 'captain');
    if (R === 'smith') {
      b.m('leather').sc(1, 1, 0.7).arc(0.222, 0.27, 0.62, -1.15, 2.3, 0, 0.8, 0.004, 0, 0, 0, 5);            // apron skirt
      b.box(0.3, 0.04, 0.012, 0, 0.52, 0.19, -0.08, 0, 0);
    } else if (R === 'inn') {
      b.m(MDL_vpCream()).sc(1, 1, 0.74).arc(0.232, 0.285, 0.7, -1.25, 2.5, 0, 0.76, 0.004, 0, 0, 0, 6);        // long apron
    } else if (R === 'stable') {
      b.m(WOODD);                                                                                           // hay fork planted beside him
      b.limb(0.46, 0, 0.27, 0.43, 2.12, 0.27, 0.022, 0.02, 5);
      b.limb(0.33, 2.12, 0.27, 0.53, 2.12, 0.27, 0.016, 0.016, 4);
      for (const s of [-1, 0, 1]) b.tube([0.43 + s * 0.095, 2.12, 0.27, 0.014, 0.43 + s * 0.11, 2.34, 0.285, 0.012, 0.43 + s * 0.1, 2.55, 0.25, 0.006], 4, 2, true);
    } else {
      b.m('leather');                                                                                       // scabbard at the left hip
      b.sc(0.5, 1, 1).limb(0.262, 1.03, 0.04, 0.375, 0.36, -0.3, 0.05, 0.03, 6);
      b.box(0.012, 0.3, 0.03, 0.235, 1.1, 0.02, 0.3, 0, 0.3);
      b.cyl(0.018, 0.02, 0.13, 0.245, 1.135, 0.075, -0.43, 0, 0.16, 6);
      b.box(0.03, 0.03, 0.19, 0.255, 1.065, 0.055, -0.43, 0, 0.16);
      b.sc(0.8, 0.8, 1.2).sph(0.03, 0.236, 1.205, 0.105, 0, 0, 0, 6, 4);
      b.sc(0.55, 1, 1).cyl(0.03, 0.018, 0.07, 0.372, 0.375, -0.293, -0.43, 0, 0.16, 6);
    }
  });

  part(1, 'torso', (b) => {
    if (R === 'smith') {
      MDL_vikingTorso(b, 'skin', 0.272, 0.2);
      b.m('skin').sc(1, 0.6, 0.5).sph(0.12, 0.1, 1.41, 0.1, 0, 0, 0, 6, 4);
      b.sc(1, 0.6, 0.5).sph(0.12, -0.1, 1.41, 0.1, 0, 0, 0, 6, 4);
      MDL_npcArmL(b, 'skin', 'skin', 'leather', false, 0.34, 1.2, 0.07, 0.305, 0.99, 0.3);
      b.m('leather');
      b.sc(1, 1, 0.6).arc(0.276, 0.212, 0.42, -0.72, 1.44, 0, 1.31, 0.004, 0, 0, 0, 4);                      // apron bib
      b.beam(0.13, 1.5, 0.125, 0.06, 1.6, -0.02, 0.035, 0.012);
      b.beam(-0.13, 1.5, 0.125, -0.06, 1.6, -0.02, 0.035, 0.012);
      b.sc(1, 1, 0.66).cyl(0.214, 0.214, 0.07, 0, 1.115, 0, 0, 0, 0, 8, false, MDL_E8);
      b.cyl(0.058, 0.05, 0.14, 0.31, 1.03, 0.25, -0.95, 0, 0.1, 7);                                         // glove cuff
      b.m('ironDark');                                                                                      // tongs
      b.limb(0.3, 0.97, 0.33, 0.25, 0.9, 0.78, 0.011, 0.01, 4);
      b.limb(0.31, 0.985, 0.31, 0.3, 0.93, 0.78, 0.011, 0.01, 4);
      b.limb(0.31, 1.0, 0.3, 0.34, 1.07, 0.1, 0.011, 0.011, 4);
      b.limb(0.3, 0.98, 0.3, 0.3, 1.02, 0.08, 0.011, 0.011, 4);
    } else if (R === 'stable') {
      b.uv(1).m(MDL_variant('fur', null, false, 1.15));
      b.sc(1, 1, 0.6).cyl(0.292, 0.225, 0.42, 0, 1.33, 0, 0, 0, 0, 8, false, MDL_E8);
      b.sc(1, 1, 0.64).cyl(0.14, 0.286, 0.08, 0, 1.565, 0, 0, 0, 0, 8, false, MDL_E8);
      for (const s of [-1, 1]) b.sc(1.1, 0.7, 1.15).sph(0.12, s * 0.27, 1.51, 0, 0, 0, 0, 7, 4);
      for (let i = 0; i < 7; i++) { const a = i / 7 * MDL_TAU; b.cone(0.06, 0.13, Math.sin(a) * 0.23, 1.1, Math.cos(a) * 0.14, Math.PI, a, 0, 4); }
      b.m(TUNIC);
      b.cyl(0.08, 0.094, 0.04, 0, 1.6, 0, 0, 0, 0, 8);
      b.sc(1, 1, 0.68).arc(0.205, 0.255, 0.3, -1.75, 3.5, 0, 0.95, 0, 0, 0, 0, 6);
      b.sc(1, 1, 0.68).arc(0.205, 0.255, 0.3, Math.PI - 1.75, 3.5, 0, 0.95, 0, 0, 0, 0, 6);
      MDL_npcArmL(b, TUNIC, TUNIC, 'leather', true, 0.43, 1.22, 0.03, 0.435, 1.34, 0.24);
      b.m('leather');
      b.sc(1, 1, 0.66).cyl(0.232, 0.232, 0.065, 0, 1.12, 0, 0, 0, 0, 8, false, MDL_E8);
      b.box(0.09, 0.11, 0.07, -0.2, 1.04, 0.08, 0, 0.3, 0);
      for (let i = 0; i < 3; i++) b.sc(1, 1, 0.72).ring(0.27 + i * 0.012, 0.022, 0.02 + i * 0.012, 1.34 - i * 0.012, 0.0, 0.12, 0, 0.82, 12, 4);
    } else if (R === 'inn') {
      MDL_vikingTorso(b, TUNIC, 0.285, 0.262);
      b.m(TUNIC).sc(1, 0.9, 0.92).sph(0.255, 0, 1.2, 0.055, 0, 0, 0, 9, 6);                                  // belly
      b.sc(1, 1, 0.7).arc(0.24, 0.275, 0.26, Math.PI - 1.75, 3.5, 0, 0.98, 0, 0, 0, 0, 6);
      MDL_npcArmL(b, TUNIC, 'skin', 'skin', true, 0.5, 1.24, -0.07, 0.33, 1.07, 0.1);
      b.m(MDL_vpCream());
      b.sc(1, 1, 0.78).arc(0.3, 0.3, 0.34, -0.85, 1.7, 0, 1.2, 0.05, 0, 0, 0, 5);                            // apron bib over the belly
      b.sc(1, 1, 0.66).arc(0.262, 0.3, 0.14, -0.6, 1.2, 0, 1.44, 0.03, 0, 0, 0, 4);
      b.box(0.1, 0.3, 0.02, 0.24, 0.98, 0.13, 0.1, 0.5, 0.12);                                               // rag tucked into the apron strings
      b.sc(1, 1, 0.8).cyl(0.268, 0.268, 0.06, 0, 1.06, 0.02, 0.06, 0, 0, 8, false, MDL_E8);
      b.beam(0.14, 1.52, 0.12, 0.05, 1.6, -0.03, 0.03, 0.012);
      b.beam(-0.14, 1.52, 0.12, -0.05, 1.6, -0.03, 0.03, 0.012);
    } else if (SCH) {
      MDL_scholarTorso(b, TUNIC, GLOW);
    } else {
      MDL_vikingTorso(b, TUNIC, 0.27, 0.2);
      b.m(TUNIC);
      b.sc(1, 1, 0.68).arc(0.2, 0.25, 0.32, -1.75, 3.5, 0, 0.95, 0, 0, 0, 0, 6);
      MDL_npcArmL(b, TUNIC, 'leather', 'leather', true, 0.43, 1.21, -0.07, 0.275, 1.16, 0.115);
      b.m('leather');
      b.sc(1, 1, 0.66).cyl(0.212, 0.212, 0.075, 0, 1.115, 0, 0, 0, 0, 8, false, MDL_E8);
      b.beam(-0.2, 1.565, 0.105, 0.2, 1.14, 0.13, 0.055, 0.014);
      b.box(0.07, 0.07, 0.022, 0, 1.115, 0.142);
      b.m(MDL_vpCloth(0x7c2420));                                                                           // long cloak
      b.uv(1.2).sheet(6, 6, (u, v, out) => {
        const w = lerp(0.62, 0.98, v), x = (u - 0.5) * w, c = 1 - (2 * u - 1) * (2 * u - 1);
        const hem = v === 1 ? ((Math.round(u * 6) & 1) ? 0.03 : 0) : 0;
        out.set(x, 1.57 - v * 1.2 + hem, -0.13 - v * 0.1 - c * 0.09 * (0.35 + v) + (1 - c) * 0.12 * (1 - v * 0.5));
      }, 1, 1.5);
      b.uv(1);
      for (const s of [-1, 1]) b.sheet(1, 3, (u, v, out) => out.set(s * (0.3 + u * 0.035 + v * 0.07), 1.55 - v * 0.52, 0.11 - u * 0.2 - v * 0.05), 0.3, 0.7);
      b.m('furGrey');
      b.sc(1, 0.42, 0.72).sph(0.31, 0, 1.56, -0.012, 0, 0, 0, 9, 5);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * MDL_TAU + 0.39;
        b.sc(1.1, 0.85, 1).sph(0.088, Math.sin(a) * 0.19, 1.6 - Math.abs(Math.sin(a)) * 0.025, Math.cos(a) * 0.13 - 0.01, 0, a, 0, 6, 4);
      }
    }
  }, 0, 1.1, 0);

  part(2, 'head', (b) => {
    MDL_npcHead(b, HAIR, LD, C.beard, R === 'smith' ? 'band' : (R === 'stable' || SCH ? 'hood' : (R === 'inn' ? 'cap' : 'helmet')), SCH ? TUNIC : null);
  }, 0, 1.585, 0.01);

  part(3, 'uarm', (b) => {
    const bare = R === 'smith';
    b.m(bare ? 'skin' : TUNIC);
    b.limb(-0.295, 1.5, 0, -0.295, 1.19, 0, bare ? 0.075 : 0.092, bare ? 0.06 : 0.08, 7);
    b.sph(bare ? 0.086 : 0.097, -0.295, 1.495, 0, 0, 0, 0, 7, 5);
    b.sph(bare ? 0.06 : 0.07, -0.295, 1.19, 0, 0, 0, 0, 6, 4);
  }, -0.295, 1.5, 0);

  part(4, 'farm', (b) => {
    const FORE = R === 'smith' || R === 'inn' ? 'skin' : (R === 'stable' || SCH ? TUNIC : 'leather');
    const HAND = R === 'smith' || R === 'inn' || SCH ? 'skin' : 'leather';
    b.m(FORE).limb(-0.295, 1.19, 0, -0.295, 0.9, 0.006, 0.056, 0.041, 7);
    b.m(HAND).sc(0.82, 1.1, 1.0).sph(0.05, -0.295, 0.85, 0.016, 0, 0, 0, 6, 5);
    b.box(0.03, 0.05, 0.03, -0.295, 0.868, 0.055, 0.3, 0, 0);
    if (SCH) MDL_scholarCuff(b, TUNIC, GLOW, -0.295, 1.19, 0, -0.295, 0.9, 0.006);
    if (R === 'stable' || R === 'captain') b.cyl(0.05, 0.058, 0.12, -0.295, 0.97, 0.004, 0, 0, 0, 7);
    if (R === 'smith') {
      // hammer: handle almost in line with the forearm, so the head is level when the blow lands
      const dy = -0.97, dz = 0.24, hx = -0.295, hy = 0.845, hz = 0.03;
      b.m(WOODD).limb(hx, hy - dy * 0.1, hz - dz * 0.1, hx, hy + dy * 0.38, hz + dz * 0.38, 0.02, 0.023, 6);
      b.m('ironDark');
      b.push(hx, hy + dy * 0.42, hz + dz * 0.42, Math.atan2(-dz, -dy) + MDL_HPI, 0, 0);
      b.box(0.085, 0.2, 0.085, 0, 0, 0);
      b.box(0.1, 0.03, 0.1, 0, 0.085, 0);
      b.box(0.1, 0.03, 0.1, 0, -0.085, 0);
      b.pop();
    } else if (R === 'inn') {
      // mug: upright while the forearm is in its rest pose
      b.push(-0.295, 0.85, 0.035, -rest, 0, 0);
      b.m(WOODD);
      b.cyl(0.058, 0.05, 0.15, 0, 0.03, 0.05, 0, 0, 0, 8);
      b.ring(0.058, 0.009, 0, 0.09, 0.05, 0, 0, 0, 8, 3);
      b.ring(0.052, 0.009, 0, -0.02, 0.05, 0, 0, 0, 8, 3);
      b.ring(0.045, 0.012, -0.07, 0.03, 0.05, MDL_HPI, 0, 0, 7, 3);
      b.pop();
    }
  }, -0.295, 1.19, 0);

  // one skinned mesh per villager; geometry + family materials cached per role (the scholar's rune glow pulses via mdlK.x)
  let sk = MDL_GEO.get(k + 'skinned');
  if (!sk) {
    const parts = P.map((q) => ({ e: MDL_geoEntry(k + q.key, q.build, q.ox, q.oy, q.oz), ox: q.ox, oy: q.oy, oz: q.oz, bone: q.bone }));
    const keep = SCH ? { cloth: 1, skin: 1 } : { cloth: 1, skin: 1, hair: 1, fur: 1, furGrey: 1 };
    const glow = new Map();
    if (GLOW) glow.set(GLOW, 1);
    const c = MDL_collapse(parts, { keep, glow, skin: true });
    const kU = { value: new THREE.Vector3(1, 1, 1) };
    sk = { geometry: c.geometry, materials: c.fams.map((f) => MDL_glowMat(f, kU)), k: kU };
    MDL_GEO.set(k + 'skinned', sk);
  }
  const skin = new THREE.SkinnedMesh(sk.geometry, sk.materials.length === 1 ? sk.materials[0] : sk.materials);
  skin.name = 'npc:' + R;
  skin.castShadow = false;
  skin.receiveShadow = false;
  skin.add(body);
  group.add(skin);
  skin.updateMatrixWorld(true);                     // rest pose (all bone rotations 0) = bind pose
  skin.bind(new THREE.Skeleton([body, spine, neck, shR, elR]));
  skin.boundingSphere = sk.geometry.boundingSphere.clone();
  skin.boundingSphere.radius += 0.6;               // gestures / hammer blows never leave it (no per-frame recompute)
  skin.boundingBox = sk.geometry.boundingBox.clone().expandByScalar(0.6);
  const kGlow = sk.k.value;

  const proxy = MDL_shadowProxy('npc:shadow', (b) => {
    b.sc(1, 1, 0.7).cyl(0.3, 0.2, 1.5, 0, 0.82, 0, 0, 0, 0, 7);
    b.sph(0.17, 0, 1.76, 0, 0, 0, 0, 6, 4);
  });
  group.add(proxy);
  group.scale.set(C.scale[0], C.scale[1], C.scale[2]);
  // v5 scholar: soft halo around the staff gem (per instance), pulsing with the rune hem
  let gemGlow = null, gemMat = null;
  if (SCH) {
    gemMat = MDL_fxSpriteMat('glow', 0x7fc8ff, 0.7);
    gemGlow = MDL_fxSprite(gemMat, body, MDL_SCH_GEM[0], MDL_SCH_GEM[1], MDL_SCH_GEM[2], 0.5);
    gemGlow.renderOrder = 3;
  }

  let t = Math.random() * 20, wTalk = 0, wHam = 0, lastHam = 0;
  const gOff = Math.random();
  function update(dt, st) {
    dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0;
    st = st || MDL_NOSTATE;
    t += dt;
    if (t > 7200) t -= 7200;
    let hp = R === 'smith' ? +st.hammer : 0;
    if (!(hp > 0)) hp = 0; else if (hp > 1) hp -= Math.floor(hp);
    wTalk = damp(wTalk, st.talk ? 1 : 0, 6, dt);
    wHam = damp(wHam, hp > 0 ? 1 : 0, 9, dt);
    if (hp > 0) lastHam = hp;
    const br = Math.sin(t * 1.6);
    let spX = 0.03 + br * 0.012, spY = Math.sin(t * 0.33) * 0.04, spZ = Math.sin(t * 0.5) * 0.012;
    let nkX = -0.03 - br * 0.008 + Math.sin(t * 0.21 + 2) * 0.03, nkY = Math.sin(t * 0.27 + 1.3) * 0.2, nkZ = Math.sin(t * 0.17) * 0.03;
    let aX = C.arm[0] + br * 0.012, aY = C.arm[1], aZ = C.arm[2] - br * 0.01, eX = C.arm[3] + Math.sin(t * 0.7) * 0.02;
    // occasional idle gesture (sip, inspect the hammer, scratch the beard, scan the horizon)
    const gp = t * C.gRate + gOff, g = MDL_win(gp - Math.floor(gp), 0.6, 0.7, 0.88, 0.98) * (1 - wTalk) * (1 - wHam);
    if (g > 0.001) {
      aX = lerp(aX, C.idle[0], g); eX = lerp(eX, C.idle[1], g);
      nkX += C.idle[2] * g; nkY = lerp(nkY, C.idle[3], g);
      if (R === 'inn') aY = lerp(aY, 0.55, g); else if (R !== 'smith') aY = lerp(aY, 0.5, g);
    }
    if (wTalk > 0.001) {
      const w = wTalk;
      nkY *= 1 - w;
      nkX += (0.05 + Math.sin(t * 3.1) * 0.06) * w;
      nkZ += Math.sin(t * 1.3) * 0.04 * w;
      spX += 0.035 * w; spY *= 1 - 0.7 * w;
      aX = lerp(aX, C.talk[0] + Math.sin(t * 2.3) * 0.1, w);
      eX = lerp(eX, C.talk[1] + Math.sin(t * 3.7 + 1) * 0.16, w);
      aY = lerp(aY, 0.25 + Math.sin(t * 1.9) * 0.12, w);
    }
    if (wHam > 0.001) {
      // phase 0 → 0.5 raise, 0.5 → 0.72 strike (impact at 0.72), 0.72 → 1 rebound and settle
      const u = hp > 0 ? hp : lastHam, w = wHam;
      const up = MDL_ease(u / 0.5), dn = MDL_ease((u - 0.5) / 0.22), rb = MDL_win(u, 0.72, 0.8, 0.84, 1);
      const sX = lerp(lerp(-0.674, -2.3, up), -0.674, dn) - rb * 0.3;
      const el = lerp(lerp(-0.87, -1.6, up), -0.87, dn) - rb * 0.1;
      const lean = lerp(lerp(0.15, 0.0, up), 0.15, dn);
      aX = lerp(aX, sX, w); eX = lerp(eX, el, w); aY = lerp(aY, lerp(lerp(0.36, 0.12, up), 0.36, dn), w); aZ = lerp(aZ, -0.06, w);
      spX = lerp(spX, lean, w); spY = lerp(spY, lerp(0, -0.12, up) * (1 - dn), w);
      nkX = lerp(nkX, 0.34 - lean * 0.5, w); nkY = lerp(nkY, -0.05, w);
    }
    body.position.y = br * 0.004;
    body.rotation.z = Math.sin(t * 0.19 + gOff * 6) * 0.012;
    spine.rotation.set(spX, spY, spZ);
    neck.rotation.set(nkX, nkY, nkZ);
    shR.rotation.set(aX - spX * 0.0, aY, aZ);
    elR.rotation.x = eX;
    if (gemGlow) {
      const p = 0.5 + 0.5 * Math.sin(t * 1.7);
      kGlow.x = 1.0 + 0.45 * p + 0.25 * wTalk;
      gemMat.opacity = 0.45 + 0.25 * p + 0.15 * wTalk;
      const s = 0.42 + 0.1 * p + 0.06 * Math.sin(t * 5.3);
      gemGlow.scale.set(s, s, s);
    }
  }
  update(0, null);
  return { group, role: R, height: 1.95 * C.scale[1], radius: 0.45, hammerImpact: 0.72, update };
}

function MDL_makeVillageProp(kind, opts) {
  const o = opts || MDL_NOSTATE;
  switch (kind) {
    case 'tavern': return MDL_vpTavern();
    case 'smithy': return MDL_vpSmithy();
    case 'stable': return MDL_vpStable();
    case 'palisade': return MDL_vpPalisade(o);
    case 'gate': return MDL_vpGate(o);
    case 'brazier': return MDL_vpBrazier();
    case 'torch': return MDL_vpTorch();
    case 'questStone': return MDL_vpQuestStone();
    case 'treasureChest': return MDL_vpChest(o);
    case 'stall': return MDL_vpStall(o);
    case 'barrels': return MDL_vpBarrels(o);
    case 'crates': return MDL_vpCrates(o);
    case 'bench': return MDL_vpBench();
    case 'banner': return MDL_vpBanner(o);
    case 'rack': return MDL_vpRack();
    case 'well': return MDL_vpWell();
    case 'gangplank': return MDL_vpGangplank(o);
    case 'pier': return MDL_vpPier(o);
    case 'altar': return MDL_makeRuneAltar({ variant: 'village' });   // v4 (§21.7)
    default: return MDL_prop(String(kind), 0, 0, 0);          // unknown kind: empty, harmless prop
  }
}


// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
//  v4 (CONTRACT §21.7) — rune altar, elemental looks, frost tint, summon / ritual / dismiss effect.
//  No lights: glow = emissive materials, MeshBasic flames and sprites (fog:false, toneMapped:false, depthWrite:false —
//  the program of the alpha eyes / overhead bars). Shared things (textures, geometry, converted creature materials)
//  are cached at module level; only animated glow materials are per instance.
// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

const MDL_FXT = new Map();                   // name → shared fx canvas texture (lazy)
const MDL_FXG = new Map();                   // name → shared fx geometry (lazy)

// One MDL_RUNES glyph stroked into a 2D canvas (cell centre cx, cy; glyph height s; canvas y points down).
function MDL_fxGlyph(ctx, i, cx, cy, s) {
  const g = MDL_RUNES[((i % MDL_RUNES.length) + MDL_RUNES.length) % MDL_RUNES.length];
  ctx.beginPath();
  for (let k = 0; k < g.length; k += 4) {
    ctx.moveTo(cx + g[k] * s, cy - (g[k + 1] - 0.5) * s);
    ctx.lineTo(cx + g[k + 2] * s, cy - (g[k + 3] - 0.5) * s);
  }
  ctx.stroke();
}

function MDL_fxPaint(name, ctx, w, h) {
  const c = w / 2;
  ctx.clearRect(0, 0, w, h);
  if (name === 'glow') {
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.16, 'rgba(255,255,255,0.8)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.24)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.06)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (name === 'spark') {
    let g = ctx.createRadialGradient(c, c, 0, c, c, c * 0.45);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k++) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(k * MDL_HPI);
      ctx.scale(1, 0.07);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, c);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, c, 0, MDL_TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  } else if (name === 'flame') {
    // tongue of fire, base at ≈ 12 % from the bottom (sprites anchor there: center = (0.5, 0.12))
    ctx.filter = 'blur(' + Math.max(1, w * 0.035).toFixed(1) + 'px)';
    const g = ctx.createRadialGradient(c, h * 0.76, 0, c, h * 0.64, h * 0.62);
    g.addColorStop(0, 'rgba(255,226,150,1)');
    g.addColorStop(0.2, 'rgba(255,190,80,0.96)');
    g.addColorStop(0.48, 'rgba(255,124,32,0.82)');
    g.addColorStop(0.76, 'rgba(214,52,10,0.42)');
    g.addColorStop(1, 'rgba(140,20,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(c, h * 0.04);
    ctx.bezierCurveTo(c + w * 0.08, h * 0.3, c + w * 0.35, h * 0.46, c + w * 0.31, h * 0.7);
    ctx.bezierCurveTo(c + w * 0.27, h * 0.9, c - w * 0.27, h * 0.9, c - w * 0.31, h * 0.7);
    ctx.bezierCurveTo(c - w * 0.35, h * 0.46, c - w * 0.08, h * 0.3, c, h * 0.04);
    ctx.fill();
    ctx.filter = 'none';
  } else if (name === 'smoke') {
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4, q = k ? 0.24 : 0, x = c + Math.cos(a) * c * q, y = c + Math.sin(a) * c * q, r = c * (k ? 0.52 : 0.66);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.34)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.13)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (name === 'bolt') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const pts = [];
    let x = c;
    for (let i = 0; i <= 9; i++) { pts.push(x, h * (0.05 + i * 0.1)); x = c + (MDL_rnd(i * 3 + 1) - 0.5) * w * 0.42; }
    const passes = [[0.07, 'rgba(120,190,255,0.35)', 0.1], [0.03, 'rgba(205,236,255,0.95)', 0.05], [0.013, 'rgba(255,255,255,1)', 0]];
    for (const ps of passes) {
      ctx.lineWidth = w * ps[0];
      ctx.strokeStyle = ps[1];
      ctx.shadowColor = 'rgba(150,210,255,1)';
      ctx.shadowBlur = w * ps[2];
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      ctx.moveTo(pts[6], pts[7]); ctx.lineTo(pts[6] + w * 0.2, pts[7] + h * 0.12); ctx.lineTo(pts[6] + w * 0.27, pts[7] + h * 0.27);
      ctx.moveTo(pts[10], pts[11]); ctx.lineTo(pts[10] - w * 0.18, pts[11] + h * 0.1); ctx.lineTo(pts[10] - w * 0.3, pts[11] + h * 0.21);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  } else if (name === 'leaf') {                 // v6: small birch leaf for the Waldgeist look
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.moveTo(c, h * 0.08);
    ctx.quadraticCurveTo(w * 0.92, h * 0.4, c, h * 0.86);
    ctx.quadraticCurveTo(w * 0.08, h * 0.4, c, h * 0.08);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,120,120,0.9)';
    ctx.lineWidth = w * 0.03;
    ctx.beginPath(); ctx.moveTo(c, h * 0.12); ctx.lineTo(c, h * 0.95); ctx.stroke();
  } else if (name.slice(0, 4) === 'rune') {
    const i = parseInt(name.slice(4), 10) || 0;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.shadowColor = 'rgba(255,255,255,1)';
    ctx.lineWidth = w * 0.09; ctx.shadowBlur = w * 0.16;
    MDL_fxGlyph(ctx, i, c, c, w * 0.6);
    ctx.lineWidth = w * 0.05; ctx.shadowBlur = w * 0.05;
    MDL_fxGlyph(ctx, i, c, c, w * 0.6);
    ctx.shadowBlur = 0;
  } else if (name === 'circle') {
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255,255,255,0.95)';
    const ring = (r, lw, blur) => { ctx.lineWidth = lw; ctx.shadowBlur = blur; ctx.beginPath(); ctx.arc(c, c, r, 0, MDL_TAU); ctx.stroke(); };
    ring(c * 0.95, w * 0.011, w * 0.02);
    ring(c * 0.79, w * 0.006, w * 0.012);
    ring(c * 0.6, w * 0.005, w * 0.01);
    ring(c * 0.14, w * 0.006, w * 0.012);
    ctx.lineWidth = w * 0.0075;
    ctx.shadowBlur = w * 0.012;
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * MDL_TAU;
      ctx.save();
      ctx.translate(c + Math.sin(a) * c * 0.87, c - Math.cos(a) * c * 0.87);
      ctx.rotate(a);
      MDL_fxGlyph(ctx, i * 7 + 3, 0, 0, c * 0.1);
      ctx.restore();
    }
    ctx.lineWidth = w * 0.004;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * MDL_TAU, r0 = c * 0.6, r1 = c * (i % 3 ? 0.66 : 0.74);
      ctx.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0);
      ctx.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1);
    }
    ctx.stroke();
    ctx.lineWidth = w * 0.007;
    ctx.shadowBlur = w * 0.014;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      for (let j = 0; j <= 3; j++) {
        const a = (j / 3 + k / 9) * MDL_TAU, x = c + Math.sin(a) * c * 0.58, y = c - Math.cos(a) * c * 0.58;
        if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * MDL_TAU;
      ctx.beginPath();
      ctx.arc(c + Math.sin(a) * c * 0.95, c - Math.cos(a) * c * 0.95, w * 0.012, 0, MDL_TAU);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c * 0.95);
    g.addColorStop(0, 'rgba(255,255,255,0.3)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (name === 'column') {
    // vertical streaks, tiling in both directions (scrolled upwards by the summon column)
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n = 0.55 + 0.25 * Math.sin(u * MDL_TAU * 3 + 0.4) + 0.2 * Math.sin(u * MDL_TAU * 7 + 2.1);
      for (let y = 0; y < h; y += 2) {
        const v = y / h;
        const m = 0.5 + 0.5 * Math.sin(v * MDL_TAU * 2 + u * MDL_TAU * 4 + Math.sin(u * MDL_TAU * 2) * 2);
        const a = clamp(n * (0.22 + 0.78 * m * m), 0, 1);
        ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
        ctx.fillRect(x, y, 1, 2);
      }
    }
  }
}

function MDL_fxTex(name) {
  let t = MDL_FXT.get(name);
  if (t) return t;
  const size = name === 'circle' ? 512 : (name === 'column' || name === 'bolt' ? 128 : 64);
  t = makeCanvasTexture(size, size, (ctx, w, h) => MDL_fxPaint(name, ctx, w, h));
  const wrap = name === 'column' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapS = wrap;
  t.wrapT = wrap;
  t.name = 'fx:' + name;
  MDL_FXT.set(name, t);
  return t;
}

function MDL_fxGeo(name) {
  let g = MDL_FXG.get(name);
  if (g) return g;
  if (name === 'disc') {
    g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-MDL_HPI);
  } else {                                   // 'column': open, slightly narrowing tube 0..1 high, alpha fading to the top
    g = new THREE.CylinderGeometry(0.75, 1, 1, 24, 8, true);
    g.translate(0, 0.5, 0);
    const p = g.attributes.position, n = p.count, col = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const y = clamp(p.getY(i), 0, 1);
      col[i * 4] = 1; col[i * 4 + 1] = 1; col[i * 4 + 2] = 1;
      col[i * 4 + 3] = smoothstep(0, 0.12, y) * Math.pow(1 - y, 1.25);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  }
  g.computeBoundingSphere();
  MDL_FXG.set(name, g);
  return g;
}

function MDL_fxSpriteMat(tex, hex, opacity, normal) {
  const m = new THREE.SpriteMaterial({
    map: MDL_fxTex(tex), color: hex, transparent: true, opacity: opacity === undefined ? 1 : opacity,
    depthWrite: false, fog: false, toneMapped: false, blending: normal ? THREE.NormalBlending : THREE.AdditiveBlending
  });
  m.name = 'fx|' + tex;
  return m;
}

// Effect sprite: never casts, never answers raycasts (a Sprite would need raycaster.camera), tagged userData.mdlFx.
function MDL_fxSprite(mat, parent, x, y, z, s) {
  const sp = new THREE.Sprite(mat);
  sp.name = 'fx';
  sp.position.set(x, y, z);
  sp.scale.set(s, s, s);
  sp.castShadow = false;
  sp.receiveShadow = false;
  sp.raycast = MDL_NOOP;
  sp.userData.mdlFx = true;
  if (parent) parent.add(sp);
  return sp;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Rune altar ('village' ≈ 4.4 × 4.4 × 3.6 m; 'piece' = the same stone scaled to ≈ 2.6 × 2.6 × 2.4 m)
// ─────────────────────────────────────────────────────────────────────────────────────────────
let MDL_ALT_PH = null;
// Placeholder materials inside the cached geometry, swapped per instance for the pulsing glow materials.
function MDL_altarPH() {
  if (!MDL_ALT_PH) {
    const mk = (n) => { const m = new THREE.MeshLambertMaterial({ color: 0x000000 }); m.name = 'vp|altarPH|' + n; return m; };
    MDL_ALT_PH = { blue: mk('blue'), orange: mk('orange'), cap: mk('cap') };
  }
  return MDL_ALT_PH;
}

// One antler lying in local space: beam along +Y, tines towards +Z.
function MDL_altarAntler(b) {
  b.tube([0, 0, 0, 0.034, 0.02, 0.2, 0.05, 0.028, 0.03, 0.42, 0.02, 0.022, 0, 0.6, -0.06, 0.013, -0.04, 0.72, -0.08, 0.004], 5, 2, true);
  b.limb(0.01, 0.12, 0.03, 0.03, 0.22, 0.22, 0.019, 0.004, 4);
  b.limb(0.025, 0.32, 0.05, 0.06, 0.42, 0.22, 0.016, 0.004, 4);
  b.limb(0.015, 0.5, -0.02, 0.07, 0.6, 0.1, 0.013, 0.003, 4);
}

function MDL_altarBuild(b) {
  const PH = MDL_altarPH();
  // three octagonal granite steps (a flat side faces +Z); the lowest reaches below the ground for slopes
  b.m('stone');
  b.cyl(2.2, 2.26, 0.75, 0, -0.1, 0, 0, MDL_E8, 0, 8, true);      // top 0.275
  b.disc(2.2, 8, 0, 0.275, 0, MDL_E8);
  b.cyl(1.72, 1.78, 0.3, 0, 0.42, 0, 0, MDL_E8, 0, 8, true);      // top 0.57
  b.disc(1.72, 8, 0, 0.57, 0, MDL_E8);
  b.m('rock');
  b.cyl(1.25, 1.3, 0.3, 0, 0.71, 0, 0, MDL_E8, 0, 8, true);       // top 0.86
  b.disc(1.25, 8, 0, 0.86, 0, MDL_E8);
  b.m('rockDark');
  for (let i = 0; i < 8; i++) {                                    // joints between the slabs of the steps
    const a = i / 8 * MDL_TAU, a2 = a + MDL_E8;
    b.box(0.5, 0.008, 0.028, Math.sin(a) * 1.94, 0.277, Math.cos(a) * 1.94, 0, a - MDL_HPI, 0);
    b.box(0.44, 0.008, 0.028, Math.sin(a2) * 1.46, 0.572, Math.cos(a2) * 1.46, 0, a2 - MDL_HPI, 0);
  }
  // monolith (3.6 m) with a slanted, broken crown
  b.m('rock');
  b.taper(1.05, 0.52, 0.82, 0.42, 2.3, 0, 1.9, -0.4);             // 0.75 .. 3.05
  b.taper(0.82, 0.42, 0.52, 0.36, 0.42, 0, 3.26, -0.4, 0, 0, 0.06);
  b.taper(0.5, 0.36, 0.12, 0.2, 0.2, 0.03, 3.56, -0.4, 0, 0, 0.1);
  // offering table: two stone feet + a rough slab
  b.m('stone');
  for (const s of [-1, 1]) b.taper(0.3, 0.66, 0.26, 0.6, 0.38, s * 0.55, 1.05, 0.62);
  b.m('rock').box(1.62, 0.2, 0.92, 0, 1.33, 0.62);                // top 1.43, front edge z 1.08
  b.m('stone').box(1.5, 0.05, 0.8, 0, 1.445, 0.62);
  // ember bowl on the slab
  b.m('ironDark');
  b.lathe([0.1, 0, 0.2, 0.04, 0.3, 0.15, 0.33, 0.23, 0.315, 0.245], 10, 0, 1.47, 0.62);
  b.ring(0.33, 0.016, 0, 1.71, 0.62, 0, 0, 0, 12, 3);
  for (let i = 0; i < 3; i++) { const a = i / 3 * MDL_TAU; b.sph(0.03, Math.sin(a) * 0.16, 1.48, 0.62 + Math.cos(a) * 0.16, 0, 0, 0, 4, 3); }
  b.m('ember');
  b.sc(1, 0.34, 1).dome(0.3, 0, 1.64, 0.62, 0, 0, 0, 9, 3);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.7, q = 0.06 + MDL_rnd(i + 3) * 0.14;
    b.sc(1, 0.7, 1.2).sph(0.06 + MDL_rnd(i + 8) * 0.02, Math.cos(a) * q, 1.71, 0.62 + Math.sin(a) * q, 0, a, 0, 5, 3);
  }
  // offerings: crossed antlers (left), a ram skull (right), hacksilver and coins
  b.m('bone');
  b.push(-0.4, 1.5, 0.3, 0, 2.57, 0, 0.75); b.push(0, 0, 0, -MDL_HPI, 0, 0); MDL_altarAntler(b); b.pop(); b.pop();
  b.push(-0.72, 1.52, 0.36, 0, -2.68, 0.06, 0.75); b.push(0, 0, 0, -MDL_HPI, 0, 0); MDL_altarAntler(b); b.pop(); b.pop();
  b.push(0.55, 1.47, 0.62, 0, -0.4, 0);
  b.sc(0.9, 0.8, 1.05).sph(0.115, 0, 0.09, -0.02, 0, 0, 0, 8, 6);
  b.taper(0.13, 0.1, 0.075, 0.06, 0.17, 0, 0.055, 0.12, MDL_HPI - 0.2, 0, 0);
  for (const s of [-1, 1]) {
    b.tube([s * 0.06, 0.16, -0.03, 0.036, s * 0.15, 0.21, -0.09, 0.031, s * 0.21, 0.13, -0.13, 0.025, s * 0.19, 0.04, -0.06, 0.017, s * 0.13, 0.06, 0.02, 0.008], 5, 2, true);
  }
  b.m(0x15110d);
  for (const s of [-1, 1]) b.sph(0.028, s * 0.052, 0.11, 0.075, 0, 0, 0, 5, 4);
  b.box(0.04, 0.03, 0.02, 0, 0.05, 0.215);
  b.pop();
  b.m('gold');
  for (let i = 0; i < 10; i++) {
    const x = -0.3 + MDL_rnd(i + 40) * 0.74, z = 0.93 + MDL_rnd(i + 41) * 0.12;
    b.cyl(0.032, 0.032, 0.008, x, 1.474, z, (MDL_rnd(i + 50) - 0.5) * 0.12, 0, (MDL_rnd(i + 60) - 0.5) * 0.12, 8);
  }
  for (let k = 0; k < 5; k++) b.cyl(0.032, 0.032, 0.009, 0.33, 1.474 + k * 0.0095, 0.95, 0, 0, (k % 2 ? 0.03 : -0.02), 8);
  for (let i = 0; i < 6; i++) {
    const a = -0.9 + MDL_rnd(i + 70) * 1.8, r = 1.2 + MDL_rnd(i + 71) * 0.3;
    b.cyl(0.032, 0.032, 0.008, Math.sin(a) * r, r < 1.15 ? 0.864 : 0.574, Math.cos(a) * r, 0, 0, 0, 8);
  }
  b.m('iron');
  for (let i = 0; i < 3; i++) b.box(0.09, 0.012, 0.03, -0.12 + i * 0.13, 1.474, 1.0 + (i % 2) * 0.03, 0, 0.3 + i, 0);
  // four rune posts on the corners of the lowest step, crystal caps in iron claws
  for (let k = 0; k < 4; k++) {
    const a = MDL_TAU * (k + 0.5) / 4;
    b.push(Math.sin(a) * 1.9, 0.27, Math.cos(a) * 1.9, 0, a, 0);
    b.m('rock').taper(0.3, 0.26, 0.22, 0.19, 1.15, 0, 0.575, 0);
    b.m('stone').taper(0.3, 0.27, 0.34, 0.31, 0.1, 0, 1.2, 0);
    b.m(PH.blue);
    MDL_vpRune(b, k * 3 + 1, 0, 0.36, 0.122, 0.3, 0.035, 0.014);
    b.m(PH.cap).sc(1, 1.7, 1).sph(0.1, 0, 1.42, 0, 0, MDL_E8, 0, 4, 2);
    b.m('ironDark').ring(0.12, 0.014, 0, 1.27, 0, 0, 0, 0, 8, 3);
    for (let i = 0; i < 4; i++) {
      const q = i / 4 * MDL_TAU + MDL_E8;
      b.limb(Math.cos(q) * 0.12, 1.26, Math.sin(q) * 0.12, Math.cos(q) * 0.06, 1.47, Math.sin(q) * 0.06, 0.013, 0.007, 4);
    }
    b.pop();
  }
  // blue runes on the monolith (front column, sun wheel on the crown, back column, serpent lines on the sides)
  b.m(PH.blue);
  for (let i = 0; i < 5; i++) {
    const y = 1.0 + i * 0.4, z = -0.4 + lerp(0.26, 0.21, (y + 0.15 - 0.75) / 2.3) + 0.013;
    MDL_vpRune(b, i * 2 + 1, 0, y, z, 0.3, 0.042, 0.016);
  }
  b.ring(0.15, 0.022, 0, 3.24, -0.19, MDL_HPI, 0, 0, 12, 3);
  b.beam(-0.15, 3.24, -0.187, 0.15, 3.24, -0.187, 0.035, 0.014);
  b.beam(0, 3.09, -0.187, 0, 3.39, -0.187, 0.035, 0.014);
  b.push(0, 0, -0.8, 0, Math.PI, 0);
  for (let i = 0; i < 4; i++) {
    const y = 1.15 + i * 0.45, z = lerp(0.26, 0.21, (y + 0.15 - 0.75) / 2.3) + 0.013 - 0.4;
    MDL_vpRune(b, i * 3 + 2, 0, y, z, 0.32, 0.042, 0.016);
  }
  b.pop();
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 8; i++) { const y = 0.95 + i * 0.25, f = (y - 0.75) / 2.3; pts.push(s * (lerp(0.525, 0.41, f) + 0.006), y, -0.4 + Math.sin(i * 1.5) * 0.12, 0.016); }
    b.tube(pts, 4, 2, true);
  }
  // orange runes on the offering slab (front edge + a ring around the bowl)
  b.m(PH.orange);
  for (let i = 0; i < 6; i++) MDL_vpRune(b, i * 5 + 2, -0.62 + i * 0.248, 1.258, 1.083, 0.15, 0.024, 0.012);
  b.ring(0.42, 0.014, 0, 1.473, 0.62, 0, 0, 0, 18, 3);
  // scattered rubble at the foot of the platform
  b.m('rock');
  for (let i = 0; i < 7; i++) {
    const a = 0.75 + i * 0.68, r = 2.18 + MDL_rnd(i + 80) * 0.14, s = 0.12 + MDL_rnd(i + 81) * 0.12;
    b.box(s * 1.4, s, s, Math.sin(a) * r, s * 0.25, Math.cos(a) * r, MDL_rnd(i + 82) * 0.4, a, 0.2);
  }
}

function MDL_makeRuneAltar(opts) {
  const piece = !!(opts && opts.variant === 'piece');
  const SX = piece ? 0.59 : 1, SY = piece ? 0.667 : 1;
  const p = MDL_prop('altar', 4.4 * SX, 3.6 * SY, 4.4 * SX);
  p.group.name = piece ? 'prop:altar:piece' : 'prop:altar';
  p.variant = piece ? 'piece' : 'village';
  const key = piece ? 'vp:altar:piece' : 'vp:altar';
  const mesh = MDL_mesh(key, (b) => {
    b.push(0, 0, 0);
    if (piece) b.px.scale(MDL_sc.set(SX, SY, SX));
    MDL_altarBuild(b);
    b.pop();
  }, piece);
  // per-instance glow materials (pulse / flare per altar)
  const PH = MDL_altarPH();
  const blue = new THREE.MeshLambertMaterial({ color: 0x0a1e30, emissive: 0x2f9dff, emissiveIntensity: 1 });
  const orange = new THREE.MeshLambertMaterial({ color: 0x301606, emissive: 0xff6a12, emissiveIntensity: 1 });
  const cap = new THREE.MeshLambertMaterial({ color: 0x10263a, emissive: 0xa8e2ff, emissiveIntensity: 1.3 });
  blue.name = 'vp|altarRune'; orange.name = 'vp|altarRuneOrange'; cap.name = 'vp|altarCap';
  const swap = (m) => (m === PH.blue ? blue : (m === PH.orange ? orange : (m === PH.cap ? cap : m)));
  mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  mesh.receiveShadow = true;
  p.group.add(mesh);
  if (!piece) {
    const proxy = MDL_shadowProxy('vp:altar:shadow', (b) => {
      b.taper(0.95, 0.44, 0.74, 0.36, 2.3, 0, 1.9, -0.4);
      b.taper(0.74, 0.36, 0.42, 0.3, 0.5, 0, 3.3, -0.4);
      b.cyl(1.65, 1.85, 0.7, 0, 0.2, 0, 0, MDL_E8, 0, 8);
      b.box(1.5, 0.5, 0.8, 0, 1.15, 0.62);
    });
    p.group.add(proxy);
  }
  // flame in the ember bowl
  const flame = MDL_flameMesh('vp:flame', MDL_FLAME_STD);
  flame.position.set(0, 1.66 * SY, 0.62 * SX);
  p.group.add(flame);
  p.flames.push(flame);
  const fS = piece ? 0.4 : 0.62;
  // glows (sprites; hidden by a ghost: they are Sprites with userData.mdlFx)
  const gB = MDL_fxSpriteMat('glow', 0x4fb0ff, 0.75), gAura = MDL_fxSpriteMat('glow', 0x3f8cff, 0.2), gO = MDL_fxSpriteMat('glow', 0xff7a26, 0.55);
  const emberM = MDL_fxSpriteMat('spark', 0xffa848, 1);
  const moteM = [MDL_fxSpriteMat('rune0', 0x9ad8ff, 0.5), MDL_fxSpriteMat('rune3', 0x9ad8ff, 0.5), MDL_fxSpriteMat('rune6', 0x9ad8ff, 0.5)];
  const caps = [], embers = [], motes = [];
  for (let k = 0; k < 4; k++) {
    const a = MDL_TAU * (k + 0.5) / 4;
    caps.push(MDL_fxSprite(gB, p.group, Math.sin(a) * 1.9 * SX, 1.69 * SY, Math.cos(a) * 1.9 * SX, 0.8 * SX));
  }
  const aura = MDL_fxSprite(gAura, p.group, 0, 2.15 * SY, -0.05 * SX, 3.2 * SX);
  const bowl = MDL_fxSprite(gO, p.group, 0, 1.78 * SY, 0.62 * SX, 1.4 * SX);
  for (let i = 0; i < 6; i++) embers.push(MDL_fxSprite(emberM, p.group, 0, 1.8 * SY, 0.62 * SX, 0.07 * SX));
  for (let i = 0; i < 6; i++) motes.push(MDL_fxSprite(moteM[i % 3], p.group, 0, 1.5 * SY, 0, 0.22 * SX));
  p.solids.push({ x: 0, z: 0, r: piece ? 1.15 : 2.0 });
  MDL_blocker(p.blockers, 0, 2.17 * SY, -0.4 * SX, 0.52 * SX, 1.45 * SY, 0.26 * SX, 0, 'altar');
  MDL_blocker(p.blockers, 0, 1.15 * SY, 0.62 * SX, 0.81 * SX, 0.3 * SY, 0.46 * SX, 0, 'altar');
  p.anchors.fx = { x: 0, y: 0.87 * SY, z: 0, ry: 0 };
  p.anchors.top = { x: 0, y: 3.6 * SY, z: -0.4 * SX, ry: 0 };
  p.anchors.front = { x: 0, y: 0, z: 2.9 * SX, ry: Math.PI };
  p.anchors.bowl = { x: 0, y: 1.7 * SY, z: 0.62 * SX, ry: 0 };
  p.runeMaterials = { blue, orange, cap };
  const ph = Math.random() * 20;
  let near = 0;
  p.update = (dt, t, st) => {
    dt = dt > 0 ? (dt < 0.5 ? dt : 0.5) : 0;
    t = t > 0 ? t : 0;
    const fl = st && st.flare > 0 ? (st.flare < 1 ? st.flare : 1) : 0;
    near = damp(near, st && st.near ? 1 : 0, 2, dt);
    const pulse = 0.8 + 0.2 * Math.sin(t * 1.7 + ph);           // 0.6 .. 1
    const g = pulse + (2.5 - pulse) * fl;                        // flare → up to 2.5
    blue.emissiveIntensity = 1.05 * g;
    cap.emissiveIntensity = 1.35 * g + 0.15 * Math.sin(t * 5.3 + ph);
    orange.emissiveIntensity = (0.95 + 0.2 * Math.sin(t * 2.9 + ph) + 0.08 * Math.sin(t * 11.3)) * (1 + 1.2 * fl);
    gB.opacity = clamp(0.5 * g + 0.1 * near, 0, 1);
    gAura.opacity = clamp(0.1 + 0.08 * pulse + 0.1 * near + 0.45 * fl, 0, 1);
    gO.opacity = clamp(0.42 + 0.1 * Math.sin(t * 7.7 + ph) + 0.35 * fl, 0, 1);
    for (let i = 0; i < 4; i++) { const s = (0.7 + 0.12 * pulse + 0.55 * fl + 0.05 * Math.sin(t * 3.1 + i * 1.7)) * SX; caps[i].scale.set(s, s, s); }
    const as = (3.0 + 1.6 * fl) * SX;
    aura.scale.set(as, as * 1.25, as);
    const bs = (1.25 + 0.12 * Math.sin(t * 9.1 + ph) + 0.6 * fl) * SX;
    bowl.scale.set(bs, bs, bs);
    MDL_flicker(flame, t, fS * (1 + 0.75 * fl), ph, true);
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i], f = (t * (0.55 + i * 0.07) + i / embers.length) % 1, a = i * 2.3 + ph;
      e.position.set((Math.sin(a) * 0.12 + Math.sin(t * 2 + i) * 0.06 * f) * SX, (1.75 + f * (1.1 + 0.9 * fl)) * SY, (0.62 + Math.cos(a) * 0.12) * SX);
      const s = (0.05 + 0.05 * (1 - f)) * (1 + fl) * SX;
      e.scale.set(s, s, s);
    }
    const mv = 0.15 + 0.45 * near + 0.6 * fl;                    // rune motes drift up around the monolith
    for (let i = 0; i < 3; i++) moteM[i].opacity = clamp(mv, 0, 1);
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i], f = (t * 0.12 + i / motes.length) % 1, a = i * 1.047 + t * (0.35 + 0.4 * fl) + ph;
      const r = 1.05 + 0.15 * Math.sin(t * 0.8 + i);
      m.position.set(Math.sin(a) * r * SX, (1.0 + f * 2.6) * SY, (-0.4 + Math.cos(a) * r) * SX);
      const s = 0.24 * Math.sin(f * Math.PI) * (1 + 0.5 * fl) * SX;
      m.scale.set(s, s, s);
    }
  };
  p.update(0, 0, null);
  return p;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Elemental looks (fire horse, frost bear, thunder mammoth, shadow wolf) and the frost tint
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MDL_ELEM_MATS = new Map();      // 'elem|class|uuid' → converted clone of an ORIGINAL species material
const MDL_ELEM_ARRS = new Map();      // 'elem|partKey' → converted material (array) of a cached creature part
const MDL_ELEM_PULSE = { fire: [], frost: [], thunder: [], shadow: [], nature: [], rune: [] };   // flat [material, base intensity, mode]
let MDL_ELEM_R = null;

// Per element and material class: colour / map / emissive of the clone; pulse: 1 flicker, 2 crackle, 3 slow breath.
const MDL_ELEM_LOOK = {
  fire: {
    body: { color: 0x34302e, emissive: 0xff4a14, ei: 0.075, emap: 'ember', pulse: 1 },
    char: { color: 0x1e1614, emissive: 0x2a0a02, ei: 0.7 },
    flame: { color: 0x5a1a06, emissive: 0xff7a2a, ei: 1.45, emap: 'ember', pulse: 1 },
    hoof: { color: 0x3a1206, emissive: 0xff6a1a, ei: 1.4, pulse: 1 },
    eye: { color: 0x2a0a00, emissive: 0xffb040, ei: 2.2 },
    rune: { color: 0x301006, emissive: 0xff7a26, ei: 1.5, pulse: 1 },
    coat: { color: 0x3a3230, emissive: 0xff4a14, ei: 0.08, emap: 'ember', pulse: 1 },      // v6 generic classes (beasts)
    tusk: { color: 0x3a1206, emissive: 0xff6a1a, ei: 1.2, pulse: 1 },
    vein: { color: 0x301006, emissive: 0xff7a26, ei: 1.3, pulse: 1 }
  },
  frost: {
    fur: { map: 'furWhite', color: 0xb4d4f2, emissive: 0x0a2238, ei: 0.6 },
    muzzle: { map: 'furWhite', color: 0xe2f0ff, emissive: 0x0e2a40, ei: 0.5 },
    claw: { color: 0x1d3a52 },
    ice: { color: 0xdff6ff, emissive: 0x5fc8ff, ei: 0.9 },
    eye: { color: 0x0a2030, emissive: 0x8fe8ff, ei: 2.4 },
    rune: { color: 0x0a2436, emissive: 0x6fd8ff, ei: 1.6, pulse: 3 },
    crystal: { color: 0xcdeeff, emissive: 0x3a96d8, ei: 0.6, pulse: 3 },
    coat: { map: 'furWhite', color: 0xbcd8f2, emissive: 0x0a2238, ei: 0.6 },
    tusk: { color: 0xdff6ff, emissive: 0x5fc8ff, ei: 0.9 },
    vein: { color: 0x0a2436, emissive: 0x6fd8ff, ei: 1.3, pulse: 3 }
  },
  thunder: {
    fur: { map: 'furGrey', color: 0xb0bccf, emissive: 0x0a1424, ei: 1 },
    furDark: { map: 'furGrey', color: 0x7a86a0, emissive: 0x0a1424, ei: 1 },
    skin: { color: 0x2c3240 },
    tusk: { color: 0xe8f6ff, emissive: 0x8fd2ff, ei: 1.0, pulse: 2 },
    eye: { color: 0x0a1a2a, emissive: 0xd8f2ff, ei: 2.6 },
    rune: { color: 0x0a1a2c, emissive: 0xbfe6ff, ei: 1.7, pulse: 2 },
    coat: { map: 'furGrey', color: 0xb4c0d2, emissive: 0x0a1424, ei: 1 },
    vein: { color: 0x0a1a2c, emissive: 0xbfe6ff, ei: 1.4, pulse: 2 }
  },
  shadow: {
    body: { map: 'furDark', color: 0x9a86c8, emissive: 0x160a2c, ei: 1 },
    belly: { map: 'furDark', color: 0xb4a2d8, emissive: 0x160a2c, ei: 1 },
    spine: { map: 'furDark', color: 0x5a3c8a, emissive: 0x9a5cff, ei: 0.75, emap: 'furGrey', pulse: 3 },
    eye: { basic: 0xe6ccff },
    rune: { color: 0x14081e, emissive: 0x9a5cff, ei: 1.4, pulse: 3 },
    coat: { map: 'furDark', color: 0x9a86c8, emissive: 0x160a2c, ei: 1 },
    tusk: { color: 0x2a1a40, emissive: 0x9a5cff, ei: 0.7, pulse: 3 },
    vein: { color: 0x14081e, emissive: 0x9a5cff, ei: 1.2, pulse: 3 }
  },
  // v6 (§23.13): Waldgeist (moss-green body with glowing veins) and Runen (weathered stone with golden rune lines)
  nature: {
    coat: { map: 'furGrey', color: 0x7f9a62, emissive: 0x0c2a12, ei: 1 },
    dark: { map: 'furGrey', color: 0x4f6a3e, emissive: 0x0a2410, ei: 1 },
    tusk: { color: 0xd8ecc0, emissive: 0x5aff8a, ei: 0.65, pulse: 3 },
    hoof: { color: 0x2a3a1e, emissive: 0x1a5a24, ei: 0.6 },
    eye: { color: 0x0a2010, emissive: 0xa8ffc0, ei: 2.3 },
    rune: { color: 0x0a2410, emissive: 0x7dff9a, ei: 1.5, pulse: 3 },
    vein: { color: 0x14301a, emissive: 0x5aff8a, ei: 1.2, pulse: 3 },
    leaf: { color: 0x3f7a2c, emissive: 0x0e3a10, ei: 0.8 }
  },
  rune: {
    coat: { map: 'rock', color: 0x9a9284, emissive: 0x1a1206, ei: 1 },
    dark: { map: 'rock', color: 0x6a6458, emissive: 0x120c04, ei: 1 },
    tusk: { color: 0xf2e2b0, emissive: 0xffc85a, ei: 0.8, pulse: 3 },
    hoof: { color: 0x3a3428, emissive: 0x3a2808, ei: 0.6 },
    eye: { color: 0x2a1a04, emissive: 0xffe08a, ei: 2.4 },
    rune: { color: 0x2a1a04, emissive: 0xffc85a, ei: 1.6, pulse: 3 },
    vein: { color: 0x2a1a04, emissive: 0xffb83a, ei: 1.3, pulse: 3 },
    crystal: { color: 0xffe6a8, emissive: 0xffb83a, ei: 0.9, pulse: 3 }
  }
};

// v6: generic class of a material by its MDL_variant / Mats base name (fur / hide → coat, bone → tusk, eye → eye).
const MDL_ELEM_GENERIC = { fur: 'coat', furGrey: 'coat', furDark: 'coat', furWhite: 'coat', hide: 'coat', rock: 'coat', rockDark: 'coat',
  stone: 'coat', bone: 'tusk', eye: 'eye' };
const MDL_ELEM_PAIRS = { fire: 'horse', frost: 'bear', thunder: 'mammoth', shadow: 'wolf' };
function MDL_elemGeneric(elem, m) {
  const base = String((m && m.name) || '').split('|')[0];
  const c = MDL_ELEM_GENERIC[base];
  if (!c) return null;
  const L = MDL_ELEM_LOOK[elem];
  if (L && L[c]) return c;
  return c === 'coat' && L && L.fur ? 'fur' : (c === 'coat' && L && L.body ? 'body' : null);
}

function MDL_elemRefs() {
  if (MDL_ELEM_R) return MDL_ELEM_R;
  MDL_ELEM_R = {
    bone: Mats.get('bone'), eye: Mats.get('eye'), furDark: Mats.get('furDark'),
    horseCoat: MDL_variant('hide', 0xe8c4a0, false, 1.0), horseHoof: Mats.color(0x1c1814),
    bearCoat: MDL_variant('fur', 0xe6ccb4, false, 1.25), bearMuzz: MDL_variant('fur', 0xffe2c2, false, 1.6), bearClaw: Mats.color(0x16120e),
    mamCoat: MDL_variant('fur', 0xe8d4c2), mamCoatDS: MDL_variant('fur', 0xe8d4c2, true), mamShag: MDL_variant('fur', 0x9c8a7c, true),
    mamDark: MDL_variant('fur', 0xa89684), mamSkin: Mats.color(0x4c4038),
    wolfCoat: MDL_variant('furGrey', 0xc4c8d6, false, 1.25), wolfGrey: MDL_variant('furWhite', 0xb9bac4), wolfStripe: MDL_variant('furGrey', 0x74767f),
    wolfEye: Mats.basic(0xffb428)
  };
  return MDL_ELEM_R;
}

// Class of an original part material under an element (null = keep). part = cached part key without 'cr:<species>:'.
function MDL_elemClass(elem, part, m, R, sp) {
  if (!m || part === 'saddle' || part === 'bridle' || part === 'harness' || part === 'banner') return null;
  if (m.userData && m.userData.mdlKeep) return null;
  if (sp && !MDL_SPECIES[sp]) {                               // v6: beasts of 32-beasts.js
    const B = MDL_beastEntry(sp);
    if (B && typeof B.elemClass === 'function') {
      let c;
      try { c = B.elemClass(elem, part, m); } catch (e) { c = undefined; }
      if (c !== undefined) return c && MDL_ELEM_LOOK[elem] && MDL_ELEM_LOOK[elem][c] ? c : null;
    }
    return MDL_elemGeneric(elem, m);
  }
  if (sp && MDL_ELEM_PAIRS[elem] !== sp) return MDL_elemGeneric(elem, m);   // v6: other pairings get the generic conversion
  if (elem === 'fire') {
    if (m === R.eye) return 'eye';
    if (m === R.horseHoof) return 'hoof';
    if (m === R.horseCoat) return 'body';
    if (m === R.furDark) return (part === 'neck' || part === 'tail' || part === 'tail2') ? 'flame' : 'char';
    return part === 'neck' ? 'flame' : null;                 // the pale under-mane
  }
  if (elem === 'frost') {
    if (m === R.eye) return 'eye';
    if (m === R.bone) return 'ice';
    if (m === R.bearCoat) return 'fur';
    if (m === R.bearMuzz) return 'muzzle';
    if (m === R.bearClaw) return 'claw';
    return null;
  }
  if (elem === 'thunder') {
    if (m === R.eye) return 'eye';
    if (m === R.bone) return part === 'head' ? 'tusk' : null;
    if (m === R.mamCoat || m === R.mamCoatDS) return 'fur';
    if (m === R.mamShag || m === R.mamDark) return 'furDark';
    if (m === R.mamSkin) return 'skin';
    return null;
  }
  if (elem === 'shadow') {
    if (m === R.wolfEye) return 'eye';
    if (m === R.wolfCoat) return 'body';
    if (m === R.wolfGrey) return 'belly';
    if (m === R.wolfStripe) return 'spine';
  }
  return null;
}

function MDL_elemMat(elem, cls, src) {
  if (!cls || !src) return src;
  const key = elem + '|' + cls + '|' + src.uuid;
  let m = MDL_ELEM_MATS.get(key);
  if (m) return m;
  const L = MDL_ELEM_LOOK[elem][cls];
  m = src.clone();
  if (L.map && m.map) { const t = Mats.texture(L.map); if (t) m.map = t; }
  if (L.color !== undefined && m.color) m.color.setHex(L.color);
  if (L.basic !== undefined && m.color) m.color.setHex(L.basic);
  if (L.emissive !== undefined && m.emissive) { m.emissive.setHex(L.emissive); m.emissiveIntensity = L.ei !== undefined ? L.ei : 1; }
  if (L.emap && m.emissive) { const t = Mats.texture(L.emap); if (t) { m.emissiveMap = t; m.needsUpdate = true; } }
  m.name = 'elem|' + elem + '|' + cls;
  if (L.pulse && m.emissive) MDL_ELEM_PULSE[elem].push(m, m.emissiveIntensity, L.pulse);
  MDL_ELEM_MATS.set(key, m);
  return m;
}

// Stand-alone element material (rune marks, ice crystals) — cached, flat-shaded Lambert.
function MDL_elemOwnMat(elem, cls) {
  const key = elem + '|' + cls + '|own';
  let m = MDL_ELEM_MATS.get(key);
  if (m) return m;
  const L = MDL_ELEM_LOOK[elem][cls];
  m = new THREE.MeshLambertMaterial({ color: L.color, emissive: L.emissive, emissiveIntensity: L.ei, flatShading: true });
  m.name = 'elem|' + elem + '|' + cls;
  if (L.pulse) MDL_ELEM_PULSE[elem].push(m, L.ei, L.pulse);
  MDL_ELEM_MATS.set(key, m);
  return m;
}

// A glowing glyph on a body surface: centre (x, y, z) in model space, facing ry; its top leans `lean` rad into the body.
function MDL_elemRune(b, i, x, y, z, ry, lean, s) {
  b.push(x, y, z, 0, ry, 0);
  b.push(0, 0, 0, -lean, 0, 0);
  MDL_vpRune(b, i, 0, -s / 2, 0, s, s * 0.13, s * 0.06);
  b.pop();
  b.pop();
}

// Ice crystal spike from (x, y, z) leaning by (lx, lz) radians.
function MDL_elemSpike(b, x, y, z, h, r, lx, lz) {
  b.limb(x, y - r, z, x + Math.sin(lz) * h, y + Math.cos(lx) * Math.cos(lz) * h, z + Math.sin(lx) * h, r, 0.002, 5);
}

// Kinds of effect sprites: 1 mane flame, 2 tail flame, 3 hoof flame, 4 glow, 5 ember, 6 sparkle, 7 breath, 8 bolt,
// 9 flicker glow, 10 smoke puff, 11 wisp, 12 body spark.
class MDL_ElemLook {
  constructor(model, elem) {
    const g = model.isObject3D ? model : model.group;
    this.group = g;
    this.elem = elem;
    this.species = (g.userData && g.userData.mdlSpecies) || model.species || '';
    this.abs = (g.userData && g.userData.mdlAbs) || {};
    this.t = 0; this.run = 0; this.rid = 0;
    this.fx = []; this.extras = []; this.hidden = []; this.mats = []; this.base = []; this.boltMats = null; this.wispMat = null;
    const R = MDL_elemRefs();
    // 1. materials of every cached creature part
    g.traverse((o) => {
      if (!o.isMesh || o.userData.mdlFx) return;
      const ud = o.geometry && o.geometry.userData;
      if (!ud || typeof ud.mdlKey !== 'string' || ud.mdlKey.slice(0, 3) !== 'cr:' || !ud.mdlMats) return;
      if (o.userData.mdlPreTint !== undefined) { o.material = o.userData.mdlPreTint; delete o.userData.mdlPreTint; }
      const ck = elem + '|' + ud.mdlKey;
      let mat = MDL_ELEM_ARRS.get(ck);
      if (mat === undefined) {
        const i1 = ud.mdlKey.indexOf(':', 3), part = i1 > 0 ? ud.mdlKey.slice(i1 + 1) : '';
        const arr = ud.mdlMats.map((m) => MDL_elemMat(elem, MDL_elemClass(elem, part, m, R, this.species), m));
        mat = arr.length === 1 ? arr[0] : arr;
        MDL_ELEM_ARRS.set(ck, mat);
      }
      this.base.push(o, o.material);
      o.material = mat;
    });
    // 2. foreign glow objects on the head (e.g. the ember eyes of an alpha) give way to the elemental eyes
    const head = this.pivot('head');
    if (head) {
      for (const o of head.children) {
        if (o.userData && o.userData.mdlFx) continue;
        const own = o.isMesh && o.geometry && o.geometry.userData && o.geometry.userData.mdlKey;
        if ((o.isMesh && !own) || o.isSprite) { o.visible = false; this.hidden.push(o); }
      }
    }
    // 3. element dressing
    const sp = this.species;
    const B = MDL_SPECIES[sp] ? null : MDL_beastEntry(sp);
    let dressed = false;
    if (B && B.dress && typeof B.dress[elem] === 'function') {      // v6: beast + element dressing of 32-beasts.js
      try { B.dress[elem](this); dressed = true; } catch (e) { MDL_BEAST_ERR[sp + ':' + elem] = String(e && e.message || e); }
    }
    if (dressed) { /* done */ }
    else if (elem === 'fire' && sp === 'horse') this._fire();
    else if (elem === 'frost' && sp === 'bear') this._frost();
    else if (elem === 'thunder' && sp === 'mammoth') this._thunder();
    else if (elem === 'shadow' && sp === 'wolf') this._shadow();
    else this._generic();
    this.update(0, 0, MDL_NOSTATE);
  }

  pivot(name) {
    const o = this.group.getObjectByName(name);
    return o && this.abs[name] ? o : null;
  }

  // Sprite at a MODEL-space point, parented to a pivot (null / missing pivot → the model group itself).
  spr(mat, pivotName, x, y, z, size, kind, ph, extra) {
    let par = pivotName ? this.pivot(pivotName) : null, ax = 0, ay = 0, az = 0;
    if (par) { const a = this.abs[pivotName]; ax = a[0]; ay = a[1]; az = a[2]; } else par = this.group;
    const s = MDL_fxSprite(mat, par, x - ax, y - ay, z - az, size);
    const r = { s, k: kind, x: x - ax, y: y - ay, z: z - az, sz: size, ph: ph === undefined ? this.fx.length * 1.37 : ph, q: extra || 0, m: mat, on: false, tm: 0 };
    this.fx.push(r);
    return r;
  }

  mat(tex, hex, opacity, normal) { const m = MDL_fxSpriteMat(tex, hex, opacity, normal); this.mats.push(m); return m; }

  // Extra cached mesh authored in model space, attached to a pivot.
  extra(key, pivotName, build) {
    const par = this.pivot(pivotName);
    if (!par) return null;
    const a = this.abs[pivotName];
    const mesh = MDL_mesh(key, build, false, a[0], a[1], a[2]);
    mesh.userData.mdlFx = true;
    mesh.raycast = MDL_NOOP;
    par.add(mesh);
    this.extras.push(mesh);
    return mesh;
  }

  _fire() {
    const RUNE = MDL_elemOwnMat('fire', 'rune');
    this.extra('elem:fire:horse:body', 'body', (b) => {
      b.m(RUNE);
      for (const s of [-1, 1]) {
        MDL_elemRune(b, 0, s * 0.302, 1.2, 0.46, s * MDL_HPI, 0.12, 0.24);
        MDL_elemRune(b, 6, s * 0.305, 1.24, -0.58, s * MDL_HPI, 0.1, 0.24);
      }
    });
    const flame = this.mat('flame', 0xffb478, 0.72), glow = this.mat('glow', 0xff8a2a, 0.85), ember = this.mat('spark', 0xffb050, 1);
    const mane = (r) => { r.s.center.set(0.5, 0.12); return r; };
    for (let i = 0; i < 9; i++) {
      const f = i / 8;
      mane(this.spr(flame, 'neck', (i % 2 ? 0.025 : -0.025), lerp(1.78, 2.06, f), lerp(0.6, 1.1, f), lerp(0.4, 0.27, f), 1));
    }
    mane(this.spr(flame, 'head', 0, 1.99, 1.27, 0.3, 1));
    mane(this.spr(flame, 'tail', 0, 1.44, -0.94, 0.38, 2));
    mane(this.spr(flame, 'tail', 0, 1.32, -1.07, 0.42, 2));
    mane(this.spr(flame, 'tail2', 0, 0.96, -1.15, 0.44, 2));
    mane(this.spr(flame, 'tail2', 0, 0.66, -1.13, 0.38, 2));
    mane(this.spr(flame, 'tail2', 0, 0.42, -1.08, 0.3, 2));
    for (const n of ['flLk', 'flRk', 'hlLk', 'hlRk']) {
      const a = this.abs[n];
      if (a) mane(this.spr(flame, n, a[0], 0.0, n[0] === 'f' ? 0.52 : -0.7, 0.3, 3));
    }
    for (const s of [-1, 1]) this.spr(glow, 'head', s * 0.118, 1.83, 1.35, 0.17, 4);
    for (let i = 0; i < 6; i++) {
      const f = (i + 0.5) / 6;
      this.spr(ember, 'neck', 0, lerp(1.85, 2.15, f), lerp(0.6, 1.1, f), 0.09, 5, i * 0.167);
    }
  }

  _frost() {
    const RUNE = MDL_elemOwnMat('frost', 'rune'), ICE = MDL_elemOwnMat('frost', 'crystal');
    this.extra('elem:frost:bear:body', 'body', (b) => {
      b.m(RUNE);
      for (const s of [-1, 1]) {
        MDL_elemRune(b, 1, s * 0.515, 1.22, 0.42, s * MDL_HPI, 0.32, 0.3);
        MDL_elemRune(b, 9, s * 0.56, 0.98, -0.42, s * MDL_HPI, 0.05, 0.34);
      }
      b.m(ICE);
      const spine = [[0, 1.8, 0.42, 0.34, 0.075], [0, 1.68, 0.02, 0.26, 0.06], [0, 1.53, -0.42, 0.22, 0.055], [0, 1.47, -0.82, 0.16, 0.045]];
      for (let i = 0; i < spine.length; i++) {
        const c = spine[i];
        MDL_elemSpike(b, c[0], c[1], c[2], c[3], c[4], -0.25, 0);
        MDL_elemSpike(b, c[0] + 0.07, c[1] - 0.03, c[2] + 0.06, c[3] * 0.65, c[4] * 0.75, -0.1, 0.55);
        MDL_elemSpike(b, c[0] - 0.07, c[1] - 0.03, c[2] - 0.05, c[3] * 0.6, c[4] * 0.7, -0.4, -0.6);
      }
      for (const s of [-1, 1]) {
        MDL_elemSpike(b, s * 0.38, 1.58, 0.58, 0.22, 0.05, 0.1, s * 0.8);
        MDL_elemSpike(b, s * 0.33, 1.65, 0.34, 0.17, 0.045, -0.2, s * 0.6);
      }
    });
    const glow = this.mat('glow', 0x8fe8ff, 0.9), sparkle = this.mat('spark', 0xd2f4ff, 1);
    for (const s of [-1, 1]) this.spr(glow, 'head', s * 0.13, 1.14, 1.53, 0.2, 4);
    for (let i = 0; i < 7; i++) this.spr(sparkle, null, 0.85 + MDL_rnd(i + 5) * 0.2, 1.0 + MDL_rnd(i + 6) * 0.7, -0.1, 0.16, 6, i / 7);
    const breath = this.mat('smoke', 0xeaf6ff, 0, true);
    this.spr(breath, 'head', 0, 0.98, 1.84, 0.5, 7, 0);
    for (let i = 0; i < 4; i++) {                // cold mist curling up from the paws
      const m = this.mat('smoke', 0xd8eeff, 0, true);
      this.spr(m, null, i % 2 ? 0.36 : -0.36, 0.06, i < 2 ? 0.6 : -0.62, 0.6, 10, i * 0.25, 0.3);
    }
  }

  _thunder() {
    const RUNE = MDL_elemOwnMat('thunder', 'rune');
    this.extra('elem:thunder:mammoth:head', 'head', (b) => {
      b.m(RUNE);
      b.push(0, 4.12, 3.2, -0.4, 0, 0);
      MDL_vpRune(b, 8, 0, 0, 0, 0.5, 0.07, 0.03);
      b.pop();
      // glowing bands around the tusks
      const T = [0.4, 3.12, 2.94, 0.52, 2.45, 3.4, 0.8, 1.75, 4.2, 1.02, 1.5, 5.1];
      for (const s of [-1, 1]) {
        for (const k of [1, 2]) {
          const i0 = (k - 1) * 3, i1 = (k + 1) * 3;
          MDL_a.set((T[i1] - T[i0]) * s, T[i1 + 1] - T[i0 + 1], T[i1 + 2] - T[i0 + 2]).normalize();
          MDL_q.setFromUnitVectors(MDL_Y, MDL_a);
          MDL_eu.setFromQuaternion(MDL_q, 'XYZ');
          const rx = MDL_eu.x, ry = MDL_eu.y, rz = MDL_eu.z;
          b.ring(k === 1 ? 0.2 : 0.18, 0.028, s * T[k * 3], T[k * 3 + 1], T[k * 3 + 2], rx, ry, rz, 12, 3);
        }
      }
    });
    this.extra('elem:thunder:mammoth:body', 'body', (b) => {
      b.m(RUNE);
      for (const s of [-1, 1]) {                 // a lightning brand on each flank, a Tiwaz rune on the shoulder
        b.push(s * 0.98, 3.88, -0.55, 0, s * MDL_HPI, 0);
        b.push(0, 0, 0, -0.42, 0, 0);
        const Z = [-0.12, 0.42, 0.14, 0.04, -0.1, 0.02, 0.16, -0.42];
        for (let i = 0; i < Z.length - 2; i += 2) b.beam(Z[i] * 1.2, Z[i + 1] * 1.2, 0, Z[i + 2] * 1.2, Z[i + 3] * 1.2, 0, 0.075, 0.035);
        b.pop();
        b.pop();
        MDL_elemRune(b, 6, s * 0.93, 4.12, 0.75, s * MDL_HPI, 0.6, 0.48);
      }
    });
    this.boltMats = [this.mat('bolt', 0xcfe8ff, 1), this.mat('bolt', 0xbfe0ff, 1), this.mat('bolt', 0xe6f4ff, 1)];
    const glow = this.mat('glow', 0xbfe6ff, 0.9), tip = this.mat('glow', 0x9fd6ff, 0.8), spark = this.mat('spark', 0xe0f2ff, 1);
    const TP = [0.8, 1.75, 4.2, 1.1, 1.02, 1.5, 5.1, 1.0, 0.92, 1.85, 5.85, 0.85];
    for (const s of [-1, 1]) {
      for (let i = 0; i < TP.length; i += 4) this.spr(this.boltMats[(i / 4) % 3], 'head', s * TP[i], TP[i + 1], TP[i + 2], TP[i + 3], 8);
      this.spr(tip, 'head', s * 0.32, 2.96, 6.1, 0.75, 9);
      this.spr(glow, 'head', s * 0.6, 3.95, 2.98, 0.5, 4);
    }
    const BS = [0.62, 4.35, 0.6, -0.55, 4.4, -0.3, 0.95, 3.9, -1.3, -0.9, 3.95, 0.9, 0, 4.95, 0.95, 0.2, 4.5, -1.9];
    for (let i = 0; i < BS.length; i += 3) this.spr(spark, null, BS[i], BS[i + 1], BS[i + 2], 0.55, 12);
  }

  _shadow() {
    const RUNE = MDL_elemOwnMat('shadow', 'rune');
    this.extra('elem:shadow:wolf:body', 'body', (b) => {
      b.m(RUNE);
      for (const s of [-1, 1]) MDL_elemRune(b, 2, s * 0.207, 0.67, 0.3, s * MDL_HPI, 0.12, 0.16);
    });
    const eye = this.mat('glow', 0xc08cff, 1), halo = this.mat('glow', 0x6a3cff, 0.45), wisp = this.mat('glow', 0x9a66ff, 0.85);
    this.wispMat = wisp;
    for (const s of [-1, 1]) {
      this.spr(eye, 'head', s * 0.07, 0.99, 0.885, 0.15, 4);
      this.spr(halo, 'head', s * 0.075, 0.99, 0.88, 0.34, 4);
    }
    const P = [0.12, 0.06, 0.42, -0.12, 0.06, 0.42, 0.12, 0.06, -0.5, -0.12, 0.06, -0.5, 0, 0.3, -0.05];
    for (let i = 0; i < P.length; i += 3) {
      for (let k = 0; k < 2; k++) {
        const m = this.mat('smoke', 0x2a1844, 0, true);
        this.spr(m, null, P[i], P[i + 1], P[i + 2], 0.36, 10, k * 0.5 + i * 0.13, 0.7);
      }
    }
    for (let w = 0; w < 3; w++) for (let k = 0; k < 3; k++) this.spr(wisp, null, 0.45, 0.8, -0.1, 0.24 * (1 - k * 0.26), 11, w / 3, k);
  }

  _generic() {
    const L = MDL_ELEM_LOOK[this.elem], hex = L && L.eye && (L.eye.emissive || L.eye.basic) || 0xffffff;
    const g = this.mat('glow', hex, 0.8);
    const head = this.abs.head;
    if (head) this.spr(g, 'head', head[0], head[1], head[2], 0.5, 4);
    this._ambient(1);
  }

  // v6: element-typed ambient effects sized from the rig (any species; beasts without an own dressing, nature / rune)
  _ambient(k) {
    const body = this.abs.body || [0, 1, 0], head = this.abs.head || [0, body[1] * 1.3, body[1] * 0.6];
    const cy = body[1], rx = Math.max(0.45, cy * 0.62) * (k || 1), hz = Math.max(0.3, Math.abs(head[2]) * 0.4);
    const e = this.elem;
    if (e === 'nature') {
      const fly = this.mat('glow', 0xb8ff7a, 0.9), leaf = this.mat('leaf', 0x9adf6a, 0.95, true);
      for (let i = 0; i < 4; i++) this.spr(fly, null, rx * (1 + MDL_rnd(i + 31) * 0.35), cy * (0.5 + MDL_rnd(i + 32) * 0.9), hz * 0.2, 0.14, 13, i / 4);
      for (let i = 0; i < 3; i++) this.spr(leaf, null, rx * 0.9, cy * (1.0 + MDL_rnd(i + 41) * 0.6), hz * 0.1, 0.17, 15, i / 3);
      const halo = this.mat('glow', 0x5aff8a, 0.35);
      this.spr(halo, null, 0, cy * 0.9, 0, cy * 2.2, 4);
    } else if (e === 'rune') {
      const R = [this.mat('rune1', 0xffd27a, 0.9), this.mat('rune4', 0xffc85a, 0.9), this.mat('rune7', 0xffe0a0, 0.9)];
      for (let i = 0; i < 4; i++) this.spr(R[i % 3], null, rx * 1.25, cy * (0.9 + (i & 1) * 0.45), 0, 0.3, 14, i / 4);
      const halo = this.mat('glow', 0xffb83a, 0.3);
      this.spr(halo, null, 0, cy * 0.9, 0, cy * 2.3, 4);
    } else if (e === 'fire') {
      const ember = this.mat('spark', 0xffb050, 1);
      for (let i = 0; i < 8; i++) this.spr(ember, null, (MDL_rnd(i + 51) - 0.5) * rx, cy * (1.0 + MDL_rnd(i + 52) * 0.3), (MDL_rnd(i + 53) - 0.5) * hz * 3, 0.1, 5, i / 8);
    } else if (e === 'frost') {
      const sp = this.mat('spark', 0xd2f4ff, 1);
      for (let i = 0; i < 7; i++) this.spr(sp, null, rx * 1.3, cy * (0.6 + MDL_rnd(i + 61) * 0.8), 0, 0.15, 6, i / 7);
    } else if (e === 'thunder') {
      const sp = this.mat('spark', 0xe0f2ff, 1);
      for (let i = 0; i < 6; i++) this.spr(sp, null, (MDL_rnd(i + 71) - 0.5) * rx * 1.6, cy * (0.9 + MDL_rnd(i + 72) * 0.5), (MDL_rnd(i + 73) - 0.5) * hz * 3, 0.4, 12);
    } else if (e === 'shadow') {
      const w = this.mat('glow', 0x9a66ff, 0.85);
      this.wispMat = w;
      for (let q = 0; q < 2; q++) for (let k2 = 0; k2 < 3; k2++) this.spr(w, null, rx * 1.2, cy * 0.9, 0, 0.24 * (1 - k2 * 0.26), 11, q / 2, k2);
    }
  }

  update(dt, t, st) {
    dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0;
    this.t += dt;
    const T = (typeof t === 'number' && t === t && t > 0) ? t : this.t;
    st = st || MDL_NOSTATE;
    const sp = st.speed > 0 ? (st.speed < 30 ? st.speed : 30) : 0;
    this.run = damp(this.run, st.running ? 1 : clamp(sp / 9, 0, 1), 4, dt);
    this.rid = damp(this.rid, st.ridden ? 1 : 0, 4, dt);
    const run = this.run, rid = this.rid;
    // shared emissive pulse of this element's materials
    const P = MDL_ELEM_PULSE[this.elem];
    if (P) {
      const flick = 0.88 + 0.12 * Math.sin(T * 9.3) + 0.07 * Math.sin(T * 23.1);
      const crack = 0.8 + 0.2 * Math.sin(T * 3.1) + (Math.sin(T * 17.3) > 0.93 ? 0.7 : 0);
      const breath = 0.72 + 0.28 * Math.sin(T * 1.3);
      for (let i = 0; i < P.length; i += 3) P[i].emissiveIntensity = P[i + 1] * (P[i + 2] === 1 ? flick : (P[i + 2] === 2 ? crack : breath));
    }
    if (this.wispMat) this.wispMat.opacity = 0.85 * (1 - 0.55 * rid);
    const fx = this.fx;
    for (let i = 0; i < fx.length; i++) {
      const r = fx[i], s = r.s, ph = r.ph;
      switch (r.k) {
        case 1: case 2: case 3: {                // flames
          const fl = Math.sin(T * 13.1 + ph) * 0.5 + Math.sin(T * 21.7 + ph * 1.7) * 0.3 + Math.sin(T * 7.3 + ph * 0.6) * 0.2;
          const mf = r.k === 1 ? 1 - 0.22 * rid : 1;
          const w = r.sz * (0.72 + 0.1 * fl) * mf, h = r.sz * ((r.k === 3 ? 1.0 : 1.2) + 0.3 * fl + (r.k === 3 ? 0.7 : 0.55) * run) * mf;
          s.scale.set(w, h, 1);
          s.position.set(r.x, r.y + 0.02 * fl, r.z - run * r.sz * 0.35);
          break;
        }
        case 4: {                                // steady glow (eyes)
          const k = r.sz * (0.92 + 0.08 * Math.sin(T * 3.3 + ph));
          s.scale.set(k, k, k);
          break;
        }
        case 5: {                                // embers rising from the mane
          const f = (T * 0.95 + ph) % 1, k = r.sz * (1 - f * 0.8);
          s.position.set(r.x + Math.sin(ph * 7 + T * 3) * 0.06 * f, r.y + f * (0.7 + 0.3 * run), r.z - f * (0.15 + 0.9 * run));
          s.scale.set(k, k, k);
          break;
        }
        case 6: {                                // frost sparkles around the body (model space)
          const a = ph * MDL_TAU + T * 0.45, tw = Math.sin(T * 2.3 + ph * 9.1), k = r.sz * (0.2 + (tw > 0 ? tw * tw * tw : 0) * 1.1);
          s.position.set(Math.sin(a) * r.x * 0.75, r.y + 0.25 * Math.sin(T * 0.8 + ph * 5), r.z + Math.cos(a) * r.x * 1.35);
          s.scale.set(k, k, k);
          break;
        }
        case 7: {                                // cold breath puff
          const f = (T / 2.6 + ph) % 1;
          if (f > 0.55) { s.visible = false; break; }
          const u = f / 0.55;
          s.visible = true;
          s.position.set(r.x, r.y + u * 0.12, r.z + u * 0.45);
          const k = r.sz * (0.35 + 1.1 * u);
          s.scale.set(k, k, k);
          r.m.opacity = 0.42 * Math.sin(u * Math.PI);
          break;
        }
        case 8: {                                // flickering lightning on the tusks
          r.tm -= dt;
          if (r.tm <= 0) {
            r.on = !r.on && Math.random() < 0.85;
            r.tm = r.on ? 0.05 + Math.random() * 0.09 : 0.04 + Math.random() * 0.5;
            if (r.on) {
              const k = r.sz * (0.7 + Math.random() * 0.6);
              s.scale.set(k, k, k);
              r.m.rotation = Math.random() * MDL_TAU;
            }
          }
          s.visible = r.on;
          break;
        }
        case 9: {                                // flickering glow (tusk tips)
          const k = r.sz * (0.75 + 0.25 * Math.sin(T * 11 + ph) * Math.sin(T * 4.3 + ph * 2));
          s.scale.set(k, k, k);
          break;
        }
        case 10: {                               // smoke / mist puffs rising from the paws, trailing when moving
          const f = (T / 1.35 + ph) % 1;
          s.position.set(r.x + Math.sin(ph * 13.7) * 0.05, r.y + f * 0.45, r.z - f * (0.12 + sp * 0.11));
          const k = r.sz * (0.55 + 1.1 * f);
          s.scale.set(k, k, k);
          r.m.opacity = r.q * Math.sin(f * Math.PI) * (1 - 0.35 * rid);
          break;
        }
        case 11: {                               // violet wisps circling the body with short trails
          const a = T * 1.7 + ph * MDL_TAU - r.q * 0.22;
          s.position.set(Math.sin(a) * r.x, r.y + 0.14 * Math.sin(T * 2.1 + ph * 4 - r.q * 0.2), r.z + Math.cos(a) * r.x * 1.5);
          break;
        }
        case 13: {                               // v6: fireflies drifting around the body (model space)
          const a = T * 0.55 + ph * MDL_TAU, tw = Math.sin(T * 3.1 + ph * 17);
          s.position.set(Math.sin(a + Math.sin(T * 0.9 + ph * 3)) * r.x, r.y + Math.sin(T * 1.3 + ph * 4) * 0.25, r.z + Math.cos(a) * r.x * 1.3);
          const k = r.sz * (0.45 + (tw > 0 ? tw : 0) * 0.9);
          s.scale.set(k, k, k);
          break;
        }
        case 14: {                               // v6: floating runes circling slowly
          const a = T * 0.5 + ph * MDL_TAU;
          s.position.set(Math.sin(a) * r.x, r.y + 0.12 * Math.sin(T * 1.1 + ph * 3), r.z + Math.cos(a) * r.x * 1.25);
          const k = r.sz * (0.85 + 0.15 * Math.sin(T * 2.3 + ph * 5));
          s.scale.set(k, k, k);
          break;
        }
        case 15: {                               // v6: leaves drifting down from the back
          const f = (T * 0.22 + ph) % 1, a = ph * MDL_TAU + T * 0.4;
          s.position.set(Math.sin(a) * r.x * (0.4 + 0.6 * f), r.y - f * r.y * 0.9, r.z + Math.cos(a) * r.x * 0.8);
          const k = r.sz * (1 - 0.4 * f);
          s.scale.set(k, k, k);
          r.m.rotation = T * 1.3 + ph * 4;
          break;
        }
        case 12: {                               // short sparks crawling over the fur
          r.tm -= dt;
          if (r.tm <= 0) { r.on = !r.on && Math.random() < 0.7; r.tm = r.on ? 0.06 + Math.random() * 0.08 : 0.2 + Math.random() * 1.4; }
          s.visible = r.on;
          if (r.on) { const k = r.sz * (0.6 + Math.random() * 0.6); s.scale.set(k, k, k); }
          break;
        }
        default: break;
      }
    }
  }

  // Restores the creature's previous materials and removes the dressing (not needed by the game: models of
  // dismissed elementals are discarded; used when a look is replaced).
  dispose() {
    for (const r of this.fx) if (r.s.parent) r.s.parent.remove(r.s);
    for (const m of this.extras) if (m.parent) m.parent.remove(m);
    for (const o of this.hidden) o.visible = true;
    for (let i = 0; i < this.base.length; i += 2) {
      const o = this.base[i];
      o.material = this.base[i + 1];
      if (o.userData.mdlPreTint !== undefined) delete o.userData.mdlPreTint;    // a frost tint over the look ends with it
    }
    for (const m of this.mats) m.dispose();
    this.fx.length = 0; this.extras.length = 0; this.hidden.length = 0; this.base.length = 0; this.mats.length = 0;
    if (this.group.userData.mdlElemLook === this) delete this.group.userData.mdlElemLook;
  }
}

const MDL_ELEM_NONE = Object.freeze({ elem: null, update: MDL_NOOP, dispose: MDL_NOOP });

function MDL_elementalLook(model, elemId) {
  const g = model && (model.isObject3D ? model : model.group);
  if (!g || typeof g.traverse !== 'function') return MDL_ELEM_NONE;
  const old = g.userData.mdlElemLook;
  if (!MDL_ELEM_LOOK[elemId]) { if (old) old.dispose(); return MDL_ELEM_NONE; }      // null / unknown: back to the plain look
  if (old) { if (old.elem === elemId) return old; old.dispose(); }
  const look = new MDL_ElemLook(model, elemId);
  g.userData.mdlElemLook = look;
  return look;
}

// Frost tint: every mesh material → cached tinted clone (colour lerped 45 % towards 0x9fd8ff, icy emissive); null restores.
const MDL_TINT = new WeakMap();
const MDL_TINT_C = new THREE.Color(0x9fd8ff);
const MDL_TINT_E = new THREE.Color(0x1c4e70);
function MDL_tintMat(m) {
  if (!m) return m;
  let t = MDL_TINT.get(m);
  if (t) return t;
  if (Array.isArray(m)) t = m.map(MDL_tintMat);
  else if (!m.color || m.isMeshBasicMaterial || m.isSpriteMaterial || typeof m.clone !== 'function') t = m;
  else {
    t = m.clone();
    t.color.lerp(MDL_TINT_C, 0.45);
    if (t.emissive) t.emissive.lerp(MDL_TINT_E, 0.5);
    t.name = (m.name || '') + '|frost';
  }
  MDL_TINT.set(m, t);
  return t;
}

function MDL_tintCreature(model, tint) {
  const g = model && (model.isObject3D ? model : model.group);
  if (!g || typeof g.traverse !== 'function') return;
  const on = tint === 'frost';
  g.traverse((o) => {
    if (!o.isMesh || o.userData.mdlFx || o.name === 'shadowProxy') return;
    const ud = o.userData;
    if (on) {
      if (ud.mdlPreTint === undefined) { ud.mdlPreTint = o.material; o.material = MDL_tintMat(o.material); }
    } else if (ud.mdlPreTint !== undefined) {
      o.material = ud.mdlPreTint;
      delete ud.mdlPreTint;
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Summon / ritual / dismiss effect (world space; the caller adds `group` to the scene once and calls update(dt))
// ─────────────────────────────────────────────────────────────────────────────────────────────
function MDL_makeSummonFx() {
  const group = new THREE.Group();
  group.name = 'fx:summon';
  const ADD = THREE.AdditiveBlending;
  const meshMat = (map, extra) => {
    const m = new THREE.MeshBasicMaterial(Object.assign({ map, color: 0xffffff, transparent: true, opacity: 0, blending: ADD,
      depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }, extra || {}));
    m.name = 'fx|summon';
    return m;
  };
  const circMat = meshMat(MDL_fxTex('circle'));
  const colTex = MDL_fxTex('column').clone();
  colTex.repeat.set(3, 1);
  colTex.needsUpdate = true;
  const colMat = meshMat(colTex, { vertexColors: true });
  const circle = new THREE.Mesh(MDL_fxGeo('disc'), circMat);
  const circle2 = new THREE.Mesh(MDL_fxGeo('disc'), circMat);
  const column = new THREE.Mesh(MDL_fxGeo('column'), colMat);
  const column2 = new THREE.Mesh(MDL_fxGeo('column'), colMat);
  for (const m of [circle, circle2, column, column2]) {
    m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; m.raycast = MDL_NOOP; m.userData.mdlFx = true;
    m.renderOrder = 20;
    group.add(m);
  }
  circle.position.y = 0.12; circle2.position.y = 0.14;           // lifted a little: the ground under it is rarely flat
  circMat.polygonOffset = true; circMat.polygonOffsetFactor = -2; circMat.polygonOffsetUnits = -8;
  const runeMats = [MDL_fxSpriteMat('rune0', 0xffffff, 0), MDL_fxSpriteMat('rune3', 0xffffff, 0), MDL_fxSpriteMat('rune6', 0xffffff, 0), MDL_fxSpriteMat('rune8', 0xffffff, 0)];
  const sparkMat = MDL_fxSpriteMat('spark', 0xffffff, 0), flashMat = MDL_fxSpriteMat('glow', 0xffffff, 0);
  const runes = [], sparks = [];
  for (let i = 0; i < 8; i++) runes.push(MDL_fxSprite(runeMats[i % 4], group, 0, 0, 0, 0.4));
  for (let i = 0; i < 18; i++) sparks.push(MDL_fxSprite(sparkMat, group, 0, 0, 0, 0.1));
  const flash = MDL_fxSprite(flashMat, group, 0, 0.8, 0, 1);
  for (const s of runes) s.visible = false;
  for (const s of sparks) s.visible = false;
  flash.visible = false;
  // shader warm-up: the first render compiles the program (opacity 0, invisible), then the group hides itself
  circle.scale.setScalar(0.001); column.scale.setScalar(0.001); column2.scale.setScalar(0.001); circle2.scale.setScalar(0.001);
  const fx = { group, active: false, play: null, update: null, variant: 'summon', duration: 1.6 };
  circle.onAfterRender = () => { circle.onAfterRender = MDL_NOOP; if (!fx.active) group.visible = false; };
  const C = new THREE.Color(), W = new THREE.Color(0xffffff);
  let T = 0, dur = 1.6, V = 0, R = 1.5, H = 4;
  fx.play = (x, y, z, size, colorHex, variant) => {
    V = variant === 'ritual' ? 1 : (variant === 'dismiss' ? 2 : 0);
    fx.variant = V === 1 ? 'ritual' : (V === 2 ? 'dismiss' : 'summon');
    dur = V === 1 ? 3.0 : (V === 2 ? 1.1 : 1.6);
    fx.duration = dur;
    R = size > 0.2 ? (size < 12 ? +size : 12) : 1.5;
    H = V === 1 ? R * 3.2 + 3.5 : R * 2.2 + 1.6;
    C.set(typeof colorHex === 'number' || typeof colorHex === 'string' ? colorHex : 0x8fd0ff);
    circMat.color.copy(C);
    colMat.color.copy(C);
    for (const m of runeMats) m.color.copy(C).lerp(W, 0.3);
    sparkMat.color.copy(C).lerp(W, 0.55);
    flashMat.color.copy(C).lerp(W, 0.35);
    group.position.set(+x || 0, +y || 0, +z || 0);
    group.visible = true;
    for (const s of runes) s.visible = true;
    for (const s of sparks) s.visible = true;
    flash.visible = true;
    T = 0;
    fx.active = true;
    fx.update(0);
  };
  fx.update = (dt) => {
    if (!fx.active) return false;
    dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0;
    T += dt;
    const u = T / dur;
    if (u >= 1) { fx.active = false; group.visible = false; return false; }
    const e = MDL_ease;
    // rune circle
    let cs, co;
    if (V === 2) { cs = R * 1.1 * (1 - e((u - 0.15) / 0.8)); co = 0.95 * smoothstep(0, 0.08, u); }
    else { cs = R * e(u / 0.2) * (V === 1 ? 1.15 : 1); co = 0.95 * smoothstep(0, 0.06, u) * (1 - smoothstep(V === 1 ? 0.8 : 0.7, 1, u)); }
    cs = cs > 0.001 ? cs : 0.001;
    circle.scale.set(cs, 1, cs);
    circle2.scale.set(cs * 0.62, 1, cs * 0.62);
    circle.rotation.y += dt * (V === 2 ? -2.2 : 0.9);
    circle2.rotation.y -= dt * (V === 2 ? -3.0 : 1.4);
    circMat.opacity = co;
    // light column
    let ch, cr;
    if (V === 2) { ch = H * (1 - e(u / 0.85)); cr = R * 0.55 * (1 - 0.6 * u); colMat.opacity = 0.85 * MDL_win(u, 0, 0.1, 0.6, 1); }
    else { ch = H * e(u / (V === 1 ? 0.35 : 0.3)); cr = R * 0.55 * (1 - 0.3 * u); colMat.opacity = (V === 1 ? 0.95 : 0.85) * MDL_win(u, 0, 0.1, V === 1 ? 0.7 : 0.55, 1); }
    ch = ch > 0.001 ? ch : 0.001; cr = cr > 0.001 ? cr : 0.001;
    column.scale.set(cr, ch, cr);
    column2.scale.set(cr * 0.5, ch * 1.12, cr * 0.5);
    column.rotation.y += dt * 0.6;
    column2.rotation.y -= dt * 1.1;
    colTex.offset.y = (colTex.offset.y - dt * (V === 2 ? -1.6 : (V === 1 ? 1.1 : 1.6)) + 10) % 1;
    // orbiting rune sprites
    const ro = V === 2 ? MDL_win(u, 0, 0.08, 0.75, 1) : MDL_win(u, 0, 0.1, 0.7, 1);
    for (let i = 0; i < runeMats.length; i++) runeMats[i].opacity = ro;
    for (let i = 0; i < runes.length; i++) {
      const s = runes[i];
      let a, r, y;
      if (V === 2) { a = i / 8 * MDL_TAU - T * 4.0; r = R * 0.95 * (1 - e(u)); y = lerp(H * 0.45, 0.15, e(u)) + (i % 2) * 0.2; }
      else if (V === 1) {
        const ring = i % 2;
        a = i / 8 * MDL_TAU + T * (ring ? -1.6 : 1.9); r = R * (ring ? 0.75 : 1.05);
        y = lerp(0.2, H * (ring ? 0.75 : 0.45), e(u / 0.85)) + 0.18 * Math.sin(T * 3 + i);
      } else { a = i / 8 * MDL_TAU + T * 2.2; r = R * 0.95; y = lerp(0.2, H * 0.55, e(u)) + 0.15 * Math.sin(T * 4 + i); }
      s.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      const k = (V === 1 ? 0.5 : 0.4) * Math.sqrt(R);
      s.scale.set(k, k, k);
    }
    // sparks
    sparkMat.opacity = MDL_win(u, 0, 0.05, 0.75, 1);
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i], q = MDL_rnd(i + 11), q2 = MDL_rnd(i + 29), v = 0.9 + q * 2.2;
      let f = (T * v / H + q2) % 1, a = q * MDL_TAU + T * (0.6 + q2), r = R * (0.2 + 0.75 * q2);
      if (V === 2) { f = 1 - f; r *= f; a = q * MDL_TAU - T * 3; }
      s.position.set(Math.sin(a) * r, f * H * 0.9, Math.cos(a) * r);
      const k = (0.07 + 0.08 * q) * Math.sqrt(R) * (1 - f * 0.6);
      s.scale.set(k, k, k);
    }
    // flash
    let fo;
    if (V === 2) fo = MDL_win(u, 0.55, 0.72, 0.78, 0.98);
    else if (V === 1) fo = 0.55 * MDL_win(u, 0, 0.08, 0.14, 0.3) + MDL_win(u, 0.62, 0.74, 0.8, 0.98);
    else fo = MDL_win(u, 0.02, 0.14, 0.22, 0.5);
    flashMat.opacity = fo;
    const fk = R * (V === 1 ? 4.2 : 3.0) * (0.6 + 0.4 * fo);
    flash.scale.set(fk, fk, fk);
    flash.position.y = R * (V === 1 ? 0.9 : 0.6);
    return true;
  };
  return fx;
}

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
//  v5 (CONTRACT §22.14) — Runen-Gelehrter, rune portal, nameplate, rune staffs, spirit look, ravens, ice armour.
//  Same rules as v4: pure factories, cached geometry / textures, no THREE lights, glow = emissive / MeshBasic /
//  additive sprites (fog:false, toneMapped:false, depthWrite:false); animated glow materials are per instance.
// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

const MDL_m4b = new THREE.Matrix4();
const MDL_cA = new THREE.Color();

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Scholar villager parts (MDL_makeVillager('scholar'))
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MDL_SCH_GEM = [0.444, 2.04, 0.293];         // staff gem centre in the villager's body frame

// Shared glowing rune material of the scholar (hem, cuffs, book, staff gem); pulsed by the villager's update().
function MDL_scholarGlow() {
  let m = MDL_VAR.get('vp|scholarGlow');
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: 0x0c1c34, emissive: 0x6fc4ff, emissiveIntensity: 1.2, flatShading: true });
    m.name = 'vp|scholarGlow';
    MDL_VAR.set('vp|scholarGlow', m);
  }
  return m;
}

// Bell-shaped sleeve cuff around the forearm E → H (model space) with a glowing hem line.
function MDL_scholarCuff(b, ROBE, GLOW, ex, ey, ez, hx, hy, hz) {
  const dx = hx - ex, dy = hy - ey, dz = hz - ez;
  const x0 = ex + dx * 0.4, y0 = ey + dy * 0.4, z0 = ez + dz * 0.4, x1 = ex + dx * 0.97, y1 = ey + dy * 0.97, z1 = ez + dz * 0.97;
  b.m(ROBE).limb(x0, y0, z0, x1, y1, z1, 0.064, 0.096, 9, true);
  MDL_a.set(dx, dy, dz).normalize();
  MDL_q.setFromUnitVectors(MDL_Y, MDL_a);
  MDL_eu.setFromQuaternion(MDL_q, 'XYZ');
  const rx = MDL_eu.x, ry = MDL_eu.y, rz = MDL_eu.z;
  b.m(GLOW).ring(0.093, 0.0065, ex + dx * 0.93, ey + dy * 0.93, ez + dz * 0.93, rx, ry, rz, 14, 3);
}

// Gnarled ash staff (ground at y 0, gem at MDL_SCH_GEM[1]) in the current transform.
function MDL_scholarStaff(b, GLOW) {
  b.m(MDL_variant('wood', 0xe8d8bc, false, 1.25));
  b.tube([0, 0, 0, 0.021, 0.008, 0.45, -0.004, 0.023, -0.006, 0.95, 0.005, 0.024, 0.006, 1.4, -0.003, 0.025, 0, 1.75, 0, 0.027, 0, 1.9, 0, 0.032], 7, 2, true);
  b.sc(1, 1.5, 1).sph(0.03, 0.012, 0.62, 0.006, 0, 0, 0, 5, 4);
  b.sc(1, 1.4, 1).sph(0.028, -0.012, 1.3, -0.004, 0, 0, 0, 5, 4);
  for (let k = 0; k < 4; k++) {                    // root tendrils cradling the gem
    const a = k / 4 * MDL_TAU + 0.4, c = Math.cos(a), s = Math.sin(a);
    b.tube([c * 0.02, 1.86, s * 0.02, 0.02, c * 0.085, 1.95, s * 0.085, 0.016, c * 0.092, 2.06, s * 0.092, 0.012, c * 0.052, 2.15, s * 0.052, 0.008, c * 0.012, 2.175, s * 0.012, 0.004], 5, 2, true);
  }
  b.m(GLOW).sc(1, 1.65, 1).sph(0.058, 0, MDL_SCH_GEM[1], 0, 0, 0.3, 0, 5, 2);
  for (let i = 0; i < 3; i++) MDL_vpRune(b, i * 4 + 2, 0, 1.42 + i * 0.12, 0.027, 0.075, 0.009, 0.006);
}

// Long robe from the waist to the ground with a glowing rune hem, and the staff beside him (body frame).
function MDL_scholarLower(b, ROBE, GLOW) {
  b.m(ROBE).sc(1, 1, 0.8).lathe([0.338, 0.015, 0.33, 0.1, 0.312, 0.3, 0.282, 0.58, 0.25, 0.86, 0.225, 1.02, 0.205, 1.14], 14, 0, 0, 0);
  for (let i = 0; i < 7; i++) {                    // heavy vertical folds
    const a = (i + 0.3) / 7 * MDL_TAU, s = Math.sin(a), c = Math.cos(a) * 0.8;
    b.limb(s * 0.245, 0.88, c * 0.245, s * 0.326, 0.04, c * 0.326, 0.012, 0.027, 5);
  }
  b.m(GLOW);
  for (let i = 0; i < 18; i++) {
    const a = (i + 0.5) / 18 * MDL_TAU, r = 0.341;
    b.push(Math.sin(a) * r, 0.055, Math.cos(a) * r * 0.8, 0, a, 0);
    MDL_vpRune(b, i * 3 + 1, 0, 0, 0, 0.085, 0.011, 0.008);
    b.pop();
  }
  b.sc(1, 1, 0.8).ring(0.334, 0.0065, 0, 0.165, 0, 0, 0, 0, 28, 3);
  b.sc(1, 1, 0.8).ring(0.339, 0.0065, 0, 0.03, 0, 0, 0, 0, 28, 3);
  b.push(MDL_SCH_GEM[0], 0, MDL_SCH_GEM[2], 0, 0.6, 0);
  MDL_scholarStaff(b, GLOW);
  b.pop();
}

// Upper robe (spine frame authored in model space): static left arm gripping the staff, belt, rune book at the hip.
function MDL_scholarTorso(b, ROBE, GLOW) {
  MDL_vikingTorso(b, ROBE, 0.258, 0.205);
  b.m(ROBE).sc(1, 1, 0.7).cyl(0.205, 0.216, 0.12, 0, 1.075, 0, 0, 0, 0, 10);
  const ex = 0.41, ey = 1.22, ez = 0.08, hx = 0.44, hy = 1.02, hz = 0.27;
  MDL_npcArmL(b, ROBE, ROBE, 'skin', true, ex, ey, ez, hx, hy, hz);
  MDL_scholarCuff(b, ROBE, GLOW, ex, ey, ez, hx, hy, hz);
  b.m('leather');
  b.sc(1, 1, 0.66).cyl(0.216, 0.216, 0.055, 0, 1.115, 0, 0, 0, 0, 10, false, MDL_E8);
  b.box(0.06, 0.05, 0.03, 0, 1.115, 0.148);
  b.box(0.075, 0.1, 0.05, 0.16, 1.04, 0.105, 0, 0.55, 0);                 // pouch
  b.beam(-0.165, 1.1, 0.1, -0.2, 1.03, 0.115, 0.022, 0.008);              // book strap
  b.push(-0.215, 0.97, 0.118, 0.05, -0.62, 0.08);
  b.box(0.15, 0.2, 0.05, 0, 0, 0);                                          // leather-bound rune book
  b.box(0.022, 0.204, 0.056, -0.072, 0, 0);
  b.m(GLOW);
  MDL_vpRune(b, 5, 0.008, -0.055, 0.027, 0.11, 0.012, 0.004);
  b.pop();
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Rune staffs: along +Y, grip at the origin; wood (ash, bronze cap, 1 gem) / iron (iron bands + claws, 2 gems)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MDL_STAFF_GEMS = { rune_staff_wood: [0, 1.0, 0], rune_staff_iron: [0, 1.04, 0, 0, 0.6, 0.045] };

function MDL_staffPH() {
  let m = MDL_VAR.get('vp|staffPH');
  if (!m) { m = new THREE.MeshLambertMaterial({ color: 0x000000 }); m.name = 'vp|staffPH'; MDL_VAR.set('vp|staffPH', m); }
  return m;
}

// Steady gem material of the staffs held in the hand (cached, never animated).
function MDL_staffGemStatic(iron) {
  const key = 'vp|staffGem|' + (iron ? 1 : 0);
  let m = MDL_VAR.get(key);
  if (!m) {
    const hex = iron ? 0xbfe6ff : 0x9fd4ff;
    m = new THREE.MeshLambertMaterial({ color: 0x14304c, emissive: hex, emissiveIntensity: 1.1, flatShading: true });
    m.name = key;
    MDL_VAR.set(key, m);
  }
  return m;
}

function MDL_staffBuild(b, iron, GEM) {
  if (!iron) {
    b.m(MDL_variant('wood', 0xf2e4ca, false, 1.3));
    b.tube([0, -0.6, 0, 0.018, 0.004, -0.3, 0.003, 0.021, -0.003, 0.05, -0.002, 0.023, 0.005, 0.42, 0.004, 0.022, -0.003, 0.72, -0.002, 0.024, 0, 0.86, 0, 0.029], 7, 2, true);
    b.sc(1, 1.5, 1).sph(0.025, 0.013, 0.27, 0.006, 0, 0, 0, 5, 4);
    b.sc(1, 1.4, 1).sph(0.023, -0.012, 0.6, -0.008, 0, 0, 0, 5, 4);
    for (let k = 0; k < 3; k++) {                    // three prongs curling around the gem
      const a = k / 3 * MDL_TAU + 0.5, c = Math.cos(a), s = Math.sin(a);
      b.tube([c * 0.016, 0.86, s * 0.016, 0.016, c * 0.058, 0.93, s * 0.058, 0.012, c * 0.062, 1.01, s * 0.062, 0.009, c * 0.034, 1.08, s * 0.034, 0.006, c * 0.01, 1.1, s * 0.01, 0.003], 5, 2, true);
    }
    b.m('leather');
    b.cyl(0.028, 0.028, 0.22, 0, 0.02, 0, 0, 0, 0, 7);
    for (let i = 0; i < 4; i++) b.ring(0.029, 0.0045, 0, -0.07 + i * 0.06, 0, 0.25, 0, 0, 8, 3);
    b.tube([0.02, 0.84, 0.012, 0.004, 0.045, 0.78, 0.03, 0.004, 0.05, 0.7, 0.03, 0.004], 4, 2, true);
    b.m('bronze');
    b.cyl(0.033, 0.03, 0.05, 0, 0.845, 0, 0, 0, 0, 8);
    b.ring(0.034, 0.006, 0, 0.87, 0, 0, 0, 0, 8, 3);
    b.cyl(0.02, 0.014, 0.07, 0, -0.575, 0, 0, 0, 0, 7);
    b.sph(0.012, 0.05, 0.69, 0.03, 0, 0, 0, 5, 4);
    b.m(0x2a170c);                                   // runes burned into the shaft
    for (let i = 0; i < 3; i++) MDL_vpRune(b, i * 3 + 1, 0, 0.3 + i * 0.1, 0.022, 0.065, 0.006, 0.004);
    b.m(GEM).sc(1, 1.6, 1).sph(0.042, 0, 1.0, 0, 0, 0.35, 0, 5, 2);
  } else {
    b.m('woodDark');
    b.cyl(0.022, 0.025, 1.52, 0, 0.12, 0, 0, 0, 0, 7);
    b.m('leather');
    b.cyl(0.03, 0.03, 0.24, 0, 0.02, 0, 0, 0, 0, 7);
    for (let i = 0; i < 4; i++) b.ring(0.031, 0.0045, 0, -0.08 + i * 0.065, 0, 0.25, 0, 0, 8, 3);
    b.m('iron');
    for (const y of [-0.42, -0.22, 0.26, 0.44, 0.77]) b.cyl(0.03, 0.03, 0.035, 0, y, 0, 0, 0, 0, 8);
    b.cyl(0.032, 0.042, 0.09, 0, 0.885, 0, 0, 0, 0, 8);
    b.ring(0.043, 0.007, 0, 0.93, 0, 0, 0, 0, 10, 3);
    for (let k = 0; k < 4; k++) {                    // claws holding the main gem
      const a = k / 4 * MDL_TAU + MDL_E8, c = Math.cos(a), s = Math.sin(a);
      b.tube([c * 0.03, 0.92, s * 0.03, 0.011, c * 0.072, 0.99, s * 0.072, 0.009, c * 0.062, 1.08, s * 0.062, 0.007, c * 0.02, 1.16, s * 0.02, 0.003], 4, 2, true);
    }
    b.cone(0.024, 0.1, 0, -0.69, 0, Math.PI, 0, 0, 6);
    b.cyl(0.026, 0.024, 0.04, 0, -0.63, 0, 0, 0, 0, 8);
    b.cyl(0.034, 0.034, 0.016, 0, 0.6, 0.026, MDL_HPI, 0, 0, 8);       // bezel of the second gem
    b.ring(0.032, 0.006, 0, 0.6, 0.036, MDL_HPI, 0, 0, 10, 3);
    b.m(GEM);
    b.sc(1, 1.55, 1).sph(0.048, 0, 1.04, 0, 0, 0.3, 0, 5, 2);
    b.sc(1, 1.3, 0.75).sph(0.026, 0, 0.6, 0.045, 0, 0, 0, 5, 2);
  }
}

// -> { group, gemMaterial, glowMaterial, itemId, gems, mid, length, setGlow(k) }   (gem glow is per instance)
function MDL_makeRuneStaff(itemId) {
  const iron = itemId === 'rune_staff_iron';
  const id = iron ? 'rune_staff_iron' : 'rune_staff_wood';
  const def = typeof RUNE_STAFFS !== 'undefined' && RUNE_STAFFS ? RUNE_STAFFS[id] : null;
  const hex = def && typeof def.color === 'number' ? def.color : (iron ? 0xbfe6ff : 0x9fd4ff);
  const group = new THREE.Group();
  group.name = 'runeStaff:' + id;
  const mesh = MDL_mesh('staff:' + id, (b) => MDL_staffBuild(b, iron, MDL_staffPH()), true);
  const gem = new THREE.MeshLambertMaterial({ color: 0x14304c, emissive: hex, emissiveIntensity: 1.1, flatShading: true });
  gem.name = 'staffGem';
  gem.userData.mdlKeep = true;                     // iceArmorLook keeps the glow
  const PH = MDL_staffPH(), swap = (m) => (m === PH ? gem : m);
  mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  group.add(mesh);
  const glowMaterial = MDL_fxSpriteMat('glow', hex, 0.6);
  const G = MDL_STAFF_GEMS[id], glows = [];
  for (let i = 0; i < G.length; i += 3) {
    const s = MDL_fxSprite(glowMaterial, group, G[i], G[i + 1], G[i + 2], i ? 0.16 : 0.3);
    s.renderOrder = 3;
    glows.push(s);
  }
  const gems = [];
  for (let i = 0; i < G.length; i += 3) gems.push({ x: G[i], y: G[i + 1], z: G[i + 2] });
  const h = {
    group, gemMaterial: gem, glowMaterial, itemId: id, gems, mid: iron ? 0.26 : 0.25, length: iron ? 1.85 : 1.72,
    setGlow(k) {
      k = k > 0 ? (k < 4 ? k : 4) : 0;
      gem.emissiveIntensity = 0.55 + 0.65 * k;
      glowMaterial.opacity = clamp(0.25 + 0.3 * k, 0, 1);
      for (let i = 0; i < glows.length; i++) { const s = (i ? 0.12 : 0.22) + (i ? 0.03 : 0.08) * k; glows[i].scale.set(s, s, s); }
    }
  };
  h.setGlow(1);
  return h;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Rune portal (≈ 5.0 m wide, 5.6 m tall): granite ring between two pillars on a low dais; sealed rune surface (shader),
// three rune chains with a lock seal, floating runes (one camera-facing quad mesh), ground glow
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MDL_PORTAL_CY = 2.85, MDL_PORTAL_RM = 2.0, MDL_PORTAL_T = 0.56, MDL_PORTAL_D = 0.72, MDL_PORTAL_N = 18;
const MDL_PORTAL_VIOLET = new THREE.Color(0xb48cff), MDL_PORTAL_BLUE = new THREE.Color(0x7fd0ff);
let MDL_PORTAL_PH = null;
function MDL_portalPH() {
  if (!MDL_PORTAL_PH) {
    const mk = (n) => { const m = new THREE.MeshLambertMaterial({ color: 0x000000 }); m.name = 'vp|portalPH|' + n; return m; };
    MDL_PORTAL_PH = { violet: mk('violet'), blue: mk('blue'), chain: mk('chain') };
  }
  return MDL_PORTAL_PH;
}

// Keystones: index → glow ('v' violet above, 'b' blue below); they are deeper and stand out of the ring.
const MDL_PORTAL_KEYS = { 0: 'v', 2: 'v', 16: 'v', 7: 'b', 9: 'b', 11: 'b' };

function MDL_portalBuild(b) {
  const PH = MDL_portalPH(), CY = MDL_PORTAL_CY, RM = MDL_PORTAL_RM, T = MDL_PORTAL_T, D = MDL_PORTAL_D, N = MDL_PORTAL_N;
  // low 3-step dais (0.25 m, r 3 m); the lowest step reaches below the ground for slopes
  b.m('stone');
  b.cyl(3.0, 3.06, 0.6, 0, -0.215, 0, 0, 0, 0, 16, true);
  b.disc(3.0, 16, 0, 0.085, 0, MDL_HPI);
  b.cyl(2.55, 2.58, 0.2, 0, 0.07, 0, 0, 0, 0, 16, true);
  b.disc(2.55, 16, 0, 0.17, 0, MDL_HPI);
  b.m('rock');
  b.cyl(2.1, 2.13, 0.2, 0, 0.15, 0, 0, 0, 0, 16, true);
  b.disc(2.1, 16, 0, 0.25, 0, MDL_HPI);
  for (let i = 0; i < 16; i++) {                   // slab joints on the steps
    const a = (i + 0.5) / 16 * MDL_TAU;
    b.box(0.03, 0.012, 0.42, Math.sin(a) * 2.78, 0.087, Math.cos(a) * 2.78, 0, a, 0);
    b.box(0.03, 0.012, 0.42, Math.sin(a + 0.2) * 2.33, 0.172, Math.cos(a + 0.2) * 2.33, 0, a + 0.2, 0);
  }
  // threshold block under the ring
  b.box(1.15, 0.42, 1.0, 0, 0.42, 0);
  b.box(1.25, 0.06, 1.1, 0, 0.62, 0);
  // two pillars that carry the ring at its equator
  for (const s of [-1, 1]) {
    const x = s * 2.05;
    b.m('stone');
    b.box(1.14, 0.5, 1.08, x, 0.2, 0);
    b.taper(1.08, 1.02, 0.98, 0.92, 0.12, x, 0.51, 0);
    b.taper(0.92, 0.86, 1.06, 1.0, 0.16, x, 3.4, 0);
    b.box(1.06, 0.16, 1.0, x, 3.56, 0);
    b.m('rock');
    b.taper(0.94, 0.88, 0.84, 0.78, 2.75, x, 1.945, 0);
    b.m(PH.blue);
    for (let i = 0; i < 4; i++) {
      const y = 0.88 + i * 0.42, z = lerp(0.44, 0.39, (y + 0.15 - 0.57) / 2.75) + 0.006;
      MDL_vpRune(b, i * 3 + (s > 0 ? 2 : 5), x, y, z, 0.3, 0.042, 0.022);
      b.push(x, 0, 0, 0, Math.PI, 0);
      MDL_vpRune(b, i * 3 + (s > 0 ? 4 : 7), 0, y, z, 0.3, 0.042, 0.022);
      b.pop();
    }
  }
  // the ring: 18 rough granite voussoirs, keystones deeper with glowing runes front and back
  const tn = Math.tan(Math.PI / N);
  for (let i = 0; i < N; i++) {
    const a = i / N * MDL_TAU, key = MDL_PORTAL_KEYS[i];
    const rj = key ? 0 : (MDL_rnd(i + 200) - 0.5) * 0.05, r = RM + rj;
    const x = Math.sin(a) * r, y = CY + Math.cos(a) * r;
    const wi = 2 * (RM - T / 2) * tn - 0.04, wo = 2 * (RM + T / 2) * tn - 0.04;
    b.m('rock').taper(wi, D + (key ? 0.16 : 0), wo, D + (key ? 0.16 : 0), T + (key ? 0.16 : 0), x, y, 0, 0, 0, -a + (key ? 0 : (MDL_rnd(i + 204) - 0.5) * 0.035));
    if (key) {
      const zf = (D + 0.16) / 2 + 0.006;
      b.m(key === 'v' ? PH.violet : PH.blue);
      b.push(x, y, zf, 0, 0, -a); MDL_vpRune(b, i, 0, -0.17, 0, 0.34, 0.05, 0.028); b.pop();
      b.push(x, y, -zf, 0, Math.PI, a); MDL_vpRune(b, i + 3, 0, -0.17, 0, 0.34, 0.05, 0.028); b.pop();
    }
  }
  // crown keystone and its cap
  b.m('rock');
  b.taper(0.66, 1.0, 0.8, 0.98, 0.4, 0, CY + RM + T / 2 + 0.14, 0);
  b.m('stone');
  b.taper(0.86, 1.04, 0.62, 0.8, 0.1, 0, CY + RM + T / 2 + 0.39, 0);
  b.cone(0.42, 0.16, 0, 5.52, 0, 0, MDL_E8 * 2, 0, 4);
  // inner rim of small blue glyphs on both faces
  b.m(PH.blue);
  for (let i = 0; i < 30; i++) {
    const a = (i + 0.5) / 30 * MDL_TAU, r = RM - T / 2 + 0.13, x = Math.sin(a) * r, y = CY + Math.cos(a) * r;
    if (Math.abs(x) > 1.6) continue;              // hidden inside the pillars
    const zf = D / 2 + 0.004;
    b.push(x, y, zf, 0, 0, -a); MDL_vpRune(b, i * 7 + 1, 0, -0.065, 0, 0.13, 0.017, 0.012); b.pop();
    b.push(x, y, -zf, 0, Math.PI, a); MDL_vpRune(b, i * 5 + 2, 0, -0.065, 0, 0.13, 0.017, 0.012); b.pop();
  }
  // rubble at the foot of the dais
  b.m('rock');
  for (let i = 0; i < 9; i++) {
    const a = 0.4 + i * 0.71, r = 3.02 + MDL_rnd(i + 230) * 0.2, s = 0.1 + MDL_rnd(i + 231) * 0.14;
    b.box(s * 1.5, s, s * 1.1, Math.sin(a) * r, s * 0.25, Math.cos(a) * r, MDL_rnd(i + 232) * 0.5, a, 0.25);
  }
}

// Three rune chains across the sealed surface (horizontal + two diagonals) and the lock seal in the centre.
function MDL_portalChains(b) {
  const PH = MDL_portalPH(), CY = MDL_PORTAL_CY;
  b.m(PH.chain);
  for (const ang of [MDL_HPI, MDL_HPI - 0.66, MDL_HPI + 0.66]) {
    b.push(0, CY, 0, 0, 0, ang);
    for (let k = -11; k <= 11; k++) {
      const y = k * 0.15;
      if (Math.abs(y) < 0.3 || Math.abs(y) > 1.66) continue;
      if (k & 1) b.sc(1.5, 1, 1).ring(0.06, 0.017, 0, y, 0, 0, 0, MDL_HPI, 8, 4);
      else b.sc(1, 1, 1.5).ring(0.06, 0.017, 0, y, 0, MDL_HPI, 0, 0, 8, 4);
    }
    for (const s of [-1, 1]) b.box(0.13, 0.16, 0.2, 0, s * 1.76, 0);
    b.pop();
  }
  b.cyl(0.36, 0.36, 0.12, 0, CY, 0, MDL_HPI, 0, 0, 6);
  b.ring(0.37, 0.028, 0, CY, 0, MDL_HPI, 0, 0, 12, 3);
  b.m(PH.violet);
  b.push(0, CY, 0.062, 0, 0, 0); MDL_vpRune(b, 8, 0, -0.17, 0, 0.34, 0.045, 0.03); b.pop();
  b.push(0, CY, -0.062, 0, Math.PI, 0); MDL_vpRune(b, 8, 0, -0.17, 0, 0.34, 0.045, 0.03); b.pop();
}

// Swirl texture of the sealed surface: R = spiral arms, G = rune rings, B = thin circles (sampled by the shader).
function MDL_portalTex() {
  let t = MDL_FXT.get('portalSwirl');
  if (t) return t;
  const S = 256, c = S / 2;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, S, S);
    ctx.globalCompositeOperation = 'lighter';
    for (let arm = 0; arm < 3; arm++) {
      for (let i = 0; i < 140; i++) {
        const f = i / 139, a = arm / 3 * MDL_TAU + f * 4.6, r = c * (0.06 + 0.9 * f);
        const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r, rad = c * (0.03 + 0.09 * f);
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, 'rgba(255,0,0,' + (0.16 + 0.1 * Math.sin(f * 9)).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgb(0,255,0)';
    ctx.lineWidth = S * 0.011;
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * MDL_TAU;
      ctx.save(); ctx.translate(c + Math.sin(a) * c * 0.76, c - Math.cos(a) * c * 0.76); ctx.rotate(a);
      MDL_fxGlyph(ctx, i * 7 + 2, 0, 0, c * 0.13);
      ctx.restore();
    }
    ctx.lineWidth = S * 0.009;
    for (let i = 0; i < 10; i++) {
      const a = (i + 0.5) / 10 * MDL_TAU;
      ctx.save(); ctx.translate(c + Math.sin(a) * c * 0.46, c - Math.cos(a) * c * 0.46); ctx.rotate(a + Math.PI);
      MDL_fxGlyph(ctx, i * 3 + 1, 0, 0, c * 0.1);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgb(0,0,255)';
    for (const [r, w] of [[0.97, 0.012], [0.88, 0.006], [0.62, 0.008], [0.3, 0.006]]) {
      ctx.lineWidth = S * w; ctx.beginPath(); ctx.arc(c, c, c * r, 0, MDL_TAU); ctx.stroke();
    }
  }
  t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.name = 'fx:portalSwirl';
  MDL_FXT.set('portalSwirl', t);
  return t;
}

const MDL_PORTAL_VS = [
  'uniform float uR;',
  'varying vec2 vP;',
  '#include <common>',
  '#include <fog_pars_vertex>',
  'void main() {',
  '  vP = position.xy / uR;',
  '  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );',
  '  gl_Position = projectionMatrix * mvPosition;',
  '  #include <fog_vertex>',
  '}'].join('\n');
const MDL_PORTAL_FS = [
  'uniform float uTime;',
  'uniform float uGlow;',
  'uniform vec3 uColA;',
  'uniform vec3 uColB;',
  'uniform sampler2D uMap;',
  'varying vec2 vP;',
  '#include <common>',
  '#include <fog_pars_fragment>',
  'vec2 mdlRot( vec2 p, float a ) { float c = cos( a ), s = sin( a ); return vec2( c * p.x - s * p.y, s * p.x + c * p.y ); }',
  'void main() {',
  '  float r = length( vP );',
  '  if ( r > 1.0 ) discard;',
  '  vec4 s1 = texture2D( uMap, mdlRot( vP, uTime * 0.09 ) * 0.5 + 0.5 );',
  '  vec4 s2 = texture2D( uMap, mdlRot( vP, -uTime * 0.31 + ( 1.0 - r ) * 2.4 ) * 0.5 + 0.5 );',
  '  vec4 s3 = texture2D( uMap, mdlRot( vP * 1.4, uTime * 0.2 + ( 1.0 - r ) * 3.4 ) * 0.5 + 0.5 );',
  '  float arms = s2.r * 0.8 + s3.r * 0.5;',
  '  float pulse = 0.82 + 0.18 * sin( uTime * 1.7 );',
  '  float core = 1.0 - smoothstep( 0.0, 0.5, r );',
  '  float edge = smoothstep( 0.72, 1.0, r );',
  '  vec3 col = vec3( 0.01, 0.004, 0.025 ) + uColA * 0.05;',
  '  col += uColA * ( arms * 1.05 + edge * edge * 1.1 + s1.b * 0.45 ) * uGlow;',
  '  col += mix( uColA, vec3( 1.0 ), 0.55 ) * s1.g * 1.2 * uGlow * pulse;',
  '  col += uColB * core * core * ( 0.45 + 0.3 * pulse ) * uGlow;',
  '  float alpha = mix( 0.95, 0.85, edge ) * ( 1.0 - smoothstep( 0.975, 1.0, r ) );',
  '  gl_FragColor = vec4( col, alpha );',
  '  #include <colorspace_fragment>',
  '  #include <fog_fragment>',
  '}'].join('\n');

// Floating rune atlas: 8 glyph cells in a row (white, soft halo).
function MDL_runeAtlas() {
  let t = MDL_FXT.get('runeAtlas');
  if (t) return t;
  t = makeCanvasTexture(512, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff'; ctx.shadowColor = 'rgba(255,255,255,1)';
    for (let i = 0; i < 8; i++) {
      const cx = (i + 0.5) * h, cy = h / 2;
      ctx.lineWidth = h * 0.085; ctx.shadowBlur = h * 0.16;
      MDL_fxGlyph(ctx, i * 3 + 1, cx, cy, h * 0.6);
      ctx.lineWidth = h * 0.045; ctx.shadowBlur = h * 0.05;
      MDL_fxGlyph(ctx, i * 3 + 1, cx, cy, h * 0.6);
    }
    ctx.shadowBlur = 0;
  });
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.name = 'fx:runeAtlas';
  MDL_FXT.set('runeAtlas', t);
  return t;
}

const MDL_PORTAL_RUNES = 12;

// v5 draw-call diet: one additive atlas for the portal's floating runes (top row), ground rune circle and halo glow,
// so all three are ONE mesh / draw call. Cells (uv): runes u 0..1 v 0.875..1 · circle u 0..0.75 v 0..0.75 · glow u 0.78..1 v 0.53..0.75
const MDL_PFX = { rv0: 0.875, cu1: 0.75, cv1: 0.75, gu0: 400 / 512, gv0: 1 - 240 / 512, gv1: 0.75 };
// premultiplied output: rgb · a is added, the destination is kept by (1 − a · occ) → additive (occ 0) or „over“ (occ 1)
const MDL_PFX_VS = [
  'attribute vec4 pcol;', 'attribute float pocc;', 'varying vec4 vC;', 'varying float vO;', 'varying vec2 vU;',
  'void main() {', '  vC = pcol; vO = pocc; vU = uv;', '  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );', '}'].join('\n');
const MDL_PFX_FS = [
  'uniform sampler2D map;', 'varying vec4 vC;', 'varying float vO;', 'varying vec2 vU;',
  'void main() {', '  vec4 t = texture2D( map, vU );', '  float a = t.a * vC.a;',
  '  gl_FragColor = vec4( vC.rgb * t.rgb * a, a * vO );', '  #include <colorspace_fragment>', '}'].join('\n');
function MDL_portalFxAtlas() {
  let t = MDL_FXT.get('portalFx');
  if (t) return t;
  const ru = MDL_runeAtlas(), ci = MDL_fxTex('circle'), gl = MDL_fxTex('glow');
  t = makeCanvasTexture(512, 512, (ctx) => {
    ctx.clearRect(0, 0, 512, 512);
    try {
      if (ru && ru.image) ctx.drawImage(ru.image, 0, 0, 512, 64);
      if (ci && ci.image) ctx.drawImage(ci.image, 0, 128, 384, 384);
      if (gl && gl.image) ctx.drawImage(gl.image, 400, 128, 112, 112);
    } catch (e) { /* missing source canvas: that cell stays empty */ }
  });
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.name = 'fx:portalFx';
  MDL_FXT.set('portalFx', t);
  return t;
}

// Static template glow materials for the collapse (colours only; the live intensities are the per-instance mdlK uniform).
let MDL_PORTAL_TPL = null;
function MDL_portalTpl() {
  if (!MDL_PORTAL_TPL) {
    const mk = (c, e) => new THREE.MeshLambertMaterial({ color: c, emissive: e });
    MDL_PORTAL_TPL = { violet: mk(0x1a0c34, 0xb48cff), blue: mk(0x0a1e30, 0x7fd0ff), chain: mk(0x3c3450, 0x7a4cff) };
  }
  return MDL_PORTAL_TPL;
}

// Collapsed portal (cached): stone (bone 0) + rune chains (bone 1, pivot at the ring centre) in ONE skinned geometry;
// placeholders → templates, stone + rock + glow parts share the stone texture family, runes glow per vertex.
function MDL_portalGeo() {
  let c = MDL_GEO.get('vp:portal:vc');
  if (c) return c;
  const PH = MDL_portalPH(), T = MDL_portalTpl();
  const swap = (m) => (m === PH.violet ? T.violet : (m === PH.blue ? T.blue : (m === PH.chain ? T.chain : m)));
  const glow = new Map([[T.violet, 1], [T.blue, 2], [T.chain, 3]]);
  const es = MDL_geoEntry('vp:portal', MDL_portalBuild), ec = MDL_geoEntry('vp:portal:chains', MDL_portalChains);
  c = MDL_collapse([{ e: { geometry: es.geometry, materials: es.materials.map(swap) }, bone: 0 },
    { e: { geometry: ec.geometry, materials: ec.materials.map(swap) }, bone: 1 }],
  { keep: { stone: 1 }, alias: { rock: 'stone' }, flatInto: 'stone', glow, skin: true });
  MDL_GEO.set('vp:portal:vc', c);
  return c;
}

function MDL_makeRunePortal() {
  const CY = MDL_PORTAL_CY;
  const p = MDL_prop('portal', 5.0, 5.6, 6.0);
  p.group.name = 'prop:portal';
  // stone ring + glowing runes + rune chains = ONE draw call: a skinned mesh (bone 0 = stone, bone 1 = the chains, scaled
  // around the ring centre when the portal opens), stone texture family, per-vertex glow. Rune glow intensities are a
  // per-instance uniform: glow.x violet keystones / seal, glow.y blue pillar + rim runes, glow.z chains.
  const kU = { value: new THREE.Vector3(1.1, 1.0, 0.5) }, glowK = kU.value;
  const pg = MDL_portalGeo();
  const stone = new THREE.SkinnedMesh(pg.geometry, pg.fams.length === 1 ? MDL_glowMat(pg.fams[0], kU) : pg.fams.map((f) => MDL_glowMat(f, kU)));
  stone.name = 'portalStone';
  stone.castShadow = false;
  stone.receiveShadow = true;
  const boneS = new THREE.Bone(), chains = new THREE.Bone();
  chains.name = 'portalChains';
  chains.position.set(0, CY, 0);
  stone.add(boneS, chains);
  p.group.add(stone);
  stone.updateMatrixWorld(true);
  stone.bind(new THREE.Skeleton([boneS, chains]));
  stone.boundingSphere = pg.geometry.boundingSphere.clone();
  stone.boundingBox = pg.geometry.boundingBox.clone();
  p.group.add(MDL_shadowProxy('vp:portal:shadow', (b) => {
    for (const s of [-1, 1]) b.box(0.8, 3.1, 0.74, s * 2.05, 1.95, 0);
    b.ring(2.0, 0.25, 0, CY, 0, MDL_HPI, 0, 0, 20, 4);
    b.box(0.6, 0.5, 0.8, 0, 5.25, 0);
  }));
  // sealed rune surface (one ShaderMaterial: dark void, spiral arms, rune rings; fogged like the world)
  const uni = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uGlow: { value: 1 }, uR: { value: 1.74 }, uColA: { value: new THREE.Color(0xb48cff) },
    uColB: { value: new THREE.Color(0x7fd0ff) }, uMap: { value: null } }]);
  uni.uMap.value = MDL_portalTex();
  const discMat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: MDL_PORTAL_VS, fragmentShader: MDL_PORTAL_FS,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true });
  discMat.name = 'fx|portalSurface';
  let dg = MDL_FXG.get('portalDisc');
  if (!dg) { dg = new THREE.CircleGeometry(1.74, 48); MDL_FXG.set('portalDisc', dg); }
  const disc = new THREE.Mesh(dg, discMat);
  disc.name = 'portalSurface';
  disc.position.set(0, CY, 0);
  disc.renderOrder = 3;
  disc.userData.mdlFx = true;
  disc.raycast = MDL_NOOP;
  p.group.add(disc);
  // floating runes + ground rune circle (quad NR, turning on the dais) + halo (quad NR + 1, camera-facing): ONE additive
  // quad mesh on the portal fx atlas; per-quad colour + opacity in the vertex colours (camera frame cached in onBeforeRender)
  const NR = MDL_PORTAL_RUNES, NQ = NR + 2, QD = NR, QH = NR + 1;
  const rg = new THREE.BufferGeometry();
  const rPos = new Float32Array(NQ * 12), rUv = new Float32Array(NQ * 8), rCol = new Float32Array(NQ * 16), rIdx = [];
  const quadUv = (q, u0, v0, u1, v1) => {
    const o = q * 8;
    rUv[o] = u0; rUv[o + 1] = v0; rUv[o + 2] = u1; rUv[o + 3] = v0; rUv[o + 4] = u1; rUv[o + 5] = v1; rUv[o + 6] = u0; rUv[o + 7] = v1;
  };
  for (let i = 0; i < NQ; i++) {
    if (i < NR) { const c = i % 8; quadUv(i, c / 8, MDL_PFX.rv0, (c + 1) / 8, 1); }
    const v = i * 4;
    rIdx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  quadUv(QD, 0, 0, MDL_PFX.cu1, MDL_PFX.cv1);
  quadUv(QH, MDL_PFX.gu0, MDL_PFX.gv0, 1, MDL_PFX.gv1);
  rCol.fill(1);
  // floating runes alternate the portal's violet / blue (white glyphs read as stray arrows against the sky)
  const C_RUNE = new THREE.Color(0xa47cff), C_RUNE2 = new THREE.Color(0x6fc2ff), C_DECAL = new THREE.Color(0xb48cff), C_HALO = new THREE.Color(0x9a6cff);
  const quadCol = (q, c, a) => {
    for (let k = 0; k < 4; k++) { const o = q * 16 + k * 4; rCol[o] = c.r; rCol[o + 1] = c.g; rCol[o + 2] = c.b; rCol[o + 3] = a; }
  };
  for (let i = 0; i < NR; i++) quadCol(i, i % 3 === 1 ? C_RUNE2 : C_RUNE, 1);
  const posAttr = new THREE.BufferAttribute(rPos, 3), colAttr = new THREE.BufferAttribute(rCol, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage); colAttr.setUsage(THREE.DynamicDrawUsage);
  rg.setAttribute('position', posAttr);
  rg.setAttribute('uv', new THREE.BufferAttribute(rUv, 2));
  rg.setAttribute('pcol', colAttr);
  // per quad: 1 = the glyph covers what lies behind it (tinted runes read violet / blue even against a bright day sky),
  // 0 = purely additive glow (ground circle, halo)
  const occ = new Float32Array(NQ * 4);
  for (let i = 0; i < NR * 4; i++) occ[i] = 1;
  rg.setAttribute('pocc', new THREE.BufferAttribute(occ, 1));
  rg.setIndex(rIdx);
  rg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, CY, 0), 5.6);
  const runeMat = new THREE.ShaderMaterial({ uniforms: { map: { value: MDL_portalFxAtlas() } }, vertexShader: MDL_PFX_VS, fragmentShader: MDL_PFX_FS,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  runeMat.name = 'fx|portalRunes';
  const runes = new THREE.Mesh(rg, runeMat);
  runes.name = 'portalRunes';
  runes.renderOrder = 4;
  runes.userData.mdlFx = true;
  runes.raycast = MDL_NOOP;
  const camL = new THREE.Vector3(0, CY, 12), camR = new THREE.Vector3(1, 0, 0), camU = new THREE.Vector3(0, 1, 0);
  runes.onBeforeRender = (renderer, scene, camera) => {
    if (!camera || !camera.matrixWorld) return;
    MDL_m4b.copy(runes.matrixWorld).invert();
    camL.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(MDL_m4b);
    camR.setFromMatrixColumn(camera.matrixWorld, 0).transformDirection(MDL_m4b);
    camU.setFromMatrixColumn(camera.matrixWorld, 1).transformDirection(MDL_m4b);
  };
  p.group.add(runes);

  p.solids.push({ x: -2, z: 0, r: 0.6 }, { x: 2, z: 0, r: 0.6 }, { x: 0, z: 0, r: 1.3 });
  MDL_blocker(p.blockers, -2.05, 1.8, 0, 0.5, 1.8, 0.5, 0, 'portal');
  MDL_blocker(p.blockers, 2.05, 1.8, 0, 0.5, 1.8, 0.5, 0, 'portal');
  MDL_blocker(p.blockers, 0, 4.55, 0, 2.2, 1.0, 0.42, 0, 'portal');
  MDL_blocker(p.blockers, 0, CY, 0, 1.75, 1.75, 0.14, 0, 'portal');
  p.anchors.top = { x: 0, y: 5.6, z: 0, ry: 0 };
  p.anchors.centre = { x: 0, y: CY, z: 0, ry: 0 };
  p.anchors.center = p.anchors.centre;
  p.anchors.front = { x: 0, y: 0.25, z: 3.2, ry: Math.PI };
  p.surfaceMaterial = discMat;
  p.runeGlow = glowK;                               // live rune glow intensities (x violet, y blue, z chains)
  const ph = Math.random() * 20;
  let near = 0, open = 0, clock = ph, tIn = 0;
  p.update = (dt, t, st) => {
    dt = dt > 0 ? (dt < 0.5 ? dt : 0.5) : 0;
    tIn += dt;
    const T = (typeof t === 'number' && t === t && t > 0) ? t : tIn;
    near = damp(near, st && st.near ? 1 : 0, 2, dt);
    open = damp(open, st && st.open ? 1 : 0, 1.2, dt);
    clock += dt * (1 + 0.5 * near + 2.6 * open);
    if (clock > 4000) clock -= 3600;
    uni.uTime.value = clock;
    uni.uGlow.value = 0.95 + 0.25 * near + 0.45 * open;
    uni.uColA.value.lerpColors(MDL_PORTAL_VIOLET, MDL_PORTAL_BLUE, open);
    const pu = 0.5 + 0.5 * Math.sin(T * 1.3 + ph);
    glowK.x = (0.95 + 0.35 * pu) * (1 + 0.3 * near);
    glowK.y = (0.9 + 0.3 * (0.5 + 0.5 * Math.sin(T * 1.1 + ph + 1.7))) * (1 + 0.3 * near + 0.4 * open);
    const crack = Math.sin(T * 7.7 + ph) * Math.sin(T * 3.1) > 0.82 ? 0.55 : 0;
    glowK.z = (0.42 + 0.16 * Math.sin(T * 2.3 + ph) + crack) * (1 + 0.4 * near);
    const cs = open < 0.97 ? 1 - 0.25 * open : 1e-4;   // (bone scale ~0 = hidden)
    chains.scale.set(cs, cs, open < 0.97 ? 1 : 1e-4);
    // ground rune circle: a 4.1 m quad on the dais top, slowly turning
    {
      const a = (T * 0.06 + ph) % MDL_TAU, h = 2.05, ca = Math.cos(a) * h, sa = Math.sin(a) * h, o = QD * 12, y = 0.266;
      rPos[o] = -ca - sa; rPos[o + 1] = y; rPos[o + 2] = sa - ca;
      rPos[o + 3] = ca - sa; rPos[o + 4] = y; rPos[o + 5] = -sa - ca;
      rPos[o + 6] = ca + sa; rPos[o + 7] = y; rPos[o + 8] = ca - sa;
      rPos[o + 9] = -ca + sa; rPos[o + 10] = y; rPos[o + 11] = sa + ca;
      quadCol(QD, C_DECAL, (0.32 + 0.1 * pu) * (1 + 0.45 * near + 0.6 * open));
    }
    // halo: camera-facing 7.5 m glow around the sealed surface (reads as emitted light at night, almost invisible by day)
    {
      const h = 3.75, o = QH * 12, rxh = camR.x * h, ryh = camR.y * h, rzh = camR.z * h, uxh = camU.x * h, uyh = camU.y * h, uzh = camU.z * h;
      rPos[o] = -rxh - uxh; rPos[o + 1] = CY - ryh - uyh; rPos[o + 2] = -rzh - uzh;
      rPos[o + 3] = rxh - uxh; rPos[o + 4] = CY + ryh - uyh; rPos[o + 5] = rzh - uzh;
      rPos[o + 6] = rxh + uxh; rPos[o + 7] = CY + ryh + uyh; rPos[o + 8] = rzh + uzh;
      rPos[o + 9] = -rxh + uxh; rPos[o + 10] = CY - ryh + uyh; rPos[o + 11] = -rzh + uzh;
      C_HALO.lerpColors(MDL_PORTAL_VIOLET, MDL_PORTAL_BLUE, open);
      quadCol(QH, C_HALO, (0.13 + 0.05 * pu) * (1 + 0.3 * near + 0.5 * open));
    }
    // floating runes (ellipse around the ring, in front of and behind it)
    let rx = camL.z, rz = -camL.x;
    const rl = Math.sqrt(rx * rx + rz * rz);
    if (rl > 1e-4) { rx /= rl; rz /= rl; } else { rx = 1; rz = 0; }
    const sp = 0.09 + 0.12 * near + 0.5 * open;
    for (let i = 0; i < NR; i++) {
      const q = MDL_rnd(i + 300), a = i / NR * MDL_TAU + clock * sp * 0.6 + q * 0.3;
      const x = Math.sin(a) * (2.95 + 0.15 * Math.sin(T * 0.7 + i));
      const y = CY + Math.cos(a) * 2.42 + 0.08 * Math.sin(T * 1.3 + i * 1.7);
      const z = (i & 1 ? 0.5 : -0.5) + 0.12 * Math.sin(T * 0.9 + i * 2.3);
      const s = 0.16 * (0.85 + 0.15 * Math.sin(T * 2.1 + i)) * (1 + 0.3 * near);
      const o = i * 12, ux = rx * s, uz = rz * s;
      rPos[o] = x - ux; rPos[o + 1] = y - s; rPos[o + 2] = z - uz;
      rPos[o + 3] = x + ux; rPos[o + 4] = y - s; rPos[o + 5] = z + uz;
      rPos[o + 6] = x + ux; rPos[o + 7] = y + s; rPos[o + 8] = z + uz;
      rPos[o + 9] = x - ux; rPos[o + 10] = y + s; rPos[o + 11] = z - uz;
      const tw = Math.sin(T * (0.8 + q) + i * 2.1);
      const al = (0.45 + 0.4 * tw * tw + 0.25 * near) * smoothstep(0.35, 0.9, y);
      for (let k = 0; k < 4; k++) rCol[i * 16 + k * 4 + 3] = al;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  };
  p.update(0, 0, null);
  return p;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Nameplate: canvas sprite (title gold, name small below), depthWrite false
// ─────────────────────────────────────────────────────────────────────────────────────────────
function MDL_plateDraw(ctx, w, h, title, name) {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(w / h * 0.62, 1);
  const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, h * 0.52);
  bg.addColorStop(0, 'rgba(8,6,14,0.55)');
  bg.addColorStop(0.65, 'rgba(8,6,14,0.32)');
  bg.addColorStop(1, 'rgba(8,6,14,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(-h, -h / 2, h * 2, h);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const fam = "Georgia, 'Times New Roman', serif";
  let fs = 46;
  ctx.font = 'bold ' + fs + 'px ' + fam;
  while (fs > 18 && ctx.measureText(title).width > w * 0.9) { fs -= 2; ctx.font = 'bold ' + fs + 'px ' + fam; }
  const ty = name ? h * 0.36 : h * 0.5;
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(14,9,4,0.92)';
  ctx.strokeText(title, w / 2, ty);
  const gg = ctx.createLinearGradient(0, ty - fs * 0.5, 0, ty + fs * 0.5);
  gg.addColorStop(0, '#fff0b8');
  gg.addColorStop(0.5, '#ecc35c');
  gg.addColorStop(1, '#b07a26');
  ctx.fillStyle = gg;
  ctx.fillText(title, w / 2, ty);
  if (name) {
    const tw = Math.min(w * 0.42, ctx.measureText(title).width * 0.5 + 10), ly = h * 0.6;
    ctx.strokeStyle = 'rgba(232,191,90,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2 - tw, ly); ctx.lineTo(w / 2 - 12, ly);
    ctx.moveTo(w / 2 + 12, ly); ctx.lineTo(w / 2 + tw, ly);
    ctx.stroke();
    ctx.fillStyle = '#ecc35c';
    ctx.beginPath();
    ctx.moveTo(w / 2, ly - 6); ctx.lineTo(w / 2 + 6, ly); ctx.lineTo(w / 2, ly + 6); ctx.lineTo(w / 2 - 6, ly);
    ctx.closePath();
    ctx.fill();
    let fn = 30;
    ctx.font = 'italic ' + fn + 'px ' + fam;
    while (fn > 14 && ctx.measureText(name).width > w * 0.9) { fn -= 2; ctx.font = 'italic ' + fn + 'px ' + fam; }
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10,8,6,0.9)';
    ctx.strokeText(name, w / 2, h * 0.8);
    ctx.fillStyle = '#efe8d8';
    ctx.fillText(name, w / 2, h * 0.8);
  }
}

// -> { sprite, setOpacity(a), dispose() }   sprite ≈ 2.2 × 0.55 m, centred on its position
function MDL_makeNameplate(title, name) {
  const T = title === undefined || title === null ? '' : String(title);
  const N = name === undefined || name === null ? '' : String(name);
  const tex = makeCanvasTexture(512, 128, (ctx, w, h) => MDL_plateDraw(ctx, w, h, T, N));
  tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.name = 'fx:nameplate';
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  mat.name = 'fx|nameplate';
  const sprite = new THREE.Sprite(mat);
  sprite.name = 'nameplate';
  sprite.scale.set(2.2, 0.55, 1);
  sprite.renderOrder = 8;
  sprite.castShadow = false;
  sprite.raycast = MDL_NOOP;
  sprite.userData.mdlFx = true;
  return {
    sprite,
    setOpacity(a) {
      a = a > 0 ? (a < 1 ? +a : 1) : 0;
      mat.opacity = a;
      sprite.visible = a > 0.004;
    },
    dispose() {
      if (sprite.parent) sprite.parent.remove(sprite);
      tex.dispose();
      mat.dispose();
    }
  };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Spirit look (Geisterwölfe): translucent glowing ghost — cloned materials (cached per colour + source material) with a
// fresnel rim (onBeforeCompile), additive wisps at the legs, glowing eyes, no shadow
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MDL_SPIRIT_MATS = new Map();     // 'hex|uuid' → converted material;  'hex|partKey' → converted array
const MDL_SPIRIT_PULSE = new Map();    // hex → [material, base emissive intensity, rim base colour, ...]

function MDL_spiritCompile(shader) {
  shader.uniforms.mdlRimCol = this.userData.mdlRim;
  shader.fragmentShader = 'uniform vec3 mdlRimCol;\n' + shader.fragmentShader.replace('#include <opaque_fragment>',
    'float mdlR = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) );\n' +
    'mdlR = mdlR * mdlR;\n' +
    'outgoingLight += mdlRimCol * ( 0.1 + 1.6 * mdlR );\n' +
    'diffuseColor.a = clamp( diffuseColor.a * ( 0.55 + 1.1 * mdlR ), 0.0, 1.0 );\n' +
    '#include <opaque_fragment>');
}

function MDL_spiritMat(src, hex) {
  if (!src || typeof src.clone !== 'function') return src;
  const key = hex + '|' + src.uuid;
  let m = MDL_SPIRIT_MATS.get(key);
  if (m) return m;
  m = src.clone();
  MDL_cA.setHex(hex);
  if (src.isMeshBasicMaterial || src.isSpriteMaterial) {
    if (m.color) m.color.copy(MDL_cA).lerp(MDL_WHITE, 0.55);
    m.fog = false;
    m.toneMapped = false;
  } else {
    if (m.color) m.color.lerp(MDL_cA, 0.72);
    if (m.emissive) { m.emissive.copy(MDL_cA); m.emissiveIntensity = 0.4; }
    m.transparent = true;
    m.opacity = 0.6;
    m.depthWrite = true;
    m.userData.mdlRim = { value: new THREE.Color(hex) };
    m.onBeforeCompile = MDL_spiritCompile;
    let L = MDL_SPIRIT_PULSE.get(hex);
    if (!L) { L = []; MDL_SPIRIT_PULSE.set(hex, L); }
    L.push(m, m.emissiveIntensity, new THREE.Color(hex));
  }
  m.name = 'spirit|' + (src.name || '');
  MDL_SPIRIT_MATS.set(key, m);
  return m;
}

class MDL_SpiritLook {
  constructor(model, hex) {
    const g = model.isObject3D ? model : model.group;
    this.group = g;
    this.elem = 'spirit';
    this.hex = hex;
    this.species = (g.userData && g.userData.mdlSpecies) || model.species || '';
    this.abs = (g.userData && g.userData.mdlAbs) || {};
    this.t = 0; this.run = 0; this.rid = 0;
    this.fx = []; this.extras = []; this.hidden = []; this.mats = []; this.base = []; this.shadow = [];
    this.boltMats = null; this.wispMat = null;
    g.traverse((o) => {
      if (!o.isMesh || o.userData.mdlFx || o.name === 'shadowProxy') return;
      const ud = o.geometry && o.geometry.userData;
      if (!ud || typeof ud.mdlKey !== 'string' || ud.mdlKey.slice(0, 3) !== 'cr:') return;
      if (o.userData.mdlPreTint !== undefined) { o.material = o.userData.mdlPreTint; delete o.userData.mdlPreTint; }
      const src = o.material;
      const ck = hex + '|' + ud.mdlKey + '|' + (Array.isArray(src) ? 'a' : src.uuid);
      let mat = MDL_SPIRIT_MATS.get(ck);
      if (mat === undefined) {
        mat = Array.isArray(src) ? src.map((m) => MDL_spiritMat(m, hex)) : MDL_spiritMat(src, hex);
        MDL_SPIRIT_MATS.set(ck, mat);
      }
      this.base.push(o, o.material);
      o.material = mat;
      this.shadow.push(o, o.castShadow);
      o.castShadow = false;
    });
    const head = this.pivot('head');
    if (head) {
      for (const o of head.children) {
        if (o.userData && o.userData.mdlFx) continue;
        const own = o.isMesh && o.geometry && o.geometry.userData && o.geometry.userData.mdlKey;
        if ((o.isMesh && !own) || o.isSprite) { o.visible = false; this.hidden.push(o); }
      }
    }
    MDL_cA.setHex(hex);
    const light = MDL_cA.clone().lerp(MDL_WHITE, 0.5).getHex();
    const eye = this.mat('glow', light, 1), halo = this.mat('glow', hex, 0.4), aura = this.mat('glow', hex, 0.16);
    const wisp = this.mat('glow', hex, 0.8);
    this.wispMat = wisp;
    const hd = this.abs.head;
    if (this.species === 'wolf') {
      for (const s of [-1, 1]) { this.spr(eye, 'head', s * 0.07, 0.99, 0.885, 0.13, 4); this.spr(halo, 'head', s * 0.075, 0.99, 0.88, 0.3, 4); }
    } else if (hd) this.spr(eye, 'head', hd[0], hd[1], hd[2] + 0.2, 0.35, 4);
    const bd = this.abs.body || [0, 0.7, 0];
    this.spr(aura, null, 0, bd[1], bd[2], 1.6, 4);
    const paws = [];
    for (const n of ['flLk', 'flRk', 'hlLk', 'hlRk']) { const a = this.abs[n]; if (a) paws.push(a[0], 0.06, a[2]); }
    if (!paws.length) paws.push(0.12, 0.06, 0.42, -0.12, 0.06, 0.42, 0.12, 0.06, -0.5, -0.12, 0.06, -0.5);
    for (let i = 0; i < paws.length; i += 3) {
      for (let k = 0; k < 2; k++) {
        const m = this.mat('smoke', hex, 0);
        this.spr(m, null, paws[i], paws[i + 1], paws[i + 2], 0.3, 10, k * 0.5 + i * 0.11, 0.6);
      }
    }
    const R = Math.max(0.35, Math.abs(paws[0]) + 0.3);
    for (let w = 0; w < 2; w++) for (let k = 0; k < 3; k++) this.spr(wisp, null, R, bd[1] * 0.9, bd[2], 0.2 * (1 - k * 0.26), 11, w / 2, k);
    this.update(0, 0, MDL_NOSTATE);
  }

  update(dt, t, st) {
    MDL_ElemLook.prototype.update.call(this, dt, t, st);
    const T = (typeof t === 'number' && t === t && t > 0) ? t : this.t;
    const L = MDL_SPIRIT_PULSE.get(this.hex);
    if (L) {
      const k = 0.82 + 0.18 * Math.sin(T * 2.2) + 0.06 * Math.sin(T * 7.1);
      for (let i = 0; i < L.length; i += 3) {
        L[i].emissiveIntensity = L[i + 1] * k;
        L[i].userData.mdlRim.value.copy(L[i + 2]).multiplyScalar(0.8 + 0.35 * k);
      }
    }
  }

  dispose() {
    for (const r of this.fx) if (r.s.parent) r.s.parent.remove(r.s);
    for (const o of this.hidden) o.visible = true;
    for (let i = 0; i < this.base.length; i += 2) this.base[i].material = this.base[i + 1];
    for (let i = 0; i < this.shadow.length; i += 2) this.shadow[i].castShadow = this.shadow[i + 1];
    for (const m of this.mats) m.dispose();
    this.fx.length = 0; this.hidden.length = 0; this.base.length = 0; this.shadow.length = 0; this.mats.length = 0;
    if (this.group.userData.mdlSpiritLook === this) delete this.group.userData.mdlSpiritLook;
  }
}
MDL_SpiritLook.prototype.pivot = MDL_ElemLook.prototype.pivot;
MDL_SpiritLook.prototype.spr = MDL_ElemLook.prototype.spr;
MDL_SpiritLook.prototype.mat = MDL_ElemLook.prototype.mat;

const MDL_SPIRIT_NONE = Object.freeze({ elem: null, update: MDL_NOOP, dispose: MDL_NOOP });

function MDL_spiritLook(model, colorHex) {
  const g = model && (model.isObject3D ? model : model.group);
  if (!g || typeof g.traverse !== 'function') return MDL_SPIRIT_NONE;
  let hex = 0x9fffe0;
  if (typeof colorHex === 'number' && colorHex === colorHex) hex = colorHex & 0xffffff;
  else if (typeof colorHex === 'string') { MDL_cA.set(colorHex); hex = MDL_cA.getHex(); }
  const old = g.userData.mdlSpiritLook;
  if (old) { if (old.hex === hex) return old; old.dispose(); }
  const look = new MDL_SpiritLook(model, hex);
  g.userData.mdlSpiritLook = look;
  return look;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Raven (Walküren-Rabengeist): ≈ 0.9 m wingspan, forward +Z, body centre at the origin
// ─────────────────────────────────────────────────────────────────────────────────────────────
function MDL_ravenFeather() {
  let m = MDL_VAR.get('vp|raven');
  if (!m) {
    m = new THREE.MeshLambertMaterial({ map: Mats.texture('furDark'), color: 0x6a6480, emissive: 0x1e0c3c, emissiveIntensity: 0.45,
      side: THREE.DoubleSide, flatShading: true });
    m.name = 'vp|raven';
    MDL_VAR.set('vp|raven', m);
  }
  return m;
}

function MDL_ravenWing(b, s) {
  const F = MDL_ravenFeather();
  b.m(F).sheet(7, 2, (u, v, out) => {
    const x = s * (0.035 + u * 0.415);
    const zl = 0.055 - u * 0.025 - u * u * 0.07;
    const c = u < 0.45 ? lerp(0.15, 0.17, u / 0.45) : lerp(0.17, 0.085, (u - 0.45) / 0.55);
    let zt = zl - c;
    if (v === 1 && u > 0.5) zt -= (Math.round(u * 14) & 1) ? 0.035 : 0;      // primary fingers
    out.set(x, 0.02 + Math.sin(u * Math.PI) * 0.018 - v * 0.006 - u * u * 0.02, lerp(zl, zt, v));
  }, 1, 1);
  b.tube([s * 0.035, 0.021, 0.055, 0.016, s * 0.2, 0.034, 0.04, 0.012, s * 0.36, 0.025, -0.005, 0.007, s * 0.45, 0.0, -0.06, 0.003], 4, 2, true);
}

function MDL_ravenTrailGeo() {
  let g = MDL_FXG.get('ravenTrail');
  if (g) return g;
  // two crossed quads (horizontal wake as wide as the wings, a narrower vertical fin); u along the trail
  const pos = new Float32Array([
    -0.42, 0, -0.02, 0.42, 0, -0.02, 0.06, 0, -0.95, -0.06, 0, -0.95,
    0, -0.12, -0.02, 0, 0.12, -0.02, 0, 0.03, -0.95, 0, -0.03, -0.95]);
  const uv = new Float32Array([0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0]);
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  g.computeBoundingSphere();
  MDL_FXG.set('ravenTrail', g);
  return g;
}

function MDL_ravenTrailTex() {
  let t = MDL_FXT.get('ravenTrail');
  if (t) return t;
  t = makeCanvasTexture(128, 32, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let x = 0; x < w; x++) {
      const u = x / w, along = Math.pow(1 - u, 1.6) * smoothstep(0, 0.08, u);
      for (let y = 0; y < h; y++) {
        const v = Math.abs(y / (h - 1) - 0.5) * 2, across = Math.pow(1 - v * v, 1.5);
        const streak = 0.75 + 0.25 * Math.sin(v * 19 + u * 6);
        ctx.fillStyle = 'rgba(255,255,255,' + clamp(along * across * streak, 0, 1).toFixed(3) + ')';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.name = 'fx:ravenTrail';
  MDL_FXT.set('ravenTrail', t);
  return t;
}

// -> { group, update(dt, t, { flap = 1 (0 glide … 1 full beats), dive = 0 (0 … 1 wings folded back) }) }
function MDL_makeRaven() {
  const group = new THREE.Group();
  group.name = 'raven';
  const body = new THREE.Group();
  group.add(body);
  const F = MDL_ravenFeather();
  body.add(MDL_mesh('raven:body', (b) => {
    b.m(F);
    b.sc(0.78, 0.72, 1.55).sph(0.072, 0, 0, -0.005, 0, 0, 0, 8, 6);
    b.sc(0.92, 0.86, 1.0).sph(0.05, 0, 0.03, 0.12, 0, 0, 0, 7, 5);
    b.sc(0.85, 0.65, 1.0).sph(0.042, 0, -0.012, 0.085, 0, 0, 0, 6, 4);
    b.sheet(4, 2, (u, v, out) => {                   // wedge-shaped tail
      const w = lerp(0.03, 0.078, v), d = 0.5 - Math.abs(u - 0.5);
      out.set((u - 0.5) * 2 * w, 0.004 - v * 0.012, -0.085 - v * (0.16 + d * 0.06));
    }, 1, 1);
    b.m(Mats.color(0x26262c));
    b.cone(0.017, 0.085, 0, 0.02, 0.205, MDL_HPI + 0.15, 0, 0, 5);
    for (const s of [-1, 1]) b.limb(s * 0.02, -0.04, -0.02, s * 0.022, -0.058, -0.075, 0.006, 0.004, 4);
    b.m(Mats.basic(0xe6f6ff, { fog: false }));
    for (const s of [-1, 1]) b.sph(0.012, s * 0.031, 0.045, 0.148, 0, 0, 0, 5, 4);
  }, false));
  const wingL = new THREE.Group(), wingR = new THREE.Group();
  wingL.position.set(0.035, 0.02, 0.03);
  wingR.position.set(-0.035, 0.02, 0.03);
  wingL.add(MDL_mesh('raven:wingL', (b) => MDL_ravenWing(b, 1), false, 0.035, 0.02, 0.03));
  wingR.add(MDL_mesh('raven:wingR', (b) => MDL_ravenWing(b, -1), false, -0.035, 0.02, 0.03));
  body.add(wingL, wingR);
  const trailMat = new THREE.MeshBasicMaterial({ map: MDL_ravenTrailTex(), color: 0xb9a8ff, transparent: true, opacity: 0.45,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
  trailMat.name = 'fx|ravenTrail';
  const trail = new THREE.Mesh(MDL_ravenTrailGeo(), trailMat);
  trail.name = 'ravenTrail';
  trail.renderOrder = 5;
  trail.userData.mdlFx = true;
  trail.raycast = MDL_NOOP;
  body.add(trail);
  const auraMat = MDL_fxSpriteMat('glow', 0xb9a8ff, 0.45), eyeMat = MDL_fxSpriteMat('glow', 0xdff2ff, 0.9);
  const aura = MDL_fxSprite(auraMat, body, 0, 0.01, 0.0, 0.75);
  const eyes = MDL_fxSprite(eyeMat, body, 0, 0.045, 0.155, 0.1);
  aura.renderOrder = 5; eyes.renderOrder = 6;
  let ph = Math.random() * MDL_TAU, kf = 1, kd = 0, tIn = 0;
  const ph0 = Math.random() * 10;
  function update(dt, t, st) {
    dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0;
    st = st || MDL_NOSTATE;
    tIn += dt;
    const T = (typeof t === 'number' && t === t && t > 0) ? t : tIn;
    let fl = st.flap === undefined ? 1 : +st.flap;
    fl = fl > 0 ? (fl < 1.5 ? fl : 1.5) : 0;
    let dv = +st.dive;
    dv = dv > 0 ? (dv < 1 ? dv : 1) : 0;
    kf = damp(kf, fl, 6, dt);
    kd = damp(kd, dv, 9, dt);
    ph += dt * MDL_TAU * (2.1 + 2.7 * kf);
    if (ph > 1000) ph -= 100 * MDL_TAU;
    const A = (0.14 + 0.8 * (kf < 1 ? kf : 1)) * (1 - kd), s = Math.sin(ph);
    const base = 0.12 * (1 - kd) - 0.12 * kd;
    wingL.rotation.set(0, kd * 1.2, base + A * s);
    wingR.rotation.set(0, -kd * 1.2, -(base + A * s));
    body.position.y = -A * 0.03 * s;
    body.rotation.x = 0.06 * kd + 0.05 * A * Math.cos(ph);
    trailMat.opacity = clamp(0.3 + 0.35 * kd + 0.1 * kf + 0.08 * Math.sin(T * 3.1 + ph0), 0, 1);
    trail.scale.set(1 - 0.45 * kd, 1, 1 + 1.3 * kd);
    auraMat.opacity = clamp(0.38 + 0.1 * Math.sin(T * 4.3 + ph0) + 0.2 * kd, 0, 1);
    const as = 0.7 + 0.08 * Math.sin(T * 5.7 + ph0);
    aura.scale.set(as, as, as);
    const es = 0.09 + 0.015 * Math.sin(T * 9.1 + ph0);
    eyes.scale.set(es, es, es);
  }
  update(0, 0, null);
  return { group, update, wingspan: 0.9 };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Ice armour of the Gletscher-Avatar: icy tint of every Viking material, glowing crystal pauldrons, bracers and crown,
// frost mist + sparkles. Built on the first activation, afterwards toggled without allocation.
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MDL_ICE_MATS = new WeakMap();
const MDL_ICE_C = new THREE.Color(0xcfeeff), MDL_ICE_E = new THREE.Color(0x2a74b0);
let MDL_ICE_CRYSTAL = null;

function MDL_iceMat(m) {
  if (!m) return m;
  let t = MDL_ICE_MATS.get(m);
  if (t) return t;
  if (Array.isArray(m)) t = m.map(MDL_iceMat);
  else if (!m.color || m.isMeshBasicMaterial || m.isSpriteMaterial || m.isShaderMaterial || typeof m.clone !== 'function' ||
    (m.userData && m.userData.mdlKeep)) t = m;
  else {
    t = m.clone();
    t.color.lerp(MDL_ICE_C, 0.55);
    if (t.emissive) { t.emissive.copy(MDL_ICE_E); t.emissiveIntensity = 0.42; }
    if (t.isMeshStandardMaterial) { t.roughness = Math.min(t.roughness, 0.32); t.metalness = Math.max(t.metalness, 0.25); }
    t.name = (m.name || '') + '|ice';
    if (m.onBeforeCompile === MDL_glowCompile) { t.onBeforeCompile = MDL_glowCompile; t.userData.mdlK = m.userData.mdlK; }   // v6 gear families keep their glow
  }
  MDL_ICE_MATS.set(m, t);
  return t;
}

function MDL_iceCrystal() {
  if (!MDL_ICE_CRYSTAL) {
    MDL_ICE_CRYSTAL = new THREE.MeshLambertMaterial({ color: 0xd8f4ff, emissive: 0x47aef0, emissiveIntensity: 0.8, flatShading: true });
    MDL_ICE_CRYSTAL.name = 'vp|iceCrystal';
  }
  return MDL_ICE_CRYSTAL;
}

function MDL_icePauldron(b, s) {
  b.m(MDL_iceCrystal());
  b.sc(1.2, 0.62, 1.25).sph(0.128, s * 0.315, 1.535, 0, 0, 0, s * 0.25, 6, 3);
  MDL_elemSpike(b, s * 0.37, 1.585, 0.03, 0.22, 0.042, 0.12, s * 0.55);
  MDL_elemSpike(b, s * 0.32, 1.62, -0.07, 0.17, 0.036, -0.38, s * 0.3);
  MDL_elemSpike(b, s * 0.41, 1.52, 0.07, 0.14, 0.032, 0.42, s * 0.95);
  MDL_elemSpike(b, s * 0.29, 1.635, 0.075, 0.12, 0.03, 0.42, s * 0.12);
  MDL_elemSpike(b, s * 0.42, 1.5, -0.06, 0.12, 0.03, -0.4, s * 1.1);
}

function MDL_iceBracer(b, s) {
  b.m(MDL_iceCrystal());
  b.cyl(0.07, 0.062, 0.19, s * 0.295, 1.025, 0.004, 0, 0, 0, 6);
  MDL_elemSpike(b, s * 0.355, 1.08, 0.0, 0.12, 0.026, 0.1, s * 1.2);
  MDL_elemSpike(b, s * 0.35, 0.99, -0.02, 0.1, 0.022, -0.3, s * 1.3);
  MDL_elemSpike(b, s * 0.3, 1.05, -0.06, 0.09, 0.02, -1.0, s * 0.4);
}

function MDL_iceCrown(b) {
  b.m(MDL_iceCrystal());
  b.sc(1, 1, 1.1).ring(0.138, 0.016, 0, 1.855, 0.01, -0.08, 0, 0, 14, 3);
  const H = [0.24, 0.15, 0.11, 0.09, 0.08, 0.09, 0.11, 0.15];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * MDL_TAU, x = Math.sin(a) * 0.138, z = 0.01 + Math.cos(a) * 0.152, y = 1.86 - Math.cos(a) * 0.012;
    MDL_elemSpike(b, x, y + 0.02, z, H[i], i ? 0.026 : 0.034, Math.cos(a) * 0.32, Math.sin(a) * 0.32);
  }
}

class MDL_IceLook {
  constructor(model) {
    const g = model.isObject3D ? model : model.group;
    this.group = g;
    this.abs = (g.userData && g.userData.mdlAbs) || {};
    this.on = false; this.applied = false; this.built = false; this.k = 0; this.t = 0; this.rescan = 0;
    this.parts = []; this.sprites = []; this.mats = []; this.fx = [];
    // Self-drive: a caller that stops calling update() after setActive(false) (or never calls it) still gets the fade-out and the
    // material restore — the aura sprite's onBeforeRender steps the look with the real frame time whenever no update() came in.
    this.ext = false; this.last = 0;
    this._tick = () => {
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
      const dt = this.last > 0 ? now - this.last : 0;
      this.last = now;
      if (this.ext) { this.ext = false; return; }
      this._step(dt, 0);
    };
    this._apply = (o) => {
      if (!o.isMesh || o.userData.mdlFx || o.name === 'shadowProxy' || o.userData.mdlPreIce !== undefined) return;
      const t = MDL_iceMat(o.material);
      if (t === o.material) return;
      o.userData.mdlPreIce = o.material;
      o.material = t;
    };
    this._restore = (o) => {
      if (!o.isMesh || o.userData.mdlPreIce === undefined) return;
      o.material = o.userData.mdlPreIce;
      o.userData.mdlPreIce = undefined;
    };
  }

  _pivot(name) {
    const o = this.group.getObjectByName(name);
    return o && this.abs[name] ? o : null;
  }

  _part(key, pivotName, build) {
    const par = this._pivot(pivotName);
    if (!par) return;
    const a = this.abs[pivotName];
    const mesh = MDL_mesh(key, build, false, a[0], a[1], a[2]);
    mesh.userData.mdlFx = true;
    mesh.raycast = MDL_NOOP;
    mesh.visible = false;
    par.add(mesh);
    this.parts.push(mesh);
  }

  _build() {
    this.built = true;
    this._part('ice:pauldronL', 'shL', (b) => MDL_icePauldron(b, 1));
    this._part('ice:pauldronR', 'shR', (b) => MDL_icePauldron(b, -1));
    this._part('ice:bracerL', 'elL', (b) => MDL_iceBracer(b, 1));
    this._part('ice:bracerR', 'elR', (b) => MDL_iceBracer(b, -1));
    this._part('ice:crown', 'neck', MDL_iceCrown);
    const root = this._pivot('pv') || this.group, ry = this.abs.pv ? this.abs.pv[1] : 0;
    const aura = MDL_fxSpriteMat('glow', 0x9fdcff, 0), spark = MDL_fxSpriteMat('spark', 0xe6f8ff, 0);
    this.mats.push(aura, spark);
    const add = (mat, x, y, z, s, kind, ph, q) => {
      const sp = MDL_fxSprite(mat, root, x, y - ry, z, s);
      sp.visible = false;
      this.sprites.push(sp);
      this.fx.push({ s: sp, k: kind, x, y: y - ry, z, sz: s, ph, q, m: mat });
    };
    add(aura, 0, 1.15, 0, 2.3, 0, 0, 0);
    this.sprites[0].frustumCulled = false;
    this.sprites[0].onBeforeRender = this._tick;
    for (let i = 0; i < 8; i++) add(spark, 0.5 + MDL_rnd(i + 400) * 0.15, 0.4 + MDL_rnd(i + 401) * 1.5, 0, 0.12, 1, i / 8, 0);
    for (let i = 0; i < 4; i++) {
      const m = MDL_fxSpriteMat('smoke', 0xdcefff, 0, true);
      this.mats.push(m);
      add(m, i % 2 ? 0.26 : -0.26, 0.08, i < 2 ? 0.18 : -0.16, 0.7, 2, i * 0.27, 0);
    }
  }

  setActive(on) {
    on = !!on;
    if (on && !this.built) this._build();
    this.on = on;
    if (on) {
      if (!this.applied) { this.group.traverse(this._apply); this.applied = true; this.rescan = 0.25; }
      for (let i = 0; i < this.parts.length; i++) this.parts[i].visible = true;
      for (let i = 0; i < this.sprites.length; i++) this.sprites[i].visible = true;
    }
  }

  update(dt, t) {
    this.ext = true;
    this._step(dt, t);
  }

  _step(dt, t) {
    dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0;
    this.t += dt;
    if (!this.built || (!this.on && !this.applied)) return;
    const T = (typeof t === 'number' && t === t && t > 0) ? t : this.t;
    this.k = damp(this.k, this.on ? 1 : 0, this.on ? 6 : 4, dt);
    if (!this.on && this.k < 0.02) { this._off(); return; }
    if (this.on) {
      this.rescan -= dt;
      if (this.rescan <= 0) { this.rescan = 0.25; this.group.traverse(this._apply); }       // new gear / held items
    }
    const k = this.k, e = MDL_ease(k), cs = 0.15 + 0.85 * e;
    for (let i = 0; i < this.parts.length; i++) this.parts[i].scale.set(cs, cs, cs);
    MDL_iceCrystal().emissiveIntensity = 0.72 + 0.28 * Math.sin(T * 2.6);
    this.mats[0].opacity = (0.2 + 0.05 * Math.sin(T * 1.9)) * k;
    this.mats[1].opacity = k;
    const fx = this.fx;
    for (let i = 0; i < fx.length; i++) {
      const r = fx[i], s = r.s;
      if (r.k === 1) {                               // sparkles circling the body
        const a = r.ph * MDL_TAU + T * 0.6, tw = Math.sin(T * 2.7 + r.ph * 11), q = r.sz * (0.25 + (tw > 0 ? tw * tw * tw : 0) * 1.2);
        s.position.set(Math.sin(a) * r.x, r.y + 0.2 * Math.sin(T * 0.9 + r.ph * 6), Math.cos(a) * r.x);
        s.scale.set(q, q, q);
      } else if (r.k === 2) {                        // frost mist curling up from the feet
        const f = (T / 1.6 + r.ph) % 1;
        s.position.set(r.x + Math.sin(r.ph * 13) * 0.06, r.y + f * 0.5, r.z);
        const q = r.sz * (0.5 + 0.9 * f);
        s.scale.set(q, q, q);
        r.m.opacity = 0.32 * Math.sin(f * Math.PI) * k;
      }
    }
  }

  _off() {
    this.k = 0;
    if (this.applied) { this.group.traverse(this._restore); this.applied = false; }
    for (let i = 0; i < this.parts.length; i++) this.parts[i].visible = false;
    for (let i = 0; i < this.sprites.length; i++) this.sprites[i].visible = false;
  }

  dispose() {
    this.on = false;
    this._off();
    for (const m of this.parts) if (m.parent) m.parent.remove(m);
    for (const s of this.sprites) if (s.parent) s.parent.remove(s);
    for (const m of this.mats) m.dispose();
    this.parts.length = 0; this.sprites.length = 0; this.mats.length = 0; this.fx.length = 0;
    this.built = false;
    if (this.group.userData.mdlIceLook === this) delete this.group.userData.mdlIceLook;
  }

  get active() { return this.on; }
}

const MDL_ICE_NONE = Object.freeze({ setActive: MDL_NOOP, update: MDL_NOOP, dispose: MDL_NOOP, active: false });

function MDL_iceArmorLook(model) {
  const g = model && (model.isObject3D ? model : model.group);
  if (!g || typeof g.traverse !== 'function') return MDL_ICE_NONE;
  const old = g.userData.mdlIceLook;
  if (old) return old;
  const look = new MDL_IceLook(model);
  g.userData.mdlIceLook = look;
  return look;
}


// ─────────────────────────────────────────────────────────────────────────────────────────────
// v6 (§23.13): loot bag — leather sack ≈ 0.45 m with tied neck, rope and bronze clasp; ONE draw (collapsed, leather family)
// + one additive glow sprite in the rarity colour. No shadow. update(dt, t, { near }) bobs an inner group (0 … 0.04 m, 2.4 s).
// ─────────────────────────────────────────────────────────────────────────────────────────────
function MDL_lootBagGeo() {
  let e = MDL_GEO.get('lootbag:v6');
  if (e) return e;
  const b = new MDL_Builder();
  const LEA = MDL_variant('leather', 0xf0d2b0, false, 1.05), DARK = Mats.get('leatherDark');
  b.m(LEA).lathe([0.001, 0.0, 0.09, 0.008, 0.16, 0.04, 0.2, 0.11, 0.205, 0.17, 0.18, 0.24, 0.12, 0.3, 0.068, 0.335, 0.06, 0.35], 11, 0, 0, 0);
  b.lathe([0.06, 0.345, 0.075, 0.37, 0.1, 0.41, 0.115, 0.44, 0.09, 0.452, 0.04, 0.44], 9, 0, 0, 0);           // frilled neck
  for (let i = 0; i < 6; i++) { const a = i / 6 * MDL_TAU + 0.3; b.sc(1, 1.6, 0.5).sph(0.028, Math.sin(a) * 0.17, 0.2 + 0.03 * Math.sin(i * 2.1), Math.cos(a) * 0.17, 0, a, 0, 5, 3); }   // bulges
  b.m(DARK);
  b.sc(1.1, 0.9, 0.4).sph(0.06, 0.1, 0.13, 0.15, 0, 0.55, 0.2, 6, 4);                          // patch
  b.sc(1, 1, 0.4).sph(0.045, -0.13, 0.19, 0.12, 0, -0.75, -0.3, 6, 4);
  b.m('rope');
  b.ring(0.068, 0.012, 0, 0.345, 0, 0.12, 0, 0, 10, 4);
  b.ring(0.064, 0.011, 0, 0.325, 0, -0.1, 0, 0.05, 10, 4);
  b.tube([0.06, 0.34, 0.03, 0.009, 0.1, 0.3, 0.07, 0.009, 0.12, 0.23, 0.1, 0.008, 0.115, 0.16, 0.12, 0.007], 5, 3, true);
  b.tube([0.055, 0.335, -0.02, 0.008, 0.09, 0.28, -0.07, 0.008, 0.1, 0.22, -0.11, 0.007], 5, 2, true);
  b.m('bronze');
  b.cyl(0.03, 0.03, 0.012, 0.0, 0.31, 0.066, MDL_HPI + 0.3, 0, 0, 8);
  b.sph(0.012, 0.0, 0.31, 0.074, 0, 0, 0, 5, 4);
  b.sc(1, 1.4, 1).sph(0.014, 0.115, 0.15, 0.12, 0, 0, 0, 5, 4);
  const raw = b.finish();
  const col = MDL_collapse([{ e: raw }], { keep: { leather: 1 }, flatInto: 'leather' });
  raw.geometry.dispose();
  e = { geometry: col.geometry, fams: col.fams };
  e.material = MDL_gearFamMat(col.fams[0], 0, false);
  MDL_GEO.set('lootbag:v6', e);
  return e;
}

function MDL_makeLootBag() {
  const e = MDL_lootBagGeo();
  const group = new THREE.Group();
  group.name = 'lootBag';
  const inner = new THREE.Group();
  group.add(inner);
  const mesh = new THREE.Mesh(e.geometry, e.material);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.name = 'lootBag:sack';
  inner.add(mesh);
  const glowMat = MDL_fxSpriteMat('glow', 0xc9ccd1, 0.55);
  const glow = MDL_fxSprite(glowMat, inner, 0, 0.24, 0, 1.1);
  glow.renderOrder = 3;
  let t0 = Math.random() * 10, k = 0, base = 0.55;
  const h = {
    group, glowMaterial: glowMat, mesh,
    setGlow(hex) {
      if (typeof hex === 'string' || (typeof hex === 'number' && hex === hex)) glowMat.color.set(hex);
      // common items glow faintly, rare + brighter
      const c = glowMat.color, lum = c.r * 0.3 + c.g * 0.5 + c.b * 0.2;
      base = c.r > 0.5 && c.g > 0.5 && c.b > 0.5 && Math.abs(c.r - c.b) < 0.12 ? 0.42 : 0.7 + 0.1 * (1 - lum);
    },
    update(dt, t, st) {
      dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0;
      t0 += dt;
      const T = (typeof t === 'number' && t === t && t > 0) ? t : t0;
      k = damp(k, st && st.near ? 1 : 0, 5, dt);
      const ph = (T / 2.4) * MDL_TAU + group.id;
      inner.position.y = 0.02 + 0.02 * Math.sin(ph);
      inner.rotation.z = 0.04 * Math.sin(ph * 0.5);
      glowMat.opacity = clamp(base * (0.82 + 0.18 * Math.sin(T * 2.6)) + 0.25 * k, 0, 1);
      const sz = 1.0 + 0.15 * k + 0.05 * Math.sin(T * 2.6);
      glow.scale.set(sz, sz, sz);
    },
    dispose() { glowMat.dispose(); }
  };
  h.update(0, 0, null);
  return h;
}

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
//  PUBLIC API (CONTRACT §8)
// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

const Models = {
  // -> { group, height: 1.95, setEquipment({hand, body, head, shield}), play(action, duration), update(dt, state), getHandPosition(target) }
  createViking() { return MDL_makeViking(); },

  // species: 'deer' | 'boar' | 'wolf' | 'horse' | 'bear' | 'mammoth' (+ v6: every MDL_BEASTS species of 32-beasts.js)
  // -> { group, species, radius, height, seat, setSaddle(bool), setArmor(itemId | null), play(action, duration), update(dt, state) }
  //    play: 'attack' | 'hurt' | 'stomp' | 'eat' | 'leap' | 'charge' | 'glide' | 'smash'; state += { air, glide, charge }
  createCreature(species) { return MDL_makeCreature(species); },

  // -> { group, seat, length, update(dt, { speed, rowing, turn }) }  (+ rowPhase / rowAmp, see notes)
  createBoat() { return MDL_makeBoat(); },

  // Grip at the origin, tool along +Y. Tools, weapons, torch (with flame), food and a generic pouch for everything else.
  // userData: itemId, tool (ITEMS[id].tool or null), hold ('cup' for drinks / bowls that are carried upright).
  createHeldItem(itemId) { return MDL_makeHeldItem(itemId); },

  // Points along +Z, ~0.8 m.
  createArrow(tranq = false) { return MDL_makeArrow(!!tranq); },

  // Extension: fraction of an action's duration at which the blow / release lands (for hit timing).
  actionImpact: Object.freeze({ swing: 0.45, chop: 0.5, stab: 0.45, shoot: 0.58, cast: 0.3, leap: 0.75, smash: 0.55 }),

  // ── Kattegat outpost (CONTRACT §19.7) ──
  // -> { group, size, solids, blockers, anchors, flames, update(dt, t, state) }   (see notes/30-models.js.md for all kinds)
  createVillageProp(kind, opts) { return MDL_makeVillageProp(kind, opts); },

  // opts = { sail: [hexA, hexB], shields: [hex, ...] } -> { group, length, beam, deckY, solids, blockers, update(dt, t) } (+ deckSolids, deck)
  createLongship(opts) { return MDL_makeLongship(opts); },

  // role: 'smith' | 'stable' | 'inn' | 'captain' -> { group, height, update(dt, { talk, hammer }) }  (+ role, radius, hammerImpact)
  createVillager(role) { return MDL_makeVillager(role); },

  // ── v4: rune altar, elementals, summon effect (CONTRACT §21.7) ──
  // { variant: 'village' | 'piece' } -> { group, size, solids, blockers, anchors: { fx, top, front, bowl }, flames,
  //   update(dt, t, { flare = 0..1, near = false }) }   (+ variant, runeMaterials)
  createRuneAltar(opts) { return MDL_makeRuneAltar(opts || MDL_NOSTATE); },

  // creatureModel = Models.createCreature(...) result (or its group); elemId 'fire' | 'frost' | 'thunder' | 'shadow'
  // -> { elem, update(dt, t, { speed, running, ridden }), dispose() }   (calling it again with the same elem returns the same handle)
  elementalLook(creatureModel, elemId) { return MDL_elementalLook(creatureModel, elemId); },

  // tint 'frost' → cached icy clones of the current materials; null → back to the previous materials
  tintCreature(creatureModel, tint) { MDL_tintCreature(creatureModel, tint || null); },

  // -> { group, active, play(x, y, z, size, colorHex, variant = 'summon' | 'ritual' | 'dismiss'), update(dt) -> bool }
  createSummonFx() { return MDL_makeSummonFx(); },

  // ── v5: Runenmagie (CONTRACT §22.14) ──
  // -> { group, size, solids, blockers, anchors: { top, centre, front }, update(dt, t, { near, open }) }  (+ surfaceMaterial, runeGlow)
  createRunePortal() { return MDL_makeRunePortal(); },

  // -> { sprite, setOpacity(a), dispose() }  (title gold, name small below; ≈ 2.2 × 0.55 m)
  createNameplate(title, name) { return MDL_makeNameplate(title, name); },

  // 'rune_staff_wood' | 'rune_staff_iron' (unknown → wood) -> { group, gemMaterial, glowMaterial, itemId, gems, mid, length, setGlow(k) }
  createRuneStaff(itemId) { return MDL_makeRuneStaff(itemId); },

  // translucent glowing ghost look -> { update(dt, t, { speed, running }), dispose() }  (same colour again → same handle)
  spiritLook(creatureModel, colorHex) { return MDL_spiritLook(creatureModel, colorHex); },

  // Walküren-Rabengeist -> { group, update(dt, t, { flap = 1, dive = 0 }), wingspan }
  createRaven() { return MDL_makeRaven(); },

  // Gletscher-Avatar look on a createViking() model -> { setActive(on), update(dt, t), dispose(), active }
  iceArmorLook(vikingModel) { return MDL_iceArmorLook(vikingModel); },

  // ── v6: Ausrüstung, Beutebeutel (CONTRACT §23.13) ──
  // -> { group, setGlow(hex), update(dt, t, { near }) }  (+ glowMaterial, mesh, dispose())  leather sack ≈ 0.45 m, 1 draw + 1 glow sprite
  createLootBag() { return MDL_makeLootBag(); },

  // Viking gear look of an item id for a slot -> { shape, tier } | null   (debug / UI previews)
  gearLook(slot, itemId) { return MDL_gearLook(slot, itemId); },

  // Group of tiny meshes using every gear family material program: add to the scene for one warm-up frame, then remove (§21.15).
  createGearWarmup() { return MDL_gearWarmup(); },

  // Messages of 32-beasts.js builders that threw (the creature fell back to the deer model); {} when all is well.
  beastErrors: MDL_BEAST_ERR
};
