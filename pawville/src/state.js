/* ============================================================
   Pawville — state.js
   Canonical state schema, migrations, offline decay math,
   versioned localStorage persistence, JSON export/import.
   ============================================================ */
(function () {
  'use strict';
  window.PAW = window.PAW || {};

  const SAVE_KEY = 'pawville_save_v1';
  const VERSION = 1;
  const MAX_OFFLINE_MINUTES = 24 * 60; // offline decay capped at 24h elapsed

  // Per-minute drain rates
  const ACTIVE_DECAY = { hunger: 2.2, happiness: 1.8, hygiene: 1.4, energy: 1.2 };
  const OFFLINE_DECAY = { hunger: 0.25, happiness: 0.20, hygiene: 0.15 };
  const OFFLINE_ENERGY_REGEN = 1.2;   // +/min while away
  const SLEEP_ENERGY_REGEN = 18;      // +/min while asleep

  const PERSONALITIES = {
    playful: { label: 'Playful', decayMod: { happiness: 1.2 }, xpBonus: { play: 1.25, minigame: 1.15 } },
    foodie:  { label: 'Foodie',  decayMod: { hunger: 1.2 },    xpBonus: { eat: 1.3 } },
    neat:    { label: 'Neat',    decayMod: { hygiene: 0.75 },  xpBonus: { clean: 1.25 } },
    dreamy:  { label: 'Dreamy',  decayMod: { energy: 0.8 },    xpBonus: { sleep: 1.2, social: 1.15 } },
  };

  const ENUMS = {
    species: ['cat', 'dog', 'bunny', 'fox', 'redpanda'],
    ears: ['pointy', 'floppy', 'loplong', 'rounded', 'tufted'],
    tail: ['swishy', 'fluffy', 'bob', 'curled', 'ringed'],
    pattern: ['solid', 'tabby', 'spots', 'tuxedo', 'calico', 'star'],
    eyes: ['round', 'almond', 'starry', 'wink', 'sleepy'],
    mouth: ['smile', 'open', 'cat', 'fang'],
    eyeColor: ['amber', 'ocean', 'moss', 'violet'],
    voice: ['soft', 'bright', 'squeaky', 'cozy'],
    personality: ['playful', 'foodie', 'neat', 'dreamy'],
    room: ['living', 'kitchen', 'garden'],
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const pick = (v, list, d) => (list.indexOf(v) >= 0 ? v : d);

  // Virtual clock: debug fast-forward shifts cooldowns & decay consistently.
  const time = {
    offset: 0,
    now() { return Date.now() + time.offset; },
    advanceMinutes(n) { time.offset += n * 60000; },
  };

  function defaultPet() {
    return {
      name: 'Biscuit', pronouns: 'they/them',
      species: 'cat', ears: 'pointy', tail: 'swishy', pattern: 'solid',
      eyes: 'round', mouth: 'smile', eyeColor: 'amber',
      voice: 'soft', personality: 'playful', favFood: 'berry-tart',
      base: { h: 38, s: 82, l: 60 }, // Honey
      hat: null, outfit: null,
    };
  }

  function createDefault() {
    return {
      version: VERSION,
      createdAt: time.now(),
      lastTick: time.now(),
      pet: defaultPet(),
      needs: { hunger: 82, happiness: 74, hygiene: 78, energy: 88 },
      coins: 150,
      xp: 0,
      level: 1,
      streak: 0,
      lastLogin: null,
      room: 'living',
      sleeping: false,
      placed: [],        // { uid, item, room, x, y, flip }  x: 0..11 col, y: 0..3 row (floor) or wall slot 0..5
      inventory: {},     // itemId -> qty (food stacks; toys/apparel/decor/packs >= 1)
      owned: [],         // every acquired item id
      friends: {},       // neighborId -> hearts 0..5
      visitCooldown: {}, // neighborId -> virtual ms
      thanksCooldown: {},// neighborId -> virtual ms (reciprocal gift)
      actionCooldown: {},// neighborId -> virtual ms (one social action per visit window)
      settings: { muted: false },
      stats: { treatsFed: 0, gamesPlayed: 0, bathsGiven: 0, petsGiven: 0, visits: 0 },
    };
  }

  /* ---------------- leveling ---------------- */

  function xpForLevel(level) {
    return Math.round(60 * Math.pow(level, 1.35));
  }

  function addXP(state, amount, tag) {
    const p = PERSONALITIES[state.pet.personality];
    const bonus = p && p.xpBonus && p.xpBonus[tag] ? p.xpBonus[tag] : 1;
    const gained = Math.max(0, Math.round(amount * bonus));
    state.xp += gained;
    let levels = 0;
    let coinsEarned = 0;
    while (state.level < 30 && state.xp >= xpForLevel(state.level)) {
      state.xp -= xpForLevel(state.level);
      state.level += 1;
      levels += 1;
      const reward = state.level * 25;
      state.coins += reward;
      coinsEarned += reward;
    }
    if (state.level >= 30) state.xp = Math.min(state.xp, xpForLevel(30));
    return { gained, levels, coinsEarned };
  }

  function addCoins(state, amount) {
    state.coins = Math.max(0, Math.round(state.coins + amount));
    return state.coins;
  }

  /* ---------------- mood ---------------- */

  function moodOf(needs) {
    if (needs.energy < 10) return 'Sleepy';
    if (needs.hunger < 30) return 'Hungry';
    if (needs.hygiene < 35) return 'Grimy';
    const avg = (needs.hunger + needs.happiness + needs.hygiene + needs.energy) / 4;
    if (needs.happiness >= 80 && avg >= 70) return 'Ecstatic';
    if (needs.happiness >= 55) return 'Happy';
    if (needs.happiness >= 30) return 'Content';
    return 'Lonely';
  }

  /* ---------------- decay ---------------- */

  function drainNeeds(needs, minutes, opts) {
    opts = opts || {};
    const p = PERSONALITIES[opts.personality];
    const dm = (p && p.decayMod) || {};
    const sleepMult = opts.sleeping ? 0.3 : 1;
    const mult = (k) => (dm[k] || 1) * sleepMult;
    needs.hunger = clamp(needs.hunger - ACTIVE_DECAY.hunger * mult('hunger') * minutes, 0, 100);
    needs.happiness = clamp(needs.happiness - ACTIVE_DECAY.happiness * mult('happiness') * minutes, 0, 100);
    needs.hygiene = clamp(needs.hygiene - ACTIVE_DECAY.hygiene * mult('hygiene') * minutes, 0, 100);
    if (opts.sleeping) {
      needs.energy = clamp(needs.energy + SLEEP_ENERGY_REGEN * minutes, 0, 100);
    } else {
      needs.energy = clamp(needs.energy - ACTIVE_DECAY.energy * mult('energy') * minutes, 0, 100);
    }
    return needs;
  }

  // Apply elapsed time since last tick (called on load & periodically).
  function applyOffline(state) {
    const now = time.now();
    const elapsedMs = clamp(now - state.lastTick, 0, MAX_OFFLINE_MINUTES * 60000);
    state.lastTick = now;
    const minutes = elapsedMs / 60000;
    if (minutes <= 0) return 0;
    const n = state.needs;
    n.hunger = clamp(n.hunger - OFFLINE_DECAY.hunger * minutes, 0, 100);
    n.happiness = clamp(n.happiness - OFFLINE_DECAY.happiness * minutes, 0, 100);
    n.hygiene = clamp(n.hygiene - OFFLINE_DECAY.hygiene * minutes, 0, 100);
    n.energy = clamp(n.energy + OFFLINE_ENERGY_REGEN * minutes, 0, 100);
    return minutes;
  }

  /* ---------------- daily login / streak ---------------- */

  function dayKey(ms) {
    const d = new Date(ms);
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }

  function dailyLogin(state) {
    const now = time.now();
    const key = dayKey(now);
    if (state.lastLogin === key) return null;
    const yKey = dayKey(now - 86400000);
    state.streak = state.lastLogin === yKey ? state.streak + 1 : 1;
    const bonus = 50 + 10 * state.streak;
    state.coins += bonus;
    state.lastLogin = key;
    return { streak: state.streak, bonus };
  }

  /* ---------------- sanitizing / persistence ---------------- */

  function sanitizePet(raw) {
    const d = defaultPet();
    if (!raw || typeof raw !== 'object') return d;
    const b = raw.base && typeof raw.base === 'object' ? raw.base : {};
    return {
      name: String(raw.name || d.name).slice(0, 16) || d.name,
      pronouns: String(raw.pronouns || d.pronouns).slice(0, 24),
      species: pick(raw.species, ENUMS.species, d.species),
      ears: pick(raw.ears, ENUMS.ears, d.ears),
      tail: pick(raw.tail, ENUMS.tail, d.tail),
      pattern: pick(raw.pattern, ENUMS.pattern, d.pattern),
      eyes: pick(raw.eyes, ENUMS.eyes, d.eyes),
      mouth: pick(raw.mouth, ENUMS.mouth, d.mouth),
      eyeColor: pick(raw.eyeColor, ENUMS.eyeColor, d.eyeColor),
      voice: pick(raw.voice, ENUMS.voice, d.voice),
      personality: pick(raw.personality, ENUMS.personality, d.personality),
      favFood: String(raw.favFood || d.favFood).slice(0, 32),
      base: {
        h: ((num(b.h, d.base.h) % 360) + 360) % 360,
        s: clamp(num(b.s, d.base.s), 15, 90),
        l: clamp(num(b.l, d.base.l), 25, 92),
      },
      hat: raw.hat == null ? null : String(raw.hat).slice(0, 32),
      outfit: raw.outfit == null ? null : String(raw.outfit).slice(0, 32),
    };
  }

  function sanitize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const base = createDefault();
    const s = base;
    s.version = VERSION;
    s.createdAt = num(raw.createdAt, base.createdAt);
    s.lastTick = num(raw.lastTick, base.lastTick);
    s.pet = sanitizePet(raw.pet);
    const rn = raw.needs && typeof raw.needs === 'object' ? raw.needs : {};
    for (const k of ['hunger', 'happiness', 'hygiene', 'energy']) {
      s.needs[k] = clamp(num(rn[k], base.needs[k]), 0, 100);
    }
    s.coins = clamp(Math.round(num(raw.coins, base.coins)), 0, 9999999);
    s.level = clamp(Math.round(num(raw.level, 1)), 1, 30);
    s.xp = clamp(Math.round(num(raw.xp, 0)), 0, 999999);
    s.streak = clamp(Math.round(num(raw.streak, 0)), 0, 9999);
    s.lastLogin = typeof raw.lastLogin === 'string' ? raw.lastLogin.slice(0, 12) : null;
    s.room = pick(raw.room, ENUMS.room, base.room);
    s.sleeping = !!raw.sleeping;

    if (Array.isArray(raw.placed)) {
      s.placed = raw.placed.slice(0, 120).map((p, i) => ({
        uid: String(p && p.uid || 'u' + i).slice(0, 24),
        item: String(p && p.item || '').slice(0, 32),
        room: pick(p && p.room, ENUMS.room, 'living'),
        x: clamp(Math.round(num(p && p.x, 0)), 0, 11),
        y: clamp(Math.round(num(p && p.y, 0)), 0, 5),
        flip: !!p.flip,
        wall: !!(p && p.wall),
      }));
    }
    if (raw.inventory && typeof raw.inventory === 'object') {
      for (const k of Object.keys(raw.inventory).slice(0, 200)) {
        const v = Math.round(num(raw.inventory[k], 0));
        if (v > 0) s.inventory[String(k).slice(0, 32)] = clamp(v, 0, 999);
      }
    }
    if (Array.isArray(raw.owned)) {
      s.owned = Array.from(new Set(raw.owned.map((x) => String(x).slice(0, 32)))).slice(0, 200);
    }
    if (raw.friends && typeof raw.friends === 'object') {
      for (const k of Object.keys(raw.friends).slice(0, 16)) {
        s.friends[String(k).slice(0, 24)] = clamp(Math.round(num(raw.friends[k], 0)), 0, 5);
      }
    }
    for (const map of ['visitCooldown', 'thanksCooldown', 'actionCooldown']) {
      if (raw[map] && typeof raw[map] === 'object') {
        for (const k of Object.keys(raw[map]).slice(0, 16)) {
          s[map][String(k).slice(0, 24)] = num(raw[map][k], 0);
        }
      }
    }
    if (raw.settings && typeof raw.settings === 'object') {
      s.settings.muted = !!raw.settings.muted;
    }
    if (raw.stats && typeof raw.stats === 'object') {
      for (const k of Object.keys(base.stats)) {
        s.stats[k] = clamp(Math.round(num(raw.stats[k], 0)), 0, 999999);
      }
    }
    return s;
  }

  function load() {
    let raw = null;
    try {
      const txt = localStorage.getItem(SAVE_KEY);
      if (txt) raw = JSON.parse(txt);
    } catch (e) {
      raw = null;
    }
    const state = sanitize(raw) || createDefault();
    return state;
  }

  let wipedFlag = false;

  function save(state) {
    if (wipedFlag) return false; // never resurrect a wiped save (beforeunload guard)
    try {
      state.lastTick = time.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function wipe() {
    wipedFlag = true;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  }

  function exportJSON(state) {
    return JSON.stringify(state, null, 2);
  }

  function importJSON(text) {
    let raw;
    try {
      raw = JSON.parse(text);
    } catch (e) {
      throw new Error('Invalid JSON: ' + e.message);
    }
    const s = sanitize(raw);
    if (!s) throw new Error('Save file does not contain a Pawville state object.');
    return s;
  }

  PAW.state = {
    SAVE_KEY, VERSION, MAX_OFFLINE_MINUTES,
    ACTIVE_DECAY, OFFLINE_DECAY, OFFLINE_ENERGY_REGEN, SLEEP_ENERGY_REGEN,
    PERSONALITIES, ENUMS,
    clamp, time,
    createDefault, defaultPet, sanitize, sanitizePet,
    xpForLevel, addXP, addCoins, moodOf,
    drainNeeds, applyOffline, dailyLogin, dayKey,
    load, save, wipe, exportJSON, importJSON,
  };
})();