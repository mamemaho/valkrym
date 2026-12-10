// VALKRYM — 80-crafting.js
// Progression: character level / XP, stat points, engram (tech tree) unlocks, trainable skills and crafting.
// Pure game logic — no scene objects, no lights, no DOM. Everything that is saved is plain JSON.
// TAG for private top-level helpers: CRF_

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Tuning
// ─────────────────────────────────────────────────────────────────────────────────────────────
const CRF_MAX_LEVEL = 60;             // character level cap (everything is affordable at ~16)
const CRF_MAX_SKILL = 25;             // skill level cap (contract: 1..25)
const CRF_STATION_RANGE = 8;          // metres: a crafting station counts as "near"
const CRF_XP_BASE = 40;               // xpForLevel(l) = round(40 × l^1.55)
const CRF_XP_EXP = 1.55;
const CRF_SKILL_XP_BASE = 30;         // skillXpForLevel(l) = round(30 × l^1.5)
const CRF_SKILL_XP_EXP = 1.5;
const CRF_LEVEL_HEAL = 0.25;          // fraction of max hp restored per gained level
const CRF_MAX_BATCH = 999;            // upper bound for craft counts

// Stat points (ARK-style: every point is a sizeable boost). `key` = field in G.player.attr.
const CRF_STATS = {
  hp:      { id: 'hp',      key: 'maxHp',      base: 100, inc: 20,   name: 'Leben',    icon: 'hp',
             desc: 'Mehr Lebenspunkte – du überstehst Bisse, Hauer und Stürze länger.' },
  stamina: { id: 'stamina', key: 'maxStamina', base: 100, inc: 15,   name: 'Ausdauer', icon: 'stamina',
             desc: 'Mehr Ausdauer für Sprint, Schwimmen, Rollen und lange Kämpfe.' },
  melee:   { id: 'melee',   key: 'melee',      base: 1.0, inc: 0.08, name: 'Nahkampf', icon: 'melee',
             desc: 'Mehr Schaden mit allen Waffen und Werkzeugen.' },
  carry:   { id: 'carry',   key: 'carry',      base: 120, inc: 25,   name: 'Traglast', icon: 'carry',
             desc: 'Mehr Gewicht tragen, bevor du langsamer wirst.' }
};
const CRF_STAT_IDS = ['hp', 'stamina', 'melee', 'carry'];
const CRF_STAT_ALIAS = { maxHp: 'hp', health: 'hp', leben: 'hp', maxStamina: 'stamina', ausdauer: 'stamina',
  damage: 'melee', nahkampf: 'melee', weight: 'carry', traglast: 'carry' };

// Short station names used in requirement hints ("Benötigt: Werkbank in der Nähe").
const CRF_STATION_NAMES = { campfire: 'Lagerfeuer', workbench: 'Werkbank', furnace: 'Schmelzofen' };
const CRF_STATION_IDS = ['campfire', 'workbench', 'furnace'];

// What a skill's multiplier does, for UI lines like "+12 % Holzertrag".
const CRF_SKILL_EFFECT = {
  woodcutting: 'Holzertrag',
  mining: 'Stein- & Erzertrag',
  weapons: 'Waffenschaden',
  athletics: 'Ausdauerkosten',
  beastmaster: 'Zähmtempo & Gefährtenstärke'
};

// Table order (stable secondary sort key) for recipes and engrams.
const CRF_RECIPE_ORDER = {};
const CRF_ENGRAM_ORDER = {};
(function CRF_indexTables() {
  let i = 0;
  for (const id in RECIPES) CRF_RECIPE_ORDER[id] = i++;
  i = 0;
  for (const id in ENGRAMS) CRF_ENGRAM_ORDER[id] = i++;
})();

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Private helpers
// ─────────────────────────────────────────────────────────────────────────────────────────────
let CRF_scratch = new Int32Array(64);         // simulated slot counts for the "does the output fit" test

function CRF_int(v, min, max, def) {
  v = Math.floor(Number(v));
  if (!Number.isFinite(v)) return def;
  return v < min ? min : (v > max ? max : v);
}

function CRF_num(v, min, max, def) {
  v = Number(v);
  if (!Number.isFinite(v)) return def;
  return v < min ? min : (v > max ? max : v);
}

// Sanitises a craft batch count: integer in 1..CRF_MAX_BATCH.
function CRF_count(c) {
  c = Math.floor(Number(c));
  if (!(c >= 1)) return 1;
  return c > CRF_MAX_BATCH ? CRF_MAX_BATCH : c;
}

function CRF_own(obj, key) { return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key); }

function CRF_notify(text, kind) {
  const ui = G.ui;
  if (ui && typeof ui.notify === 'function') ui.notify(text, kind);
}

function CRF_sound(name) {
  const a = G.audio;
  if (a && typeof a.play === 'function') a.play(name);
}

function CRF_emit(name, payload) {
  if (G.events) G.events.emit(name, payload);
}

function CRF_engramPointsFor(level) { return 3 + Math.floor(level / 2); }

// "1,08" style trimming is not needed in the UI — percentages are shown as whole numbers.
function CRF_percent(mult) { return Math.round((mult - 1) * 100); }

// Would `outCount` × `outId` fit into `inv` after `cost × mult` has been removed?
// Mirrors Inventory semantics exactly (removal from the last slots first, stacks topped up before empty slots are used)
// without mutating the inventory and without allocating.
function CRF_fits(inv, cost, mult, outId, outCount) {
  const def = ITEMS[outId];
  if (!def || !inv) return false;
  const n = inv.size, slots = inv.slots;
  if (CRF_scratch.length < n) CRF_scratch = new Int32Array(n);
  const c = CRF_scratch;
  for (let i = 0; i < n; i++) { const s = slots[i]; c[i] = s ? s.count : 0; }
  if (cost) {
    for (const id in cost) {
      let need = Math.floor(cost[id]) * mult;
      for (let i = n - 1; i >= 0 && need > 0; i--) {
        const s = slots[i];
        if (s && s.id === id && c[i] > 0) {
          const take = c[i] < need ? c[i] : need;
          c[i] -= take; need -= take;
        }
      }
    }
  }
  const max = def.stack > 0 ? def.stack : 1;
  let space = 0;
  for (let i = 0; i < n; i++) {
    const s = slots[i];
    if (!s || c[i] <= 0) space += max;
    else if (s.id === outId && max > 1 && c[i] < max) space += max - c[i];
    if (space >= outCount) return true;
  }
  return space >= outCount;
}

// XP for one execution of a recipe: the table value, or (fallback) an estimate from the recipe's complexity.
function CRF_recipeXP(r) {
  if (!r) return 0;
  if (r.xp > 0) return r.xp;
  let units = 0;
  for (const id in r.cost) {
    const w = id === 'iron_ingot' ? 3 : ((id === 'hide' || id === 'fur' || id === 'iron_ore') ? 1.5 : 1);
    units += r.cost[id] * w;
  }
  return Math.max(1, Math.round(1 + units * 0.55 + (r.station ? 2 : 0)));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// CraftingAndSkillSystem
// ─────────────────────────────────────────────────────────────────────────────────────────────
class CraftingAndSkillSystem {
  constructor() {
    this.level = 1;
    this.xp = 0;                      // progress inside the current level (0 .. xpForLevel(level))
    this.totalXp = 0;                 // lifetime XP (statistics)
    this.statPoints = 0;
    this.engramPoints = 0;
    this.unlocked = new Set();        // engram ids
    this.skills = {};                 // { [skillId]: { level, xp } }
    this.statSpent = { hp: 0, stamina: 0, melee: 0, carry: 0 };   // stat points invested per stat
    this.crafted = {};                // { [recipeId]: times crafted } (first craft of a recipe grants bonus XP)
    this.lastReason = '';             // German reason of the last failed craft()/unlockEngram()/spendStat()
    this.maxLevel = CRF_MAX_LEVEL;
    this.maxSkillLevel = CRF_MAX_SKILL;
    this._statsFromSave = false;      // a save told us the invested stat points → we may re-apply them to the player
    this._inited = false;

    // XP tables (index = level): need[l] = xp from l to l+1; cumulative[l] = total xp required to reach level l.
    this._xpNeed = new Float64Array(CRF_MAX_LEVEL + 2);
    this._xpCum = new Float64Array(CRF_MAX_LEVEL + 2);
    for (let l = 1; l <= CRF_MAX_LEVEL + 1; l++) {
      this._xpNeed[l] = Math.round(CRF_XP_BASE * Math.pow(l, CRF_XP_EXP));
      this._xpCum[l] = l > 1 ? this._xpCum[l - 1] + this._xpNeed[l - 1] : 0;
    }
    this._skillNeed = new Float64Array(CRF_MAX_SKILL + 2);
    for (let l = 1; l <= CRF_MAX_SKILL + 1; l++) {
      this._skillNeed[l] = Math.round(CRF_SKILL_XP_BASE * Math.pow(l, CRF_SKILL_XP_EXP));
    }

    for (const id in SKILLS) this.skills[id] = { level: 1, xp: 0 };
    this._reset();
  }

  // Back to a fresh character (keeps the identity of `unlocked`, `skills[..]`, `statSpent`).
  _reset() {
    this.level = 1;
    this.xp = 0;
    this.totalXp = 0;
    this.statPoints = 0;
    this.engramPoints = 0;
    this.unlocked.clear();
    for (const id in ENGRAMS) if (ENGRAMS[id].starter) this.unlocked.add(id);
    for (const id in this.skills) { this.skills[id].level = 1; this.skills[id].xp = 0; }
    for (let i = 0; i < CRF_STAT_IDS.length; i++) this.statSpent[CRF_STAT_IDS[i]] = 0;
    this.crafted = {};
    this.lastReason = '';
    this._statsFromSave = false;
  }

  init() {
    if (this._inited) return;
    this._inited = true;
    // After a save was applied (in whatever order the systems were restored) make sure the player's attributes
    // match the invested stat points.
    if (G.events) G.events.on('loaded', () => { if (this._statsFromSave) this._syncPlayerStats(); });
  }

  // ── character level / XP ───────────────────────────────────────────────────────────────────
  // XP needed to advance from `level` to `level + 1` (default: the current level).
  xpForLevel(level = this.level) {
    let l = Math.floor(Number(level));
    if (!(l >= 1)) l = 1;
    if (l <= CRF_MAX_LEVEL + 1) return this._xpNeed[l];
    return Math.round(CRF_XP_BASE * Math.pow(l, CRF_XP_EXP));
  }

  // Total XP required to reach `level` from a fresh character.
  totalXpForLevel(level = this.level) {
    const l = CRF_int(level, 1, CRF_MAX_LEVEL + 1, 1);
    return this._xpCum[l];
  }

  // 0..1 progress of the XP bar.
  xpProgress() {
    const need = this.xpForLevel(this.level);
    if (!(need > 0)) return 0;
    const t = this.xp / need;
    return t < 0 ? 0 : (t > 1 ? 1 : t);
  }

  xpToNext() {
    if (this.level >= CRF_MAX_LEVEL) return 0;
    return Math.max(0, this.xpForLevel(this.level) - this.xp);
  }

  engramPointsForLevel(level) { return CRF_engramPointsFor(CRF_int(level, 1, 9999, 1)); }

  // Adds character XP. Handles multi-level-ups. Returns the number of levels gained.
  addXP(n) {
    n = Number(n);
    if (!(n > 0) || !Number.isFinite(n)) return 0;
    this.totalXp += n;
    const prev = this.level;
    let engramGain = 0;
    if (prev >= CRF_MAX_LEVEL) {
      const cap = this.xpForLevel(CRF_MAX_LEVEL);
      this.xp = Math.min(cap, this.xp + n);
    } else {
      this.xp += n;
      let need = this.xpForLevel(this.level);
      while (this.level < CRF_MAX_LEVEL && this.xp >= need) {
        this.xp -= need;
        this.level++;
        this.statPoints++;
        const pts = CRF_engramPointsFor(this.level);
        this.engramPoints += pts;
        engramGain += pts;
        need = this.xpForLevel(this.level);
      }
      if (this.level >= CRF_MAX_LEVEL && this.xp > need) this.xp = need;
    }
    const gained = this.level - prev;
    if (gained > 0) this._onLevelUp(prev, gained, engramGain);
    CRF_emit('xpChanged', n);
    return gained;
  }

  _onLevelUp(prev, gained, engramGain) {
    const level = this.level;
    // a breath of new strength
    const p = G.player;
    if (p && !p.dead && typeof p.heal === 'function') {
      const maxHp = p.attr && p.attr.maxHp > 0 ? p.attr.maxHp : 100;
      p.heal(Math.round(maxHp * Math.min(1, CRF_LEVEL_HEAL * gained)));
    }
    CRF_sound('horn');
    CRF_notify('Stufe ' + level + ' erreicht!', 'level');
    CRF_notify('+' + gained + (gained === 1 ? ' Attributspunkt' : ' Attributspunkte') + ' · +' + engramGain + ' Engrammpunkte', 'level');
    // engrams whose level gate just opened
    let names = '', more = 0;
    for (const id in ENGRAMS) {
      const e = ENGRAMS[id];
      if (e.level > prev && e.level <= level && !this.unlocked.has(id)) {
        if (more < 3) names += (names ? ', ' : '') + e.name;
        more++;
      }
    }
    if (names) CRF_notify('Neue Engramme: ' + names + (more > 3 ? ' …' : ''), 'info');
    const ui = G.ui;
    if (ui && typeof ui.showLevelUp === 'function') ui.showLevelUp(level);
    for (let l = prev + 1; l <= level; l++) CRF_emit('levelUp', l);
  }

  // ── skills ─────────────────────────────────────────────────────────────────────────────────
  // Skill XP needed to advance a skill from `level` to `level + 1`.
  skillXpForLevel(level) {
    let l = Math.floor(Number(level));
    if (!(l >= 1)) l = 1;
    if (l <= CRF_MAX_SKILL + 1) return this._skillNeed[l];
    return Math.round(CRF_SKILL_XP_BASE * Math.pow(l, CRF_SKILL_XP_EXP));
  }

  // Adds skill XP (fractional amounts are fine — may be called every frame). Returns the number of levels gained.
  addSkillXP(id, n) {
    const s = CRF_own(this.skills, id) ? this.skills[id] : null;
    if (!s) return 0;
    n = Number(n);
    if (!(n > 0) || !Number.isFinite(n)) return 0;
    if (s.level >= CRF_MAX_SKILL) { s.xp = 0; return 0; }
    s.xp += n;
    const prev = s.level;
    let need = this._skillNeed[s.level];
    while (s.level < CRF_MAX_SKILL && s.xp >= need) {
      s.xp -= need;
      s.level++;
      need = this._skillNeed[s.level];
    }
    if (s.level >= CRF_MAX_SKILL) s.xp = 0;
    const gained = s.level - prev;
    if (gained > 0) {
      const def = SKILLS[id];
      CRF_sound('skillup');
      CRF_notify((def ? def.name : String(id)) + ' Stufe ' + s.level + '!', 'skill');
      for (let l = prev + 1; l <= s.level; l++) CRF_emit('skillUp', { id, level: l });
    }
    return gained;
  }

  skillLevel(id) {
    const s = CRF_own(this.skills, id) ? this.skills[id] : null;
    return s ? s.level : 1;
  }

  // Multiplier 1 + 0.06 × (level − 1): yield (woodcutting/mining), damage (weapons), taming speed (beastmaster).
  skillBonus(id) {
    const s = CRF_own(this.skills, id) ? this.skills[id] : null;
    return s ? 1 + 0.06 * (s.level - 1) : 1;
  }

  // Athletics: stamina costs are multiplied by this (1 at level 1, ≈ 0.45 at level 25).
  staminaCostMult() {
    const s = this.skills.athletics;
    return s ? 1 / (1 + 0.05 * (s.level - 1)) : 1;
  }

  // 0..1 progress of a skill bar (1 at the level cap).
  skillProgress(id) {
    const s = CRF_own(this.skills, id) ? this.skills[id] : null;
    if (!s) return 0;
    if (s.level >= CRF_MAX_SKILL) return 1;
    const need = this._skillNeed[s.level];
    const t = need > 0 ? s.xp / need : 0;
    return t < 0 ? 0 : (t > 1 ? 1 : t);
  }

  // UI line describing the current effect of a skill, e.g. "+12 % Holzertrag" / "−9 % Ausdauerkosten".
  skillBonusText(id) {
    if (!CRF_own(this.skills, id)) return '';
    const what = CRF_SKILL_EFFECT[id] || '';
    if (id === 'athletics') return '−' + Math.round((1 - this.staminaCostMult()) * 100) + ' % ' + what;
    // woodcutting: half of the yield bonus also goes into the axe damage (see CombatSystem._strikeNode)
    if (id === 'woodcutting') return '+' + CRF_percent(this.skillBonus(id)) + ' % ' + what + ' · +' + CRF_percent(1 + (this.skillBonus(id) - 1) * 0.5) + ' % Fälltempo';
    return '+' + CRF_percent(this.skillBonus(id)) + ' % ' + what;
  }

  // ── stat points ────────────────────────────────────────────────────────────────────────────
  _statDef(stat) {
    if (CRF_own(CRF_STATS, stat)) return CRF_STATS[stat];
    if (CRF_own(CRF_STAT_ALIAS, stat)) return CRF_STATS[CRF_STAT_ALIAS[stat]];
    return null;
  }

  // Invests one stat point: 'hp' (+20 maxHp) | 'stamina' (+15) | 'melee' (+0.08) | 'carry' (+25).
  spendStat(stat) {
    const def = this._statDef(stat);
    if (!def) { this.lastReason = 'Unbekanntes Attribut'; return false; }
    if (this.statPoints < 1) {
      this.lastReason = 'Keine Attributspunkte übrig';
      CRF_sound('error');
      return false;
    }
    const p = G.player;
    if (!p || !p.attr) { this.lastReason = 'Kein Charakter'; return false; }
    const attr = p.attr;
    const cur = Number.isFinite(attr[def.key]) ? attr[def.key] : def.base;
    attr[def.key] = Math.round((cur + def.inc) * 1000) / 1000;        // kills float drift of repeated +0.08
    this.statPoints--;
    this.statSpent[def.id]++;
    // the new capacity is immediately usable
    if (def.id === 'hp') {
      if (!p.dead && typeof p.heal === 'function') p.heal(def.inc);
    } else if (def.id === 'stamina') {
      if (typeof p.stamina === 'number' && Number.isFinite(p.stamina)) p.stamina = Math.min(attr.maxStamina, p.stamina + def.inc);
    }
    this.lastReason = '';
    CRF_sound('ui');
    CRF_emit('xpChanged', 0);
    return true;
  }

  // Current value of a stat for display (raw number: maxHp, maxStamina, melee multiplier, carry weight).
  statValue(stat) {
    const def = this._statDef(stat);
    if (!def) return 0;
    const p = G.player;
    const v = p && p.attr ? p.attr[def.key] : NaN;
    if (Number.isFinite(v)) return v;
    return Math.round((def.base + def.inc * this.statSpent[def.id]) * 1000) / 1000;
  }

  // Formatted value: "120", "108 %", …
  statText(stat) {
    const def = this._statDef(stat);
    if (!def) return '';
    const v = this.statValue(stat);
    return def.id === 'melee' ? Math.round(v * 100) + ' %' : String(Math.round(v));
  }

  // Everything a character sheet row needs.
  statInfo(stat) {
    const def = this._statDef(stat);
    if (!def) return null;
    return {
      id: def.id, name: def.name, icon: def.icon, desc: def.desc,
      value: this.statValue(def.id), text: this.statText(def.id),
      perPoint: def.id === 'melee' ? '+' + Math.round(def.inc * 100) + ' %' : '+' + def.inc,
      spent: this.statSpent[def.id]
    };
  }

  statIds() { return CRF_STAT_IDS.slice(); }

  // Writes base + invested points into G.player.attr (used after loading).
  _syncPlayerStats() {
    const p = G.player;
    if (!p || !p.attr) return;
    for (let i = 0; i < CRF_STAT_IDS.length; i++) {
      const def = CRF_STATS[CRF_STAT_IDS[i]];
      p.attr[def.key] = Math.round((def.base + def.inc * this.statSpent[def.id]) * 1000) / 1000;
    }
    if (typeof p.hp === 'number' && p.hp > p.attr.maxHp) p.hp = p.attr.maxHp;
    if (typeof p.stamina === 'number' && p.stamina > p.attr.maxStamina) p.stamina = p.attr.maxStamina;
  }

  // ── engrams ────────────────────────────────────────────────────────────────────────────────
  // Allocation-free gate check: 0 = can be learned now, 1 unknown, 2 already known, 3 level, 4 prerequisites, 5 points.
  _unlockBlock(engramId) {
    if (!CRF_own(ENGRAMS, engramId)) return 1;
    const e = ENGRAMS[engramId];
    if (this.unlocked.has(engramId)) return 2;
    if (this.level < e.level) return 3;
    const req = e.requires;
    if (req) {
      for (let i = 0; i < req.length; i++) if (!this.unlocked.has(req[i])) return 4;
    }
    if (this.engramPoints < (e.cost || 0)) return 5;
    return 0;
  }

  canUnlock(engramId) {
    const block = this._unlockBlock(engramId);
    if (block === 0) return { ok: true, reason: '', code: 'ok' };
    if (block === 1) return { ok: false, reason: 'Unbekanntes Engramm', code: 'unknown' };
    if (block === 2) return { ok: false, reason: 'Bereits erlernt', code: 'unlocked' };
    const e = ENGRAMS[engramId];
    if (block === 3) return { ok: false, reason: 'Benötigt Stufe ' + e.level, code: 'level' };
    if (block === 4) {
      let names = '';
      for (let i = 0; i < e.requires.length; i++) {
        const rid = e.requires[i];
        if (!this.unlocked.has(rid)) names += (names ? ', ' : '') + (CRF_own(ENGRAMS, rid) ? ENGRAMS[rid].name : rid);
      }
      return { ok: false, reason: 'Benötigt Engramm: ' + names, code: 'requires' };
    }
    return { ok: false, reason: 'Engrammpunkte fehlen: ' + ((e.cost || 0) - this.engramPoints), code: 'points' };
  }

  unlockEngram(id) {
    const res = this.canUnlock(id);
    if (!res.ok) {
      this.lastReason = res.reason;
      if (res.code !== 'unlocked') CRF_sound('error');
      return false;
    }
    const e = ENGRAMS[id];
    const eraBefore = this.currentEra();
    this.engramPoints -= e.cost || 0;
    this.unlocked.add(id);
    this.lastReason = '';
    CRF_sound('rune');
    CRF_notify('Engramm erlernt: ' + e.name, 'info');
    if (e.era > eraBefore) {
      const era = ERAS[e.era - 1];
      if (era) CRF_notify('Neue Ära: ' + era.name, 'level');
    }
    CRF_emit('engramUnlocked', id);
    return true;
  }

  // 'unlocked' | 'available' (can be learned right now) | 'locked'
  engramState(id) {
    const block = this._unlockBlock(id);
    return block === 2 ? 'unlocked' : (block === 0 ? 'available' : 'locked');
  }

  // Engram ids of an era (1..4), sorted by level gate, then table order.
  engramsForEra(era) {
    const out = [];
    for (const id in ENGRAMS) if (ENGRAMS[id].era === era) out.push(id);
    out.sort((a, b) => (ENGRAMS[a].level - ENGRAMS[b].level) || (CRF_ENGRAM_ORDER[a] - CRF_ENGRAM_ORDER[b]));
    return out;
  }

  // Highest era in which at least one engram is known (1..4).
  currentEra() {
    let era = 1;
    for (const id of this.unlocked) {
      const e = ENGRAMS[id];
      if (e && e.era > era) era = e.era;
    }
    return era;
  }

  totalEngramPointsSpent() {
    let sum = 0;
    for (const id of this.unlocked) {
      const e = ENGRAMS[id];
      if (e && e.cost > 0) sum += e.cost;
    }
    return sum;
  }

  // Number of engrams that could be learned right now (badge on the engram tab).
  availableEngramCount() {
    let n = 0;
    for (const id in ENGRAMS) if (this._unlockBlock(id) === 0) n++;
    return n;
  }

  // True if there is something to spend (HUD hint).
  hasUnspentPoints() { return this.statPoints > 0 || this.availableEngramCount() > 0; }

  // Unlocks everything for free (debug / tests).
  unlockAll() {
    let any = false;
    for (const id in ENGRAMS) {
      if (!this.unlocked.has(id)) { this.unlocked.add(id); any = true; CRF_emit('engramUnlocked', id); }
    }
    return any;
  }

  isRecipeUnlocked(recipeId) {
    return CRF_own(RECIPES, recipeId) && this.unlocked.has(RECIPES[recipeId].engram);
  }

  isPieceUnlocked(pieceId) {
    return CRF_own(BUILD_PIECES, pieceId) && this.unlocked.has(BUILD_PIECES[pieceId].engram);
  }

  // ── crafting ───────────────────────────────────────────────────────────────────────────────
  stationName(station) { return CRF_STATION_NAMES[station] || (station ? String(station) : 'Hand'); }

  stationIds() { return CRF_STATION_IDS.slice(); }

  // Is the given station (null = bare hands) within reach of the player?
  stationNear(station) {
    if (!station) return true;
    const b = G.building, p = G.player;
    if (!b || !p || typeof b.stationsNear !== 'function') return false;
    const set = b.stationsNear(p.pos, CRF_STATION_RANGE);
    return !!set && typeof set.has === 'function' && set.has(station);
  }

  // { itemId: missing amount } for `count` executions of a recipe (empty object = all materials present).
  missingCost(recipeId, count = 1) {
    const out = {};
    const r = CRF_own(RECIPES, recipeId) ? RECIPES[recipeId] : null, inv = G.inv;
    if (!r || !r.cost) return out;
    count = CRF_count(count);
    for (const id in r.cost) {
      const need = Math.floor(r.cost[id]) * count;
      const have = inv ? inv.count(id) : 0;
      if (have < need) out[id] = need - have;
    }
    return out;
  }

  // Materials for `count` executions present? (ignores engram / station / space)
  hasMaterials(recipeId, count = 1) {
    const r = CRF_own(RECIPES, recipeId) ? RECIPES[recipeId] : null, inv = G.inv;
    if (!r || !inv) return false;
    count = CRF_count(count);
    for (const id in r.cost) if (inv.count(id) < Math.floor(r.cost[id]) * count) return false;
    return true;
  }

  // XP granted for one execution of a recipe (without the first-craft bonus).
  recipeXP(recipeId) { return CRF_own(RECIPES, recipeId) ? CRF_recipeXP(RECIPES[recipeId]) : 0; }

  // Allocation-free check: 0 = craftable, 1 unknown recipe, 2 engram missing, 3 station missing, 4 material missing, 5 no space.
  _craftBlock(recipeId, count) {
    if (!CRF_own(RECIPES, recipeId)) return 1;
    const r = RECIPES[recipeId], inv = G.inv;
    if (!this.unlocked.has(r.engram)) return 2;
    if (r.station && !this.stationNear(r.station)) return 3;
    if (!inv) return 4;
    for (const id in r.cost) if (inv.count(id) < Math.floor(r.cost[id]) * count) return 4;
    if (!CRF_fits(inv, r.cost, count, r.out, (r.count || 1) * count)) return 5;
    return 0;
  }

  // Cheap boolean variant of canCraft() (no result object, no strings) for live highlights.
  isCraftable(recipeId, count = 1) { return this._craftBlock(recipeId, CRF_count(count)) === 0; }

  canCraft(recipeId, count = 1) {
    count = CRF_count(count);
    const block = this._craftBlock(recipeId, count);
    if (block === 0) return { ok: true, reason: '', code: 'ok' };
    if (block === 1) return { ok: false, reason: 'Unbekanntes Rezept', code: 'unknown' };
    if (block === 2) return { ok: false, reason: 'Engramm nicht erlernt', code: 'engram' };
    if (block === 3) {
      return { ok: false, reason: 'Benötigt: ' + this.stationName(RECIPES[recipeId].station) + ' in der Nähe', code: 'station' };
    }
    if (block === 4) {
      return { ok: false, reason: 'Material fehlt: ' + formatCost(this.missingCost(recipeId, count)), code: 'material' };
    }
    return { ok: false, reason: 'Inventar voll', code: 'space' };
  }

  // How many executions are possible right now (0 if locked / no station / no materials / no space).
  maxCraftable(recipeId) {
    const r = CRF_own(RECIPES, recipeId) ? RECIPES[recipeId] : null, inv = G.inv;
    if (!r || !inv || !this.unlocked.has(r.engram)) return 0;
    if (r.station && !this.stationNear(r.station)) return 0;
    let n = CRF_MAX_BATCH;
    for (const id in r.cost) {
      const per = Math.floor(r.cost[id]);
      if (per > 0) n = Math.min(n, Math.floor(inv.count(id) / per));
    }
    const per = r.count || 1;
    while (n > 0 && !CRF_fits(inv, r.cost, n, r.out, per * n)) n--;
    return n;
  }

  craft(recipeId, count = 1) {
    count = CRF_count(count);
    const res = this.canCraft(recipeId, count);
    if (!res.ok) {
      this.lastReason = res.reason;
      CRF_sound('error');
      return false;
    }
    const r = RECIPES[recipeId], inv = G.inv;
    let cost = r.cost;
    if (count > 1) {
      cost = {};
      for (const id in r.cost) cost[id] = Math.floor(r.cost[id]) * count;
    }
    if (!inv.consume(cost)) { this.lastReason = 'Material fehlt'; CRF_sound('error'); return false; }
    const total = (r.count || 1) * count;
    const left = inv.add(r.out, total);
    const made = total - left;
    this.lastReason = '';

    CRF_sound(r.station === 'campfire' ? 'sizzle' : 'craft');
    if (made > 0) CRF_notify('+' + made + ' ' + itemName(r.out), 'item');
    if (left > 0) CRF_notify('Inventar voll', 'warn');           // cannot happen (space was simulated) — never fail silently

    const base = CRF_recipeXP(r);
    let xp = base * count;
    const first = !(this.crafted[recipeId] > 0);
    this.crafted[recipeId] = (this.crafted[recipeId] || 0) + count;
    if (first) {
      xp += base;
      CRF_notify('Erstmals gefertigt: ' + itemName(r.out) + ' (+' + base + ' EP)', 'info');
    }
    this.addXP(xp);
    return true;
  }

  // Recipe ids for a station: null (or 'hand') = by hand, 'campfire' | 'workbench' | 'furnace', 'all' (default).
  // Unlocked recipes first; inside each group ordered by era, level gate and table order.
  recipesFor(station = 'all') {
    if (station === 'hand' || station === '') station = null;
    const all = station === 'all' || station === undefined;
    const out = [];
    for (const id in RECIPES) {
      if (all || (RECIPES[id].station || null) === station) out.push(id);
    }
    const key = (id) => {
      const e = ENGRAMS[RECIPES[id].engram];
      return (this.unlocked.has(RECIPES[id].engram) ? 0 : 1e7) + (e ? e.era * 1e5 + e.level * 1e3 : 9e6) + CRF_RECIPE_ORDER[id];
    };
    out.sort((a, b) => key(a) - key(b));
    return out;
  }

  // ── persistence ────────────────────────────────────────────────────────────────────────────
  serialize() {
    const skills = {};
    for (const id in this.skills) skills[id] = { level: this.skills[id].level, xp: this.skills[id].xp };
    const unlocked = [];
    for (const id in ENGRAMS) if (this.unlocked.has(id)) unlocked.push(id);
    const crafted = {};
    for (const id in this.crafted) if (this.crafted[id] > 0) crafted[id] = this.crafted[id];
    return {
      v: 1,
      level: this.level,
      xp: this.xp,
      totalXp: this.totalXp,
      statPoints: this.statPoints,
      engramPoints: this.engramPoints,
      unlocked,
      skills,
      stats: { hp: this.statSpent.hp, stamina: this.statSpent.stamina, melee: this.statSpent.melee, carry: this.statSpent.carry },
      crafted
    };
  }

  // Tolerates missing / partial / malformed data. Clears the current state first.
  deserialize(d) {
    this._reset();
    if (d && typeof d === 'object') {
      this.level = CRF_int(d.level, 1, CRF_MAX_LEVEL, 1);
      const need = this.xpForLevel(this.level);
      this.xp = CRF_num(d.xp, 0, need, 0);
      if (this.xp >= need && this.level < CRF_MAX_LEVEL) this.xp = Math.max(0, need - 1);
      this.totalXp = CRF_num(d.totalXp, 0, 1e12, this._xpCum[this.level] + this.xp);

      // engrams (array of ids; an object/dictionary of ids is accepted too)
      const list = Array.isArray(d.unlocked) ? d.unlocked : (d.unlocked && typeof d.unlocked === 'object' ? Object.keys(d.unlocked) : null);
      if (list) {
        for (let i = 0; i < list.length; i++) if (CRF_own(ENGRAMS, list[i])) this.unlocked.add(list[i]);
      }

      // skills ({level, xp} or a bare level number)
      const sk = d.skills && typeof d.skills === 'object' ? d.skills : null;
      if (sk) {
        for (const id in this.skills) {
          const e = sk[id];
          if (e === undefined || e === null) continue;
          const s = this.skills[id];
          s.level = CRF_int(typeof e === 'object' ? e.level : e, 1, CRF_MAX_SKILL, 1);
          const sNeed = this._skillNeed[s.level];
          s.xp = s.level >= CRF_MAX_SKILL ? 0 : CRF_num(typeof e === 'object' ? e.xp : 0, 0, sNeed, 0);
          if (s.xp >= sNeed) s.xp = Math.max(0, sNeed - 1);
        }
      }

      // invested stat points
      let spent = 0;
      const st = d.stats && typeof d.stats === 'object' ? d.stats : null;
      if (st) {
        for (let i = 0; i < CRF_STAT_IDS.length; i++) {
          const id = CRF_STAT_IDS[i];
          this.statSpent[id] = CRF_int(st[id], 0, 9999, 0);
          spent += this.statSpent[id];
        }
        this._statsFromSave = true;
      }

      // points: saved values, or (older saves) derived from level and what was already spent
      let earned = 0;
      for (let l = 2; l <= this.level; l++) earned += CRF_engramPointsFor(l);
      this.statPoints = CRF_int(d.statPoints, 0, 9999, st ? Math.max(0, this.level - 1 - spent) : 0);
      this.engramPoints = CRF_int(d.engramPoints, 0, 99999, Math.max(0, earned - this.totalEngramPointsSpent()));

      const cr = d.crafted && typeof d.crafted === 'object' ? d.crafted : null;
      if (cr) {
        for (const id in cr) {
          const n = CRF_int(cr[id], 0, 1e9, 0);
          if (CRF_own(RECIPES, id) && n > 0) this.crafted[id] = n;
        }
      }

      if (this._statsFromSave) this._syncPlayerStats();
    }
    CRF_emit('xpChanged', 0);
  }
}
