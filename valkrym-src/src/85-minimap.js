// VALKRYM — 85-minimap.js
// Round bronze-framed minimap: a pre-rendered "Viking sea chart" of the whole island (offscreen canvas), scrolled
// north-up under the player, plus live markers (companions, beasts, boats, beds, fires, runestones, dock).
// v2 – Kattegat (CONTRACT §19.10): village ink on the chart (palisade, pier, longships), the golden village emblem,
// the rumour marker of the hunted alpha beast, treasure chests.
// TAG for private top-level helpers: MAP_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Layout (all drawing happens in a logical 220 × 220 space; the backing store may be larger on HiDPI screens)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MAP_TAU = Math.PI * 2;
const MAP_LOGICAL = 220;                // logical edge of the widget
const MAP_C = 110;                      // centre
const MAP_R_OUT = 107.4;                // outer edge of the bronze ring
const MAP_R_BAND_OUT = 104.9;           // engraved band (recessed channel) …
const MAP_R_BAND_IN = 95.3;
const MAP_R_IN = 90.2;                  // inner lip of the ring (edge of the visible chart)
const MAP_R_MAP = 91.2;                 // clip radius of the chart (slightly under the lip)
const MAP_R_RUNE = 100.1;               // centre line of the inscription
const MAP_BASE_N = 768;                 // base chart resolution (px) covering WORLD_SIZE
const MAP_VIEW_RADIUS = 130;            // visible radius (m) at zoom 1
const MAP_WILD_RANGE = 70;              // wild animals are only sensed this far (m)
const MAP_INTERVAL = 1 / 15;            // redraw period (s)
const MAP_CONE_LEN = 44;                // length of the view cone (logical px)
const MAP_RIM_MAX = 14;                 // max. rim arrows per frame
const MAP_ZOOM_MIN = 0.5;
const MAP_ZOOM_MAX = 3;
const MAP_SHORE = WATER_LEVEL - 0.15;   // same threshold as world.isWater()
const MAP_DEEP_R = 11, MAP_DEEP_G = 24, MAP_DEEP_B = 36;
const MAP_COL_DEEP = 'rgb(11,24,36)';   // open sea (also everything beyond the chart)

// marker palette (constant strings → nothing is allocated while drawing)
const MAP_INK = '#140c06';
const MAP_COL_TAMED = '#8be67e';
const MAP_COL_TAMED_EDGE = '#0b2a10';
const MAP_COL_DANGER = '#ee4a3a';
const MAP_COL_DANGER_EDGE = '#2c0605';
const MAP_COL_ALERT = '#ff6a54';
const MAP_COL_WILD = '#d9c9a6';
const MAP_COL_SLEEP = '#b98cf2';
const MAP_COL_SLEEP_EDGE = '#1e0c34';
const MAP_COL_BOAT = '#68b8f4';
const MAP_COL_BOAT_HI = '#d4ecff';
const MAP_COL_BOAT_EDGE = '#06182a';
const MAP_COL_SHIP = '#6a4420';         // world map: the legend's brown karve
const MAP_COL_SHIP_SAIL = '#e4d3a6';
const MAP_COL_SHIP_EDGE = '#24160a';
const MAP_WM_NUDGE = 18;                // world map: small POIs under the player arrow move out to this ring (px × g)
const MAP_COL_BED = '#f3e1b2';
const MAP_COL_HOME = '#ffd35a';
const MAP_COL_FIRE = '#ffc266';
const MAP_COL_FIRE_CORE = '#fff1c4';
const MAP_COL_RUNE_BLUE = '#a6e2ff';
const MAP_COL_RUNE_ORANGE = '#ffc089';
const MAP_COL_RUNE_READ = '#a89c86';
const MAP_COL_DOCK = '#dfe8ee';
const MAP_COL_NIGHT = '#040918';
const MAP_COL_FOUND = 'rgba(96,64,34,0.92)';
const MAP_COL_FOUND_EDGE = 'rgba(22,12,5,0.85)';
const MAP_COL_PALISADE = 'rgba(52,32,16,0.95)';
const MAP_COL_SHADOW = 'rgba(0,0,0,0.45)';
const MAP_COL_ARROW_L = '#fff3c8';
const MAP_COL_ARROW_R = '#e2ae48';
const MAP_COL_ARROW_DEAD_L = '#b9b4aa';
const MAP_COL_ARROW_DEAD_R = '#7d786e';
// v2 – Kattegat: village emblem, rumour marker, treasure chests
const MAP_COL_VILLAGE = '#f4bf3e';      // emblem gold (rim, helmet, pointer)
const MAP_COL_VILLAGE_HI = '#fff0b4';
const MAP_COL_VILLAGE_LO = '#9a6a1a';
const MAP_COL_BADGE = '#1b1611';        // dark face of the badge (same as the `village` icon)
const MAP_COL_RUMOR = '#ffb648';        // red-gold marker of the alpha beast a rumour points to
const MAP_COL_RUMOR_BONE = '#ffe2a0';
const MAP_COL_RUMOR_EDGE = '#3a0a04';
const MAP_COL_RUMOR_EYE = '#e2301c';
const MAP_COL_BAG = '#9a6634';          // v6 (§23.18): loot bags (leather sack)
const MAP_COL_BAG_HI = '#c48a4c';
const MAP_COL_BAG_EDGE = '#24140a';
const MAP_COL_BAG_TIE = '#e2bd62';
const MAP_COL_CHEST = '#a8652c';
const MAP_COL_CHEST_LID = '#c98a44';
const MAP_COL_CHEST_GOLD = '#ffd35a';
const MAP_VIL_R = 7.1;                  // radius of the emblem's gold rim (logical px; the home icon is ≈ 5)
const MAP_VIL_LIM = MAP_R_IN - 9.6;     // an emblem centred further out than this is clamped (it stays inside the lip)
const MAP_RUMOR_LIM = MAP_R_IN - 12;    // ditto for the rumour marker (room for its pulse ring and pointer)

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Rune glyphs (elder-futhark style), built from straight strokes.
// Each glyph = list of polylines [x0, y0, x1, y1, …] in a unit box: x −1..1 (half width), y −1 (top) .. 1 (foot).
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MAP_RUNES = {
  f: [[-0.45, 1, -0.45, -1], [-0.45, 0.05, 0.7, -0.5], [-0.45, -0.5, 0.7, -1]],
  u: [[-0.55, 1, -0.55, -1, 0.55, -0.25, 0.55, 1]],
  a: [[-0.45, 1, -0.45, -1, 0.6, -0.45], [-0.45, -0.4, 0.6, 0.15]],
  r: [[-0.45, 1, -0.45, -1, 0.5, -0.5, -0.45, 0, 0.55, 1]],
  k: [[0.5, -0.7, -0.45, 0, 0.5, 0.7]],
  g: [[-0.65, -1, 0.65, 1], [0.65, -1, -0.65, 1]],
  w: [[-0.4, 1, -0.4, -1, 0.55, -0.5, -0.4, 0]],
  h: [[-0.55, -1, -0.55, 1], [0.55, -1, 0.55, 1], [-0.55, -0.35, 0.55, 0.35]],
  n: [[0, -1, 0, 1], [-0.6, -0.4, 0.6, 0.2]],
  i: [[0, -1, 0, 1]],
  j: [[0.15, -0.95, -0.55, -0.4, 0.15, 0.15], [-0.15, -0.15, 0.55, 0.4, -0.15, 0.95]],
  s: [[0.5, -1, -0.5, -0.35, 0.5, 0.3, -0.5, 1]],
  t: [[0, 1, 0, -1], [-0.7, -0.35, 0, -1, 0.7, -0.35]],
  e: [[-0.6, 1, -0.6, -1, 0, -0.4, 0.6, -1, 0.6, 1]],
  m: [[-0.6, 1, -0.6, -1, 0.6, -0.15], [0.6, 1, 0.6, -1, -0.6, -0.15]],
  l: [[-0.35, 1, -0.35, -1, 0.55, -0.4]],
  d: [[-0.65, 1, -0.65, -1, 0.65, 1, 0.65, -1, -0.65, 1]],
  o: [[-0.6, 1, 0.6, -0.3, 0, -1, -0.6, -0.3, 0.6, 1]],
  y: [[0, 1, 0, -1], [-0.65, -1, 0, -0.2, 0.65, -1]]
};

// One word per quadrant of the ring (clockwise from north): N→O, O→S, S→W, W→N. '.' = word divider.
const MAP_INSCRIPTION = ['walkrym', 'nordmeer', 'fjordland', 'saga.heim'];
const MAP_CARDINALS = ['N', 'O', 'S', 'W'];

// Adds a rune glyph to the current path. (cx, cy) centre, hw / hh half extents, rot: 0 = upright.
function MAP_glyphPath(ctx, glyph, cx, cy, hw, hh, rot) {
  const co = Math.cos(rot), si = Math.sin(rot);
  for (let p = 0; p < glyph.length; p++) {
    const line = glyph[p];
    for (let q = 0; q < line.length; q += 2) {
      const lx = line[q] * hw, ly = line[q + 1] * hh;
      const x = cx + lx * co - ly * si, y = cy + lx * si + ly * co;
      if (q === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Base chart (built once): heights + biomes → hand-drawn looking parchment chart
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MAP_BIOME_ID = { ocean: 0, beach: 1, meadow: 2, forest: 3, tundra: 4, mountain: 5 };
// r, g, b per biome id (id 0 = sea nodes next to land: blended like beach so that shores get no dark fringe)
const MAP_BIOME_RGB = [
  200, 176, 124,
  200, 176, 124,      // beach
  148, 146, 92,       // meadow
  86, 102, 64,        // forest
  210, 214, 208,      // tundra
  134, 126, 114       // mountain
];

function MAP_hash(i, j) {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// aux (optional, v4): receives the terrain node grid { H, B, BN } (heights, biome ids, nodes per axis) so that the
// fog's land mask and the world map's label anchors need no second terrain sampling.
function MAP_buildBase(world, N, aux) {
  const cv = document.createElement('canvas');
  cv.width = N; cv.height = N;
  const ctx = cv.getContext('2d');
  const half = WORLD_SIZE * 0.5, step = WORLD_SIZE / N;

  // 1) terrain nodes on a grid of twice the pixel pitch: height, gradient, biome. Pixels interpolate between the
  //    nodes, so lines stay crisp at full resolution while the (expensive) terrain function runs only N²/4 times.
  const BS = 2, BN = ((N / BS) | 0) + 1, cstep = step * BS;
  const H = new Float32Array(BN * BN), GX = new Float32Array(BN * BN), GZ = new Float32Array(BN * BN);
  const B = new Uint8Array(BN * BN), NZ = new Float32Array(BN * BN);
  let k = 0;
  for (let bj = 0; bj < BN; bj++) {
    const z = -half + bj * cstep;
    for (let bi = 0; bi < BN; bi++, k++) {
      const x = -half + bi * cstep;
      const h = world.getHeight(x, z);
      H[k] = h === h ? h : -40;
      NZ[k] = valueNoise2(x * 0.023, z * 0.023, 77);                         // low-frequency parchment blotches
      if (H[k] < -3) continue;                                               // clearly sea (biome id 0)
      const id = MAP_BIOME_ID[world.getBiome(x, z)];
      B[k] = id === undefined ? 2 : id;
    }
  }
  const inv2 = 1 / (2 * cstep);
  for (let bj = 0; bj < BN; bj++) {
    const jm = (bj > 0 ? bj - 1 : 0) * BN, jp = (bj < BN - 1 ? bj + 1 : BN - 1) * BN, row = bj * BN;
    for (let bi = 0; bi < BN; bi++) {
      GX[row + bi] = (H[row + (bi < BN - 1 ? bi + 1 : bi)] - H[row + (bi > 0 ? bi - 1 : 0)]) * inv2;
      GZ[row + bi] = (H[jp + bi] - H[jm + bi]) * inv2;
    }
  }
  // let land biomes bleed two nodes into the sea (cliff coasts keep their rock / snow colour up to the waterline)
  for (let pass = 0; pass < 2; pass++) {
    const src = B.slice();
    for (let bj = 1; bj < BN - 1; bj++) {
      for (let bi = 1; bi < BN - 1; bi++) {
        const o = bj * BN + bi;
        if (src[o] !== 0) continue;
        B[o] = src[o - 1] || src[o + 1] || src[o - BN] || src[o + BN] || src[o - BN - 1] || src[o - BN + 1] || src[o + BN - 1] || src[o + BN + 1];
      }
    }
  }

  // 2) pixels
  const img = ctx.createImageData(N, N), D = img.data, PAL = MAP_BIOME_RGB;
  const EX = 1.9;                                        // relief exaggeration
  const LX = -0.545, LY = 0.638, LZ = -0.545;            // light from the north-west
  let o = 0;
  for (let j = 0; j < N; j++) {
    const z = -half + (j + 0.5) * step;
    const v = (j + 0.5) / BS, b0j = Math.min(v | 0, BN - 2), fv = v - b0j;
    const az = Math.abs(z) / half;
    for (let i = 0; i < N; i++) {
      const x = -half + (i + 0.5) * step;
      const u = (i + 0.5) / BS, b0 = Math.min(u | 0, BN - 2), fu = u - b0;
      const q00 = b0j * BN + b0, q10 = q00 + 1, q01 = q00 + BN, q11 = q01 + 1;
      const w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
      const h = H[q00] * w00 + H[q10] * w10 + H[q01] * w01 + H[q11] * w11;
      const gx = GX[q00] * w00 + GX[q10] * w10 + GX[q01] * w01 + GX[q11] * w11;
      const gz = GZ[q00] * w00 + GZ[q10] * w10 + GZ[q01] * w01 + GZ[q11] * w11;
      const gm = Math.sqrt(gx * gx + gz * gz);
      const pxPerM = 1 / ((gm + 0.012) * step);           // height difference → approx. distance in px
      const dpx = (h - MAP_SHORE) * pxPerM;               // signed distance to the shoreline (px, + = inland)
      const n1 = NZ[q00] * w00 + NZ[q10] * w10 + NZ[q01] * w01 + NZ[q11] * w11;
      const grain = MAP_hash(i, j);
      let r, g, b;
      if (h < MAP_SHORE) {
        // ── fjord water: depth shaded, with "water lining" along the coast ──
        const d = MAP_SHORE - h;
        const t = d / (d + 5.2);
        r = 54 + (MAP_DEEP_R - 54) * t; g = 94 + (MAP_DEEP_G - 94) * t; b = 100 + (MAP_DEEP_B - 100) * t;
        const mul = 0.9 + 0.2 * n1 + (grain - 0.5) * 0.05;
        r *= mul; g *= mul; b *= mul;
        let l = 1 - Math.abs(d - 2.6) * pxPerM / 0.8;
        if (l > 0) { l *= 0.3; r += (156 - r) * l; g += (196 - g) * l; b += (192 - b) * l; }
        l = 1 - Math.abs(d - 7) * pxPerM / 0.8;
        if (l > 0) { l *= 0.15; r += (156 - r) * l; g += (196 - g) * l; b += (192 - b) * l; }
        // ink shadow right outside the coast line
        let cd = 1 - Math.abs(dpx + 1.2) / 1.6;
        if (cd > 0) { cd = 1 - 0.62 * cd; r *= cd; g *= cd; b *= cd; }
      } else {
        // ── land: blended biome colour, altitude tint, hill shading, contour ink, parchment ──
        const n00 = B[q00] * 3, n10 = B[q10] * 3, n01 = B[q01] * 3, n11 = B[q11] * 3;
        r = PAL[n00] * w00 + PAL[n10] * w10 + PAL[n01] * w01 + PAL[n11] * w11;
        g = PAL[n00 + 1] * w00 + PAL[n10 + 1] * w10 + PAL[n01 + 1] * w01 + PAL[n11 + 1] * w11;
        b = PAL[n00 + 2] * w00 + PAL[n10 + 2] * w10 + PAL[n01 + 2] * w01 + PAL[n11 + 2] * w11;
        if (h > 44) {                                     // snow caps
          let t = (h - 44) / 30; t = t > 1 ? 1 : t; t = t * t * (3 - 2 * t) * 0.85;
          r += (228 - r) * t; g += (232 - g) * t; b += (234 - b) * t;
        }
        const nx = -gx * EX, nz = -gz * EX;
        let s = (nx * LX + LY + nz * LZ) / (Math.sqrt(nx * nx + 1 + nz * nz) * LY);
        s = s < 0.42 ? 0.42 : (s > 1.5 ? 1.5 : s);
        let f = (1 + (s - 1) * 0.85) * (1 + (h > 44 ? 44 : h) * 0.0022);
        if (h > 5) {                                      // contour lines every 14 m, drawn in sepia ink
          const lv = h / 14;
          const c = 1 - Math.abs(lv - Math.round(lv)) * 14 * pxPerM / 0.75;
          if (c > 0) f *= 1 - 0.2 * c;
        }
        f *= 0.88 + 0.24 * n1 + (grain - 0.5) * 0.08;     // blotchy parchment + paper grain
        r *= f * 1.05; g *= f; b *= f * 0.9;              // warm tint
        let cb = 1 - Math.abs(dpx - 0.8) / 1.1;           // thin bright coast outline
        if (cb > 0) { cb *= 0.92; r += (244 - r) * cb; g += (230 - g) * cb; b += (190 - b) * cb; }
      }
      // fade the chart's border into the open-sea colour (no visible edge when the view leaves the chart)
      const ax = Math.abs(x) / half, e = ax > az ? ax : az;
      if (e > 0.9) {
        let t = (e - 0.9) / 0.095; t = t > 1 ? 1 : t; t = t * t * (3 - 2 * t);
        r += (MAP_DEEP_R - r) * t; g += (MAP_DEEP_G - g) * t; b += (MAP_DEEP_B - b) * t;
      }
      D[o++] = r; D[o++] = g; D[o++] = b; D[o++] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // 3) ink details drawn by "hand": trees, peaks, snow drifts, grass, waves
  const rng = new SeededRNG(40515);
  const nodeAt = (px, py) => Math.min(BN - 1, Math.max(0, Math.round(py / BS))) * BN + Math.min(BN - 1, Math.max(0, Math.round(px / BS)));
  const biomeAt = (px, py) => B[nodeAt(px, py)];
  const heightAt = (px, py) => H[nodeAt(px, py)];
  const lo = N * 0.06, hi = N * 0.94;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // sea: sparse little wave strokes
  ctx.strokeStyle = 'rgba(160,200,204,0.17)';
  ctx.lineWidth = 1;
  for (let y = lo; y < hi; y += 23) {
    ctx.beginPath();
    for (let x = lo; x < hi; x += 27) {
      const px = x + rng.range(-9, 9), py = y + rng.range(-8, 8);
      if (rng.next() < 0.35 || heightAt(px, py) > -7 || heightAt(px + 5, py) > -5 || heightAt(px - 5, py) > -5) continue;
      ctx.moveTo(px - 4.5, py);
      ctx.quadraticCurveTo(px - 2.2, py - 2.2, px, py);
      ctx.quadraticCurveTo(px + 2.2, py + 2.2, px + 4.5, py);
    }
    ctx.stroke();
  }

  // forest: tiny firs (dark triangle + lit left flank); filled row by row (huge single paths rasterise slowly)
  const firs = [];
  ctx.fillStyle = 'rgba(30,48,28,0.62)';
  for (let y = lo; y < hi; y += 5.2) {
    ctx.beginPath();
    for (let x = lo; x < hi; x += 5.2) {
      const px = x + rng.range(-2.2, 2.2), py = y + rng.range(-2.2, 2.2);
      if (rng.next() < 0.3) continue;
      const q = nodeAt(px, py);
      if (B[q] !== 3 || H[q] < 0.6 || H[q] > 46) continue;
      const sz = rng.range(0.8, 1.25);
      ctx.moveTo(px, py - 2.3 * sz); ctx.lineTo(px + 1.6 * sz, py + 1.5 * sz); ctx.lineTo(px - 1.6 * sz, py + 1.5 * sz);
      ctx.closePath();
      firs.push(px, py, sz);
    }
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(150,170,110,0.3)';
  ctx.lineWidth = 0.7;
  for (let q = 0; q < firs.length;) {
    ctx.beginPath();
    for (let e = Math.min(firs.length, q + 600); q < e; q += 3) {
      ctx.moveTo(firs[q], firs[q + 1] - 2.3 * firs[q + 2]);
      ctx.lineTo(firs[q] - 1.6 * firs[q + 2], firs[q + 1] + 1.5 * firs[q + 2]);
    }
    ctx.stroke();
  }

  // mountains / high ground: little ridge marks with a shaded flank
  ctx.strokeStyle = 'rgba(46,34,24,0.6)';
  ctx.lineWidth = 1;
  for (let y = lo; y < hi; y += 11) {
    ctx.beginPath();
    for (let x = lo; x < hi; x += 12) {
      const px = x + rng.range(-4, 4), py = y + rng.range(-4, 4);
      const hh = heightAt(px, py);
      if (rng.next() < 0.3 || (biomeAt(px, py) !== 5 && hh < 40) || hh < 2) continue;
      const sz = rng.range(0.85, 1.5);
      ctx.moveTo(px - 3.6 * sz, py + 2.2 * sz); ctx.lineTo(px, py - 2.6 * sz); ctx.lineTo(px + 3.6 * sz, py + 2.2 * sz);
      ctx.moveTo(px, py - 2.6 * sz); ctx.lineTo(px + 0.9 * sz, py + 0.2 * sz); ctx.lineTo(px + 0.2 * sz, py + 2.2 * sz);
    }
    ctx.stroke();
  }

  // tundra: short snow-drift dashes
  ctx.strokeStyle = 'rgba(110,132,146,0.42)';
  ctx.lineWidth = 0.9;
  for (let y = lo; y < hi; y += 9) {
    ctx.beginPath();
    for (let x = lo; x < hi; x += 10) {
      const px = x + rng.range(-4, 4), py = y + rng.range(-4, 4);
      if (rng.next() < 0.5 || biomeAt(px, py) !== 4 || heightAt(px, py) < 1 || heightAt(px, py) > 40) continue;
      const w = rng.range(1.4, 3);
      ctx.moveTo(px - w, py); ctx.lineTo(px + w, py - 0.5);
    }
    ctx.stroke();
  }

  // meadow: grass ticks
  ctx.strokeStyle = 'rgba(64,76,38,0.42)';
  ctx.lineWidth = 0.8;
  for (let y = lo; y < hi; y += 9) {
    ctx.beginPath();
    for (let x = lo; x < hi; x += 9) {
      const px = x + rng.range(-4, 4), py = y + rng.range(-4, 4);
      if (rng.next() < 0.62 || biomeAt(px, py) !== 2 || heightAt(px, py) < 1) continue;
      ctx.moveTo(px - 1.3, py - 1.6); ctx.lineTo(px, py); ctx.lineTo(px + 1.3, py - 1.6);
    }
    ctx.stroke();
  }

  // 4) freshwater springs: small light ponds with a bright rim
  const springs = world.springs;
  if (springs) {
    for (let q = 0; q < springs.length; q++) {
      const sp = springs[q];
      if (!sp || !sp.pos) continue;
      const px = (sp.pos.x + half) / step, py = (sp.pos.z + half) / step;
      const pr = Math.max(2.6, (sp.radius || 7) / step);
      ctx.fillStyle = 'rgba(20,12,6,0.5)';
      ctx.beginPath(); ctx.arc(px, py, pr + 1.4, 0, MAP_TAU); ctx.fill();
      const gr = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, 0, px, py, pr);
      gr.addColorStop(0, '#9fd8e2'); gr.addColorStop(1, '#3f8c9c');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(px, py, pr, 0, MAP_TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(236,246,240,0.85)';
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(px, py, pr, 0, MAP_TAU); ctx.stroke();
    }
  }

  // 5) the ruined dock: a narrow raised strip running out into the sea → drawn as a plank walk
  const dock = world.dock && world.dock.pos;
  if (dock && dock.x === dock.x && dock.z === dock.z) {
    // walk out to the end of the deck, then back up the beach for as long as the deck stands above its surroundings
    const raised = (z) => {
      const hc = world.getHeight(dock.x, z);
      return hc >= MAP_SHORE && hc - Math.max(world.getHeight(dock.x - 5, z), world.getHeight(dock.x + 5, z)) > 0.4;
    };
    let z1 = dock.z;
    while (z1 < dock.z + 90 && world.getHeight(dock.x, z1 + 1) >= MAP_SHORE) z1 += 1;
    let z0 = z1;
    while (z0 > dock.z - 90 && raised(z0 - 1)) z0 -= 1;
    if (z1 - z0 > 3) {
      const px = (dock.x + half) / step, y0 = (z0 + half) / step, y1 = (z1 + half) / step;
      const w = Math.max(2.2, 3.4 / step);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(20,12,6,0.9)';
      ctx.lineWidth = w + 1.6;
      ctx.beginPath(); ctx.moveTo(px, y0); ctx.lineTo(px, y1 + 0.8); ctx.stroke();
      ctx.strokeStyle = '#a5845a';
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(px, y0); ctx.lineTo(px, y1); ctx.stroke();
      ctx.strokeStyle = 'rgba(40,24,10,0.75)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let y = y0 + 2; y < y1; y += 3) { ctx.moveTo(px - w * 0.5, y); ctx.lineTo(px + w * 0.5, y); }
      ctx.stroke();
    }
  }

  // 6) the trading village (v2): palisade ring, pier, moored longships
  MAP_inkVillage(ctx, world.village, N);
  if (aux) { aux.H = H; aux.B = B; aux.BN = BN; }
  return cv;
}

// A deck seen from above (base-chart pixels): ink edge, planks, cross seams along the longer side.
function MAP_plankRect(ctx, x0, y0, x1, y1) {
  if (x1 < x0) { const t = x0; x0 = x1; x1 = t; }
  if (y1 < y0) { const t = y0; y0 = y1; y1 = t; }
  const w = x1 - x0, h = y1 - y0;
  if (!(w > 0.2) || !(h > 0.2) || !(w < 4000) || !(h < 4000)) return;
  ctx.fillStyle = 'rgba(20,12,6,0.9)';
  ctx.fillRect(x0 - 0.8, y0 - 0.8, w + 1.6, h + 1.6);
  ctx.fillStyle = '#a5845a';
  ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = 'rgba(232,206,160,0.35)';                // sunlit western / northern edge
  if (h >= w) ctx.fillRect(x0, y0, Math.min(0.8, w * 0.3), h); else ctx.fillRect(x0, y0, w, Math.min(0.8, h * 0.3));
  ctx.strokeStyle = 'rgba(40,24,10,0.75)';
  ctx.lineWidth = 0.8;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  if (h >= w) { for (let y = y0 + 2; y < y1 - 0.6; y += 3) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); } }
  else { for (let x = x0 + 2; x < x1 - 0.6; x += 3) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); } }
  ctx.stroke();
}

// A moored longship seen from above (base-chart pixels; bow towards local −y after the rotation): double-ended
// clinker hull, keel line, thwarts, mast and a furled striped sail on the yard.
function MAP_inkShip(ctx, cx, cy, yaw, len, beam, alt) {
  const hl = len * 0.5, hb = Math.max(1.5, beam * 0.5);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI - yaw);                               // forward (sin yaw, cos yaw) → local −y
  ctx.beginPath();
  ctx.moveTo(0, -hl);
  ctx.bezierCurveTo(hb * 0.75, -hl * 0.72, hb, -hl * 0.36, hb, 0);
  ctx.bezierCurveTo(hb, hl * 0.4, hb * 0.7, hl * 0.74, 0, hl * 0.96);
  ctx.bezierCurveTo(-hb * 0.7, hl * 0.74, -hb, hl * 0.4, -hb, 0);
  ctx.bezierCurveTo(-hb, -hl * 0.36, -hb * 0.75, -hl * 0.72, 0, -hl);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(20,12,6,0.92)';
  ctx.stroke();
  ctx.fillStyle = '#7b5230';
  ctx.fill();
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = '#c79d62';                             // gunwale
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.lineWidth = 0.6;
  ctx.strokeStyle = 'rgba(32,18,8,0.8)';                   // keel + thwarts
  ctx.beginPath();
  ctx.moveTo(0, -hl * 0.8); ctx.lineTo(0, hl * 0.78);
  for (let q = -2; q <= 2; q++) {
    if (q === 0) continue;
    const y = q * hl * 0.24, w = hb * (1 - 0.12 * q * q) - 0.5;
    ctx.moveTo(-w, y); ctx.lineTo(w, y);
  }
  ctx.stroke();
  const yw = hb + 1.1;                                     // the yard with the furled sail, a little wider than the hull
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(20,12,6,0.9)';
  ctx.beginPath(); ctx.moveTo(-yw, -hl * 0.06); ctx.lineTo(yw, -hl * 0.06); ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#ece0c4';
  ctx.beginPath(); ctx.moveTo(-yw, -hl * 0.06); ctx.lineTo(yw, -hl * 0.06); ctx.stroke();
  ctx.strokeStyle = alt ? '#3f7fa6' : '#b8402c';           // stripes: one ship red, the other blue
  ctx.setLineDash([yw * 0.4, yw * 0.4]);
  ctx.lineDashOffset = -yw * 0.2;
  ctx.beginPath(); ctx.moveTo(-yw, -hl * 0.06); ctx.lineTo(yw, -hl * 0.06); ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.fillStyle = '#1c1008';                               // mast
  ctx.beginPath(); ctx.arc(0, -hl * 0.06, 0.85, 0, MAP_TAU); ctx.fill();
  ctx.restore();
}

// Inks the trading village (`G.world.village`, CONTRACT §19.6) onto a base chart of N px: trodden ground and the
// palisade ring with its gate gaps, the pier as a plank walk, the two moored longships. Tolerates missing parts.
// Returns true if something was drawn.
function MAP_inkVillage(ctx, v, N) {
  if (!v || !(N > 0)) return false;
  const half = WORLD_SIZE * 0.5, step = WORLD_SIZE / N;
  const fin = Number.isFinite;
  let drawn = false;
  ctx.save();

  // pier(s) first so that the ships and the harbour gate lie on top of the plank ends
  const pier = v.pier;
  if (pier) {
    const n = Array.isArray(pier) ? pier.length : 1;
    for (let i = 0; i < n; i++) {
      const p = Array.isArray(pier) ? pier[i] : pier;
      if (!p || !fin(p.x0) || !fin(p.x1) || !fin(p.z0) || !fin(p.z1)) continue;
      MAP_plankRect(ctx, (p.x0 + half) / step, (p.z0 + half) / step, (p.x1 + half) / step, (p.z1 + half) / step);
      drawn = true;
    }
  }

  const ships = v.ships;
  if (ships && ships.length) {
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (!s || !fin(s.x) || !fin(s.z)) continue;
      const len = clamp(fin(s.length) ? s.length : 24, 6, 60) / step;
      const beam = clamp(fin(s.beam) ? s.beam : 5, 2, 14) / step;
      MAP_inkShip(ctx, (s.x + half) / step, (s.z + half) / step, fin(s.yaw) ? s.yaw : 0, len, Math.max(beam, 3.2), (i & 1) === 1);
      drawn = true;
    }
  }

  if (fin(v.x) && fin(v.z) && v.radius > 2 && v.radius < 200) {
    const cx = (v.x + half) / step, cy = (v.z + half) / step, r = v.radius / step;
    // trodden ground inside the wall
    const gr = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    gr.addColorStop(0, 'rgba(206,178,126,0.42)');
    gr.addColorStop(0.8, 'rgba(196,166,116,0.3)');
    gr.addColorStop(1, 'rgba(150,120,80,0.2)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, MAP_TAU); ctx.fill();

    // gate gaps: the direction of every gate as seen from the centre, sorted so the wall runs from gap to gap
    const gates = v.gates;
    const ang = [];
    if (gates && gates.length) {
      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
        if (!g || !fin(g.x) || !fin(g.z)) continue;
        const dx = g.x - v.x, dz = g.z - v.z;
        if (dx * dx + dz * dz < 1) continue;
        ang.push(Math.atan2(dz, dx));
      }
      ang.sort((a, b) => a - b);
    }
    const gap = Math.min(0.5, 3.6 / v.radius);              // half opening (≈ 5 m clear width + the gate posts)
    ctx.lineCap = 'butt';
    for (let pass = 0; pass < 3; pass++) {
      ctx.lineWidth = pass === 0 ? 3.3 : (pass === 1 ? 1.9 : 0.6);
      ctx.strokeStyle = pass === 0 ? 'rgba(20,12,6,0.88)' : (pass === 1 ? '#6e4a26' : 'rgba(214,172,112,0.75)');
      const rr = pass === 2 ? r - 0.55 : r;                 // pass 2: the lit inner face of the logs
      ctx.beginPath();
      if (!ang.length) ctx.arc(cx, cy, rr, 0, MAP_TAU);
      else {
        for (let i = 0; i < ang.length; i++) {
          const a0 = ang[i] + gap, a1 = (i + 1 < ang.length ? ang[i + 1] : ang[0] + MAP_TAU) - gap;
          if (a1 - a0 < 0.02) continue;
          ctx.moveTo(cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr);
          ctx.arc(cx, cy, rr, a0, a1);
        }
      }
      ctx.stroke();
    }
    // sharpened logs: short ink ticks across the wall
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = 'rgba(24,14,6,0.7)';
    ctx.beginPath();
    const ticks = Math.max(12, Math.round(MAP_TAU * r / 2.6));
    for (let i = 0; i < ticks; i++) {
      const a = (i + 0.5) / ticks * MAP_TAU;
      let open = false;
      for (let q = 0; q < ang.length; q++) {
        let d = a - ang[q];
        d -= Math.round(d / MAP_TAU) * MAP_TAU;
        if (d < gap + 0.03 && d > -gap - 0.03) { open = true; break; }
      }
      if (open) continue;
      const co = Math.cos(a), si = Math.sin(a);
      ctx.moveTo(cx + co * (r - 0.9), cy + si * (r - 0.9));
      ctx.lineTo(cx + co * (r + 0.9), cy + si * (r + 0.9));
    }
    ctx.stroke();
    // gate towers: two stout posts per opening
    for (let q = 0; q < ang.length; q++) {
      for (let side = -1; side <= 1; side += 2) {
        const a = ang[q] + side * gap;
        const gx = cx + Math.cos(a) * r, gy = cy + Math.sin(a) * r;
        ctx.fillStyle = 'rgba(20,12,6,0.92)';
        ctx.beginPath(); ctx.arc(gx, gy, 1.9, 0, MAP_TAU); ctx.fill();
        ctx.fillStyle = '#9a7040';
        ctx.beginPath(); ctx.arc(gx, gy, 1.1, 0, MAP_TAU); ctx.fill();
      }
    }
    drawn = true;
  }
  ctx.restore();
  return drawn;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Frame (built once per backing-store size): bronze ring, engraved runes, cardinal plaques, rivets, glass
// ─────────────────────────────────────────────────────────────────────────────────────────────
function MAP_annulus(ctx, r0, r1) {
  ctx.beginPath();
  ctx.arc(MAP_C, MAP_C, r1, 0, MAP_TAU);
  ctx.moveTo(MAP_C + r0, MAP_C);
  ctx.arc(MAP_C, MAP_C, r0, 0, MAP_TAU, true);
}

function MAP_ringStroke(ctx, r, lw, style) {
  ctx.strokeStyle = style;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(MAP_C, MAP_C, r, 0, MAP_TAU);
  ctx.stroke();
}

// Path of the whole inscription (runes + dividers), shifted by (ox, oy).
function MAP_inscriptionPath(ctx, ox, oy) {
  const pitch = 6.1 * Math.PI / 180, hw = 2.45, hh = 3.75;
  for (let q = 0; q < 4; q++) {
    const word = MAP_INSCRIPTION[q], n = word.length;
    const mid = -Math.PI / 2 + q * Math.PI / 2 + Math.PI / 4;
    for (let c = 0; c < n; c++) {
      const a = mid + (c - (n - 1) / 2) * pitch;
      const cx = MAP_C + ox + Math.cos(a) * MAP_R_RUNE, cy = MAP_C + oy + Math.sin(a) * MAP_R_RUNE;
      const glyph = MAP_RUNES[word[c]];
      if (glyph) MAP_glyphPath(ctx, glyph, cx, cy, hw, hh, a + Math.PI / 2);
      else {                                              // word divider: two stacked pips
        const co = Math.cos(a), si = Math.sin(a);
        ctx.moveTo(cx + co * 1.9 - 0.01, cy + si * 1.9); ctx.lineTo(cx + co * 1.9 + 0.01, cy + si * 1.9);
        ctx.moveTo(cx - co * 1.9 - 0.01, cy - si * 1.9); ctx.lineTo(cx - co * 1.9 + 0.01, cy - si * 1.9);
      }
    }
    // small diamonds fill the rest of the quadrant on both sides of the word
    for (let side = -1; side <= 1; side += 2) {
      for (let e = (n - 1) / 2 + 1.15; e * pitch < 0.56; e += 1.15) {
        const a = mid + side * e * pitch;
        const cx = MAP_C + ox + Math.cos(a) * MAP_R_RUNE, cy = MAP_C + oy + Math.sin(a) * MAP_R_RUNE;
        const co = Math.cos(a), si = Math.sin(a), d = 1.25;
        ctx.moveTo(cx + co * d, cy + si * d); ctx.lineTo(cx - si * d, cy + co * d);
        ctx.lineTo(cx - co * d, cy - si * d); ctx.lineTo(cx + si * d, cy - co * d);
        ctx.closePath();
      }
    }
  }
}

// Polygon of a cardinal plaque in its local frame (x = tangent, y = inward) → current path. `shrink` insets it.
function MAP_plaquePath(ctx, cx, cy, a, north, shrink) {
  const tx = -Math.sin(a), ty = Math.cos(a), ix = -Math.cos(a), iy = -Math.sin(a);
  const pts = north
    ? [-5.6, -7.9, 5.6, -7.9, 8.5, -5.1, 8.5, 3.4, 3.5, 8.3, 0, 12.2, -3.5, 8.3, -8.5, 3.4, -8.5, -5.1]
    : [-5.6, -7.9, 5.6, -7.9, 8.5, -5.1, 8.5, 4.4, 4.9, 8.1, -4.9, 8.1, -8.5, 4.4, -8.5, -5.1];
  ctx.beginPath();
  for (let q = 0; q < pts.length; q += 2) {
    let lx = pts[q], ly = pts[q + 1];
    if (shrink > 0) {
      lx *= 1 - shrink / 8.5;
      ly = (ly - 0.2) * (1 - shrink / 8.2) + 0.2;
      if (north && q === 10) ly -= shrink * 0.9;
    }
    const x = cx + lx * tx + ly * ix, y = cy + lx * ty + ly * iy;
    if (q === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function MAP_rivet(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(24,10,2,0.6)';
  ctx.beginPath(); ctx.arc(x + 0.25, y + 0.35, r + 0.65, 0, MAP_TAU); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, 0, x, y, r);
  g.addColorStop(0, '#fff2cf'); g.addColorStop(0.45, '#d29c52'); g.addColorStop(1, '#5a3412');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, MAP_TAU); ctx.fill();
}

function MAP_buildFrame(px) {
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = px;
  const ctx = cv.getContext('2d');
  const s = px / MAP_LOGICAL, C = MAP_C;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  const rng = new SeededRNG(8517);
  let g;

  // ── glass over the chart: recessed vignette + faint sheen ──
  g = ctx.createRadialGradient(C, C, MAP_R_IN * 0.6, C, C, MAP_R_IN + 1.2);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.7, 'rgba(3,5,10,0.14)');
  g.addColorStop(0.93, 'rgba(2,3,8,0.46)');
  g.addColorStop(1, 'rgba(1,2,5,0.78)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(C, C, MAP_R_IN + 1.2, 0, MAP_TAU); ctx.fill();
  g = ctx.createLinearGradient(C - 62, C - 78, C + 6, C + 14);
  g.addColorStop(0, 'rgba(255,246,220,0.13)');
  g.addColorStop(0.55, 'rgba(255,246,220,0.03)');
  g.addColorStop(1, 'rgba(255,246,220,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(C, C, MAP_R_IN + 1, 0, MAP_TAU); ctx.fill();

  // ── ring body with a soft drop shadow ──
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 2.2 * s;
  ctx.shadowOffsetY = 0.7 * s;
  g = ctx.createLinearGradient(C - 78, C - 78, C + 78, C + 78);
  g.addColorStop(0, '#f1cd90');
  g.addColorStop(0.2, '#c08a48');
  g.addColorStop(0.5, '#8c5e2c');
  g.addColorStop(0.8, '#5a3818');
  g.addColorStop(1, '#94683a');
  ctx.fillStyle = g;
  MAP_annulus(ctx, MAP_R_IN, MAP_R_OUT);
  ctx.fill();
  ctx.restore();

  // anisotropic sheen (brushed metal) where the browser supports conic gradients
  if (typeof ctx.createConicGradient === 'function') {
    g = ctx.createConicGradient(-Math.PI * 0.75, C, C);
    g.addColorStop(0, 'rgba(255,238,196,0.30)');
    g.addColorStop(0.12, 'rgba(255,238,196,0.02)');
    g.addColorStop(0.27, 'rgba(24,10,0,0.20)');
    g.addColorStop(0.4, 'rgba(255,226,170,0.10)');
    g.addColorStop(0.5, 'rgba(20,8,0,0.30)');
    g.addColorStop(0.62, 'rgba(255,226,170,0.07)');
    g.addColorStop(0.76, 'rgba(24,10,0,0.16)');
    g.addColorStop(0.9, 'rgba(255,238,196,0.05)');
    g.addColorStop(1, 'rgba(255,238,196,0.30)');
    ctx.fillStyle = g;
    MAP_annulus(ctx, MAP_R_IN, MAP_R_OUT);
    ctx.fill();
  }

  // recessed inscription channel
  ctx.fillStyle = 'rgba(34,16,4,0.36)';
  MAP_annulus(ctx, MAP_R_BAND_IN, MAP_R_BAND_OUT);
  ctx.fill();

  // hammered / pitted surface + verdigris in the channel (clipped to the ring)
  ctx.save();
  MAP_annulus(ctx, MAP_R_IN, MAP_R_OUT);
  ctx.clip();
  for (let q = 0; q < 620; q++) {
    const a = rng.next() * MAP_TAU, rr = rng.range(MAP_R_IN, MAP_R_OUT);
    const x = C + Math.cos(a) * rr, y = C + Math.sin(a) * rr, t = rng.next();
    ctx.fillStyle = t < 0.45 ? 'rgba(255,232,186,0.13)' : (t < 0.9 ? 'rgba(22,9,0,0.17)' : 'rgba(92,150,126,0.2)');
    ctx.beginPath();
    ctx.ellipse(x, y, rng.range(0.3, 1.1), rng.range(0.25, 0.8), a, 0, MAP_TAU);
    ctx.fill();
  }
  for (let q = 0; q < 34; q++) {
    const a = rng.next() * MAP_TAU, rr = rng.range(MAP_R_BAND_IN + 0.5, MAP_R_BAND_OUT - 0.5);
    ctx.fillStyle = 'rgba(84,146,124,' + rng.range(0.07, 0.17).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(C + Math.cos(a) * rr, C + Math.sin(a) * rr, rng.range(1.2, 3.4), rng.range(0.8, 1.8), a + Math.PI / 2, 0, MAP_TAU);
    ctx.fill();
  }
  ctx.restore();

  // bevels: light from the top-left
  const lit = ctx.createLinearGradient(C - 76, C - 76, C + 76, C + 76);
  lit.addColorStop(0, 'rgba(255,244,210,0.95)'); lit.addColorStop(0.45, 'rgba(226,170,96,0.55)'); lit.addColorStop(1, 'rgba(40,20,6,0.85)');
  const unlit = ctx.createLinearGradient(C - 76, C - 76, C + 76, C + 76);
  unlit.addColorStop(0, 'rgba(34,16,4,0.9)'); unlit.addColorStop(0.55, 'rgba(70,40,14,0.6)'); unlit.addColorStop(1, 'rgba(255,230,180,0.75)');
  MAP_ringStroke(ctx, MAP_R_OUT - 0.75, 1.5, lit);                 // outer rim (raised)
  MAP_ringStroke(ctx, MAP_R_BAND_OUT + 0.35, 0.8, unlit);          // step down into the channel
  MAP_ringStroke(ctx, MAP_R_BAND_IN - 0.35, 0.8, lit);             // step up to the inner rim
  MAP_ringStroke(ctx, MAP_R_IN + 2.55, 1.3, lit);                  // inner rim crown
  MAP_ringStroke(ctx, MAP_R_OUT - 0.1, 0.7, 'rgba(18,8,2,0.8)');   // crisp outer edge

  // inner dark groove with a glint on its far lip
  ctx.fillStyle = '#100905';
  MAP_annulus(ctx, MAP_R_IN, MAP_R_IN + 1.9);
  ctx.fill();
  MAP_ringStroke(ctx, MAP_R_IN + 0.3, 0.6, unlit);

  // ── engraved runes: lit lower-right flank first, then the dark cut ──
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,230,176,0.55)';
  ctx.lineWidth = 1.05;
  ctx.beginPath(); MAP_inscriptionPath(ctx, 0.55, 0.6); ctx.stroke();
  ctx.strokeStyle = 'rgba(30,13,3,0.95)';
  ctx.lineWidth = 1.25;
  ctx.beginPath(); MAP_inscriptionPath(ctx, 0, 0); ctx.stroke();

  // ── cardinal plaques N / O / S / W with flanking rivets ──
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 11.5px Georgia, "Times New Roman", "DejaVu Serif", serif';
  for (let q = 0; q < 4; q++) {
    const a = -Math.PI / 2 + q * Math.PI / 2, north = q === 0;
    const cx = C + Math.cos(a) * 99.4, cy = C + Math.sin(a) * 99.4;
    for (let side = -1; side <= 1; side += 2) {
      const ra = a + side * 0.158;
      MAP_rivet(ctx, C + Math.cos(ra) * MAP_R_RUNE, C + Math.sin(ra) * MAP_R_RUNE, 1.55);
    }
    // cast shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 2 * s;
    ctx.shadowOffsetX = 0.5 * s; ctx.shadowOffsetY = 0.8 * s;
    ctx.fillStyle = '#5a3a18';
    MAP_plaquePath(ctx, cx, cy, a, north, 0);
    ctx.fill();
    ctx.restore();
    // gilded body
    g = ctx.createLinearGradient(cx - 9, cy - 9, cx + 9, cy + 9);
    g.addColorStop(0, '#fff0bf'); g.addColorStop(0.4, '#dcae58'); g.addColorStop(1, '#7a4c18');
    ctx.fillStyle = g;
    MAP_plaquePath(ctx, cx, cy, a, north, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(28,12,2,0.85)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    // enamel inlay
    g = ctx.createLinearGradient(cx - 7, cy - 7, cx + 7, cy + 7);
    if (north) { g.addColorStop(0, '#8a2018'); g.addColorStop(1, '#3a0a07'); }
    else { g.addColorStop(0, '#243342'); g.addColorStop(1, '#0b1118'); }
    ctx.fillStyle = g;
    MAP_plaquePath(ctx, cx, cy, a, north, 1.9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,3,0,0.75)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    // letter (upright)
    const lx = cx - Math.cos(a) * 0.2, ly = cy - Math.sin(a) * 0.2 + 4;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillText(MAP_CARDINALS[q], lx + 0.5, ly + 0.7);
    ctx.fillStyle = north ? '#ffe9a8' : '#f2d992';
    ctx.fillText(MAP_CARDINALS[q], lx, ly);
  }
  return cv;
}

// Soft radial glow sprite (logical radius r) in the given colour.
function MAP_glowSprite(s, r, red, green, blue, alpha) {
  const px = Math.max(4, Math.ceil(r * 2 * s));
  const cv = document.createElement('canvas');
  cv.width = px; cv.height = px;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
  const c = 'rgba(' + red + ',' + green + ',' + blue + ',';
  g.addColorStop(0, c + alpha + ')');
  g.addColorStop(0.35, c + (alpha * 0.45).toFixed(3) + ')');
  g.addColorStop(1, c + '0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, px, px);
  return cv;
}

// View cone sprite: a soft wedge pointing up from the bottom-centre of the sprite (logical length len).
function MAP_coneSprite(s, len, halfAngle) {
  const w = Math.ceil(len * 2 * s), h = Math.ceil(len * s);
  const cv = document.createElement('canvas');
  cv.width = Math.max(2, w); cv.height = Math.max(2, h);
  const ctx = cv.getContext('2d');
  ctx.setTransform(s, 0, 0, s, 0, 0);
  const g = ctx.createRadialGradient(len, len, 2, len, len, len);
  g.addColorStop(0, 'rgba(255,244,210,0.27)');
  g.addColorStop(0.55, 'rgba(255,244,210,0.12)');
  g.addColorStop(1, 'rgba(255,240,196,0)');
  ctx.fillStyle = g;
  for (let q = 0; q < 5; q++) {                           // stacked wedges → feathered flanks
    const ha = halfAngle * (1 - q * 0.14);
    ctx.beginPath();
    ctx.moveTo(len, len);
    ctx.arc(len, len, len, -Math.PI / 2 - ha, -Math.PI / 2 + ha);
    ctx.closePath();
    ctx.fill();
  }
  return cv;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Marker glyphs (drawn in logical coordinates with the context's current transform; no allocations)
// ─────────────────────────────────────────────────────────────────────────────────────────────
function MAP_dot(ctx, x, y, r, fill, edge) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, MAP_TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = edge;
  ctx.stroke();
}

function MAP_house(ctx, x, y, k, fill) {
  ctx.beginPath();
  ctx.moveTo(x - 4.8 * k, y - 0.5 * k);
  ctx.lineTo(x, y - 4.9 * k);
  ctx.lineTo(x + 4.8 * k, y - 0.5 * k);
  ctx.lineTo(x + 3.3 * k, y - 0.5 * k);
  ctx.lineTo(x + 3.3 * k, y + 3.9 * k);
  ctx.lineTo(x - 3.3 * k, y + 3.9 * k);
  ctx.lineTo(x - 3.3 * k, y - 0.5 * k);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = MAP_INK;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.fillStyle = MAP_INK;
  ctx.fillRect(x - 0.95 * k, y + 1.1 * k, 1.9 * k, 2.8 * k);
}

// Hull seen from above, bow towards local −y. Expects the context to be rotated/translated already.
function MAP_hull(ctx, k) {
  ctx.beginPath();
  ctx.moveTo(0, -6.2 * k);
  ctx.quadraticCurveTo(3.3 * k, -2.2 * k, 2.7 * k, 2.4 * k);
  ctx.quadraticCurveTo(2.2 * k, 4.9 * k, 0, 5.6 * k);
  ctx.quadraticCurveTo(-2.2 * k, 4.9 * k, -2.7 * k, 2.4 * k);
  ctx.quadraticCurveTo(-3.3 * k, -2.2 * k, 0, -6.2 * k);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.1;
  ctx.strokeStyle = MAP_COL_BOAT_EDGE;
  ctx.stroke();
  ctx.fillStyle = MAP_COL_BOAT;
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = MAP_COL_BOAT_HI;
  ctx.beginPath();
  ctx.moveTo(0, -4.2 * k); ctx.lineTo(0, 4 * k);
  ctx.moveTo(-1.9 * k, 0.4 * k); ctx.lineTo(1.9 * k, 0.4 * k);
  ctx.stroke();
}

// World-map ship glyph (side view, matching the legend's „Karve“): brown hull with curled stems and a cream sail.
// Drawn around (0, 0) in a 24-unit box; the caller translates/scales.
function MAP_shipGlyph(ctx) {
  ctx.save();
  ctx.translate(-12, -12.5);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // ink halo so it reads on blue water and on the parchment
  ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(244, 231, 194, 0.85)';
  ctx.beginPath(); ctx.moveTo(3, 13); ctx.lineTo(21, 13); ctx.lineTo(18, 18); ctx.lineTo(6, 18); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(12, 13); ctx.lineTo(12, 4); ctx.lineTo(17, 11); ctx.lineTo(12, 11); ctx.stroke();
  // stems
  ctx.lineWidth = 1.5; ctx.strokeStyle = MAP_COL_SHIP;
  ctx.beginPath();
  ctx.moveTo(3, 13); ctx.bezierCurveTo(2, 11, 2, 10, 3.5, 8.5);
  ctx.moveTo(21, 13); ctx.bezierCurveTo(22, 11, 22, 10, 20.5, 8.5);
  ctx.stroke();
  // hull
  ctx.beginPath(); ctx.moveTo(3, 13); ctx.lineTo(21, 13); ctx.lineTo(18, 18); ctx.lineTo(6, 18); ctx.closePath();
  ctx.fillStyle = MAP_COL_SHIP; ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = MAP_COL_SHIP_EDGE; ctx.stroke();
  // sail + mast
  ctx.beginPath(); ctx.moveTo(12, 13); ctx.lineTo(12, 4); ctx.lineTo(17, 11); ctx.lineTo(12, 11);
  ctx.fillStyle = MAP_COL_SHIP_SAIL; ctx.fill();
  ctx.lineWidth = 1.1; ctx.strokeStyle = MAP_COL_SHIP_EDGE; ctx.stroke();
  ctx.restore();
}

function MAP_anchor(ctx, x, y, color) {
  for (let pass = 0; pass < 2; pass++) {
    ctx.lineWidth = pass === 0 ? 2.6 : 1.15;
    ctx.strokeStyle = pass === 0 ? MAP_INK : color;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y - 3.5, 1.25, 0, MAP_TAU);
    ctx.moveTo(x, y - 2.2); ctx.lineTo(x, y + 4);
    ctx.moveTo(x - 2.1, y - 1); ctx.lineTo(x + 2.1, y - 1);
    ctx.moveTo(x + 3.4, y + 1.2);
    ctx.arc(x, y + 1.2, 3.4, 0, Math.PI);
    ctx.stroke();
  }
}

function MAP_runeMark(ctx, x, y, color) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  MAP_glyphPath(ctx, MAP_RUNES.o, x, y, 2.5, 3.5, 0);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = MAP_INK;
  ctx.stroke();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = color;
  ctx.stroke();
}

// A burning fire: flickering glow (fl = 0.56..1) + ember dot. small = torch. Resets globalAlpha to 1.
function MAP_fireDot(ctx, glow, mx, my, a, small, fl, night) {
  const gs = (small ? 9 : 15) * (0.9 + 0.35 * night);
  ctx.globalAlpha = a * fl * (0.6 + 0.4 * night);
  ctx.drawImage(glow, mx - gs * 0.5, my - gs * 0.5, gs, gs);
  ctx.globalAlpha = a;
  ctx.beginPath();
  ctx.arc(mx, my, small ? 1.2 : 1.9, 0, MAP_TAU);
  ctx.fillStyle = MAP_COL_FIRE;
  ctx.fill();
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = '#7a2a06';
  ctx.stroke();
  if (!small) {
    ctx.beginPath();
    ctx.arc(mx, my, 0.8, 0, MAP_TAU);
    ctx.fillStyle = MAP_COL_FIRE_CORE;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Small arrow on the rim pointing towards something outside the visible radius. (ux, uy) = unit direction.
function MAP_rimArrow(ctx, ux, uy, color, k) {
  const rr = MAP_R_IN - 6.2;
  const cx = MAP_C + ux * rr, cy = MAP_C + uy * rr;
  ctx.beginPath();
  ctx.moveTo(cx + ux * 4.6 * k, cy + uy * 4.6 * k);
  ctx.lineTo(cx - ux * 2.6 * k - uy * 3.5 * k, cy - uy * 2.6 * k + ux * 3.5 * k);
  ctx.lineTo(cx - ux * 0.9 * k, cy - uy * 0.9 * k);
  ctx.lineTo(cx - ux * 2.6 * k + uy * 3.5 * k, cy - uy * 2.6 * k - ux * 3.5 * k);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = MAP_INK;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
}

// Wedge that grows out of a clamped badge towards (ux, uy): "it lies further that way". r = radius of the badge,
// t = 0..1 how far the wedge is out.
function MAP_pointer(ctx, x, y, ux, uy, r, t, color) {
  const tip = r + 0.5 + 3.3 * t, bx = x + ux * (r - 2), by = y + uy * (r - 2), w = 3.3;
  ctx.beginPath();
  ctx.moveTo(x + ux * tip, y + uy * tip);
  ctx.lineTo(bx - uy * w, by + ux * w);
  ctx.lineTo(bx + uy * w, by - ux * w);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = MAP_INK;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
}

// The village emblem: a golden Viking helmet (ridge, brow band, nasal, cheek guards) on a dark round badge with a
// gold rim — the same motif as the `village` icon. k = scale, a = alpha, glint = angle of the highlight that wanders
// round the rim. Leaves globalAlpha at a.
function MAP_villageBadge(ctx, x, y, k, a, glint) {
  const R = MAP_VIL_R * k;
  ctx.beginPath(); ctx.arc(x, y, R + 0.75, 0, MAP_TAU);
  ctx.fillStyle = MAP_INK; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, R, 0, MAP_TAU);
  ctx.fillStyle = MAP_COL_VILLAGE; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, R - 1.25 * k, 0, MAP_TAU);
  ctx.fillStyle = MAP_COL_BADGE; ctx.fill();
  // bevel of the rim: lit from the north-west, plus the wandering glint
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.75 * k;
  ctx.strokeStyle = MAP_COL_VILLAGE_LO;
  ctx.beginPath(); ctx.arc(x, y, R - 0.6 * k, -0.15, 1.9); ctx.stroke();
  ctx.strokeStyle = MAP_COL_VILLAGE_HI;
  ctx.globalAlpha = a * 0.8;
  ctx.beginPath(); ctx.arc(x, y, R - 0.6 * k, 3.25, 4.75); ctx.stroke();
  ctx.globalAlpha = a;
  ctx.beginPath(); ctx.arc(x, y, R - 0.6 * k, glint, glint + 0.7); ctx.stroke();

  // helmet: dome
  ctx.beginPath();
  ctx.moveTo(x - 3.75 * k, y + 0.5 * k);
  ctx.bezierCurveTo(x - 3.75 * k, y - 2.9 * k, x - 2.1 * k, y - 4.35 * k, x, y - 4.45 * k);
  ctx.bezierCurveTo(x + 2.1 * k, y - 4.35 * k, x + 3.75 * k, y - 2.9 * k, x + 3.75 * k, y + 0.5 * k);
  ctx.closePath();
  ctx.fillStyle = MAP_COL_VILLAGE;
  ctx.fill();
  // lit left flank of the dome
  ctx.beginPath();
  ctx.moveTo(x - 3.2 * k, y + 0.2 * k);
  ctx.bezierCurveTo(x - 3.1 * k, y - 2.5 * k, x - 1.9 * k, y - 3.7 * k, x - 0.75 * k, y - 4 * k);
  ctx.bezierCurveTo(x - 1.7 * k, y - 2.9 * k, x - 2.1 * k, y - 1.5 * k, x - 2.1 * k, y + 0.2 * k);
  ctx.closePath();
  ctx.fillStyle = MAP_COL_VILLAGE_HI;
  ctx.fill();
  // shaded right flank
  ctx.beginPath();
  ctx.moveTo(x + 3.3 * k, y + 0.2 * k);
  ctx.bezierCurveTo(x + 3.2 * k, y - 1.6 * k, x + 2.7 * k, y - 2.8 * k, x + 1.9 * k, y - 3.5 * k);
  ctx.bezierCurveTo(x + 2.3 * k, y - 2.3 * k, x + 2.4 * k, y - 1.2 * k, x + 2.4 * k, y + 0.2 * k);
  ctx.closePath();
  ctx.fillStyle = MAP_COL_VILLAGE_LO;
  ctx.fill();
  // cheek guards
  ctx.beginPath();
  ctx.moveTo(x - 3.9 * k, y + 1.7 * k); ctx.lineTo(x - 2.05 * k, y + 1.7 * k);
  ctx.lineTo(x - 2.25 * k, y + 3.1 * k); ctx.lineTo(x - 3.05 * k, y + 4.4 * k); ctx.lineTo(x - 3.75 * k, y + 3.2 * k);
  ctx.closePath();
  ctx.moveTo(x + 3.9 * k, y + 1.7 * k); ctx.lineTo(x + 2.05 * k, y + 1.7 * k);
  ctx.lineTo(x + 2.25 * k, y + 3.1 * k); ctx.lineTo(x + 3.05 * k, y + 4.4 * k); ctx.lineTo(x + 3.75 * k, y + 3.2 * k);
  ctx.closePath();
  ctx.fillStyle = MAP_COL_VILLAGE;
  ctx.fill();
  // ridge + nasal, brow band
  ctx.fillStyle = MAP_COL_VILLAGE_HI;
  ctx.fillRect(x - 0.6 * k, y - 4.45 * k, 1.2 * k, 8.9 * k);
  ctx.fillRect(x - 4.4 * k, y + 0.25 * k, 8.8 * k, 1.5 * k);
  ctx.fillStyle = MAP_COL_VILLAGE_LO;
  ctx.fillRect(x - 4.4 * k, y + 1.35 * k, 8.8 * k, 0.45 * k);
}

// Skull of the hunted alpha beast (bone gold, ember eyes). k = scale.
function MAP_skull(ctx, x, y, k) {
  ctx.beginPath();
  ctx.moveTo(x - 2.5 * k, y + 1.7 * k);
  ctx.bezierCurveTo(x - 5.6 * k, y + 0.6 * k, x - 5 * k, y - 5.3 * k, x, y - 5.3 * k);
  ctx.bezierCurveTo(x + 5 * k, y - 5.3 * k, x + 5.6 * k, y + 0.6 * k, x + 2.5 * k, y + 1.7 * k);
  ctx.lineTo(x + 2.3 * k, y + 4.5 * k);
  ctx.lineTo(x - 2.3 * k, y + 4.5 * k);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = MAP_COL_RUMOR_EDGE;
  ctx.stroke();
  ctx.fillStyle = MAP_COL_RUMOR_BONE;
  ctx.fill();
  ctx.fillStyle = MAP_COL_RUMOR_EDGE;                       // eye sockets, nose, teeth gaps
  ctx.beginPath();
  ctx.arc(x - 1.95 * k, y - 1.1 * k, 1.45 * k, 0, MAP_TAU);
  ctx.moveTo(x + 3.4 * k, y - 1.1 * k);
  ctx.arc(x + 1.95 * k, y - 1.1 * k, 1.45 * k, 0, MAP_TAU);
  ctx.moveTo(x, y + 0.5 * k); ctx.lineTo(x + 0.75 * k, y + 1.9 * k); ctx.lineTo(x - 0.75 * k, y + 1.9 * k);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - 1.05 * k, y + 2.9 * k, 0.5 * k, 1.6 * k);
  ctx.fillRect(x + 0.55 * k, y + 2.9 * k, 0.5 * k, 1.6 * k);
  ctx.fillStyle = MAP_COL_RUMOR_EYE;                        // embers in the sockets
  ctx.beginPath();
  ctx.arc(x - 1.95 * k, y - 1.1 * k, 0.75 * k, 0, MAP_TAU);
  ctx.moveTo(x + 2.7 * k, y - 1.1 * k);
  ctx.arc(x + 1.95 * k, y - 1.1 * k, 0.75 * k, 0, MAP_TAU);
  ctx.fill();
}

// Small iron-bound treasure chest (front view). k = scale.
function MAP_chest(ctx, x, y, k) {
  ctx.beginPath();
  ctx.moveTo(x - 3.2 * k, y + 2.5 * k);
  ctx.lineTo(x - 3.2 * k, y - 1.1 * k);
  ctx.bezierCurveTo(x - 3 * k, y - 3.3 * k, x + 3 * k, y - 3.3 * k, x + 3.2 * k, y - 1.1 * k);
  ctx.lineTo(x + 3.2 * k, y + 2.5 * k);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = MAP_INK;
  ctx.stroke();
  ctx.fillStyle = MAP_COL_CHEST_LID;
  ctx.fill();
  ctx.fillStyle = MAP_COL_CHEST;                            // body under the lid
  ctx.fillRect(x - 3.2 * k, y - 0.5 * k, 6.4 * k, 3 * k);
  ctx.fillStyle = MAP_INK;                                  // seam
  ctx.fillRect(x - 3.2 * k, y - 0.85 * k, 6.4 * k, 0.55 * k);
  ctx.fillStyle = MAP_COL_CHEST_GOLD;                       // lock plate
  ctx.fillRect(x - 0.85 * k, y - 1.5 * k, 1.7 * k, 2.3 * k);
  ctx.fillStyle = MAP_INK;
  ctx.fillRect(x - 0.3 * k, y - 0.4 * k, 0.6 * k, 0.8 * k);
}

// v6 (§23.18): small leather loot sack with a tied neck (world map). Centred on (x, y), ≈ 8 units tall at k = 1.
function MAP_sack(ctx, x, y, k) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineJoin = 'round';
  ctx.beginPath();                                          // belly
  ctx.moveTo(-1.5, -1.6);
  ctx.bezierCurveTo(-4.4, -0.4, -4.6, 3.9, 0, 3.9);
  ctx.bezierCurveTo(4.6, 3.9, 4.4, -0.4, 1.5, -1.6);
  ctx.closePath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = MAP_COL_BAG_EDGE;
  ctx.stroke();
  ctx.fillStyle = MAP_COL_BAG;
  ctx.fill();
  ctx.beginPath();                                          // light on the left flank
  ctx.moveTo(-1.6, -0.6);
  ctx.bezierCurveTo(-3.4, 0.6, -3.3, 2.6, -1.4, 3.1);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = MAP_COL_BAG_HI;
  ctx.stroke();
  ctx.beginPath();                                          // gathered neck tuft
  ctx.moveTo(-1.4, -1.6);
  ctx.lineTo(-2.6, -3.7);
  ctx.lineTo(0, -2.8);
  ctx.lineTo(2.6, -3.7);
  ctx.lineTo(1.4, -1.6);
  ctx.closePath();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = MAP_COL_BAG_EDGE;
  ctx.stroke();
  ctx.fillStyle = MAP_COL_BAG_HI;
  ctx.fill();
  ctx.beginPath();                                          // bronze tie
  ctx.moveTo(-1.8, -1.75);
  ctx.lineTo(1.8, -1.75);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = MAP_COL_BAG_TIE;
  ctx.stroke();
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// v4 – fog of war + world map (CONTRACT §21.4)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const MAP_FOG_N = 256;                  // fog cells per axis over the whole chart (x, z ∈ [−550, 550]; cell ≈ 4.30 m)
const MAP_FOG_R = 60;                   // reveal radius around the player (m)
const MAP_FOG_BYTES = 8192;             // MAP_FOG_N² bits; bit (j·256 + i) = cell (i, j) revealed, LSB first
const MAP_FOG_EVERY = 0.25;             // reveal period (s)
const MAP_FOG_PAD = 4;                  // opaque rim of the fog mask canvas (the blur must not thin the chart edge)
const MAP_COL_FOG = 'rgba(34,26,16,0.88)';
const MAP_WM_MAX = 2048;                // max. backing-store edge of the world-map canvas
const MAP_WM_HIT = 14;                  // hit radius (CSS px)
const MAP_WM_INK = '#3a2413';
const MAP_WM_INK_SEA = '#22404a';
const MAP_WM_HALO = 'rgba(244,230,196,0.82)';
const MAP_WM_FONT = 'Georgia, "Times New Roman", "DejaVu Serif", serif';
const MAP_COL_ALTAR = '#c49aff';
const MAP_COL_ALTAR_STONE = '#4a3a5c';
// v5 (§22.16): the sealed rune portal + Runen-Gelehrter — one small rune-ring glyph set into the village emblem
const MAP_COL_PORTAL = '#b48cff';       // violet ring (the portal's keystones)
const MAP_COL_PORTAL_FACE = '#2a1840';  // sealed surface
const MAP_COL_PORTAL_CORE = '#7fd0ff';  // blue swirl
const MAP_COL_PORTAL_KEY = '#e2c8ff';   // rune keystones
const MAP_PORTAL_R = 3.3;               // outer (ink) radius of the glyph at k = 1
const MAP_POP = (() => { const t = new Uint8Array(256); for (let i = 1; i < 256; i++) t[i] = (i & 1) + t[i >> 1]; return t; })();
const MAP_WM_WORDS = ['valkrym', 'nordmeer', 'fjordland', 'sagaheim', 'kattegat'];

// Periodic value noise (period Lx × Ly lattice cells) → tileable textures.
function MAP_pnoise(x, y, Lx, Ly, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const x0 = ((xi % Lx) + Lx) % Lx, y0 = ((yi % Ly) + Ly) % Ly;
  const x1 = (x0 + 1) % Lx, y1 = (y0 + 1) % Ly;
  const a = MAP_hash(x0 + seed, y0), b = MAP_hash(x1 + seed, y0), c = MAP_hash(x0 + seed, y1), d = MAP_hash(x1 + seed, y1);
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Seamless parchment tile (n × n): mottled warm paper, long fibres, grain, a few specks.
function MAP_parchmentTile(n) {
  const cv = document.createElement('canvas');
  cv.width = n; cv.height = n;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(n, n), D = img.data;
  let o = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++, o += 4) {
      let v = 0, w = 0.5, sum = 0;
      for (let L = 4, s = 0; L <= 64; L *= 2, s++) {
        v += MAP_pnoise(i / n * L, j / n * L, L, L, 101 + s * 977) * w;
        sum += w; w *= 0.56;
      }
      v /= sum;
      let t = (v - 0.3) / 0.42; t = t < 0 ? 0 : (t > 1 ? 1 : t); t = t * t * (3 - 2 * t);
      const fib = (MAP_pnoise(i / n * 12, j / n * 160, 12, 160, 5003) - 0.5) * 11;
      const gr = (MAP_hash(i + 7, j + 13) - 0.5) * 9;
      let r = 238 - 44 * t + fib + gr, g = 221 - 54 * t + fib + gr, b = 180 - 64 * t + fib * 0.8 + gr;
      if (MAP_hash(i * 3 + 1, j + 911) > 0.9992) { r -= 46; g -= 50; b -= 46; }        // specks
      D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// Recoloured copy of the minimap chart for the parchment (read back once with willReadFrequently: no warning):
// the dark sea becomes an ink-wash blue-green, the land a little sepia.
function MAP_parchmentChart(base) {
  const n = base.width;
  const cv = document.createElement('canvas');
  cv.width = n; cv.height = base.height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(base, 0, 0);
  let img = null;
  try { img = ctx.getImageData(0, 0, n, cv.height); } catch (e) { img = null; }
  if (!img) return cv;
  const D = img.data;
  for (let o = 0; o < D.length; o += 4) {
    const r = D[o], g = D[o + 1], b = D[o + 2];
    let w = (b - r - 2) / 14; w = w < 0 ? 0 : (w > 1 ? 1 : w);               // sea weight (sea is the only blue)
    const l = 0.3 * r + 0.59 * g + 0.11 * b;
    // land: warm sepia shift
    const lr = r * 0.82 + l * 0.22 + 6, lg = g * 0.82 + l * 0.16 + 2, lb = b * 0.8 + l * 0.06 - 4;
    // sea: deep (11,24,36) → (92,116,112), shallow (54,94,100) → (150,170,150), light ink lines lighter still
    const sr = 92 + (r - 11) * 1.35, sg = 116 + (g - 24) * 0.8, sb = 112 + (b - 36) * 0.6;
    D[o] = lr + (sr - lr) * w; D[o + 1] = lg + (sg - lg) * w; D[o + 2] = lb + (sb - lb) * w;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// Rune glyphs along the segment (x0, y0) → (x1, y1) (upright relative to the direction), words separated by
// dividers, centred. Adds to the current path.
function MAP_runeRow(ctx, x0, y0, x1, y1, hh, start) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
  if (!(len > hh * 4)) return;
  const ux = dx / len, uy = dy / len, rot = Math.atan2(dy, dx), hw = hh * 0.62, pitch = hw * 2.75;
  const count = Math.floor(len / pitch);
  const off = (len - count * pitch) * 0.5 + pitch * 0.5;
  let wi = start % MAP_WM_WORDS.length, ci = 0;
  for (let c = 0; c < count; c++) {
    const word = MAP_WM_WORDS[wi];
    const cx = x0 + ux * (off + c * pitch), cy = y0 + uy * (off + c * pitch);
    if (ci < word.length) {
      const glyph = MAP_RUNES[word[ci]];
      if (glyph) MAP_glyphPath(ctx, glyph, cx, cy, hw, hh, rot);
      ci++;
    } else {                                              // divider: two pips across the row
      const px = -uy * hh * 0.45, py = ux * hh * 0.45;
      ctx.moveTo(cx + px - 0.01, cy + py); ctx.lineTo(cx + px + 0.01, cy + py);
      ctx.moveTo(cx - px - 0.01, cy - py); ctx.lineTo(cx - px + 0.01, cy - py);
      ci = 0; wi = (wi + 1) % MAP_WM_WORDS.length;
    }
  }
}

// Nordic compass rose: two rings with 32 ticks, eight points (the four main ones split light / dark, north in
// red), N / O / S / W in the margin. R = ring radius (px), u = line unit.
function MAP_compassRose(ctx, x, y, R, u) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, R * 0.2, x, y, R * 1.55);
  g.addColorStop(0, 'rgba(240,224,186,0.92)'); g.addColorStop(0.7, 'rgba(232,212,168,0.75)'); g.addColorStop(1, 'rgba(232,212,168,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, R * 1.55, 0, MAP_TAU); ctx.fill();
  ctx.strokeStyle = MAP_WM_INK;
  ctx.lineWidth = 1.5 * u;
  ctx.beginPath(); ctx.arc(x, y, R, 0, MAP_TAU); ctx.stroke();
  ctx.lineWidth = 0.8 * u;
  ctx.beginPath(); ctx.arc(x, y, R * 0.88, 0, MAP_TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, R * 0.36, 0, MAP_TAU); ctx.stroke();
  ctx.beginPath();
  for (let q = 0; q < 32; q++) {
    const a = q / 32 * MAP_TAU, co = Math.cos(a), si = Math.sin(a), r0 = q % 4 === 0 ? R * 0.8 : R * 0.88;
    ctx.moveTo(x + co * r0, y + si * r0); ctx.lineTo(x + co * R, y + si * R);
  }
  ctx.stroke();
  ctx.lineJoin = 'miter';
  for (let pass = 0; pass < 2; pass++) {                  // diagonals first, then the main points on top
    for (let q = pass === 0 ? 1 : 0; q < 8; q += 2) {
      const a = -Math.PI / 2 + q * Math.PI / 4, main = q % 2 === 0;
      const len = main ? R * 1.18 : R * 0.7, w = main ? R * 0.17 : R * 0.12;
      const tx = x + Math.cos(a) * len, ty = y + Math.sin(a) * len;
      const lx = x + Math.cos(a - Math.PI / 2) * w, ly = y + Math.sin(a - Math.PI / 2) * w;
      const rx = x + Math.cos(a + Math.PI / 2) * w, ry = y + Math.sin(a + Math.PI / 2) * w;
      const north = q === 0;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.lineTo(lx, ly); ctx.closePath();
      ctx.fillStyle = north ? '#f0c96e' : (main ? '#f2e6c6' : '#e2d2a8');
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.lineTo(rx, ry); ctx.closePath();
      ctx.fillStyle = north ? '#8c2214' : (main ? '#3a2413' : '#6a4a2c');
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(lx, ly); ctx.lineTo(x, y); ctx.lineTo(rx, ry); ctx.closePath();
      ctx.lineWidth = 0.9 * u;
      ctx.strokeStyle = MAP_WM_INK;
      ctx.stroke();
    }
  }
  ctx.beginPath(); ctx.arc(x, y, R * 0.075, 0, MAP_TAU);
  ctx.fillStyle = '#e8b54e'; ctx.fill();
  ctx.lineWidth = 0.9 * u; ctx.stroke();
  // letters
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fp = Math.max(8, R * 0.3);
  ctx.font = 'bold ' + fp.toFixed(1) + 'px ' + MAP_WM_FONT;
  ctx.lineJoin = 'round';
  for (let q = 0; q < 4; q++) {
    const a = -Math.PI / 2 + q * Math.PI / 2, d = R * 1.42;
    const lx = x + Math.cos(a) * d, ly = y + Math.sin(a) * d + fp * 0.04;
    ctx.lineWidth = fp * 0.28;
    ctx.strokeStyle = MAP_WM_HALO;
    ctx.strokeText(MAP_CARDINALS[q], lx, ly);
    ctx.fillStyle = q === 0 ? '#8c2214' : MAP_WM_INK;
    ctx.fillText(MAP_CARDINALS[q], lx, ly);
  }
  ctx.restore();
}

// Scale bar of `len` px = 100 m with four alternating segments, starting at (x, y) (left end, bar centre line).
function MAP_scaleBar(ctx, x, y, len, u) {
  ctx.save();
  const h = 4.2 * u, fp = Math.max(8, 11.5 * u);
  ctx.font = 'italic bold ' + fp.toFixed(1) + 'px ' + MAP_WM_FONT;
  const tw = ctx.measureText('100 m').width;
  ctx.save();                                              // soft elliptical paper plate (reads above the fog)
  ctx.translate(x + len / 2, y - fp * 0.45);
  ctx.scale(len * 0.5 + tw * 1.15, fp * 2.3);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(240,224,186,0.92)'); g.addColorStop(0.6, 'rgba(232,212,168,0.72)'); g.addColorStop(1, 'rgba(232,212,168,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1, 0, MAP_TAU); ctx.fill();
  ctx.restore();
  for (let q = 0; q < 4; q++) {
    ctx.fillStyle = q & 1 ? '#efe2bf' : MAP_WM_INK;
    ctx.fillRect(x + q * len / 4, y - h / 2, len / 4, h);
  }
  ctx.lineWidth = 0.9 * u;
  ctx.strokeStyle = MAP_WM_INK;
  ctx.strokeRect(x, y - h / 2, len, h);
  ctx.beginPath();
  ctx.moveTo(x, y - h * 1.4); ctx.lineTo(x, y + h * 1.1);
  ctx.moveTo(x + len / 2, y - h); ctx.lineTo(x + len / 2, y + h * 0.9);
  ctx.moveTo(x + len, y - h * 1.4); ctx.lineTo(x + len, y + h * 1.1);
  ctx.stroke();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = MAP_WM_INK;
  ctx.textAlign = 'center';
  ctx.fillText('0', x, y - h * 1.7);
  ctx.fillText('100 m', x + len, y - h * 1.7);
  ctx.restore();
}

// Region / sea label: italic serif ink with a paper halo, letter-spaced. Restores alpha and spacing.
function MAP_wmLabel(ctx, text, x, y, px, a, sea, align) {
  if (!(a > 0.01)) return;
  ctx.font = (sea ? 'italic ' : 'italic bold ') + px.toFixed(1) + 'px ' + MAP_WM_FONT;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  const sp = 'letterSpacing' in ctx;
  if (sp) ctx.letterSpacing = (px * (sea ? 0.32 : 0.12)).toFixed(1) + 'px';
  ctx.globalAlpha = a;
  ctx.lineJoin = 'round';
  ctx.lineWidth = px * 0.3;
  ctx.strokeStyle = MAP_WM_HALO;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = sea ? MAP_WM_INK_SEA : MAP_WM_INK;
  ctx.fillText(text, x, y);
  if (sp) ctx.letterSpacing = '0px';
  ctx.globalAlpha = 1;
}

// Map title „VALKRYM“ with its subtitle and a rule, centred on (x, y), fitted into maxW (cap height ≈ maxPx).
function MAP_wmTitle(ctx, x, y, maxW, maxPx, u) {
  ctx.save();
  const sp = 'letterSpacing' in ctx;
  let tp = maxPx;
  ctx.font = 'bold ' + tp.toFixed(1) + 'px ' + MAP_WM_FONT;
  if (sp) ctx.letterSpacing = (tp * 0.22).toFixed(1) + 'px';
  const w = ctx.measureText('VALKRYM').width;
  if (w > maxW && w > 0) {
    tp *= maxW / w;
    ctx.font = 'bold ' + tp.toFixed(1) + 'px ' + MAP_WM_FONT;
    if (sp) ctx.letterSpacing = (tp * 0.22).toFixed(1) + 'px';
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = MAP_WM_INK;
  ctx.fillText('VALKRYM', x + (sp ? tp * 0.11 : 0), y);    // the spacing trails the last letter → re-centre
  ctx.font = 'italic ' + (tp * 0.42).toFixed(1) + 'px ' + MAP_WM_FONT;
  if (sp) ctx.letterSpacing = (tp * 0.06).toFixed(1) + 'px';
  ctx.fillText('Insel im Nordmeer', x, y + tp * 0.85);
  if (sp) ctx.letterSpacing = '0px';
  ctx.lineWidth = Math.max(1, 1.2 * u);
  ctx.strokeStyle = MAP_WM_INK;
  const rw = Math.min(maxW * 0.4, tp * 2.6);
  ctx.beginPath();
  ctx.moveTo(x - rw, y + tp * 1.35); ctx.lineTo(x + rw, y + tp * 1.35);
  ctx.stroke();
  ctx.fillStyle = '#8c2214';
  ctx.beginPath(); ctx.arc(x, y + tp * 1.35, Math.max(1.5, tp * 0.06), 0, MAP_TAU); ctx.fill();
  ctx.restore();
}

// Margin vignette: a longship under sail, side view, in sepia ink (centre (x, y), length L, line unit u).
function MAP_longshipSketch(ctx, x, y, L, u) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // waves
  ctx.strokeStyle = 'rgba(46,72,80,0.55)';
  ctx.lineWidth = 1.1 * u;
  ctx.beginPath();
  for (let r = 0; r < 3; r++) {
    const wy = L * (0.13 + r * 0.045), x0 = -L * (0.62 - r * 0.08), x1 = L * (0.62 - r * 0.1), st = L * 0.07;
    ctx.moveTo(x0, wy);
    for (let wx = x0; wx < x1; wx += st) {
      ctx.quadraticCurveTo(wx + st * 0.25, wy - L * 0.018, wx + st * 0.5, wy);
      ctx.quadraticCurveTo(wx + st * 0.75, wy + L * 0.018, wx + st, wy);
    }
  }
  ctx.stroke();
  // oars
  ctx.strokeStyle = 'rgba(58,36,19,0.8)';
  ctx.lineWidth = 1 * u;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) { const ox = -L * 0.3 + i * L * 0.075; ctx.moveTo(ox, L * 0.03); ctx.lineTo(ox - L * 0.06, L * 0.17); }
  ctx.stroke();
  // mast, yard, striped sail
  ctx.lineWidth = 2 * u;
  ctx.strokeStyle = MAP_WM_INK;
  ctx.beginPath(); ctx.moveTo(0, L * 0.02); ctx.lineTo(0, -L * 0.6); ctx.moveTo(-L * 0.23, -L * 0.52); ctx.lineTo(L * 0.23, -L * 0.52); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-L * 0.22, -L * 0.52); ctx.lineTo(L * 0.22, -L * 0.52);
  ctx.quadraticCurveTo(L * 0.27, -L * 0.3, L * 0.21, -L * 0.1);
  ctx.quadraticCurveTo(0, -L * 0.05, -L * 0.21, -L * 0.1);
  ctx.quadraticCurveTo(-L * 0.17, -L * 0.3, -L * 0.22, -L * 0.52);
  ctx.closePath();
  ctx.fillStyle = 'rgba(240,226,190,0.95)';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(150,48,28,0.85)';
  for (let k = 0; k < 6; k += 2) ctx.fillRect(-L * 0.25 + k * L * 0.085 + L * 0.03, -L * 0.6, L * 0.085, L * 0.6);
  ctx.restore();
  ctx.lineWidth = 1.2 * u;
  ctx.stroke();
  // rigging
  ctx.lineWidth = 0.7 * u;
  ctx.beginPath(); ctx.moveTo(0, -L * 0.6); ctx.lineTo(L * 0.42, -L * 0.03); ctx.moveTo(0, -L * 0.6); ctx.lineTo(-L * 0.4, -L * 0.03); ctx.stroke();
  // hull with stern curl and dragon prow
  ctx.beginPath();
  ctx.moveTo(-L * 0.4, 0);
  ctx.lineTo(L * 0.4, 0);
  ctx.quadraticCurveTo(L * 0.47, -L * 0.02, L * 0.5, -L * 0.2);
  ctx.quadraticCurveTo(L * 0.5, L * 0.04, L * 0.3, L * 0.1);
  ctx.quadraticCurveTo(0, L * 0.14, -L * 0.3, L * 0.1);
  ctx.quadraticCurveTo(-L * 0.5, L * 0.04, -L * 0.5, -L * 0.16);
  ctx.quadraticCurveTo(-L * 0.47, -L * 0.02, -L * 0.4, 0);
  ctx.closePath();
  ctx.fillStyle = '#6e4726';
  ctx.fill();
  ctx.lineWidth = 1.6 * u;
  ctx.strokeStyle = MAP_WM_INK;
  ctx.stroke();
  ctx.lineWidth = 0.8 * u;                                  // strakes
  ctx.strokeStyle = 'rgba(30,16,6,0.7)';
  ctx.beginPath();
  ctx.moveTo(-L * 0.44, L * 0.035); ctx.quadraticCurveTo(0, L * 0.085, L * 0.45, L * 0.03);
  ctx.moveTo(-L * 0.4, L * 0.07); ctx.quadraticCurveTo(0, L * 0.12, L * 0.4, L * 0.065);
  ctx.stroke();
  // dragon head and stern curl
  ctx.lineWidth = 1.6 * u;
  ctx.strokeStyle = MAP_WM_INK;
  ctx.beginPath();
  ctx.moveTo(L * 0.5, -L * 0.2);
  ctx.quadraticCurveTo(L * 0.52, -L * 0.27, L * 0.575, -L * 0.255);
  ctx.lineTo(L * 0.545, -L * 0.225);
  ctx.moveTo(-L * 0.5, -L * 0.16);
  ctx.arc(-L * 0.47, -L * 0.17, L * 0.03, Math.PI, Math.PI * 2.6);
  ctx.stroke();
  ctx.fillStyle = '#8c2214';
  ctx.beginPath(); ctx.arc(L * 0.535, -L * 0.245, L * 0.006 + 0.6 * u, 0, MAP_TAU); ctx.fill();
  // shields along the gunwale
  for (let i = 0; i < 9; i++) {
    const sx = -L * 0.3 + i * L * 0.075, r = L * 0.026;
    ctx.beginPath(); ctx.arc(sx, -L * 0.005, r, 0, MAP_TAU);
    ctx.fillStyle = i % 2 ? '#e3c98e' : '#a8402a';
    ctx.fill();
    ctx.lineWidth = 0.9 * u;
    ctx.strokeStyle = MAP_WM_INK;
    ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, -L * 0.005, r * 0.28, 0, MAP_TAU);
    ctx.fillStyle = MAP_WM_INK; ctx.fill();
  }
  ctx.restore();
}

// Margin vignette: a ring of runes around a valknut (centre (x, y), radius R).
function MAP_runeSeal(ctx, x, y, R, u) {
  ctx.save();
  ctx.strokeStyle = MAP_WM_INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(126,82,36,0.12)';
  ctx.beginPath(); ctx.arc(x, y, R, 0, MAP_TAU); ctx.fill();
  ctx.lineWidth = 1.8 * u;
  ctx.beginPath(); ctx.arc(x, y, R, 0, MAP_TAU); ctx.stroke();
  ctx.lineWidth = 0.9 * u;
  ctx.beginPath(); ctx.arc(x, y, R * 0.95, 0, MAP_TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, R * 0.7, 0, MAP_TAU); ctx.stroke();
  // runes round the ring (reading clockwise from the top)
  const text = 'valkrym.sagaheim.nordmeer.';
  const hh = R * 0.085, n = text.length;
  ctx.beginPath();
  for (let c = 0; c < n; c++) {
    const a = -Math.PI / 2 + (c + 0.5) / n * MAP_TAU, rr = R * 0.825;
    const cx = x + Math.cos(a) * rr, cy = y + Math.sin(a) * rr;
    const glyph = MAP_RUNES[text[c]];
    if (glyph) MAP_glyphPath(ctx, glyph, cx, cy, hh * 0.62, hh, a + Math.PI / 2);
    else { ctx.moveTo(cx - 0.01, cy); ctx.lineTo(cx + 0.01, cy); }
  }
  ctx.lineWidth = Math.max(0.9, hh * 0.3);
  ctx.stroke();
  // valknut: three interlocked triangles
  ctx.lineWidth = 2.2 * u;
  for (let k = 0; k < 3; k++) {
    const oa = -Math.PI / 2 + k * MAP_TAU / 3, ox = x + Math.cos(oa) * R * 0.13, oy = y + Math.sin(oa) * R * 0.13;
    ctx.beginPath();
    for (let q = 0; q < 3; q++) {
      const a = -Math.PI / 2 + q * MAP_TAU / 3 + Math.PI, r = R * 0.36;
      if (q === 0) ctx.moveTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r); else ctx.lineTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

// Altar POI: octagonal plinth with a glowing violet Algiz rune (drawn at the origin, unit scale ≈ minimap units).
function MAP_altarGlyph(ctx) {
  ctx.beginPath();
  for (let q = 0; q < 8; q++) {
    const a = (q + 0.5) / 8 * MAP_TAU;
    if (q === 0) ctx.moveTo(Math.cos(a) * 5.2, Math.sin(a) * 5.2); else ctx.lineTo(Math.cos(a) * 5.2, Math.sin(a) * 5.2);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = MAP_INK;
  ctx.stroke();
  ctx.fillStyle = MAP_COL_ALTAR_STONE;
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.beginPath();
  MAP_glyphPath(ctx, MAP_RUNES.y, 0, 0.2, 2.6, 3.4, 0);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(30,10,50,0.9)';
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = MAP_COL_ALTAR;
  ctx.stroke();
}

// v5 (§22.16): rune-ring glyph of the sealed portal (stone ring, violet runes, blue swirl), centred at (x, y), scale k,
// spin = angle of the swirl. Allocation-free; leaves globalAlpha untouched.
function MAP_portalGlyph(ctx, x, y, k, spin) {
  ctx.beginPath(); ctx.arc(x, y, MAP_PORTAL_R * k, 0, MAP_TAU);
  ctx.fillStyle = MAP_INK; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, 2.6 * k, 0, MAP_TAU);
  ctx.fillStyle = MAP_COL_PORTAL_FACE; ctx.fill();
  ctx.lineWidth = 0.95 * k;
  ctx.strokeStyle = MAP_COL_PORTAL;
  ctx.beginPath(); ctx.arc(x, y, 2.2 * k, 0, MAP_TAU); ctx.stroke();
  // the sealed swirl
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.7 * k;
  ctx.strokeStyle = MAP_COL_PORTAL_CORE;
  ctx.beginPath(); ctx.arc(x, y, 1.15 * k, spin, spin + 4.3); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 0.35 * k, 0, MAP_TAU);
  ctx.fillStyle = MAP_COL_PORTAL_CORE; ctx.fill();
  // four rune keystones on the ring (N, O, S, W)
  ctx.fillStyle = MAP_COL_PORTAL_KEY;
  const h = 0.42 * k, r = 2.2 * k;
  ctx.fillRect(x - h, y - r - h, h * 2, h * 2);
  ctx.fillRect(x - h, y + r - h, h * 2, h * 2);
  ctx.fillRect(x - r - h, y - h, h * 2, h * 2);
  ctx.fillRect(x + r - h, y - h, h * 2, h * 2);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// MinimapRenderer
// ─────────────────────────────────────────────────────────────────────────────────────────────
class MinimapRenderer {
  constructor() {
    this.zoom = 1;                      // target zoom (1 = 130 m visible radius); change through setZoom()
    this.radius = MAP_VIEW_RADIUS;      // currently visible radius in metres (follows the animated zoom)
    this.wildRange = MAP_WILD_RANGE;    // sensing range for wild animals (m)
    this.canvas = null;                 // <canvas id="minimap">
    this.ctx = null;
    this.base = null;                   // offscreen chart of the whole island
    this.frame = null;                  // offscreen bronze frame
    this.ready = false;
    this.visible = true;                // set false to skip drawing (e.g. HUD hidden)
    this.buildMs = 0;                   // time spent pre-rendering (ms)
    this.threat = false;                // something is hunting the player right now (HUD may use it)

    this._zoomCur = 1;
    this._acc = 0;
    this._t = 0;
    this._dirty = true;
    this._px = MAP_LOGICAL;             // edge of the square drawing area in backing-store pixels
    this._s = 1;                        // backing-store pixels per logical unit
    this._ox = 0; this._oy = 0;         // offset of the drawing square inside a non-square canvas
    this._cvW = 0; this._cvH = 0;       // backing-store size the frame / sprites were built for
    this._fitT = 0;
    this._fitLocked = false;
    this._glowFire = null; this._glowRed = null; this._glowBlue = null; this._glowGold = null; this._glowViolet = null; this._cone = null;
    this._lastX = 0; this._lastZ = 0; this._lastYaw = 0; this._lastCam = 0;
    this._rimLeft = 0;
    this._rimAng = new Float32Array(MAP_RIM_MAX);        // directions of the rim arrows placed this frame
    this._hasHome = false;
    // v2 – Kattegat: clamped badges keep rim arrows out of their sector; placement is computed before any marker
    this._glowEmber = null;
    this._blkA = new Float32Array(2);                    // blocked rim sectors: direction …
    this._blkW = new Float32Array(2);                    // … and half width (rad)
    this._blkN = 0;
    this._vilOn = false; this._vilX = 0; this._vilY = 0; this._vilT = 0; this._vilUx = 0; this._vilUy = 0;
    this._rumOn = false; this._rumX = 0; this._rumY = 0; this._rumT = 0; this._rumUx = 0; this._rumUy = 0;
    this._inkedVillage = null;                           // village object whose ink is on the base chart
    this._onDirty = () => { this._dirty = true; };
    // v4 – fog of war (§21.4): bitset over MAP_FOG_N² cells, land mask (same layout) from the chart's node grid
    this.fog = new Uint8Array(MAP_FOG_BYTES);
    this._land = null;
    this._landN = 0;
    this._fogAcc = MAP_FOG_EVERY;                        // reveal on the first started frame
    this._fogImg = null;                                 // 256² ImageData, alpha 255 = unexplored (written incrementally)
    this._fogDirty = true;
    this._baseVer = 0;                                   // bumped whenever the base chart changes
    this._lblNorth = null;                               // anchor of „Nordtundra“ (tundra centroid north of the centre)
    this._wm = null;                                     // world-map caches (built on the first drawWorldMap)
    this._wmPois = [];
    this._onTeleport = () => { this._fogAcc = MAP_FOG_EVERY; };
  }

  // ── setup ──────────────────────────────────────────────────────────────────────────────────
  init() {
    if (this.ready) return;
    const t0 = performance.now();
    let cv = document.getElementById('minimap');
    if (!cv || typeof cv.getContext !== 'function') {
      // The HUD normally provides the canvas; without one we still render (detached) so nothing else breaks.
      cv = document.createElement('canvas');
      cv.id = 'minimap';
      cv.width = MAP_LOGICAL; cv.height = MAP_LOGICAL;
    }
    if (!(cv.width > 0)) cv.width = MAP_LOGICAL;
    if (!(cv.height > 0)) cv.height = MAP_LOGICAL;
    this.canvas = cv;
    this.ctx = cv.getContext('2d');
    const aux = {};
    this.base = MAP_buildBase(G.world, MAP_BASE_N, aux);
    this._baseVer++;
    this._inkedVillage = (G.world && G.world.village) || null;
    this._fogLand(aux);
    this._setupSize();
    this._fitResolution();

    const ev = G.events;
    ev.on('loaded', this._onDirty);
    ev.on('structuresChanged', this._onDirty);
    ev.on('creaturesChanged', this._onDirty);
    ev.on('mountChanged', this._onDirty);
    ev.on('playerRespawned', this._onDirty);
    ev.on('playerTeleported', this._onTeleport);
    ev.on('bagsChanged', this._onDirty);                  // v6 (§23.18): loot bags dropped / picked up / crumbled
    // the parchment for the world map is prepared on the loading screen (≈ 40 ms) rather than on the first M press
    try { this._wmTextures(); } catch (e) { /* built lazily on the first draw instead */ }

    this._zoomCur = this.zoom = clamp(this.zoom, MAP_ZOOM_MIN, MAP_ZOOM_MAX);
    this.radius = MAP_VIEW_RADIUS / this._zoomCur;
    this.ready = true;
    this.buildMs = performance.now() - t0;
    this._draw();
  }

  // (Re)creates everything that depends on the backing-store size: frame + sprites.
  _setupSize() {
    const cv = this.canvas;
    const px = Math.max(16, Math.min(cv.width, cv.height));
    this._cvW = cv.width; this._cvH = cv.height;
    this._px = px;
    this._s = px / MAP_LOGICAL;
    this._ox = (cv.width - px) * 0.5;
    this._oy = (cv.height - px) * 0.5;
    const s = this._s;
    this.frame = MAP_buildFrame(px);
    this._glowFire = MAP_glowSprite(s, 9, 255, 150, 40, 0.95);
    this._glowRed = MAP_glowSprite(s, 10, 255, 60, 40, 0.9);
    this._glowBlue = MAP_glowSprite(s, 9, 90, 190, 255, 0.85);
    this._glowGold = MAP_glowSprite(s, 10, 255, 214, 110, 0.8);
    this._glowEmber = MAP_glowSprite(s, 11, 255, 96, 30, 0.95);
    this._glowViolet = MAP_glowSprite(s, 9, 186, 120, 255, 0.85);   // v5: rune portal glyph
    this._cone = MAP_coneSprite(s, MAP_CONE_LEN, 0.56);
    this._dirty = true;
  }

  // HiDPI: if the stylesheet pins the canvas' layout size, raise the backing store to the displayed size × DPR so the
  // ring and markers stay crisp. If the layout follows the width/height attributes instead, the canvas is left alone.
  _fitResolution() {
    const cv = this.canvas;
    if (this._fitLocked || !cv || !cv.isConnected) return false;
    const cw = cv.clientWidth, ch = cv.clientHeight;
    if (!(cw > 0) || !(ch > 0)) return false;
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const want = clamp(Math.round(Math.min(cw, ch) * dpr), MAP_LOGICAL, 640);
    if (Math.abs(want - cv.width) < 8 && cv.width === cv.height) return false;
    const ow = cv.width, oh = cv.height;
    cv.width = want; cv.height = want;
    if (cv.clientWidth !== cw || cv.clientHeight !== ch) {
      cv.width = ow; cv.height = oh;                    // attribute-driven layout → keep the author's size
      this._fitLocked = true;
      this._dirty = true;                               // resizing cleared the canvas
      return false;
    }
    this._setupSize();
    return true;
  }

  // ── public API ─────────────────────────────────────────────────────────────────────────────
  // v = magnification (1 → 130 m radius, 2 → 65 m, 0.5 → 260 m). The change is animated.
  setZoom(v) {
    v = Number(v);
    if (!Number.isFinite(v)) return this.zoom;
    this.zoom = clamp(v, MAP_ZOOM_MIN, MAP_ZOOM_MAX);
    this._dirty = true;
    return this.zoom;
  }

  // Convenience for a HUD button / click: near → normal → wide → near …
  cycleZoom() {
    const z = this.zoom;
    return this.setZoom(z > 1.3 ? 0.6 : (z < 0.9 ? 1 : 1.75));
  }

  // Forces a redraw now (e.g. right after the HUD becomes visible).
  redraw() {
    if (!this.ready) return;
    this._acc = 0;
    this._draw();
  }

  // Re-samples the island chart (only needed if the terrain itself changed).
  rebuild() {
    if (!this.ready) return;
    const aux = {};
    this.base = MAP_buildBase(G.world, MAP_BASE_N, aux);
    this._baseVer++;
    this._inkedVillage = (G.world && G.world.village) || null;
    this._fogLand(aux);
    this._dirty = true;
  }

  // The village normally exists before init() (the world lays it out in its constructor). Should it turn up later,
  // its ink is added to the finished chart (no terrain re-sampling).
  _inkLate() {
    const v = G.world ? G.world.village : null;
    if (!v || v === this._inkedVillage || !this.base) return;
    this._inkedVillage = v;
    if (MAP_inkVillage(this.base.getContext('2d'), v, this.base.width)) { this._dirty = true; this._baseVer++; }
  }

  // World position → logical canvas position (0..220). Writes into `out` ({x, y}) and returns it.
  worldToMap(x, z, out) {
    const k = MAP_R_MAP / this.radius;
    out.x = MAP_C + (x - this._lastX) * k;
    out.y = MAP_C + (z - this._lastZ) * k;
    return out;
  }

  update(dt) {
    if (!this.ready) return;
    if (!(dt > 0)) dt = 0;
    this._t += dt;
    if (this._t > 3600) this._t -= 3600;
    this._acc += dt;
    this._fitT += dt;
    if (this._fitT > 1.5) { this._fitT = 0; this._fitResolution(); this._inkLate(); }

    // v4 fog of war: reveal around the player (on foot, mounted or rowing — player.pos follows all of them)
    this._fogAcc += dt;
    if (this._fogAcc >= MAP_FOG_EVERY) {
      const st = G.state, p = G.player ? G.player.pos : null;
      if (st && st.started && p) { this._fogAcc = 0; this.revealAt(p.x, p.z, MAP_FOG_R); }
      else this._fogAcc = MAP_FOG_EVERY;
    }

    if (this._zoomCur !== this.zoom) {
      if (!Number.isFinite(this.zoom)) this.zoom = 1;                       // `zoom` was written directly
      else if (this.zoom < MAP_ZOOM_MIN) this.zoom = MAP_ZOOM_MIN;
      else if (this.zoom > MAP_ZOOM_MAX) this.zoom = MAP_ZOOM_MAX;
      this._zoomCur = damp(this._zoomCur, this.zoom, 9, dt);
      if (Math.abs(this._zoomCur - this.zoom) < 0.004 || !Number.isFinite(this._zoomCur)) this._zoomCur = this.zoom;
      this.radius = MAP_VIEW_RADIUS / this._zoomCur;
      this._dirty = true;                               // animate the zoom every frame
    }
    if (!this.visible) return;
    if (G.state && G.state.menuOpen) return;              // v4: hidden behind a modal (world map …) → no redraw
    if (this._acc < MAP_INTERVAL && !this._dirty) return;
    this._acc = this._acc >= MAP_INTERVAL * 2 ? 0 : Math.max(0, this._acc - MAP_INTERVAL);
    this._draw();
  }

  // ── drawing ────────────────────────────────────────────────────────────────────────────────
  _draw() {
    const ctx = this.ctx, cv = this.canvas;
    if (!ctx) return;
    if (cv.width !== this._cvW || cv.height !== this._cvH) this._setupSize();   // somebody resized the canvas
    this._dirty = false;
    const S = this._s, OX = this._ox, OY = this._oy, C = MAP_C;
    const world = G.world, player = G.player;
    const time = this._t;

    // where are we, where do we look
    let px = this._lastX, pz = this._lastZ, heading = this._lastYaw, camYaw = this._lastCam;
    let mount = null, boat = null, dead = false;
    if (player) {
      const p = player.pos;
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) { px = p.x; pz = p.z; }
      mount = player.mount || null;
      boat = player.boat || null;
      dead = !!player.dead;
      const yaw = boat ? boat.yaw : (mount ? mount.yaw : player.yaw);
      if (Number.isFinite(yaw)) heading = yaw;
      camYaw = Number.isFinite(player.camYaw) ? player.camYaw : heading;
    }
    this._lastX = px; this._lastZ = pz; this._lastYaw = heading; this._lastCam = camYaw;

    const radius = this.radius > 1 ? this.radius : MAP_VIEW_RADIUS;
    const k = MAP_R_MAP / radius;                         // logical px per metre
    let night = world && typeof world.nightFactor === 'function' ? world.nightFactor() : 0;
    night = night > 0 ? (night > 1 ? 1 : night) : 0;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(S, 0, 0, S, OX, OY);

    // ── chart inside the circular clip ──
    ctx.save();
    ctx.beginPath();
    ctx.arc(C, C, MAP_R_MAP, 0, MAP_TAU);
    ctx.clip();
    ctx.fillStyle = MAP_COL_DEEP;
    ctx.fillRect(C - MAP_R_MAP, C - MAP_R_MAP, MAP_R_MAP * 2, MAP_R_MAP * 2);
    const base = this.base;
    if (base) {
      const half = WORLD_SIZE * 0.5, m2p = base.width / WORLD_SIZE;
      const x0 = Math.max(px - radius, -half), x1 = Math.min(px + radius, half);
      const z0 = Math.max(pz - radius, -half), z1 = Math.min(pz + radius, half);
      if (x1 - x0 > 0.5 && z1 - z0 > 0.5) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = k * S < m2p * 0.85 ? 'high' : 'low';   // zoomed out: filter the ink lines properly
        ctx.drawImage(base, (x0 + half) * m2p, (z0 + half) * m2p, (x1 - x0) * m2p, (z1 - z0) * m2p,
          C + (x0 - px) * k, C + (z0 - pz) * k, (x1 - x0) * k, (z1 - z0) * k);
      }
    }
    this._drawStructures(ctx, px, pz, k, radius);
    if (night > 0.01) {
      ctx.globalAlpha = 0.46 * night;
      ctx.fillStyle = MAP_COL_NIGHT;
      ctx.fillRect(C - MAP_R_MAP, C - MAP_R_MAP, MAP_R_MAP * 2, MAP_R_MAP * 2);
      ctx.globalAlpha = 1;
    }
    // where the camera looks
    if (!dead) {
      const cc = -Math.cos(camYaw), cs = Math.sin(camYaw);
      ctx.setTransform(S * cc, S * cs, -S * cs, S * cc, OX + S * C, OY + S * C);
      ctx.globalAlpha = 0.85 - 0.25 * night;
      ctx.drawImage(this._cone, -MAP_CONE_LEN, -MAP_CONE_LEN, MAP_CONE_LEN * 2, MAP_CONE_LEN);
      ctx.globalAlpha = 1;
      ctx.setTransform(S, 0, 0, S, OX, OY);
    }
    ctx.restore();

    // ── frame ──
    ctx.drawImage(this.frame, 0, 0, MAP_LOGICAL, MAP_LOGICAL);

    // ── markers ──
    this._rimLeft = MAP_RIM_MAX;
    this._placeBadges(px, pz, k);
    this._drawPlaces(ctx, px, pz, k, radius, night, time);
    this._drawBags(ctx, px, pz, k);
    this._drawVillage(ctx, px, pz, k, night, time);
    const threat = this._drawCreatures(ctx, px, pz, k, radius, mount, time);
    this._drawRumor(ctx, time);
    this._drawBoats(ctx, px, pz, k, radius, boat);
    this.threat = threat;
    if (threat) {                                         // danger: the inner lip glows red
      ctx.globalAlpha = 0.3 + 0.22 * Math.sin(time * 7);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = MAP_COL_ALERT;
      ctx.beginPath();
      ctx.arc(C, C, MAP_R_IN - 1.3, 0, MAP_TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    this._drawPlayer(ctx, heading, mount, boat, dead);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // Rim arrow towards something outside the visible radius. Arrows that would overlap are fanned out a little.
  _rim(ctx, dx, dz, color, k) {
    if (this._rimLeft <= 0 || !(dx * dx + dz * dz > 1e-6)) return;
    const used = this._rimAng, n = MAP_RIM_MAX - this._rimLeft, gap = 0.105;
    const blkA = this._blkA, blkW = this._blkW, bn = this._blkN;
    const a0 = Math.atan2(dz, dx), maxTries = bn > 0 ? 10 : 6;      // a badge on the rim: look a little further
    let a = a0;
    for (let tries = 1; tries <= maxTries; tries++) {
      let clash = false;
      for (let i = 0; i < n; i++) {
        let d = a - used[i];
        if (d > Math.PI) d -= MAP_TAU; else if (d < -Math.PI) d += MAP_TAU;
        if (d < gap && d > -gap) { clash = true; break; }
      }
      for (let i = 0; i < bn && !clash; i++) {            // sector of a clamped badge (village emblem, rumour)
        let d = a - blkA[i];
        if (d > Math.PI) d -= MAP_TAU; else if (d < -Math.PI) d += MAP_TAU;
        if (d < blkW[i] && d > -blkW[i]) clash = true;
      }
      if (!clash) break;
      a = a0 + ((tries & 1) ? 1 : -1) * gap * ((tries + 1) >> 1);
    }
    used[n] = a;
    this._rimLeft--;
    MAP_rimArrow(ctx, Math.cos(a), Math.sin(a), color, k);
  }

  // Building footprints (decks + palisades) so that a homestead shows up on the chart. Drawn inside the clip.
  _drawStructures(ctx, px, pz, k, radius) {
    const bld = G.building;
    const pieces = bld && bld.pieces;
    if (!pieces || !pieces.length) return;
    const C = MAP_C, lim = radius + 4, n = pieces.length;
    let any = false;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pieces[i];
      if (!p || p.id !== 'foundation') continue;
      const dx = p.pos.x - px, dz = p.pos.z - pz;
      if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
      const rot = p.rotY || 0, co = Math.cos(rot) * 2 * k, si = Math.sin(rot) * 2 * k;
      const mx = C + dx * k, my = C + dz * k;
      ctx.moveTo(mx + co + si, my - si + co);
      ctx.lineTo(mx - co + si, my + si + co);
      ctx.lineTo(mx - co - si, my + si - co);
      ctx.lineTo(mx + co - si, my - si - co);
      ctx.closePath();
      any = true;
    }
    if (any) {
      ctx.fillStyle = MAP_COL_FOUND;
      ctx.fill();
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = MAP_COL_FOUND_EDGE;
      ctx.stroke();
    }
    any = false;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pieces[i];
      if (!p || p.id !== 'palisade') continue;
      const dx = p.pos.x - px, dz = p.pos.z - pz;
      if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
      const rot = p.rotY || 0, co = Math.cos(rot) * 2 * k, si = Math.sin(rot) * 2 * k;
      const mx = C + dx * k, my = C + dz * k;
      ctx.moveTo(mx - co, my + si);
      ctx.lineTo(mx + co, my - si);
      any = true;
    }
    if (any) {
      ctx.lineCap = 'butt';
      ctx.lineWidth = Math.max(1, 0.7 * k);
      ctx.strokeStyle = MAP_COL_PALISADE;
      ctx.stroke();
    }
  }

  // Dock, runestones, fires, beds.
  _drawPlaces(ctx, px, pz, k, radius, night, time) {
    const C = MAP_C, world = G.world, bld = G.building, player = G.player;
    const edge = MAP_R_IN - 4.5;                          // markers stay inside the lip
    const beds = bld && typeof bld.beds === 'function' ? bld.beds() : null;
    const spawn = player && player.spawn ? player.spawn : null;

    // is the bed spawn still backed by a bed?
    let home = -1;
    if (beds && spawn && Number.isFinite(spawn.x) && Number.isFinite(spawn.z)) {
      let best = 3.4 * 3.4;
      for (let i = 0; i < beds.length; i++) {
        const b = beds[i], dx = b.x - spawn.x, dz = b.z - spawn.z, d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; home = i; }
      }
    }
    this._hasHome = home >= 0;

    // dock / world spawn (points the way home as long as no bed is claimed)
    const dock = world && world.dock ? world.dock.pos : (world ? world.spawnPoint : null);
    if (dock) {
      const dx = dock.x - px, dz = dock.z - pz, dm = Math.sqrt(dx * dx + dz * dz), dp = dm * k;
      if (dp <= edge - 3) MAP_anchor(ctx, C + dx * k, C + dz * k, MAP_COL_DOCK);
      else if (home < 0) this._rim(ctx, dx, dz, MAP_COL_DOCK, 0.9);
    }

    // runestones
    const stones = world && world.runestones;
    if (stones) {
      for (let i = 0; i < stones.length; i++) {
        const rs = stones[i];
        if (!rs || !rs.pos) continue;
        const dx = rs.pos.x - px, dz = rs.pos.z - pz, dp = Math.sqrt(dx * dx + dz * dz) * k;
        if (!(dp <= edge - 2)) continue;
        const mx = C + dx * k, my = C + dz * k;
        let a = (edge - 2 - dp) / 7; a = a > 1 ? 1 : a;
        if (rs.read) {
          ctx.globalAlpha = 0.8 * a;
          MAP_runeMark(ctx, mx, my, MAP_COL_RUNE_READ);
        } else {
          const orange = rs.color === 0xff7a1e;
          ctx.globalAlpha = a * (0.5 + 0.22 * Math.sin(time * 2.1 + i * 1.7));
          ctx.drawImage(orange ? this._glowFire : this._glowBlue, mx - 9, my - 9, 18, 18);
          ctx.globalAlpha = a;
          MAP_runeMark(ctx, mx, my, orange ? MAP_COL_RUNE_ORANGE : MAP_COL_RUNE_BLUE);
        }
        ctx.globalAlpha = 1;
      }
    }

    // fires: lit campfires, furnaces, torch stands
    const pieces = bld && bld.pieces;
    if (pieces) {
      const glow = this._glowFire;
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        if (!p || !p.lit) continue;
        const id = p.id;
        if (id !== 'campfire' && id !== 'furnace' && id !== 'torch_stand') continue;
        const dx = p.pos.x - px, dz = p.pos.z - pz, dp = Math.sqrt(dx * dx + dz * dz) * k;
        if (!(dp <= edge)) continue;
        const mx = C + dx * k, my = C + dz * k;
        let a = (edge - dp) / 6; a = a > 1 ? 1 : a;
        const fl = 0.78 + 0.22 * Math.sin(time * 9 + i * 2.4) * Math.sin(time * 5.3 + i);
        MAP_fireDot(ctx, glow, mx, my, a, id === 'torch_stand', fl, night);
      }
    }

    // beds (house icon; the claimed one is golden with a halo)
    if (beds) {
      for (let i = 0; i < beds.length; i++) {
        const b = beds[i];
        const dx = b.x - px, dz = b.z - pz, dm = Math.sqrt(dx * dx + dz * dz), dp = dm * k;
        const mine = i === home;
        if (dp <= edge - 3.5) {
          const mx = C + dx * k, my = C + dz * k;
          if (mine) {
            ctx.globalAlpha = 0.7;
            ctx.drawImage(this._glowGold, mx - 11, my - 11, 22, 22);
            ctx.globalAlpha = 1;
          }
          MAP_house(ctx, mx, my, mine ? 1.08 : 0.95, mine ? MAP_COL_HOME : MAP_COL_BED);
        } else if (mine || this._rimLeft > 4) {
          this._rim(ctx, dx, dz, mine ? MAP_COL_HOME : MAP_COL_BED, mine ? 1.1 : 0.9);
        }
      }
    }
  }

  // v6 (§23.18): loot bags (`G.world.bags`, ≤ 48) inside the visible radius as small brown dots (≈ 3 px). No rim arrows.
  _drawBags(ctx, px, pz, k) {
    const w = G.world, bags = w && w.bags;
    if (!bags || !bags.length) return;
    const C = MAP_C, edge = MAP_R_IN - 4;
    for (let i = 0; i < bags.length; i++) {
      const b = bags[i];
      if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
      const dx = b.x - px, dz = b.z - pz, dp = Math.sqrt(dx * dx + dz * dz) * k;
      if (!(dp <= edge)) continue;
      let a = (edge - dp) / 5; a = a > 1 ? 1 : a;
      ctx.globalAlpha = a;
      MAP_dot(ctx, C + dx * k, C + dz * k, 1.55, MAP_COL_BAG_HI, MAP_COL_BAG_EDGE);
    }
    ctx.globalAlpha = 1;
  }

  // v2 – Kattegat. Where the two badges go this frame: the village emblem (`G.world.village`) and the marker of the
  // alpha beast a tavern rumour points to (`G.creatures.rumorTarget()`). Both are clamped to the inner rim when out of
  // range and then block their sector for rim arrows — so this runs before the first _rim() call.
  _placeBadges(px, pz, k) {
    const C = MAP_C, world = G.world;
    this._blkN = 0;
    this._vilOn = false;
    this._rumOn = false;
    let vilAng = 0, vilFar = false;

    const v = world ? world.village : null;
    if (v && Number.isFinite(v.x) && Number.isFinite(v.z)) {
      const dx = v.x - px, dz = v.z - pz, dp = Math.sqrt(dx * dx + dz * dz) * k;
      if (dp >= 0) {                                      // NaN guard
        let t = 0, mx = C + dx * k, my = C + dz * k, ux = 0, uy = 0;
        if (dp > MAP_VIL_LIM) {
          t = (dp - MAP_VIL_LIM) / 10; t = t > 1 ? 1 : t;
          const r = MAP_VIL_LIM - 2.6 * t;                // makes room for the pointer wedge
          let ang = Math.atan2(dz, dx);
          // the old dock usually lies in the same direction: step aside rather than sit on its anchor
          const dock = world.dock ? world.dock.pos : world.spawnPoint;
          if (dock) {
            const ex = dock.x - px, ez = dock.z - pz, ra = Math.sqrt(ex * ex + ez * ez) * k;
            if (ra <= MAP_R_IN - 7.5 && ra > r - 12.5) {    // the anchor is drawn and within reach of the badge
              const cs = (ra * ra + r * r - 156.25) / (2 * ra * r);
              const need = cs >= 1 ? 0 : Math.acos(cs < -1 ? -1 : cs);
              let d = ang - Math.atan2(ez, ex);
              if (d > Math.PI) d -= MAP_TAU; else if (d < -Math.PI) d += MAP_TAU;
              if (d < need && d > -need) ang += d >= 0 ? need - d : -need - d;
            }
          }
          ux = Math.cos(ang); uy = Math.sin(ang);
          mx = C + ux * r; my = C + uy * r;
          vilAng = ang; vilFar = true;
          this._blkA[this._blkN] = ang; this._blkW[this._blkN] = 0.17; this._blkN++;
        }
        this._vilOn = true;
        this._vilX = mx; this._vilY = my; this._vilT = t; this._vilUx = ux; this._vilUy = uy;
      }
    }

    const sys = G.creatures;
    const c = sys && typeof sys.rumorTarget === 'function' ? sys.rumorTarget() : null;
    if (c && c.alive !== false && c.state !== 'dead' && c.pos) {
      const dx = c.pos.x - px, dz = c.pos.z - pz, dp = Math.sqrt(dx * dx + dz * dz) * k;
      if (dp >= 0) {
        let t = 0, mx = C + dx * k, my = C + dz * k, ux = 0, uy = 0;
        if (dp > MAP_RUMOR_LIM) {
          t = (dp - MAP_RUMOR_LIM) / 10; t = t > 1 ? 1 : t;
          let ang = Math.atan2(dz, dx);
          if (vilFar) {                                   // same bearing as the village: sit next to its emblem
            let d = ang - vilAng;
            if (d > Math.PI) d -= MAP_TAU; else if (d < -Math.PI) d += MAP_TAU;
            if (d < 0.2 && d > -0.2) ang = vilAng + (d >= 0 ? 0.2 : -0.2);
          }
          ux = Math.cos(ang); uy = Math.sin(ang);
          mx = C + ux * MAP_RUMOR_LIM; my = C + uy * MAP_RUMOR_LIM;
          this._blkA[this._blkN] = ang; this._blkW[this._blkN] = 0.16; this._blkN++;
        }
        this._rumOn = true;
        this._rumX = mx; this._rumY = my; this._rumT = t; this._rumUx = ux; this._rumUy = uy;
      }
    }
  }

  // v2 – Kattegat: the village's fires, unopened treasure chests, and the golden emblem on top.
  _drawVillage(ctx, px, pz, k, night, time) {
    const C = MAP_C, world = G.world;
    if (!world) return;
    const edge = MAP_R_IN - 4.5;

    // braziers and torches of the village (always lit; drawn like the player's own fires)
    const v = world.village;
    const fires = v ? v.fires : null;
    if (fires && fires.length) {
      const glow = this._glowFire;
      for (let i = 0; i < fires.length; i++) {
        const f = fires[i];
        if (!f) continue;
        const dx = f.x - px, dz = f.z - pz, dp = Math.sqrt(dx * dx + dz * dz) * k;
        if (!(dp <= edge)) continue;
        let a = (edge - dp) / 6; a = a > 1 ? 1 : a;
        const fl = 0.78 + 0.22 * Math.sin(time * 9 + i * 2.4 + 1.3) * Math.sin(time * 5.3 + i + 0.7);
        MAP_fireDot(ctx, glow, C + dx * k, C + dz * k, a, f.kind !== 'campfire', fl, night);
      }
    }

    // unopened treasure chests (each stands next to a runestone: the glyph keeps clear of the rune mark)
    const chests = world.treasures;
    if (chests && chests.length) {
      const stones = world.runestones, lim = edge - 3;
      for (let i = 0; i < chests.length; i++) {
        const tc = chests[i];
        if (!tc || tc.opened || !tc.pos) continue;
        const dx = tc.pos.x - px, dz = tc.pos.z - pz;
        if (!(dx * dx + dz * dz < 1e7)) continue;         // far away or NaN
        let mx = C + dx * k, my = C + dz * k;
        if (stones) {
          for (let j = 0; j < stones.length; j++) {
            const rs = stones[j];
            if (!rs || !rs.pos) continue;
            const sx = C + (rs.pos.x - px) * k, sy = C + (rs.pos.z - pz) * k;
            const ex = mx - sx, ey = my - sy, e2 = ex * ex + ey * ey;
            if (e2 >= 49) continue;
            if (e2 > 0.01) { const f = 7 / Math.sqrt(e2); mx = sx + ex * f; my = sy + ey * f; }
            else { mx = sx + 5.4; my = sy + 4.4; }
            break;
          }
        }
        const dp = Math.sqrt((mx - C) * (mx - C) + (my - C) * (my - C));
        if (!(dp <= lim)) continue;
        let a = (lim - dp) / 7; a = a > 1 ? 1 : a;
        ctx.globalAlpha = a * (0.42 + 0.2 * Math.sin(time * 2.6 + i * 1.9));
        ctx.drawImage(this._glowGold, mx - 7.5, my - 7.5, 15, 15);
        ctx.globalAlpha = a;
        MAP_chest(ctx, mx, my, 0.9);
        ctx.globalAlpha = 1;
      }
    }

    // the emblem (placed by _placeBadges); it steps back while the player's own arrow stands on it
    if (!this._vilOn) return;
    const x = this._vilX, y = this._vilY, t = this._vilT;
    const d = Math.sqrt((x - C) * (x - C) + (y - C) * (y - C));
    const a = d >= 16 ? 1 : (d <= 7 ? 0.4 : 0.4 + 0.6 * (d - 7) / 9);
    const sc = 1 - 0.08 * t, hs = Math.min(13, MAP_R_IN - 0.4 - d);   // the halo ends at the lip
    ctx.globalAlpha = a * (0.55 + 0.17 * Math.sin(time * 1.7));
    ctx.drawImage(this._glowGold, x - hs, y - hs, hs * 2, hs * 2);
    ctx.globalAlpha = a;
    if (t > 0.02) MAP_pointer(ctx, x, y, this._vilUx, this._vilUy, MAP_VIL_R * sc, t, MAP_COL_VILLAGE);
    MAP_villageBadge(ctx, x, y, sc, a, (time * 0.9) % MAP_TAU);
    // v5 (§22.16): the rune portal's glyph while the village itself is on the chart (emblem not clamped to the rim)
    if (t <= 0.02) this._drawPortal(ctx, v, px, pz, k, x, y, a, time);
    ctx.globalAlpha = 1;
  }

  // v5 (§22.16): rune-ring glyph of the sealed portal at its true spot; under the emblem it moves out to the emblem's
  // rim along its true bearing (zoomed out the portal lies inside the badge). (ex, ey) = emblem centre, a = its alpha.
  _drawPortal(ctx, v, px, pz, k, ex, ey, a, time) {
    const po = v ? v.portal : null;
    if (!po || !Number.isFinite(po.x) || !Number.isFinite(po.z)) return;
    const C = MAP_C, kg = 0.95;
    let mx = C + (po.x - px) * k, my = C + (po.z - pz) * k;
    const dx = mx - ex, dy = my - ey, dd = Math.sqrt(dx * dx + dy * dy), rim = MAP_VIL_R + 0.75 + MAP_PORTAL_R * kg * 0.7;
    if (!(dd >= rim)) {
      const ux = dd > 0.3 ? dx / dd : 0.83, uy = dd > 0.3 ? dy / dd : -0.55;
      mx = ex + ux * rim; my = ey + uy * rim;
    }
    const lim = MAP_R_IN - 3.5;
    const dp = Math.sqrt((mx - C) * (mx - C) + (my - C) * (my - C));
    if (!(dp <= lim)) return;
    let fa = (lim - dp) / 5; fa = fa > 1 ? 1 : fa;
    ctx.globalAlpha = a * fa * (0.5 + 0.2 * Math.sin(time * 2.1 + 1.1));
    ctx.drawImage(this._glowViolet || this._glowGold, mx - 6.5, my - 6.5, 13, 13);
    ctx.globalAlpha = a * fa;
    MAP_portalGlyph(ctx, mx, my, kg, (time * 1.6) % MAP_TAU);
  }

  // v2 – Kattegat: the alpha beast of the current rumour — ember glow, red and gold rings, skull (placed by _placeBadges).
  _drawRumor(ctx, time) {
    if (!this._rumOn) return;
    const x = this._rumX, y = this._rumY, t = this._rumT;
    const pulse = (time * 1.2) % 1, p2 = pulse < 0.5 ? pulse + 0.5 : pulse - 0.5;
    const beat = Math.sin(pulse * MAP_TAU);
    ctx.globalAlpha = 0.72 + 0.2 * beat;
    ctx.drawImage(this._glowEmber, x - 11, y - 11, 22, 22);
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = (1 - pulse) * 0.95;
    ctx.strokeStyle = MAP_COL_RUMOR_EYE;
    ctx.beginPath(); ctx.arc(x, y, 4.4 + pulse * 5.8, 0, MAP_TAU); ctx.stroke();
    ctx.globalAlpha = (1 - p2) * 0.85;
    ctx.strokeStyle = MAP_COL_RUMOR;
    ctx.beginPath(); ctx.arc(x, y, 4.4 + p2 * 5.8, 0, MAP_TAU); ctx.stroke();
    ctx.globalAlpha = 1;
    if (t > 0.02) MAP_pointer(ctx, x, y, this._rumUx, this._rumUy, 6.2, t, MAP_COL_RUMOR);
    MAP_skull(ctx, x, y, 0.96 + 0.05 * beat);
  }

  // Companions (green), dangerous beasts (red, pulsing while they hunt the player), other wildlife (dim).
  // Returns true if something is hunting the player.
  _drawCreatures(ctx, px, pz, k, radius, mount, time) {
    const sys = G.creatures;
    const list = sys && sys.list;
    if (!list || !list.length) return false;
    const C = MAP_C, edge = MAP_R_IN - 4, player = G.player;
    const range = this.wildRange, range2 = range * range;
    const pulse = (time * 1.5) % 1;
    const EL = typeof ELEMENTALS !== 'undefined' ? ELEMENTALS : null;
    let threat = false;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || c.alive === false || c.state === 'dead' || c === mount || c.rider === true) continue;
      const pos = c.pos;
      if (!pos) continue;
      const dx = pos.x - px, dz = pos.z - pz, d2 = dx * dx + dz * dz;
      if (!(d2 >= 0)) continue;                           // NaN guard
      const def = c.def || CREATURE_DEFS[c.species];
      const big = def ? (def.radius > 1.5 ? 1.5 : (def.radius > 0.9 ? 0.9 : (def.radius > 0.7 ? 0.45 : 0))) : 0;
      if (c.tamed) {
        if (c.transient) continue;                        // v5: spirit wolves (transient summons) get no companion dot
        const dm = Math.sqrt(d2), dp = dm * k;
        // v6 (§23.18): elementals in their form colour (ELEMENTALS[species].css — nature / rune included automatically)
        const form = c.elem && EL ? EL[c.species] : null;
        const col = form && typeof form.css === 'string' ? form.css : MAP_COL_TAMED;
        if (dp <= edge - 2) {
          const mx = C + dx * k, my = C + dz * k;
          if (form) {
            ctx.lineWidth = 2.2; ctx.strokeStyle = MAP_INK;
            ctx.beginPath(); ctx.arc(mx, my, 4.1 + big, 0, MAP_TAU); ctx.stroke();
            ctx.lineWidth = 1.1; ctx.strokeStyle = col;
            ctx.beginPath(); ctx.arc(mx, my, 4.1 + big, 0, MAP_TAU); ctx.stroke();
            MAP_dot(ctx, mx, my, 2.5 + big, col, MAP_INK);
          } else {
            MAP_dot(ctx, mx, my, 2.5 + big, MAP_COL_TAMED, MAP_COL_TAMED_EDGE);
            if (def && def.rideable && c.saddled) {          // a saddled mount: dark saddle pip
              ctx.beginPath();
              ctx.arc(mx, my, 0.95 + big * 0.3, 0, MAP_TAU);
              ctx.fillStyle = MAP_COL_TAMED_EDGE;
              ctx.fill();
            }
          }
        } else {
          this._rim(ctx, dx, dz, col, (def && def.rideable) || form ? 1 : 0.8);
        }
        continue;
      }
      const st = c.state, tg = c.target;
      const fighting = st === 'chase' || st === 'attack';
      const hunting = fighting && (tg === 'player' || (tg !== null && tg !== undefined && (tg === player || tg === mount)));
      if (!hunting && d2 > range2) continue;
      const dp = Math.sqrt(d2) * k;
      if (!(dp <= edge)) continue;
      const mx = C + dx * k, my = C + dz * k;
      let a = (edge - dp) / 6; a = a > 1 ? 1 : a;
      if (!hunting) {
        let f = (range - Math.sqrt(d2)) / (range * 0.16);
        f = f > 1 ? 1 : f;
        a *= f;
      }
      if (a <= 0.02) continue;
      if (st === 'unconscious') {                         // knocked out: waiting to be tamed
        ctx.globalAlpha = a;
        MAP_dot(ctx, mx, my, 2.1 + big, MAP_COL_SLEEP, MAP_COL_SLEEP_EDGE);
      } else if (hunting) {
        threat = true;
        ctx.globalAlpha = a * 0.8;
        ctx.drawImage(this._glowRed, mx - 10, my - 10, 20, 20);
        ctx.globalAlpha = a * (1 - pulse);
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = MAP_COL_ALERT;
        ctx.beginPath();
        ctx.arc(mx, my, 2.6 + big + pulse * 7, 0, MAP_TAU);
        ctx.stroke();
        ctx.globalAlpha = a;
        MAP_dot(ctx, mx, my, 2.5 + big + 0.5 * Math.sin(pulse * MAP_TAU), MAP_COL_DANGER, MAP_COL_DANGER_EDGE);
      } else if ((def && def.temperament === 'aggressive') || (fighting && tg && tg.tamed)) {
        ctx.globalAlpha = a;
        MAP_dot(ctx, mx, my, 2.3 + big, MAP_COL_DANGER, MAP_COL_DANGER_EDGE);
      } else {
        ctx.globalAlpha = a * 0.8;
        MAP_dot(ctx, mx, my, 1.8 + big * 0.8, MAP_COL_WILD, MAP_INK);
      }
      ctx.globalAlpha = 1;
    }
    return threat;
  }

  _drawBoats(ctx, px, pz, k, radius, own) {
    const sys = G.boats;
    const list = sys && sys.list;
    if (!list || !list.length) return;
    const C = MAP_C, S = this._s, OX = this._ox, OY = this._oy, edge = MAP_R_IN - 4;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b || b === own || !b.pos) continue;
      const dx = b.pos.x - px, dz = b.pos.z - pz, dm = Math.sqrt(dx * dx + dz * dz), dp = dm * k;
      if (!(dm >= 0)) continue;
      if (dp <= edge - 4) {
        const yaw = Number.isFinite(b.yaw) ? b.yaw : 0;
        const co = -Math.cos(yaw), si = Math.sin(yaw);
        ctx.setTransform(S * co, S * si, -S * si, S * co, OX + S * (C + dx * k), OY + S * (C + dz * k));
        MAP_hull(ctx, 0.92);
        ctx.setTransform(S, 0, 0, S, OX, OY);
      } else {
        this._rim(ctx, dx, dz, MAP_COL_BOAT, 1);
      }
    }
  }

  // The player: a faceted golden arrow (on a hull while rowing, on a green ring while riding).
  _drawPlayer(ctx, heading, mount, boat, dead) {
    const C = MAP_C, S = this._s, OX = this._ox, OY = this._oy;
    const co = -Math.cos(heading), si = Math.sin(heading);
    if (mount) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = MAP_COL_TAMED_EDGE;
      ctx.beginPath(); ctx.arc(C, C, 10.6, 0, MAP_TAU); ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = MAP_COL_TAMED;
      ctx.beginPath(); ctx.arc(C, C, 10.6, 0, MAP_TAU); ctx.stroke();
    }
    ctx.setTransform(S * co, S * si, -S * si, S * co, OX + S * C, OY + S * C);
    if (boat) MAP_hull(ctx, 1.75);
    const k = boat ? 0.82 : (mount ? 1.08 : 1);
    ctx.setTransform(S * co, S * si, -S * si, S * co, OX + S * (C + 0.7), OY + S * (C + 1.3));
    ctx.beginPath();
    ctx.moveTo(0, -8.8 * k); ctx.lineTo(4.7 * k, 5.6 * k); ctx.lineTo(0, 2.1 * k); ctx.lineTo(-4.7 * k, 5.6 * k);
    ctx.closePath();
    ctx.fillStyle = MAP_COL_SHADOW;
    ctx.fill();
    ctx.setTransform(S * co, S * si, -S * si, S * co, OX + S * C, OY + S * C);
    ctx.beginPath();
    ctx.moveTo(0, -8.8 * k); ctx.lineTo(4.7 * k, 5.6 * k); ctx.lineTo(0, 2.1 * k); ctx.lineTo(-4.7 * k, 5.6 * k);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = MAP_INK;
    ctx.stroke();
    ctx.fillStyle = dead ? MAP_COL_ARROW_DEAD_R : MAP_COL_ARROW_R;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -8.8 * k); ctx.lineTo(0, 2.1 * k); ctx.lineTo(-4.7 * k, 5.6 * k);
    ctx.closePath();
    ctx.fillStyle = dead ? MAP_COL_ARROW_DEAD_L : MAP_COL_ARROW_L;
    ctx.fill();
    ctx.setTransform(S, 0, 0, S, OX, OY);
  }

  // ═════════════════════════════════════════════════════════════════════════════════════════════
  // v4 – fog of war (CONTRACT §21.4)
  // ═════════════════════════════════════════════════════════════════════════════════════════════

  // Land mask (bitset like `fog`): a cell is land when any of the chart nodes around its centre is above the shore
  // line. Also finds the anchor of the „Nordtundra“ label. Falls back to sampling the world if no node grid is given.
  _fogLand(aux) {
    const land = new Uint8Array(MAP_FOG_BYTES), N = MAP_FOG_N;
    const H = aux ? aux.H : null, B = aux ? aux.B : null, BN = aux ? aux.BN : 0;
    let n = 0;
    if (H && BN > 2) {
      const f = (BN - 1) / N;
      for (let j = 0; j < N; j++) {
        const v = (j + 0.5) * f, v0 = Math.min(BN - 2, Math.floor(v));
        for (let i = 0; i < N; i++) {
          const u = (i + 0.5) * f, u0 = Math.min(BN - 2, Math.floor(u)), q = v0 * BN + u0;
          if (H[q] >= MAP_SHORE || H[q + 1] >= MAP_SHORE || H[q + BN] >= MAP_SHORE || H[q + BN + 1] >= MAP_SHORE) {
            const idx = j * N + i;
            land[idx >> 3] |= 1 << (idx & 7);
            n++;
          }
        }
      }
      // tundra in the northern half → label anchor
      if (B) {
        const half = WORLD_SIZE * 0.5, cstep = WORLD_SIZE / (BN - 1);
        let sx = 0, sz = 0, sn = 0;
        for (let bj = 0; bj < BN; bj++) {
          const z = -half + bj * cstep;
          if (z > -40) break;
          for (let bi = 0; bi < BN; bi++) {
            const q = bj * BN + bi;
            if (B[q] === 4 && H[q] >= 2) { sx += -half + bi * cstep; sz += z; sn++; }
          }
        }
        this._lblNorth = sn > 40 ? { x: sx / sn, z: sz / sn } : null;
      }
    } else {
      const w = G.world, cs = WORLD_SIZE / N, half = WORLD_SIZE * 0.5;
      const ok = w && typeof w.getHeight === 'function';
      for (let idx = 0; idx < N * N; idx++) {
        const h = ok ? w.getHeight(-half + ((idx % N) + 0.5) * cs, -half + (((idx / N) | 0) + 0.5) * cs) : 1;
        if (!(h < MAP_SHORE)) { land[idx >> 3] |= 1 << (idx & 7); n++; }
      }
    }
    this._land = land;
    this._landN = n;
  }

  // Reveals every cell whose centre lies within r metres of (x, z) (the cell under the point always).
  // Returns the number of newly revealed cells. No allocation.
  revealAt(x, z, r) {
    x = Number(x); z = Number(z); r = Number(r);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
    if (!(r > 0)) r = 0;
    if (r > WORLD_SIZE * 1.5) r = WORLD_SIZE * 1.5;
    const N = MAP_FOG_N, cs = WORLD_SIZE / N, half = WORLD_SIZE * 0.5, fog = this.fog;
    const fi = (x + half) / cs, fj = (z + half) / cs, rc = r / cs, rc2 = rc * rc;
    const ci = Math.floor(fi), cj = Math.floor(fj);
    const i0 = Math.max(0, Math.floor(fi - rc)), i1 = Math.min(N - 1, Math.floor(fi + rc));
    const j0 = Math.max(0, Math.floor(fj - rc)), j1 = Math.min(N - 1, Math.floor(fj + rc));
    const D = this._fogImg ? this._fogImg.data : null;
    let n = 0;
    for (let j = j0; j <= j1; j++) {
      const dz = j + 0.5 - fj, dz2 = dz * dz;
      for (let i = i0; i <= i1; i++) {
        const dx = i + 0.5 - fi;
        if (dx * dx + dz2 > rc2 && (i !== ci || j !== cj)) continue;
        const idx = j * N + i, byte = idx >> 3, bit = 1 << (idx & 7);
        if (fog[byte] & bit) continue;
        fog[byte] |= bit;
        if (D) D[idx * 4 + 3] = 0;
        n++;
      }
    }
    if (n) this._fogDirty = true;
    return n;
  }

  isRevealed(x, z) {
    x = Number(x); z = Number(z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const N = MAP_FOG_N, cs = WORLD_SIZE / N, half = WORLD_SIZE * 0.5;
    const i = Math.floor((x + half) / cs), j = Math.floor((z + half) / cs);
    if (i < 0 || j < 0 || i >= N || j >= N) return false;
    const idx = j * N + i;
    return (this.fog[idx >> 3] & (1 << (idx & 7))) !== 0;
  }

  // Share of the island's land cells that has been revealed (0..1). Sea cells do not count.
  exploredShare() {
    const fog = this.fog, land = this._land;
    let seen = 0, total = this._landN;
    if (land && total > 0) {
      for (let b = 0; b < MAP_FOG_BYTES; b++) seen += MAP_POP[fog[b] & land[b]];
    } else {
      for (let b = 0; b < MAP_FOG_BYTES; b++) seen += MAP_POP[fog[b]];
      total = MAP_FOG_N * MAP_FOG_N;
    }
    const s = seen / total;
    return s > 1 ? 1 : (s > 0 ? s : 0);
  }

  // Extensions (debug / tests): everything revealed, everything hidden.
  revealAll() { this.fog.fill(255); this._fogImg = null; this._fogDirty = true; return this.exploredShare(); }
  clearFog() { this.fog.fill(0); this._fogImg = null; this._fogDirty = true; }

  serialize() {
    const f = this.fog;
    let s = '';
    for (let i = 0; i < f.length; i += 1024) s += String.fromCharCode.apply(null, f.subarray(i, i + 1024));
    let b64 = '';
    try { b64 = btoa(s); } catch (e) { b64 = ''; }
    return { v: 1, n: MAP_FOG_N, fog: b64 };
  }

  // Clears the fog, decodes a stored one (only n === 256 with exactly 8192 bytes), then always reveals the
  // surroundings of the player, the landing beach and the village. Missing / damaged section = empty fog.
  deserialize(d) {
    const fog = this.fog;
    fog.fill(0);
    if (d && typeof d === 'object' && d.n === MAP_FOG_N && typeof d.fog === 'string' && d.fog.length) {
      let raw = null;
      try { raw = atob(d.fog); } catch (e) { raw = null; }
      if (raw && raw.length === MAP_FOG_BYTES) for (let i = 0; i < MAP_FOG_BYTES; i++) fog[i] = raw.charCodeAt(i) & 255;
    }
    this._fogImg = null;                                 // repainted from the bitset on the next world-map draw
    this._fogDirty = true;
    const w = G.world, p = G.player ? G.player.pos : null;
    if (p) this.revealAt(p.x, p.z, MAP_FOG_R);
    if (w && w.spawnPoint) this.revealAt(w.spawnPoint.x, w.spawnPoint.z, MAP_FOG_R);
    if (w && w.village) this.revealAt(w.village.x, w.village.z, MAP_FOG_R);
    this._fogAcc = MAP_FOG_EVERY;
  }

  // The 256² fog ImageData (alpha 255 = unexplored), created / repainted from the bitset when needed.
  _fogImage() {
    if (this._fogImg) return this._fogImg;
    let img = null;
    try { img = new ImageData(MAP_FOG_N, MAP_FOG_N); } catch (e) { img = null; }
    if (!img) return null;
    const D = img.data, fog = this.fog, n = MAP_FOG_N * MAP_FOG_N;
    for (let idx = 0, o = 0; idx < n; idx++, o += 4) {
      D[o] = 255; D[o + 1] = 255; D[o + 2] = 255;
      D[o + 3] = fog[idx >> 3] & (1 << (idx & 7)) ? 0 : 255;
    }
    this._fogImg = img;
    this._fogDirty = true;
    return img;
  }

  // ═════════════════════════════════════════════════════════════════════════════════════════════
  // v4 – world map (CONTRACT §21.4)
  // ═════════════════════════════════════════════════════════════════════════════════════════════

  // Size-independent caches: parchment tile + recoloured chart (rebuilt when the base chart changes).
  _wmTextures() {
    let wm = this._wm;
    if (!wm) {
      wm = this._wm = {
        tile: null, chart: null, chartVer: -1, cv: null, W: 0, H: 0, ratio: 1, qx: 0, qy: 0, S: 0, U: 1,
        under: null, over: null, fogMask: null, fogSoft: null, fogComp: null, fogHash: -1, fogS: 0, sheet: null
      };
    }
    if (!wm.tile) wm.tile = MAP_parchmentTile(384);
    if (this.base && wm.chartVer !== this._baseVer) {
      wm.chart = MAP_parchmentChart(this.base);
      wm.chartVer = this._baseVer;
      wm.under = null;                                   // the sheet shows the chart → rebuild it
    }
    return wm;
  }

  // World → canvas backing-store pixels of the current world-map layout.
  _wmX(x) { const wm = this._wm; return wm.qx + (x + WORLD_SIZE * 0.5) / WORLD_SIZE * wm.S; }
  _wmY(z) { const wm = this._wm; return wm.qy + (z + WORLD_SIZE * 0.5) / WORLD_SIZE * wm.S; }

  // Layout for a W × H backing store: chart square centred, framed by the rune band, on a torn parchment sheet.
  _wmLayout(W, H) {
    const wm = this._wm, mn = Math.min(W, H);
    wm.W = W; wm.H = H;
    wm.pad = Math.round(mn * 0.022);                     // sheet inset from the canvas edge
    wm.band = Math.max(8, Math.round(mn * 0.042));       // rune band
    const S = Math.max(16, Math.floor(mn - 2 * wm.pad - 2 * wm.band - mn * 0.05));
    wm.S = S;
    wm.qx = Math.round((W - S) / 2);
    wm.qy = Math.round((H - S) / 2);
    wm.U = S / 800;
    // torn outline of the sheet (deterministic)
    const rng = new SeededRNG(7123), pts = [];
    const x0 = wm.pad, y0 = wm.pad, x1 = W - wm.pad, y1 = H - wm.pad, st = Math.max(6, mn * 0.018), j = mn * 0.0045;
    for (let x = x0; x < x1; x += st) pts.push(x, y0 + rng.range(-j, j));
    for (let y = y0; y < y1; y += st) pts.push(x1 + rng.range(-j, j), y);
    for (let x = x1; x > x0; x -= st) pts.push(x, y1 + rng.range(-j, j));
    for (let y = y1; y > y0; y -= st) pts.push(x0 + rng.range(-j, j), y);
    wm.sheet = pts;
    wm.under = null; wm.over = null; wm.fogComp = null; wm.fogHash = -1;
  }

  _wmSheetPath(ctx) {
    const p = this._wm.sheet;
    ctx.beginPath();
    for (let i = 0; i < p.length; i += 2) { if (i === 0) ctx.moveTo(p[i], p[i + 1]); else ctx.lineTo(p[i], p[i + 1]); }
    ctx.closePath();
  }

  // Static lower layer: the parchment sheet with stains, folds and burnt edges, and the chart printed onto it.
  _wmBuildUnder() {
    const wm = this._wm, W = wm.W, H = wm.H, mn = Math.min(W, H), U = wm.U;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const pat = ctx.createPattern(wm.tile, 'repeat');
    // sheet with a soft drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = mn * 0.018;
    ctx.shadowOffsetY = mn * 0.004;
    this._wmSheetPath(ctx);
    ctx.fillStyle = '#d8bf8c';
    ctx.fill();
    ctx.restore();
    ctx.save();
    this._wmSheetPath(ctx);
    ctx.clip();
    ctx.fillStyle = pat || '#e6d2a4';
    ctx.fillRect(0, 0, W, H);
    // large, soft tone variation + stains (deterministic)
    const rng = new SeededRNG(9241);
    for (let q = 0; q < 9; q++) {
      const x = rng.range(0, W), y = rng.range(0, H), r = rng.range(0.12, 0.35) * mn;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const dark = q % 3 !== 0;
      g.addColorStop(0, dark ? 'rgba(140,96,44,0.10)' : 'rgba(255,246,220,0.12)');
      g.addColorStop(1, dark ? 'rgba(140,96,44,0)' : 'rgba(255,246,220,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let q = 0; q < 2; q++) {                          // mead rings
      const x = rng.range(0.1, 0.9) * W, y = rng.range(0.1, 0.9) * H, r = rng.range(0.035, 0.06) * mn;
      ctx.lineWidth = r * 0.12;
      ctx.strokeStyle = 'rgba(120,74,30,0.10)';
      ctx.beginPath(); ctx.arc(x, y, r, rng.range(0, 6), rng.range(0, 6) + 4.6); ctx.stroke();
      ctx.lineWidth = r * 0.05;
      ctx.strokeStyle = 'rgba(110,64,24,0.12)';
      ctx.beginPath(); ctx.arc(x + r * 0.05, y, r * 1.04, 0, MAP_TAU); ctx.stroke();
    }
    // the chart, then the paper grain multiplied over it so that it looks printed onto the sheet
    if (wm.chart) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(wm.chart, wm.qx, wm.qy, wm.S, wm.S);
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = pat || '#e6d2a4';
      ctx.fillRect(wm.qx, wm.qy, wm.S, wm.S);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    } else {
      ctx.fillStyle = 'rgba(92,116,112,0.5)';
      ctx.fillRect(wm.qx, wm.qy, wm.S, wm.S);
    }
    // fold creases
    ctx.lineWidth = Math.max(1, 1.4 * U);
    for (let q = 0; q < 2; q++) {
      ctx.strokeStyle = q ? 'rgba(255,246,222,0.16)' : 'rgba(80,50,20,0.13)';
      const o = q ? 1.6 * U : 0;
      ctx.beginPath();
      ctx.moveTo(W / 2 + o, 0); ctx.lineTo(W / 2 + o, H);
      ctx.moveTo(0, H / 2 + o); ctx.lineTo(W, H / 2 + o);
      ctx.stroke();
    }
    // wide sheet: title + longship in the left margin, rune seal in the right one; tall sheet: title above,
    // longship below the chart
    const side = wm.qx - wm.band - wm.pad, top = wm.qy - wm.band - wm.pad;
    if (side > H * 0.2) {
      const lx = wm.pad + side * 0.5, rx = W - wm.pad - side * 0.5;
      MAP_wmTitle(ctx, lx, H * 0.2, side * 0.84, H * 0.075, U);
      MAP_longshipSketch(ctx, lx, H * 0.6, Math.min(side * 0.7, H * 0.36), U);
      MAP_runeSeal(ctx, rx, H * 0.42, Math.min(side * 0.36, H * 0.19), U);
    } else if (top > W * 0.16) {
      MAP_wmTitle(ctx, W * 0.5, wm.pad + top * 0.42, W * 0.7, top * 0.36, U);
      const L = Math.min(W * 0.5, top * 0.9);
      MAP_longshipSketch(ctx, W * 0.5, H - wm.pad - top * 0.5 + L * 0.2, L, U);
    }
    // burnt, darkened edges (the clip keeps the inner half of each stroke)
    this._wmSheetPath(ctx);
    for (let q = 0; q < 6; q++) {
      ctx.lineWidth = mn * (0.11 - q * 0.017);
      ctx.strokeStyle = 'rgba(92,52,18,' + (0.05 + q * 0.018).toFixed(3) + ')';
      ctx.stroke();
    }
    ctx.lineWidth = Math.max(1.5, 2.4 * U);
    ctx.strokeStyle = 'rgba(46,22,6,0.85)';
    ctx.stroke();
    ctx.restore();
    wm.under = cv;
  }

  // Static upper layer: double ink border with the rune band, corner knots, the 100 m graticule ticks, compass
  // rose, scale bar and the sea name. Drawn above the fog so it always reads.
  _wmBuildOver() {
    const wm = this._wm, W = wm.W, H = wm.H, U = wm.U, S = wm.S, b = wm.band;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const x0 = wm.qx, y0 = wm.qy, x1 = x0 + S, y1 = y0 + S;
    const ox0 = x0 - b, oy0 = y0 - b, ox1 = x1 + b, oy1 = y1 + b;
    // band tint
    ctx.beginPath();
    ctx.rect(ox0, oy0, ox1 - ox0, oy1 - oy0);
    ctx.rect(x0, y0, S, S);
    ctx.fillStyle = 'rgba(126,82,36,0.13)';
    ctx.fill('evenodd');
    // double ink lines
    ctx.strokeStyle = MAP_WM_INK;
    ctx.lineJoin = 'miter';
    ctx.lineWidth = Math.max(1.5, 3 * U);
    ctx.strokeRect(ox0, oy0, ox1 - ox0, oy1 - oy0);
    ctx.lineWidth = Math.max(0.8, 1 * U);
    ctx.strokeRect(ox0 + 4.5 * U, oy0 + 4.5 * U, ox1 - ox0 - 9 * U, oy1 - oy0 - 9 * U);
    ctx.lineWidth = Math.max(1.2, 2 * U);
    ctx.strokeRect(x0, y0, S, S);
    ctx.lineWidth = Math.max(0.7, 0.8 * U);
    ctx.strokeRect(x0 - 3.5 * U, y0 - 3.5 * U, S + 7 * U, S + 7 * U);
    // graticule: a tick every 100 m on the inner line
    ctx.beginPath();
    const tl = b * 0.22;
    for (let m = 50; m < WORLD_SIZE; m += 100) {
      const t = m / WORLD_SIZE * S;
      ctx.moveTo(x0 + t, y0); ctx.lineTo(x0 + t, y0 - tl);
      ctx.moveTo(x0 + t, y1); ctx.lineTo(x0 + t, y1 + tl);
      ctx.moveTo(x0, y0 + t); ctx.lineTo(x0 - tl, y0 + t);
      ctx.moveTo(x1, y0 + t); ctx.lineTo(x1 + tl, y0 + t);
    }
    ctx.lineWidth = Math.max(0.7, 0.9 * U);
    ctx.stroke();
    // rune band (between the corner knots)
    const mid = b * 0.5 + 1.5 * U, hh = b * 0.2;
    ctx.beginPath();
    MAP_runeRow(ctx, x0 + 2 * U, y0 - mid, x1 - 2 * U, y0 - mid, hh, 0);
    MAP_runeRow(ctx, x1 + mid, y0 + 2 * U, x1 + mid, y1 - 2 * U, hh, 1);
    MAP_runeRow(ctx, x1 - 2 * U, y1 + mid, x0 + 2 * U, y1 + mid, hh, 2);
    MAP_runeRow(ctx, x0 - mid, y1 - 2 * U, x0 - mid, y0 + 2 * U, hh, 3);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(0.9, hh * 0.3);
    ctx.strokeStyle = 'rgba(58,36,19,0.88)';
    ctx.stroke();
    // corner knots: a square plate with a ring and a woven diamond
    for (let q = 0; q < 4; q++) {
      const cx = q & 1 ? x1 + b / 2 : x0 - b / 2, cy = q & 2 ? y1 + b / 2 : y0 - b / 2, h = b * 0.5;
      ctx.fillStyle = 'rgba(126,82,36,0.22)';
      ctx.fillRect(cx - h, cy - h, b, b);
      ctx.lineWidth = Math.max(0.8, 1.1 * U);
      ctx.strokeStyle = MAP_WM_INK;
      ctx.strokeRect(cx - h, cy - h, b, b);
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.62, 0, MAP_TAU); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.86); ctx.lineTo(cx + h * 0.86, cy); ctx.lineTo(cx, cy + h * 0.86); ctx.lineTo(cx - h * 0.86, cy); ctx.closePath();
      ctx.moveTo(cx - h * 0.43, cy - h * 0.43); ctx.lineTo(cx + h * 0.43, cy + h * 0.43);
      ctx.moveTo(cx + h * 0.43, cy - h * 0.43); ctx.lineTo(cx - h * 0.43, cy + h * 0.43);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, h * 0.16, 0, MAP_TAU);
      ctx.fillStyle = '#8c2214'; ctx.fill(); ctx.stroke();
    }
    // compass rose in the north-eastern sea, scale bar in the south-western sea
    MAP_compassRose(ctx, this._wmX(405), this._wmY(-405), S * 0.07, U);
    MAP_scaleBar(ctx, this._wmX(-505), this._wmY(495), 100 / WORLD_SIZE * S, U);
    MAP_wmLabel(ctx, 'Nordmeer', this._wmX(-330), this._wmY(-500), S * 0.026, 0.9, true);
    wm.over = cv;
  }

  // Fog layer (chart square, backing px): unexplored = dark sepia veil with paper mottling, soft edges.
  _wmBuildFog() {
    const wm = this._wm, S = wm.S, P = MAP_FOG_PAD, N = MAP_FOG_N;
    const img = this._fogImage();
    if (!wm.fogMask) {
      const c = document.createElement('canvas');
      c.width = N + 2 * P; c.height = N + 2 * P;
      const cx = c.getContext('2d');
      cx.fillStyle = '#fff';
      cx.fillRect(0, 0, c.width, c.height);              // opaque rim = unexplored beyond the chart edge
      wm.fogMask = c;
      const s = document.createElement('canvas');
      s.width = c.width; s.height = c.height;
      wm.fogSoft = s;
    }
    if (img) wm.fogMask.getContext('2d').putImageData(img, P, P);
    const sx = wm.fogSoft.getContext('2d');
    sx.clearRect(0, 0, wm.fogSoft.width, wm.fogSoft.height);
    const blur = 'filter' in sx;
    if (blur) sx.filter = 'blur(1.3px)';
    sx.drawImage(wm.fogMask, 0, 0);
    if (blur) sx.filter = 'none';
    if (!wm.fogComp || wm.fogS !== S) {
      wm.fogComp = document.createElement('canvas');
      wm.fogComp.width = S; wm.fogComp.height = S;
      wm.fogS = S;
    }
    const ctx = wm.fogComp.getContext('2d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = MAP_COL_FOG;
    ctx.fillRect(0, 0, S, S);
    const pat = wm.tile ? ctx.createPattern(wm.tile, 'repeat') : null;
    if (pat) {                                            // mottled like old, smoke-darkened paper
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, S, S);
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'destination-in';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(wm.fogSoft, P, P, N, N, 0, 0, S, S);
    ctx.globalCompositeOperation = 'source-over';
    this._fogDirty = false;
  }

  _fogHash() {
    const f = this.fog;
    let h = 2166136261;
    for (let i = 0; i < MAP_FOG_BYTES; i++) h = Math.imul(h ^ f[i], 16777619);
    return h >>> 0;
  }

  // Share of revealed sample cells around (x, z) (labels fade in as their region is explored).
  _seenAround(x, z, r) {
    let n = 0;
    for (let q = 0; q < 9; q++) {
      const dx = q % 3 - 1, dz = ((q / 3) | 0) - 1;
      if (this.isRevealed(x + dx * r, z + dz * r)) n++;
    }
    return n / 9;
  }

  // Draws the whole world map into `canvas` (CONTRACT §21.4). Cheap enough for 4 calls per second: three cached
  // layers (sheet + chart, fog, frame) plus labels and POIs. Returns true if something was drawn.
  drawWorldMap(canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const wm = this._wmTextures();
    // backing store = CSS size × DPR (≤ 2048), only touched when it changes
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    let ratio = 1;
    if (cw > 0 && ch > 0) {
      ratio = clamp(window.devicePixelRatio || 1, 1, 3);
      if (cw * ratio > MAP_WM_MAX) ratio = MAP_WM_MAX / cw;
      if (ch * ratio > MAP_WM_MAX) ratio = MAP_WM_MAX / ch;
      const bw = Math.max(1, Math.round(cw * ratio)), bh = Math.max(1, Math.round(ch * ratio));
      if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
      ratio = canvas.width / cw;
    }
    const W = canvas.width, H = canvas.height;
    if (!(W > 8) || !(H > 8)) return false;
    if (wm.cv !== canvas || wm.W !== W || wm.H !== H) { wm.cv = canvas; this._wmLayout(W, H); }
    wm.ratio = ratio > 0 ? ratio : 1;
    if (!wm.under) this._wmBuildUnder();
    if (!wm.over) this._wmBuildOver();
    const fh = this._fogHash();
    if (fh !== wm.fogHash || !wm.fogComp || this._fogDirty) {
      if (fh !== wm.fogHash && !this._fogDirty) this._fogImg = null;   // somebody wrote `fog` directly → repaint
      this._wmBuildFog();
      wm.fogHash = fh;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(wm.under, 0, 0);
    ctx.drawImage(wm.fogComp, wm.qx, wm.qy);
    ctx.drawImage(wm.over, 0, 0);
    this._wmLabels(ctx);
    this._wmDrawPois(ctx);
    return true;
  }

  // Region names: fade in with the exploration of their surroundings (faintly legible under the fog).
  _wmLabels(ctx) {
    const wm = this._wm, w = G.world, px = wm.S * 0.024;
    if (!w) return;
    const v = w.village;
    if (v && Number.isFinite(v.x) && Number.isFinite(v.z)) {
      // the bay south of the outpost: between the moored ships, or just off the village
      let bx = v.x, bz = v.z + 62, n = 0, sx = 0, sz = 0;
      const ships = v.ships;
      if (ships && ships.length) {
        for (let i = 0; i < ships.length; i++) { const s = ships[i]; if (s && Number.isFinite(s.x) && Number.isFinite(s.z)) { sx += s.x; sz += s.z; n++; } }
        if (n) { bx = sx / n - 10; bz = sz / n + 34; }
      }
      MAP_wmLabel(ctx, 'Kattegat-Bucht', this._wmX(bx), this._wmY(bz), px, 0.3 + 0.7 * this._seenAround(bx, bz - 20, 25), true);
    }
    const sp = w.spawnPoint;
    if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.z)) {
      MAP_wmLabel(ctx, 'Strand der Ankunft', this._wmX(sp.x + 36), this._wmY(sp.z + 6), px * 0.86, 0.3 + 0.7 * this._seenAround(sp.x, sp.z, 25), false, 'left');
    }
    const nt = this._lblNorth || { x: 0, z: -300 };
    MAP_wmLabel(ctx, 'Nordtundra', this._wmX(nt.x), this._wmY(nt.z), px * 1.15, 0.3 + 0.7 * this._seenAround(nt.x, nt.z, 40), false);
  }

  // Collects and draws every point of interest; the list is kept for worldMapPois() / worldMapHit().
  _wmDrawPois(ctx) {
    const wm = this._wm, w = G.world, bld = G.building, crs = G.creatures, boats = G.boats, player = G.player;
    const g = clamp(wm.S / 470, 0.6, 5), ratio = wm.ratio;
    const pois = [];
    const add = (kind, id, x, z, label, travel) => {
      const p = { kind, id, x, z, label, travel: travel || null, cx: this._wmX(x) / ratio, cy: this._wmY(z) / ratio };
      pois.push(p);
      return p;
    };
    const glow = (spr, x, y, r, a) => { if (!spr) return; ctx.globalAlpha = a; ctx.drawImage(spr, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; };
    const at = (x, y, k) => { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); };
    const fin = Number.isFinite;
    const gl = this._wmGlows();

    // Small POIs that would vanish under the player arrow (bed, companions, own boat nearby …) move out to a ring
    // around it along their true bearing; several of them fan out so they never stack. Sets nx/ny (drawn position).
    const pl = player && player.pos && fin(player.pos.x) && fin(player.pos.z) ? player : null;
    const pmx = pl ? this._wmX(pl.pos.x) : 0, pmy = pl ? this._wmY(pl.pos.z) : 0, nudgeR = MAP_WM_NUDGE * g;
    const used = this._wmNudgeA || (this._wmNudgeA = new Float32Array(16));
    let nUsed = 0, nx = 0, ny = 0;
    const nudge = (mx, my) => {
      nx = mx; ny = my;
      if (!pl) return;
      const dx = mx - pmx, dy = my - pmy, d = Math.sqrt(dx * dx + dy * dy);
      if (d >= nudgeR) return;
      let a = d > 0.5 * g ? Math.atan2(dy, dx) : -0.75;
      for (let t = 0; t < 10; t++) {
        let clash = false;
        for (let j = 0; j < nUsed; j++) {
          let da = Math.abs(a - used[j]) % MAP_TAU;
          if (da > Math.PI) da = MAP_TAU - da;
          if (da < 0.62) { clash = true; break; }
        }
        if (!clash) break;
        a += 0.66;
      }
      if (nUsed < used.length) used[nUsed++] = a;
      nx = pmx + Math.cos(a) * nudgeR; ny = pmy + Math.sin(a) * nudgeR;
    };
    const drawnAt = (p) => { p.cx = nx / ratio; p.cy = ny / ratio; return p; };

    // runestones: read ones grey, unread ones glowing — only where the fog is lifted (or once read)
    const stones = w ? w.runestones : null;
    if (stones) {
      for (let i = 0; i < stones.length; i++) {
        const rs = stones[i];
        if (!rs || !rs.pos || !fin(rs.pos.x) || !fin(rs.pos.z)) continue;
        if (!rs.read && !this.isRevealed(rs.pos.x, rs.pos.z)) continue;
        nudge(this._wmX(rs.pos.x), this._wmY(rs.pos.z));
        const x = nx, y = ny;
        const orange = rs.color === 0xff7a1e;
        if (!rs.read) glow(orange ? gl.orange : gl.blue, x, y, 13 * g, 0.75);
        at(x, y, g * 1.15);
        MAP_runeMark(ctx, 0, 0, rs.read ? MAP_COL_RUNE_READ : (orange ? MAP_COL_RUNE_ORANGE : MAP_COL_RUNE_BLUE));
        ctx.restore();
        drawnAt(add('runestone', 'runestone:' + (rs.id !== undefined ? rs.id : i), rs.pos.x, rs.pos.z, 'Runenstein', null));
      }
    }

    // v6 (§23.18): loot bags — brown sack glyph, only where the fog is lifted
    const bags = w ? w.bags : null;
    if (bags && bags.length) {
      for (let i = 0; i < bags.length; i++) {
        const b = bags[i];
        if (!b || !fin(b.x) || !fin(b.z) || !this.isRevealed(b.x, b.z)) continue;
        nudge(this._wmX(b.x), this._wmY(b.z));
        MAP_sack(ctx, nx, ny, g * 1.05);
        drawnAt(add('bag', 'bag:' + (b.id !== undefined ? b.id : i), b.x, b.z, 'Beutebeutel', null));
      }
    }

    // rune altars: the village altar + own `rune_altar` pieces
    const v = w ? w.village : null;
    const altar = v ? v.altar : null;
    const drawAltar = (x, z, id, mx0, my0) => {
      nudge(mx0, my0);
      const mx = nx, my = ny;
      glow(gl.violet, mx, my, 12 * g, 0.8);
      at(mx, my, g * 1.05);
      MAP_altarGlyph(ctx);
      ctx.restore();
      const p = add('altar', id, x, z, 'Runen-Opferaltar', null);
      p.cx = mx / ratio; p.cy = my / ratio;                 // where it is drawn (may sit on the village badge's rim)
    };
    const pieces = bld && bld.pieces;
    if (pieces) {
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        if (!p || p.id !== 'rune_altar' || p._dead || !p.pos || !fin(p.pos.x) || !fin(p.pos.z)) continue;
        drawAltar(p.pos.x, p.pos.z, 'altar:' + (p.uid !== undefined ? p.uid : i), this._wmX(p.pos.x), this._wmY(p.pos.z));
      }
    }

    // beds (the home bed within 3.4 m of the respawn point golden) — fast-travel targets
    const beds = bld && typeof bld.beds === 'function' ? bld.beds() : null;
    if (beds && beds.length) {
      const spn = player && player.spawn ? player.spawn : null;
      let home = -1;
      if (spn && fin(spn.x) && fin(spn.z)) {
        let best = 3.4 * 3.4;
        for (let i = 0; i < beds.length; i++) {
          const b = beds[i];
          if (!b) continue;
          const dx = b.x - spn.x, dz = b.z - spn.z, d2 = dx * dx + dz * dz;
          if (d2 < best) { best = d2; home = i; }
        }
      }
      for (let i = 0; i < beds.length; i++) {
        const b = beds[i];
        if (!b || !fin(b.x) || !fin(b.z) || i === home) continue;
        nudge(this._wmX(b.x), this._wmY(b.z));
        at(nx, ny, g * 1.05);
        MAP_house(ctx, 0, 0, 1, MAP_COL_BED);
        ctx.restore();
        drawnAt(add('bed', 'bed:' + i, b.x, b.z, 'Bett', { x: b.x, z: b.z, yaw: 0 }));
      }
      if (home >= 0) {
        const b = beds[home];
        nudge(this._wmX(b.x), this._wmY(b.z));
        const mx = nx, my = ny;
        glow(gl.gold, mx, my, 11 * g, 0.8);
        at(mx, my, g * 1.2);
        MAP_house(ctx, 0, 0, 1, MAP_COL_HOME);
        ctx.restore();
        drawnAt(add('home', 'bed:' + home, b.x, b.z, 'Zuhause (Bett)', { x: b.x, z: b.z, yaw: 0 }));
      }
    }

    // boats (not the one the player sits in)
    const own = player ? player.boat : null;
    const bl = boats ? boats.list : null;
    if (bl) {
      for (let i = 0; i < bl.length; i++) {
        const b = bl[i];
        if (!b || b === own || !b.pos || !fin(b.pos.x) || !fin(b.pos.z)) continue;
        // the legend's brown karve with its sail (upright; the blue minimap hull read like a runestone mark)
        nudge(this._wmX(b.pos.x), this._wmY(b.pos.z));
        at(nx, ny, g * 0.95);
        MAP_shipGlyph(ctx);
        ctx.restore();
        drawnAt(add('boat', 'boat:' + (b.id !== undefined ? b.id : i), b.pos.x, b.pos.z, 'Karve', null));
      }
    }

    // tamed companions (green) and elementals (their element colour with a ring)
    const list = crs ? crs.list : null;
    if (list) {
      const EL = typeof ELEMENTALS !== 'undefined' ? ELEMENTALS : null;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (!c || !c.tamed || c.transient || c.alive === false || c.state === 'dead' || !c.pos || !fin(c.pos.x) || !fin(c.pos.z)) continue;
        nudge(this._wmX(c.pos.x), this._wmY(c.pos.z));
        const mx = nx, my = ny;
        const form = c.elem && EL ? EL[c.species] : null;
        const name = typeof c.displayName === 'function' ? c.displayName() : (c.name || (c.def && c.def.name) || 'Gefährte');
        if (form) {
          const col = form.css || '#b48cff';
          at(mx, my, g);
          ctx.lineWidth = 3.4; ctx.strokeStyle = MAP_INK;
          ctx.beginPath(); ctx.arc(0, 0, 6.4, 0, MAP_TAU); ctx.stroke();
          ctx.lineWidth = 1.7; ctx.strokeStyle = col;
          ctx.beginPath(); ctx.arc(0, 0, 6.4, 0, MAP_TAU); ctx.stroke();
          MAP_dot(ctx, 0, 0, 3.4, col, MAP_INK);
          ctx.restore();
          drawnAt(add('elemental', 'creature:' + (c.id !== undefined ? c.id : i), c.pos.x, c.pos.z, name, null));
        } else {
          at(mx, my, g);
          MAP_dot(ctx, 0, 0, 3.3, MAP_COL_TAMED, MAP_COL_TAMED_EDGE);
          ctx.restore();
          drawnAt(add('companion', 'creature:' + (c.id !== undefined ? c.id : i), c.pos.x, c.pos.z, name, null));
        }
      }
    }

    // the outpost (always visible) — fast-travel target
    if (v && fin(v.x) && fin(v.z)) {
      const mx = this._wmX(v.x), my = this._wmY(v.z);
      glow(gl.gold, mx, my, 16 * g, 0.85);
      at(mx, my, g * 1.55);
      MAP_villageBadge(ctx, 0, 0, 1, 1, -0.9);
      ctx.restore();
      ctx.globalAlpha = 1;
      // v5 (§22.16): Runen-Gelehrter + sealed rune portal — one rune-ring glyph set into the emblem (inner edge of the
      // face, along the portal's true bearing); two POIs (no travel) at the drawn spot
      const po = v.portal, sch = v.scholar;
      const poOk = !!po && fin(po.x) && fin(po.z), schOk = !!sch && fin(sch.x) && fin(sch.z);
      if (poOk || schOk) {
        const ox = poOk ? po.x : sch.x, oz = poOk ? po.z : sch.z;
        const dx = ox - v.x, dz = oz - v.z, d = Math.sqrt(dx * dx + dz * dz);
        const ux = d > 0.5 ? dx / d : 0.83, uy = d > 0.5 ? dz / d : -0.55;
        const sk = g * 1.55, gx = mx + ux * 5.5 * sk, gy = my + uy * 5.5 * sk;
        glow(gl.violet, gx, gy, 7 * g, 0.7);
        MAP_portalGlyph(ctx, gx, gy, 0.82 * sk, -0.6);
        if (schOk) { const p = add('scholar', 'scholar', sch.x, sch.z, 'Runen-Gelehrter', null); p.cx = gx / ratio; p.cy = gy / ratio; }
        if (poOk) { const p = add('portal', 'portal', po.x, po.z, 'Runenportal (versiegelt)', null); p.cx = gx / ratio; p.cy = gy / ratio; }
      }
      if (altar && fin(altar.x) && fin(altar.z)) {
        // the altar stands inside the outpost: under the badge it moves out to the badge's rim (true bearing)
        let ax = this._wmX(altar.x), ay = this._wmY(altar.z);
        const dx = ax - mx, dy = ay - my, d = Math.sqrt(dx * dx + dy * dy), rim = (MAP_VIL_R + 0.75) * 1.55 * g + 3.2 * g;
        if (d < rim) {
          const ux = d > 0.5 ? dx / d : -0.6, uy = d > 0.5 ? dy / d : 0.8;
          ax = mx + ux * rim; ay = my + uy * rim;
        }
        drawAltar(altar.x, altar.z, 'altar:village', ax, ay);
      }
      const tr = v.travel;
      const travel = tr && fin(tr.x) && fin(tr.z) ? { x: tr.x, z: tr.z, yaw: fin(tr.yaw) ? tr.yaw : 0 } : { x: v.x, z: v.z, yaw: 0 };
      // hit radius = the drawn badge (its rim reaches ≈ 16 CSS px on large windows, more than MAP_WM_HIT)
      add('village', 'village', v.x, v.z, 'Kattegat-Außenposten', travel).hr = (MAP_VIL_R * 1.55 * g + 1.5) / ratio;
    }

    // the alpha beast of the tavern rumour (always visible)
    const rc = crs && typeof crs.rumorTarget === 'function' ? crs.rumorTarget() : null;
    if (rc && rc.alive !== false && rc.state !== 'dead' && rc.pos && fin(rc.pos.x) && fin(rc.pos.z)) {
      const mx = this._wmX(rc.pos.x), my = this._wmY(rc.pos.z);
      glow(gl.red, mx, my, 18 * g, 0.95);
      at(mx, my, g * 1.3);
      ctx.lineWidth = 1.4; ctx.strokeStyle = MAP_COL_RUMOR_EYE;
      ctx.beginPath(); ctx.arc(0, 0, 8.2, 0, MAP_TAU); ctx.stroke();
      MAP_skull(ctx, 0, 0, 1);
      ctx.restore();
      const def = rc.def || (typeof CREATURE_DEFS !== 'undefined' ? CREATURE_DEFS[rc.species] : null);
      add('rumor', 'rumor', rc.pos.x, rc.pos.z, 'Gerücht: Alpha-' + (def && def.name ? def.name : 'Bestie'), null).hr = (9.5 * 1.3 * g) / ratio;
    }

    // the player on top: golden arrow (heading of boat / mount / player) on a light ring
    if (player && player.pos && fin(player.pos.x) && fin(player.pos.z)) {
      const mount = player.mount || null, boat = player.boat || null;
      let yaw = boat ? boat.yaw : (mount ? mount.yaw : player.yaw);
      if (!fin(yaw)) yaw = 0;
      const mx = this._wmX(player.pos.x), my = this._wmY(player.pos.z);
      glow(gl.white, mx, my, 14 * g, 0.55);
      at(mx, my, g);
      ctx.lineWidth = 3; ctx.strokeStyle = MAP_INK;
      ctx.beginPath(); ctx.arc(0, 0, 11, 0, MAP_TAU); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = MAP_COL_ARROW_R;
      ctx.beginPath(); ctx.arc(0, 0, 11, 0, MAP_TAU); ctx.stroke();
      ctx.rotate(Math.PI - yaw);
      const k = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, -8.8 * k); ctx.lineTo(4.7 * k, 5.6 * k); ctx.lineTo(0, 2.1 * k); ctx.lineTo(-4.7 * k, 5.6 * k);
      ctx.closePath();
      ctx.lineJoin = 'round'; ctx.lineWidth = 2.4; ctx.strokeStyle = MAP_INK; ctx.stroke();
      ctx.fillStyle = player.dead ? MAP_COL_ARROW_DEAD_R : MAP_COL_ARROW_R; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -8.8 * k); ctx.lineTo(0, 2.1 * k); ctx.lineTo(-4.7 * k, 5.6 * k);
      ctx.closePath();
      ctx.fillStyle = player.dead ? MAP_COL_ARROW_DEAD_L : MAP_COL_ARROW_L; ctx.fill();
      ctx.restore();
      add('player', 'player', player.pos.x, player.pos.z, 'Du', null);
    }
    ctx.globalAlpha = 1;
    this._wmPois = pois;
  }

  // Glow sprites for the world map (built once, scaled on use).
  _wmGlows() {
    const wm = this._wm;
    if (!wm.glows) {
      wm.glows = {
        gold: MAP_glowSprite(1, 32, 255, 214, 110, 0.85),
        violet: MAP_glowSprite(1, 32, 186, 120, 255, 0.85),
        blue: MAP_glowSprite(1, 32, 90, 190, 255, 0.85),
        orange: MAP_glowSprite(1, 32, 255, 150, 40, 0.9),
        red: MAP_glowSprite(1, 32, 255, 60, 30, 0.95),
        white: MAP_glowSprite(1, 32, 255, 246, 214, 0.9)
      };
    }
    return wm.glows;
  }

  // POIs of the last drawWorldMap(): [{ kind, id, x, z, label, travel: {x, z, yaw} | null, cx, cy }] (cx/cy in CSS px).
  worldMapPois() { return this._wmPois; }

  // The POI under (cssX, cssY) of the canvas: nearest within 14 CSS px (or the drawn radius `hr` of a big badge),
  // fast-travel targets preferred. null if none.
  worldMapHit(canvas, cssX, cssY) {
    cssX = Number(cssX); cssY = Number(cssY);
    if (!Number.isFinite(cssX) || !Number.isFinite(cssY)) return null;
    const pois = this._wmPois;
    let best = null, bd = Infinity, bestT = null, bdT = Infinity;
    for (let i = 0; i < pois.length; i++) {
      const p = pois[i], dx = p.cx - cssX, dy = p.cy - cssY, d2 = dx * dx + dy * dy;
      // big badges (village, rumour) carry their drawn radius `hr`; everything else MAP_WM_HIT
      const hr = p.hr > MAP_WM_HIT ? p.hr : MAP_WM_HIT;
      if (!(d2 <= hr * hr)) continue;
      if (d2 < bd) { bd = d2; best = p; }
      if (p.travel && d2 < bdT) { bdT = d2; bestT = p; }
    }
    return bestT || best;
  }
}
