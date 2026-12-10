// VALKRYM — 99-loop.js
// SaveSystem (localStorage persistence + autosave), GameLoop (renderer / scene / camera, system init, the frame loop),
// the G.debug test helpers and the bootstrap that constructs every system and starts the game.
// TAG for private top-level helpers: LOOP_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// constants
// ─────────────────────────────────────────────────────────────────────────────────────────────
const LOOP_MAX_DT = 0.05;                 // every update(dt) gets at most this (contract §0.7)
const LOOP_MAX_SUBSTEPS = 4;              // simulation steps per rendered frame when the frame rate is low
const LOOP_AUTOSAVE_S = 60;               // autosave interval (seconds of running game)
const LOOP_MAX_PIXEL_RATIO = 1.75;
const LOOP_EXPOSURE = 0.96;               // ACES exposure: a touch under 1 → heavy, overcast Nordic light
const LOOP_FOV = 62, LOOP_NEAR = 0.25, LOOP_FAR = 950;

// init order (contract §3) with the line shown on the start screen while the system is being built
const LOOP_INIT_STEPS = [
  ['world', 'Die Nornen heben die Insel aus dem Nebel …'],
  ['craft', 'Die Runen des Handwerks werden geritzt …'],
  ['player', 'Ein Wikinger erwacht am Strand …'],
  ['creatures', 'Wölfe, Bären und Mammuts ziehen ins Land …'],
  ['boats', 'Die Karven werden kalfatert …'],
  ['combat', 'Klingen und Pfeilspitzen werden geschärft …'],
  ['building', 'Balken und Planken werden behauen …'],
  ['minimap', 'Die Karte wird auf Pergament gezeichnet …'],
  ['ui', 'Das Langhaus wird eingerichtet …'],
  ['audio', 'Die Hörner werden gestimmt …']
];
const LOOP_INIT_LABEL = {
  renderer: 'Grafik', scene: 'Szene', world: 'Welt', craft: 'Handwerk', player: 'Spieler', creatures: 'Kreaturen', boats: 'Boote',
  combat: 'Kampf', building: 'Bauen', minimap: 'Karte', ui: 'Oberfläche', audio: 'Ton', loop: 'Spielschleife', systems: 'Systeme'
};

// frame order (contract §3); crafting is pure logic and has no update()
const LOOP_FRAME_ORDER = ['player', 'creatures', 'boats', 'combat', 'building', 'world', 'audio', 'ui', 'minimap'];

// save sections; 'inv' is the player inventory G.inv, everything else is G[key]
const LOOP_SAVE_KEYS = ['player', 'inv', 'craft', 'world', 'creatures', 'building', 'boats', 'audio'];
// Restore order: settings and world first, then the character sheet and bag, then everything the player stands on or
// sits in (floors, hulls), then the player himself and finally the animals (the wild repopulates around his new position).
const LOOP_LOAD_ORDER = ['audio', 'world', 'craft', 'inv', 'building', 'boats', 'player', 'creatures'];

const LOOP_SILENT = { silent: true };

// ─────────────────────────────────────────────────────────────────────────────────────────────
// small helpers
// ─────────────────────────────────────────────────────────────────────────────────────────────
function LOOP_now() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

function LOOP_num(v, def) {
  return typeof v === 'number' && v === v && v !== Infinity && v !== -Infinity ? v : def;
}

function LOOP_notify(text, kind) {
  const ui = G.ui;
  if (!ui || typeof ui.notify !== 'function') return;
  try { ui.notify(text, kind || 'info'); }
  catch (err) { console.error('[Loop] notify failed:', err); }
}

function LOOP_sound(name, volume) {
  const a = G.audio;
  if (!a || typeof a.play !== 'function') return;
  try { a.play(name, { volume: volume === undefined ? 1 : volume }); }
  catch (err) { /* sound is never essential */ }
}

// Line under the start buttons (also the place where a failed start is explained).
function LOOP_status(text, isError) {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('start-status');
  if (!el) return;
  el.textContent = text;
  if (isError) {
    el.style.color = '#ff8f6b';
    el.style.fontStyle = 'normal';
    el.style.animation = 'none';
    el.style.maxWidth = '46em';
  }
}

// Resolves after the browser had a chance to paint (so the status line really changes between the heavy init steps),
// at the latest after maxMs. Never hangs in a hidden tab, where requestAnimationFrame does not fire.
function LOOP_nextPaint(maxMs = 70) {
  return new Promise((resolve) => {
    let done = false;
    const fin = () => { if (!done) { done = true; resolve(); } };
    const visible = typeof document !== 'undefined' && !document.hidden;
    if (visible && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(fin, 0));
    setTimeout(fin, visible ? maxMs : Math.min(maxMs, 40));
  });
}

function LOOP_storage() {
  try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; }
  catch (err) { return null; }
}

function LOOP_system(key) { return key === 'inv' ? G.inv : G[key]; }

function LOOP_errText(err) {
  if (!err) return 'unbekannter Fehler';
  const m = err.message !== undefined ? String(err.message) : String(err);
  return m.length > 180 ? m.slice(0, 177) + '…' : m;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// SaveSystem
// ─────────────────────────────────────────────────────────────────────────────────────────────
class SaveSystem {
  constructor() {
    this.interval = LOOP_AUTOSAVE_S;      // autosave period (s)
    this.playTime = 0;                    // seconds played in this saga (carried through saves)
    this.lastSaveAt = 0;                  // Date.now() of the last successful save of this session
    this.lastError = null;
    this.persistent = true;               // false once the browser storage refused a write
    this.loading = false;                 // true while deserialize() calls are running
    this._timer = 0;
    this._mem = null;                     // last written JSON (session fallback when localStorage is unavailable)
    this._told = false;                   // "autosave is on" was announced
    this._warned = false;
    this._unloadTimer = 0;                // pending "the player stayed after the leave-page dialog" check
    this._bound = false;
  }

  // Page plumbing (called by GameLoop.init): save when the page goes away, ask before an accidental Ctrl+W.
  init() {
    if (this._bound || typeof window === 'undefined') return;
    this._bound = true;
    window.addEventListener('beforeunload', (e) => {
      // "Neue Saga" sets started = false before it reloads: no save, no question then.
      if (!G.state.started) return;
      this.save(LOOP_SILENT);
      e.preventDefault();
      e.returnValue = '';
      // If the player stays (typically an accidental Ctrl+W: dodge + forward), this runs once the browser's dialog is
      // gone: the keys that were held never got their keyup (Ctrl would stay "down"), and the fight went on behind
      // the dialog → release everything and wait in the pause menu.
      if (!this._unloadTimer) {
        this._unloadTimer = setTimeout(() => {
          this._unloadTimer = 0;
          if (!G.state.started) return;
          if (G.input) G.input.reset();
          if (G.ui && typeof G.ui.openPause === 'function' && !G.state.paused) {
            try { G.ui.openPause(); } catch (err) { console.error('[Save] openPause failed:', err); }
          }
        }, 0);
      }
      return '';
    });
    window.addEventListener('pagehide', () => {
      if (G.state.started && Date.now() - this.lastSaveAt > 1500) this.save(LOOP_SILENT);
    });
  }

  _readRaw() {
    let raw = null;
    try { const ls = LOOP_storage(); if (ls) raw = ls.getItem(SAVE_KEY); }
    catch (err) { raw = null; }
    if (typeof raw !== 'string' || raw.length < 2) raw = this._mem;
    return typeof raw === 'string' && raw.length >= 2 ? raw : null;
  }

  _read() {
    const raw = this._readRaw();
    if (!raw) return null;
    let data = null;
    try { data = JSON.parse(raw); }
    catch (err) { this.lastError = err; return null; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    // a save has to carry at least one of the big sections, otherwise it is something else stored under our key
    if (data.player === undefined && data.inv === undefined && data.craft === undefined && data.world === undefined) return null;
    return data;
  }

  hasSave() { return this._read() !== null; }

  // Short summary of the stored saga (for menus): { t, play, level, day } or null.
  info() {
    const d = this._read();
    if (!d) return null;
    return {
      t: LOOP_num(d.t, 0),
      play: LOOP_num(d.play, 0),
      level: d.craft && typeof d.craft === 'object' ? LOOP_num(d.craft.level, 1) : 1,
      day: d.world && typeof d.world === 'object' ? LOOP_num(d.world.day, 1) : 1
    };
  }

  // Sound settings live in the save; apply them at boot so the title screen already respects "mute".
  applySettings() {
    const d = this._read(), a = G.audio;
    if (!d || !a || typeof a.deserialize !== 'function') return false;
    try { a.deserialize(d.audio); return true; }
    catch (err) { console.error('[Save] could not apply the sound settings:', err); return false; }
  }

  // Collects every system's state and writes it. opts.silent suppresses the "Spiel gespeichert" line.
  save(opts) {
    const silent = !!(opts && opts.silent);
    const st = G.state;
    // Nothing to save before the saga runs — and a fresh title-screen state must never overwrite an existing save.
    if (!st.ready || !st.started || this.loading) return false;
    let json = null, key = '';
    try {
      const data = { v: 1, t: Date.now(), play: Math.round(this.playTime) };
      for (let i = 0; i < LOOP_SAVE_KEYS.length; i++) {
        key = LOOP_SAVE_KEYS[i];
        const sys = LOOP_system(key);
        data[key] = sys && typeof sys.serialize === 'function' ? sys.serialize() : null;
      }
      key = 'JSON';
      json = JSON.stringify(data);
    } catch (err) {
      this.lastError = err;
      console.error('[Save] could not collect the game state (' + key + '):', err);
      if (!silent) LOOP_notify('Speichern fehlgeschlagen', 'warn');
      return false;
    }
    this._mem = json;
    this._timer = 0;
    let ok = false;
    try {
      const ls = LOOP_storage();
      if (ls) { ls.setItem(SAVE_KEY, json); ok = true; }
    } catch (err) {
      this.lastError = err;                       // quota exceeded / storage disabled / private mode
    }
    if (ok) {
      this.persistent = true;
      this.lastSaveAt = Date.now();
      if (!silent) LOOP_notify('Spiel gespeichert', 'info');
    } else {
      if (!silent || !this._warned) {
        LOOP_notify('Speichern fehlgeschlagen – der Browser-Speicher ist nicht verfügbar', 'warn');
      }
      this._warned = true;
      this.persistent = false;
    }
    return ok;
  }

  // Applies the stored saga to every system, then emits 'loaded'. Returns false if there is nothing (valid) to load.
  load(opts) {
    const silent = !!(opts && opts.silent);
    if (!G.state.ready || this.loading) return false;
    const data = this._read();
    if (!data) return false;
    this.loading = true;
    let failed = 0;
    for (let i = 0; i < LOOP_LOAD_ORDER.length; i++) {
      const key = LOOP_LOAD_ORDER[i];
      const sys = LOOP_system(key);
      if (!sys || typeof sys.deserialize !== 'function') continue;
      try { sys.deserialize(data[key]); }
      catch (err) {
        failed++;
        this.lastError = err;
        console.error('[Save] restoring "' + key + '" failed:', err);
      }
    }
    this.loading = false;
    this.playTime = Math.max(0, LOOP_num(data.play, 0));
    this._timer = 0;
    if (G.input && typeof G.input.reset === 'function' && G.state.started) G.input.reset();
    G.events.emit('loaded', data);
    if (!silent) LOOP_notify(failed ? 'Spielstand geladen (teilweise beschädigt)' : 'Spielstand geladen', failed ? 'warn' : 'info');
    return true;
  }

  clear() {
    this._mem = null;
    this._timer = 0;
    try { const ls = LOOP_storage(); if (ls) ls.removeItem(SAVE_KEY); }
    catch (err) { this.lastError = err; return false; }
    return true;
  }

  // Autosave clock; fed with real frame time by the loop (not by debug.advance → tests do not spam the storage).
  tick(dt) {
    const st = G.state;
    if (!st.started || st.paused) return;
    const p = G.player;
    if (p && p.dead) return;
    this._timer += dt;
    if (this._timer >= this.interval) {
      this._timer = 0;
      this.autosave();
    }
  }

  autosave() {
    const ok = this.save(LOOP_SILENT);
    if (ok && !this._told) {
      this._told = true;
      LOOP_notify('Dein Fortschritt wird automatisch gespeichert', 'info');
    }
    return ok;
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// GameLoop
// ─────────────────────────────────────────────────────────────────────────────────────────────
class GameLoop {
  constructor() {
    this.frameCount = 0;                  // rendered frames
    this.stepCount = 0;                   // simulation steps (frames + debug steps)
    this.fps = 60;                        // smoothed
    this.time = 0;                        // simulated seconds since page load
    this.running = false;                 // rAF loop active
    this.ready = false;
    this.initError = null;
    this.initMs = 0;
    this.warmMs = 0;                      // cost of one warmed-up frame at init (ms)
    this.errors = [];                     // [{ system, message, count }] — one entry per failing system
    this.exposure = LOOP_EXPOSURE;
    this.pixelRatio = 1;

    this._systems = [];                   // [{ name, sys }] in frame order
    this._uiEntry = null;
    this._failed = {};
    this._initing = false;
    this._warming = false;
    this._last = 0;
    this._raf = 0;
    this._tick = (now) => this.frame(now);
    this._hidden = false;
    this._contextLost = false;
    this._resizePending = false;
    this._w = 0; this._h = 0;
    this._drew = false;                   // the previous tick rendered
    this._drawLag = 0;                    // smoothed seconds a rendered frame costs
    this._titleSkip = 0;

    // adaptive resolution (only matters on HiDPI screens)
    this._prMax = 1; this._prMin = 1; this._qDrop = 0;
    this._qT = 0; this._qBad = 0; this._qGood = 0; this._qRaises = 0;

    // first-steps hints (timeline in seconds of running game since start)
    this._hints = null; this._hintI = 0; this._hintT = 0;

    // optional stats overlay (G.debug.showStats)
    this._statsEl = null; this._statsT = 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // init
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // Creates renderer / scene / camera, then initialises every system in contract order. Asynchronous only to let the
  // start screen repaint its status line between the heavy steps. Resolves to true when the game is ready.
  async init() {
    if (this.ready) return true;
    if (this._initing) return false;
    this._initing = true;
    const t0 = LOOP_now();
    let stage = 'renderer';
    try {
      this._createRenderer();
      stage = 'scene';
      this._createScene();
      this._bindWindow();
      if (G.save && typeof G.save.init === 'function') G.save.init();

      for (let i = 0; i < LOOP_INIT_STEPS.length; i++) {
        stage = LOOP_INIT_STEPS[i][0];
        LOOP_status(LOOP_INIT_STEPS[i][1]);
        await LOOP_nextPaint();
        const sys = G[stage];
        if (!sys) throw new Error('System "' + stage + '" wurde nicht erzeugt');
        if (typeof sys.init === 'function') sys.init();
      }

      stage = 'loop';
      this._systems.length = 0;
      for (let i = 0; i < LOOP_FRAME_ORDER.length; i++) {
        const name = LOOP_FRAME_ORDER[i], sys = G[name];
        if (!sys || typeof sys.update !== 'function') continue;
        const entry = { name, sys };
        this._systems.push(entry);
        if (name === 'ui') this._uiEntry = entry;
      }
      this._installDebug();
      if (G.save && typeof G.save.applySettings === 'function') G.save.applySettings();

      // Warm-up behind the start screen: one full step and a few rendered frames whose presentation is awaited. The
      // first ones compile the shaders and upload every texture, so "ready" really means ready and the title does
      // not start with a hitch; the last one measures what a frame costs on this machine (it seeds the slow-machine
      // guard of the title screen, see frame()).
      LOOP_status('Die ersten Sonnenstrahlen brechen durch …');
      await LOOP_nextPaint();
      this._applySize();
      this._warming = true;                                // lets step() run although the game is not "ready" yet
      this.step(1 / 60);
      let cost = 0;
      for (let i = 0; i < 3; i++) {
        const w0 = LOOP_now();
        this._render();
        await LOOP_nextPaint(3000);
        cost = LOOP_now() - w0;
        if (i > 0 && cost < 50) break;                     // a fast machine needs no third frame
      }
      this.warmMs = Math.round(cost);
      this._drawLag = Math.min(1, cost / 1000);
      this._warming = false;
      G.state.ready = true;
      this.ready = true;
      this._last = LOOP_now();

      this.initMs = Math.round(LOOP_now() - t0);
      stage = 'ui';
      G.ui.setReady();
      this._initing = false;
      return true;
    } catch (err) {
      this._initing = false;
      this._warming = false;
      this.ready = false;
      G.state.ready = false;
      this.initError = err;
      console.error('[Loop] init failed at stage "' + stage + '":', err);
      LOOP_status('Der Start ist fehlgeschlagen (' + (LOOP_INIT_LABEL[stage] || stage) + '): ' + LOOP_errText(err) +
        ' – Details stehen in der Browser-Konsole (F12). Bitte lade die Seite neu.', true);
      return false;
    }
  }

  _createRenderer() {
    const host = document.getElementById('game') || document.body;
    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false });
    } catch (err) {
      throw new Error('WebGL ist nicht verfügbar – bitte einen aktuellen Browser mit aktivierter Hardware-Beschleunigung verwenden');
    }
    const dpr = LOOP_num(window.devicePixelRatio, 1) || 1;
    this._prMax = Math.min(dpr, LOOP_MAX_PIXEL_RATIO);
    this._prMin = Math.min(1, this._prMax);
    this.pixelRatio = this._prMax;
    this._w = Math.max(1, window.innerWidth || host.clientWidth || 1280);
    this._h = Math.max(1, window.innerHeight || host.clientHeight || 720);
    renderer.setPixelRatio(this.pixelRatio);
    renderer.setSize(this._w, this._h, false);            // layout size comes from ui.css (#game canvas: 100 %)
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = this.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x05070a, 1);

    const canvas = renderer.domElement;
    canvas.setAttribute('aria-label', 'VALKRYM');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this._contextLost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this._contextLost = false; this._last = LOOP_now(); });
    host.appendChild(canvas);
    G.renderer = renderer;
  }

  _createScene() {
    const scene = new THREE.Scene();
    scene.name = 'valkrym';
    const camera = new THREE.PerspectiveCamera(LOOP_FOV, this._w / this._h, LOOP_NEAR, LOOP_FAR);
    camera.name = 'camera';
    camera.position.set(0, 60, WORLD_RADIUS + 60);        // placeholder view from the south until the player takes over
    camera.lookAt(0, 10, 0);
    scene.add(camera);
    G.scene = scene;
    G.camera = camera;
  }

  _bindWindow() {
    window.addEventListener('resize', () => { this._resizePending = true; });
    window.addEventListener('orientationchange', () => { this._resizePending = true; });
    document.addEventListener('visibilitychange', () => {
      this._hidden = !!document.hidden;
      if (this._hidden) {
        // the tab went to the background: nothing is simulated there; keep the progress safe
        const s = G.save;
        if (s && G.state.started && Date.now() - s.lastSaveAt > 15000) s.save(LOOP_SILENT);
      } else {
        this._last = LOOP_now();                          // no dt accumulated while hidden
        this._resizePending = true;
      }
    });
    this._hidden = !!document.hidden;
  }

  _applySize() {
    this._resizePending = false;
    const r = G.renderer, cam = G.camera;
    if (!r || !cam) return;
    const host = r.domElement.parentNode;
    const w = Math.max(1, Math.floor(window.innerWidth || (host && host.clientWidth) || this._w || 1280));
    const h = Math.max(1, Math.floor(window.innerHeight || (host && host.clientHeight) || this._h || 720));
    const dpr = LOOP_num(window.devicePixelRatio, 1) || 1;
    this._prMax = Math.min(dpr, LOOP_MAX_PIXEL_RATIO);
    this._prMin = Math.min(1, this._prMax);
    const pr = clamp(this._prMax - this._qDrop, this._prMin, this._prMax);
    const sizeChanged = w !== this._w || h !== this._h;
    if (pr !== this.pixelRatio) {
      this.pixelRatio = pr;
      r.setPixelRatio(pr);                                 // (re-applies the size itself)
    }
    if (sizeChanged || r.domElement.width !== Math.floor(w * pr) || r.domElement.height !== Math.floor(h * pr)) {
      this._w = w; this._h = h;
      r.setSize(w, h, false);
    }
    const aspect = w / h;
    if (cam.aspect !== aspect) {
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
  }

  // Drops the render resolution step by step (never below 1 device pixel per CSS pixel) when a HiDPI screen cannot hold
  // ~27 fps, and creeps back up when there is headroom. A display capped at 30 fps is left alone.
  _adaptQuality(raw) {
    if (this._prMax - this._prMin < 0.05) return;
    const st = G.state;
    if (!st.started || st.paused) return;
    this._qT += raw;
    if (this._qT < 2) return;
    this._qT = 0;
    const fps = this.fps;
    if (fps < 27) {
      this._qGood = 0;
      if (++this._qBad >= 2 && this._prMax - this._qDrop > this._prMin + 0.01) {
        this._qBad = 0;
        this._qDrop = Math.min(this._prMax - this._prMin, this._qDrop + 0.25);
        this._resizePending = true;
      }
    } else if (fps > 56) {
      this._qBad = 0;
      // each raise needs a longer calm stretch than the one before (10 s, 20 s, 40 s …) → no oscillation
      if (++this._qGood >= 5 * (1 << Math.min(4, this._qRaises)) && this._qDrop > 0) {
        this._qGood = 0;
        this._qRaises++;
        this._qDrop = Math.max(0, this._qDrop - 0.25);
        this._resizePending = true;
      }
    } else {
      this._qBad = 0; this._qGood = 0;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // start (button on the start screen → UIManager → here; runs inside the click gesture)
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  start(opts) {
    const st = G.state;
    if (!st.ready || st.started) return false;
    const wantLoad = !!(opts && opts.load);

    // sound: must happen inside the user gesture
    try { if (G.audio && typeof G.audio.init === 'function') G.audio.init(); }
    catch (err) { console.error('[Loop] audio init failed:', err); }

    let loaded = false;
    if (wantLoad) {
      try { loaded = !!G.save.load(LOOP_SILENT); }
      catch (err) { console.error('[Loop] loading the saga failed:', err); loaded = false; }
    }
    if (!loaded && G.save) G.save.playTime = 0;

    st.paused = false;
    st.menuOpen = false;
    st.started = true;
    if (G.input && typeof G.input.reset === 'function') G.input.reset();
    G.ui.hideStartScreen();
    G.input.requestLock();
    this._last = LOOP_now();
    this._queueWelcome(loaded, wantLoad && !loaded);
    return true;
  }

  // First-steps hints: a short, staggered timeline instead of a wall of text. Entries whose `skip()` is true are dropped.
  _queueWelcome(loaded, loadFailed) {
    const h = [];
    if (loaded) {
      const w = G.world;
      let when = '';
      try { when = w && typeof w.timeString === 'function' ? ' · ' + w.timeString() : ''; } catch (err) { when = ''; }
      h.push({ t: 0.5, sound: 'horn', volume: 0.5 });
      h.push({ t: 1.0, text: 'Willkommen zurück, Wikinger' + when, kind: 'level' });
      h.push({ t: 6.5, text: '[Tab] Inventar & Handwerk · [B] Bauen · [Esc] Pause & Speichern', kind: 'info' });
    } else {
      if (loadFailed) h.push({ t: 0.3, text: 'Kein Spielstand gefunden – eine neue Saga beginnt', kind: 'warn' });
      h.push({ t: 0.6, sound: 'horn', volume: 0.6 });
      h.push({ t: 1.2, text: 'Du erwachst am Strand von Valkrym. Deine Saga beginnt.', kind: 'level' });
      h.push({ t: 6.0, text: 'Sammle Steine, Äste und Fasern mit [E]', kind: 'info' });
      h.push({ t: 12.5, text: '[Tab] öffnet Inventar & Handwerk – fertige zuerst Steinaxt und Spitzhacke', kind: 'info',
        skip: () => G.inv.count('stone_axe') > 0 && G.inv.count('stone_pick') > 0 });
      h.push({ t: 19.5, text: '[B] öffnet den Baumodus – ein Lagerfeuer wärmt dich und brät Fleisch', kind: 'info',
        skip: () => { const b = G.building; return !!(b && Array.isArray(b.pieces) && b.pieces.length > 0); } });
      h.push({ t: 27.0, text: 'Achte auf Hunger und Durst: Pflücke Beeren, trinke an Süßwasserquellen', kind: 'info' });
      h.push({ t: 36.0, text: 'Nachts jagen Schattenwölfe – bleib nah am Feuer und halte eine Waffe bereit', kind: 'info' });
      h.push({ t: 48.0, text: 'Betäube Tiere mit der Betäubungskeule und füttere sie, um sie zu zähmen', kind: 'info',
        skip: () => { const c = G.creatures; return !!(c && typeof c.tamedList === 'function' && c.tamedList().length > 0); } });
      h.push({ t: 62.0, text: 'Leuchtende Runensteine bergen altes Wissen – halte auf deinen Wegen Ausschau', kind: 'info' });
    }
    this._hints = h;
    this._hintI = 0;
    this._hintT = 0;
  }

  _tickHints(dt) {
    const h = this._hints;
    this._hintT += dt;
    while (this._hintI < h.length && h[this._hintI].t <= this._hintT) {
      const e = h[this._hintI++];
      let skip = false;
      if (e.skip) { try { skip = !!e.skip(); } catch (err) { skip = false; } }
      if (skip) continue;
      if (e.sound) LOOP_sound(e.sound, e.volume);
      if (e.text) LOOP_notify(e.text, e.kind);
    }
    if (this._hintI >= h.length) this._hints = null;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // simulation step / frame
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  _fail(name, err) {
    const f = this._failed[name];
    if (f) { f.count++; return; }
    const rec = { system: name, message: LOOP_errText(err), count: 1 };
    this._failed[name] = rec;
    this.errors.push(rec);
    console.error('[Loop] "' + name + '" failed during a frame (logged once, the loop keeps running):', err);
  }

  // One simulation step without rendering: player → creatures → boats → combat → building → world → audio → ui → minimap.
  // While paused only the UI is updated. endFrame = true also clears the input edges (a standalone step is a whole frame).
  step(dt, endFrame = true) {
    const st = G.state;
    if (!st.ready && !this._warming) return;
    if (!(dt > 0)) dt = 0;
    else if (dt > LOOP_MAX_DT) dt = LOOP_MAX_DT;

    if (st.paused) {
      const e = this._uiEntry;
      if (e) {
        try { e.sys.update(dt); }
        catch (err) { this._fail(e.name, err); }
      }
    } else {
      const list = this._systems;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        try { e.sys.update(dt); }
        catch (err) { this._fail(e.name, err); }
      }
      this.time += dt;
      if (st.started) {
        if (G.save) G.save.playTime += dt;
        if (this._hints) this._tickHints(dt);
      }
    }
    this.stepCount++;
    if (endFrame) G.input.endFrame();
  }

  _render() {
    try { G.renderer.render(G.scene, G.camera); }
    catch (err) { this._fail('render', err); }
  }

  // requestAnimationFrame callback.
  frame(now) {
    if (this.running) this._raf = requestAnimationFrame(this._tick);
    if (typeof now !== 'number') now = LOOP_now();
    const raw = (now - this._last) / 1000;
    this._last = now;
    const st = G.state;
    if (!st.ready || this._hidden || this._contextLost) return;
    if (!(raw > 0)) return;

    // time-weighted smoothing: ~0.3 s time constant at any frame rate (a single hitch barely moves it)
    const inst = 1 / raw;
    this.fps += ((inst > 240 ? 240 : inst) - this.fps) * (1 - Math.exp(-raw * 3));
    // what a drawn frame really costs = the time until the next tick arrives (includes GPU back-pressure)
    if (this._drew) this._drawLag += ((raw > 1 ? 1 : raw) - this._drawLag) * 0.4;
    if (this._resizePending) this._applySize();

    // Simulation. Every update gets dt ≤ 0.05 s (contract); below 20 fps the frame is split into up to
    // LOOP_MAX_SUBSTEPS such steps so that the game keeps running in real time down to ~5 fps instead of in slow motion.
    // Input edges and mouse deltas belong to the first sub-step only.
    let n = 1;
    if (raw > LOOP_MAX_DT && !st.paused) {
      n = Math.ceil(raw / LOOP_MAX_DT);
      if (n > LOOP_MAX_SUBSTEPS) n = LOOP_MAX_SUBSTEPS;
    }
    const h = n === 1 ? raw : raw / n;
    this.step(h, false);
    for (let i = 1; i < n; i++) {
      G.input.endFrame();
      this.step(h, false);
    }
    if (G.save) G.save.tick(raw > 0.25 ? 0.25 : raw);

    // Start screen on a machine that needs > 200 ms per frame (software rendering): draw the backdrop on every third
    // tick only, so the page itself (buttons, CSS animations) stays responsive. Gameplay always draws every frame.
    let draw = true;
    if (!st.started && this._drawLag > 0.2) {
      if (++this._titleSkip < 3) draw = false;
      else this._titleSkip = 0;
    }
    if (draw) {
      this._render();
      this.frameCount++;
    }
    this._drew = draw;
    G.input.endFrame();

    this._adaptQuality(raw);
    if (this._statsEl) this._updateStats(raw);
  }

  // Starts the rAF loop.
  run() {
    if (this.running) return;
    this.running = true;
    this._last = LOOP_now();
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    if (this._raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════════
  // debug helpers (G.debug) + optional stats overlay
  // ═══════════════════════════════════════════════════════════════════════════════════════════
  showStats(on = true) {
    if (!on) {
      if (this._statsEl && this._statsEl.parentNode) this._statsEl.parentNode.removeChild(this._statsEl);
      this._statsEl = null;
      return false;
    }
    if (this._statsEl) return true;
    const el = document.createElement('div');
    el.id = 'loop-stats';
    el.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9999;padding:4px 8px;font:12px/1.35 monospace;color:#d8c9a0;' +
      'background:rgba(5,7,10,.72);border:1px solid rgba(190,150,80,.4);border-radius:3px;pointer-events:none;white-space:pre';
    document.body.appendChild(el);
    this._statsEl = el;
    this._statsT = 1;
    return true;
  }

  _updateStats(raw) {
    this._statsT += raw;
    if (this._statsT < 0.5) return;
    this._statsT = 0;
    const info = G.renderer.info, p = G.player;
    let text = Math.round(this.fps) + ' fps · ' + info.render.calls + ' calls · ' + Math.round(info.render.triangles / 1000) + 'k tris · pr ' +
      this.pixelRatio.toFixed(2);
    if (p && p.pos) text += '\npos ' + p.pos.x.toFixed(1) + ' / ' + p.pos.y.toFixed(1) + ' / ' + p.pos.z.toFixed(1);
    if (G.creatures && G.creatures.list) text += ' · ' + G.creatures.list.length + ' Tiere';
    if (this.errors.length) text += '\nFehler: ' + this.errors.map((e) => e.system + '×' + e.count).join(', ');
    this._statsEl.textContent = text;
  }

  _installDebug() {
    const loop = this;
    G.debug = {
      // Adds items to the player inventory; returns the number actually added.
      give(id, n = 1) {
        if (!ITEMS[id]) return 0;
        n = Math.floor(LOOP_num(+n, 1));
        if (!(n > 0)) return 0;
        return n - G.inv.add(id, n);
      },

      // Teleports the player (lands on the ground / floats in deep water). Returns the new position.
      tp(x, z) {
        const p = G.player;
        x = LOOP_num(+x, p.pos.x); z = LOOP_num(+z, p.pos.z);
        if (typeof p.teleport === 'function') p.teleport(x, z);
        else {
          if (p.mount && G.creatures) G.creatures.dismount();
          if (p.boat) p.setBoat(null);
          p.pos.set(x, Math.max(G.world.getHeight(x, z), WATER_LEVEL - 1.3), z);
          if (p.vel) p.vel.set(0, 0, 0);
        }
        return { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      },

      // Time of day 0..1 (0 = midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset). Returns the value set.
      setTime(t) {
        const w = G.world;
        t = LOOP_num(+t, w.time);
        t = ((t % 1) + 1) % 1;
        w.time = t;
        return t;
      },

      // Unlocks every engram for free.
      unlockAll() {
        const c = G.craft;
        if (typeof c.unlockAll === 'function') return c.unlockAll();
        let any = false;
        for (const id in ENGRAMS) {
          if (!c.unlocked.has(id)) { c.unlocked.add(id); any = true; G.events.emit('engramUnlocked', id); }
        }
        return any;
      },

      // Grants enough XP for n level-ups. Returns the new level.
      levelUp(n = 1) {
        const c = G.craft;
        n = Math.max(1, Math.floor(LOOP_num(+n, 1)));
        for (let i = 0; i < n; i++) {
          const before = c.level;
          const need = typeof c.xpToNext === 'function' ? c.xpToNext() : c.xpForLevel(c.level) - c.xp;
          c.addXP(Math.max(1, need) + 0.001);
          if (c.level === before) break;                   // level cap
        }
        return c.level;
      },

      // Spawns a wild creature near the player (offset in metres). Returns the Creature (or null).
      spawn(species, dx = 6, dz = 0) {
        const p = G.player.pos;
        return G.creatures.spawn(species, p.x + LOOP_num(+dx, 6), p.z + LOOP_num(+dz, 0), {});
      },

      // Runs step() repeatedly: same per-system order as a frame, no rendering. Returns the number of steps.
      advance(seconds, stepDt = 1 / 30) {
        seconds = LOOP_num(+seconds, 0);
        if (!(seconds > 0)) return 0;
        stepDt = clamp(LOOP_num(+stepDt, 1 / 30), 0.001, LOOP_MAX_DT);
        const n = Math.min(400000, Math.max(1, Math.round(seconds / stepDt)));
        for (let i = 0; i < n; i++) loop.step(stepDt);
        return n;
      },

      // Full hp / stamina / hunger / thirst (revives a dead player at his spawn first), heals the mount too.
      heal() {
        const p = G.player;
        if (p.dead && typeof p.respawn === 'function') p.respawn();
        p.hp = p.attr.maxHp;
        p.stamina = p.attr.maxStamina;
        p.hunger = 100;
        p.thirst = 100;
        const m = p.mount;
        if (m && m.alive !== false) { m.hp = m.maxHp; m.stamina = m.maxStamina; }
        return p.hp;
      },

      // ── extras (not in the contract; handy for tests) ──────────────────────────────────────
      // Spawns a tamed (and, if rideable, saddled) companion near the player.
      tame(species, dx = 5, dz = 0) {
        const p = G.player.pos;
        return G.creatures.spawn(species, p.x + LOOP_num(+dx, 5), p.z + LOOP_num(+dz, 0), { tamed: true, saddled: true, level: 5 });
      },

      // A JSON-friendly snapshot of the game state.
      state() {
        const p = G.player, w = G.world, st = G.state, out = {
          ready: st.ready, started: st.started, paused: st.paused, menuOpen: st.menuOpen,
          frames: loop.frameCount, steps: loop.stepCount, fps: Math.round(loop.fps * 10) / 10, errors: loop.errors.slice()
        };
        if (w) { out.time = w.time; out.day = w.day; out.clock = w.timeString(); }
        if (p && p.pos) {
          const x = p.pos.x, y = p.pos.y, z = p.pos.z;
          out.player = {
            x, y, z, hp: p.hp, stamina: p.stamina, hunger: p.hunger, thirst: p.thirst, dead: !!p.dead,
            onGround: !!p.onGround, swimming: !!p.swimming, mounted: !!p.mount, inBoat: !!p.boat,
            ground: w ? w.getHeight(x, z) : null, biome: w ? w.getBiome(x, z) : null, water: w ? w.isWater(x, z) : null
          };
        }
        if (G.craft) out.level = G.craft.level;
        if (G.creatures) { out.creatures = G.creatures.list.length; out.tamed = G.creatures.tamedList().length; }
        if (G.building) out.pieces = G.building.pieces.length;
        if (G.boats) out.boats = G.boats.list.length;
        return out;
      },

      showStats(on = true) { return loop.showStats(on); }
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// bootstrap
// ─────────────────────────────────────────────────────────────────────────────────────────────
try {
  G.audio = new AudioEngine();
  G.world = new WorldGenerator();
  G.craft = new CraftingAndSkillSystem();
  G.player = new PlayerController();
  G.creatures = new MountAndTamingSystem();
  G.boats = new BoatSystem();
  G.combat = new CombatSystem();
  G.building = new BuildingSystem();
  G.minimap = new MinimapRenderer();
  G.ui = new UIManager();
  G.save = new SaveSystem();
  G.loop = new GameLoop();
} catch (LOOP_bootErr) {
  console.error('[Loop] constructing the systems failed:', LOOP_bootErr);
  LOOP_status('Der Start ist fehlgeschlagen (' + LOOP_INIT_LABEL.systems + '): ' + LOOP_errText(LOOP_bootErr) +
    ' – Details stehen in der Browser-Konsole (F12). Bitte lade die Seite neu.', true);
}

if (G.loop && await G.loop.init()) G.loop.run();
