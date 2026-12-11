// VALKRYM — 32-beasts.js (v6, CONTRACT §23.13 creature part + orchestrator amendment)
// The six v6 beasts: Urzeit-Elch, Säbelzahntiger, Schatten-Panther, Frost-Greif, Gepanzerter Eis-Keiler (species descriptors
// that run through the shared MDL_makeCreature machinery of 30-models.js, "form A") and the Nordischer Fels-Troll (own biped
// factory, "form B"), their saddles, the griffin breastplate and the six elemental dressings.
// Registered in the top-level table MDL_BEASTS (same module scope as 30-models.js; every MDL_ helper is available at call time).
// Pure factories: no scene / G access. Forward = +Z, up = +Y, feet at y = 0. Private helpers: BST_ prefix.

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Shared helpers
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BST_pr = [0, 0];                         // scratch: [y, r] of BST_prof

// Cross-section of a torso tube (flat [x, y, z, r, ...], z ascending) at z → BST_pr = [centre y, radius] (linear).
function BST_prof(T, z) {
  const n = (T.length / 4) | 0;
  if (z <= T[2]) { BST_pr[0] = T[1]; BST_pr[1] = T[3]; return BST_pr; }
  for (let i = 1; i < n; i++) {
    const z1 = T[i * 4 + 2];
    if (z <= z1) {
      const z0 = T[i * 4 - 2], f = z1 > z0 ? (z - z0) / (z1 - z0) : 0;
      BST_pr[0] = lerp(T[i * 4 - 3], T[i * 4 + 1], f); BST_pr[1] = lerp(T[i * 4 - 1], T[i * 4 + 3], f);
      return BST_pr;
    }
  }
  BST_pr[0] = T[n * 4 - 3]; BST_pr[1] = T[n * 4 - 1];
  return BST_pr;
}

// Point on the torso surface: angle a around the body axis (0 = top, + = left / +X), z, radial scale k, lateral scale sx.
function BST_surf(T, sx, a, z, k, out) {
  BST_prof(T, z);
  const r = BST_pr[1] * k;
  return out.set(Math.sin(a) * r * sx, BST_pr[0] + Math.cos(a) * r, z);
}

// Coat stripe hugging the torso: dorsal arc from angle a0 to a1 at z (width w, pointed ends, wavy).
function BST_stripe(b, T, sx, z, a0, a1, w, wob, ph) {
  b.sheet(10, 1, (u, v, out) => {
    const a = lerp(a0, a1, u), taper = Math.pow(Math.sin(u * Math.PI), 0.6);
    const zz = z + (v - 0.5) * w * (0.15 + 0.85 * taper) + Math.sin(a * 2.7 + ph) * wob;
    BST_surf(T, sx, a, zz, 1.035, out);
    out.y += 0.004;
  }, 1, 1);
}

// Plate lying on the torso surface at angle a / z: box w × t × d, shingled (tilted back by `back`).
function BST_plateOn(b, T, sx, a, z, w, t, d, back, k) {
  BST_surf(T, sx, a, z, k || 1.0, MDL_a);
  b.box(w, t, d, MDL_a.x, MDL_a.y, MDL_a.z, back, 0, -a * (sx < 1 ? 0.92 : 1));
}

// Two-segment leg pair (hip pivot on 'body', knee pivot below) with selectable feet and shadow flags.
// o = { hip:[x,y,z], knee:[y,z], footZ, r:[top,knee,ankle], mat, lowMat, foot:'hoof'|'paw'|'talon', footMat, haunch,
//       uv, key, shadowUp (default true), shadowLo (default false), feather (upper-leg feather tufts: material), dew (dew claws) }
function BST_legs(rig, name, o, front, out) {
  const x = o.hip[0], hy = o.hip[1], hz = o.hip[2], ky = o.knee[0], kz = o.knee[1], fz = o.footZ;
  const r0 = o.r[0], r1 = o.r[1], r2 = o.r[2], key = o.key || name;
  for (const side of [1, -1]) {
    const hn = name + (side > 0 ? 'L' : 'R'), kn = hn + 'k';
    const hip = rig.pivot(hn, 'body', side * x, hy, hz);
    const knee = rig.pivot(kn, hn, side * x, ky, kz);
    rig.part(hn, key + ':up', (b) => {
      b.uv(o.uv || 1).m(o.mat);
      b.limb(x, hy, hz, x, ky, kz, r0, r1, 7);
      if (o.haunch) b.sc(0.72, 1.2, 1.25).sph(o.haunch, x, hy - o.haunch * 0.2, hz, 0, 0, 0, 7, 5);
      b.sph(r1 * 1.08, x, ky, kz, 0, 0, 0, 6, 4);
      if (o.feather) {                                   // feathered "trousers" over the joint
        b.m(o.feather);
        for (let i = 0; i < 7; i++) {
          const a = (i / 6 - 0.5) * 2.6;
          b.sc(1, 1, 0.45).cone(r1 * 0.85, r0 * 1.5, x + Math.sin(a) * r1 * 1.1, ky + r0 * 0.75, kz + Math.cos(a) * r1 * 0.9, Math.PI - 0.12, a, 0, 4);
        }
      }
    }, o.shadowUp !== false);
    rig.part(kn, key + ':lo', (b) => {
      b.uv(o.uv || 1).m(o.lowMat || o.mat);
      if (o.foot === 'hoof') {
        const hh = r2 * 2.0;
        b.limb(x, ky, kz, x, hh, fz, r1 * 0.95, r2, 7);
        b.sph(r2 * 1.05, x, hh + r2 * 0.4, fz, 0, 0, 0, 6, 4);
        b.m(o.footMat);
        b.cyl(r2 * 1.1, r2 * 1.45, hh, x, hh / 2, fz + r2 * 0.25, 0, 0, 0, 7);
        b.box(r2 * 0.18, hh * 0.9, r2 * 1.2, x, hh * 0.45, fz + r2 * 1.1);           // the cleft of the hoof
        if (o.dew) for (const c of [-1, 1]) b.cone(r2 * 0.28, r2 * 0.8, x + c * r2 * 0.45, hh + r2 * 0.5, fz - r2 * 0.9, Math.PI + 0.5, 0, 0, 4);
      } else if (o.foot === 'talon') {
        const ay = r2 * 2.2;
        b.limb(x, ky, kz, x, ay, fz, r1 * 0.9, r2, 7);
        for (let i = 0; i < 4; i++) b.ring(r2 * (1.08 - i * 0.04), r2 * 0.18, x, lerp(ky - 0.05, ay + 0.04, i / 3), lerp(kz, fz, i / 3), 0, 0, 0, 7, 3);
        b.sph(r2 * 1.25, x, ay, fz, 0, 0, 0, 6, 4);
        const toes = [[-0.5, 1, 1.0], [0, 1, 1.15], [0.5, 1, 1.0], [0, -1, 0.7]];
        for (const tq of toes) {
          const dx = Math.sin(tq[0]) * tq[1], dz = Math.cos(tq[0]) * tq[1], L = r2 * 3.0 * tq[2];
          b.m(o.lowMat || o.mat).tube([x, ay - r2 * 0.6, fz, r2 * 0.45, x + dx * L * 0.55, r2 * 0.55, fz + dz * L * 0.55, r2 * 0.36, x + dx * L, r2 * 0.32, fz + dz * L, r2 * 0.28], 5, 1, true);
          b.m(o.footMat).tube([x + dx * L, r2 * 0.36, fz + dz * L, r2 * 0.24, x + dx * L * 1.22, r2 * 0.3, fz + dz * L * 1.22, r2 * 0.14, x + dx * L * 1.36, 0.01, fz + dz * L * 1.34, 0.004], 4, 2, true);
        }
      } else {                                           // paw (toes in the leg material)
        b.limb(x, ky, kz, x, r2 * 0.8, fz, r1 * 0.95, r2, 7);
        b.sc(1.18, 0.62, 1.5).sph(r2 * 1.3, x, r2 * 0.78, fz + r2 * 0.7, 0, 0, 0, 7, 4);
        b.m(o.footMat || o.lowMat || o.mat);
        for (let c = -1.5; c <= 1.5; c += 1) b.sc(1, 0.8, 1.2).sph(r2 * 0.36, x + c * r2 * 0.52, r2 * 0.32, fz + r2 * (1.72 - Math.abs(c) * 0.28), 0, 0, 0, 5, 4);
      }
    }, !!o.shadowLo);
    out.push({ hip, knee, front, side, x, len: hy, offW: 0, offR: 0 });
  }
}

// Mesh outside the 'cr:' namespace (saddles, armour) parented to a rig pivot, authored in MODEL space.
function BST_xpart(rig, pivot, key, build, shadow) {
  const a = rig.abs[pivot] || [0, 0, 0], par = rig.j[pivot] || rig.root;
  const mesh = MDL_mesh(key, build, !!shadow, a[0], a[1], a[2]);
  par.add(mesh);
  return mesh;
}

// Nordic riding saddle on an elliptical back (rx × ry around height cy), seat centred at z = sz, blanket z0..z1.
// o: { rx, ry, cy, z0, z1, sz, len, blanket, pelt (fur roll or null), spread, jag, girth: [z...], stirrup (drop below cy) }
function BST_saddle(b, o) {
  const top = o.cy + o.ry, L = o.len || 1;
  MDL_blanket(b, o.blanket, o.rx * 1.035, o.ry * 1.035, o.cy, o.z0, o.z1, o.spread || 1.2, o.jag || 0.04);
  b.m('leather');
  b.sc(1.25 * o.rx / 0.4, 0.3, 1.5 * L).sph(0.2, 0, top + 0.05, o.sz, 0, 0, 0, 8, 5);
  b.sc(1.1, 1, 0.55).sph(0.085, 0, top + 0.12, o.sz + 0.28 * L, 0, 0, 0, 6, 4);              // pommel
  b.sc(1.7, 1.05, 0.45).sph(0.1, 0, top + 0.13, o.sz - 0.29 * L, 0, 0, 0, 7, 4);            // cantle
  for (const s of [-1, 1]) {
    MDL_a.set(Math.sin(1.0) * o.rx * 1.06 * s, o.cy + Math.cos(1.0) * o.ry * 1.06, o.sz);
    b.box(0.022, 0.26, 0.34 * L, MDL_a.x, MDL_a.y - 0.04, MDL_a.z, 0, 0, s * 1.0);           // side flap
    b.beam(s * o.rx * 1.02, o.cy + o.ry * 0.35, o.sz + 0.06, s * (o.rx + 0.05), o.cy - o.stirrup, o.sz + 0.1, 0.035, 0.012);
  }
  if (o.pelt) {
    b.m(o.pelt);
    b.sc(1, 1, 1).cyl(0.075, 0.075, o.rx * 1.6, 0, top + 0.09, o.sz - 0.42 * L, 0, 0, MDL_HPI, 7);   // rolled fur behind the cantle
  }
  b.m('leatherDark');
  for (const z of o.girth) {
    BST_prof(o.T, z);
    b.sc(o.rx / o.ry, 1, 1).ring(BST_pr[1] * 1.045, 0.024, 0, BST_pr[0], z, MDL_HPI, 0, 0, 16, 4);
  }
  b.m('iron');
  for (const s of [-1, 1]) {
    b.ring(0.06, 0.012, s * (o.rx + 0.06), o.cy - o.stirrup - 0.04, o.sz + 0.1, 0, 0, MDL_HPI, 8, 4);
    b.box(0.04, 0.04, 0.02, s * o.rx * 0.98, o.cy + o.ry * 0.36, o.sz + 0.06);
  }
  b.m('bronze');
  b.sph(0.028, 0, top + 0.18, o.sz + 0.29 * L, 0, 0, 0, 5, 4);
  for (const s of [-1, 1]) b.sph(0.022, s * 0.11, top + 0.17, o.sz - 0.3 * L, 0, 0, 0, 5, 4);
}

// Leather collar (+ bronze ring) around a neck section (cats, griffin): centre (0, y, z), radii rx × ry, tilted by rx0.
function BST_collar(b, y, z, rx, ry, tilt) {
  b.m('leatherDark').sc(rx / ry, 1, 1).ring(ry, 0.03, 0, y, z, MDL_HPI + tilt, 0, 0, 14, 4);
  b.m('bronze');
  b.ring(0.04, 0.012, 0, y - ry - 0.02, z, 0, 0, 0, 8, 3);
  for (const s of [-1, 1]) b.sph(0.02, s * rx * 0.98, y, z, 0, 0, 0, 5, 4);
}

// Feather blade: root (x, y, z), direction (dy, dz) in the YZ plane (normalised here), length, width; camber bulges to s·X.
function BST_feather(b, s, x, y, z, dy, dz, len, w, camber) {
  const dl = Math.sqrt(dy * dy + dz * dz) || 1, uy = dy / dl, uz = dz / dl;
  b.sheet(1, 4, (u, v, out) => {
    const shape = v < 0.12 ? 0.55 + v * 3.6 : (1 - Math.pow((v - 0.12) / 0.88, 3) * 0.92);
    const across = (u - 0.5) * w * shape;
    out.set(x + s * (camber || 0.012) * Math.sin(v * Math.PI) + s * Math.abs(u - 0.5) * 0.02, y + uy * len * v - uz * across, z + uz * len * v + uy * across);
  }, 1, 1);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Elk (Urzeit-Elch): moose-like giant, palmate antlers, shaggy neck mane, long legs with hooves
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BST_ELK_T = [0, 1.62, -1.16, 0.1, 0, 1.64, -1.02, 0.36, 0, 1.6, -0.72, 0.44, 0, 1.56, -0.32, 0.45, 0, 1.6, 0.08, 0.47,
  0, 1.68, 0.44, 0.5, 0, 1.72, 0.7, 0.42, 0, 1.72, 0.88, 0.22];

// Palmate antler (side s): beam from the pedicel, a forward brow tine, and a cupped palm fan with tines on its rim.
function BST_elkAntler(b, s) {
  b.tube([s * 0.12, 2.12, 1.2, 0.07, s * 0.26, 2.2, 1.18, 0.066, s * 0.42, 2.3, 1.12, 0.06], 6, 2, true);
  b.sph(0.085, s * 0.14, 2.13, 1.2, 0, 0, 0, 6, 4);                                          // burr
  b.tube([s * 0.3, 2.24, 1.17, 0.04, s * 0.38, 2.3, 1.36, 0.032, s * 0.4, 2.4, 1.52, 0.012], 5, 2, true);   // brow tine
  b.limb(s * 0.38, 2.3, 1.36, s * 0.5, 2.34, 1.46, 0.022, 0.006, 4);
  // palm: fan around P0 spanned by the outward-up vector O and the forward-up vector F, cupped upwards / inwards
  const P0x = s * 0.4, P0y = 2.3, P0z = 1.1;
  const Ox = s * 0.55, Oy = 0.84, Fy = 0.22, Fz = 0.97;
  const Nx = -s * 0.8, Ny = 0.56, Nz = -0.12;
  const tines = 6;
  b.sheet(48, 2, (u, v, out) => {
    const phi = lerp(0.12, 2.5, u);
    const tu = u * tines, tine = Math.pow(Math.max(0, Math.cos((tu - Math.floor(tu) - 0.5) * Math.PI)), 3.2) * (u > 0.06 ? 1 : 0);
    const R = 0.4 + 0.16 * Math.sin(u * Math.PI) + 0.2 * tine * (0.55 + 0.45 * Math.sin(u * Math.PI));
    const rho = lerp(0.07, R, v), c = Math.cos(phi), sn = Math.sin(phi);
    const cup = 0.2 * rho * rho;
    out.set(P0x + rho * (sn * Ox) + cup * Nx, P0y + rho * (c * Fy + sn * Oy) + cup * Ny, P0z + rho * (c * Fz - sn * 0.25) + cup * Nz);
  }, 3, 1);
  // underside thickness rim (so the palm does not look paper-thin at the base)
  b.tube([P0x, P0y - 0.02, P0z, 0.05, P0x + s * 0.18, P0y + 0.06, P0z - 0.02, 0.035, P0x + s * 0.32, P0y + 0.13, P0z - 0.08, 0.02], 5, 2, true);
}

const BST_ELK = {
  id: 'elk', cy: 1.58, halfW: 0.4, hz: 1.05, seat: [0, 2.2, -0.14],
  strideW: 2.2, strideR: 5.2, swingW: 0.36, swingR: 0.74, liftW: 0.8, liftR: 1.35, bobW: 0.02, bobR: 0.1, pitchR: 0.06,
  neckRun: 0.22, neckLie: 0.5, neckLieY: 0.25, headLie: 0.2, look: 0.3, tailRate: 2.0, tailSway: 0.35, tailRun: -0.7, tailLie: 0.2,
  breath: 1.4, attack: 'butt', atkDur: 0.85, lunge: 0.5, eatNeck: 1.0, eatHead: 0.45, rear: 0.45,
  ride: [0.62, -1.0, 1.2, -0.3], leap: { crouch: 0.6, stretch: 0.7 },
  build(rig) {
    const M = BST_mats();
    const COAT = M.elkCoat, MANE = M.elkMane, LEG = M.elkLeg, BLACK = M.hoof, ANT = M.antler;
    const T = BST_ELK_T, J = { legs: [] };
    J.torso = rig.part('body', 'torso', (b) => {
      b.uv(0.9).m(COAT).sc(0.78, 1, 1).tube(T, 10, 2, true);
      b.sc(0.62, 0.55, 1.3).sph(0.32, 0, 1.98, 0.36, 0, 0, 0, 8, 5);                       // shoulder hump
      b.m(MANE);
      for (let i = 0; i < 12; i++) {                                                        // dorsal mane along the hump
        const z = 0.84 - i * 0.09, y = 2.16 - Math.abs(z - 0.38) * 0.3, s = i % 2 ? 1 : -1;
        b.sc(0.6, 1, 1).cone(0.06, 0.13, s * 0.03, y, z, -1.1, 0, s * 0.15, 4);
      }
      for (let i = 0; i < 9; i++) {                                                         // shaggy brisket
        const a = (i / 8 - 0.5) * 2.0;
        b.cone(0.07, 0.26, Math.sin(a) * 0.3, 1.22 + Math.abs(Math.sin(a)) * 0.16, 0.66 + Math.cos(a) * 0.14, Math.PI + 0.25, 0, -Math.sin(a) * 0.4, 4);
      }
      b.sc(0.7, 0.9, 1).sph(0.2, 0, 1.36, 0.72, 0, 0, 0, 7, 5);
    });
    J.neck = rig.pivot('neck', 'body', 0, 1.86, 0.8);
    rig.part('neck', 'neck', (b) => {
      b.uv(0.9).m(COAT).sc(0.82, 1, 1).tube([0, 1.76, 0.62, 0.4, 0, 1.88, 0.95, 0.31, 0, 1.94, 1.18, 0.25], 8, 2, true);
      b.m(MANE);
      for (let i = 0; i < 8; i++) {                                                         // neck mane ridge
        const f = i / 7, s = i % 2 ? 1 : -1;
        b.sc(0.6, 1, 1).cone(0.065, 0.16, s * 0.03, lerp(2.14, 2.12, f), lerp(0.7, 1.14, f), -1.15, 0, s * 0.12, 4);
      }
      b.sc(0.35, 1, 0.9).cone(0.1, 0.42, 0, 1.52, 1.12, Math.PI + 0.15, 0, 0, 5);           // the "bell" (dewlap)
      for (let i = 0; i < 6; i++) {
        const a = (i / 5 - 0.5) * 1.6;
        b.cone(0.06, 0.22, Math.sin(a) * 0.22, 1.6 + Math.abs(a) * 0.06, 0.95 + Math.cos(a) * 0.06, Math.PI + 0.3, 0, -Math.sin(a) * 0.5, 4);
      }
    });
    J.head = rig.pivot('head', 'neck', 0, 1.95, 1.24);
    rig.part('head', 'head', (b) => {
      b.uv(0.9).m(COAT);
      b.sc(0.95, 1, 1.1).sph(0.2, 0, 1.99, 1.27, 0, 0, 0, 8, 6);
      b.tube([0, 1.98, 1.3, 0.17, 0, 1.9, 1.5, 0.15, 0, 1.79, 1.7, 0.135, 0, 1.73, 1.8, 0.12], 8, 2, true);
      b.sc(1.05, 0.9, 1.15).sph(0.14, 0, 1.73, 1.8, 0, 0, 0, 7, 5);                         // drooping moose nose
      b.sc(0.9, 0.7, 1).sph(0.1, 0, 1.64, 1.72, 0, 0, 0, 6, 4);                              // upper lip overhang
      for (const s of [-1, 1]) b.sc(1, 1, 0.45).cone(0.07, 0.24, s * 0.2, 2.15, 1.2, -0.5, 0, -s * 1.15, 5);   // ears
      b.m(BLACK);
      for (const s of [-1, 1]) {
        b.sc(1, 1.4, 1).sph(0.024, s * 0.07, 1.74, 1.93, 0, 0, 0, 5, 4);                     // nostrils
        b.sph(0.026, s * 0.15, 2.04, 1.37, 0, 0, 0, 5, 4);                                   // eyes
      }
      b.m(ANT);
      for (const s of [-1, 1]) BST_elkAntler(b, s);
    });
    J.tail = rig.pivot('tail', 'body', 0, 1.72, -1.14);
    rig.part('tail', 'tail', (b) => {
      b.m(COAT).sc(1, 1, 0.7).limb(0, 1.72, -1.13, 0, 1.55, -1.22, 0.07, 0.035, 5);
    }, false);
    BST_legs(rig, 'fl', { hip: [0.24, 1.55, 0.58], knee: [0.86, 0.62], footZ: 0.6, r: [0.15, 0.075, 0.055], mat: COAT, lowMat: LEG,
      foot: 'hoof', footMat: BLACK, haunch: 0.24, uv: 0.9, dew: true }, true, J.legs);
    BST_legs(rig, 'hl', { hip: [0.24, 1.56, -0.84], knee: [0.86, -1.02], footZ: -0.9, r: [0.17, 0.075, 0.055], mat: COAT, lowMat: LEG,
      foot: 'hoof', footMat: BLACK, haunch: 0.3, uv: 0.9, dew: true }, false, J.legs);
    J.buildSaddle = (out) => {
      out.push(BST_xpart(rig, 'body', 'bst:elk:saddle', (b) => {
        BST_saddle(b, { T, rx: 0.36, ry: 0.465, cy: 1.57, z0: -0.52, z1: 0.24, sz: -0.16, len: 1.05, blanket: M.blanketGreen,
          pelt: M.pelt, spread: 1.15, jag: 0.05, girth: [0.12, -0.38], stirrup: 0.62 });
      }, false));
      out.push(BST_xpart(rig, 'head', 'bst:elk:bridle', (b) => {
        b.m('leatherDark');
        b.sc(1, 0.92, 1).ring(0.155, 0.016, 0, 1.78, 1.66, MDL_HPI + 0.55, 0, 0, 12, 4);    // noseband
        b.sc(1, 1, 1).ring(0.2, 0.016, 0, 2.0, 1.32, 0.3, 0, 0, 12, 4);                     // crown / throat strap
        for (const s of [-1, 1]) b.limb(s * 0.15, 1.8, 1.62, s * 0.19, 1.98, 1.34, 0.013, 0.013, 4);
        b.m('bronze');
        for (const s of [-1, 1]) b.ring(0.03, 0.009, s * 0.155, 1.79, 1.63, 0, 0, MDL_HPI, 6, 3);
      }, false));
    };
    return J;
  },
  elemClass(elem, part, m) {
    const M = BST_mats();
    if (elem === 'nature') {
      if (m === M.elkCoat || m === M.elkLeg) return 'coat';
      if (m === M.elkMane) return 'dark';
      if (m === M.antler) return 'tusk';
      if (m === M.hoof) return 'hoof';
      return null;
    }
    if (m === M.hoof) return elem === 'fire' ? 'hoof' : (elem === 'frost' ? 'claw' : (elem === 'thunder' ? 'skin' : null));
    if (m === M.antler) return elem === 'thunder' ? 'tusk' : (elem === 'frost' ? 'ice' : null);
    if (m === M.elkCoat || m === M.elkLeg) return elem === 'fire' ? 'body' : (elem === 'frost' ? 'fur' : (elem === 'thunder' ? 'fur' : 'body'));
    if (m === M.elkMane) return elem === 'fire' ? 'flame' : (elem === 'frost' ? 'muzzle' : (elem === 'thunder' ? 'furDark' : 'spine'));
    return null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Sabretooth (Säbelzahntiger): heavy forequarters, sloping back, striped tawny coat, sabre fangs, bobtail
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BST_SAB_T = [0, 0.84, -0.98, 0.08, 0, 0.86, -0.86, 0.26, 0, 0.84, -0.55, 0.3, 0, 0.84, -0.15, 0.31, 0, 0.9, 0.22, 0.355,
  0, 0.94, 0.47, 0.345, 0, 0.97, 0.66, 0.24];

const BST_SAB = {
  id: 'sabretooth', cy: 0.86, halfW: 0.3, hz: 0.8, seat: [0, 1.39, -0.14],
  strideW: 1.35, strideR: 3.2, swingW: 0.48, swingR: 0.92, liftW: 0.72, liftR: 1.25, bobW: 0.014, bobR: 0.08, pitchR: 0.09,
  neckRun: 0.3, neckLie: 0.3, neckLieY: 0.25, headLie: 0.12, look: 0.4, tailRate: 2.2, tailSway: 0.35, tailRun: -0.6, tailLie: 0.3,
  breath: 2.2, attack: 'bite', atkDur: 0.6, lunge: 0.62, eatNeck: 0.8, eatHead: 0.4, rear: 0.45,
  ride: [0.6, -1.15, 1.6, -0.36], leap: { crouch: 1, stretch: 1 },
  build(rig) {
    const M = BST_mats();
    const COAT = M.sabCoat, BELLY = M.sabBelly, STRIPE = M.sabStripe, BLACK = M.nose, FANG = M.fang, EYE = M.sabEye;
    const T = BST_SAB_T, J = { legs: [] };
    J.torso = rig.part('body', 'torso', (b) => {
      b.uv(1.1).m(COAT).sc(0.86, 1, 1).tube(T, 10, 2, true);
      b.sc(0.75, 0.6, 1.1).sph(0.26, 0, 1.12, 0.36, 0, 0, 0, 8, 5);                           // shoulder mass
      b.m(BELLY).sc(0.58, 1, 1).tube([0, 0.74, -0.6, 0.13, 0, 0.71, -0.25, 0.2, 0, 0.74, 0.18, 0.235, 0, 0.8, 0.5, 0.19], 8, 2, true);
      b.m(STRIPE);
      const Z = [-0.8, -0.66, -0.52, -0.37, -0.22, -0.07, 0.08, 0.24, 0.4];
      for (let i = 0; i < Z.length; i++) {
        const w = 0.05 + (i % 3) * 0.012, span = 1.1 + (i % 2) * 0.25;
        BST_stripe(b, T, 0.86, Z[i], -span, span, w, 0.025, i * 1.7);
      }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) BST_stripe(b, T, 0.86, -0.72 + i * 0.3, s * 1.3, s * 1.95, 0.045, 0.02, i);
    });
    J.neck = rig.pivot('neck', 'body', 0, 0.98, 0.6);
    rig.part('neck', 'neck', (b) => {
      b.uv(1.1).m(COAT).sc(0.9, 1, 1).tube([0, 0.92, 0.48, 0.3, 0, 1.0, 0.7, 0.245, 0, 1.04, 0.84, 0.205], 8, 2, true);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.sc(0.5, 1, 1).cone(0.06, 0.18, s * 0.2, 0.98 - i * 0.07, 0.78 - i * 0.03, 2.3, 0, s * 0.8, 4);   // cheek ruff
    });
    J.head = rig.pivot('head', 'neck', 0, 1.06, 0.86);
    rig.part('head', 'head', (b) => {
      b.uv(1.1).m(COAT);
      b.sc(1.0, 0.86, 1.05).sph(0.2, 0, 1.09, 0.93, 0, 0, 0, 9, 6);
      b.tube([0, 1.07, 1.0, 0.135, 0, 1.03, 1.12, 0.115, 0, 1.0, 1.19, 0.092], 7, 1, true);
      b.sc(1.2, 0.6, 1).sph(0.07, 0, 1.17, 1.04, 0, 0, 0, 6, 4);                              // brow
      for (const s of [-1, 1]) b.sc(1, 1, 0.55).sph(0.065, s * 0.14, 1.24, 0.86, 0, 0, 0, 6, 4);   // round ears
      b.m(BELLY);
      for (const s of [-1, 1]) b.sph(0.068, s * 0.055, 0.985, 1.15, 0, 0, 0, 6, 4);           // whisker pads
      b.sc(1.1, 0.6, 1.0).sph(0.12, 0, 0.96, 0.96, 0, 0, 0, 6, 4);                           // throat
      b.m(STRIPE);
      for (let i = 0; i < 3; i++) b.box(0.012, 0.03, 0.1, (i - 1) * 0.05, 1.27 - Math.abs(i - 1) * 0.02, 0.94, 0.5, 0, 0);
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) b.box(0.012, 0.025, 0.11, s * 0.17, 1.08 - i * 0.05, 0.94, 0, s * 0.5, 0);
      b.m(BLACK).sc(1.35, 0.8, 0.8).sph(0.036, 0, 1.03, 1.215, 0, 0, 0, 6, 4);
      b.m(EYE);
      for (const s of [-1, 1]) b.sc(1, 0.75, 1).sph(0.026, s * 0.095, 1.12, 1.06, 0, 0, 0, 6, 4);
      b.m(FANG);
      for (const s of [-1, 1]) {
        b.tube([s * 0.055, 0.98, 1.12, 0.024, s * 0.062, 0.88, 1.135, 0.02, s * 0.06, 0.78, 1.11, 0.014, s * 0.05, 0.71, 1.07, 0.004], 6, 2, true);
        b.cone(0.009, 0.035, s * 0.028, 0.965, 1.16, Math.PI, 0, 0, 4);
      }
    });
    J.jaw = rig.pivot('jaw', 'head', 0, 0.98, 0.98);
    rig.part('jaw', 'jaw', (b) => {
      b.m(BELLY).taper(0.13, 0.05, 0.075, 0.03, 0.2, 0, 0.94, 1.07, MDL_HPI, 0, 0);
      b.sc(1, 0.7, 1).sph(0.06, 0, 0.93, 1.12, 0, 0, 0, 6, 4);
      b.m(FANG);
      for (const s of [-1, 1]) b.cone(0.011, 0.045, s * 0.035, 0.975, 1.14, 0, 0, 0, 4);
    }, false);
    J.tail = rig.pivot('tail', 'body', 0, 0.94, -0.94);
    rig.part('tail', 'tail', (b) => {
      b.uv(1.1).m(COAT).tube([0, 0.94, -0.93, 0.055, 0, 0.86, -1.07, 0.05, 0, 0.77, -1.18, 0.04], 6, 2, true);
      b.m(STRIPE);
      b.ring(0.05, 0.012, 0, 0.88, -1.04, 0.95, 0, 0, 8, 3);
      b.sc(1, 1.3, 1).sph(0.042, 0, 0.75, -1.2, 0, 0, 0, 5, 4);
    }, false);
    BST_legs(rig, 'fl', { hip: [0.2, 0.84, 0.47], knee: [0.43, 0.5], footZ: 0.5, r: [0.14, 0.088, 0.072], mat: COAT, foot: 'paw',
      haunch: 0.18, uv: 1.1 }, true, J.legs);
    BST_legs(rig, 'hl', { hip: [0.19, 0.84, -0.7], knee: [0.46, -0.86], footZ: -0.74, r: [0.16, 0.08, 0.066], mat: COAT, foot: 'paw',
      haunch: 0.21, uv: 1.1 }, false, J.legs);
    J.buildSaddle = (out) => {
      out.push(BST_xpart(rig, 'body', 'bst:sabretooth:saddle', (b) => {
        BST_saddle(b, { T, rx: 0.27, ry: 0.31, cy: 0.845, z0: -0.48, z1: 0.18, sz: -0.16, len: 0.9, blanket: M.blanketFur,
          pelt: null, spread: 1.15, jag: 0.06, girth: [0.06, -0.38], stirrup: 0.42 });
        b.m('bronze');                                                                      // bronze bosses on the blanket
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.sph(0.024, s * 0.3, 0.76, -0.38 + i * 0.22, 0, 0, 0, 5, 4);
      }, false));
      out.push(BST_xpart(rig, 'neck', 'bst:sabretooth:collar', (b) => BST_collar(b, 0.98, 0.74, 0.235, 0.26, -0.45), false));
    };
    return J;
  },
  elemClass(elem, part, m) {
    const M = BST_mats();
    if (elem !== 'fire') return undefined;
    if (m === M.sabCoat) return 'body';
    if (m === M.sabBelly) return 'char';
    if (m === M.sabStripe) return 'flame';
    if (m === M.fang) return 'hoof';                    // glowing fangs
    if (m === M.sabEye) return 'eye';
    if (m === M.nose) return 'char';
    return null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Panther (Schatten-Panther): sleek black cat, long two-segment tail, green-gold eyeshine
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BST_PAN_T = [0, 0.7, -0.8, 0.06, 0, 0.7, -0.68, 0.2, 0, 0.68, -0.42, 0.225, 0, 0.66, -0.08, 0.215, 0, 0.7, 0.24, 0.245,
  0, 0.74, 0.44, 0.235, 0, 0.77, 0.6, 0.16];

const BST_PAN = {
  id: 'panther', cy: 0.68, halfW: 0.22, hz: 0.7, seat: [0, 1.1, -0.1],
  strideW: 1.3, strideR: 3.3, swingW: 0.5, swingR: 1.0, liftW: 0.72, liftR: 1.3, bobW: 0.01, bobR: 0.07, pitchR: 0.11,
  neckRun: 0.32, neckLie: 0.3, neckLieY: 0.25, headLie: 0.1, look: 0.45, tailRate: 1.4, tailSway: 0.4, tailRun: -0.35, tailLie: 0.3,
  breath: 2.4, attack: 'bite', atkDur: 0.5, lunge: 0.66, eatNeck: 0.75, eatHead: 0.4, rear: 0.45,
  ride: [0.5, -1.25, 1.95, -0.36], leap: { crouch: 1.1, stretch: 1.15 },
  build(rig) {
    const M = BST_mats();
    const COAT = M.panCoat, ROS = M.panRos, BLACK = M.nose, EYE = M.panEye, FANG = M.fang;
    const T = BST_PAN_T, J = { legs: [] };
    J.torso = rig.part('body', 'torso', (b) => {
      b.uv(1.3).m(COAT).sc(0.78, 1, 1).tube(T, 10, 2, true);
      b.sc(0.7, 0.6, 1.1).sph(0.17, 0, 0.9, 0.4, 0, 0, 0, 7, 5);
      b.sc(0.6, 1, 1).tube([0, 0.56, -0.5, 0.1, 0, 0.53, -0.15, 0.15, 0, 0.58, 0.3, 0.17], 7, 2, true);   // tucked belly line
      b.m(ROS);                                                                             // faint rosettes (visible in light)
      for (let i = 0; i < 26; i++) {
        const z = -0.62 + MDL_rnd(i * 3 + 1) * 1.1, a = (MDL_rnd(i * 3 + 2) - 0.5) * 3.4;
        if (Math.abs(a) < 0.25) continue;
        BST_surf(T, 0.78, a, z, 1.01, MDL_a);
        b.sc(0.35, 1, 1).ring(0.03 + MDL_rnd(i) * 0.012, 0.007, MDL_a.x, MDL_a.y, MDL_a.z, 0, 0, MDL_HPI - a * 0.9, 7, 3);
      }
    });
    J.neck = rig.pivot('neck', 'body', 0, 0.8, 0.52);
    rig.part('neck', 'neck', (b) => {
      b.uv(1.3).m(COAT).sc(0.88, 1, 1).tube([0, 0.76, 0.44, 0.2, 0, 0.84, 0.66, 0.155, 0, 0.885, 0.78, 0.125], 8, 2, true);
    });
    J.head = rig.pivot('head', 'neck', 0, 0.9, 0.8);
    rig.part('head', 'head', (b) => {
      b.uv(1.3).m(COAT);
      b.sc(1.0, 0.84, 1.08).sph(0.13, 0, 0.925, 0.86, 0, 0, 0, 9, 6);
      b.tube([0, 0.91, 0.92, 0.085, 0, 0.885, 1.0, 0.068, 0, 0.87, 1.04, 0.055], 7, 1, true);
      for (const s of [-1, 1]) {
        b.sph(0.042, s * 0.035, 0.86, 1.015, 0, 0, 0, 6, 4);                                 // whisker pads
        b.sc(1, 1, 0.42).cone(0.045, 0.085, s * 0.082, 1.04, 0.83, -0.25, 0, -s * 0.35, 4); // ears
      }
      b.sc(1.1, 0.55, 1).sph(0.05, 0, 0.99, 0.94, 0, 0, 0, 6, 4);
      b.m(BLACK).sc(1.3, 0.8, 0.8).sph(0.022, 0, 0.9, 1.06, 0, 0, 0, 5, 4);
      b.m(EYE);
      for (const s of [-1, 1]) b.sc(1, 0.7, 1).sph(0.019, s * 0.058, 0.955, 0.965, 0, 0, 0, 6, 4);
      b.m(FANG);
      for (const s of [-1, 1]) b.cone(0.008, 0.04, s * 0.022, 0.83, 1.03, Math.PI, 0, 0, 4);
    });
    J.jaw = rig.pivot('jaw', 'head', 0, 0.85, 0.9);
    rig.part('jaw', 'jaw', (b) => {
      b.m(COAT).taper(0.08, 0.03, 0.05, 0.02, 0.15, 0, 0.83, 0.97, MDL_HPI, 0, 0);
      b.m(FANG);
      for (const s of [-1, 1]) b.cone(0.007, 0.03, s * 0.02, 0.85, 1.03, 0, 0, 0, 4);
    }, false);
    J.tail = rig.pivot('tail', 'body', 0, 0.74, -0.78);
    rig.part('tail', 'tail', (b) => {
      b.uv(1.3).m(COAT).tube([0, 0.74, -0.76, 0.05, 0, 0.62, -0.96, 0.044, 0, 0.47, -1.18, 0.04], 6, 2, true);
    });
    J.tail2 = rig.pivot('tail2', 'tail', 0, 0.47, -1.18);
    rig.part('tail2', 'tail2', (b) => {
      b.uv(1.3).m(COAT).tube([0, 0.47, -1.18, 0.04, 0, 0.39, -1.42, 0.036, 0, 0.4, -1.64, 0.032, 0, 0.5, -1.78, 0.022, 0, 0.6, -1.8, 0.012], 6, 2, true);
    }, false);
    BST_legs(rig, 'fl', { hip: [0.13, 0.62, 0.4], knee: [0.33, 0.42], footZ: 0.42, r: [0.085, 0.05, 0.045], mat: COAT, foot: 'paw',
      haunch: 0.11, uv: 1.3 }, true, J.legs);
    BST_legs(rig, 'hl', { hip: [0.13, 0.64, -0.58], knee: [0.33, -0.72], footZ: -0.62, r: [0.1, 0.05, 0.042], mat: COAT, foot: 'paw',
      haunch: 0.14, uv: 1.3 }, false, J.legs);
    J.buildSaddle = (out) => {
      out.push(BST_xpart(rig, 'body', 'bst:panther:saddle', (b) => {
        BST_saddle(b, { T, rx: 0.19, ry: 0.225, cy: 0.67, z0: -0.4, z1: 0.14, sz: -0.12, len: 0.78, blanket: M.blanketDark,
          pelt: null, spread: 1.2, jag: 0.035, girth: [0.06, -0.32], stirrup: 0.36 });
      }, false));
      out.push(BST_xpart(rig, 'neck', 'bst:panther:collar', (b) => BST_collar(b, 0.8, 0.66, 0.15, 0.17, -0.45), false));
    };
    return J;
  },
  elemClass(elem, part, m) {
    const M = BST_mats();
    if (elem !== 'shadow') return undefined;
    if (m === M.panCoat) return part === 'tail2' || part === 'neck' ? 'spine' : 'body';
    if (m === M.panRos) return 'spine';
    if (m === M.panEye) return 'eye';
    return null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Griffin (Frost-Greif): eagle head + feathered fore-quarters with talons, lion hind body, two-segment wings
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BST_GRF_T = [0, 1.12, -1.15, 0.1, 0, 1.14, -1.0, 0.33, 0, 1.1, -0.65, 0.37, 0, 1.08, -0.25, 0.37, 0, 1.15, 0.15, 0.41,
  0, 1.25, 0.45, 0.41, 0, 1.35, 0.65, 0.3];

// Wing segment (folded pose: long axis back along -Z, feathers hanging down the flank). seg 'in' = arm with secondaries,
// 'out' = hand with primaries. Coverts on both faces (outside visible when folded, inside = top when spread).
function BST_wing(b, s, seg, FE, FE2) {
  if (seg === 'in') {
    const S = [0.3, 1.62, 0.42], W = [0.38, 1.66, -0.5];
    b.m(FE);
    b.tube([s * S[0], S[1], S[2], 0.085, s * 0.36, 1.7, 0.05, 0.075, s * W[0], W[1], W[2], 0.05], 6, 2, true);
    b.sc(0.6, 0.8, 1.3).sph(0.13, s * 0.33, 1.6, 0.22, 0, 0, 0, 6, 4);                        // scapular bulge
    for (let i = 0; i < 9; i++) {                                                           // secondaries
      const u = i / 8, z = lerp(0.3, -0.5, u), y = lerp(1.62, 1.64, u);
      b.m(i % 2 ? FE : FE2);
      BST_feather(b, s, s * (0.355 + u * 0.02), y - 0.03, z, -0.93, -0.36 - u * 0.1, 0.62 + 0.08 * Math.sin(u * Math.PI), 0.2, 0.014);
    }
    b.m(FE);
    for (const f of [1, -1]) {                                                              // two covert rows, both faces
      for (let i = 0; i < 8; i++) {
        const u = i / 7, z = lerp(0.36, -0.46, u);
        BST_feather(b, s, s * (0.36 + u * 0.02 + f * 0.03), 1.64, z, -0.95, -0.3, 0.3, 0.17, 0.01);
        BST_feather(b, s, s * (0.36 + u * 0.02 + f * 0.022), 1.52, z - 0.03, -0.95, -0.33, 0.36, 0.18, 0.01);
      }
    }
  } else {
    const W = [0.38, 1.66, -0.5], H = [0.37, 1.6, -1.06];
    b.m(FE);
    b.tube([s * W[0], W[1], W[2], 0.05, s * 0.375, 1.64, -0.8, 0.04, s * H[0], H[1], H[2], 0.025], 5, 2, true);
    for (let i = 0; i < 7; i++) {                                                           // primaries fanning back
      const u = i / 6, z = lerp(-0.52, -1.04, u), y = lerp(1.65, 1.6, u);
      const dy = lerp(-0.82, -0.2, u), dz = lerp(-0.57, -0.98, u);
      b.m(FE2);
      BST_feather(b, s, s * (0.375 - u * 0.01), y - 0.02, z, dy, dz, lerp(0.7, 0.98, Math.sin(u * 2.1) * 0.9 + 0.1), 0.15, 0.016);
    }
    b.m(FE);
    for (const f of [1, -1]) {
      for (let i = 0; i < 6; i++) {
        const u = i / 5, z = lerp(-0.5, -1.02, u);
        BST_feather(b, s, s * (0.375 + f * 0.03), lerp(1.64, 1.59, u), z, lerp(-0.85, -0.35, u), lerp(-0.5, -0.9, u), 0.32, 0.15, 0.01);
      }
    }
  }
}

const BST_GRF = {
  id: 'griffin', cy: 1.12, halfW: 0.36, hz: 1.0, seat: [0, 1.7, -0.24],
  strideW: 1.9, strideR: 4.2, swingW: 0.42, swingR: 0.86, liftW: 0.75, liftR: 1.3, bobW: 0.016, bobR: 0.09, pitchR: 0.08,
  neckRun: 0.28, neckLie: 0.45, neckLieY: 0.3, headLie: 0.15, look: 0.5, tailRate: 1.3, tailSway: 0.35, tailRun: -0.5, tailLie: 0.3,
  breath: 1.6, attack: 'bite', atkDur: 0.75, lunge: 0.55, eatNeck: 1.0, eatHead: 0.5, rear: 0.6,
  ride: [0.62, -1.0, 1.2, -0.3], wings: true, leap: { crouch: 0.8, stretch: 0.9 },
  build(rig) {
    const M = BST_mats();
    const COAT = M.grfCoat, FE = M.feather, FE2 = M.feather2, BEAK = M.beak, SCALE = M.scale, BLACK = M.talon, EYE = M.grfEye;
    const T = BST_GRF_T, J = { legs: [] };
    J.torso = rig.part('body', 'torso', (b) => {
      b.uv(1.0).m(COAT).sc(0.82, 1, 1).tube(T, 10, 2, true);
      b.m(FE).sc(0.86, 1, 1).tube([0, 1.12, -0.12, 0.33, 0, 1.17, 0.18, 0.43, 0, 1.27, 0.46, 0.435, 0, 1.38, 0.68, 0.32], 9, 2, true);
      for (let r = 0; r < 3; r++) {                                                         // feather scales over chest and shoulders
        for (let i = 0; i < 11; i++) {
          const a = (i / 10 - 0.5) * 3.6, z = 0.02 + r * 0.2 + (i % 2) * 0.06;
          BST_surf(T, 0.86, a, z, 1.06 + r * 0.02, MDL_a);
          b.sc(1, 0.28, 1).cone(0.1, 0.24, MDL_a.x, MDL_a.y, MDL_a.z, -MDL_HPI - 0.35, 0, -a * 0.85, 4);
        }
      }
      for (let i = 0; i < 12; i++) {                                                        // jagged feather edge over the loins
        const a = (i / 11 - 0.5) * 4.0;
        BST_surf(T, 0.86, a, -0.14, 1.08, MDL_a);
        b.sc(1, 0.3, 1).cone(0.075, 0.2, MDL_a.x, MDL_a.y, MDL_a.z, -MDL_HPI - 0.3, 0, -a * 0.85, 4);
      }
    });
    J.neck = rig.pivot('neck', 'body', 0, 1.5, 0.7);
    rig.part('neck', 'neck', (b) => {
      b.uv(1.0).m(FE).sc(0.85, 1, 1).tube([0, 1.4, 0.58, 0.32, 0, 1.66, 0.82, 0.24, 0, 1.92, 0.96, 0.19], 8, 2, true);
      for (let r = 0; r < 4; r++) {                                                         // hackles
        for (let i = 0; i < 7; i++) {
          const a = (i / 6 - 0.5) * 3.4, f = r / 3;
          const y = lerp(1.5, 1.86, f), z = lerp(0.68, 0.95, f), rr = lerp(0.3, 0.2, f);
          b.sc(1, 0.3, 1).cone(0.075, 0.22, Math.sin(a) * rr * 0.85, y + Math.cos(a) * rr * 0.4, z + Math.cos(a) * rr * 0.6 - 0.05, -MDL_HPI - 0.9, 0, -a * 0.8, 4);
        }
      }
    }, false);
    J.head = rig.pivot('head', 'neck', 0, 1.98, 1.0);
    rig.part('head', 'head', (b) => {
      b.uv(1.0).m(FE);
      b.sc(0.82, 0.86, 1.18).sph(0.2, 0, 2.03, 1.06, 0, 0, 0, 9, 6);
      b.sc(1, 0.8, 1).sph(0.14, 0, 1.95, 1.17, 0, 0, 0, 7, 5);                               // cheeks
      b.m(FE2);
      for (const s of [-1, 1]) {
        b.sc(0.9, 0.4, 1.6).sph(0.06, s * 0.1, 2.14, 1.14, 0.25, s * 0.15, 0, 6, 4);        // brow ridges
        b.sc(0.35, 1, 1).cone(0.05, 0.26, s * 0.1, 2.16, 0.9, -1.95, 0, s * 0.25, 4);       // ear tufts
      }
      for (let i = 0; i < 3; i++) b.sc(0.35, 1, 1).cone(0.045, 0.22 - i * 0.04, (i - 1) * 0.07, 2.12, 0.86, -2.15, 0, 0, 4);
      b.m(BEAK);
      b.tube([0, 2.0, 1.2, 0.08, 0, 1.98, 1.3, 0.066, 0, 1.94, 1.38, 0.046, 0, 1.87, 1.42, 0.024, 0, 1.82, 1.4, 0.006], 7, 2, true);
      b.taper(0.1, 0.06, 0.06, 0.03, 0.16, 0, 1.9, 1.29, MDL_HPI + 0.25, 0, 0);              // lower mandible
      b.sc(1.1, 0.7, 1).sph(0.07, 0, 2.03, 1.21, 0, 0, 0, 6, 4);                             // cere
      b.m(EYE);
      for (const s of [-1, 1]) b.sph(0.032, s * 0.115, 2.07, 1.15, 0, 0, 0, 6, 4);
      b.m(BLACK);
      for (const s of [-1, 1]) b.sph(0.016, s * 0.138, 2.072, 1.16, 0, 0, 0, 5, 4);         // pupils
    });
    J.tail = rig.pivot('tail', 'body', 0, 1.2, -1.12);
    rig.part('tail', 'tail', (b) => { b.uv(1.0).m(COAT).tube([0, 1.2, -1.1, 0.048, 0, 0.98, -1.33, 0.042, 0, 0.72, -1.48, 0.036], 6, 2, true); }, false);
    J.tail2 = rig.pivot('tail2', 'tail', 0, 0.72, -1.48);
    rig.part('tail2', 'tail2', (b) => {
      b.uv(1.0).m(COAT).tube([0, 0.72, -1.48, 0.036, 0, 0.56, -1.7, 0.03, 0, 0.6, -1.88, 0.026], 6, 2, true);
      b.m(FE2);
      for (let i = 0; i < 6; i++) b.sc(0.4, 1, 1).cone(0.06, 0.3, Math.sin(i) * 0.03, 0.62 + Math.cos(i * 1.3) * 0.03, -1.88, -MDL_HPI - 0.3 + (i - 2.5) * 0.18, 0, (i - 2.5) * 0.25, 4);
    }, false);
    // feathered fore-legs with talons, lion hind-legs
    BST_legs(rig, 'fl', { hip: [0.25, 1.16, 0.5], knee: [0.6, 0.56], footZ: 0.62, r: [0.16, 0.068, 0.052], mat: FE, lowMat: SCALE,
      foot: 'talon', footMat: BLACK, haunch: 0.2, feather: FE, key: 'fl' }, true, J.legs);
    BST_legs(rig, 'hl', { hip: [0.24, 1.12, -0.82], knee: [0.58, -0.98], footZ: -0.84, r: [0.19, 0.085, 0.07], mat: COAT, foot: 'paw',
      haunch: 0.26 }, false, J.legs);
    // wings: base pivot (raise / mantle) → spread pivot (YXZ: unfold) → hand pivot (sweep)
    J.wings = { base: [], spread: [], hand: [] };
    for (const s of [1, -1]) {
      const n = s > 0 ? 'L' : 'R';
      const base = rig.pivot('wing' + n, 'body', s * 0.3, 1.62, 0.42);
      const spread = rig.pivot('wing' + n + 's', 'wing' + n, s * 0.3, 1.62, 0.42, 'YXZ');
      const hand = rig.pivot('wing' + n + 'o', 'wing' + n + 's', s * 0.38, 1.66, -0.5, 'YXZ');
      rig.part('wing' + n + 's', 'wingIn' + n, (b) => BST_wing(b, s, 'in', FE, FE2), true);
      rig.part('wing' + n + 'o', 'wingOut' + n, (b) => BST_wing(b, s, 'out', FE, FE2), false);
      J.wings.base.push(base); J.wings.spread.push(spread); J.wings.hand.push(hand);
    }
    J.buildSaddle = (out) => {
      out.push(BST_xpart(rig, 'body', 'bst:griffin:saddle', (b) => {
        BST_saddle(b, { T, rx: 0.31, ry: 0.375, cy: 1.08, z0: -0.66, z1: 0.06, sz: -0.26, len: 1.0, blanket: M.blanketBlue,
          pelt: M.pelt, spread: 1.1, jag: 0.05, girth: [0.0, -0.52], stirrup: 0.5 });
        b.m('leatherDark');                                                                 // flight harness: chest strap + crupper
        b.sc(0.86, 1, 1).ring(0.47, 0.026, 0, 1.25, 0.42, MDL_HPI - 0.55, 0, 0, 16, 4);
        b.limb(0, 1.5, -0.6, 0, 1.4, -1.0, 0.02, 0.02, 4);
        b.m('iron');
        for (const s of [-1, 1]) b.ring(0.045, 0.01, s * 0.22, 1.5, -0.12, 0, 0, MDL_HPI, 8, 3);   // grab handles
      }, false));
      out.push(BST_xpart(rig, 'neck', 'bst:griffin:collar', (b) => BST_collar(b, 1.62, 0.84, 0.21, 0.235, -0.75), false));
    };
    J.buildArmor = (out, id) => {
      if (id !== 'griffin_armor') return;
      const STEEL = BST_gearMat('steel', 0xcfd6e0, 1.25), SILVER = BST_gearMat('silver', 0xeef2f8, 1.45);
      out.push(BST_xpart(rig, 'body', 'bst:griffin:armor', (b) => {
        // curved breastplate wrapping the chest front; axis leans back along the chest line (rx -0.3)
        const ax = -0.3, cy = Math.cos(ax), sz = Math.sin(ax), C = [0, 1.16, 0.52], H = 0.56;
        b.m(STEEL);
        b.sc(0.74, 1, 1).arc(0.46, 0.5, H, -1.25, 2.5, C[0], C[1], C[2], ax, 0, 0, 10, true);
        for (const s of [-1, 1]) {
          BST_surf(T, 0.86, s * 1.25, 0.3, 1.1, MDL_a);
          b.arc(0.2, 0.22, 0.36, -0.8, 1.6, MDL_a.x, MDL_a.y, MDL_a.z, MDL_HPI, s * 0.3, -s * 1.25, 6, true);   // shoulder guards
        }
        b.m(SILVER);
        for (const e of [-1, 1]) {                                                          // rolled top and bottom rims
          const r = e > 0 ? 0.47 : 0.51;
          b.sc(0.74, 1, 1).arc(r, r, 0.04, -1.25, 2.5, 0, C[1] + e * cy * H * 0.5, C[2] + e * sz * H * 0.5, ax, 0, 0, 10, false);
        }
        const nY = -sz, nZ = cy;                                                            // front normal of the plate
        b.box(0.06, H * 0.9, 0.03, 0, C[1] + nY * 0.49, C[2] + nZ * 0.49, ax, 0, 0);            // centre keel
        for (let i = -2; i <= 2; i++) {                                                     // studs along the lower rim
          const a = i * 0.42, r = 0.5;
          b.sph(0.028, Math.sin(a) * r * 0.74, C[1] - cy * H * 0.42 + nY * Math.cos(a) * r, C[2] - sz * H * 0.42 + nZ * Math.cos(a) * r, 0, 0, 0, 5, 4);
        }
        b.m('leatherDark');
        for (const s of [-1, 1]) b.beam(s * 0.38, 1.4, 0.5, s * 0.36, 0.98, 0.2, 0.05, 0.012);
      }, false));
      out.push(BST_xpart(rig, 'neck', 'bst:griffin:gorget', (b) => {
        // overlapping lames on the throat, aligned with the neck axis (~0.75 rad forward)
        b.m(STEEL);
        for (let i = 0; i < 3; i++) b.sc(0.86, 1, 1).arc(0.35 - i * 0.03, 0.37 - i * 0.03, 0.13, -1.35, 2.7, 0, 1.5 + i * 0.1, 0.66 + i * 0.093, 0.75, 0, 0, 8, true);
        b.m(SILVER);
        b.sc(0.86, 1, 1).arc(0.375, 0.375, 0.03, -1.35, 2.7, 0, 1.455, 0.618, 0.75, 0, 0, 8, false);
      }, false));
    };
    return J;
  },
  // wings: fold / spread (glide), mantling on attack, half-open when running or airborne, droop when lying
  animate(J, t, dt, o) {
    const W = J && J.wings;
    if (!W) return;
    const up = o.up === undefined ? 1 : o.up, move = o.move || 0, runW = o.runW || 0;
    const air = o.air > 0 ? (o.air < 1 ? o.air : 1) : 0, glide = o.glide > 0 ? (o.glide < 1 ? o.glide : 1) : 0;
    const u = o.actU || 0;
    let flare = 0;
    if (o.act === 'attack') flare = MDL_win(u, 0, 0.22, 0.6, 1);
    else if (o.act === 'hurt') flare = 0.45 * MDL_win(u, 0, 0.12, 0.3, 1);
    else if (o.act === 'leap' || o.act === 'glide') flare = 0.5 * MDL_win(u, 0, 0.2, 0.7, 1);
    const tt = t || 0;
    const open = Math.max(glide, air * 0.55, flare * 0.55, runW * move * 0.18) * up;
    const breathe = Math.sin(tt * 1.6) * 0.015;
    // glide: soaring sway; in the air before the glide: slow beats
    const beat = air > 0 && glide < 0.5 ? Math.sin(tt * 6.5) * 0.35 * air * (1 - glide) : 0;
    const soar = glide * (0.12 + 0.06 * Math.sin(tt * 1.1));
    const raise = flare * 0.75 + soar + beat;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      W.base[i].rotation.set(0, 0, s * (raise + breathe + 0.04 * up) - (o.lie || 0) * s * 0.35);
      W.spread[i].rotation.set(0, -s * MDL_HPI * open, -s * MDL_HPI * open);
      W.hand[i].rotation.set(0, s * (0.12 * open - 0.08 * glide + 0.1 * flare), 0);
    }
  },
  elemClass(elem, part, m) {
    const M = BST_mats();
    if (elem !== 'thunder') return undefined;
    if (m === M.grfCoat) return 'fur';
    if (m === M.feather) return 'fur';
    if (m === M.feather2) return 'furDark';
    if (m === M.beak || m === M.talon) return 'tusk';
    if (m === M.scale) return 'skin';
    if (m === M.grfEye) return 'eye';
    return null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Iceboar (Gepanzerter Eis-Keiler): huge boar with ice shards and horn plates on its back, big tusks
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BST_ICB_T = [0, 0.88, -1.0, 0.12, 0, 0.89, -0.8, 0.42, 0, 0.86, -0.34, 0.48, 0, 0.89, 0.1, 0.5, 0, 0.95, 0.42, 0.5,
  0, 0.96, 0.7, 0.38];

const BST_ICB = {
  id: 'iceboar', cy: 0.88, halfW: 0.42, hz: 0.75, seat: [0, 1.56, -0.16],
  strideW: 1.25, strideR: 2.8, swingW: 0.42, swingR: 0.78, liftW: 0.68, liftR: 1.1, bobW: 0.014, bobR: 0.06, pitchR: 0.06,
  neckRun: 0.12, neckLie: 0.15, neckLieY: 0.2, headLie: 0.1, look: 0.22, tailRate: 4.5, tailSway: 0.5, tailRun: -1.0, tailLie: 0.3,
  breath: 2.0, attack: 'gore', atkDur: 0.65, lunge: 0.55, eatNeck: 0.38, eatHead: 0.3, rear: 0.35,
  ride: [0.7, -1.05, 1.3, -0.4], leap: { crouch: 0.6, stretch: 0.6 },
  build(rig) {
    const M = BST_mats();
    const COAT = M.icbCoat, LOW = M.icbLow, MANE = M.icbMane, ICE = M.ice, HORN = M.horn, BLACK = M.hoof, TUSK = M.tusk;
    const T = BST_ICB_T, J = { legs: [] };
    J.torso = rig.part('body', 'torso', (b) => {
      b.uv(0.9).m(COAT).sc(0.86, 1, 1).tube(T, 10, 2, true);
      b.sc(0.8, 0.6, 1.0).sph(0.36, 0, 1.2, 0.42, 0, 0, 0, 8, 5);                             // shoulder hump
      b.m(MANE);
      for (let i = 0; i < 9; i++) {                                                         // bristle crest between the shards
        const z = 0.78 - i * 0.2, y = BST_prof(T, z)[0] + BST_pr[1] + (z > 0.2 ? 0.12 : 0.02);
        b.sc(0.45, 1, 1).cone(0.07, 0.22, 0, y, z, -0.6, 0, 0, 4);
      }
      b.m(HORN);                                                                            // shingled horn plates on the flanks
      for (const s of [-1, 1]) {                                                            // (fix: smaller, staggered scales with gaps —
        for (let i = 0; i < 6; i++) {                                                       //  no longer a continuous board-like band)
          const z = 0.55 - i * 0.24;
          BST_plateOn(b, T, 0.86, s * (i % 2 ? 0.88 : 1.02), z, 0.17, 0.05, 0.17, -0.28, 1.03);
          if (i % 2 === 0) BST_plateOn(b, T, 0.86, s * 1.42, z - 0.12, 0.14, 0.045, 0.14, -0.3, 1.01);
        }
      }
      b.m(ICE);                                                                             // ice shards: shoulders + rump (saddle area free)
      const SH = [[0, 0.62, 0.36, 0.09], [0.22, 0.52, 0.28, 0.08], [-0.22, 0.52, 0.28, 0.08], [0, 0.36, 0.3, 0.085],
        [0.3, 0.3, 0.22, 0.07], [-0.3, 0.3, 0.22, 0.07], [0, -0.66, 0.26, 0.08], [0.24, -0.72, 0.2, 0.07], [-0.24, -0.72, 0.2, 0.07],
        [0, -0.86, 0.18, 0.06], [0.5, 0.42, 0.16, 0.06], [-0.5, 0.42, 0.16, 0.06]];
      for (let i = 0; i < SH.length; i++) {
        const q = SH[i];
        BST_surf(T, 0.86, q[0] * 1.6, q[1], 0.97, MDL_a);
        const yb = q[1] > 0.25 && Math.abs(q[0]) < 0.35 ? 0.12 : 0;
        b.cone(q[3], q[2], MDL_a.x, MDL_a.y + q[2] * 0.4 + yb, MDL_a.z, -0.55, 0, -q[0] * 1.4, 4);
        b.cone(q[3] * 0.6, q[2] * 0.6, MDL_a.x + q[3] * 0.9, MDL_a.y + q[2] * 0.25 + yb, MDL_a.z - 0.06, -0.8, 0.4, -q[0] * 1.4 - 0.4, 4);
      }
    });
    J.neck = rig.pivot('neck', 'body', 0, 0.98, 0.66);
    rig.part('neck', 'neck', (b) => {
      b.uv(0.9).m(COAT).sc(0.92, 0.98, 0.8).sph(0.42, 0, 0.96, 0.72, 0, 0, 0, 9, 6);
      b.m(ICE);
      for (let i = 0; i < 5; i++) {                                                         // ice collar
        const a = (i / 4 - 0.5) * 2.2;
        b.cone(0.06, 0.2, Math.sin(a) * 0.36, 1.18 + Math.cos(a) * 0.12, 0.72, -0.4, 0, -a * 0.9, 4);
      }
    });
    J.head = rig.pivot('head', 'neck', 0, 0.92, 0.86);
    rig.part('head', 'head', (b) => {
      b.uv(0.9).m(COAT);
      b.tube([0, 0.94, 0.76, 0.36, 0, 0.82, 1.12, 0.23, 0, 0.7, 1.38, 0.14, 0, 0.66, 1.5, 0.115], 8, 2, true);
      for (const s of [-1, 1]) b.sc(1, 1, 0.4).cone(0.09, 0.2, s * 0.24, 1.22, 0.84, -0.3, 0, -s * 0.6, 5);    // ears
      b.sc(1.1, 0.7, 1.2).sph(0.15, 0, 0.6, 1.1, 0, 0, 0, 6, 4);                              // jowls
      b.m(BLACK);
      b.cyl(0.11, 0.118, 0.04, 0, 0.66, 1.51, MDL_HPI + 0.3, 0, 0, 8);                       // snout disc
      for (const s of [-1, 1]) b.sph(0.022, s * 0.19, 0.96, 1.1, 0, 0, 0, 5, 4);              // eyes
      b.m(TUSK);                                                                            // horny brow crest (shares the tusk draw)
      for (let i = 0; i < 3; i++) b.cone(0.05, 0.2 - i * 0.04, (i - 1) * 0.1, 1.12 - Math.abs(i - 1) * 0.04, 0.95 - Math.abs(i - 1) * 0.04, -0.7, 0, -(i - 1) * 0.5, 4);
      for (const s of [-1, 1]) {
        b.tube([s * 0.1, 0.6, 1.3, 0.04, s * 0.17, 0.62, 1.42, 0.037, s * 0.25, 0.75, 1.47, 0.03, s * 0.26, 0.9, 1.42, 0.02, s * 0.2, 1.0, 1.33, 0.006], 6, 2, true);
        b.tube([s * 0.08, 0.68, 1.38, 0.022, s * 0.13, 0.72, 1.46, 0.018, s * 0.15, 0.8, 1.47, 0.004], 5, 2, true);
      }
    });
    J.tail = rig.pivot('tail', 'body', 0, 0.98, -0.98);
    rig.part('tail', 'tail', (b) => {
      b.m(COAT).limb(0, 0.98, -0.98, 0, 0.7, -1.1, 0.03, 0.016, 4);
      b.sc(0.8, 1.4, 0.8).sph(0.04, 0, 0.66, -1.12, 0, 0, 0, 5, 4);
    }, false);
    BST_legs(rig, 'fl', { hip: [0.25, 0.68, 0.42], knee: [0.36, 0.42], footZ: 0.42, r: [0.15, 0.08, 0.06], mat: COAT, lowMat: LOW,
      foot: 'hoof', footMat: BLACK, haunch: 0.2, uv: 0.9 }, true, J.legs);
    BST_legs(rig, 'hl', { hip: [0.25, 0.7, -0.6], knee: [0.38, -0.7], footZ: -0.62, r: [0.165, 0.08, 0.06], mat: COAT, lowMat: LOW,
      foot: 'hoof', footMat: BLACK, haunch: 0.25, uv: 0.9 }, false, J.legs);
    J.buildSaddle = (out) => {
      out.push(BST_xpart(rig, 'body', 'bst:iceboar:saddle', (b) => {
        BST_saddle(b, { T, rx: 0.43, ry: 0.49, cy: 0.87, z0: -0.5, z1: 0.16, sz: -0.18, len: 0.95, blanket: M.blanketRed,
          pelt: M.pelt, spread: 1.05, jag: 0.06, girth: [0.06, -0.42], stirrup: 0.5 });
      }, false));
      out.push(BST_xpart(rig, 'head', 'bst:iceboar:bridle', (b) => {
        b.m('leatherDark');
        b.sc(1, 0.85, 1).ring(0.2, 0.02, 0, 0.78, 1.25, MDL_HPI + 0.45, 0, 0, 12, 4);
        b.ring(0.33, 0.02, 0, 0.96, 0.9, 0.25, 0, 0, 12, 4);
        for (const s of [-1, 1]) b.limb(s * 0.19, 0.8, 1.22, s * 0.31, 0.95, 0.9, 0.015, 0.015, 4);
        b.m('bronze');
        for (const s of [-1, 1]) b.ring(0.035, 0.01, s * 0.2, 0.8, 1.22, 0, 0, MDL_HPI, 6, 3);
      }, false));
    };
    return J;
  },
  elemClass(elem, part, m) {
    const M = BST_mats();
    if (elem !== 'frost') return undefined;
    if (m === M.icbCoat || m === M.icbLow) return 'fur';
    if (m === M.icbMane) return 'muzzle';
    if (m === M.ice || m === M.tusk) return 'ice';
    if (m === M.horn) return 'ice';                     // fix: frost horn plates read as ice armour, not black boxes
    if (m === M.hoof) return 'claw';
    return null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Materials (cached once; MDL_variant clones are shared with every other user of the same key)
// ─────────────────────────────────────────────────────────────────────────────────────────────
let BST_M = null;
function BST_mats() {
  if (BST_M) return BST_M;
  BST_M = {
    hoof: Mats.color(0x17130f), nose: Mats.color(0x120e0d), talon: Mats.color(0x1c1916),
    fang: MDL_variant('bone', 0xfff4e2, false, 1.1), tusk: MDL_variant('bone', 0xf6efe2, false, 1.12),
    antler: BST_ownMat('bst|antler', 'bone', 0xdcc8a4, 0x3a2c1a, true), horn: MDL_variant('bone', 0xa9b4bd, false, 1.0),
    elkCoat: MDL_variant('fur', 0xa48668, false, 1.0), elkMane: MDL_variant('furDark', 0xe0c8b0, false, 1.6),
    elkLeg: MDL_variant('furGrey', 0xd8cab4, false, 1.0),
    sabCoat: MDL_variant('fur', 0xffd49c, false, 1.65), sabBelly: MDL_variant('furWhite', 0xd6c0a0, false, 0.95),
    sabStripe: MDL_variant('furDark', 0xffffff, true, 1.0), sabEye: Mats.color(0xd8a030, { emissive: 0x3a2200 }),
    panCoat: MDL_variant('furGrey', 0x7c7694, false, 1.5), panRos: MDL_variant('furDark', 0x8a84a0, false, 1.0),
    panEye: Mats.color(0xc8e050, { emissive: 0x7a9a14, emissiveIntensity: 0.9 }),
    grfCoat: MDL_variant('fur', 0xf2e2d0, false, 1.5), feather: MDL_variant('furWhite', 0xf0f4f8, true, 1.0),
    feather2: MDL_variant('furGrey', 0xaab8cc, true, 1.12), beak: Mats.color(0xd9a63c), scale: Mats.color(0xc9a45a),
    grfEye: Mats.color(0xeaa424, { emissive: 0x4a2600 }),
    icbCoat: MDL_variant('furGrey', 0xb8bcc8, false, 1.0), icbLow: MDL_variant('furGrey', 0x7c7e88, false, 1.0),
    icbMane: MDL_variant('furDark', 0xc4ccdc, false, 1.45), ice: Mats.color(0xcde8f6, { emissive: 0x0c2434 }),
    trlSkin: MDL_variant('stone', 0xc2c0aa, false, 1.3), trlStone: MDL_variant('rockDark', 0xd0c8b8, false, 1.15),
    trlMoss: MDL_variant('furGrey', 0x86a650, false, 1.0), trlLoin: MDL_variant('hide', 0x9a8264, true, 1.0),
    trlEye: Mats.color(0xe0b040, { emissive: 0x5a3a00, emissiveIntensity: 0.8 }), trlTusk: MDL_variant('bone', 0xe2d6bc, false, 1.0),
    trlWood: MDL_variant('bark', 0xb09878, false, 1.1),
    blanketGreen: MDL_variant('cloth', 0x3e5a34, true, 2.6), blanketRed: MDL_variant('clothRed', 0xffffff, true, 1.4),
    blanketBlue: MDL_variant('cloth', 0x2e4a72, true, 2.6), blanketDark: MDL_variant('cloth', 0x2c2436, true, 2.4),
    blanketFur: MDL_variant('furGrey', 0xb4a892, true, 1.0), pelt: MDL_variant('furWhite', 0xd8cfc0, false, 1.0)
  };
  return BST_M;
}

// Own cached textured Lambert (with an emissive floor so thin sheets never go black on their shadowed side).
function BST_ownMat(key, tex, hex, emissive, doubleSide) {
  let m = MDL_VAR.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ map: Mats.texture(tex), color: hex, emissive: emissive || 0, flatShading: true,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide });
    m.name = tex + '|' + key;                          // base name first: 30-models classifies by it (bone → tusk)
    MDL_VAR.set(key, m);
  }
  return m;
}

// Tier material for barding (the contract's steel = MDL_variant('iron', 0xcfd6e0, false, 1.25)); silver = brightened iron.
function BST_gearMat(tier, hex, boost) { return MDL_variant('iron', hex, false, boost); }

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Troll (Nordischer Fels-Troll): own biped factory (form B) — rocky hunched giant, mossy, huge hands, tree-trunk club
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BST_TRL_HEAD = 1.28;
const BST_TROLL_DUR = { attack: 1.0, hurt: 0.45, stomp: 1.1, eat: 2.2, smash: 1.1, leap: 0.9, charge: 1.0, glide: 1.2 };

function BST_trollArm(b, s, SKIN, STONE) {
  b.m(SKIN);
  b.limb(s * 0.84, 2.58, 0.24, s * 0.98, 1.8, 0.3, 0.27, 0.21, 8);
  b.sc(0.9, 1.2, 0.95).sph(0.26, s * 0.9, 2.2, 0.3, 0, 0, 0, 8, 5);                          // biceps
  b.sph(0.21, s * 0.98, 1.8, 0.3, 0, 0, 0, 7, 5);
}

function BST_trollFore(b, s, SKIN, STONE) {
  b.m(SKIN);
  b.limb(s * 0.98, 1.8, 0.3, s * 1.0, 1.1, 0.4, 0.21, 0.17, 8);
  b.sc(1.0, 1.25, 1.0).sph(0.2, s * 0.99, 1.52, 0.36, 0, 0, 0, 7, 5);                        // forearm bulk
  b.sc(1.0, 1.05, 1.2).sph(0.24, s * 1.0, 0.9, 0.44, 0, 0, 0, 8, 6);                         // palm
  for (let f = 0; f < 4; f++) {                                                             // curled fingers
    const fx = s * (0.9 + f * 0.065), fz = 0.6 + Math.abs(f - 1.5) * -0.03;
    b.tube([fx, 0.84, fz - 0.05, 0.075, fx, 0.7, fz + 0.04, 0.068, fx, 0.66, fz - 0.06, 0.06], 6, 2, true);
  }
  b.tube([s * 0.82, 0.96, 0.52, 0.08, s * 0.8, 0.84, 0.62, 0.07, s * 0.86, 0.76, 0.66, 0.06], 6, 2, true);   // thumb
  b.m(STONE);
  for (let f = 0; f < 4; f++) b.sc(1, 0.7, 1).sph(0.05, s * (0.9 + f * 0.065), 0.7, 0.66, 0, 0, 0, 5, 4);   // stony nails
  b.sc(1.2, 0.8, 1).sph(0.09, s * 1.08, 1.3, 0.3, 0.4, 0, 0, 5, 4);                          // elbow stone
}

function BST_trollClub(b, WOOD, STONE) {
  b.m(WOOD);
  // hangs from the fist, head dragging just above the ground in front of the foot
  b.tube([-0.98, 1.02, 0.3, 0.075, -0.99, 0.86, 0.44, 0.085, -1.01, 0.6, 0.72, 0.12, -1.03, 0.4, 0.98, 0.16, -1.04, 0.27, 1.16, 0.17,
    -1.04, 0.22, 1.25, 0.1], 8, 2, true);
  for (let i = 0; i < 4; i++) b.cone(0.05, 0.14, -1.01 + (i % 2 ? 0.12 : -0.12), 0.62 - i * 0.09, 0.72 + i * 0.12, i * 0.7, 0, (i % 2 ? -1 : 1) * 1.3, 4);   // knots
  b.m(STONE);
  const P = [[0.12, 0.42, 1.02], [-0.14, 0.36, 1.08], [0.02, 0.5, 1.0], [0.1, 0.27, 1.18], [-0.08, 0.22, 1.14], [0.0, 0.3, 1.26]];
  for (let i = 0; i < P.length; i++) b.box(0.11, 0.09, 0.1, -1.03 + P[i][0], P[i][1], P[i][2], i * 0.9, i * 1.3, i * 0.5);
}

function BST_makeTroll(species) {
  const sp = 'troll';
  const def = (typeof CREATURE_DEFS !== 'undefined' && CREATURE_DEFS && CREATURE_DEFS[sp]) || MDL_NOSTATE;
  const M = BST_mats();
  const SKIN = M.trlSkin, STONE = M.trlStone, MOSS = M.trlMoss, LOIN = M.trlLoin, EYE = M.trlEye, TUSK = M.trlTusk, WOOD = M.trlWood;
  const group = new THREE.Group();
  group.name = 'creature:' + sp;
  const rig = new MDL_Rig('cr:' + sp, group);
  const tilt = rig.pivot('tilt', null, 0, 0, 0);
  const body = rig.pivot('body', 'tilt', 0, 1.36, 0);
  const spine = rig.pivot('spine', 'body', 0, 1.5, 0);
  const neck = rig.pivot('neck', 'spine', 0, 2.72, 0.42);
  const head = rig.pivot('head', 'neck', 0, 2.82, 0.62);
  const jaw = rig.pivot('jaw', 'head', 0, 2.7, 0.76);
  const armL = rig.pivot('armL', 'spine', 0.84, 2.58, 0.24), elL = rig.pivot('elL', 'armL', 0.98, 1.8, 0.3);
  const armR = rig.pivot('armR', 'spine', -0.84, 2.58, 0.24), elR = rig.pivot('elR', 'armR', -0.98, 1.8, 0.3);
  const hipL = rig.pivot('hipL', 'body', 0.36, 1.3, 0.02), knL = rig.pivot('knL', 'hipL', 0.4, 0.72, 0.1);
  const hipR = rig.pivot('hipR', 'body', -0.36, 1.3, 0.02), knR = rig.pivot('knR', 'hipR', -0.4, 0.72, 0.1);
  group.userData.mdlSpecies = sp;
  group.userData.mdlAbs = rig.abs;

  rig.part('body', 'pelvis', (b) => {
    b.m(SKIN).sc(1.32, 0.8, 0.92).sph(0.42, 0, 1.36, 0, 0, 0, 0, 9, 6);
    b.m(LOIN);
    b.sc(1.3, 1, 1.0).ring(0.42, 0.045, 0, 1.38, 0.0, 0, 0, 0, 14, 4);                         // belt
    b.taper(0.54, 0.08, 0.44, 0.05, 0.62, 0, 1.06, 0.38, 0.12, 0, 0);                         // front flap
    b.taper(0.6, 0.08, 0.5, 0.05, 0.66, 0, 1.04, -0.36, -0.1, 0, 0);                          // back flap
    for (const s of [-1, 1]) b.taper(0.3, 0.06, 0.24, 0.04, 0.5, s * 0.5, 1.12, 0.0, 0, 0, s * 0.2);
  }, false);
  const torso = rig.part('spine', 'torso', (b) => {
    b.m(SKIN);
    b.sc(1.15, 1.0, 1.0).sph(0.55, 0, 1.78, 0.18, 0, 0, 0, 10, 7);                            // belly
    b.sc(1.3, 0.95, 0.95).sph(0.62, 0, 2.3, 0.16, 0, 0, 0, 10, 7);                            // chest
    b.sc(1.22, 0.85, 0.92).sph(0.6, 0, 2.62, -0.12, 0, 0, 0, 10, 6);                          // hunch
    b.sc(1.45, 0.72, 1.0).sph(0.4, 0, 2.78, 0.2, 0, 0, 0, 8, 5);                              // neck yoke
    for (const s of [-1, 1]) {
      b.sph(0.36, s * 0.78, 2.56, 0.2, 0, 0, 0, 8, 6);                                        // shoulders
      b.sc(1.15, 0.9, 0.6).sph(0.3, s * 0.3, 2.38, 0.5, 0, 0, 0, 7, 5);                       // pectorals (merged into the chest)
    }
    b.m(STONE);                                                                               // rock outcrops on shoulders / back
    const R = [[0.72, 2.9, 0.12, 0.2], [0.92, 2.78, 0.06, 0.15], [-0.7, 2.92, 0.14, 0.21], [-0.95, 2.76, 0.1, 0.14], [0.2, 3.12, -0.2, 0.18],
      [-0.26, 3.08, -0.3, 0.2], [0.0, 3.02, -0.52, 0.16], [0.42, 2.8, -0.6, 0.14], [-0.44, 2.7, -0.62, 0.15], [0.1, 2.5, -0.74, 0.12],
      [0.55, 2.2, -0.45, 0.12], [-0.6, 2.25, -0.4, 0.13]];
    for (let i = 0; i < R.length; i++) {
      const q = R[i];
      b.sc(1, 0.75, 1).box(q[3] * 1.6, q[3] * 1.1, q[3] * 1.4, q[0], q[1], q[2], i * 0.7, i * 1.1, i * 0.4);
    }
    b.m(MOSS);                                                                                // moss on shoulders and back
    const MS = [[0.5, 3.02, 0.02, 0.26], [-0.45, 3.04, 0.0, 0.28], [0.0, 3.1, -0.36, 0.3], [0.7, 2.7, -0.3, 0.2], [-0.68, 2.68, -0.32, 0.2],
      [0.15, 2.82, -0.66, 0.22]];
    for (const q of MS) {
      b.sc(1.3, 0.4, 1.2).sph(q[3], q[0], q[1], q[2], 0, 0, 0, 7, 4);
      for (let k = 0; k < 4; k++) b.cone(0.05, 0.22, q[0] + Math.sin(k * 1.7) * q[3], q[1] - 0.06, q[2] + Math.cos(k * 1.7) * q[3] * 0.8, Math.PI + 0.3 * Math.sin(k), 0, 0.3 * Math.cos(k), 4);
    }
  });
  rig.part('head', 'head', (b) => {
    b.m(SKIN);
    b.sc(1.0, 0.9, 1.0).sph(0.3, 0, 2.86, 0.72, 0, 0, 0, 9, 7);
    b.sc(1.45, 0.45, 0.6).sph(0.22, 0, 2.98, 0.94, 0.2, 0, 0, 8, 5);                          // heavy brow
    b.tube([0, 2.92, 0.98, 0.09, 0, 2.82, 1.08, 0.1, 0, 2.72, 1.12, 0.09], 7, 2, true);       // big nose
    b.sph(0.1, 0, 2.71, 1.12, 0, 0, 0, 7, 5);
    for (const s of [-1, 1]) {
      b.sc(1, 0.8, 0.8).sph(0.1, s * 0.2, 2.78, 0.92, 0, 0, 0, 6, 4);                          // cheeks
      b.sc(0.35, 1, 1).cone(0.1, 0.42, s * 0.36, 2.94, 0.62, -0.5, 0, -s * 1.25, 4);           // long ears
    }
    b.m(EYE);
    for (const s of [-1, 1]) b.sph(0.034, s * 0.11, 2.9, 0.97, 0, 0, 0, 6, 4);
    b.m(STONE);
    b.box(0.09, 0.07, 0.09, 0.14, 3.08, 0.72, 0.3, 0.5, 0.2);
    b.box(0.07, 0.06, 0.07, -0.18, 3.02, 0.62, 0.6, 0.2, 0.4);
    b.m(MOSS);                                                                                // mossy hair + beard
    b.sc(1.15, 0.45, 1.1).sph(0.3, 0, 3.06, 0.62, -0.2, 0, 0, 8, 4);
    for (let k = 0; k < 7; k++) b.cone(0.06, 0.3, Math.sin(k * 0.9 - 2.7) * 0.25, 3.0, 0.5 + Math.cos(k * 0.9 - 2.7) * 0.18, -2.4 + k * 0.05, 0, Math.sin(k * 0.9 - 2.7) * 0.5, 4);
    for (let k = 0; k < 6; k++) b.cone(0.05, 0.26, (k - 2.5) * 0.07, 2.52, 0.92 - Math.abs(k - 2.5) * 0.03, Math.PI - 0.25, 0, (k - 2.5) * 0.08, 4);
  });
  rig.part('jaw', 'jaw', (b) => {
    b.m(SKIN).taper(0.42, 0.18, 0.34, 0.12, 0.26, 0, 2.64, 0.88, MDL_HPI - 0.2, 0, 0);
    b.m(TUSK);
    for (const s of [-1, 1]) b.cone(0.035, 0.17, s * 0.13, 2.76, 1.0, -0.15, 0, -s * 0.12, 5);
  }, false);
  // a bigger skull reads better on the 3.4 m giant: scale the head pivot itself (head, jaw and anything attached to 'head', e.g. the
  // alpha eye balls of 50-creatures, follow — CRT_ALPHA.troll.eye stays in unscaled head-pivot units)
  head.scale.setScalar(BST_TRL_HEAD);
  rig.part('armL', 'uarmL', (b) => BST_trollArm(b, 1, SKIN, STONE), false);
  rig.part('armR', 'uarmR', (b) => BST_trollArm(b, -1, SKIN, STONE), false);
  rig.part('elL', 'farmL', (b) => BST_trollFore(b, 1, SKIN, STONE), true);
  rig.part('elR', 'farmR', (b) => { BST_trollFore(b, -1, SKIN, STONE); BST_trollClub(b, WOOD, STONE); }, true);
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R';
    rig.part('hip' + n, 'thigh' + n, (b) => {
      b.m(SKIN).limb(s * 0.36, 1.32, 0.02, s * 0.4, 0.72, 0.1, 0.31, 0.23, 8);
      b.sc(1, 1.25, 1).sph(0.28, s * 0.38, 1.08, 0.06, 0, 0, 0, 8, 5);
      b.sph(0.23, s * 0.4, 0.72, 0.1, 0, 0, 0, 7, 5);
    }, true);
    rig.part('kn' + n, 'shin' + n, (b) => {
      b.m(SKIN).limb(s * 0.4, 0.72, 0.1, s * 0.42, 0.16, 0.06, 0.22, 0.17, 8);
      b.sc(1.0, 1.2, 0.9).sph(0.2, s * 0.41, 0.5, 0.04, 0, 0, 0, 7, 5);                       // calf
      b.sc(1.15, 0.55, 1.6).sph(0.22, s * 0.42, 0.13, 0.24, 0, 0, 0, 8, 5);                  // foot
      for (let k = -1; k <= 1; k++) b.sc(1, 0.8, 1.1).sph(0.08, s * 0.42 + k * 0.11, 0.08, 0.52 - Math.abs(k) * 0.04, 0, 0, 0, 6, 4);
      b.m(STONE);
      for (let k = -1; k <= 1; k++) b.sc(1, 0.6, 1).sph(0.045, s * 0.42 + k * 0.11, 0.1, 0.6 - Math.abs(k) * 0.04, 0, 0, 0, 5, 4);
      b.box(0.12, 0.08, 0.1, s * 0.5, 0.7, 0.24, 0.5, 0.3, 0.2);                             // knee stone
    }, true);
  }
  const seat = new THREE.Object3D();
  seat.name = 'seat';
  seat.position.set(0, 3.0 - 1.5, -0.3);
  spine.add(seat);

  const walk = def.walkSpeed > 0 ? def.walkSpeed : 2.4, run = def.runSpeed > walk ? def.runSpeed : 6.5;
  const lieSide = Math.random() < 0.5 ? 1 : -1, seed = Math.random() * 50;
  let t = 0, phase = Math.random() * 6, move = 0, runW = 0, lie = 0, act = null, actT = 0, actDur = 1;

  function play(action, duration) {
    if (typeof action !== 'string' || !Object.prototype.hasOwnProperty.call(BST_TROLL_DUR, action)) return;
    if (action === 'leap' || action === 'glide') return;          // no biped pose for these (never used by the troll)
    act = action === 'stomp' ? 'smash' : action;
    actT = 0;
    actDur = duration > 0.05 ? duration : BST_TROLL_DUR[action];
  }

  function update(dt, st) {
    dt = dt > 0 ? (dt < 0.1 ? dt : 0.1) : 0;
    st = st || MDL_NOSTATE;
    t += dt;
    if (t > 7200) t -= 7200;
    const tt = t + seed;
    const speed = st.speed > 0 ? (st.speed < 30 ? st.speed : 30) : 0;
    const dead = !!st.dead, down = dead || !!st.unconscious;
    move = damp(move, down ? 0 : clamp(speed / (walk * 0.5), 0, 1), 8, dt);
    const runT = down ? 0 : (st.running ? clamp((speed - walk * 0.9) / (walk * 0.6), 0, 1) : smoothstep(walk * 1.4, Math.max(walk * 1.6, run * 0.8), speed));
    runW = damp(runW, runT, 5, dt);
    lie = damp(lie, down ? 1 : 0, down ? 2.2 : 1.8, dt);
    phase += dt * MDL_TAU * speed / lerp(2.7, 3.8, runW);
    if (phase > 6283.1853) phase -= 6283.1853;
    const L = MDL_ease(lie), up = 1 - L;
    const chg = st.charge ? (st.charge === true ? 1 : clamp(+st.charge || 0, 0, 1)) : 0;

    // one-shot actions
    let aSpX = 0, aSpY = 0, aBodyY = 0, aLunge = 0, aJaw = 0, aHeadX = 0, aHeadY = 0, aKnee = 0;
    let wR = 0, rX = 0, rZ = 0, rE = 0, wL = 0, lX = 0, lZ = 0, lE = 0;
    if (act) {
      actT += dt;
      const u = actT / actDur;
      if (u >= 1) act = null;
      else if (act === 'attack') {                     // overhead club blow with the right arm
        const up1 = MDL_ease(u / 0.42), dn = MDL_ease((u - 0.42) / 0.14), rec = MDL_ease((u - 0.62) / 0.38);
        wR = MDL_win(u, 0, 0.12, 0.75, 1);
        rX = u < 0.42 ? lerp(-0.3, -2.75, up1) : (u < 0.62 ? lerp(-2.75, -0.55, dn) : lerp(-0.55, -0.3, rec));
        rE = u < 0.42 ? lerp(-0.3, -0.9, up1) : lerp(-0.9, -0.15, Math.min(1, dn));
        rZ = -0.12;
        const strike = MDL_win(u, 0.42, 0.56, 0.66, 0.95);
        aSpY = 0.35 * MDL_win(u, 0, 0.4, 0.44, 0.56) - 0.3 * strike;
        aSpX = -0.18 * MDL_win(u, 0.05, 0.4, 0.42, 0.5) + 0.42 * strike;
        aLunge = 0.32 * strike; aBodyY = -0.12 * strike; aKnee = 0.35 * strike;
        aJaw = 0.5 * MDL_win(u, 0.3, 0.45, 0.6, 0.8);
        wL = 0.6 * MDL_win(u, 0, 0.2, 0.7, 1); lX = -0.5 + 0.4 * strike; lZ = 0.4; lE = -0.7;
      } else if (act === 'smash') {                    // both fists overhead, slam at 55 %
        const rise = MDL_ease(u / 0.5), slam = MDL_ease((u - 0.5) / 0.08), rec = MDL_ease((u - 0.72) / 0.28);
        const k = u < 0.5 ? rise : (u < 0.72 ? 1 : 1 - rec);
        const X = u < 0.5 ? lerp(-0.2, -2.85, rise) : (u < 0.72 ? lerp(-2.85, -1.0, slam) : lerp(-1.0, -0.2, rec));
        wR = wL = MDL_win(u, 0, 0.1, 0.8, 1);
        rX = lX = X; rE = lE = u < 0.5 ? -0.55 * rise : lerp(-0.55, -0.1, Math.min(1, slam));
        rZ = 0.18 * k; lZ = -0.18 * k;
        const hit = MDL_win(u, 0.5, 0.58, 0.7, 0.95);
        aSpX = -0.3 * MDL_win(u, 0, 0.45, 0.5, 0.56) + 0.6 * hit;
        aBodyY = 0.08 * MDL_win(u, 0.1, 0.45, 0.5, 0.55) - 0.3 * hit;
        aKnee = 0.6 * hit; aLunge = 0.2 * hit;
        aJaw = 0.7 * MDL_win(u, 0.35, 0.5, 0.65, 0.85); aHeadX = -0.3 * MDL_win(u, 0.2, 0.45, 0.5, 0.6);
      } else if (act === 'hurt') {
        const h = MDL_win(u, 0, 0.12, 0.3, 1);
        aSpX = -0.28 * h; aLunge = -0.18 * h; aHeadY = Math.sin(u * 22) * 0.25 * h; aJaw = 0.45 * h;
        wR = wL = 0.4 * h; rX = lX = -0.9; rE = lE = -1.0; rZ = 0.1; lZ = -0.1;
      } else if (act === 'eat') {
        const e = MDL_win(u, 0, 0.18, 0.82, 1), chew = Math.sin(actT * 8);
        wL = e; lX = -1.25; lE = -2.0; lZ = -0.25;
        aHeadX = 0.15 * e; aJaw = (chew > 0 ? chew : 0) * 0.35 * e;
      } else if (act === 'charge') {
        const c = MDL_win(u, 0, 0.15, 0.85, 1);
        aSpX = 0.35 * c; aHeadX = -0.25 * c; aJaw = 0.4 * c;
      }
    }
    const lean = 0.12 + 0.16 * runW * move + 0.3 * chg;

    // gait
    const s1 = Math.sin(phase), c1 = Math.cos(phase);
    const A = lerp(0.42, 0.68, runW) * move, K = lerp(0.7, 1.15, runW) * move;
    const bob = (0.055 * Math.cos(2 * phase) - 0.02) * move * (1 + 0.6 * runW);
    const breathe = dead ? 0 : Math.sin(tt * (down ? 0.9 : 1.3));
    body.position.set(0, 1.36 + (bob + aBodyY) * up, aLunge * up);   // rest offset 1.36 (pivot authored in model space)
    body.rotation.set(0, 0.08 * s1 * move * up, 0.05 * s1 * move * up);
    spine.rotation.set((lean + aSpX + breathe * 0.01) * up, (-0.14 * s1 * move + aSpY) * up, -0.03 * s1 * move * up);
    const bs = 1 + breathe * (down ? 0.02 : 0.012);
    torso.scale.set(bs, 1 + breathe * 0.006, bs);
    // legs (stance knee flex when slamming)
    hipL.rotation.set((-A * s1 - aKnee * 0.5) * up, 0, 0.04);
    hipR.rotation.set((A * s1 - aKnee * 0.5) * up, 0, -0.04);
    knL.rotation.x = ((c1 > 0 ? c1 : 0) * K + 0.08 * move + aKnee) * up;
    knR.rotation.x = ((c1 < 0 ? -c1 : 0) * K + 0.08 * move + aKnee) * up;
    // arms: swing against the legs (the club arm less), abducted around the belly
    const idle = (1 - move) * up;
    const sway = Math.sin(tt * 0.7) * 0.04 * idle;
    let laX = A * 0.85 * s1 - 0.12 + sway, laZ = 0.16, laE = -0.28 - 0.25 * runW * move;
    let raX = -A * 0.45 * s1 - 0.14 - sway, raZ = -0.18, raE = -0.35;
    if (wL > 0) { laX = lerp(laX, lX, wL); laZ = lerp(laZ, lZ, wL); laE = lerp(laE, lE, wL); }
    if (wR > 0) { raX = lerp(raX, rX, wR); raZ = lerp(raZ, rZ, wR); raE = lerp(raE, rE, wR); }
    // lying: arms flung out, legs bent
    armL.rotation.set(lerp(laX, -0.4, L), 0, lerp(laZ, 1.25, L));
    armR.rotation.set(lerp(raX, -0.2, L), 0, lerp(raZ, -1.15, L));
    elL.rotation.x = lerp(laE, -0.5, L);
    elR.rotation.x = lerp(raE, -0.3, L);
    if (L > 0.001) {
      hipL.rotation.x = lerp(hipL.rotation.x, -0.55, L); hipR.rotation.x = lerp(hipR.rotation.x, -0.25, L);
      knL.rotation.x = lerp(knL.rotation.x, 0.9, L); knR.rotation.x = lerp(knR.rotation.x, 0.45, L);
    }
    // head + jaw
    const look = (Math.sin(tt * 0.29) + Math.sin(tt * 0.47 + 1.3)) * 0.5;
    neck.rotation.set((-lean * 0.6 + aHeadX * 0.5) * up + 0.1 * L, look * 0.25 * idle, 0);
    head.rotation.set((Math.sin(tt * 0.21) * 0.05 * idle + aHeadX * 0.5 - 0.05 * runW * move) * up, (look * 0.4 * idle + aHeadY) * up + lieSide * 0.5 * L, 0);
    jaw.rotation.x = (aJaw + 0.06 + Math.sin(tt * 0.9) * 0.04 + runW * move * 0.12) * up + (dead ? 0.35 : 0.15) * L;
    // fall onto the back
    tilt.rotation.set(-1.48 * L, 0, lieSide * 0.12 * L);
    tilt.position.set(0, 0.5 * L, 0);
  }

  update(0, null);
  return {
    group, species: sp,
    radius: def.radius > 0 ? def.radius : 1.1,
    height: def.height > 0 ? def.height : 3.4,
    seat, setSaddle: MDL_NOOP, setArmor: MDL_NOOP, play, update
  };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Elemental dressings (called by MDL_ElemLook instead of its generic glow; `look` = the MDL_ElemLook instance)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const BST_OWN = new Map();
// Glowing material of an element class: the shared pulsing MDL_elemOwnMat when 30-models defines that class, else a cached own one.
function BST_glow(elem, cls, hex, ei) {
  try {
    if (typeof MDL_ELEM_LOOK !== 'undefined' && MDL_ELEM_LOOK[elem] && MDL_ELEM_LOOK[elem][cls] && typeof MDL_elemOwnMat === 'function') return MDL_elemOwnMat(elem, cls);
  } catch (e) { /* fall through to the own material */ }
  const key = elem + '|' + cls;
  let m = BST_OWN.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: 0x141414, emissive: hex, emissiveIntensity: ei || 1.4, flatShading: true });
    m.name = 'elem|' + elem + '|' + cls;
    BST_OWN.set(key, m);
  }
  return m;
}
// Plain (non-glowing) cached material for dressing details (moss, leaves).
function BST_plain(key, make) {
  let m = BST_OWN.get(key);
  if (!m) { m = make(); m.name = key; BST_OWN.set(key, m); }
  return m;
}

// Waldgeist-Elch: glowing vines on the antlers, hanging moss, ferns and mushrooms on the back, fireflies and drifting leaves.
function BST_dressElk(look) {
  const VEIN = BST_glow('nature', 'vein', 0x7dff9a, 1.3);
  const LEAF = BST_plain('bst|leaf', () => new THREE.MeshLambertMaterial({ map: Mats.texture('leaf'), color: 0xb8e890, side: THREE.DoubleSide, flatShading: true }));
  look.extra('elem:nature:elk:head', 'head', (b) => {
    b.m(VEIN);
    for (const s of [-1, 1]) {
      b.tube([s * 0.13, 2.16, 1.2, 0.018, s * 0.24, 2.26, 1.22, 0.016, s * 0.36, 2.3, 1.12, 0.015, s * 0.48, 2.38, 1.08, 0.014, s * 0.62, 2.48, 1.02, 0.012, s * 0.78, 2.58, 0.98, 0.01], 4, 2, true);
      for (let i = 0; i < 5; i++) b.sph(0.022, s * (0.3 + i * 0.12), 2.3 + i * 0.06, 1.1 - i * 0.02, 0, 0, 0, 4, 3);   // glowing buds
      for (let i = 0; i < 4; i++) b.limb(s * (0.5 + i * 0.14), 2.36 + i * 0.05, 1.06 + (i % 2) * 0.1, s * (0.5 + i * 0.14), 2.12 + i * 0.04, 1.06 + (i % 2) * 0.1, 0.008, 0.004, 3);   // hanging glow-moss
    }
    b.m(LEAF);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const x = s * (0.42 + i * 0.1), y = 2.34 + i * 0.05, z = 1.1 + Math.sin(i * 2.1) * 0.12;
      b.sc(0.25, 1, 0.6).cone(0.07, 0.16, x, y + 0.05, z, Math.sin(i) * 0.5, i, s * 0.6, 3);
    }
  });
  look.extra('elem:nature:elk:body', 'body', (b) => {
    b.m(VEIN);
    for (const s of [-1, 1]) {                       // vein network over the flanks
      const pts = [];
      for (let i = 0; i <= 6; i++) {
        const z = 0.45 - i * 0.22, a = s * (1.0 + Math.sin(i * 1.3) * 0.25);
        BST_surf(BST_ELK_T, 0.78, a, z, 1.025, MDL_a);
        pts.push(MDL_a.x, MDL_a.y, MDL_a.z, 0.016);
      }
      b.tube(pts, 4, 2, true);
      for (let i = 1; i < 6; i += 2) {
        BST_surf(BST_ELK_T, 0.78, s * (1.0 + Math.sin(i * 1.3) * 0.25), 0.45 - i * 0.22, 1.025, MDL_a);
        const ax = MDL_a.x, ay = MDL_a.y, az = MDL_a.z;
        BST_surf(BST_ELK_T, 0.78, s * 1.7, 0.45 - i * 0.22 - 0.12, 1.03, MDL_b);
        b.tube([ax, ay, az, 0.012, (ax + MDL_b.x) / 2, (ay + MDL_b.y) / 2 + 0.02, (az + MDL_b.z) / 2, 0.01, MDL_b.x, MDL_b.y, MDL_b.z, 0.004], 3, 2, true);
      }
    }
    for (let i = 0; i < 5; i++) {                    // glowing mushroom caps on the back
      BST_surf(BST_ELK_T, 0.78, (i % 2 ? 0.5 : -0.45), -0.55 - i * 0.08, 1.0, MDL_a);
      b.sc(1, 0.45, 1).sph(0.035 + (i % 3) * 0.01, MDL_a.x, MDL_a.y + 0.03, MDL_a.z, 0, 0, 0, 5, 3);
    }
    b.m(LEAF);
    for (let i = 0; i < 10; i++) {                   // ferns along the hump
      const z = 0.75 - i * 0.12, s = i % 2 ? 1 : -1;
      BST_surf(BST_ELK_T, 0.78, s * 0.35, z, 1.0, MDL_a);
      b.sc(0.25, 1, 0.5).cone(0.09, 0.32, MDL_a.x, MDL_a.y + 0.14, MDL_a.z, -0.5, 0, -s * 0.7, 3);
    }
  });
  const eye = look.mat('glow', 0x9dffb0, 0.9), fly = look.mat('spark', 0xc8ff8a, 1), aura = look.mat('glow', 0x7dff9a, 0.35);
  for (const s of [-1, 1]) {
    look.spr(eye, 'head', s * 0.15, 2.04, 1.38, 0.2, 4);
    look.spr(aura, 'head', s * 0.6, 2.42, 1.02, 0.6, 9, s);
  }
  for (let i = 0; i < 9; i++) look.spr(fly, null, 1.0 + MDL_rnd(i + 3) * 0.4, 1.0 + MDL_rnd(i + 9) * 1.4, 0, 0.13, 13, i / 9);
  for (let i = 0; i < 6; i++) look.spr(look.mat('leaf', 0xa8ef7a, 0.95, true), null, 0.7, 2.3 + MDL_rnd(i + 21) * 0.3, 0, 0.17, 15, i / 6);
}

// Flammen-Säbelzahn: glowing fire runes, flames along the spine and the bobtail, burning paws, glowing sabres.
function BST_dressSabre(look) {
  const RUNE = BST_glow('fire', 'rune', 0xff7a26, 1.5);
  look.extra('elem:fire:sabretooth:body', 'body', (b) => {
    b.m(RUNE);
    for (const s of [-1, 1]) {
      BST_surf(BST_SAB_T, 0.86, s * 1.35, 0.32, 1.02, MDL_a);
      MDL_elemRune(b, 0, MDL_a.x, MDL_a.y, MDL_a.z, s * MDL_HPI, 0.25, 0.2);
      BST_surf(BST_SAB_T, 0.86, s * 1.4, -0.55, 1.02, MDL_a);
      MDL_elemRune(b, 5, MDL_a.x, MDL_a.y, MDL_a.z, s * MDL_HPI, 0.2, 0.18);
    }
  });
  const flame = look.mat('flame', 0xffb478, 0.75), glow = look.mat('glow', 0xff8a2a, 0.85), ember = look.mat('spark', 0xffb050, 1);
  const mane = (r) => { r.s.center.set(0.5, 0.12); return r; };
  for (let i = 0; i < 8; i++) {                      // flame crest from the nape to the rump
    const z = 0.55 - i * 0.2, pr = BST_prof(BST_SAB_T, z);
    mane(look.spr(flame, 'body', 0, pr[0] + pr[1] - 0.02, z, lerp(0.34, 0.22, i / 7), 1));
  }
  mane(look.spr(flame, 'neck', 0, 1.2, 0.7, 0.3, 1));
  mane(look.spr(flame, 'tail', 0, 0.8, -1.16, 0.32, 2));
  for (const n of ['flLk', 'flRk', 'hlLk', 'hlRk']) {
    const a = look.abs[n];
    if (a) mane(look.spr(flame, n, a[0], 0.02, n[0] === 'f' ? 0.56 : -0.68, 0.26, 3));
  }
  for (const s of [-1, 1]) {
    look.spr(glow, 'head', s * 0.095, 1.12, 1.07, 0.17, 4);
    look.spr(glow, 'head', s * 0.058, 0.8, 1.12, 0.14, 9, s);
  }
  for (let i = 0; i < 6; i++) look.spr(ember, 'body', 0, 1.2 + (i % 3) * 0.05, 0.4 - i * 0.22, 0.09, 5, i * 0.167);
}

// Nachtschatten-Panther: violet rune marks, glowing eyes with halos, smoke curling from the paws, wisps.
function BST_dressPanther(look) {
  const RUNE = BST_glow('shadow', 'rune', 0x9a5cff, 1.4);
  look.extra('elem:shadow:panther:body', 'body', (b) => {
    b.m(RUNE);
    for (const s of [-1, 1]) {
      BST_surf(BST_PAN_T, 0.78, s * 1.35, 0.28, 1.02, MDL_a);
      MDL_elemRune(b, 2, MDL_a.x, MDL_a.y, MDL_a.z, s * MDL_HPI, 0.2, 0.14);
      BST_surf(BST_PAN_T, 0.78, s * 1.45, -0.45, 1.02, MDL_a);
      MDL_elemRune(b, 7, MDL_a.x, MDL_a.y, MDL_a.z, s * MDL_HPI, 0.15, 0.12);
    }
  });
  const eye = look.mat('glow', 0xc08cff, 1), halo = look.mat('glow', 0x6a3cff, 0.45), wisp = look.mat('glow', 0x9a66ff, 0.85);
  look.wispMat = wisp;
  for (const s of [-1, 1]) {
    look.spr(eye, 'head', s * 0.058, 0.957, 0.975, 0.12, 4);
    look.spr(halo, 'head', s * 0.06, 0.955, 0.97, 0.28, 4);
  }
  const P = [0.13, 0.05, 0.46, -0.13, 0.05, 0.46, 0.13, 0.05, -0.6, -0.13, 0.05, -0.6, 0, 0.3, -0.05, 0, 0.55, -1.6];
  for (let i = 0; i < P.length; i += 3) {
    for (let k = 0; k < 2; k++) {
      const m = look.mat('smoke', 0x2a1844, 0, true);
      look.spr(m, null, P[i], P[i + 1], P[i + 2], 0.34, 10, k * 0.5 + i * 0.13, 0.7);
    }
  }
  for (let w = 0; w < 3; w++) for (let k = 0; k < 3; k++) look.spr(wisp, null, 0.45, 0.75, -0.2, 0.22 * (1 - k * 0.26), 11, w / 3, k);
}

// Sturm-Greif: glowing storm runes, crackling bolts at the wing tips, sparks in the plumage, electric eyes.
function BST_dressGriffin(look) {
  const RUNE = BST_glow('thunder', 'rune', 0xbfe6ff, 1.7);
  look.extra('elem:thunder:griffin:body', 'body', (b) => {
    b.m(RUNE);
    b.push(0, 1.32, 0.86, 0.35, 0, 0);
    MDL_vpRune(b, 8, 0, -0.2, 0, 0.4, 0.06, 0.03);   // Tiwaz on the breast
    b.pop();
    for (const s of [-1, 1]) {                         // lightning brands on the haunches
      BST_surf(BST_GRF_T, 0.82, s * 1.45, -0.7, 1.0, MDL_a);
      b.push(MDL_a.x, MDL_a.y, MDL_a.z, 0, s * MDL_HPI, 0);
      b.push(0, 0, 0, -0.3, 0, 0);
      const Z = [-0.1, 0.32, 0.12, 0.03, -0.08, 0.01, 0.13, -0.32];
      for (let i = 0; i < Z.length - 2; i += 2) b.beam(Z[i], Z[i + 1], 0, Z[i + 2], Z[i + 3], 0, 0.06, 0.03);
      b.pop();
      b.pop();
    }
  });
  const bolts = [look.mat('bolt', 0xcfe8ff, 1), look.mat('bolt', 0xbfe0ff, 1), look.mat('bolt', 0xe6f4ff, 1)];
  look.boltMats = bolts;
  for (const s of [1, -1]) {
    const n = 'wing' + (s > 0 ? 'L' : 'R') + 'o';
    look.spr(bolts[0], n, s * 0.37, 1.1, -1.6, 0.7, 8);
    look.spr(bolts[1], n, s * 0.37, 1.35, -1.25, 0.55, 8);
    look.spr(bolts[2], 'wing' + (s > 0 ? 'L' : 'R') + 's', s * 0.36, 1.1, -0.2, 0.5, 8);
  }
  const glow = look.mat('glow', 0xd8f2ff, 0.95), tip = look.mat('glow', 0x9fd6ff, 0.8), spark = look.mat('spark', 0xe0f2ff, 1);
  for (const s of [-1, 1]) look.spr(glow, 'head', s * 0.12, 2.07, 1.16, 0.2, 4);
  look.spr(tip, 'head', 0, 1.86, 1.41, 0.3, 9);
  const BS = [0.3, 1.5, 0.5, -0.32, 1.45, 0.3, 0.36, 1.3, -0.6, -0.35, 1.25, -0.4, 0, 1.55, -0.1, 0, 1.7, 0.75];
  for (let i = 0; i < BS.length; i += 3) look.spr(spark, null, BS[i], BS[i + 1], BS[i + 2], 0.4, 12);
}

// Gletscher-Keiler: crystal spikes over the back, frost runes, icy breath, cold mist at the hooves, sparkles.
function BST_dressIceboar(look) {
  const RUNE = BST_glow('frost', 'rune', 0x6fd8ff, 1.6), ICE = BST_glow('frost', 'crystal', 0x3a96d8, 0.6);
  look.extra('elem:frost:iceboar:body', 'body', (b) => {
    b.m(RUNE);
    for (const s of [-1, 1]) {
      BST_surf(BST_ICB_T, 0.86, s * 1.25, 0.25, 1.02, MDL_a);
      MDL_elemRune(b, 1, MDL_a.x, MDL_a.y, MDL_a.z, s * MDL_HPI, 0.3, 0.26);
      BST_surf(BST_ICB_T, 0.86, s * 1.3, -0.5, 1.02, MDL_a);
      MDL_elemRune(b, 9, MDL_a.x, MDL_a.y, MDL_a.z, s * MDL_HPI, 0.1, 0.26);
    }
    b.m(ICE);
    const SP = [[0, 0.62, 0.42, 0.08], [0, 0.4, 0.36, 0.075], [0, -0.7, 0.32, 0.07], [0, -0.9, 0.24, 0.06]];
    for (const q of SP) {
      BST_surf(BST_ICB_T, 0.86, 0, q[1], 1.0, MDL_a);
      const y0 = MDL_a.y + (q[1] > 0 ? 0.12 : 0);
      MDL_elemSpike(b, 0, y0, q[1], q[2], q[3], -0.3, 0);
      MDL_elemSpike(b, 0.09, y0 - 0.03, q[1] + 0.06, q[2] * 0.65, q[3] * 0.75, -0.15, 0.55);
      MDL_elemSpike(b, -0.09, y0 - 0.03, q[1] - 0.05, q[2] * 0.6, q[3] * 0.7, -0.45, -0.6);
    }
    for (const s of [-1, 1]) {
      BST_surf(BST_ICB_T, 0.86, s * 0.8, 0.5, 1.0, MDL_a);
      MDL_elemSpike(b, MDL_a.x, MDL_a.y, MDL_a.z, 0.24, 0.05, 0.1, s * 0.8);
    }
  });
  const glow = look.mat('glow', 0x8fe8ff, 0.9), sparkle = look.mat('spark', 0xd2f4ff, 1);
  for (const s of [-1, 1]) look.spr(glow, 'head', s * 0.19, 0.96, 1.12, 0.18, 4);
  for (let i = 0; i < 7; i++) look.spr(sparkle, null, 0.9 + MDL_rnd(i + 5) * 0.2, 0.7 + MDL_rnd(i + 6) * 0.8, -0.1, 0.16, 6, i / 7);
  look.spr(look.mat('smoke', 0xeaf6ff, 0, true), 'head', 0, 0.66, 1.6, 0.5, 7, 0);
  for (let i = 0; i < 4; i++) look.spr(look.mat('smoke', 0xd8eeff, 0, true), null, i % 2 ? 0.25 : -0.25, 0.06, i < 2 ? 0.45 : -0.62, 0.6, 10, i * 0.25, 0.3);
}

// Runen-Titan: golden rune lines carved into the rock skin, glowing eyes, a rune crown and orbiting runes.
function BST_dressTroll(look) {
  const RUNE = BST_glow('rune', 'rune', 0xffc85a, 1.6);
  look.extra('elem:rune:troll:torso', 'spine', (b) => {
    b.m(RUNE);
    MDL_elemRune(b, 3, 0, 2.42, 0.78, 0, 0.35, 0.36);        // chest rune
    MDL_elemRune(b, 8, 0.32, 1.9, 0.68, 0.4, 0.15, 0.24);
    MDL_elemRune(b, 6, -0.34, 1.92, 0.68, -0.4, 0.15, 0.24);
    MDL_elemRune(b, 1, 0, 2.7, -0.66, Math.PI, -0.3, 0.34);  // back rune
                                                             // glowing cracks (same rune material: one draw for the whole torso layer)
    b.tube([0.0, 2.95, 0.38, 0.016, 0.18, 2.75, 0.66, 0.014, 0.3, 2.5, 0.72, 0.012, 0.5, 2.2, 0.62, 0.008], 3, 2, true);
    b.tube([-0.1, 2.95, 0.4, 0.016, -0.25, 2.7, 0.62, 0.014, -0.42, 2.4, 0.66, 0.01], 3, 2, true);
    b.tube([0.6, 2.6, -0.4, 0.014, 0.3, 2.85, -0.62, 0.012, -0.1, 2.75, -0.7, 0.01, -0.5, 2.5, -0.55, 0.008], 3, 2, true);
  });
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R';
    look.extra('elem:rune:troll:fore' + n, 'el' + n, (b) => {
      b.m(RUNE);
      MDL_elemRune(b, 4 + (s > 0 ? 0 : 1), s * 1.0, 1.5, 0.56, 0, 0.1, 0.2);
      b.ring(0.2, 0.014, s * 0.99, 1.2, 0.39, 0.1, 0, 0, 12, 3);
      for (let i = 0; i < 2; i++) b.ring(0.235 - i * 0.015, 0.013, s * (0.985 + i * 0.004), 1.7 - i * 0.12, 0.315 + i * 0.016, 0.12, 0, 0, 12, 3);   // rune bands below the elbow
    });
  }
  look.extra('elem:rune:troll:head', 'head', (b) => {
    b.m(RUNE);                                               // floating-free rune crown resting on the brow
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.6;
      b.box(0.03, 0.12 + (i % 2) * 0.06, 0.02, Math.sin(a) * 0.3, 3.12 + (i % 2) * 0.03, 0.66 + Math.cos(a) * 0.26, -0.2, a, 0);
    }
    b.ring(0.3, 0.014, 0, 3.06, 0.66, 0.15, 0, 0, 14, 3);
  });
  const eye = look.mat('glow', 0xffd27a, 1), halo = look.mat('glow', 0xffb040, 0.45);
  for (const s of [-1, 1]) {
    look.spr(eye, 'head', s * 0.11, 2.9, 0.99, 0.18, 4);
    look.spr(halo, 'head', s * 0.11, 2.9, 0.98, 0.42, 4);
  }
  const R = [look.mat('rune1', 0xffd27a, 0.9), look.mat('rune4', 0xffc85a, 0.9), look.mat('rune7', 0xffe0a0, 0.9)];
  for (let i = 0; i < 8; i++) look.spr(R[i % 3], null, 1.45, 1.2 + (i % 3) * 0.6, 0, 0.36, 14, i / 8);
}

BST_ELK.dress = { nature: BST_dressElk };
BST_SAB.dress = { fire: BST_dressSabre };
BST_PAN.dress = { shadow: BST_dressPanther };
BST_GRF.dress = { thunder: BST_dressGriffin };
BST_ICB.dress = { frost: BST_dressIceboar };
BST_makeTroll.dress = { rune: BST_dressTroll };
BST_makeTroll.elemClass = function (elem, part, m) {
  const M = BST_mats();
  if (elem !== 'rune') return undefined;
  if (m === M.trlSkin) return 'coat';
  if (m === M.trlStone || m === M.trlMoss) return 'dark';
  if (m === M.trlEye) return 'eye';
  if (m === M.trlTusk) return 'tusk';
  return null;
};

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Registry read by Models.createCreature (30-models dispatch: own MDL_SPECIES → MDL_BEASTS → deer)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MDL_BEASTS = {
  elk: BST_ELK, sabretooth: BST_SAB, panther: BST_PAN, griffin: BST_GRF, iceboar: BST_ICB, troll: BST_makeTroll
};
