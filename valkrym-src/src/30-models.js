// VALKRYM — 30-models.js
// Procedural low-poly models: the Viking, the six creatures, the karve, held items, arrows.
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

  // Parent transform for the following primitives (one level; pop() clears it).
  push(x, y, z, rx, ry, rz, s) {
    MDL_eu.set(rx || 0, ry || 0, rz || 0, 'XYZ');
    MDL_q.setFromEuler(MDL_eu);
    const k = s || 1;
    this.px = new THREE.Matrix4().compose(MDL_p.set(x, y, z), MDL_q, MDL_sc.set(k, k, k));
    return this;
  }

  pop() { this.px = null; return this; }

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

  // Parametric surface: fn(u, v, outVector3) for u, v in 0..1 (nu × nv quads).
  sheet(nu, nv, fn, su = 1, sv = 1) {
    const cols = nu + 1, rows = nv + 1;
    const pos = new Float32Array(cols * rows * 3), uv = new Float32Array(cols * rows * 2), idx = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const u = i / nu, v = j / nv, o = j * cols + i;
        fn(u, v, MDL_c);
        pos[o * 3] = MDL_c.x; pos[o * 3 + 1] = MDL_c.y; pos[o * 3 + 2] = MDL_c.z;
        uv[o * 2] = u * su * this.uvk; uv[o * 2 + 1] = v * sv * this.uvk;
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

// Cached merged part → new Mesh sharing geometry + materials.
function MDL_mesh(key, build, shadow, ox, oy, oz) {
  let e = MDL_GEO.get(key);
  if (!e) {
    const b = new MDL_Builder();
    if (ox !== undefined) b.at(ox, oy, oz);
    build(b);
    e = b.finish();
    MDL_GEO.set(key, e);
  }
  const mesh = new THREE.Mesh(e.geometry, e.materials.length === 1 ? e.materials[0] : e.materials);
  mesh.castShadow = !!shadow;
  mesh.receiveShadow = false;
  return mesh;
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

function MDL_makeHeldItem(itemId) {
  const def = ITEMS[itemId] || null;
  const gid = def ? itemId : '_pouch';
  const e = MDL_itemGeo(gid);
  const mesh = new THREE.Mesh(e.geometry, e.materials.length === 1 ? e.materials[0] : e.materials);
  mesh.castShadow = true;
  const tool = def && def.tool ? def.tool : null;
  if (tool !== 'torch' && tool !== 'bow') {
    mesh.name = 'held:' + gid;
    mesh.userData.itemId = itemId;
    mesh.userData.tool = tool;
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
  torch: [0.22, -0.5, -1.15, -0.28], other: [1.0, 0, -0.55, -0.1]
};
const MDL_RIDE = { horse: [0.5, -1.0, 1.2, -0.3], bear: [0.8, -1.12, 1.25, -0.5], mammoth: [0.36, -1.36, 1.38, -0.12] };
const MDL_ACT_DUR = { swing: 0.5, chop: 0.6, stab: 0.5, shoot: 0.75, roll: 0.6, eat: 1.1, hurt: 0.35, interact: 0.5 };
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
    b.m('eye');
    b.sph(0.0155, 0.046, 1.781, 0.106, 0, 0, 0, 6, 4);
    b.sph(0.0155, -0.046, 1.781, 0.106, 0, 0, 0, 6, 4);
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
    b.m('bronze');
    b.cyl(0.031, 0.031, 0.024, 0, 1.478, 0.192, 0, 0, 0, 6);
    b.cyl(0.018, 0.018, 0.02, 0.108, 1.515, 0.128, 0, 0, 0, 5);
    b.cyl(0.018, 0.018, 0.02, -0.108, 1.515, 0.128, 0, 0, 0, 5);
    b.cyl(0.025, 0.025, 0.022, 0, 1.385, -0.186, 0, 0, 0, 5);
  });
  const hairTop = rig.part('neck', 'hairTop', (b) => {
    b.m('hair');
    b.sc(1.0, 1.06, 1.07).dome(0.127, 0, 1.772, 0.004, -0.5, 0, 0, 9, 4);
    b.box(0.03, 0.13, 0.1, 0.112, 1.735, -0.035);
    b.box(0.03, 0.13, 0.1, -0.112, 1.735, -0.035);
    b.box(0.1, 0.03, 0.04, 0.03, 1.868, 0.1, 0.5, 0, 0.2);
  }, false);
  const helmet = new THREE.Group();
  helmet.visible = false;
  neck.add(helmet);
  let helmetBuilt = false;

  // ── always-present body ──────────────────────────────────────────────────────────────────────
  rig.part('hips', 'pelvis', (b) => { b.m(TROUSER).sc(1, 0.62, 0.7).sph(0.2, 0, 0.985, 0, 0, 0, 0, 8, 5); });
  const buildUpperArm = (b) => {
    b.m('skin');
    b.limb(0.295, 1.5, 0, 0.295, 1.19, 0, 0.073, 0.058, 7);
    b.sph(0.083, 0.295, 1.495, 0, 0, 0, 0, 7, 5);
    b.sph(0.058, 0.295, 1.19, 0, 0, 0, 0, 6, 4);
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
    b.m('rope');
    b.ring(0.07, 0.009, 0.11, 0.455, 0, 0.3, 0, 0, 8, 4);
    b.ring(0.066, 0.009, 0.11, 0.4, 0, -0.3, 0, 0, 8, 4);
    b.ring(0.064, 0.009, 0.11, 0.345, 0, 0.3, 0, 0, 8, 4);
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

  // ── body gear variants (built lazily, toggled by visibility) ─────────────────────────────────
  const gear = {};
  const tassets = (b, back) => {
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.55 + (back ? Math.PI : 0), dark = (i & 1) !== 0;
      const x = Math.sin(a) * 0.235, z = Math.cos(a) * 0.235 * 0.68;
      b.m(dark ? 'leatherDark' : 'leather').box(0.11, 0.2 + (dark ? 0 : 0.03), 0.016, x, 0.985 - (dark ? 0 : 0.015), z, 0, a, 0);
      b.m('bronze').box(0.03, 0.03, 0.02, x, 0.91, z + (back ? -0.004 : 0.004), 0, a, 0.785);
    }
  };
  const buildGear = (name) => {
    const g = { parts: [] };
    const add = (pivot, key, fn, shadow) => { const m = rig.part(pivot, name + ':' + key, fn, shadow); g.parts.push(m); return m; };
    if (name === 'tunic') {
      add('spine', 'torso', (b) => {
        MDL_vikingTorso(b, TUNIC, 0.265, 0.197);
        b.m('leather');
        b.beam(-0.2, 1.565, 0.1, 0.17, 1.14, 0.125, 0.05, 0.014);
        b.beam(-0.2, 1.565, -0.1, 0.17, 1.14, -0.125, 0.05, 0.014);
        b.box(0.05, 0.03, 0.2, -0.2, 1.585, 0);
        b.box(0.012, 0.1, 0.012, 0, 1.52, 0.152, 0, 0, 0);
        b.box(0.05, 0.01, 0.012, 0, 1.545, 0.153, 0, 0, 0.5);
        b.box(0.05, 0.01, 0.012, 0, 1.51, 0.153, 0, 0, -0.5);
      });
      add('hips', 'belt', (b) => MDL_vikingBelt(b, 0.208, 0.062, false), false);
      add('flapF', 'flapF', (b) => { b.m(TUNIC_DS).sc(1, 1, 0.68).arc(0.2, 0.248, 0.27, -1.75, 3.5, 0, 0.965, 0, 0, 0, 0, 6); }, false);
      add('flapB', 'flapB', (b) => { b.m(TUNIC_DS).sc(1, 1, 0.68).arc(0.2, 0.248, 0.27, Math.PI - 1.75, 3.5, 0, 0.965, 0, 0, 0, 0, 6); }, false);
      const sl = (b) => { b.m(TUNIC).cyl(0.093, 0.086, 0.2, 0.295, 1.42, 0, 0, 0, 0, 7); b.sph(0.096, 0.295, 1.5, 0, 0, 0, 0, 7, 5); };
      add('shL', 'sleeve', sl, false); add('shR', 'sleeve', sl, false);
    } else if (name === 'leather') {
      add('spine', 'torso', (b) => {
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
        b.m(TUNIC).cyl(0.086, 0.1, 0.03, 0, 1.612, 0, 0, 0, 0, 8);
      });
      add('hips', 'belt', (b) => MDL_vikingBelt(b, 0.215, 0.075, true), false);
      add('flapF', 'flapF', (b) => { b.m(TUNIC_DS).sc(1, 1, 0.68).arc(0.2, 0.235, 0.2, -1.75, 3.5, 0, 1.0, 0, 0, 0, 0, 6); tassets(b, false); }, false);
      add('flapB', 'flapB', (b) => { b.m(TUNIC_DS).sc(1, 1, 0.68).arc(0.2, 0.235, 0.2, Math.PI - 1.75, 3.5, 0, 1.0, 0, 0, 0, 0, 6); tassets(b, true); }, false);
      const sl = (b) => {
        b.m(TUNIC).cyl(0.09, 0.084, 0.2, 0.295, 1.41, 0, 0, 0, 0, 7);
        b.m('leatherDark').sc(1.08, 0.72, 1.12).sph(0.108, 0.3, 1.505, 0, 0, 0, 0, 7, 5);
        b.m('leather').cyl(0.104, 0.1, 0.07, 0.297, 1.435, 0, 0, 0, 0, 7);
        b.m('bronze').sph(0.016, 0.295, 1.52, 0.108, 0, 0, 0, 5, 4);
      };
      add('shL', 'sleeve', sl, false); add('shR', 'sleeve', sl, false);
    } else if (name === 'fur') {
      add('spine', 'torso', (b) => {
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
      });
      add('hips', 'belt', (b) => MDL_vikingBelt(b, 0.224, 0.07, true), false);
      const FUR_DS = MDL_variant('fur', null, true);
      const kilt = (b, back) => {
        const o = back ? Math.PI : 0;
        b.m(FUR_DS).sc(1, 1, 0.68).arc(0.215, 0.268, 0.25, o - 1.75, 3.5, 0, 0.975, 0, 0, 0, 0, 6);
        for (let i = -2; i <= 2; i++) {
          const a = i * 0.6 + o;
          b.cone(0.065, 0.14, Math.sin(a) * 0.255, 0.8, Math.cos(a) * 0.255 * 0.68, Math.PI, a, 0, 4);
        }
      };
      add('flapF', 'flapF', (b) => kilt(b, false), false);
      add('flapB', 'flapB', (b) => kilt(b, true), false);
      const sl = (b) => {
        b.m('furGrey').sc(1.12, 0.92, 1.18).sph(0.128, 0.305, 1.5, 0, 0, 0, 0, 7, 5);
        b.cone(0.06, 0.16, 0.355, 1.4, 0.02, Math.PI, 0, 0.3, 5);
        b.cone(0.055, 0.15, 0.3, 1.39, 0.085, Math.PI - 0.3, 0, 0.05, 5);
        b.cone(0.055, 0.15, 0.3, 1.39, -0.085, Math.PI + 0.3, 0, 0.05, 5);
        b.m('fur').cyl(0.092, 0.086, 0.14, 0.295, 1.36, 0, 0, 0, 0, 7);
      };
      add('shL', 'sleeve', sl, false); add('shR', 'sleeve', sl, false);
      add('cape', 'cape', (b) => {
        b.m(FUR_DS).uv(1.2).sheet(6, 5, (u, v, out) => {
          const w = lerp(0.58, 0.8, v), x = (u - 0.5) * w, c = 1 - (2 * u - 1) * (2 * u - 1);
          const jag = v === 1 ? ((Math.round(u * 6) & 1) ? 0.07 : 0) : 0;
          out.set(x, 1.56 - v * 0.98 + jag, -0.135 - v * 0.07 - c * 0.07 * (0.4 + v));
        }, 1, 1.4);
        b.m('furGrey').sc(1, 0.6, 0.5).sph(0.2, 0, 1.56, -0.13, 0, 0, 0, 7, 4);
      }, true);
    } else {
      add('spine', 'torso', (b) => {
        MDL_vikingTorso(b, 'chainmail', 0.277, 0.208);
        b.m('leather');
        b.beam(-0.2, 1.57, 0.105, 0.18, 1.15, 0.13, 0.055, 0.016);
        b.beam(-0.2, 1.57, -0.105, 0.18, 1.15, -0.13, 0.055, 0.016);
        b.box(0.055, 0.03, 0.21, -0.2, 1.59, 0);
        b.m('bronze').cyl(0.04, 0.04, 0.02, -0.03, 1.375, 0.158, MDL_HPI, 0, 0, 8);
        b.sph(0.016, -0.03, 1.375, 0.168, 0, 0, 0, 5, 4);
        b.m('iron');
        for (const s of [-1, 1]) b.sc(1.1, 0.5, 1.2).dome(0.1, s * 0.275, 1.545, 0, 0, 0, -s * 0.5, 7, 3);
      });
      add('hips', 'belt', (b) => MDL_vikingBelt(b, 0.218, 0.085, true), false);
      const MAIL_DS = MDL_variant('chainmail', null, true);
      add('flapF', 'flapF', (b) => { b.uv(2.2).m(MAIL_DS).sc(1, 1, 0.68).arc(0.208, 0.268, 0.4, -1.75, 3.5, 0, 0.9, 0, 0, 0, 0, 6); }, false);
      add('flapB', 'flapB', (b) => { b.uv(2.2).m(MAIL_DS).sc(1, 1, 0.68).arc(0.208, 0.268, 0.4, Math.PI - 1.75, 3.5, 0, 0.9, 0, 0, 0, 0, 6); }, false);
      const sl = (b) => {
        b.uv(2.2).m('chainmail').cyl(0.097, 0.088, 0.28, 0.295, 1.385, 0, 0, 0, 0, 7);
        b.sph(0.1, 0.295, 1.5, 0, 0, 0, 0, 7, 5);
        b.uv(1).m('leather').ring(0.09, 0.01, 0.295, 1.25, 0, 0, 0, 0, 8, 4);
      };
      add('shL', 'sleeve', sl, false); add('shR', 'sleeve', sl, false);
    }
    return g;
  };

  const buildHelmet = () => {
    const m = rig.part('neck', 'helmet', (b) => {
      b.m('iron');
      b.sc(1.0, 1.1, 1.09).dome(0.138, 0, 1.785, 0.004, -0.1, 0, 0, 10, 4);
      b.box(0.026, 0.115, 0.014, 0, 1.742, 0.152, -0.08, 0, 0);
      b.box(0.02, 0.085, 0.07, 0.132, 1.745, 0.06, 0, 0, -0.08);
      b.box(0.02, 0.085, 0.07, -0.132, 1.745, 0.06, 0, 0, 0.08);
      b.m('bronze');
      b.sc(1.0, 1, 1.09).cyl(0.141, 0.141, 0.034, 0, 1.79, 0.004, -0.1, 0, 0, 10, true);
      b.tube([0, 1.8, 0.153, 0.012, 0, 1.895, 0.11, 0.013, 0, 1.94, 0.0, 0.014, 0, 1.895, -0.11, 0.013, 0, 1.8, -0.15, 0.012], 4, 3, true);
      b.sph(0.02, 0, 1.955, 0, 0, 0, 0, 5, 4);
      b.uv(2.2).m(MDL_variant('chainmail', null, true));
      b.sc(1, 1, 1.06).arc(0.138, 0.16, 0.15, Math.PI - 2.0, 4.0, 0, 1.71, -0.004, 0, 0, 0, 7);
    }, true);
    neck.remove(m);
    helmet.add(m);
  };

  // ── equipment ────────────────────────────────────────────────────────────────────────────────
  let curBody = '', curHand, curHead, curShield, curGear = null;
  let held = null, heldTool = null, shieldMesh = null, hasShield = false;
  let hold = MDL_HOLD.other;

  function setEquipment(eq) {
    eq = eq || MDL_NOSTATE;
    const body = eq.body === 'leather_armor' ? 'leather' : (eq.body === 'fur_armor' ? 'fur' : (eq.body === 'iron_armor' ? 'iron' : 'tunic'));
    if (body !== curBody) {
      if (curGear) for (const m of curGear.parts) m.visible = false;
      curGear = gear[body] || (gear[body] = buildGear(body));
      for (const m of curGear.parts) m.visible = true;
      curBody = body;
    }
    const head = eq.head === 'iron_helmet' ? 'iron_helmet' : null;
    if (head !== curHead) {
      if (head && !helmetBuilt) { buildHelmet(); helmetBuilt = true; }
      helmet.visible = !!head;
      hairTop.visible = !head;
      curHead = head;
    }
    const sh = eq.shield ? eq.shield : null;
    if (sh !== curShield) {
      if (sh && !shieldMesh) {
        shieldMesh = MDL_mesh('shield:0', (b) => MDL_shieldParts(b, 0, 0.4), true);
        shieldMesh.rotation.y = MDL_HPI;
        shieldMount.add(shieldMesh);
      }
      if (shieldMesh) shieldMesh.visible = !!sh;
      hasShield = !!sh;
      curShield = sh;
    }
    const h = eq.hand ? eq.hand : null;
    if (h !== curHand) {
      if (held) { hand.remove(held); held = null; }
      heldTool = null;
      if (h) {
        held = MDL_makeHeldItem(h);
        hand.add(held);
        heldTool = held.userData.tool || 'other';
      }
      hold = MDL_HOLD[heldTool] || MDL_HOLD.other;
      curHand = h;
    }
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
      const R = MDL_RIDE[riding] || MDL_RIDE.horse;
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
            mix('spY', yaw, w); mix('spX', 0.02, w); mix('hRy', 0.3, w); mix('nkY', -yaw * 0.92, w); mix('nkX', 0, w);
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
    if (held) {
      if (heldTool === 'torch') held.userData.flicker(t);
      else if (heldTool === 'bow') { held.userData.setDraw(draw * 0.46); held.userData.arrow.visible = arrowOn; }
    }
  }

  function getHandPosition(target) {
    return hand.getWorldPosition(target || new THREE.Vector3());
  }

  setEquipment(null);
  update(0, null);
  return { group, height: 1.95, setEquipment, play, update, getHandPosition };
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
      return J;
    }
  }
};

function MDL_makeCreature(species) {
  const S = MDL_SPECIES[species] || MDL_SPECIES.deer;
  const def = CREATURE_DEFS[S.id] || MDL_NOSTATE;
  const group = new THREE.Group();
  group.name = 'creature:' + S.id;
  const rig = new MDL_Rig('cr:' + S.id, group);
  const tilt = rig.pivot('tilt', null, 0, S.cy, 0);
  const body = rig.pivot('body', 'tilt', 0, S.cy, 0);
  const J = S.build(rig);
  const torso = J.torso, neck = J.neck, head = J.head, jaw = J.jaw || null, tail = J.tail, tail2 = J.tail2 || null;
  const legs = J.legs, trunk = J.trunk || null, ears = J.ears || null;
  const offW = [0, Math.PI, Math.PI + 0.3, 0.3], offR = [0, 0.7, 3.5, 2.9];
  for (let i = 0; i < 4; i++) {
    const lg = legs[i];
    lg.offW = offW[i]; lg.offR = offR[i];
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

  function setSaddle(on) {
    on = !!on;
    if (on && !saddleParts && J.buildSaddle) {
      saddleParts = []; banners = [];
      J.buildSaddle(saddleParts, banners);
    }
    if (saddleParts) for (const o of saddleParts) o.visible = on;
    saddled = on && !!saddleParts;
  }

  function play(action, duration) {
    if (action !== 'attack' && action !== 'hurt' && action !== 'stomp' && action !== 'eat') return;
    act = action;
    actT = 0;
    actDur = duration > 0.05 ? duration : (action === 'attack' ? S.atkDur : (action === 'hurt' ? 0.4 : (action === 'stomp' ? 1.3 : 2.4)));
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
    phase += dt * MDL_TAU * speed / lerp(S.strideW, S.strideR, runW);
    if (phase > 6283.1853) phase -= 6283.1853;
    const L = MDL_ease(lie), up = 1 - L;

    // one-shot action → pose modifiers
    let aPitch = 0, aLunge = 0, aY = 0, aNeckX = 0, aHeadX = 0, aHeadY = 0, aJaw = 0, aFrontHip = 0, aFrontKnee = 0;
    let aRaise = 0, aStrike = 0, aTrunk = 0, aCurl = 0, aRoll = 0;
    if (act) {
      actT += dt;
      const u = actT / actDur;
      if (u >= 1) act = null;
      else if (act === 'attack') {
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
    if (down) { aPitch = 0; aLunge *= 0.3; aFrontHip = 0; aFrontKnee = 0; aRaise = 0; aStrike = 0; aTrunk = 0; aCurl = 0; aNeckX *= 0.3; }

    // body
    const s1 = Math.sin(phase);
    const gbob = (Math.cos(2 * phase) * S.bobW * (1 - runW) + Math.sin(phase + 0.7) * S.bobR * runW) * move;
    const gpitch = Math.cos(phase + 0.7) * S.pitchR * runW * move;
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
    const A = lerp(S.swingW, S.swingR, runW) * move, K = lerp(S.liftW, S.liftR, runW) * move;
    for (let i = 0; i < 4; i++) {
      const lg = legs[i];
      const ph = phase + lerp(lg.offW, lg.offR, runW), s = Math.sin(ph), c = Math.cos(ph), lift = c > 0 ? c : 0;
      let hx = -A * s - lift * A * 0.25 - pitch;
      let kx = lg.front ? lift * K : -lift * K * 0.85;
      let hzr = 0;
      if (lg.front) {
        hx += aFrontHip; kx += aFrontKnee;
        if (lg.side < 0 && (aRaise > 0 || aStrike > 0)) { hx += -1.7 * aRaise - 0.55 * aStrike; kx += 0.7 * aRaise; hzr = -0.5 * aRaise + 0.35 * aStrike; }
      }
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
  }

  update(0, null);
  return {
    group, species: S.id,
    radius: def.radius > 0 ? def.radius : 0.6,
    height: def.height > 0 ? def.height : S.cy * 1.5,
    seat, setSaddle, play, update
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

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
//  PUBLIC API (CONTRACT §8)
// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

const Models = {
  // -> { group, height: 1.95, setEquipment({hand, body, head, shield}), play(action, duration), update(dt, state), getHandPosition(target) }
  createViking() { return MDL_makeViking(); },

  // species: 'deer' | 'boar' | 'wolf' | 'horse' | 'bear' | 'mammoth'
  // -> { group, species, radius, height, seat, setSaddle(bool), play(action, duration), update(dt, state) }
  createCreature(species) { return MDL_makeCreature(species); },

  // -> { group, seat, length, update(dt, { speed, rowing, turn }) }  (+ rowPhase / rowAmp, see notes)
  createBoat() { return MDL_makeBoat(); },

  // Grip at the origin, tool along +Y. Tools, weapons, torch (with flame), food and a generic pouch for everything else.
  createHeldItem(itemId) { return MDL_makeHeldItem(itemId); },

  // Points along +Z, ~0.8 m.
  createArrow(tranq = false) { return MDL_makeArrow(!!tranq); },

  // Extension: fraction of an action's duration at which the blow / release lands (for hit timing).
  actionImpact: Object.freeze({ swing: 0.45, chop: 0.5, stab: 0.45, shoot: 0.58 })
};
