// VALKRYM — 10-audio.js
// AudioEngine: a small Web Audio synth. Every sound of the game is synthesised at runtime (no samples):
// shared noise buffers, enveloped oscillators, filtered noise bursts, formant banks, a procedural "fjord" reverb,
// and a set of ambient loops (surf, wind, fire, drone, sparse wildlife) driven from the game state.
// TAG for private top-level helpers: AUD_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────────────────────
const AUD_MAX_VOICES = 24;          // simultaneous one-shot voices
const AUD_RANGE = 60;               // m — positional sounds are inaudible beyond this (× def.range for the big ones)
const AUD_TRIM = 0.8;               // output trim behind the compressor (compensates its make-up gain)
const AUD_cache = new Map();        // sampleRate → shared AudioBuffers (noise, crackle, impulse response)
let AUD_curveSet = null;            // shared WaveShaper curves

// partial ratios of the struck / ringing things
const AUD_BELL = [1, 2.76, 5.4, 8.93];          // iron on stone
const AUD_CLANG = [1, 1.58, 2.41, 3.9, 5.2];    // shield boss
const AUD_CHIME = [1, 2.0, 3.01, 4.2];          // rune chime
const AUD_GLINT = [1, 2.01];
const AUD_COIN = [1, 1.73, 2.33, 3.91];         // small free-edged disc (hack silver, coins)
const AUD_COIN_NOTES = [2850, 3210, 2640, 3480]; // one piece of silver after the other: never quite the same pitch
const AUD_ANVIL = [1, 1.41, 2.13, 2.97, 4.02, 5.31];   // heavy block of iron: dense, clearly inharmonic
const AUD_RUNE_NOTES = [220, 329.63, 440, 523.25, 659.25, 880];
const AUD_SPARK_NOTES = [1318.5, 1760, 1975.5, 2637, 3520];
const AUD_HORN_DETUNE = [-9, 0, 8];
const AUD_SUMMON_NOTES = [293.66, 349.23, 440, 587.33];   // v4: D minor rune chord (summon / dismiss)
const AUD_RITUAL_BELLS = [196, 220, 146.83];              // v4: three deep bell strokes of the Seelen-Ritual
const AUD_CHANT_FORM = [400, 6, 1, 800, 7, 0.45, 2600, 8, 0.12];   // v4: low male "ooo" (formants open to "aah")
// v5 (rune magic, §22.17) — note tables / partials / formants (shared, never allocated per play)
const AUD_GLASS = [1, 2.32, 4.25];                          // thin glass / ice plate (inharmonic, bright)
const AUD_ICE_NOTES = [2093, 2349.3, 2637, 3136];           // ice_hit: C7 D7 E7 G7, one picked per hit
const AUD_SHIELD_NOTES = [783.99, 1174.66, 1567.98, 2349.3];   // frost shield: G5 D6 G6 D7 (open fifths)
const AUD_HEAL_NOTES = [293.66, 369.99, 440, 587.33, 739.99, 880, 1174.66];   // harp run D – F# – A – d – f# – a – d'
const AUD_CHOIR_NOTES = [146.83, 174.61, 220, 293.66];      // glacier avatar: D minor choir
const AUD_CHOIR_FORM = [700, 6, 1, 1150, 7, 0.5, 2700, 9, 0.15];     // open "aah"
const AUD_CAW_FORM = [1400, 3, 1, 2300, 4, 0.8, 3300, 5, 0.35];      // raven spirit caw (brighter than `raven`)
const AUD_SPIRIT_NOTES = [587.33, 880, 1174.66];            // ghostly shimmer over the spirit wolves / ravens
const AUD_PORTAL_NOTES = [392, 587.33];                     // the sealed portal's faint violet overtone
// v6 (§23.19): equipment, mining, beasts — constant tables, never allocated per play
const AUD_UPGRADE_NOTES = [587.33, 739.99, 880, 1174.66, 1479.98];   // smith upgrade: rising D-major shimmer
const AUD_ELK_FORM = [620, 4, 1, 1350, 5, 0.6, 2500, 6, 0.25];       // elk bugle: throaty onset
const AUD_GRUNT_FORM = [480, 4, 1, 1150, 5, 0.5];                    // elk chuckle grunts
const AUD_SABRE_FORM = [560, 3, 1, 1150, 4, 0.7, 2500, 5, 0.3];      // sabretooth roar: open "aaorrh"
const AUD_PANTHER_FORM = [900, 4, 1, 2100, 5, 0.6, 3300, 6, 0.3];    // panther snarl: lips pulled back
const AUD_GRIFFIN_FORM = [2300, 3, 1, 3500, 4, 0.6];                 // griffin screech: raptor keening
const AUD_TROLL_FORM = [270, 3, 1, 640, 4, 0.7, 1450, 5, 0.25];      // troll growl / griffin's leonine rumble
const AUD_RUNE_ORE_NOTES = [440, 659.25];                            // rune ore answers the pick with a faint fifth

// coast probing: 5 rings × 8 directions (odd rings rotated by 22.5°)
const AUD_RINGS = [6, 14, 26, 42, 60];
const AUD_DIRS = new Float32Array(32);
for (let AUD_i = 0; AUD_i < 16; AUD_i++) {
  AUD_DIRS[AUD_i * 2] = Math.sin(AUD_i * Math.PI / 8);
  AUD_DIRS[AUD_i * 2 + 1] = Math.cos(AUD_i * Math.PI / 8);
}

function AUD_noop() {}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Shared buffers (generated once per sample rate; AudioBuffers are not bound to one context)
// ─────────────────────────────────────────────────────────────────────────────────────────────
function AUD_fillWhite(d) {
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

// Paul Kellet's pink filter (−3 dB / octave).
function AUD_fillPink(d) {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = -4000; i < d.length; i++) {              // pre-roll: let the filter settle
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    if (i >= 0) d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
}

// Brown noise (−6 dB / octave) from a leaky integrator; the leak keeps infrasonic rumble from eating headroom.
function AUD_fillBrown(d) {
  let last = 0;
  for (let i = -4000; i < d.length; i++) {
    last = last * 0.996 + (Math.random() * 2 - 1) * 0.06;
    if (i >= 0) d[i] = last;
  }
}

// Fire crackle bed: Poisson-distributed resonant ticks of very different sizes over a faint hiss.
function AUD_fillCrackle(d, sr) {
  const n = d.length;
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * 0.012;
  let t = 0;
  for (;;) {
    t += -Math.log(1 - Math.random() * 0.999) / 11;       // ≈ 11 pops per second
    const i0 = Math.floor(t * sr);
    if (i0 >= n) break;
    const big = Math.random();
    const amp = 0.05 + 0.95 * big * big * big;            // many small snaps, few loud ones
    const len = Math.floor(sr * (0.002 + 0.012 * Math.random() + 0.02 * big * big));
    const w = 2 * Math.PI * (900 + Math.random() * 4200) / sr, r = 0.86 + Math.random() * 0.1;
    const c1 = 2 * r * Math.cos(w), c2 = r * r;
    let y1 = 0, y2 = 0;
    for (let k = 0; k < len && i0 + k < n; k++) {
      const e = Math.exp(-5 * k / len);
      const y = (Math.random() * 2 - 1) * e + c1 * y1 - c2 * y2;
      y2 = y1; y1 = y;
      d[i0 + k] += y * amp * (1 - r) * 3;
    }
  }
}

// Builds a seamlessly looping mono buffer: generates a little more than needed and equal-power crossfades the
// surplus into the head, then normalises the peak.
function AUD_makeLoop(ctx, seconds, fill) {
  const sr = ctx.sampleRate;
  const n = Math.max(64, Math.floor(sr * seconds)), fade = Math.min(n >> 1, Math.floor(sr * 0.2));
  const raw = new Float32Array(n + fade);
  fill(raw, sr);
  const buf = ctx.createBuffer(1, n, sr), out = buf.getChannelData(0);
  let peak = 1e-6;
  for (let i = 0; i < n; i++) {
    let s = raw[i];
    if (i < fade) { const u = i / fade; s = s * Math.sqrt(u) + raw[n + i] * Math.sqrt(1 - u); }
    out[i] = s;
    const a = s < 0 ? -s : s;
    if (a > peak) peak = a;
  }
  const k = 0.9 / peak;
  for (let i = 0; i < n; i++) out[i] *= k;
  return buf;
}

// Procedural impulse response of a wide rocky fjord valley: sparse early slaps + a long tail that darkens over time.
function AUD_makeIR(ctx) {
  const sr = ctx.sampleRate, n = Math.floor(sr * 2.6);
  const buf = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    const kEnv = Math.exp(-2.9 / sr), kDark = Math.exp(-1.7 / sr), rise = Math.floor(sr * 0.015);
    let lp = 0, env = 1, dark = 0.5;
    for (let i = 0; i < n; i++) {
      lp += ((Math.random() * 2 - 1) - lp) * (dark + 0.07);
      d[i] = lp * env * (i < rise ? i / rise : 1);
      env *= kEnv;                                                        // RT60 ≈ 2.4 s
      dark *= kDark;                                                      // the tail loses its highs
    }
    for (let e = 0; e < 7; e++) {
      const i = Math.floor(sr * (0.012 + Math.random() * 0.085));
      d[i] += (Math.random() < 0.5 ? -1 : 1) * (0.42 - e * 0.045);
    }
  }
  return buf;
}

function AUD_buffers(ctx) {
  const sr = ctx.sampleRate;
  let b = AUD_cache.get(sr);
  if (!b) {
    b = {
      white: AUD_makeLoop(ctx, 2.3, AUD_fillWhite),
      pink: AUD_makeLoop(ctx, 5.7, AUD_fillPink),
      brown: AUD_makeLoop(ctx, 6.9, AUD_fillBrown),
      crackle: AUD_makeLoop(ctx, 7.3, AUD_fillCrackle),
      ir: AUD_makeIR(ctx)
    };
    AUD_cache.set(sr, b);
  }
  return b;
}

function AUD_curves() {
  if (AUD_curveSet) return AUD_curveSet;
  const n = 2049, clip = new Float32Array(n), soft = new Float32Array(n), hard = new Float32Array(n);   // odd: u = 0 is a sample
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) * 2 - 1;
    // output safety: the shaper input is pre-scaled by 0.5, so u = ±1 means ±2.0 full scale. Linear up to 0.6,
    // then a smooth knee that never exceeds ±0.98.
    const x = u * 2, a = x < 0 ? -x : x;
    const y = a <= 0.6 ? a : 0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38);
    clip[i] = x < 0 ? -y : y;
    soft[i] = Math.tanh(u * 1.8) / Math.tanh(1.8);                        // brass warmth
    hard[i] = u >= 0 ? Math.tanh(u * 3.6) : Math.tanh(u * 2.1) * 0.82;    // asymmetric: throaty roar
  }
  AUD_curveSet = { clip, soft, hard };
  return AUD_curveSet;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Rig: the fixed part of the graph of one (live or offline) context
//   voices → sfx ─┐
//   ambience → amb ┼→ compressor → trim → soft clip → master (volume / mute) → destination
//   voices → rev → pre-delay → convolver ─┘        rev → echo delay ⟲ (damped feedback) → convolver
// ─────────────────────────────────────────────────────────────────────────────────────────────
class AUD_Rig {
  constructor(ctx) {
    const b = AUD_buffers(ctx), cv = AUD_curves();
    this.ctx = ctx;
    this.maxHz = Math.min(18000, ctx.sampleRate * 0.45);
    this.white = b.white; this.pink = b.pink; this.brown = b.brown; this.crackle = b.crackle;
    this.soft = cv.soft; this.hard = cv.hard;

    this.sfx = ctx.createGain();
    this.amb = ctx.createGain();
    this.rev = ctx.createGain();
    this.master = ctx.createGain();
    this.master.gain.value = 0;

    const comp = this.comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15; comp.knee.value = 12; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.22;
    const trim = ctx.createGain();
    trim.gain.value = 0.5 * AUD_TRIM;
    const clip = ctx.createWaveShaper();
    clip.curve = cv.clip;
    this.sfx.connect(comp); this.amb.connect(comp);
    comp.connect(trim); trim.connect(clip); clip.connect(this.master); this.master.connect(ctx.destination);

    // reverb send
    const pre = ctx.createDelay(0.1);
    pre.delayTime.value = 0.026;
    const conv = ctx.createConvolver();
    conv.buffer = b.ir;
    const ret = ctx.createGain();
    ret.gain.value = 0.6;
    this.rev.connect(pre); pre.connect(conv); conv.connect(ret); ret.connect(comp);
    // one damped echo off the far cliffs, fed back and smeared by the same space
    const echo = ctx.createDelay(1);
    echo.delayTime.value = 0.39;
    const dull = ctx.createBiquadFilter();
    dull.type = 'lowpass'; dull.frequency.value = 1500; dull.Q.value = 0.5;
    const fb = ctx.createGain();
    fb.gain.value = 0.34;
    const eout = ctx.createGain();
    eout.gain.value = 0.45;
    this.rev.connect(echo); echo.connect(dull); dull.connect(fb); fb.connect(echo);
    dull.connect(eout); eout.connect(conv);
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Voice: one playing one-shot (output gain + everything that has to be stopped / disconnected later)
// ─────────────────────────────────────────────────────────────────────────────────────────────
class AUD_Voice {
  constructor(rig, name, prio, gain) {
    this.rig = rig;
    this.ctx = rig.ctx;
    this.name = name;
    this.prio = prio;
    this.end = 0;                       // context time at which the last source stops
    this.srcs = [];                     // scheduled sources
    this.out = rig.ctx.createGain();    // the sound's graph ends here
    this.out.gain.value = gain;
    this.tail = this.out;               // last node of the voice (→ rig.sfx)
    this.send = null;                   // reverb send gain
  }

  add(src, stopAt) {
    this.srcs.push(src);
    if (stopAt > this.end) this.end = stopAt;
  }

  // Fast fade-out (voice stealing / stopAll).
  kill(now) {
    const g = this.out.gain;
    try {
      g.cancelScheduledValues(now);
      g.setTargetAtTime(0, now, 0.012);
      for (let i = 0; i < this.srcs.length; i++) this.srcs[i].stop(now + 0.07);
    } catch (err) { /* already stopped */ }
    this.end = now + 0.09;
  }

  dispose() {
    try { this.tail.disconnect(); } catch (err) { /* ignore */ }
    if (this.send) { try { this.send.disconnect(); } catch (err) { /* ignore */ } }
    this.srcs.length = 0;
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Synth building blocks (v = AUD_Voice, t = context start time; everything is scheduled, nothing is polled)
// ─────────────────────────────────────────────────────────────────────────────────────────────
function AUD_hz(v, f) {
  const m = v.rig.maxHz;
  return f < 20 ? 20 : (f > m ? m : f);
}

// Exponential glide of a frequency parameter (clamped to the valid range → never a console warning).
function AUD_sweep(v, param, f, when) { param.exponentialRampToValueAtTime(AUD_hz(v, f), when); }

// Percussive envelope: 0 → peak within `a`, exponential decay reaching −60 dB at t + dur.
function AUD_env(param, t, a, peak, dur) {
  if (!(a > 0.0003)) a = 0.0003;
  if (a > dur * 0.8) a = dur * 0.8;
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + a);
  param.exponentialRampToValueAtTime(peak * 0.001 + 1e-6, t + dur);
  param.linearRampToValueAtTime(0, t + dur + 0.01);
}

// Sustained envelope: attack `a`, hold, release `r` (exponential body, linear end → no click).
function AUD_swell(param, t, a, peak, hold, r) {
  if (!(hold > 0.001)) hold = 0.001;
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + a);
  param.setValueAtTime(peak, t + a + hold);
  param.exponentialRampToValueAtTime(peak * 0.02 + 1e-6, t + a + hold + r * 0.8);
  param.linearRampToValueAtTime(0, t + a + hold + r);
}

function AUD_gain(v, value, dest) {
  const g = v.ctx.createGain();
  g.gain.value = value;
  g.connect(dest || v.out);
  return g;
}

function AUD_filter(v, type, f, q, dest) {
  const n = v.ctx.createBiquadFilter();
  n.type = type;
  n.frequency.value = AUD_hz(v, f);
  n.Q.value = q;
  n.connect(dest || v.out);
  return n;
}

function AUD_shaper(v, curve, dest) {
  const n = v.ctx.createWaveShaper();
  n.curve = curve;
  n.connect(dest || v.out);
  return n;
}

// Raw oscillator running from t for dur seconds (no envelope) → dest. Returns the oscillator.
// (Also used for LFOs, so only the upper frequency bound is enforced here.)
function AUD_src(v, type, f, t, dur, dest) {
  const o = v.ctx.createOscillator(), m = v.rig.maxHz;
  o.type = type;
  o.frequency.setValueAtTime(f > m ? m : (f > 0.01 ? f : 0.01), t);
  o.connect(dest || v.out);
  o.start(t);
  o.stop(t + dur + 0.03);
  v.add(o, t + dur + 0.03);
  return o;
}

// Enveloped oscillator with an optional exponential pitch sweep f0 → f1. Returns the oscillator.
function AUD_tone(v, type, f0, f1, t, dur, peak, a, dest) {
  const g = v.ctx.createGain();
  AUD_env(g.gain, t, a === undefined ? 0.004 : a, peak, dur);
  g.connect(dest || v.out);
  const o = AUD_src(v, type, f0, t, dur, g);
  if (f1 > 0 && f1 !== f0) AUD_sweep(v, o.frequency, f1, t + dur);
  return o;
}

// Enveloped burst of filtered noise ('white' | 'pink' | 'brown'); ftype null = unfiltered.
// Returns the filter (so callers can add their own frequency moves) or the envelope gain.
function AUD_burst(v, kind, ftype, f0, f1, q, t, dur, peak, a, dest) {
  const ctx = v.ctx, buf = v.rig[kind];
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  const g = ctx.createGain();
  AUD_env(g.gain, t, a === undefined ? 0.002 : a, peak, dur);
  g.connect(dest || v.out);
  let head = g;
  if (ftype) {
    const f = ctx.createBiquadFilter();
    f.type = ftype;
    f.frequency.setValueAtTime(AUD_hz(v, f0), t);
    if (f1 > 0 && f1 !== f0) AUD_sweep(v, f.frequency, f1, t + dur);
    f.Q.value = q;
    f.connect(g);
    head = f;
  }
  s.connect(head);
  s.start(t, Math.random() * (buf.duration - 0.05));
  s.stop(t + dur + 0.03);
  v.add(s, t + dur + 0.03);
  return head;
}

// v5: raw looping noise ('white' | 'pink' | 'brown') from t for dur seconds → dest, no envelope (the caller shapes the
// level with its own gains — for long, steady beds like the blizzard's howl where AUD_burst's decay would sag).
function AUD_noiseSrc(v, kind, t, dur, dest) {
  const buf = v.rig[kind], s = v.ctx.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  s.connect(dest || v.out);
  s.start(t, Math.random() * (buf.duration - 0.05));
  s.stop(t + dur + 0.03);
  v.add(s, t + dur + 0.03);
  return s;
}

// Low-frequency modulator → param (vibrato, tremolo, roughness). Returns the depth gain node.
function AUD_lfo(v, type, hz, depth, param, t, dur) {
  const g = v.ctx.createGain();
  g.gain.value = depth;
  g.connect(param);
  AUD_src(v, type, hz, t, dur, g);
  return g;
}

// Parallel band-pass formants: spec = [freq, Q, gain, …]. Returns [input, filter1, filter2, …].
function AUD_bank(v, dest, spec) {
  const ctx = v.ctx, input = ctx.createGain(), res = [input];
  for (let i = 0; i + 2 < spec.length; i += 3) {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = AUD_hz(v, spec[i]);
    f.Q.value = spec[i + 1];
    const g = ctx.createGain();
    g.gain.value = spec[i + 2];
    input.connect(f); f.connect(g); g.connect(dest || v.out);
    res.push(f);
  }
  return res;
}

// Vocal-tract voice: buzzing source (optionally amplitude-modulated for roughness) → formant bank → envelope gain.
// The envelope starts silent; the caller shapes x.env (AudioParam) and x.o.frequency.
function AUD_vox(v, t, dur, type, f0, formants, amHz, amDepth, dest) {
  const env = AUD_gain(v, 0, dest);
  const bank = AUD_bank(v, env, formants);
  let input = bank[0];
  if (amHz > 0) {
    const am = AUD_gain(v, 1 - amDepth * 0.5, input);
    AUD_lfo(v, 'sine', amHz, amDepth * 0.5, am.gain, t, dur);
    input = am;
  }
  const o = AUD_src(v, type, f0, t, dur, input);
  return { o, env: env.gain, bank };
}

// Wooden knock: resonant body + bright contact click.
function AUD_knock(v, t, f, gain, dest) {
  AUD_tone(v, 'sine', f * 1.25, f * 0.72, t, 0.09, 0.7 * gain, 0.002, dest);
  AUD_tone(v, 'triangle', f * 2.9, f * 2.2, t, 0.04, 0.22 * gain, 0.001, dest);
  AUD_burst(v, 'white', 'bandpass', f * 4.6, 0, 2.5, t, 0.035, 0.5 * gain, 0.001, dest);
}

// Dull low impact: dropping sine + a puff of low-passed noise.
function AUD_thump(v, t, f0, f1, dur, gain, dest) {
  AUD_tone(v, 'sine', f0, f1, t, dur, gain, 0.004, dest);
  AUD_burst(v, 'brown', 'lowpass', f0 * 5, f0 * 2, 0.7, t, dur * 0.6, gain * 0.8, 0.003, dest);
}

// Struck metal / chime: inharmonic sine partials, higher ones die sooner.
function AUD_ring(v, t, f, gain, dur, ratios, dest) {
  for (let i = 0; i < ratios.length; i++) {
    AUD_tone(v, 'sine', f * ratios[i], 0, t, dur / (1 + i * 0.7), gain / (1 + i * 0.6), 0.001, dest);
  }
}

// Wolf howl: gliding sine (+ soft overtones) with slowly growing vibrato and a breath of air.
function AUD_howl(v, t, p, d) {
  const lp = AUD_filter(v, 'lowpass', 1900, 0.8);
  const env = AUD_gain(v, 0, lp);
  AUD_swell(env.gain, t, 0.32, 0.8, d - 1.25, 0.9);
  const f0 = 292 * p, f1 = (500 + Math.random() * 45) * p, f2 = (395 + Math.random() * 25) * p;
  for (let h = 1; h <= 3; h++) {
    const g = AUD_gain(v, h === 1 ? 0.7 : (h === 2 ? 0.2 : 0.06), env);
    const o = AUD_src(v, h === 1 ? 'sine' : 'triangle', f0 * h, t, d, g);
    AUD_sweep(v, o.frequency, f1 * h, t + 0.5);
    o.frequency.setValueAtTime(AUD_hz(v, f1 * h), t + d * 0.6);
    AUD_sweep(v, o.frequency, f2 * h, t + d);
    const vib = AUD_lfo(v, 'sine', 5.4, 0, o.frequency, t, d);
    vib.gain.setValueAtTime(0, t + 0.4);
    vib.gain.linearRampToValueAtTime(12 * h * p, t + d * 0.7);
  }
  const air = AUD_burst(v, 'pink', 'bandpass', f0 * 2, 0, 2.5, t, d, 0.1, 0.4, lp);
  AUD_sweep(v, air.frequency, f1 * 2, t + 0.5);
}

// Viking war horn: detuned saws + octave + sub through a slowly opening low-pass; scooped attack, sagging release.
function AUD_horn(v, t, f, hold, peak) {
  const a = 0.3, r = 1.35, d = a + hold + r;
  const lp = AUD_filter(v, 'lowpass', 150, 1.3);
  lp.frequency.setValueAtTime(150, t);
  AUD_sweep(v, lp.frequency, 820, t + a + hold * 0.65);
  AUD_sweep(v, lp.frequency, 230, t + d);
  const env = AUD_gain(v, 0, lp);
  AUD_swell(env.gain, t, a, peak, hold, r);
  for (let i = 0; i < 3; i++) {
    const o = AUD_src(v, 'sawtooth', f, t, d, env);
    const c = AUD_HORN_DETUNE[i];
    o.detune.setValueAtTime(c - 60, t);                    // scoop up into the note
    o.detune.linearRampToValueAtTime(c, t + 0.32);
    o.detune.setValueAtTime(c, t + a + hold);
    o.detune.linearRampToValueAtTime(c - 28, t + d);       // the breath runs out
  }
  AUD_src(v, 'triangle', f * 2.003, t, d, AUD_gain(v, 0.5, env));
  AUD_src(v, 'sine', f * 0.5, t, d, AUD_gain(v, 0.7, env));
  const trem = AUD_lfo(v, 'sine', 4.3, 0, env.gain, t, d);     // slow waver once the note stands
  trem.gain.setValueAtTime(0, t + a);
  trem.gain.linearRampToValueAtTime(peak * 0.07, t + a + hold * 0.7);
  trem.gain.linearRampToValueAtTime(0, t + a + hold + r * 0.3);
  AUD_burst(v, 'pink', 'bandpass', f * 7, f * 5, 1.1, t, a + hold, peak * 0.12, a);   // breath in the horn
}

// v6: pick on an ore vein — the `mine` strike with the vein's own ring (f = ring pitch, ring/dur = its level and length).
function AUD_strike(v, t, p, f, ring, dur, ratios, grit) {
  AUD_burst(v, 'white', 'highpass', 4200, 0, 0.7, t, 0.015, 0.6, 0.0005);
  AUD_ring(v, t, f * p, ring, dur, ratios);
  AUD_thump(v, t, 170 * p, 85 * p, 0.09, 0.55);
  AUD_burst(v, 'white', 'bandpass', grit * p, grit * 0.45 * p, 1.5, t + 0.01, 0.12, 0.22, 0.004);   // grit and chips
}

// v6: chain links / scales shaken (n tiny free rings spread over `spread` seconds).
function AUD_jingle(v, t, p, n, spread, gain) {
  for (let i = 0; i < n; i++) {
    const s = t + Math.pow(Math.random(), 1.3) * spread;
    AUD_ring(v, s, (2600 + Math.random() * 2400) * p, gain * (0.6 + Math.random() * 0.8), 0.08 + Math.random() * 0.1, AUD_COIN);
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// The sounds. Signature: (v, t, p) — voice, start time, pitch factor (already randomised).
// ─────────────────────────────────────────────────────────────────────────────────────────────
const AUD_SOUNDS = {
  // ── interface ──────────────────────────────────────────────────────────────────────────────
  ui(v, t, p) {                                   // bone rune tile
    AUD_tone(v, 'sine', 920 * p, 700 * p, t, 0.07, 0.5, 0.002);
    AUD_tone(v, 'triangle', 1840 * p, 0, t, 0.035, 0.12, 0.001);
    AUD_burst(v, 'white', 'bandpass', 2600 * p, 0, 2, t, 0.02, 0.15, 0.001);
  },

  error(v, t, p) {                                // two dull falling notes
    const lp = AUD_filter(v, 'lowpass', 950, 0.7);
    AUD_tone(v, 'square', 174.6 * p, 0, t, 0.12, 0.3, 0.004, lp);
    AUD_tone(v, 'square', 130.8 * p, 0, t + 0.1, 0.18, 0.3, 0.004, lp);
    AUD_tone(v, 'sine', 87.3 * p, 65.4 * p, t, 0.28, 0.35, 0.006);
  },

  pickup(v, t, p) {                               // soft rising blip + rustle
    AUD_tone(v, 'sine', 540 * p, 860 * p, t, 0.11, 0.4, 0.004);
    AUD_tone(v, 'triangle', 1080 * p, 1720 * p, t + 0.02, 0.07, 0.1, 0.004);
    AUD_burst(v, 'pink', 'bandpass', 3200, 1800, 1.2, t, 0.06, 0.25, 0.004);
  },

  craft(v, t, p) {                                // two hammer knocks and a tink
    AUD_knock(v, t, 210 * p, 0.8);
    AUD_knock(v, t + 0.14, 245 * p, 0.6);
    AUD_ring(v, t + 0.29, 1650 * p, 0.25, 0.4, AUD_BELL);
    AUD_burst(v, 'white', 'highpass', 4000, 0, 0.7, t + 0.29, 0.02, 0.2, 0.001);
  },

  build(v, t, p) {                                // heavy timber set down, planks rattle
    AUD_thump(v, t, 150 * p, 62 * p, 0.22, 0.9);
    AUD_knock(v, t, 180 * p, 0.6);
    AUD_knock(v, t + 0.085, 290 * p, 0.35);
    AUD_knock(v, t + 0.19, 235 * p, 0.22);
    AUD_burst(v, 'pink', 'bandpass', 900 * p, 500 * p, 1.5, t, 0.16, 0.3, 0.003);
  },

  demolish(v, t, p) {                             // splintering crack, boards tumbling
    AUD_burst(v, 'white', 'bandpass', 2600 * p, 380 * p, 1.1, t, 0.4, 0.7, 0.003);
    AUD_burst(v, 'white', 'highpass', 3000, 0, 0.7, t, 0.03, 0.5, 0.001);
    AUD_thump(v, t + 0.03, 120 * p, 48 * p, 0.3, 0.8);
    for (let i = 0; i < 6; i++) {
      AUD_knock(v, t + 0.06 + i * 0.07 + Math.random() * 0.05, (170 + Math.random() * 260) * p, 0.5 - i * 0.06);
    }
  },

  // ── harvesting ─────────────────────────────────────────────────────────────────────────────
  chop(v, t, p) {                                 // woody thock + crack
    AUD_tone(v, 'sine', 205 * p, 92 * p, t, 0.14, 0.9, 0.002);
    AUD_tone(v, 'triangle', 410 * p, 215 * p, t, 0.06, 0.3, 0.001);
    AUD_burst(v, 'white', 'bandpass', 1150 * p, 800 * p, 3, t, 0.08, 0.6, 0.001);
    AUD_burst(v, 'white', 'highpass', 2400, 0, 0.7, t, 0.022, 0.55, 0.0005);
    AUD_burst(v, 'white', 'bandpass', 3400 * p, 0, 4, t + 0.012 + Math.random() * 0.02, 0.03, 0.25, 0.001);
  },

  treefall(v, t, p) {                             // long strained creak … then the crash (trunk lands at +1.45 s)
    const c = t + 1.4;
    const env = AUD_gain(v, 0);
    AUD_swell(env.gain, t, 0.2, 0.6, 0.85, 0.3);
    const bp = AUD_filter(v, 'bandpass', 600 * p, 6, env);
    bp.frequency.setValueAtTime(AUD_hz(v, 600 * p), t);
    AUD_sweep(v, bp.frequency, 1500 * p, c);
    const o = AUD_src(v, 'sawtooth', 44 * p, t, 1.4, bp);
    AUD_sweep(v, o.frequency, 132 * p, c);
    AUD_lfo(v, 'triangle', 13, 15, o.frequency, t, 1.4);                 // stick-slip judder
    for (let i = 0; i < 6; i++) {                                         // fibres snapping
      AUD_burst(v, 'white', 'bandpass', 1800 + Math.random() * 2600, 0, 3,
        t + 0.1 + i * 0.2 + Math.random() * 0.12, 0.035, 0.25 + Math.random() * 0.3, 0.0005);
    }
    AUD_burst(v, 'white', 'bandpass', 3300, 1300, 0.7, c - 0.45, 1.5, 0.3, 0.4);   // crown rushing through the air
    AUD_thump(v, c, 96 * p, 34 * p, 0.65, 1.0);
    AUD_burst(v, 'brown', 'lowpass', 900, 200, 0.7, c, 0.85, 0.9, 0.008);
    AUD_burst(v, 'white', 'highpass', 2200, 0, 0.7, c, 0.05, 0.4, 0.001);
    for (let i = 0; i < 4; i++) AUD_knock(v, c + 0.05 + Math.random() * 0.4, (140 + Math.random() * 200) * p, 0.4);
  },

  mine(v, t, p) {                                 // bright metallic clink with a ring
    AUD_burst(v, 'white', 'highpass', 4200, 0, 0.7, t, 0.015, 0.6, 0.0005);
    AUD_ring(v, t, 1320 * p, 0.42, 0.55, AUD_BELL);
    AUD_tone(v, 'square', 2648 * p, 0, t, 0.05, 0.07, 0.001);
    AUD_thump(v, t, 170 * p, 85 * p, 0.09, 0.55);
    AUD_burst(v, 'white', 'bandpass', 2000 * p, 900 * p, 1.5, t + 0.01, 0.12, 0.22, 0.004);   // grit and chips
  },

  // ── combat ─────────────────────────────────────────────────────────────────────────────────
  swing(v, t, p) {                                // whoosh
    const f = AUD_burst(v, 'white', 'bandpass', 480 * p, 0, 1.6, t, 0.26, 0.7, 0.1);
    AUD_sweep(v, f.frequency, 2300 * p, t + 0.11);
    AUD_sweep(v, f.frequency, 650 * p, t + 0.26);
    AUD_burst(v, 'pink', 'highpass', 3500, 0, 0.7, t + 0.05, 0.14, 0.12, 0.05);
  },

  hit(v, t, p) {                                  // dull thud into flesh / hide
    AUD_thump(v, t, 128 * p, 52 * p, 0.17, 1.0);
    AUD_burst(v, 'white', 'bandpass', 1700 * p, 700 * p, 1.2, t, 0.05, 0.6, 0.001);
    AUD_burst(v, 'pink', 'lowpass', 900, 300, 0.7, t, 0.09, 0.6, 0.002);
  },

  block(v, t, p) {                                // shield boards + iron boss
    AUD_knock(v, t, 250 * p, 1.0);
    AUD_thump(v, t, 140 * p, 70 * p, 0.1, 0.5);
    AUD_ring(v, t + 0.004, 640 * p, 0.3, 0.32, AUD_CLANG);
    AUD_burst(v, 'white', 'highpass', 3000, 0, 0.7, t, 0.02, 0.4, 0.0005);
  },

  hurt(v, t, p) {                                 // short pained grunt
    const x = AUD_vox(v, t, 0.34, 'sawtooth', 142 * p, [680, 5, 1, 1120, 6, 0.7, 2500, 7, 0.25], 31, 0.35);
    AUD_sweep(v, x.o.frequency, 96 * p, t + 0.3);
    AUD_swell(x.env, t, 0.02, 2.2, 0.08, 0.22);
    AUD_burst(v, 'pink', 'bandpass', 1300, 800, 1, t, 0.25, 0.18, 0.02);
    AUD_thump(v, t, 110, 60, 0.1, 0.35);
  },

  death(v, t, p) {                                // falling groan ("aah" → "ooh"), then the body drops
    const d = 1.25;
    const x = AUD_vox(v, t, d, 'sawtooth', 150 * p, [740, 5, 1, 1180, 6, 0.6, 2600, 7, 0.2], 24, 0.4);
    x.o.frequency.linearRampToValueAtTime(AUD_hz(v, 166 * p), t + 0.12);
    AUD_sweep(v, x.o.frequency, 62 * p, t + d);
    x.bank[1].frequency.setValueAtTime(740, t);
    AUD_sweep(v, x.bank[1].frequency, 430, t + d);
    x.bank[2].frequency.setValueAtTime(1180, t);
    AUD_sweep(v, x.bank[2].frequency, 820, t + d);
    AUD_lfo(v, 'sine', 5.5, 5, x.o.frequency, t + 0.3, d - 0.3);
    AUD_swell(x.env, t, 0.04, 1.8, 0.35, 0.85);
    AUD_burst(v, 'pink', 'bandpass', 1100, 500, 0.9, t, d, 0.2, 0.05);
    AUD_thump(v, t + 0.95, 82, 36, 0.3, 0.7);
    AUD_burst(v, 'pink', 'lowpass', 700, 0, 0.7, t + 0.95, 0.15, 0.3, 0.004);
  },

  bow(v, t, p) {                                  // string twang, limbs thump, arrow whistles off
    const lp = AUD_filter(v, 'lowpass', 3200, 2);
    lp.frequency.setValueAtTime(3200, t);
    AUD_sweep(v, lp.frequency, 420, t + 0.2);
    AUD_tone(v, 'sawtooth', 196 * p, 178 * p, t, 0.24, 0.5, 0.001, lp);
    AUD_tone(v, 'sawtooth', 395 * p, 357 * p, t, 0.12, 0.2, 0.001, lp);
    AUD_burst(v, 'white', 'highpass', 2800, 0, 0.7, t, 0.03, 0.4, 0.0005);
    AUD_tone(v, 'sine', 120 * p, 80 * p, t, 0.07, 0.3, 0.002);
    const f = AUD_burst(v, 'white', 'bandpass', 1500, 0, 2.2, t + 0.01, 0.22, 0.3, 0.03);
    AUD_sweep(v, f.frequency, 4200, t + 0.2);
  },

  arrowHit(v, t, p) {                             // thunk + quivering shaft
    AUD_tone(v, 'sine', 270 * p, 115 * p, t, 0.07, 0.8, 0.001);
    AUD_burst(v, 'white', 'bandpass', 1500 * p, 0, 4, t, 0.035, 0.6, 0.0005);
    const o = AUD_tone(v, 'triangle', 98 * p, 90 * p, t + 0.01, 0.2, 0.35, 0.004);
    AUD_lfo(v, 'sine', 34, 14, o.frequency, t, 0.25);
  },

  // ── body ───────────────────────────────────────────────────────────────────────────────────
  eat(v, t, p) {                                  // three crunchy bites
    for (let i = 0; i < 3; i++) {
      const s = t + i * 0.19 + Math.random() * 0.03;
      AUD_burst(v, 'white', 'bandpass', (1500 + Math.random() * 900) * p, 900 * p, 1.4, s, 0.085, 0.55, 0.004);
      AUD_burst(v, 'white', 'highpass', 3800, 0, 0.7, s + 0.006, 0.03, 0.2, 0.001);
      AUD_tone(v, 'sine', 170 * p, 110 * p, s, 0.07, 0.3, 0.006);
    }
  },

  drink(v, t, p) {                                // three gulps (rising bubbles)
    for (let i = 0; i < 3; i++) {
      const s = t + i * 0.21 + Math.random() * 0.03, f = (270 + i * 25 + Math.random() * 40) * p;
      AUD_tone(v, 'sine', f, f * 1.9, s, 0.11, 0.6, 0.012);
      AUD_tone(v, 'sine', f * 0.5, f * 0.42, s, 0.09, 0.3, 0.01);
      AUD_burst(v, 'pink', 'lowpass', 900, 400, 0.7, s, 0.08, 0.12, 0.01);
    }
  },

  step(v, t, p) {                                 // soft boot on earth
    AUD_burst(v, 'brown', 'lowpass', 620 * p, 220 * p, 0.8, t, 0.085, 0.9, 0.004);
    AUD_tone(v, 'sine', 96 * p, 58 * p, t, 0.06, 0.4, 0.004);
    AUD_burst(v, 'pink', 'bandpass', 700 * p, 420 * p, 1.2, t, 0.05, 0.3, 0.003);
    AUD_burst(v, 'white', 'bandpass', (2200 + Math.random() * 1600) * p, 0, 0.9, t + 0.008, 0.05, 0.2, 0.006);
  },

  roll(v, t, p) {                                 // leather and gravel tumbling
    const f = AUD_burst(v, 'pink', 'bandpass', 480 * p, 0, 1.0, t, 0.42, 0.7, 0.07);
    AUD_sweep(v, f.frequency, 950 * p, t + 0.18);
    AUD_sweep(v, f.frequency, 380 * p, t + 0.42);
    AUD_thump(v, t + 0.1, 100 * p, 55 * p, 0.12, 0.5);
    AUD_thump(v, t + 0.27, 88 * p, 50 * p, 0.12, 0.4);
    AUD_burst(v, 'white', 'highpass', 3000, 0, 0.7, t + 0.05, 0.3, 0.08, 0.1);
  },

  jump(v, t, p) {                                 // push-off + cloth
    const f = AUD_burst(v, 'pink', 'bandpass', 520 * p, 0, 1.2, t, 0.16, 0.45, 0.05);
    AUD_sweep(v, f.frequency, 1500 * p, t + 0.14);
    AUD_tone(v, 'sine', 115 * p, 78 * p, t, 0.06, 0.45, 0.003);
    AUD_burst(v, 'brown', 'lowpass', 380, 0, 0.7, t, 0.06, 0.5, 0.003);
  },

  land(v, t, p) {                                 // heavier than a step
    AUD_thump(v, t, 105 * p, 44 * p, 0.2, 1.0);
    AUD_burst(v, 'pink', 'lowpass', 800, 250, 0.7, t, 0.12, 0.6, 0.003);
    AUD_burst(v, 'white', 'bandpass', 2600, 1500, 0.8, t + 0.01, 0.09, 0.22, 0.008);
  },

  torporDown(v, t, p) {                           // a heavy body collapsing, long exhale
    AUD_thump(v, t, 88 * p, 36 * p, 0.34, 1.0);
    AUD_burst(v, 'pink', 'lowpass', 500, 180, 0.7, t, 0.22, 0.6, 0.004);
    AUD_thump(v, t + 0.19, 70 * p, 38 * p, 0.2, 0.45);
    AUD_burst(v, 'pink', 'bandpass', 700 * p, 350 * p, 0.9, t + 0.1, 0.7, 0.16, 0.2);
    AUD_burst(v, 'white', 'bandpass', 2400, 1200, 0.8, t + 0.02, 0.12, 0.1, 0.01);
  },

  // ── mounts ─────────────────────────────────────────────────────────────────────────────────
  hoof(v, t, p) {                                 // clop pair
    for (let i = 0; i < 2; i++) {
      const s = t + i * (0.1 + Math.random() * 0.025), g = i ? 0.65 : 1, f = (i ? 1180 : 980) * p;
      AUD_burst(v, 'white', 'bandpass', f, f * 0.8, 5, s, 0.045, 0.9 * g, 0.001);
      AUD_tone(v, 'sine', 310 * p, 170 * p, s, 0.045, 0.5 * g, 0.001);
      AUD_burst(v, 'brown', 'lowpass', 300, 0, 0.7, s, 0.06, 0.5 * g, 0.002);
    }
  },

  mammothStep(v, t, p) {                          // deep sub thump + rumble
    AUD_tone(v, 'sine', 62 * p, 29 * p, t, 0.45, 1.0, 0.008);
    AUD_tone(v, 'triangle', 124 * p, 58 * p, t, 0.2, 0.3, 0.005);
    AUD_burst(v, 'brown', 'lowpass', 220, 70, 0.8, t, 0.55, 0.9, 0.01);
    AUD_burst(v, 'pink', 'bandpass', 1700, 700, 0.8, t + 0.02, 0.2, 0.12, 0.01);
  },

  stomp(v, t, p) {                                // the ground breaks; debris rains down
    AUD_burst(v, 'white', 'highpass', 1800, 0, 0.7, t, 0.04, 0.5, 0.001);
    AUD_tone(v, 'sine', 78 * p, 24 * p, t, 1.0, 1.0, 0.006);
    AUD_tone(v, 'triangle', 150 * p, 45 * p, t, 0.45, 0.45, 0.004);
    AUD_burst(v, 'brown', 'lowpass', 420, 60, 0.8, t, 1.2, 1.0, 0.008);
    AUD_burst(v, 'pink', 'bandpass', 900, 300, 0.7, t, 0.5, 0.4, 0.01);
    for (let i = 0; i < 9; i++) {
      AUD_burst(v, 'white', 'bandpass', 700 + Math.random() * 2600, 0, 3, t + 0.18 + Math.random() * 0.95,
        0.03 + Math.random() * 0.05, 0.12 + Math.random() * 0.18, 0.002);
    }
  },

  // ── water ──────────────────────────────────────────────────────────────────────────────────
  splash(v, t, p) {                               // plop, spray, droplets
    AUD_tone(v, 'sine', 230 * p, 85 * p, t, 0.14, 0.6, 0.004);
    AUD_burst(v, 'white', 'bandpass', 1900 * p, 560 * p, 0.8, t, 0.55, 0.7, 0.012);
    AUD_burst(v, 'white', 'highpass', 4200, 0, 0.7, t + 0.02, 0.3, 0.22, 0.03);
    for (let i = 0; i < 5; i++) {
      const f = (800 + Math.random() * 1400) * p;
      AUD_tone(v, 'sine', f, f * 1.6, t + 0.06 + Math.random() * 0.35, 0.05, 0.12, 0.004);
    }
  },

  row(v, t, p) {                                  // oar knocks the gunwale, blade pulls through the water
    AUD_knock(v, t, 165 * p, 0.35);
    const f = AUD_burst(v, 'white', 'bandpass', 520 * p, 0, 0.9, t + 0.05, 0.62, 0.6, 0.2);
    AUD_sweep(v, f.frequency, 1350 * p, t + 0.3);
    AUD_sweep(v, f.frequency, 480 * p, t + 0.67);
    AUD_burst(v, 'pink', 'lowpass', 500, 250, 0.7, t + 0.08, 0.5, 0.35, 0.15);
    for (let i = 0; i < 3; i++) {
      const d = (900 + Math.random() * 1200) * p;
      AUD_tone(v, 'sine', d, d * 1.5, t + 0.5 + Math.random() * 0.25, 0.05, 0.08, 0.004);
    }
  },

  // ── creatures ──────────────────────────────────────────────────────────────────────────────
  growl(v, t, p) {                                // shadow wolf: rattling saw through a snarling throat
    const d = 0.85;
    const x = AUD_vox(v, t, d, 'sawtooth', 86 * p, [470 * p, 4, 1, 1150 * p, 5, 0.6, 2300 * p, 6, 0.25], 27 * p, 0.85);
    x.o.frequency.linearRampToValueAtTime(AUD_hz(v, 96 * p), t + 0.3);
    x.o.frequency.linearRampToValueAtTime(AUD_hz(v, 70 * p), t + d);
    AUD_lfo(v, 'sine', 6.3, 4, x.o.frequency, t, d);
    x.bank[1].frequency.setValueAtTime(AUD_hz(v, 470 * p), t);                 // jaw opens
    x.bank[1].frequency.linearRampToValueAtTime(AUD_hz(v, 640 * p), t + 0.4);
    x.bank[1].frequency.linearRampToValueAtTime(AUD_hz(v, 430 * p), t + d);
    AUD_swell(x.env, t, 0.09, 2.6, 0.42, 0.32);
    AUD_burst(v, 'pink', 'bandpass', 1500 * p, 1000 * p, 1.2, t, d, 0.3, 0.15);
  },

  howl(v, t, p) { AUD_howl(v, t, p, 2.6); },

  bearRoar(v, t, p) {                             // huge, rough and breathy
    const d = 1.5;
    const sh = AUD_shaper(v, v.rig.hard);
    const x = AUD_vox(v, t, d, 'sawtooth', 72 * p, [360 * p, 2.5, 1, 880 * p, 3, 0.7, 2100 * p, 3.5, 0.3], 21, 0.8, sh);
    x.o.frequency.linearRampToValueAtTime(AUD_hz(v, 100 * p), t + 0.3);
    AUD_sweep(v, x.o.frequency, 56 * p, t + d);
    AUD_lfo(v, 'sine', 7.1, 5, x.o.frequency, t, d);
    x.bank[1].frequency.setValueAtTime(AUD_hz(v, 360 * p), t);
    x.bank[1].frequency.linearRampToValueAtTime(AUD_hz(v, 560 * p), t + 0.35);
    x.bank[1].frequency.linearRampToValueAtTime(AUD_hz(v, 330 * p), t + d);
    AUD_swell(x.env, t, 0.1, 1.6, 0.75, 0.6);
    AUD_src(v, 'square', 36 * p, t, d, AUD_gain(v, 0.5, x.bank[0]));            // sub-octave body
    AUD_burst(v, 'pink', null, 0, 0, 0, t, d, 1.2, 0.2, x.bank[0]);             // breath through the same throat
  },

  boar(v, t, p) {                                 // two nasal grunts with a snort
    for (let i = 0; i < 2; i++) {
      const s = t + i * 0.2, d = i ? 0.2 : 0.14;
      const x = AUD_vox(v, s, d, 'sawtooth', (118 - i * 14) * p, [560, 4, 1, 1350, 6, 0.6, 2400, 6, 0.2], 41, 0.8);
      AUD_sweep(v, x.o.frequency, (92 - i * 10) * p, s + d);
      AUD_swell(x.env, s, 0.015, 2.4, d * 0.4, d * 0.5);
      AUD_burst(v, 'pink', 'bandpass', 950, 600, 2, s, d, 0.5, 0.01);
    }
  },

  deer(v, t, p) {                                 // short nasal bleat
    const d = 0.5;
    const x = AUD_vox(v, t, d, 'sawtooth', 440 * p, [950, 5, 1, 1850, 7, 0.7, 2900, 8, 0.35], 13, 0.25);
    x.o.frequency.linearRampToValueAtTime(AUD_hz(v, 472 * p), t + 0.08);
    AUD_sweep(v, x.o.frequency, 365 * p, t + d);
    AUD_lfo(v, 'sine', 9, 14, x.o.frequency, t, d);
    AUD_swell(x.env, t, 0.03, 1.3, 0.22, 0.24);
  },

  neigh(v, t, p) {                                // falling whinny with a strong flutter, closing snort
    const d = 1.25;
    const x = AUD_vox(v, t, d, 'sawtooth', 1250 * p, [1350, 2.5, 1, 2700, 3, 0.6, 3900, 4, 0.2], 11.5, 0.5);
    const f = x.o.frequency;
    AUD_sweep(v, f, 1900 * p, t + 0.13);
    AUD_sweep(v, f, 1500 * p, t + 0.5);
    AUD_sweep(v, f, 620 * p, t + d);
    const vib = AUD_lfo(v, 'sine', 11.5, 30, f, t, d);
    vib.gain.setValueAtTime(30, t);
    vib.gain.linearRampToValueAtTime(170 * p, t + 0.6);
    vib.gain.linearRampToValueAtTime(50 * p, t + d);
    x.bank[1].frequency.setValueAtTime(1350, t + 0.4);
    AUD_sweep(v, x.bank[1].frequency, 850, t + d);
    AUD_swell(x.env, t, 0.05, 0.9, 0.6, 0.6);
    AUD_burst(v, 'pink', 'bandpass', 800, 400, 1, t + d - 0.08, 0.32, 0.3, 0.03);
  },

  trumpet(v, t, p) {                              // mammoth: brassy pitch-bent blast
    const d = 1.6;
    const lp = AUD_filter(v, 'lowpass', 500, 3);
    lp.frequency.setValueAtTime(500, t);
    AUD_sweep(v, lp.frequency, 3600, t + 0.3);
    AUD_sweep(v, lp.frequency, 900, t + d);
    const sh = AUD_shaper(v, v.rig.soft, lp);
    const env = AUD_gain(v, 0, sh);
    AUD_swell(env.gain, t, 0.07, 0.8, 0.9, 0.6);
    const am = AUD_gain(v, 0.8, env);
    AUD_lfo(v, 'sawtooth', 31, 0.2, am.gain, t, d);                        // rattling lips
    for (let i = 0; i < 3; i++) {
      const k = (1 + (i - 1) * 0.008) * p;
      const f = AUD_src(v, 'sawtooth', 236 * k, t, d, am).frequency;
      AUD_sweep(v, f, 455 * k, t + 0.22);
      f.setValueAtTime(AUD_hz(v, 455 * k), t + 0.7);
      AUD_sweep(v, f, 520 * k, t + 0.95);
      AUD_sweep(v, f, 300 * k, t + d);
    }
    const sub = AUD_src(v, 'square', 118 * p, t, d, AUD_gain(v, 0.3, am)).frequency;
    AUD_sweep(v, sub, 227 * p, t + 0.22);
    AUD_sweep(v, sub, 150 * p, t + d);
    AUD_burst(v, 'pink', 'bandpass', 1800, 900, 0.8, t, d * 0.8, 0.15, 0.05);
  },

  // ── saga moments ───────────────────────────────────────────────────────────────────────────
  horn(v, t, p) { AUD_horn(v, t, 73.42 * p, 1.5, 0.55); },

  levelup(v, t, p) {                              // horn call rising a fifth, runes glinting on the rise
    AUD_horn(v, t, 73.42 * p, 0.55, 0.5);
    AUD_horn(v, t + 0.95, 110 * p, 1.5, 0.55);
    const n = [587.33, 880, 1174.66, 1760];
    for (let i = 0; i < 4; i++) AUD_ring(v, t + 0.95 + i * 0.09, n[i] * p, 0.09, 0.9, AUD_CHIME);
  },

  skillup(v, t, p) {                              // short bright rune chime
    const n = [587.33, 880, 1174.66];
    for (let i = 0; i < 3; i++) AUD_ring(v, t + i * 0.075, n[i] * p, 0.3, 0.7, AUD_CHIME);
    AUD_burst(v, 'white', 'bandpass', 6500, 9000, 3, t, 0.3, 0.06, 0.05);
  },

  rune(v, t, p) {                                 // mystic shimmer: slow open chord, sparks, a rising breath
    const d = 2.6;
    for (let i = 0; i < AUD_RUNE_NOTES.length; i++) {
      const g = AUD_gain(v, 0);
      AUD_swell(g.gain, t + i * 0.07, 0.35 + i * 0.05, 0.17 / (1 + i * 0.25), 0.7, 1.4);
      const trem = AUD_gain(v, 0.75, g);
      AUD_lfo(v, 'sine', 2.1 + i * 0.83, 0.25, trem.gain, t, d + 0.5);
      const o = AUD_src(v, i & 1 ? 'triangle' : 'sine', AUD_RUNE_NOTES[i] * p, t, d + 0.5, trem);
      o.detune.value = (Math.random() - 0.5) * 14;
    }
    for (let i = 0; i < 10; i++) {
      AUD_ring(v, t + 0.15 + Math.random() * 1.8, AUD_SPARK_NOTES[(Math.random() * 5) | 0] * p,
        0.04 + Math.random() * 0.05, 0.5, AUD_GLINT);
    }
    const f = AUD_burst(v, 'white', 'bandpass', 2500, 0, 6, t, d, 0.08, 0.8);
    AUD_sweep(v, f.frequency, 7500, t + d);
    AUD_tone(v, 'sine', 55 * p, 0, t, 1.8, 0.3, 0.5);
  },

  // ── fire & house ───────────────────────────────────────────────────────────────────────────
  fireLight(v, t, p) {                            // whoomp of catching tinder, first crackles
    const f = AUD_burst(v, 'pink', 'lowpass', 220, 0, 0.8, t, 0.6, 0.8, 0.16);
    AUD_sweep(v, f.frequency, 1700 * p, t + 0.2);
    AUD_sweep(v, f.frequency, 400, t + 0.6);
    AUD_tone(v, 'sine', 70 * p, 105 * p, t, 0.35, 0.4, 0.1);
    for (let i = 0; i < 6; i++) {
      AUD_burst(v, 'white', 'bandpass', 1500 + Math.random() * 4000, 0, 4, t + 0.12 + Math.random() * 0.5,
        0.012 + Math.random() * 0.02, 0.2 + Math.random() * 0.3, 0.0005);
    }
  },

  sizzle(v, t, p) {                               // fat hissing on embers
    const d = 1.0;
    const am = AUD_gain(v, 0.6);
    AUD_lfo(v, 'sawtooth', 23, 0.25, am.gain, t, d);
    AUD_lfo(v, 'sine', 37, 0.15, am.gain, t, d);
    AUD_burst(v, 'white', 'highpass', 3600 * p, 0, 0.7, t, d, 0.5, 0.03, am);
    AUD_burst(v, 'white', 'bandpass', 6200 * p, 5000 * p, 1.5, t, d * 0.8, 0.3, 0.02, am);
    for (let i = 0; i < 5; i++) {
      AUD_burst(v, 'white', 'bandpass', 2500 + Math.random() * 3000, 0, 5, t + 0.05 + Math.random() * 0.6,
        0.015, 0.25 + Math.random() * 0.25, 0.0005);
    }
  },

  door(v, t, p) {                                 // dry hinge creak, then the latch
    const d = 0.55;
    const env = AUD_gain(v, 0);
    AUD_swell(env.gain, t, 0.05, 1.8, 0.3, 0.2);
    const bp = AUD_filter(v, 'bandpass', 900 * p, 9, env);
    bp.frequency.setValueAtTime(AUD_hz(v, 900 * p), t);
    AUD_sweep(v, bp.frequency, 1500 * p, t + 0.3);
    AUD_sweep(v, bp.frequency, 1100 * p, t + d);
    const bp2 = AUD_filter(v, 'bandpass', 2350 * p, 7, AUD_gain(v, 0.5, env));
    const o = AUD_src(v, 'sawtooth', 52 * p, t, d, bp);
    o.connect(bp2);
    AUD_sweep(v, o.frequency, 96 * p, t + 0.3);
    AUD_sweep(v, o.frequency, 64 * p, t + d);
    AUD_lfo(v, 'triangle', 7.3, 9, o.frequency, t, d);
    AUD_knock(v, t + d + 0.02, 190 * p, 0.5);
  },

  // ── Kattegat (v2): trade, smithy, treasure ───────────────────────────────────────────────────
  coin(v, t, p) {                                 // three or four pieces of silver dropping into the palm
    const n = 3 + ((Math.random() * 2) | 0);
    let s = t;
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      const f = AUD_COIN_NOTES[i] * p * (0.96 + Math.random() * 0.08);
      const g = i === 0 ? 1 : 0.68 + Math.random() * 0.27;
      AUD_burst(v, 'white', 'highpass', 5200, 0, 0.7, s, 0.012, 0.32 * g, 0.0005);     // edge on edge
      AUD_ring(v, s, f, 0.3 * g, last ? 0.42 : 0.23, AUD_COIN);                        // the last one rings out
      s += 0.048 + i * 0.012 + Math.random() * 0.03;
    }
    AUD_burst(v, 'pink', 'bandpass', 2400, 1500, 1.1, t, 0.22, 0.07, 0.02);            // leather pouch
  },

  anvil(v, t, p) {                                // hammer on the anvil: hard strike, long ring, the head bounces once
    const f = 1180 * p;
    AUD_burst(v, 'white', 'highpass', 3600, 0, 0.7, t, 0.018, 0.7, 0.0005);            // steel on steel
    AUD_burst(v, 'white', 'bandpass', 2500 * p, 1500 * p, 2.2, t, 0.07, 0.4, 0.001);   // clank
    AUD_tone(v, 'square', f * 2.13, 0, t, 0.045, 0.08, 0.001);                         // harsh first instant
    AUD_thump(v, t, 165 * p, 78 * p, 0.11, 0.6);                                       // the weight of block and stump
    AUD_ring(v, t, f, 0.36, 1.15, AUD_ANVIL);
    AUD_tone(v, 'sine', f * 1.0055, 0, t, 1.05, 0.11, 0.001);                          // slow beating in the tail
    const b = t + 0.125 + Math.random() * 0.03;                                        // rebound
    AUD_burst(v, 'white', 'highpass', 4200, 0, 0.7, b, 0.012, 0.22, 0.0005);
    AUD_ring(v, b, f * 1.004, 0.1, 0.5, AUD_ANVIL);
  },

  chest(v, t, p) {                                // iron clasp, slow creak of the heavy lid, soft thump as it comes to rest
    AUD_burst(v, 'white', 'bandpass', 3100 * p, 0, 1.8, t, 0.04, 0.75, 0.0005);
    AUD_ring(v, t, 1900 * p, 0.14, 0.11, AUD_CLANG);
    AUD_tone(v, 'sine', 300 * p, 190 * p, t, 0.05, 0.3, 0.001);
    const s = t + 0.07, d = 0.52;
    const env = AUD_gain(v, 0);
    AUD_swell(env.gain, s, 0.08, 1.7, 0.24, 0.2);
    const bp = AUD_filter(v, 'bandpass', 380 * p, 7, env);
    bp.frequency.setValueAtTime(AUD_hz(v, 380 * p), s);
    AUD_sweep(v, bp.frequency, 660 * p, s + 0.33);
    AUD_sweep(v, bp.frequency, 460 * p, s + d);
    const bp2 = AUD_filter(v, 'bandpass', 1180 * p, 6, AUD_gain(v, 0.35, env));        // dry hinge on top of the wood
    const o = AUD_src(v, 'sawtooth', 31 * p, s, d, bp);
    o.connect(bp2);
    AUD_sweep(v, o.frequency, 58 * p, s + 0.33);
    AUD_sweep(v, o.frequency, 39 * p, s + d);
    AUD_lfo(v, 'triangle', 5.3, 6, o.frequency, s, d);                                 // stick-slip judder
    const c = s + d + 0.02;                                                            // the lid falls back
    AUD_thump(v, c, 124 * p, 56 * p, 0.22, 0.34);
    AUD_knock(v, c, 138 * p, 0.22);
    AUD_burst(v, 'pink', 'lowpass', 620, 220, 0.7, c, 0.16, 0.24, 0.005);              // a puff of dust
  },

  // ── v4: elementals, world map, fast travel (§21.12) ──────────────────────────────────────────
  summon(v, t, p) {                               // epic: horn swells up from the earth, rune chord rises, fire whoosh (~2 s)
    AUD_horn(v, t, 73.42 * p, 0.35, 0.42);                                             // 0.3 + 0.35 + 1.35 s
    const w = AUD_burst(v, 'pink', 'bandpass', 180 * p, 0, 0.9, t + 0.05, 1.15, 0.75, 0.35);   // the flame column
    AUD_sweep(v, w.frequency, 1900 * p, t + 0.55);
    AUD_sweep(v, w.frequency, 420 * p, t + 1.2);
    AUD_burst(v, 'white', 'highpass', 3000, 0, 0.7, t + 0.3, 0.8, 0.12, 0.3);          // hiss of the flames
    AUD_thump(v, t + 0.45, 90 * p, 36 * p, 0.6, 0.7);                                  // the spirit takes shape
    for (let i = 0; i < 4; i++) {                                                      // rune chord, staggered swell
      const s = t + 0.25 + i * 0.09;
      const g = AUD_gain(v, 0);
      AUD_swell(g.gain, s, 0.3, 0.2 / (1 + i * 0.3), 0.55, 0.9);
      const trem = AUD_gain(v, 0.8, g);
      AUD_lfo(v, 'sine', 3.1 + i * 1.3, 0.2, trem.gain, s, 1.8);
      const o = AUD_src(v, i & 1 ? 'triangle' : 'sine', AUD_SUMMON_NOTES[i] * p, s, 1.8, trem);
      o.detune.value = (Math.random() - 0.5) * 10;
    }
    for (let i = 0; i < 4; i++) AUD_ring(v, t + 0.5 + i * 0.08, AUD_SUMMON_NOTES[i] * 2 * p, 0.11, 0.9, AUD_CHIME);
    for (let i = 0; i < 5; i++) {                                                      // crackling embers
      AUD_burst(v, 'white', 'bandpass', 1500 + Math.random() * 3500, 0, 4, t + 0.35 + Math.random() * 0.9,
        0.012 + Math.random() * 0.02, 0.15 + Math.random() * 0.2, 0.0005);
    }
  },

  dismiss(v, t, p) {                              // inward shimmer: the chord is sucked down and away, soft implosion (~1 s)
    const d = 0.85;
    for (let i = 0; i < 4; i++) {
      const s = t + i * 0.03, e = s + d;
      const g = AUD_gain(v, 0);
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.03, s + d * 0.4);
      g.gain.linearRampToValueAtTime(0.13 / (1 + i * 0.3), e - 0.05);                 // reverse swell
      g.gain.linearRampToValueAtTime(0, e);
      const trem = AUD_gain(v, 0.7, g);
      AUD_lfo(v, 'sine', 9 + i * 3.1, 0.3, trem.gain, s, d);
      const f = AUD_SUMMON_NOTES[3 - i] * 2 * p;
      const o = AUD_src(v, 'sine', f, s, d, trem);
      AUD_sweep(v, o.frequency, f * 0.35, e);
    }
    AUD_burst(v, 'white', 'bandpass', 6500 * p, 700 * p, 2.5, t, d, 0.32, d * 0.8);   // air rushing inwards
    AUD_tone(v, 'sine', 220 * p, 70 * p, t + d - 0.03, 0.18, 0.55, 0.003);            // gone
    AUD_burst(v, 'pink', 'lowpass', 600, 200, 0.7, t + d - 0.03, 0.12, 0.25, 0.003);
  },

  ritual(v, t, p) {                               // Seelen-Ritual: deep drone, two chanting voices, bells (~3.5 s)
    const d = 3.5;
    const lp = AUD_filter(v, 'lowpass', 160, 1.2);
    lp.frequency.setValueAtTime(160, t);
    AUD_sweep(v, lp.frequency, 900, t + 2.2);
    AUD_sweep(v, lp.frequency, 200, t + d);
    const env = AUD_gain(v, 0, lp);
    AUD_swell(env.gain, t, 0.8, 0.32, 1.7, 1.0);
    AUD_src(v, 'sawtooth', 55 * p, t, d, AUD_gain(v, 0.6, env));
    AUD_src(v, 'sawtooth', 55.25 * p, t, d, AUD_gain(v, 0.5, env));                  // slow beating
    AUD_src(v, 'sawtooth', 82.41 * p, t, d, AUD_gain(v, 0.45, env));
    AUD_src(v, 'sine', 27.5 * p, t, d, AUD_gain(v, 0.8, env));
    for (let k = 0; k < 2; k++) {                                                      // the chant: A – C – A, "ooo → aah → ooo"
      const f0 = (110 + k * 0.8) * p, s = t + 0.3 + k * 0.05;
      const x = AUD_vox(v, s, d - 0.3, 'sawtooth', f0, AUD_CHANT_FORM, 0, 0);
      const f = x.o.frequency;
      f.setValueAtTime(AUD_hz(v, f0), s + 1.0);
      f.linearRampToValueAtTime(AUD_hz(v, f0 * 1.1892), s + 1.2);
      f.setValueAtTime(AUD_hz(v, f0 * 1.1892), s + 2.0);
      f.linearRampToValueAtTime(AUD_hz(v, f0), s + 2.25);
      AUD_lfo(v, 'sine', 5.1 + k * 0.4, 1.4 * p, f, s + 0.5, d - 0.8);
      const b1 = x.bank[1].frequency, b2 = x.bank[2].frequency;
      b1.setValueAtTime(400, s);
      b1.linearRampToValueAtTime(720, s + 1.3);
      b1.linearRampToValueAtTime(420, s + d - 0.4);
      b2.setValueAtTime(800, s);
      b2.linearRampToValueAtTime(1100, s + 1.3);
      b2.linearRampToValueAtTime(820, s + d - 0.4);
      AUD_swell(x.env, s, 0.6, 1.5, 1.55, 1.0);
    }
    AUD_ring(v, t + 0.15, AUD_RITUAL_BELLS[0] * p, 0.32, 2.6, AUD_BELL);
    AUD_ring(v, t + 1.35, AUD_RITUAL_BELLS[1] * p, 0.28, 2.1, AUD_BELL);
    AUD_ring(v, t + 2.3, AUD_RITUAL_BELLS[2] * p, 0.34, 1.3, AUD_BELL);
    for (let i = 0; i < 6; i++) {                                                      // runes glinting
      AUD_ring(v, t + 0.6 + Math.random() * 2.3, AUD_SPARK_NOTES[(Math.random() * 5) | 0] * 0.5 * p,
        0.03 + Math.random() * 0.03, 0.6, AUD_GLINT);
    }
    const air = AUD_burst(v, 'pink', 'bandpass', 600, 0, 2, t, d, 0.07, 1.2);         // breath rising from the altar
    AUD_sweep(v, air.frequency, 2400, t + d);
  },

  thunder(v, t, p) {                              // lightning: a splitting crack, the concussion, a long rolling rumble (~3 s)
    AUD_burst(v, 'white', null, 0, 0, 0, t, 0.05, 0.85, 0.0005);
    AUD_burst(v, 'white', 'highpass', 2500, 0, 0.7, t, 0.12, 0.55, 0.0005);
    for (let i = 0; i < 7; i++) {                                                      // the bolt branching
      AUD_burst(v, 'white', 'bandpass', 1200 + Math.random() * 4000, 0, 1.5, t + 0.01 + i * 0.022 + Math.random() * 0.015,
        0.03, 0.6 - i * 0.06, 0.0005);
    }
    AUD_tone(v, 'sine', 95 * p, 30 * p, t + 0.01, 0.9, 1.0, 0.004);
    AUD_tone(v, 'triangle', 180 * p, 50 * p, t, 0.3, 0.4, 0.002);
    const roll = AUD_gain(v, 0.65);                                                    // irregular rolling
    AUD_lfo(v, 'sine', 2.3, 0.22, roll.gain, t, 3.2);
    AUD_lfo(v, 'sine', 0.9, 0.18, roll.gain, t, 3.2);
    const r = AUD_burst(v, 'brown', 'lowpass', 900 * p, 0, 0.8, t + 0.05, 3.0, 1.1, 0.25, roll);
    AUD_sweep(v, r.frequency, 110 * p, t + 3.05);
    AUD_burst(v, 'pink', 'lowpass', 500 * p, 90 * p, 0.7, t + 0.4, 2.4, 0.5, 0.5, roll);    // echo off the hills
    AUD_tone(v, 'sine', 48 * p, 32 * p, t + 0.2, 2.6, 0.45, 0.4);
  },

  frost(v, t, p) {                                // ice forming: glassy chime, crystal cracks, a cold breath (~0.6 s)
    AUD_ring(v, t, 1567.98 * p, 0.22, 0.6, AUD_CHIME);
    AUD_ring(v, t + 0.06, 2349.3 * p, 0.14, 0.45, AUD_GLINT);
    AUD_tone(v, 'sine', 2900 * p, 4100 * p, t, 0.35, 0.07, 0.03);
    for (let i = 0; i < 6; i++) {
      AUD_burst(v, 'white', 'highpass', 4500 + Math.random() * 3000, 0, 0.9, t + i * 0.035 + Math.random() * 0.03,
        0.01 + Math.random() * 0.012, 0.35 - i * 0.035, 0.0003);
    }
    const f = AUD_burst(v, 'white', 'bandpass', 5200 * p, 0, 1.6, t, 0.45, 0.16, 0.02);
    AUD_sweep(v, f.frequency, 8500 * p, t + 0.45);
    AUD_thump(v, t, 160 * p, 90 * p, 0.08, 0.3);
  },

  flame(v, t, p) {                                // soft fire whoosh with a few embers (~0.55 s)
    const f = AUD_burst(v, 'pink', 'bandpass', 260 * p, 0, 0.8, t, 0.55, 0.7, 0.12);
    AUD_sweep(v, f.frequency, 1100 * p, t + 0.2);
    AUD_sweep(v, f.frequency, 380 * p, t + 0.55);
    AUD_burst(v, 'brown', 'lowpass', 300 * p, 160 * p, 0.7, t, 0.45, 0.45, 0.08);
    for (let i = 0; i < 3; i++) {
      AUD_burst(v, 'white', 'bandpass', 1800 + Math.random() * 3500, 0, 4, t + 0.05 + Math.random() * 0.4,
        0.01 + Math.random() * 0.015, 0.12 + Math.random() * 0.15, 0.0005);
    }
  },

  parchment(v, t, p) {                            // the map sheet unrolls: dry swish, crinkles, a soft flap (~0.4 s)
    const f = AUD_burst(v, 'white', 'bandpass', 2600 * p, 0, 0.9, t, 0.32, 0.35, 0.05);
    AUD_sweep(v, f.frequency, 4200 * p, t + 0.12);
    AUD_sweep(v, f.frequency, 1800 * p, t + 0.32);
    for (let i = 0; i < 7; i++) {
      AUD_burst(v, 'white', 'bandpass', (2000 + Math.random() * 4500) * p, 0, 2 + Math.random() * 3,
        t + 0.02 + i * 0.04 + Math.random() * 0.03, 0.012 + Math.random() * 0.02, 0.25 + Math.random() * 0.25, 0.001);
    }
    AUD_burst(v, 'pink', 'lowpass', 700, 300, 0.7, t + 0.3, 0.1, 0.35, 0.004);
    AUD_tone(v, 'sine', 140 * p, 90 * p, t + 0.3, 0.06, 0.18, 0.003);
  },

  travel(v, t, p) {                               // fast travel: rising whoosh with a rune fifth sweeping up (~1.5 s)
    const d = 1.4;
    const f = AUD_burst(v, 'pink', 'bandpass', 160 * p, 0, 1.1, t, d, 0.7, d * 0.7);
    AUD_sweep(v, f.frequency, 3200 * p, t + d * 0.8);
    AUD_burst(v, 'white', 'highpass', 2500, 0, 0.7, t + 0.3, d - 0.3, 0.12, (d - 0.3) * 0.7);
    const g = AUD_gain(v, 0);
    AUD_swell(g.gain, t, d * 0.6, 0.16, 0.25, 0.45);
    for (let k = 0; k < 2; k++) {
      const o = AUD_src(v, k ? 'triangle' : 'sine', (k ? 165 : 110) * p, t, 1.55, g);
      AUD_sweep(v, o.frequency, (k ? 660 : 440) * p, t + 1.1);
    }
    AUD_ring(v, t + 1.0, 1760 * p, 0.08, 0.8, AUD_CHIME);
  },

  // ── v5: rune magic (§22.17) ──────────────────────────────────────────────────────────────────
  spell_bolt(v, t, p) {                           // sharp crackling zap (~0.35 s)
    AUD_burst(v, 'white', null, 0, 0, 0, t, 0.014, 0.55, 0.0002);                       // the snap
    AUD_burst(v, 'white', 'highpass', 3000, 0, 0.7, t, 0.035, 0.7, 0.0003);
    const e = AUD_gain(v, 0);
    AUD_env(e.gain, t, 0.002, 0.8, 0.3);
    const am = AUD_gain(v, 0.5, e);
    AUD_lfo(v, 'square', 63 * p, 0.5, am.gain, t, 0.3);                               // crackling chop of the arc
    const bp = AUD_filter(v, 'bandpass', 3800 * p, 1.4, am);
    bp.frequency.setValueAtTime(AUD_hz(v, 3800 * p), t);
    AUD_sweep(v, bp.frequency, 900 * p, t + 0.28);
    AUD_src(v, 'sawtooth', 118 * p, t, 0.3, bp);
    AUD_src(v, 'square', 179 * p, t, 0.3, AUD_gain(v, 0.5, bp));
    AUD_tone(v, 'sine', 2600 * p, 700 * p, t, 0.16, 0.2, 0.001);                       // the zap
    for (let i = 0; i < 5; i++) {                                                      // sparks
      AUD_burst(v, 'white', 'bandpass', 2200 + Math.random() * 5000, 0, 3, t + 0.02 + Math.random() * 0.22,
        0.006 + Math.random() * 0.01, 0.22 + Math.random() * 0.2, 0.0003);
    }
    AUD_thump(v, t, 150 * p, 60 * p, 0.08, 0.25);
  },

  spell_chain(v, t, p) {                          // zap cascade: four arcs jumping from foe to foe (~0.65 s)
    for (let k = 0; k < 4; k++) {
      const s = t + k * 0.065, g = 1 - k * 0.16, q = p * (1 + k * 0.06);
      AUD_burst(v, 'white', 'highpass', 3200, 0, 0.7, s, 0.024, 0.6 * g, 0.0003);
      const e = AUD_gain(v, 0);
      AUD_env(e.gain, s, 0.002, 0.6 * g, 0.15);
      const bp = AUD_filter(v, 'bandpass', 3200 * q, 1.6, e);
      bp.frequency.setValueAtTime(AUD_hz(v, 3200 * q), s);
      AUD_sweep(v, bp.frequency, 1100 * q, s + 0.14);
      AUD_src(v, 'sawtooth', (110 + k * 14) * q, s, 0.15, bp);
      AUD_tone(v, 'sine', 2400 * q, 900 * q, s, 0.09, 0.08 * g, 0.001);
    }
    const am = AUD_gain(v, 0.5);                                                       // the air still sizzles
    AUD_lfo(v, 'square', 71 * p, 0.5, am.gain, t, 0.65);
    AUD_burst(v, 'white', 'bandpass', 4200 * p, 2200 * p, 1.2, t + 0.05, 0.6, 0.2, 0.08, am);
    for (let i = 0; i < 6; i++) {
      AUD_burst(v, 'white', 'bandpass', 2000 + Math.random() * 5000, 0, 3, t + 0.03 + Math.random() * 0.5,
        0.006 + Math.random() * 0.01, 0.18 + Math.random() * 0.18, 0.0003);
    }
    AUD_thump(v, t, 140 * p, 60 * p, 0.08, 0.2);
  },

  spell_nova(v, t, p) {                          // thunder nova: boom of the shock wave + electric crackle (~1.1 s)
    AUD_burst(v, 'white', null, 0, 0, 0, t, 0.04, 0.7, 0.0003);                        // crack
    AUD_burst(v, 'white', 'highpass', 2400, 0, 0.7, t, 0.12, 0.45, 0.0005);
    AUD_thump(v, t, 110 * p, 32 * p, 0.7, 0.9);                                        // the boom
    AUD_tone(v, 'sine', 70 * p, 28 * p, t, 1.0, 0.55, 0.005);                          // sub pressure
    AUD_burst(v, 'brown', 'lowpass', 1200 * p, 150 * p, 0.8, t, 0.9, 0.8, 0.004);      // blast
    const w = AUD_burst(v, 'pink', 'bandpass', 400 * p, 0, 1.1, t, 0.5, 0.35, 0.02);   // the ring rushing outwards
    AUD_sweep(v, w.frequency, 3500 * p, t + 0.45);
    const am = AUD_gain(v, 0.5);                                                       // electric crackle riding the wave
    AUD_lfo(v, 'square', 47 * p, 0.5, am.gain, t, 0.95);
    AUD_burst(v, 'white', 'bandpass', 2600 * p, 1200 * p, 1.3, t + 0.02, 0.9, 0.35, 0.03, am);
    const bp = AUD_filter(v, 'bandpass', 1800 * p, 2, AUD_gain(v, 0.6));
    AUD_tone(v, 'sawtooth', 220 * p, 55 * p, t, 0.5, 0.35, 0.002, bp);                 // the zap falling away
    for (let i = 0; i < 8; i++) {
      AUD_burst(v, 'white', 'bandpass', 1800 + Math.random() * 5000, 0, 3, t + 0.05 + Math.random() * 0.85,
        0.006 + Math.random() * 0.012, 0.15 + Math.random() * 0.25, 0.0003);
    }
  },

  spell_storm(v, t, p) {                          // Ragnarök: the wind rises, the sky starts to rumble (~3 s)
    const d = 2.6;
    const gust = AUD_gain(v, 0.7);                                                     // rising wind, gusting
    AUD_lfo(v, 'sine', 0.9, 0.3, gust.gain, t, d);
    const w = AUD_burst(v, 'pink', 'bandpass', 300 * p, 0, 1.4, t, d, 1.0, d * 0.7, gust);
    AUD_sweep(v, w.frequency, 1400 * p, t + d * 0.8);
    AUD_sweep(v, w.frequency, 900 * p, t + d);
    const wh = AUD_burst(v, 'white', 'bandpass', 700 * p, 0, 8, t, d, 0.22, d * 0.6, gust);   // whistling
    AUD_sweep(v, wh.frequency, 2200 * p, t + d * 0.85);
    const roll = AUD_gain(v, 0.7);                                                     // the rumble rolls in
    AUD_lfo(v, 'sine', 1.7, 0.22, roll.gain, t, d + 0.8);
    AUD_lfo(v, 'sine', 0.6, 0.15, roll.gain, t, d + 0.8);
    const r = AUD_burst(v, 'brown', 'lowpass', 420 * p, 0, 0.8, t + 0.3, d + 0.4, 1.0, 1.4, roll);
    AUD_sweep(v, r.frequency, 140 * p, t + d + 0.7);
    AUD_tone(v, 'sine', 42 * p, 33 * p, t + 0.4, d + 0.2, 0.4, 1.1);                   // pressure in the chest
    const far = AUD_filter(v, 'lowpass', 1400, 0.7);                                   // distant snaps inside the cloud
    for (let i = 0; i < 3; i++) {
      AUD_burst(v, 'white', 'bandpass', 900 + Math.random() * 1500, 0, 1.2, t + 1.3 + i * 0.35 + Math.random() * 0.2,
        0.05, 0.35 - i * 0.08, 0.002, far);
    }
  },

  spell_lance(v, t, p) {                          // ice lance: an icy whoosh with a glassy whistle (~0.4 s)
    const f = AUD_burst(v, 'white', 'bandpass', 1800 * p, 0, 2.2, t, 0.38, 0.55, 0.05);
    AUD_sweep(v, f.frequency, 7000 * p, t + 0.12);
    AUD_sweep(v, f.frequency, 3500 * p, t + 0.38);
    AUD_burst(v, 'white', 'highpass', 6000, 0, 0.7, t, 0.2, 0.12, 0.02);                 // airy hiss
    AUD_tone(v, 'sine', 3100 * p, 4700 * p, t, 0.22, 0.06, 0.01);                        // whistle
    AUD_ring(v, t + 0.01, 2093 * p, 0.08, 0.35, AUD_GLINT);
    for (let i = 0; i < 3; i++) {                                                        // crystal ticks
      AUD_burst(v, 'white', 'highpass', 5000 + Math.random() * 2500, 0, 0.9, t + i * 0.03 + Math.random() * 0.02,
        0.008 + Math.random() * 0.008, 0.25 - i * 0.05, 0.0003);
    }
    AUD_tone(v, 'sine', 900 * p, 420 * p, t, 0.06, 0.12, 0.002);                         // the push of the release
  },

  ice_hit(v, t, p) {                              // glassy chime of ice striking (~0.55 s)
    const n = AUD_ICE_NOTES[(Math.random() * AUD_ICE_NOTES.length) | 0] * p;
    AUD_burst(v, 'white', 'highpass', 4200, 0, 0.7, t, 0.025, 0.55, 0.0003);             // impact crack
    AUD_ring(v, t, n, 0.24, 0.55, AUD_GLASS);
    AUD_ring(v, t + 0.015, n * 1.5, 0.1, 0.35, AUD_GLINT);
    for (let i = 0; i < 4; i++) {                                                        // splinters
      AUD_burst(v, 'white', 'highpass', 5000 + Math.random() * 3000, 0, 0.9, t + 0.02 + Math.random() * 0.12,
        0.006 + Math.random() * 0.008, 0.12 + Math.random() * 0.12, 0.0003);
    }
    AUD_thump(v, t, 180 * p, 100 * p, 0.06, 0.2);
  },

  spell_shield(v, t, p) {                         // frost shield: crystal shimmer, ice forming around you (~1.3 s)
    for (let i = 0; i < 4; i++) {                                                        // rising open-fifth chord
      const s = t + i * 0.06, f = AUD_SHIELD_NOTES[i] * p;
      const g = AUD_gain(v, 0);
      AUD_swell(g.gain, s, 0.25, 0.12 / (1 + i * 0.3), 0.35, 0.7);
      const trem = AUD_gain(v, 0.65, g);
      AUD_lfo(v, 'sine', 7 + i * 2.3, 0.35, trem.gain, s, 1.35);
      const o = AUD_src(v, i & 1 ? 'triangle' : 'sine', f * 0.94, s, 1.35, trem);
      AUD_sweep(v, o.frequency, f, s + 0.25);
      o.detune.value = (Math.random() - 0.5) * 12;
    }
    for (let i = 0; i < 8; i++) {                                                        // glints on the surface
      AUD_ring(v, t + 0.1 + Math.random() * 0.9, AUD_SPARK_NOTES[(Math.random() * 5) | 0] * p,
        0.03 + Math.random() * 0.04, 0.45, AUD_GLINT);
    }
    for (let i = 0; i < 5; i++) {                                                        // ice crystallising
      AUD_burst(v, 'white', 'highpass', 4500 + Math.random() * 3000, 0, 0.9, t + i * 0.05 + Math.random() * 0.04,
        0.008 + Math.random() * 0.01, 0.22 - i * 0.03, 0.0003);
    }
    const f = AUD_burst(v, 'white', 'bandpass', 3000 * p, 0, 3, t, 1.1, 0.09, 0.4);     // frosty air
    AUD_sweep(v, f.frequency, 7000 * p, t + 1.1);
    const h = AUD_gain(v, 0);
    AUD_swell(h.gain, t, 0.2, 0.12, 0.45, 0.6);
    AUD_src(v, 'sine', 196 * p, t, 1.3, h);                                              // low hum of the ward
  },

  shield_break(v, t, p) {                        // frost shield shatters like glass (~0.9 s)
    AUD_burst(v, 'white', null, 0, 0, 0, t, 0.03, 0.7, 0.0002);
    AUD_burst(v, 'white', 'highpass', 3500, 0, 0.7, t, 0.25, 0.5, 0.0005);
    const f = AUD_burst(v, 'white', 'bandpass', 6000 * p, 0, 1.2, t, 0.5, 0.3, 0.002);
    AUD_sweep(v, f.frequency, 2500 * p, t + 0.5);
    AUD_thump(v, t, 150 * p, 60 * p, 0.25, 0.6);
    for (let i = 0; i < 14; i++) {                                                       // shards raining down
      const s = t + 0.005 + Math.pow(Math.random(), 1.6) * 0.6;
      const fr = (2000 + Math.random() * 1800) * p, g = 0.05 + Math.random() * 0.07;
      AUD_ring(v, s, fr, g, 0.12 + Math.random() * 0.22, AUD_GLASS);
      AUD_burst(v, 'white', 'highpass', 5000 + Math.random() * 3000, 0, 0.9, s, 0.006, g * 2.5, 0.0002);
    }
  },

  spell_blizzard(v, t, p) {                       // Niflheim's wrath: howling wind with ice rattling in it (~5 s)
    const d = 5.0;
    const g = AUD_gain(v, 0);
    AUD_swell(g.gain, t, 0.8, 1.0, d - 2.0, 1.2);
    for (let k = 0; k < 2; k++) {                                                        // two howling resonances
      const fc = (k ? 760 : 480) * p;
      const bp = AUD_filter(v, 'bandpass', fc, k ? 7 : 9, AUD_gain(v, k ? 0.55 : 0.9, g));
      AUD_lfo(v, 'sine', 0.23 + k * 0.17, fc * 0.3, bp.frequency, t, d);
      AUD_noiseSrc(v, 'pink', t, d, bp);
    }
    const gust = AUD_gain(v, 0.6, g);                                                    // the body of the storm
    AUD_lfo(v, 'sine', 0.6, 0.3, gust.gain, t, d);
    AUD_lfo(v, 'sine', 1.45, 0.12, gust.gain, t, d);
    AUD_noiseSrc(v, 'pink', t, d, AUD_filter(v, 'lowpass', 900 * p, 0.7, AUD_gain(v, 0.45, gust)));
    AUD_noiseSrc(v, 'white', t, d, AUD_filter(v, 'highpass', 4500, 0.7, AUD_gain(v, 0.05, gust)));   // blown snow
    for (let i = 0; i < 16; i++) {                                                       // ice pellets
      AUD_burst(v, 'white', 'highpass', 4000 + Math.random() * 4000, 0, 0.9, t + 0.3 + Math.random() * (d - 0.8),
        0.006 + Math.random() * 0.01, 0.06 + Math.random() * 0.1, 0.0003);
    }
    AUD_ring(v, t + 0.05, 1567.98 * p, 0.08, 0.6, AUD_CHIME);
  },

  spell_avatar(v, t, p) {                         // glacier avatar: deep ice crack, then a choir swells (~2.8 s)
    AUD_burst(v, 'white', null, 0, 0, 0, t, 0.04, 0.75, 0.0003);
    AUD_burst(v, 'white', 'highpass', 2000, 0, 0.7, t, 0.15, 0.45, 0.0005);
    for (let i = 0; i < 6; i++) {                                                        // the crack runs through the ice
      AUD_burst(v, 'white', 'bandpass', 2000 + Math.random() * 5000, 0, 1.5, t + 0.01 + i * 0.03 + Math.random() * 0.02,
        0.025, 0.45 - i * 0.05, 0.0005);
    }
    AUD_thump(v, t, 80 * p, 30 * p, 0.9, 0.9);
    AUD_tone(v, 'sine', 55 * p, 41 * p, t, 1.6, 0.45, 0.01);                              // the glacier groans
    const ge = AUD_gain(v, 0);
    AUD_swell(ge.gain, t + 0.02, 0.04, 1.3, 0.35, 0.25);
    const gb = AUD_filter(v, 'bandpass', 600 * p, 5, ge);
    const o = AUD_src(v, 'sawtooth', 40 * p, t + 0.02, 0.66, gb);
    AUD_sweep(v, o.frequency, 28 * p, t + 0.66);
    AUD_lfo(v, 'triangle', 6.1, 4, o.frequency, t + 0.02, 0.64);
    for (let i = 0; i < 4; i++) {                                                        // the choir
      const s = t + 0.35 + i * 0.07, f0 = AUD_CHOIR_NOTES[i] * p;
      const x = AUD_vox(v, s, 2.4, 'sawtooth', f0, AUD_CHOIR_FORM, 0, 0);
      x.o.detune.value = (Math.random() - 0.5) * 10;
      AUD_lfo(v, 'sine', 4.8 + i * 0.35, f0 * 0.012, x.o.frequency, s + 0.4, 2.0);
      AUD_swell(x.env, s, 0.6, 0.85 / (1 + i * 0.15), 0.85, 0.9);
    }
    for (let i = 0; i < 6; i++) {
      AUD_ring(v, t + 0.4 + Math.random() * 1.6, AUD_SPARK_NOTES[(Math.random() * 5) | 0] * p,
        0.03 + Math.random() * 0.04, 0.6, AUD_GLINT);
    }
    const a = AUD_burst(v, 'white', 'bandpass', 2500 * p, 0, 3, t + 0.3, 2.0, 0.07, 0.8); // cold breath
    AUD_sweep(v, a.frequency, 6000 * p, t + 2.3);
  },

  spell_heal(v, t, p) {                           // Freyja's runes: a rising harp run (~1.5 s)
    for (let i = 0; i < AUD_HEAL_NOTES.length; i++) {
      const s = t + i * 0.055, f = AUD_HEAL_NOTES[i] * p;
      AUD_tone(v, 'triangle', f, 0, s, 1.1 - i * 0.06, 0.15, 0.002);
      AUD_tone(v, 'sine', f * 2, 0, s, 0.5, 0.045, 0.002);
      AUD_burst(v, 'white', 'bandpass', f * 4, 0, 3, s, 0.012, 0.05, 0.0005);            // the pluck
    }
    const sh = AUD_burst(v, 'white', 'bandpass', 3000 * p, 0, 3, t + 0.2, 1.2, 0.05, 0.5);   // shimmer
    AUD_sweep(v, sh.frequency, 8000 * p, t + 1.4);
    const pad = AUD_gain(v, 0);
    AUD_swell(pad.gain, t, 0.3, 0.12, 0.4, 0.8);
    AUD_src(v, 'sine', 146.83 * p, t, 1.5, pad);
    AUD_src(v, 'sine', 220 * p, t, 1.5, AUD_gain(v, 0.5, pad));
  },

  spell_thorns(v, t, p) {                         // thorn aura: branches creak and grow, leaves rustle (~1.1 s)
    const d = 0.8;
    const env = AUD_gain(v, 0);
    AUD_swell(env.gain, t, 0.1, 1.4, 0.4, 0.25);
    const bp = AUD_filter(v, 'bandpass', 260 * p, 6, env);
    bp.frequency.setValueAtTime(AUD_hz(v, 260 * p), t);
    AUD_sweep(v, bp.frequency, 480 * p, t + 0.4);
    AUD_sweep(v, bp.frequency, 330 * p, t + d);
    const bp2 = AUD_filter(v, 'bandpass', 900 * p, 5, AUD_gain(v, 0.3, env));
    const o = AUD_src(v, 'sawtooth', 28 * p, t, d, bp);
    o.connect(bp2);
    AUD_sweep(v, o.frequency, 47 * p, t + 0.4);
    AUD_sweep(v, o.frequency, 33 * p, t + d);
    AUD_lfo(v, 'triangle', 6.1, 5, o.frequency, t, d);                                  // stick-slip of living wood
    AUD_burst(v, 'pink', 'bandpass', 3500, 0, 0.8, t, 0.95, 0.12, 0.25);                // leaves
    for (let i = 0; i < 10; i++) {
      AUD_burst(v, 'pink', 'bandpass', 2500 + Math.random() * 3500, 0, 1.2, t + 0.05 + Math.random() * 0.8,
        0.04 + Math.random() * 0.06, 0.12 + Math.random() * 0.14, 0.01);
    }
    for (let i = 0; i < 3; i++) {                                                        // thorns snapping out
      AUD_burst(v, 'white', 'bandpass', (2000 + Math.random() * 1500) * p, 0, 3, t + 0.15 + i * 0.27 + Math.random() * 0.05,
        0.015, 0.4, 0.0003);
    }
    AUD_tone(v, 'sine', 90 * p, 130 * p, t, 0.8, 0.15, 0.2);                             // the growth
  },

  spell_wolves(v, t, p) {                         // spirit wolves: two ghostly howls over a cold shimmer (~3.2 s)
    AUD_howl(v, t, p, 2.8);
    AUD_howl(v, t + 0.35, p * 1.19, 2.5);
    for (let i = 0; i < AUD_SPIRIT_NOTES.length; i++) {
      const s = t + 0.1 + i * 0.12;
      const g = AUD_gain(v, 0);
      AUD_swell(g.gain, s, 0.5, 0.06 / (1 + i * 0.3), 1.2, 1.0);
      const trem = AUD_gain(v, 0.6, g);
      AUD_lfo(v, 'sine', 5.5 + i * 1.7, 0.4, trem.gain, s, 2.8);
      AUD_src(v, 'sine', AUD_SPIRIT_NOTES[i] * p, s, 2.8, trem);
    }
    const a = AUD_burst(v, 'white', 'bandpass', 1200 * p, 0, 2, t, 1.8, 0.06, 0.6);       // ghost breath
    AUD_sweep(v, a.frequency, 4000 * p, t + 1.8);
  },

  spell_ravens(v, t, p) {                         // Odin's ravens: caws and beating wings (~2.2 s)
    for (let i = 0; i < 5; i++) {
      const s = t + 0.1 + i * 0.32 + Math.random() * 0.12, d = 0.16 + Math.random() * 0.08;
      const f = (720 + Math.random() * 180) * p;
      const x = AUD_vox(v, s, d, 'sawtooth', f, AUD_CAW_FORM, 61 + Math.random() * 20, 0.85);
      AUD_sweep(v, x.o.frequency, f * 0.78, s + d);
      AUD_swell(x.env, s, 0.015, 1.6 * (1 - i * 0.08), d * 0.4, d * 0.5);
    }
    for (let i = 0; i < 9; i++) {                                                        // wing beats
      const s = t + i * 0.17 + Math.random() * 0.03, g = 1 - i * 0.07;
      AUD_burst(v, 'pink', 'bandpass', (500 + Math.random() * 300) * p, 250 * p, 0.9, s, 0.13, 0.35 * g, 0.03);
      AUD_tone(v, 'sine', 120 * p, 70 * p, s, 0.08, 0.1 * g, 0.01);
    }
    for (let i = 0; i < AUD_SPIRIT_NOTES.length; i++) {                                  // the Valkyrie shimmer
      const g = AUD_gain(v, 0);
      AUD_swell(g.gain, t + i * 0.1, 0.4, 0.045, 0.9, 0.8);
      AUD_src(v, 'triangle', AUD_SPIRIT_NOTES[i] * 0.75 * p, t + i * 0.1, 2.1, g);
    }
    AUD_ring(v, t + 0.05, 1174.66 * p, 0.07, 0.8, AUD_CHIME);
  },

  superconduct(v, t, p) {                         // frost meets lightning: electric crack + bursting glass (~1.1 s)
    AUD_burst(v, 'white', null, 0, 0, 0, t, 0.05, 0.85, 0.0002);
    AUD_burst(v, 'white', 'highpass', 2500, 0, 0.7, t, 0.14, 0.6, 0.0005);
    for (let i = 0; i < 5; i++) {
      AUD_burst(v, 'white', 'bandpass', 1500 + Math.random() * 3500, 0, 1.5, t + i * 0.018 + Math.random() * 0.012,
        0.03, 0.5 - i * 0.07, 0.0003);
    }
    const e = AUD_gain(v, 0);                                                            // buzzing arc
    AUD_env(e.gain, t, 0.002, 0.4, 0.38);
    const am = AUD_gain(v, 0.5, e);
    AUD_lfo(v, 'square', 83 * p, 0.5, am.gain, t, 0.38);
    const bp = AUD_filter(v, 'bandpass', 3000 * p, 1.4, am);
    bp.frequency.setValueAtTime(AUD_hz(v, 3000 * p), t);
    AUD_sweep(v, bp.frequency, 800 * p, t + 0.36);
    AUD_src(v, 'sawtooth', 140 * p, t, 0.38, bp);
    AUD_thump(v, t, 120 * p, 40 * p, 0.45, 0.8);                                         // concussion
    AUD_burst(v, 'white', 'highpass', 4000, 0, 0.7, t + 0.04, 0.3, 0.35, 0.001);          // the glass bursts
    for (let i = 0; i < 10; i++) {
      const s = t + 0.04 + Math.pow(Math.random(), 1.5) * 0.55;
      AUD_ring(v, s, (2000 + Math.random() * 1800) * p, 0.05 + Math.random() * 0.06, 0.12 + Math.random() * 0.2, AUD_GLASS);
    }
    AUD_ring(v, t + 0.05, 1567.98 * p, 0.14, 0.8, AUD_CHIME);
  },

  portal_hum(v, t, p) {                           // sealed rune portal: low throbbing drone (~2.6 s)
    const d = 2.6;
    const lp = AUD_filter(v, 'lowpass', 220 * p, 1.6);
    lp.frequency.setValueAtTime(AUD_hz(v, 220 * p), t);
    AUD_sweep(v, lp.frequency, 520 * p, t + 1.3);
    AUD_sweep(v, lp.frequency, 240 * p, t + d);
    const env = AUD_gain(v, 0, lp);
    AUD_swell(env.gain, t, 0.7, 0.4, 0.9, 1.0);
    const trem = AUD_gain(v, 0.8, env);                                                  // the seal pulses
    AUD_lfo(v, 'sine', 3.3, 0.2, trem.gain, t, d);
    AUD_src(v, 'sawtooth', 49 * p, t, d, AUD_gain(v, 0.6, trem));
    AUD_src(v, 'sawtooth', 49.35 * p, t, d, AUD_gain(v, 0.5, trem));                     // slow beating
    AUD_src(v, 'sawtooth', 73.5 * p, t, d, AUD_gain(v, 0.35, trem));
    AUD_src(v, 'sine', 24.5 * p, t, d, AUD_gain(v, 0.8, trem));
    for (let i = 0; i < AUD_PORTAL_NOTES.length; i++) {                                  // faint violet overtone
      const g = AUD_gain(v, 0);
      AUD_swell(g.gain, t + 0.3 + i * 0.2, 0.6, 0.03, 0.7, 0.8);
      const tr = AUD_gain(v, 0.6, g);
      AUD_lfo(v, 'sine', 4.1 + i * 1.3, 0.4, tr.gain, t, d);
      AUD_src(v, 'sine', AUD_PORTAL_NOTES[i] * p, t + 0.3 + i * 0.2, d - 0.3 - i * 0.2, tr);
    }
    const a = AUD_burst(v, 'pink', 'bandpass', 300 * p, 0, 1.5, t, d, 0.08, 1.0);         // air drawn through the ring
    AUD_sweep(v, a.frequency, 900 * p, t + d);
  },

  // ── v6: equipment, mining & smithing, inventory comfort (§23.19) ────────────────────────────
  drop(v, t, p) {                                 // soft sack thud: a leather bag set down, its contents settle (~0.3 s)
    AUD_thump(v, t, 118 * p, 52 * p, 0.2, 0.85);
    AUD_burst(v, 'pink', 'bandpass', 950 * p, 480 * p, 1.1, t, 0.18, 0.4, 0.004);       // leather folds
    AUD_burst(v, 'brown', 'lowpass', 420, 160, 0.7, t + 0.01, 0.14, 0.5, 0.004);
    for (let i = 0; i < 3; i++) {                                                      // contents shift
      const s = t + 0.05 + i * 0.045 + Math.random() * 0.03;
      AUD_tone(v, 'sine', (210 + Math.random() * 120) * p, 0, s, 0.05, 0.16 - i * 0.04, 0.002);
      AUD_burst(v, 'white', 'bandpass', (1600 + Math.random() * 900) * p, 0, 2.5, s, 0.025, 0.1, 0.001);
    }
  },

  gem(v, t, p) {                                  // crystal clink: the gem breaks free, bounces once, glitters (~0.7 s)
    const f = (2480 + Math.random() * 260) * p;
    AUD_burst(v, 'white', 'highpass', 5500, 0, 0.7, t, 0.01, 0.35, 0.0003);
    AUD_ring(v, t, f, 0.26, 0.7, AUD_GLASS);
    AUD_ring(v, t, f * 1.5, 0.1, 0.5, AUD_GLINT);
    const b = t + 0.11 + Math.random() * 0.03;                                         // the bounce
    AUD_burst(v, 'white', 'highpass', 6000, 0, 0.7, b, 0.008, 0.18, 0.0003);
    AUD_ring(v, b, f * 1.02, 0.12, 0.4, AUD_GLASS);
    for (let i = 0; i < 4; i++) {
      AUD_ring(v, t + 0.18 + i * 0.07 + Math.random() * 0.04, AUD_SPARK_NOTES[(Math.random() * 5) | 0] * 1.5 * p,
        0.035, 0.35, AUD_GLINT);
    }
    const s = AUD_burst(v, 'white', 'bandpass', 6000, 0, 4, t + 0.1, 0.5, 0.04, 0.15);   // sparkle
    AUD_sweep(v, s.frequency, 9500, t + 0.6);
  },

  upgrade(v, t, p) {                              // the master's last blow rings out, a rising shimmer runs through the piece (~1.6 s)
    const f = 1180 * p;
    AUD_burst(v, 'white', 'highpass', 3800, 0, 0.7, t, 0.016, 0.5, 0.0005);
    AUD_ring(v, t, f, 0.26, 1.3, AUD_ANVIL);
    AUD_tone(v, 'sine', f * 1.006, 0, t, 1.2, 0.08, 0.001);                            // slow beating
    AUD_thump(v, t, 150 * p, 75 * p, 0.1, 0.4);
    for (let i = 0; i < AUD_UPGRADE_NOTES.length; i++) {                               // rising run
      AUD_ring(v, t + 0.22 + i * 0.085, AUD_UPGRADE_NOTES[i] * p, 0.12 - i * 0.012, 0.9, AUD_CHIME);
    }
    for (let i = 0; i < 3; i++) {                                                      // soft major pad under it
      const s = t + 0.25;
      const g = AUD_gain(v, 0);
      AUD_swell(g.gain, s, 0.35, 0.07 / (1 + i * 0.4), 0.45, 0.6);
      const tr = AUD_gain(v, 0.8, g);
      AUD_lfo(v, 'sine', 5 + i * 1.7, 0.2, tr.gain, s, 1.45);
      AUD_src(v, i === 1 ? 'triangle' : 'sine', AUD_UPGRADE_NOTES[i * 2] * p, s, 1.45, tr);
    }
    const w = AUD_burst(v, 'white', 'bandpass', 1500 * p, 0, 3, t + 0.2, 1.0, 0.07, 0.5);   // glow rising
    AUD_sweep(v, w.frequency, 8000 * p, t + 1.2);
  },

  socket(v, t, p) {                               // gem pressed into the setting: prongs click shut, the stone chimes (~0.9 s)
    AUD_burst(v, 'white', 'bandpass', 3600 * p, 0, 3, t, 0.02, 0.5, 0.0005);
    AUD_ring(v, t, 2200 * p, 0.12, 0.12, AUD_CLANG);
    for (let i = 0; i < 2; i++) {                                                      // prongs bent over
      const s = t + 0.07 + i * 0.05;
      AUD_burst(v, 'white', 'highpass', 5200, 0, 0.7, s, 0.008, 0.28, 0.0003);
      AUD_tone(v, 'square', 3100 * p, 0, s, 0.02, 0.05, 0.0005);
    }
    AUD_ring(v, t + 0.17, 1760 * p, 0.2, 0.9, AUD_GLASS);
    AUD_ring(v, t + 0.2, 2637 * p, 0.1, 0.7, AUD_CHIME);
    const g = AUD_gain(v, 0);                                                          // the stone wakes
    AUD_swell(g.gain, t + 0.17, 0.08, 0.05, 0.2, 0.4);
    const tr = AUD_gain(v, 0.7, g);
    AUD_lfo(v, 'sine', 7.5, 0.3, tr.gain, t + 0.17, 0.7);
    AUD_src(v, 'sine', 880 * p, t + 0.17, 0.7, tr);
  },

  smelt(v, t, p) {                                // furnace: bellows, fire roars up, metal hisses in the mould, the ingot clinks (~1.3 s)
    const b = AUD_burst(v, 'pink', 'lowpass', 200, 0, 0.8, t, 0.55, 0.7, 0.18);
    AUD_sweep(v, b.frequency, 1300 * p, t + 0.22);
    AUD_sweep(v, b.frequency, 350, t + 0.55);
    AUD_tone(v, 'sine', 62 * p, 95 * p, t, 0.4, 0.3, 0.12);
    for (let i = 0; i < 5; i++) {
      AUD_burst(v, 'white', 'bandpass', 1500 + Math.random() * 3500, 0, 4, t + 0.1 + Math.random() * 0.5,
        0.012 + Math.random() * 0.015, 0.15 + Math.random() * 0.2, 0.0005);
    }
    const s = t + 0.45;                                                                // pour + hiss
    const am = AUD_gain(v, 0.6);
    AUD_lfo(v, 'sawtooth', 27, 0.25, am.gain, s, 0.5);
    AUD_burst(v, 'white', 'highpass', 3800 * p, 0, 0.7, s, 0.5, 0.35, 0.03, am);
    AUD_burst(v, 'white', 'bandpass', 6000 * p, 4200 * p, 1.4, s, 0.45, 0.2, 0.02, am);
    const c = t + 1.0;                                                                 // ingot on stone
    AUD_burst(v, 'white', 'highpass', 4500, 0, 0.7, c, 0.012, 0.3, 0.0005);
    AUD_ring(v, c, 1480 * p, 0.2, 0.45, AUD_BELL);
    AUD_tone(v, 'sine', 220 * p, 120 * p, c, 0.06, 0.25, 0.002);
  },

  // pick strikes per vein (optional names: '<mine_' + node.type.slice(4)>; `mine` stays the generic strike)
  mine_copper(v, t, p) {                          // warm, slightly dull ring
    AUD_strike(v, t, p, 1050, 0.36, 0.5, AUD_BELL, 1800);
    AUD_tone(v, 'sine', 525 * p, 0, t, 0.22, 0.1, 0.002);
  },

  mine_tin(v, t, p) {                             // dull clack + the crackling "tin cry"
    AUD_strike(v, t, p, 900, 0.22, 0.25, AUD_BELL, 1600);
    for (let i = 0; i < 4; i++) {
      AUD_burst(v, 'white', 'bandpass', (3000 + Math.random() * 2500) * p, 0, 5, t + 0.03 + i * 0.03 + Math.random() * 0.02,
        0.012, 0.16, 0.0005);
    }
  },

  mine_silver(v, t, p) {                          // bright, long ring with a glint
    AUD_strike(v, t, p, 1760, 0.4, 0.85, AUD_BELL, 2400);
    AUD_ring(v, t + 0.01, 3520 * p, 0.08, 0.4, AUD_GLINT);
  },

  mine_rune(v, t, p) {                            // crystalline ring, the vein hums a faint fifth
    AUD_strike(v, t, p, 1320, 0.32, 0.6, AUD_BELL, 2200);
    AUD_ring(v, t + 0.005, 2093 * p, 0.16, 0.8, AUD_GLASS);
    for (let i = 0; i < AUD_RUNE_ORE_NOTES.length; i++) {
      const g = AUD_gain(v, 0);
      AUD_swell(g.gain, t + 0.02, 0.06, 0.05 / (1 + i), 0.15, 0.45);
      AUD_src(v, i ? 'triangle' : 'sine', AUD_RUNE_ORE_NOTES[i] * p, t + 0.02, 0.68, g);
    }
    const s = AUD_burst(v, 'white', 'bandpass', 5000, 0, 5, t + 0.05, 0.5, 0.04, 0.1);
    AUD_sweep(v, s.frequency, 8500, t + 0.55);
  },

  // equip per armour class (optional names: 'equip_' + ITEMS[id].gearTier; aliases below the table)
  equip_leather(v, t, p) {                        // leather rustle and creak, a buckle closes (~0.35 s)
    const f = AUD_burst(v, 'pink', 'bandpass', 700 * p, 0, 1.2, t, 0.3, 0.45, 0.05);
    AUD_sweep(v, f.frequency, 1300 * p, t + 0.12);
    AUD_sweep(v, f.frequency, 600 * p, t + 0.3);
    const env = AUD_gain(v, 0);
    AUD_swell(env.gain, t + 0.05, 0.03, 0.5, 0.1, 0.08);
    const bp = AUD_filter(v, 'bandpass', 520 * p, 6, env);
    const o = AUD_src(v, 'sawtooth', 70 * p, t + 0.05, 0.22, bp);
    AUD_lfo(v, 'triangle', 19, 10, o.frequency, t + 0.05, 0.22);                       // stick-slip creak
    AUD_ring(v, t + 0.27, 2300 * p, 0.08, 0.12, AUD_CLANG);
    AUD_burst(v, 'white', 'bandpass', 3800 * p, 0, 2.5, t + 0.27, 0.015, 0.25, 0.0005);
  },

  equip_wood(v, t, p) {                           // shield boards knock, strap tightens
    AUD_knock(v, t, 200 * p, 0.8);
    AUD_knock(v, t + 0.08, 260 * p, 0.45);
    AUD_burst(v, 'pink', 'bandpass', 800 * p, 500 * p, 1.1, t + 0.05, 0.2, 0.3, 0.02);
    AUD_ring(v, t + 0.2, 1900 * p, 0.06, 0.12, AUD_CLANG);
  },

  equip_mail(v, t, p) {                           // chain links / bronze scales jingle into place (~0.45 s)
    AUD_burst(v, 'pink', 'bandpass', 900 * p, 0, 1, t, 0.25, 0.3, 0.04);
    AUD_burst(v, 'white', 'highpass', 4500, 0, 0.7, t, 0.3, 0.12, 0.03);
    AUD_jingle(v, t, p, 10, 0.38, 0.05);
    AUD_thump(v, t + 0.02, 140 * p, 80 * p, 0.08, 0.3);
  },

  equip_plate(v, t, p) {                          // heavy plates clank together, a strap is pulled (~0.5 s)
    AUD_burst(v, 'white', 'highpass', 3200, 0, 0.7, t, 0.02, 0.5, 0.0005);
    AUD_ring(v, t, 820 * p, 0.26, 0.5, AUD_CLANG);
    AUD_thump(v, t, 130 * p, 65 * p, 0.12, 0.6);
    const s = t + 0.13 + Math.random() * 0.03;
    AUD_burst(v, 'white', 'highpass', 3600, 0, 0.7, s, 0.015, 0.3, 0.0005);
    AUD_ring(v, s, 1050 * p, 0.16, 0.35, AUD_CLANG);
    AUD_jingle(v, t + 0.05, p, 4, 0.3, 0.03);
    AUD_burst(v, 'pink', 'bandpass', 800 * p, 0, 1, t + 0.2, 0.15, 0.2, 0.02);
  },

  equip_rune(v, t, p) {                           // light mithril clank, the runes wake with a shimmer (~0.9 s)
    AUD_burst(v, 'white', 'highpass', 3600, 0, 0.7, t, 0.018, 0.4, 0.0005);
    AUD_ring(v, t, 980 * p, 0.2, 0.45, AUD_CLANG);
    AUD_jingle(v, t + 0.02, p, 6, 0.25, 0.04);
    for (let i = 0; i < 3; i++) AUD_ring(v, t + 0.12 + i * 0.07, AUD_RUNE_NOTES[i + 2] * p, 0.07, 0.7, AUD_CHIME);
    const g = AUD_gain(v, 0);
    AUD_swell(g.gain, t + 0.1, 0.15, 0.06, 0.25, 0.4);
    AUD_src(v, 'sine', 220 * p, t + 0.1, 0.8, g);
  },

  bag_open(v, t, p) {                             // drawstring pulled through the eyelets, the sack opens (~0.4 s)
    const f = AUD_burst(v, 'white', 'bandpass', 1800 * p, 0, 2, t, 0.16, 0.3, 0.03);
    AUD_sweep(v, f.frequency, 3200 * p, t + 0.15);
    AUD_burst(v, 'pink', 'bandpass', 800 * p, 500 * p, 1.1, t + 0.12, 0.25, 0.4, 0.03);
    for (let i = 0; i < 3; i++) AUD_knock(v, t + 0.18 + i * 0.06 + Math.random() * 0.03, (200 + Math.random() * 160) * p, 0.18);
  },

  tick(v, t, p) {                                 // hotbar wheel step: tiny bone click
    AUD_tone(v, 'sine', 1500 * p, 1150 * p, t, 0.03, 0.35, 0.001);
    AUD_burst(v, 'white', 'bandpass', 3400 * p, 0, 3, t, 0.012, 0.2, 0.0005);
  },

  command(v, t, p) {                              // short two-note herding whistle through the fingers (~0.45 s)
    const f = 1850 * p, env = AUD_gain(v, 0), e = env.gain;
    e.setValueAtTime(0, t);
    e.linearRampToValueAtTime(0.32, t + 0.02);
    e.setValueAtTime(0.32, t + 0.12);
    e.linearRampToValueAtTime(0.06, t + 0.16);                                          // the tongue breaks the note
    e.linearRampToValueAtTime(0.36, t + 0.19);
    e.setValueAtTime(0.34, t + 0.32);
    e.exponentialRampToValueAtTime(0.002, t + 0.42);
    e.linearRampToValueAtTime(0, t + 0.43);
    const o = AUD_src(v, 'sine', f * 0.88, t, 0.44, env);
    o.frequency.linearRampToValueAtTime(AUD_hz(v, f), t + 0.05);
    o.frequency.setValueAtTime(AUD_hz(v, f), t + 0.14);
    o.frequency.linearRampToValueAtTime(AUD_hz(v, f * 1.33), t + 0.2);                 // up a fourth
    o.frequency.linearRampToValueAtTime(AUD_hz(v, f * 1.26), t + 0.42);
    AUD_lfo(v, 'sine', 7, 18 * p, o.frequency, t, 0.44);
    const air = AUD_burst(v, 'pink', 'bandpass', f, 0, 8, t, 0.42, 0.14, 0.02);        // breath around the tone
    AUD_sweep(v, air.frequency, f * 1.3, t + 0.42);
  },

  // ── v6: mount abilities ──────────────────────────────────────────────────────────────────────
  leap(v, t, p) {                                 // pounce: claws push off, the body whooshes through the air (~0.55 s)
    AUD_thump(v, t, 120 * p, 60 * p, 0.12, 0.6);
    for (let i = 0; i < 3; i++) {                                                      // claws on the ground
      AUD_burst(v, 'white', 'bandpass', (2400 + Math.random() * 1800) * p, 0, 3, t + i * 0.02 + Math.random() * 0.015,
        0.03, 0.22, 0.001);
    }
    const w = AUD_burst(v, 'pink', 'bandpass', 320 * p, 0, 1.3, t + 0.03, 0.5, 0.8, 0.12);
    AUD_sweep(v, w.frequency, 1700 * p, t + 0.25);
    AUD_sweep(v, w.frequency, 450 * p, t + 0.53);
    AUD_burst(v, 'white', 'highpass', 3200, 0, 0.7, t + 0.08, 0.3, 0.1, 0.1);
    const x = AUD_vox(v, t, 0.22, 'sawtooth', 130 * p, AUD_PANTHER_FORM, 40, 0.8);    // exhaled snarl
    AUD_sweep(v, x.o.frequency, 95 * p, t + 0.22);
    AUD_swell(x.env, t, 0.015, 1.2, 0.07, 0.12);
  },

  charge(v, t, p) {                               // a snort, then a rush of heavy hooves gathering speed (~1.1 s)
    const sn = AUD_gain(v, 0.7);
    AUD_lfo(v, 'sine', 38, 0.3, sn.gain, t, 0.25);                                     // nostril flutter
    AUD_burst(v, 'pink', 'bandpass', 1000 * p, 650 * p, 2, t, 0.22, 0.9, 0.01, sn);
    AUD_burst(v, 'white', 'highpass', 2500, 0, 0.7, t, 0.12, 0.15, 0.01, sn);
    const r = AUD_burst(v, 'brown', 'lowpass', 160, 0, 0.8, t + 0.15, 1.0, 0.7, 0.5);  // ground rumble
    AUD_sweep(v, r.frequency, 420, t + 0.8);
    let s = t + 0.18;
    for (let i = 0; i < 8; i++) {
      const g = 0.45 + i * 0.07, f = (680 + Math.random() * 260) * p;
      AUD_burst(v, 'white', 'bandpass', f, f * 0.7, 4, s, 0.05, 0.7 * g, 0.001);
      AUD_tone(v, 'sine', 190 * p, 90 * p, s, 0.07, 0.6 * g, 0.002);
      AUD_burst(v, 'brown', 'lowpass', 260, 0, 0.7, s, 0.08, 0.5 * g, 0.002);
      s += 0.14 - i * 0.01 + Math.random() * 0.02;
    }
  },

  glide(v, t, p) {                                // wind rush over spread wings; 1.35 s with soft edges so 1 s repeats overlap
    const d = 1.35, e = AUD_gain(v, 0), env = e.gain;
    env.setValueAtTime(0, t);
    env.linearRampToValueAtTime(1, t + 0.32);
    env.setValueAtTime(1, t + d - 0.45);
    env.linearRampToValueAtTime(0, t + d);
    const k = (Math.random() - 0.5) * 0.3;
    const bp = AUD_filter(v, 'bandpass', 650 * p, 0.9, e);                             // body of the wind
    bp.frequency.setValueAtTime(AUD_hz(v, 650 * p * (1 + k)), t);
    bp.frequency.linearRampToValueAtTime(AUD_hz(v, 800 * p * (1 - k)), t + d);
    AUD_noiseSrc(v, 'pink', t, d, AUD_gain(v, 0.55, bp));
    const wh = AUD_filter(v, 'bandpass', 2300 * p, 5, e);                              // air whistling over the feathers
    AUD_lfo(v, 'sine', 0.8 + Math.random() * 0.5, 260 * p, wh.frequency, t, d);
    AUD_noiseSrc(v, 'white', t, d, AUD_gain(v, 0.07, wh));
    const fl = AUD_gain(v, 0.5, AUD_filter(v, 'bandpass', 1300 * p, 1.5, e));          // feathers fluttering in the stream
    AUD_lfo(v, 'square', 17 + Math.random() * 4, 0.45, fl.gain, t, d);
    AUD_noiseSrc(v, 'pink', t, d, AUD_gain(v, 0.25, fl));
    AUD_noiseSrc(v, 'brown', t, d, AUD_gain(v, 0.35, AUD_filter(v, 'lowpass', 260, 0.7, e)));
  },

  smash(v, t, p) {                                // stone fist / club into rock: a crack, a deep boom, debris (~1.3 s)
    AUD_burst(v, 'white', null, 0, 0, 0, t, 0.03, 0.6, 0.0005);
    AUD_burst(v, 'white', 'highpass', 1500, 0, 0.7, t, 0.08, 0.5, 0.0008);
    AUD_tone(v, 'sine', 72 * p, 22 * p, t, 1.1, 1.0, 0.005);
    AUD_tone(v, 'triangle', 140 * p, 40 * p, t, 0.5, 0.45, 0.004);
    AUD_burst(v, 'brown', 'lowpass', 520, 70, 0.8, t, 1.25, 1.0, 0.01);
    AUD_burst(v, 'pink', 'bandpass', 700, 220, 0.8, t + 0.01, 0.6, 0.35, 0.01);       // grinding
    for (let i = 0; i < 10; i++) {                                                     // rock chunks clattering down
      const s = t + 0.1 + Math.pow(Math.random(), 1.4) * 1.0;
      const f = (260 + Math.random() * 520) * p, g = 0.12 + Math.random() * 0.2;
      AUD_tone(v, 'sine', f, f * 0.7, s, 0.05, g, 0.001);
      AUD_burst(v, 'white', 'bandpass', f * 5, 0, 3, s, 0.03, g * 0.9, 0.001);
    }
  },

  // ── v6: beast voices (iceboar = `boar` at pitch 0.75) ─────────────────────────────────────────
  elk(v, t, p) {                                  // bugle: throaty rise into a long eerie whistle, then chuckling grunts (~2 s)
    const x = AUD_vox(v, t, 0.5, 'sawtooth', 120 * p, AUD_ELK_FORM, 29, 0.6);
    AUD_sweep(v, x.o.frequency, 260 * p, t + 0.45);
    AUD_swell(x.env, t, 0.06, 1.6, 0.22, 0.2);
    const ws = t + 0.3, wd = 1.15;
    const lp = AUD_filter(v, 'lowpass', 3200, 0.8);
    const env = AUD_gain(v, 0, lp);
    AUD_swell(env.gain, ws, 0.18, 0.5, 0.55, 0.42);
    const f0 = 420 * p, f1 = (980 + Math.random() * 80) * p, f2 = 760 * p;
    for (let h = 1; h <= 3; h++) {
      const o = AUD_src(v, h === 1 ? 'sine' : 'triangle', f0 * h, ws, wd, AUD_gain(v, h === 1 ? 0.75 : (h === 2 ? 0.18 : 0.05), env));
      AUD_sweep(v, o.frequency, f1 * h, ws + 0.3);
      o.frequency.setValueAtTime(AUD_hz(v, f1 * h), ws + 0.7);
      AUD_sweep(v, o.frequency, f2 * h, ws + wd);
      AUD_lfo(v, 'sine', 6.2, 9 * h * p, o.frequency, ws + 0.2, wd - 0.2);
    }
    AUD_burst(v, 'pink', 'bandpass', f1, 0, 3, ws, wd, 0.09, 0.25, lp);               // breathy edge
    for (let i = 0; i < 3; i++) {                                                      // chuckles
      const s = ws + wd + 0.05 + i * 0.17, d = 0.11;
      const y = AUD_vox(v, s, d, 'sawtooth', (125 - i * 8) * p, AUD_GRUNT_FORM, 0, 0);
      AUD_sweep(v, y.o.frequency, (95 - i * 6) * p, s + d);
      AUD_swell(y.env, s, 0.012, 1.6 - i * 0.3, 0.03, 0.06);
    }
  },

  sabre(v, t, p) {                                // big-cat roar: gruff onset, open "aaorrh", rough throat (~1.3 s)
    const d = 1.25;
    const sh = AUD_shaper(v, v.rig.hard);
    const x = AUD_vox(v, t, d, 'sawtooth', 98 * p, AUD_SABRE_FORM, 33, 0.75, sh);
    const f = x.o.frequency;
    f.linearRampToValueAtTime(AUD_hz(v, 150 * p), t + 0.25);
    AUD_sweep(v, f, 118 * p, t + 0.7);
    AUD_sweep(v, f, 70 * p, t + d);
    AUD_lfo(v, 'sine', 6.8, 6 * p, f, t, d);
    const b1 = x.bank[1].frequency;
    b1.setValueAtTime(AUD_hz(v, 420 * p), t);
    b1.linearRampToValueAtTime(AUD_hz(v, 720 * p), t + 0.3);
    b1.linearRampToValueAtTime(AUD_hz(v, 380 * p), t + d);                             // "aa" → "orrh"
    AUD_swell(x.env, t, 0.06, 1.7, 0.6, 0.55);
    AUD_src(v, 'square', 49 * p, t, d, AUD_gain(v, 0.35, x.bank[0]));                  // chest
    AUD_burst(v, 'pink', null, 0, 0, 0, t, d, 1.0, 0.12, x.bank[0]);                   // breath through the throat
    AUD_burst(v, 'pink', 'bandpass', 1800 * p, 900 * p, 1.1, t + 0.02, 0.4, 0.2, 0.01);
  },

  panther(v, t, p) {                              // snarl: hiss, rattling growl with bared teeth, a spit at the end (~0.8 s)
    const d = 0.65, s = t + 0.08;
    AUD_burst(v, 'white', 'bandpass', 3400 * p, 2600 * p, 1.4, t, 0.3, 0.32, 0.03);   // hiss
    const x = AUD_vox(v, s, d, 'sawtooth', 135 * p, AUD_PANTHER_FORM, 47 * p, 0.9);
    x.o.frequency.linearRampToValueAtTime(AUD_hz(v, 175 * p), s + 0.18);
    AUD_sweep(v, x.o.frequency, 110 * p, s + d);
    AUD_lfo(v, 'sine', 9, 7 * p, x.o.frequency, s, d);
    AUD_swell(x.env, s, 0.04, 2.0, 0.32, 0.26);
    AUD_burst(v, 'pink', 'bandpass', 2200 * p, 1500 * p, 1.2, s, d, 0.35, 0.05);       // breath rasp
    AUD_burst(v, 'white', 'highpass', 3000, 0, 0.7, s + d - 0.06, 0.07, 0.3, 0.002);   // spit
    AUD_tone(v, 'sine', 160 * p, 90 * p, s + d - 0.06, 0.06, 0.2, 0.002);
  },

  griffin(v, t, p) {                              // eagle scream over a leonine rumble: a long keening cry, a shorter one (~1.1 s)
    for (let i = 0; i < 2; i++) {
      const s = t + i * 0.62, d = i ? 0.42 : 0.55, g = i ? 0.75 : 1, f0 = (1500 - i * 120) * p;
      const x = AUD_vox(v, s, d, 'sawtooth', f0, AUD_GRIFFIN_FORM, 70 + i * 9, 0.55);
      const f = x.o.frequency;
      AUD_sweep(v, f, f0 * 1.38, s + 0.08);
      AUD_sweep(v, f, f0 * 1.22, s + d * 0.55);
      AUD_sweep(v, f, f0 * 0.8, s + d);
      AUD_lfo(v, 'sine', 23, 55 * p, f, s, d);                                         // raptor quaver
      AUD_swell(x.env, s, 0.02, 1.7 * g, d * 0.45, d * 0.5);
      AUD_burst(v, 'white', 'bandpass', 3800 * p, 2800 * p, 2, s, d, 0.16 * g, 0.02);  // rasp
    }
    const y = AUD_vox(v, t + 0.05, 0.9, 'sawtooth', 62 * p, AUD_TROLL_FORM, 24, 0.7);  // the lion half
    AUD_swell(y.env, t + 0.05, 0.12, 0.9, 0.35, 0.4);
  },

  troll(v, t, p) {                                // deep growl from a stone chest, slow and grinding (~1.7 s)
    const d = 1.65;
    const sh = AUD_shaper(v, v.rig.hard);
    const x = AUD_vox(v, t, d, 'sawtooth', 52 * p, AUD_TROLL_FORM, 17, 0.8, sh);
    const f = x.o.frequency;
    f.linearRampToValueAtTime(AUD_hz(v, 66 * p), t + 0.45);
    AUD_sweep(v, f, 44 * p, t + d);
    AUD_lfo(v, 'sine', 4.2, 3 * p, f, t, d);
    const b1 = x.bank[1].frequency;
    b1.setValueAtTime(AUD_hz(v, 260 * p), t);
    b1.linearRampToValueAtTime(AUD_hz(v, 420 * p), t + 0.6);
    b1.linearRampToValueAtTime(AUD_hz(v, 240 * p), t + d);
    AUD_swell(x.env, t, 0.18, 1.7, 0.85, 0.6);
    AUD_src(v, 'square', 26 * p, t, d, AUD_gain(v, 0.5, x.bank[0]));
    AUD_burst(v, 'pink', null, 0, 0, 0, t, d, 0.9, 0.3, x.bank[0]);
    const r = AUD_burst(v, 'brown', 'lowpass', 180, 0, 0.8, t, d, 0.5, 0.5);          // grinding stone
    AUD_sweep(v, r.frequency, 90, t + d);
    for (let i = 0; i < 4; i++) {                                                      // pebbles trickling off
      AUD_burst(v, 'white', 'bandpass', 900 + Math.random() * 1400, 0, 3, t + 0.2 + Math.random() * 1.2,
        0.03, 0.06 + Math.random() * 0.06, 0.002);
    }
  },

  trollStep(v, t, p) {                            // heavy stone foot: sub thud + gravel crunch
    AUD_tone(v, 'sine', 70 * p, 30 * p, t, 0.38, 1.0, 0.006);
    AUD_tone(v, 'triangle', 140 * p, 60 * p, t, 0.16, 0.3, 0.004);
    AUD_burst(v, 'brown', 'lowpass', 300, 90, 0.8, t, 0.42, 0.85, 0.008);
    AUD_burst(v, 'pink', 'bandpass', 1300 * p, 600 * p, 1, t + 0.005, 0.14, 0.3, 0.004);
    for (let i = 0; i < 3; i++) {
      AUD_burst(v, 'white', 'bandpass', 1400 + Math.random() * 1800, 0, 3, t + 0.03 + Math.random() * 0.15,
        0.025, 0.08 + Math.random() * 0.08, 0.001);
    }
  },

  // ── ambient wildlife (played by update(); extra names, also valid for play()) ────────────────
  farHowl(v, t, p) { AUD_howl(v, t, p, 3.1); },

  owl(v, t, p) {                                  // "hoo … hoo-hoo"
    const f = 345 * p;
    for (let i = 0; i < 3; i++) {
      const s = t + (i === 0 ? 0 : 0.5 + i * 0.26), d = i === 0 ? 0.44 : 0.27;
      AUD_tone(v, 'sine', f * 0.93, f, s, d, 0.6, 0.07);
      AUD_tone(v, 'sine', f * 1.87, f * 2, s, d * 0.8, 0.06, 0.07);
      AUD_burst(v, 'pink', 'bandpass', f, 0, 12, s, d, 0.3, 0.07);
    }
  },

  raven(v, t, p) {                                // hoarse croaks
    const n = 2 + ((Math.random() * 2) | 0);
    for (let i = 0; i < n; i++) {
      const s = t + i * 0.36, d = 0.24;
      const x = AUD_vox(v, s, d, 'sawtooth', 540 * p, [1500, 3, 1, 2500, 4, 0.7, 3400, 5, 0.3], 68, 0.9);
      AUD_sweep(v, x.o.frequency, 430 * p, s + d);
      AUD_swell(x.env, s, 0.02, 2.0, 0.1, 0.12);
      AUD_burst(v, 'pink', 'bandpass', 2000, 1500, 1.5, s, d, 0.12, 0.02);
    }
  },

  gull(v, t, p) {                                 // keening cries over the fjord
    for (let i = 0; i < 3; i++) {
      const s = t + i * 0.42, d = 0.36 - i * 0.05;
      const x = AUD_vox(v, s, d, 'sawtooth', 1050 * p, [1900, 3, 1, 3100, 4, 0.6], 0, 0);
      AUD_sweep(v, x.o.frequency, 1550 * p, s + d * 0.3);
      AUD_sweep(v, x.o.frequency, 900 * p, s + d);
      AUD_swell(x.env, s, 0.03, 0.7, d * 0.35, d * 0.5);
    }
  }
};

// Per-sound mixing data.
//   vol: base gain · gap: min. seconds between two starts of the same name · rev: reverb send ·
//   pv / vv: random pitch / volume spread (±) · prio: 0 chatter, 1 normal, 2 signature (may steal voices) ·
//   range: × AUD_RANGE for sounds that carry far
function AUD_def(vol, gap, rev, pv, vv, prio, range) {
  return { vol, gap, rev, pv, vv, prio, range: range || 1, fn: null, broken: false };
}

const AUD_DEFS = {
  ui: AUD_def(0.9, 0.03, 0, 0.02, 0.05, 1),
  error: AUD_def(0.7, 0.12, 0, 0.01, 0, 1),
  pickup: AUD_def(1.0, 0.05, 0, 0.06, 0.1, 1),
  craft: AUD_def(0.6, 0.12, 0.08, 0.05, 0.08, 1),
  build: AUD_def(0.7, 0.1, 0.12, 0.05, 0.08, 1),
  demolish: AUD_def(0.65, 0.12, 0.15, 0.06, 0.08, 1),
  chop: AUD_def(1.0, 0.07, 0.14, 0.08, 0.12, 1),
  treefall: AUD_def(0.8, 0.3, 0.3, 0.07, 0.08, 2, 1.5),
  mine: AUD_def(0.7, 0.07, 0.18, 0.07, 0.12, 1),
  swing: AUD_def(0.9, 0.08, 0, 0.1, 0.12, 0),
  hit: AUD_def(0.9, 0.06, 0.06, 0.1, 0.12, 1),
  block: AUD_def(0.75, 0.08, 0.12, 0.06, 0.1, 1),
  hurt: AUD_def(0.8, 0.15, 0.08, 0.07, 0.08, 2),
  death: AUD_def(0.8, 0.3, 0.25, 0.05, 0.05, 2),
  eat: AUD_def(0.7, 0.25, 0, 0.08, 0.1, 1),
  drink: AUD_def(0.45, 0.25, 0, 0.06, 0.1, 1),
  step: AUD_def(0.55, 0.09, 0, 0.12, 0.2, 0),
  hoof: AUD_def(0.6, 0.09, 0.04, 0.1, 0.18, 0),
  mammothStep: AUD_def(0.8, 0.16, 0.15, 0.08, 0.12, 0, 1.3),
  stomp: AUD_def(1.0, 0.4, 0.4, 0.05, 0.05, 2, 1.6),
  splash: AUD_def(0.95, 0.1, 0.1, 0.1, 0.15, 1),
  row: AUD_def(0.8, 0.2, 0.05, 0.08, 0.12, 0),
  bow: AUD_def(0.9, 0.1, 0.05, 0.05, 0.08, 1),
  arrowHit: AUD_def(0.9, 0.05, 0.05, 0.08, 0.1, 1),
  roll: AUD_def(0.55, 0.2, 0, 0.06, 0.1, 1),
  jump: AUD_def(1.0, 0.12, 0, 0.06, 0.1, 0),
  land: AUD_def(0.6, 0.1, 0.03, 0.08, 0.12, 0),
  growl: AUD_def(0.8, 0.25, 0.15, 0.1, 0.1, 1, 1.2),
  howl: AUD_def(0.6, 0.8, 0.6, 0.07, 0.1, 1, 2.2),
  bearRoar: AUD_def(0.85, 0.5, 0.35, 0.07, 0.08, 2, 1.6),
  boar: AUD_def(0.7, 0.25, 0.08, 0.1, 0.1, 1),
  deer: AUD_def(0.6, 0.3, 0.15, 0.08, 0.1, 1),
  neigh: AUD_def(0.7, 0.5, 0.2, 0.07, 0.08, 1, 1.3),
  trumpet: AUD_def(0.7, 0.6, 0.45, 0.06, 0.06, 2, 2.0),
  horn: AUD_def(0.95, 1.2, 0.6, 0.012, 0.03, 2, 2.2),
  levelup: AUD_def(0.95, 2.0, 0.6, 0, 0, 2, 2.2),
  skillup: AUD_def(0.6, 0.3, 0.35, 0.02, 0.03, 2),
  torporDown: AUD_def(0.85, 0.3, 0.15, 0.06, 0.08, 2, 1.2),
  fireLight: AUD_def(0.65, 0.2, 0.08, 0.08, 0.1, 1),
  door: AUD_def(0.7, 0.2, 0.1, 0.08, 0.1, 1),
  rune: AUD_def(0.8, 1.0, 0.7, 0.01, 0.03, 2),
  sizzle: AUD_def(0.8, 0.3, 0, 0.08, 0.1, 1),
  coin: AUD_def(0.5, 0.08, 0.04, 0.05, 0.08, 1),
  anvil: AUD_def(0.65, 0.15, 0.22, 0.035, 0.12, 1, 1.2),
  chest: AUD_def(0.8, 0.3, 0.12, 0.06, 0.08, 1),
  summon: AUD_def(0.85, 0.5, 0.55, 0.02, 0.04, 2, 1.6),
  dismiss: AUD_def(0.75, 0.3, 0.45, 0.03, 0.05, 2, 1.2),
  ritual: AUD_def(0.8, 1.0, 0.6, 0.01, 0.03, 2, 1.6),
  thunder: AUD_def(0.95, 0.35, 0.5, 0.06, 0.06, 2, 2.5),
  frost: AUD_def(0.6, 0.15, 0.3, 0.06, 0.1, 1),
  flame: AUD_def(0.6, 0.25, 0.05, 0.1, 0.15, 0),
  parchment: AUD_def(0.8, 0.12, 0, 0.08, 0.1, 1),
  travel: AUD_def(0.7, 0.5, 0.35, 0.02, 0.04, 2),
  // v5: rune magic (§22.17)
  spell_bolt: AUD_def(2.2, 0.08, 0.2, 0.06, 0.08, 1, 1.2),
  spell_chain: AUD_def(2.2, 0.2, 0.25, 0.04, 0.06, 1, 1.2),
  spell_nova: AUD_def(0.9, 0.3, 0.4, 0.04, 0.05, 2, 1.6),
  spell_storm: AUD_def(0.85, 1.0, 0.6, 0.03, 0.04, 2, 2.0),
  spell_lance: AUD_def(1.6, 0.1, 0.15, 0.06, 0.08, 1),
  ice_hit: AUD_def(0.8, 0.1, 0.2, 0.08, 0.1, 1),
  spell_shield: AUD_def(0.6, 0.3, 0.4, 0.02, 0.04, 1),
  shield_break: AUD_def(1.15, 0.2, 0.35, 0.05, 0.06, 2, 1.2),
  spell_blizzard: AUD_def(0.65, 1.0, 0.45, 0.03, 0.04, 1, 1.6),
  spell_avatar: AUD_def(0.85, 1.0, 0.6, 0.01, 0.03, 2, 1.6),
  spell_heal: AUD_def(0.65, 0.3, 0.45, 0.01, 0.04, 1),
  spell_thorns: AUD_def(0.7, 0.3, 0.2, 0.05, 0.06, 1),
  spell_wolves: AUD_def(0.22, 1.0, 0.6, 0.03, 0.04, 2, 2.0),
  spell_ravens: AUD_def(0.6, 1.0, 0.45, 0.04, 0.05, 2, 1.4),
  superconduct: AUD_def(1.25, 0.15, 0.45, 0.04, 0.05, 2, 1.6),
  portal_hum: AUD_def(0.2, 1.0, 0.4, 0.02, 0.04, 0),
  // v6: equipment, mining, mounts & beasts (§23.19; prio 1 unless the contract says otherwise)
  drop: AUD_def(0.8, 0.12, 0.05, 0.06, 0.1, 1),
  gem: AUD_def(0.6, 0.1, 0.3, 0.04, 0.08, 1),
  upgrade: AUD_def(0.7, 0.3, 0.4, 0.01, 0.03, 2),
  socket: AUD_def(0.6, 0.15, 0.3, 0.02, 0.05, 1),
  smelt: AUD_def(0.6, 0.25, 0.1, 0.04, 0.08, 1),
  mine_copper: AUD_def(0.7, 0.07, 0.18, 0.07, 0.12, 1),
  mine_tin: AUD_def(0.9, 0.07, 0.15, 0.07, 0.12, 1),
  mine_silver: AUD_def(0.65, 0.07, 0.22, 0.06, 0.12, 1),
  mine_rune: AUD_def(0.7, 0.07, 0.28, 0.05, 0.12, 1),
  equip_leather: AUD_def(1.1, 0.12, 0.03, 0.06, 0.08, 1),
  equip_wood: AUD_def(0.7, 0.12, 0.05, 0.06, 0.08, 1),
  equip_mail: AUD_def(1.0, 0.12, 0.06, 0.05, 0.08, 1),
  equip_plate: AUD_def(0.65, 0.12, 0.1, 0.04, 0.08, 1),
  equip_rune: AUD_def(0.65, 0.12, 0.25, 0.03, 0.06, 1),
  bag_open: AUD_def(1.0, 0.2, 0.03, 0.06, 0.08, 1),
  tick: AUD_def(1.2, 0.03, 0, 0.04, 0.05, 0),
  command: AUD_def(0.3, 0.3, 0.25, 0.02, 0.05, 1),
  leap: AUD_def(0.9, 0.25, 0.08, 0.06, 0.08, 1),
  charge: AUD_def(0.85, 0.5, 0.12, 0.05, 0.06, 1, 1.3),
  glide: AUD_def(0.6, 1.0, 0.1, 0.03, 0.05, 1),
  smash: AUD_def(1.0, 0.4, 0.4, 0.05, 0.05, 2, 1.6),
  elk: AUD_def(0.6, 0.6, 0.45, 0.05, 0.08, 1, 1.6),
  sabre: AUD_def(0.8, 0.45, 0.3, 0.07, 0.08, 1, 1.5),
  panther: AUD_def(0.75, 0.3, 0.12, 0.08, 0.1, 1),
  griffin: AUD_def(0.5, 0.5, 0.5, 0.05, 0.08, 1, 2.0),
  troll: AUD_def(0.85, 0.5, 0.4, 0.06, 0.06, 1, 1.6),
  trollStep: AUD_def(0.75, 0.18, 0.12, 0.08, 0.12, 0, 1.3),
  farHowl: AUD_def(0.7, 2.0, 0.9, 0.08, 0.1, 0, 2.2),
  owl: AUD_def(0.6, 2.0, 0.4, 0.05, 0.1, 0),
  raven: AUD_def(0.5, 2.0, 0.3, 0.08, 0.1, 0),
  gull: AUD_def(0.45, 2.0, 0.35, 0.08, 0.1, 0)
};
// v6: one equip name per `ITEMS[id].gearTier` → callers may play('equip_' + tier) for every tier (aliases share the sound,
// each has its own rate limit).
const AUD_EQUIP_ALIAS = { fur: 'leather', bronze: 'mail', iron: 'mail', steel: 'plate', legend: 'rune' };
for (const AUD_a in AUD_EQUIP_ALIAS) {
  const base = 'equip_' + AUD_EQUIP_ALIAS[AUD_a], d = AUD_DEFS[base];
  AUD_SOUNDS['equip_' + AUD_a] = AUD_SOUNDS[base];
  AUD_DEFS['equip_' + AUD_a] = AUD_def(d.vol, d.gap, d.rev, d.pv, d.vv, d.prio, d.range);
}
for (const AUD_k in AUD_DEFS) AUD_DEFS[AUD_k].fn = AUD_SOUNDS[AUD_k];

// Builds one voice: out → [distance low-pass] → [stereo pan] → sfx bus (+ reverb send), then runs the sound function.
//   dn: normalised distance 0..1 (duller + wetter with distance) · pan: −1..1
function AUD_spawn(rig, name, def, t, gain, pitch, pan, dn) {
  const ctx = rig.ctx;
  const v = new AUD_Voice(rig, name, def.prio, gain);
  let node = v.out;
  if (dn > 0.15) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    lp.frequency.value = Math.min(rig.maxHz, 700 + 15000 * Math.pow(1 - dn, 1.6));
    node.connect(lp);
    node = lp;
  }
  if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
    const pn = ctx.createStereoPanner();
    pn.pan.value = pan < -1 ? -1 : (pan > 1 ? 1 : pan);
    node.connect(pn);
    node = pn;
  }
  node.connect(rig.sfx);
  v.tail = node;
  if (def.rev > 0) {
    const s = ctx.createGain();
    s.gain.value = def.rev * (1 + dn * 0.9);
    node.connect(s);
    s.connect(rig.rev);
    v.send = s;
  }
  v.end = t;
  try {
    def.fn(v, t, pitch);
  } catch (err) {
    v.kill(ctx.currentTime);
    v.dispose();
    throw err;
  }
  v.end += 0.06;
  return v;
}

// A single live ember pop straight into the fire bus (not a voice: 3 short-lived nodes).
function AUD_pop(rig, dest, t, gain) {
  const ctx = rig.ctx, buf = rig.white;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = 0.5 + Math.random() * 1.2;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 900 + Math.random() * 3600;
  f.Q.value = 2 + Math.random() * 4;
  const g = ctx.createGain();
  const d = 0.012 + Math.random() * 0.045;
  AUD_env(g.gain, t, 0.0005, gain, d);
  s.connect(f); f.connect(g); g.connect(dest);
  s.onended = () => { try { g.disconnect(); } catch (err) { /* ignore */ } };
  s.start(t, Math.random() * (buf.duration - 0.2), d + 0.03);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Ambience: permanently running loops; only their gains / filters are steered from update()
// ─────────────────────────────────────────────────────────────────────────────────────────────
function AUD_loop(ctx, buffer, rate, dest) {
  const s = ctx.createBufferSource();
  s.buffer = buffer;
  s.loop = true;
  s.playbackRate.value = rate;
  s.connect(dest);
  s.start(0, Math.random() * buffer.duration * 0.9);
  return s;
}

function AUD_node(ctx, kind, a, b, dest) {
  let n;
  if (kind === 'gain') { n = ctx.createGain(); n.gain.value = a; }
  else if (kind === 'pan') {
    if (typeof ctx.createStereoPanner === 'function') { n = ctx.createStereoPanner(); n.pan.value = a; }
    else n = ctx.createGain();
  } else { n = ctx.createBiquadFilter(); n.type = kind; n.frequency.value = a; n.Q.value = b; }
  n.connect(dest);
  return n;
}

function AUD_osc(ctx, type, hz, dest) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = hz;
  o.connect(dest);
  o.start();
  return o;
}

class AUD_Ambience {
  constructor(rig) {
    const ctx = rig.ctx;
    this.rig = rig;
    this.sources = [];
    const bus = this.bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(rig.amb);

    // ── ocean surf: two decorrelated pink bands (L/R) breathing with two asymmetric swell LFOs, foam hiss, low rumble
    // swell LFO = band-limited falling saw (sudden rise, slow fall): a wave rearing up, breaking and draining away.
    // (Built as a PeriodicWave — a sub-audio biquad smoothing a raw saw is numerically unstable.)
    const hr = new Float32Array(8), hi = new Float32Array(8);
    for (let n = 1; n < 8; n++) { const x = Math.PI * n / 8; hi[n] = Math.sin(x) / x / n; }     // Lanczos-tapered 1/n
    const swellWave = ctx.createPeriodicWave(hr, hi);
    const swA = ctx.createOscillator(), swB = ctx.createOscillator();
    swA.setPeriodicWave(swellWave); swA.frequency.value = 0.108;
    swB.setPeriodicWave(swellWave); swB.frequency.value = 0.157;
    swA.start(); swB.start();
    this.sources.push(swA, swB);

    this.oceanL = AUD_node(ctx, 'gain', 0, 0, bus);
    this.oceanR = AUD_node(ctx, 'gain', 0, 0, bus);
    const panL = AUD_node(ctx, 'pan', -0.7, 0, this.oceanL), panR = AUD_node(ctx, 'pan', 0.7, 0, this.oceanR);
    const swellL = AUD_node(ctx, 'gain', 0.5, 0, panL), swellR = AUD_node(ctx, 'gain', 0.5, 0, panR);
    const bpL = AUD_node(ctx, 'bandpass', 400, 0.5, swellL), bpR = AUD_node(ctx, 'bandpass', 450, 0.5, swellR);
    this.sources.push(AUD_loop(ctx, rig.pink, 1.0, bpL), AUD_loop(ctx, rig.pink, 0.93, bpR));
    swA.connect(AUD_node(ctx, 'gain', 0.36, 0, swellL.gain));
    swB.connect(AUD_node(ctx, 'gain', 0.12, 0, swellL.gain));
    swA.connect(AUD_node(ctx, 'gain', 0.12, 0, swellR.gain));
    swB.connect(AUD_node(ctx, 'gain', 0.36, 0, swellR.gain));
    swA.connect(AUD_node(ctx, 'gain', 170, 0, bpL.frequency));              // the crest is brighter
    swB.connect(AUD_node(ctx, 'gain', 180, 0, bpR.frequency));

    this.foam = AUD_node(ctx, 'gain', 0, 0, bus);
    const foamSwell = AUD_node(ctx, 'gain', 0.3, 0, this.foam);
    const foamHP = AUD_node(ctx, 'highpass', 2600, 0.5, foamSwell);
    this.sources.push(AUD_loop(ctx, rig.white, 1.0, foamHP));
    swA.connect(AUD_node(ctx, 'gain', 0.16, 0, foamSwell.gain));
    swB.connect(AUD_node(ctx, 'gain', 0.12, 0, foamSwell.gain));

    this.rumble = AUD_node(ctx, 'gain', 0, 0, bus);
    const rumbleSwell = AUD_node(ctx, 'gain', 0.5, 0, this.rumble);
    this.sources.push(AUD_loop(ctx, rig.brown, 0.8, AUD_node(ctx, 'lowpass', 150, 0.6, rumbleSwell)));
    swA.connect(AUD_node(ctx, 'gain', 0.26, 0, rumbleSwell.gain));
    swB.connect(AUD_node(ctx, 'gain', 0.2, 0, rumbleSwell.gain));

    // ── wind: brown noise through two wandering band-passes (L/R) + a thin whistle for the strong gusts
    this.wind = AUD_node(ctx, 'gain', 0, 0, bus);
    this.windFL = AUD_node(ctx, 'bandpass', 220, 0.8, AUD_node(ctx, 'pan', -0.5, 0, this.wind));
    this.windFR = AUD_node(ctx, 'bandpass', 250, 0.8, AUD_node(ctx, 'pan', 0.5, 0, this.wind));
    this.sources.push(AUD_loop(ctx, rig.brown, 1.0, this.windFL), AUD_loop(ctx, rig.brown, 1.13, this.windFR));
    this.whistle = AUD_node(ctx, 'gain', 0, 0, bus);
    this.whistleF = AUD_node(ctx, 'bandpass', 700, 16, this.whistle);
    this.sources.push(AUD_loop(ctx, rig.pink, 0.8, this.whistleF));

    // ── fire: pre-rendered crackle bed + fluttering low roar (single pops are added live by the engine)
    this.fire = AUD_node(ctx, 'gain', 1, 0, bus);                           // pops go here too
    this.crackle = AUD_node(ctx, 'gain', 0, 0, this.fire);
    this.sources.push(AUD_loop(ctx, rig.crackle, 1.0, AUD_node(ctx, 'highpass', 650, 0.5, this.crackle)));
    this.roar = AUD_node(ctx, 'gain', 0, 0, this.fire);
    const flutter = AUD_node(ctx, 'gain', 0.7, 0, this.roar);
    this.sources.push(AUD_loop(ctx, rig.brown, 0.6, AUD_node(ctx, 'lowpass', 320, 0.6, flutter)));
    this.sources.push(AUD_osc(ctx, 'sine', 6.7, AUD_node(ctx, 'gain', 0.2, 0, flutter.gain)));
    this.sources.push(AUD_osc(ctx, 'sine', 2.3, AUD_node(ctx, 'gain', 0.1, 0, flutter.gain)));

    // ── drone: a barely audible open fifth (D–A) with slow beating
    this.drone = AUD_node(ctx, 'gain', 0, 0, bus);
    const droneBreath = AUD_node(ctx, 'gain', 0.75, 0, this.drone);
    const droneLP = AUD_node(ctx, 'lowpass', 300, 0.7, droneBreath);
    this.sources.push(
      AUD_osc(ctx, 'sine', 73.42, AUD_node(ctx, 'gain', 1, 0, droneLP)),
      AUD_osc(ctx, 'triangle', 73.64, AUD_node(ctx, 'gain', 0.6, 0, droneLP)),
      AUD_osc(ctx, 'sine', 109.9, AUD_node(ctx, 'gain', 0.55, 0, droneLP)),
      AUD_osc(ctx, 'sine', 147.1, AUD_node(ctx, 'gain', 0.3, 0, droneLP)),
      AUD_osc(ctx, 'sine', 0.047, AUD_node(ctx, 'gain', 0.25, 0, droneBreath.gain)));

    // fade the whole bed in
    const t = ctx.currentTime;
    bus.gain.setValueAtTime(0, t);
    bus.gain.linearRampToValueAtTime(1, t + 3.5);
  }

  // Steers all layers (inputs 0..1; bal −1..1 = sea to the left / right; gust ≈ 0..1.25). Called ~12×/s.
  apply(now, ocean, bal, wind, gust, fire, night) {
    const tc = 0.15;
    this.oceanL.gain.setTargetAtTime(0.6 * ocean * (1 - 0.7 * bal), now, tc);
    this.oceanR.gain.setTargetAtTime(0.6 * ocean * (1 + 0.7 * bal), now, tc);
    this.foam.gain.setTargetAtTime(0.15 * ocean * ocean, now, tc);
    this.rumble.gain.setTargetAtTime(0.28 * ocean, now, tc);

    const w = wind * (0.3 + 0.95 * gust);
    this.wind.gain.setTargetAtTime(1.1 * w, now, 0.3);
    const wf = 170 + 500 * w;
    this.windFL.frequency.setTargetAtTime(wf, now, 0.35);
    this.windFR.frequency.setTargetAtTime(wf * 1.13 + 25, now, 0.35);
    const wh = w > 0.42 ? w - 0.42 : 0;
    this.whistle.gain.setTargetAtTime(Math.min(0.5, 1.1 * wh * wh), now, 0.4);
    this.whistleF.frequency.setTargetAtTime(560 + 560 * w, now, 0.5);

    this.crackle.gain.setTargetAtTime(0.25 * fire, now, tc);
    this.roar.gain.setTargetAtTime(0.24 * fire * Math.sqrt(fire), now, tc);
    this.drone.gain.setTargetAtTime(0.009 * (0.55 + 0.45 * night), now, 1.2);
  }

  dispose() {
    for (let i = 0; i < this.sources.length; i++) { try { this.sources[i].stop(); } catch (err) { /* ignore */ } }
    this.sources.length = 0;
    try { this.bus.disconnect(); } catch (err) { /* ignore */ }
  }
}

function AUD_inSpring(springs, x, z) {
  if (!springs) return false;
  for (let i = 0; i < springs.length; i++) {
    const s = springs[i], sp = s && s.pos;
    if (!sp) continue;
    const dx = x - sp.x, dz = z - sp.z, r = (s.radius || 8) * 1.6 + 2;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// AudioEngine
// ─────────────────────────────────────────────────────────────────────────────────────────────
class AudioEngine {
  constructor() {
    this.muted = false;
    this.volume = 0.8;                // 0..1 (linear slider value)
    this.ctx = null;                  // AudioContext (after init())
    this.available = true;            // false once Web Audio turned out to be unusable

    this._rig = null;
    this._amb = null;
    this._voices = [];                // playing one-shots (≤ AUD_MAX_VOICES)
    this._dying = [];                 // stolen voices fading out
    this._last = Object.create(null); // name → context time of the last start (rate limit)
    this._bound = false;
    this._armed = false;              // init() was requested → the first gesture may create the context
    this._gesture = false;            // a user gesture has been seen (browsers without navigator.userActivation)
    this._resumeAt = 0;

    // ambience state (targets are sensed ~5×/s, values are smoothed every frame)
    this._clock = Math.random() * 100;
    this._senseT = 0;
    this._pushT = 0;
    this._popT = 0.5;
    this._nightT = 14;
    this._dayT = 30;
    this._ocean = 0; this._tOcean = 0;
    this._bal = 0; this._tBal = 0;
    this._wind = 0.2; this._tWind = 0.2;
    this._fire = 0; this._tFire = 0;
    this._night = 0; this._tNight = 0;
    this._biome = '';
    this._afloat = false;
    this._senseFailed = false;

    this._onGesture = (e) => {
      if (!this._gesture) {
        const ua = typeof navigator !== 'undefined' ? navigator.userActivation : null;
        if (ua ? (ua.isActive || ua.hasBeenActive) : !(e && e.type === 'keydown' && e.key === 'Escape')) this._gesture = true;
      }
      if (this.ctx) this._resume(false);
      else if (this._gesture && this._armed) this.init();
    };
    this._onVisibility = () => {
      const ctx = this.ctx;
      if (!ctx) return;
      if (document.hidden) {
        if (ctx.state === 'running') { try { const p = ctx.suspend(); if (p && p.catch) p.catch(AUD_noop); } catch (err) { /* ignore */ } }
      } else this._resume(true);
    };
  }

  // ── lifecycle ──────────────────────────────────────────────────────────────────────────────
  // Creates / resumes the AudioContext. Safe to call repeatedly; never throws. Returns true once a context exists.
  // Without a user gesture (e.g. the loop's init at page load) nothing is created — browsers would refuse to start
  // the context and log a warning. The engine is then "armed": the first real gesture (or the next init() call
  // inside one, i.e. the start click) creates the context.
  init() {
    if (!this.available) return false;
    try {
      if (!this.ctx) {
        const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
        if (!AC) { this.available = false; return false; }
        this._bind();
        this._armed = true;
        if (!this._activated()) return false;
        let ctx;
        try { ctx = new AC({ latencyHint: 'interactive' }); } catch (err) { ctx = new AC(); }
        this.ctx = ctx;
        this._rig = new AUD_Rig(ctx);
        this._rig.master.gain.value = this._masterGain();
        this._amb = new AUD_Ambience(this._rig);
      }
      this._resume(true);
      return true;
    } catch (err) {
      this.available = false;
      this._teardown();
      return false;
    }
  }

  _activated() {
    if (this._gesture) return true;
    const ua = typeof navigator !== 'undefined' ? navigator.userActivation : null;
    if (ua && (ua.isActive || ua.hasBeenActive)) this._gesture = true;
    return this._gesture;
  }

  // True while sound can actually be produced right now.
  get running() { return !!this._rig && this.ctx.state === 'running'; }

  // Number of one-shot voices currently playing.
  get activeVoices() { return this._voices.length; }

  _teardown() {
    const ctx = this.ctx;
    try { if (this._amb) this._amb.dispose(); } catch (err) { /* ignore */ }
    this._amb = null; this._rig = null; this.ctx = null;
    this._voices.length = 0; this._dying.length = 0;
    try { if (ctx && ctx.state !== 'closed') { const p = ctx.close(); if (p && p.catch) p.catch(AUD_noop); } } catch (err) { /* ignore */ }
  }

  // Page plumbing (no gameplay input is read): a gesture creates the context if init() came too early, or re-unlocks
  // one the browser suspended; a hidden tab stops the audio clock so nothing drones on (or piles up) in the background.
  _bind() {
    if (this._bound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this._bound = true;
    const o = { capture: true, passive: true };
    window.addEventListener('pointerdown', this._onGesture, o);
    window.addEventListener('mousedown', this._onGesture, o);
    window.addEventListener('keydown', this._onGesture, o);
    window.addEventListener('touchend', this._onGesture, o);
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  _resume(force) {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (!force && now < this._resumeAt) return;
    this._resumeAt = now + 400;
    try { const p = ctx.resume(); if (p && p.catch) p.catch(AUD_noop); } catch (err) { /* ignore */ }
  }

  // ── volume / mute (applied to the master gain) ─────────────────────────────────────────────
  _masterGain() {
    if (this.muted) return 0;
    const v = this.volume;
    return v <= 0 ? 0 : Math.pow(v, 1.6);            // perceptually even slider
  }

  _applyMaster() {
    const rig = this._rig;
    if (!rig) return;
    try {
      const now = rig.ctx.currentTime, g = rig.master.gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(this._masterGain(), now, 0.04);
    } catch (err) { /* ignore */ }
  }

  setMuted(b) {
    this.muted = !!b;
    this._applyMaster();
    return this.muted;
  }

  toggleMute() { return this.setMuted(!this.muted); }

  setVolume(v) {
    v = +v;
    if (v !== v) return this.volume;
    this.volume = v < 0 ? 0 : (v > 1 ? 1 : v);
    this._applyMaster();
    return this.volume;
  }

  // ── one-shots ──────────────────────────────────────────────────────────────────────────────
  // play(name, { volume = 1, pitch = 1, pos = null }) → true if a voice was started.
  play(name, opts) {
    const rig = this._rig;
    if (!rig || this.muted || !(this.volume > 0.001)) return false;
    const ctx = rig.ctx;
    if (ctx.state !== 'running') return false;
    const def = Object.prototype.hasOwnProperty.call(AUD_DEFS, name) ? AUD_DEFS[name] : null;
    if (!def || def.broken) return false;

    let volume = 1, pitch = 1, pos = null;
    if (opts) {
      if (opts.volume !== undefined && opts.volume !== null) volume = +opts.volume;
      if (opts.pitch !== undefined && opts.pitch !== null) pitch = +opts.pitch;
      if (opts.pos) pos = opts.pos;
    }
    if (volume !== volume) volume = 1;
    if (!(pitch > 0)) pitch = 1;
    if (volume > 2) volume = 2;
    if (!(volume > 0.001)) return false;

    const now = ctx.currentTime;
    const last = this._last[name];
    if (last !== undefined && now - last < def.gap && now >= last) return false;

    // distance attenuation / stereo placement relative to the player (ears) and the camera (facing)
    let pan = 0, dn = 0, att = 1;
    if (pos) {
      const pl = G.player, lp = pl && pl.pos;
      if (lp) {
        const dx = pos.x - lp.x, dy = pos.y - lp.y, dz = pos.z - lp.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d === d) {
          const range = AUD_RANGE * def.range;
          if (d >= range) return false;
          dn = d / range;
          att = Math.pow(1 - dn, 1.5) / (1 + d / (18 * def.range));
          const cam = G.camera;
          if (d > 0.5 && cam && cam.matrixWorld) {
            const e = cam.matrixWorld.elements;
            pan = (dx * e[0] + dz * e[2]) / d * 0.8 * (d < 4 ? d / 4 : 1);
            if (pan !== pan) pan = 0;
          }
        }
      }
    }
    const gain = volume * def.vol * (1 + (Math.random() * 2 - 1) * def.vv) * att;
    if (gain < 0.003) return false;
    pitch *= 1 + (Math.random() * 2 - 1) * def.pv;
    return this._start(name, def, now, gain, pitch, pan, dn);
  }

  _start(name, def, now, gain, pitch, pan, dn) {
    const rig = this._rig;
    this._sweep(now);
    if (this._voices.length >= AUD_MAX_VOICES && !this._steal(def.prio, now)) return false;
    if (pitch < 0.4) pitch = 0.4; else if (pitch > 2.5) pitch = 2.5;
    this._last[name] = now;
    try {
      this._voices.push(AUD_spawn(rig, name, def, now + 0.005, gain, pitch, pan, dn));
      return true;
    } catch (err) {
      def.broken = true;                                // never retry a sound that cannot be built
      console.error('[Audio] sound "' + name + '" failed:', err);
      return false;
    }
  }

  // Releases finished voices.
  _sweep(now) {
    const vs = this._voices;
    for (let i = vs.length - 1; i >= 0; i--) {
      if (vs[i].end <= now) {
        vs[i].dispose();
        vs[i] = vs[vs.length - 1];
        vs.pop();
      }
    }
    const dy = this._dying;
    for (let i = dy.length - 1; i >= 0; i--) {
      if (dy[i].end <= now) {
        dy[i].dispose();
        dy[i] = dy[dy.length - 1];
        dy.pop();
      }
    }
  }

  // Frees one slot for a sound of priority `prio`: fades the least important voice (ties: the one closest to its
  // end). Returns false if everything playing is more important.
  _steal(prio, now) {
    const vs = this._voices;
    let k = -1;
    for (let i = 0; i < vs.length; i++) {
      if (k < 0 || vs[i].prio < vs[k].prio || (vs[i].prio === vs[k].prio && vs[i].end < vs[k].end)) k = i;
    }
    if (k < 0 || vs[k].prio > prio || this._dying.length >= 8) return false;
    const v = vs[k];
    vs[k] = vs[vs.length - 1];
    vs.pop();
    v.kill(now);
    this._dying.push(v);
    return true;
  }

  // Fades out every one-shot (the ambience keeps running).
  stopAll() {
    const rig = this._rig;
    if (!rig) return;
    const now = rig.ctx.currentTime, vs = this._voices;
    for (let i = 0; i < vs.length; i++) { vs[i].kill(now); this._dying.push(vs[i]); }
    vs.length = 0;
  }

  // Internal: distant wildlife call somewhere around the listener.
  _call(name, volume, pitch) {
    const rig = this._rig, def = AUD_DEFS[name];
    if (!rig || !def || def.broken || this.muted) return false;
    const now = rig.ctx.currentTime;
    return this._start(name, def, now, volume * def.vol, pitch * (1 + (Math.random() * 2 - 1) * def.pv),
      Math.random() * 1.5 - 0.75, 0.5 + Math.random() * 0.3);
  }

  // ── ambience ───────────────────────────────────────────────────────────────────────────────
  update(dt) {
    const rig = this._rig, amb = this._amb;
    if (!rig || !amb || !(dt > 0)) return;
    if (dt > 0.25) dt = 0.25;
    const ctx = rig.ctx;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (this._voices.length || this._dying.length) this._sweep(now);

    this._clock += dt;
    this._senseT -= dt;
    if (this._senseT <= 0) {
      this._senseT = 0.2;
      if (!this._senseFailed) {
        try { this._sense(); }
        catch (err) { this._senseFailed = true; console.error('[Audio] ambience probing failed:', err); }
      }
    }
    this._ocean = damp(this._ocean, this._tOcean, 1.5, dt);
    this._bal = damp(this._bal, this._tBal, 2.5, dt);
    this._wind = damp(this._wind, this._tWind, 0.6, dt);
    this._fire = damp(this._fire, this._tFire, 2.2, dt);
    this._night = damp(this._night, this._tNight, 0.8, dt);

    this._pushT -= dt;
    if (this._pushT <= 0) {
      this._pushT = 0.08;
      const c = this._clock;
      // gusts: slow swell + quicker flurries (value noise → never periodic)
      let gust = 0.5 + 1.7 * (valueNoise2(c * 0.085, 7.3, 911) - 0.5) + 0.7 * (valueNoise2(c * 0.33, 2.1, 912) - 0.5);
      gust = gust < 0 ? 0 : (gust > 1.25 ? 1.25 : gust);
      amb.apply(now, this._ocean, this._bal, this._wind, gust, this._fire, this._night);
    }

    // live ember pops on top of the crackle bed
    if (this._fire > 0.04) {
      this._popT -= dt;
      if (this._popT <= 0) {
        this._popT = (0.2 + Math.random() * 1.0) / (0.35 + this._fire);
        if (!this.muted) AUD_pop(rig, amb.fire, now + 0.01, (0.25 + Math.random() * 0.75) * 0.3 * this._fire);
      }
    }

    // sparse wildlife
    if (G.state.started) this._wildlife(dt);
  }

  // Reads the game state into ambience targets (≈ 5×/s; 40 height samples, no allocations).
  _sense() {
    const p = G.player, w = G.world;
    const pos = p && p.pos;
    if (!pos) return;
    const x = pos.x, y = pos.y, z = pos.z;
    if (!(x === x && y === y && z === z)) return;

    // coast proximity: the nearest ring that finds sea counts most; the mean direction of the sea samples
    // (relative to the camera) steers the left / right balance of the surf
    let coast = 0, wx = 0, wz = 0, wsum = 0;
    if (w && typeof w.getHeight === 'function') {
      const springs = w.springs, limit = WATER_LEVEL - 0.3;
      for (let k = 0; k < AUD_RINGS.length; k++) {
        const r = AUD_RINGS[k];
        let hits = 0;
        for (let d = 0; d < 8; d++) {
          const j = (d * 2 + (k & 1)) * 2, dx = AUD_DIRS[j], dz = AUD_DIRS[j + 1];
          const sx = x + dx * r, sz = z + dz * r;
          if (w.getHeight(sx, sz) < limit && !AUD_inSpring(springs, sx, sz)) { hits++; wx += dx / r; wz += dz / r; wsum += 1 / r; }
        }
        if (hits) {
          const c = (1 - r / 100) * (0.6 + 0.4 * (hits >= 3 ? 1 : hits / 3));
          if (c > coast) coast = c;
        }
      }
    } else {
      const d = Math.sqrt(x * x + z * z);
      coast = smoothstep(WORLD_RADIUS - 110, WORLD_RADIUS - 15, d);
      if (d > 1) { wx = x / d; wz = z / d; wsum = 1; }
    }
    coast *= 1 - 0.6 * smoothstep(12, 50, y);
    const afloat = !!(p.boat || p.swimming);
    if (p.boat) coast = 1;
    else if (p.swimming && coast < 0.9) coast = 0.9;
    this._afloat = afloat;
    this._tOcean = coast;

    let bal = 0;
    const cam = G.camera;
    if (!p.boat && wsum > 0 && cam && cam.matrixWorld) {
      const e = cam.matrixWorld.elements;
      bal = (wx * e[0] + wz * e[2]) / wsum;          // 0 when surrounded by water, ±1 when it lies to one side
      if (bal !== bal) bal = 0;
      bal = bal < -1 ? -1 : (bal > 1 ? 1 : bal);
    }
    this._tBal = bal;

    // wind: tundra / mountains, altitude and night make it howl; forest shelters a little
    const biome = w && typeof w.getBiome === 'function' ? w.getBiome(x, z) : '';
    let night = w && typeof w.nightFactor === 'function' ? w.nightFactor() : 0;
    night = night === night ? (night < 0 ? 0 : (night > 1 ? 1 : night)) : 0;
    this._biome = biome;
    this._tNight = night;
    const cold = biome === 'tundra' || biome === 'mountain' ? 1 : 0;
    let wind = 0.2 + 0.3 * cold + 0.3 * smoothstep(10, 55, y) + 0.2 * night + 0.1 * coast;
    if (biome === 'forest') wind *= 0.8;
    this._tWind = wind > 1 ? 1 : wind;

    // fire: nearest lit fire of the building system; a burning hand torch crackles quietly too
    let fire = 0;
    const b = G.building;
    if (b && typeof b.nearestFireDistance === 'function') {
      const fd = b.nearestFireDistance(pos);
      if (fd === fd && fd < 24) { const k = 1 - (fd < 1.5 ? 0 : fd - 1.5) / 22.5; fire = k * k; }
    }
    const torch = p.torchLight;
    if (torch && torch.intensity > 0.05 && fire < 0.2) fire = 0.2;
    this._tFire = fire;
  }

  // Distant howls and owls at night, ravens / gulls by day — rare, quiet, far away.
  _wildlife(dt) {
    const night = this._night, biome = this._biome;
    if (night > 0.6) {
      this._nightT -= dt;
      if (this._nightT <= 0) {
        this._nightT = 26 + Math.random() * 50;
        const woods = biome === 'forest' || biome === 'meadow';
        if (this._afloat || biome === 'ocean') { /* silence on the water */ }
        else if (woods && Math.random() < 0.55) this._call('owl', 0.3 + Math.random() * 0.2, 0.9 + Math.random() * 0.25);
        else this._call('farHowl', 0.3 + Math.random() * 0.25, 0.85 + Math.random() * 0.3);
      }
    } else if (this._nightT < 12) {
      this._nightT = 12 + Math.random() * 20;            // the first call comes a while after dusk
    }
    if (night < 0.25) {
      this._dayT -= dt;
      if (this._dayT <= 0) {
        this._dayT = 50 + Math.random() * 90;
        if (this._ocean > 0.4) this._call('gull', 0.3 + Math.random() * 0.2, 0.9 + Math.random() * 0.25);
        else if (biome && biome !== 'ocean') this._call('raven', 0.3 + Math.random() * 0.2, 0.85 + Math.random() * 0.3);
      }
    }
  }

  // ── offline rendering (tests / tooling): one sound through the full chain → Promise<AudioBuffer | null> ─────
  renderOffline(name, opts) {
    const def = Object.prototype.hasOwnProperty.call(AUD_DEFS, name) ? AUD_DEFS[name] : null;
    const OAC = typeof window !== 'undefined' ? (window.OfflineAudioContext || window.webkitOfflineAudioContext) : null;
    if (!def || !OAC) return Promise.resolve(null);
    try {
      const o = opts || {};
      const sr = o.sampleRate > 0 ? o.sampleRate : 44100;
      const pitch = o.pitch > 0 ? Math.min(2.5, Math.max(0.4, o.pitch)) : 1;
      const volume = o.volume >= 0 ? o.volume : 1;
      let seconds = o.seconds;
      if (!(seconds > 0)) {
        // dry run in a throw-away context to learn the length of the sound
        const probe = AUD_spawn(new AUD_Rig(new OAC(2, 64, sr)), name, def, 0.02, 1, pitch, 0, 0);
        seconds = probe.end + (def.rev > 0 ? 1.6 : 0.15);
        probe.dispose();
      }
      const ctx = new OAC(2, Math.ceil(sr * seconds), sr);
      const rig = new AUD_Rig(ctx);
      rig.master.gain.value = 1;
      AUD_spawn(rig, name, def, 0.02, volume * def.vol, pitch, o.pan || 0, o.distance > 0 ? Math.min(0.99, o.distance) : 0);
      return ctx.startRendering();
    } catch (err) {
      return Promise.reject(err);
    }
  }

  // ── persistence ────────────────────────────────────────────────────────────────────────────
  serialize() { return { muted: this.muted, volume: this.volume }; }

  deserialize(d) {
    if (!d || typeof d !== 'object') return;
    if (d.muted !== undefined) this.muted = !!d.muted;
    const v = +d.volume;
    if (d.volume !== undefined && d.volume !== null && v === v) this.volume = v < 0 ? 0 : (v > 1 ? 1 : v);
    this._applyMaster();
  }
}
