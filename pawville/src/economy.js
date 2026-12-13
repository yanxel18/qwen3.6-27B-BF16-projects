/* ============================================================
   Pawville — economy.js
   Catalog of 32+ SVG items across 5 categories, shop purchase
   flow, inventory management, apparel equipping, furniture
   placement hooks, gifting, and daily login rewards.
   ============================================================ */
(function () {
  'use strict';
  window.PAW = window.PAW || {};

  /* -------- catalog -------- */

  const CATALOG = {
    // Food (8)
    'berry-tart':      { cat: 'food', name: 'Berry Tart',      price: 12, icon: '🥧', fill: '#E24B8A', hunger: 22, happiness: 4, xp: 8 },
    'salmon-onigiri':  { cat: 'food', name: 'Salmon Onigiri',  price: 15, icon: '🍙', fill: '#F5A17A', hunger: 26, happiness: 5, xp: 10 },
    'honey-pancake':   { cat: 'food', name: 'Honey Pancake',   price: 14, icon: '🥞', fill: '#F5C842', hunger: 24, happiness: 6, xp: 9 },
    'matcha-roll':     { cat: 'food', name: 'Matcha Roll',     price: 16, icon: '🍵', fill: '#8FBC6A', hunger: 20, happiness: 8, xp: 11 },
    'crunchy-kibble':  { cat: 'food', name: 'Crunchy Kibble',  price: 8,  icon: '🟤', fill: '#B08850', hunger: 18, happiness: 2, xp: 6 },
    'star-cookie':     { cat: 'food', name: 'Star Cookie',     price: 18, icon: '⭐', fill: '#FFD95B', hunger: 16, happiness: 12, xp: 14 },
    'warm-ramen':      { cat: 'food', name: 'Warm Ramen',      price: 22, icon: '🍜', fill: '#E8A855', hunger: 34, happiness: 7, xp: 15 },
    'golden-apple':    { cat: 'food', name: 'Golden Apple',    price: 30, icon: '🍎', fill: '#FFD700', hunger: 28, happiness: 15, xp: 20 },

    // Toys (6)
    'yarn-ball':       { cat: 'toy', name: 'Yarn Ball',        price: 20, icon: '🧶', fill: '#E24B6A' },
    'squeaky-duck':    { cat: 'toy', name: 'Squeaky Duck',     price: 18, icon: '🦆', fill: '#FFD95B' },
    'feather-wand':    { cat: 'toy', name: 'Feather Wand',     price: 24, icon: '🪶', fill: '#7FC7F0' },
    'paper-plane':     { cat: 'toy', name: 'Paper Plane',      price: 16, icon: '✈️', fill: '#D9E8F5' },
    'bubble-blower':   { cat: 'toy', name: 'Bubble Blower',    price: 28, icon: '🫧', fill: '#A8D8EA' },
    'mini-drum':       { cat: 'toy', name: 'Mini Drum',        price: 22, icon: '🥁', fill: '#C0392B' },

    // Apparel (6)
    'red-bow':         { cat: 'apparel', slot: 'hat',    name: 'Red Bow',         price: 25, icon: '🎀', fill: '#E24B4B' },
    'cozy-beanie':     { cat: 'apparel', slot: 'hat',    name: 'Cozy Beanie',     price: 30, icon: '🧢', fill: '#5BD68A' },
    'frog-hat':        { cat: 'apparel', slot: 'hat',    name: 'Frog Hat',        price: 35, icon: '🐸', fill: '#6DBB45' },
    'star-cape':       { cat: 'apparel', slot: 'outfit', name: 'Star Cape',       price: 50, icon: '🌟', fill: '#5B4BD6' },
    'round-glasses':   { cat: 'apparel', slot: 'hat',    name: 'Round Glasses',   price: 28, icon: '👓', fill: '#888' },
    'striped-scarf':   { cat: 'apparel', slot: 'outfit', name: 'Striped Scarf',   price: 32, icon: '🧣', fill: '#4E9BE0' },

    // Furniture & Decor (8)
    'plush-cushion':   { cat: 'decor', name: 'Plush Cushion',    price: 20, icon: '🛋️', fill: '#E8A87C', w: 1 },
    'potted-monstera': { cat: 'decor', name: 'Potted Monstera',  price: 25, icon: '🪴', fill: '#4A7C3F', w: 1 },
    'bookshelf':       { cat: 'decor', name: 'Bookshelf',        price: 45, icon: '📚', fill: '#8B6B4A', w: 2 },
    'tea-table':       { cat: 'decor', name: 'Tea Table',        price: 35, icon: '🫖', fill: '#C4956A', w: 2 },
    'lava-lamp':       { cat: 'decor', name: 'Lava Lamp',        price: 30, icon: '🔮', fill: '#E85D9A', w: 1 },
    'window-frame':    { cat: 'decor', wall: true, name: 'Window Frame', price: 40, icon: '🪟', fill: '#87CEEB', w: 2 },
    'cozy-rug':        { cat: 'decor', name: 'Cozy Rug',         price: 28, icon: '🟫', fill: '#D4956A', w: 3 },
    'gramophone':      { cat: 'decor', name: 'Gramophone',       price: 55, icon: '📻', fill: '#B8860B', w: 1 },

    // Dye & Pattern Packs (4)
    'pastel-trio':     { cat: 'pack', name: 'Pastel Trio',       price: 60, icon: '🎨', fill: '#FFB5C5', unlocks: ['pastel-swatch'] },
    'sunset-gradient': { cat: 'pack', name: 'Sunset Gradient',   price: 60, icon: '🌅', fill: '#FF8C42', unlocks: ['sunset-swatch'] },
    'calico-unlock':   { cat: 'pack', name: 'Calico Unlock',     price: 80, icon: '🐱', fill: '#F5A17A', unlocks: ['calico-pattern'] },
    'galaxy-stars':    { cat: 'pack', name: 'Galaxy Stars',      price: 100, icon: '✨', fill: '#2C1654', unlocks: ['star-pattern'] },
  };

  const CATEGORIES = ['food', 'toy', 'apparel', 'decor', 'pack'];
  const CAT_LABEL = { food: 'Food', toy: 'Toys', apparel: 'Apparel', decor: 'Decor', pack: 'Packs' };

  /* -------- inventory helpers -------- */

  function has(state, id, qty) {
    return (state.inventory[id] || 0) >= (qty || 1);
  }

  function addItem(state, id, qty) {
    state.inventory[id] = (state.inventory[id] || 0) + (qty || 1);
    if (state.owned.indexOf(id) < 0) state.owned.push(id);
  }

  function removeItem(state, id, qty) {
    if (!state.inventory[id]) return false;
    state.inventory[id] -= (qty || 1);
    if (state.inventory[id] <= 0) delete state.inventory[id];
    return true;
  }

  /* -------- shop -------- */

  function buy(state, id) {
    const item = CATALOG[id];
    if (!item) return { ok: false, reason: 'Unknown item' };
    if (state.coins < item.price) return { ok: false, reason: 'Not enough coins' };
    state.coins -= item.price;
    addItem(state, id, 1);
    return { ok: true, item };
  }

  /* -------- equip / unequip -------- */

  function equip(state, id) {
    const item = CATALOG[id];
    if (!item || item.cat !== 'apparel') return { ok: false, reason: 'Not an apparel item' };
    if (!has(state, id)) return { ok: false, reason: 'Not in inventory' };
    state.pet[item.slot] = id;
    return { ok: true };
  }

  function unequip(state, slot) {
    state.pet[slot] = null;
    return { ok: true };
  }

  /* -------- furniture placement -------- */

  function placeItem(state, placed) {
    // placed: { uid, item, room, x, y, flip, wall }
    state.placed.push(placed);
    return { ok: true };
  }

  function removePlacement(state, uid) {
    const idx = state.placed.findIndex((p) => p.uid === uid);
    if (idx < 0) return false;
    state.placed.splice(idx, 1);
    return true;
  }

  function getPlacements(state, room) {
    return state.placed.filter((p) => p.room === (room || state.room));
  }

  /* -------- gifting -------- */

  function giftTo(state, neighborId, itemId) {
    if (!has(state, itemId)) return { ok: false, reason: 'Item not in inventory' };
    removeItem(state, itemId, 1);
    return { ok: true };
  }

  /* -------- daily login -------- */

  function checkDailyLogin(state) {
    const S = PAW.state;
    return S.dailyLogin(state);
  }

  /* -------- public -------- */

  PAW.economy = {
    CATALOG, CATEGORIES, CAT_LABEL,
    has, addItem, removeItem,
    buy, equip, unequip,
    placeItem, removePlacement, getPlacements,
    giftTo, checkDailyLogin,
  };
})();