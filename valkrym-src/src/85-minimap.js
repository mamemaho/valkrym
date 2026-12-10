// VALKRYM — 85-minimap.js
// Round bronze-framed minimap: a pre-rendered "Viking sea chart" of the whole island (offscreen canvas), scrolled
// north-up under the player, plus live markers (companions, beasts, boats, beds, fires, runestones, dock).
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

function MAP_buildBase(world, N) {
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
  return cv;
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
    this._glowFire = null; this._glowRed = null; this._glowBlue = null; this._glowGold = null; this._cone = null;
    this._lastX = 0; this._lastZ = 0; this._lastYaw = 0; this._lastCam = 0;
    this._rimLeft = 0;
    this._rimAng = new Float32Array(MAP_RIM_MAX);        // directions of the rim arrows placed this frame
    this._hasHome = false;
    this._onDirty = () => { this._dirty = true; };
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
    this.base = MAP_buildBase(G.world, MAP_BASE_N);
    this._setupSize();
    this._fitResolution();

    const ev = G.events;
    ev.on('loaded', this._onDirty);
    ev.on('structuresChanged', this._onDirty);
    ev.on('creaturesChanged', this._onDirty);
    ev.on('mountChanged', this._onDirty);
    ev.on('playerRespawned', this._onDirty);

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
    this.base = MAP_buildBase(G.world, MAP_BASE_N);
    this._dirty = true;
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
    if (this._fitT > 1.5) { this._fitT = 0; this._fitResolution(); }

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
    this._drawPlaces(ctx, px, pz, k, radius, night, time);
    const threat = this._drawCreatures(ctx, px, pz, k, radius, mount, time);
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
    const a0 = Math.atan2(dz, dx);
    let a = a0;
    for (let tries = 1; tries <= 6; tries++) {
      let clash = false;
      for (let i = 0; i < n; i++) {
        let d = a - used[i];
        if (d > Math.PI) d -= MAP_TAU; else if (d < -Math.PI) d += MAP_TAU;
        if (d < gap && d > -gap) { clash = true; break; }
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
        const small = id === 'torch_stand';
        const fl = 0.78 + 0.22 * Math.sin(time * 9 + i * 2.4) * Math.sin(time * 5.3 + i);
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

  // Companions (green), dangerous beasts (red, pulsing while they hunt the player), other wildlife (dim).
  // Returns true if something is hunting the player.
  _drawCreatures(ctx, px, pz, k, radius, mount, time) {
    const sys = G.creatures;
    const list = sys && sys.list;
    if (!list || !list.length) return false;
    const C = MAP_C, edge = MAP_R_IN - 4, player = G.player;
    const range = this.wildRange, range2 = range * range;
    const pulse = (time * 1.5) % 1;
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
        const dm = Math.sqrt(d2), dp = dm * k;
        if (dp <= edge - 2) {
          const mx = C + dx * k, my = C + dz * k;
          MAP_dot(ctx, mx, my, 2.5 + big, MAP_COL_TAMED, MAP_COL_TAMED_EDGE);
          if (def && def.rideable && c.saddled) {          // a saddled mount: dark saddle pip
            ctx.beginPath();
            ctx.arc(mx, my, 0.95 + big * 0.3, 0, MAP_TAU);
            ctx.fillStyle = MAP_COL_TAMED_EDGE;
            ctx.fill();
          }
        } else {
          this._rim(ctx, dx, dz, MAP_COL_TAMED, def && def.rideable ? 1 : 0.8);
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
}
