/* ============================================================
   Pawville — neighbors.js
   4 deterministic AI neighbor pets (Mochi, Bramble, Yuzu,
   Pebble) built with the exact same svgRig factory. Visits,
   social actions (Wave, Share Treat, Play Tag, Give Gift),
   friendship hearts (0-5) and reciprocal thank-you gifts.
   ============================================================ */
(function () {
  'use strict';
  window.PAW = window.PAW || {};

  const VISIT_COOLDOWN_MS = 60 * 60 * 1000;      // 1 virtual hour between visits per neighbor
  const ACTION_COOLDOWN_MS = 10 * 60 * 1000;     // one social action per 10 virtual minutes
  const THANKS_COOLDOWN_MS = 45 * 60 * 1000;     // reciprocal gift window
  const VISIT_COINS = 12;

  // Deterministic neighbor definitions: unique palettes + outfits + houses.
  const NEIGHBORS = [
    {
      id: 'mochi', name: 'Mochi', pronouns: 'she/her', personality: 'dreamy',
      species: 'bunny', ears: 'loplong', tail: 'bob', pattern: 'solid',
      eyes: 'round', mouth: 'smile', eyeColor: 'violet', voice: 'soft',
      base: { h: 268, s: 30, l: 84 }, hat: 'leaf', outfit: null,
      favFood: 'star-cookie',
      house: { wall: '#F5E4F0', floor: '#D9B98C', door: '#C79BF0', roof: '#9A6AD8', label: 'Mochi' },
      likes: ['share-treat', 'gift'],
    },
    {
      id: 'bramble', name: 'Bramble', pronouns: 'he/him', personality: 'playful',
      species: 'fox', ears: 'pointy', tail: 'fluffy', pattern: 'tabby',
      eyes: 'almond', mouth: 'fang', eyeColor: 'amber', voice: 'bright',
      base: { h: 22, s: 78, l: 56 }, hat: null, outfit: 'striped-scarf',
      favFood: 'salmon-onigiri',
      house: { wall: '#F2E8DC', floor: '#B8CCD4', door: '#E8746A', roof: '#8B4A3A', label: 'Bramble' },
      likes: ['play-tag', 'share-treat'],
    },
    {
      id: 'yuzu', name: 'Yuzu', pronouns: 'they/them', personality: 'foodie',
      species: 'cat', ears: 'tufted', tail: 'ringed', pattern: 'calico',
      eyes: 'starry', mouth: 'cat', eyeColor: 'ocean', voice: 'squeaky',
      base: { h: 46, s: 85, l: 68 }, hat: 'red-bow-hat', outfit: null,
      favFood: 'honey-pancake',
      house: { wall: '#FFF4D6', floor: '#C9B79B', door: '#F5A623', roof: '#C97B4A', label: 'Yuzu' },
      likes: ['share-treat', 'gift'],
    },
    {
      id: 'pebble', name: 'Pebble', pronouns: 'he/him', personality: 'neat',
      species: 'redpanda', ears: 'rounded', tail: 'curled', pattern: 'spots',
      eyes: 'round', mouth: 'smile', eyeColor: 'moss', voice: 'cozy',
      base: { h: 200, s: 22, l: 48 }, hat: null, outfit: 'cozy-overalls',
      favFood: 'matcha-roll',
      house: { wall: '#E4EEF0', floor: '#A8B8A0', door: '#5B9350', roof: '#3F6B35', label: 'Pebble' },
      likes: ['gift', 'play-tag'],
    },
  ];

  const ACTIONS = [
    { id: 'wave', label: 'Wave', hearts: 1, xp: 6, coinTip: 0 },
    { id: 'share-treat', label: 'Share Treat', hearts: 1, xp: 10, coinTip: 0, consumesFood: true },
    { id: 'play-tag', label: 'Play Tag', hearts: 2, xp: 14, coinTip: 0, energy: 6 },
    { id: 'give-gift', label: 'Give Gift', hearts: 2, xp: 16, coinTip: 0, consumesAny: true },
  ];

  function hearts(state, id) { return state.friends[id] || 0; }

  function neighborDef(id) { return NEIGHBORS.find((n) => n.id === id) || null; }

  // Build a neighbor's SVG rig from the shared factory.
  function buildRig(def, size) {
    const built = PAW.svgRig.build({
      size: size || 160,
      uid: 'nb-' + def.id,
      pet: {
        name: def.name, species: def.species, ears: def.ears, tail: def.tail,
        pattern: def.pattern, eyes: def.eyes, mouth: def.mouth,
        eyeColor: def.eyeColor, voice: def.voice, personality: def.personality,
        favFood: def.favFood, base: def.base, hat: def.hat, outfit: def.outfit,
      },
      interactive: false,
    });
    built.api.setMood('Happy');
    return built;
  }

  function cooldownLeft(state, id, map, now) {
    const until = (state[map] || {})[id] || 0;
    return Math.max(0, Math.ceil((until - now) / 1000));
  }

  // Returns available actions with cooldown state for a visit.
  function availableActions(state, id) {
    const now = PAW.state.time.now();
    const visitLeft = cooldownLeft(state, id, 'visitCooldown', now);
    const actionLeft = cooldownLeft(state, id, 'actionCooldown', now);
    return ACTIONS.map((a) => {
      let ok = visitLeft <= 0 && actionLeft <= 0;
      let reason = '';
      if (visitLeft > 0) { ok = false; reason = 'Visit again in ' + fmt(visitLeft); }
      else if (actionLeft > 0) { ok = false; reason = 'Busy for ' + fmt(actionLeft); }
      if (ok && a.consumesFood) {
        // needs any food item
        const hasFood = Object.keys(state.inventory).some((k) => PAW.economy.CATALOG[k] && PAW.economy.CATALOG[k].cat === 'food');
        if (!hasFood) { ok = false; reason = 'Need a snack in your bag'; }
      }
      if (ok && a.consumesAny) {
        const hasItem = Object.keys(state.inventory).length > 0;
        if (!hasItem) { ok = false; reason = 'Need an item to gift'; }
      }
      if (ok && a.energy && state.needs.energy < a.energy) { ok = false; reason = 'Too sleepy (needs ' + a.energy + ' energy)'; }
      return Object.assign({}, a, { ok, reason });
    });
  }

  function fmt(s) {
    const m = Math.floor(s / 60), r = s % 60;
    return m > 0 ? m + 'm ' + r + 's' : r + 's';
  }

  // Perform a social action. Returns result info for the UI.
  function performAction(state, id, actionId) {
    const def = neighborDef(id);
    if (!def) return { ok: false, reason: 'Unknown neighbor' };
    const actions = availableActions(state, id);
    const a = actions.find((x) => x.id === actionId);
    if (!a) return { ok: false, reason: 'Unknown action' };
    if (!a.ok) return { ok: false, reason: a.reason };

    const now = PAW.state.time.now();
    const firstVisit = (state.visitCooldown[id] || 0) <= now;
    state.actionCooldown[id] = now + ACTION_COOLDOWN_MS;
    if (firstVisit) {
      state.visitCooldown[id] = now + VISIT_COOLDOWN_MS;
      state.stats.visits += 1;
    }

    let heartsGained = a.hearts;
    let consumed = null;
    let xpTag = 'social';

    if (a.id === 'share-treat') {
      // share the pet's favorite food if possible, else cheapest food
      const foods = Object.keys(state.inventory).filter((k) => PAW.economy.CATALOG[k] && PAW.economy.CATALOG[k].cat === 'food');
      foods.sort((x, y) => {
        const fx = PAW.economy.CATALOG[x], fy = PAW.economy.CATALOG[y];
        const fxFav = def.favFood === x ? -1 : 0, fyFav = def.favFood === y ? -1 : 0;
        return (fxFav - fyFav) || (fx.price - fy.price);
      });
      consumed = foods[0];
      PAW.economy.removeItem(state, consumed, 1);
      if (consumed === def.favFood) heartsGained += 1; // favorite food delight
    } else if (a.id === 'give-gift') {
      const items = Object.keys(state.inventory);
      // gift the least valuable non-stack item
      items.sort((x, y) => {
        const ix = PAW.economy.CATALOG[x], iy = PAW.economy.CATALOG[y];
        return (ix ? ix.price : 0) - (iy ? iy.price : 0);
      });
      consumed = items[0];
      PAW.economy.removeItem(state, consumed, 1);
    } else if (a.id === 'play-tag') {
      state.needs.energy = Math.max(0, state.needs.energy - a.energy);
      xpTag = 'play';
    }

    const before = hearts(state, id);
    state.friends[id] = Math.min(5, before + heartsGained);
    const gained = state.friends[id] - before;

    // earn visit coins on first visit of the window
    let coins = firstVisit ? VISIT_COINS : 0;

    const xp = PAW.state.addXP(state, a.xp, xpTag);

    // reciprocal thank-you gift chance grows with friendship
    let thanksGift = null;
    const thanksUntil = (state.thanksCooldown[id] || 0);
    if (now >= thanksUntil && Math.random() < 0.25 + state.friends[id] * 0.1) {
      state.thanksCooldown[id] = now + THANKS_COOLDOWN_MS;
      const pool = ['star-cookie', 'yarn-ball', 'crunchy-kibble', 'honey-pancake', 'paper-plane'];
      const gift = pool[(Math.random() * pool.length) | 0];
      PAW.economy.addItem(state, gift, 1);
      thanksGift = gift;
    }

    PAW.state.addCoins(state, coins);
    return {
      ok: true, action: a, heartsGained: gained, totalHearts: state.friends[id],
      coins, xp, consumed, thanksGift, firstVisit, def,
    };
  }

  PAW.neighbors = {
    NEIGHBORS, ACTIONS, VISIT_COINS,
    buildRig, hearts, neighborDef, availableActions, performAction,
  };
})();