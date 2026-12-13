/* ============================================================
   Pawville — main.js
   Boot sequence, fixed-step rAF loop, input bindings, autosave,
   UI wiring (creator, shops, bag, rooms, visiting), and the
   window.__PAWVILLE__ debug/inspection handle.
   ============================================================ */
(function () {
  'use strict';
  const S = PAW.state;
  const E = PAW.economy;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  /* ---------------- boot state ---------------- */

  const state = S.load();
  const elapsedMin = S.applyOffline(state); // offline decay, capped at 24h

  // pet rig + animator
  const stage = $('#stage');
  let petBuilt = PAW.svgRig.build({ size: 320, pet: state.pet, uid: 'player', interactive: true });
  let petSvg = petBuilt.svg;
  let rig = petBuilt.api; // rig IS the API object: rig.nodes.*, rig.updateAppearance(), ...
  PAW.audio.setVoice(state.pet.voice);

  const animator = PAW.animator.create(petBuilt, {
    callbacks: {
      onChew() { PAW.audio.play('crunch'); },
      onBurst() { PAW.audio.play('chirp'); },
      onRinse() {
        state.needs.hygiene = S.clamp(state.needs.hygiene + 26, 0, 100);
        PAW.audio.play('splash');
        toast('Squeaky clean! +26 Hygiene');
        markDirty();
      },
    },
    onEvent(ev, data) {
      if (ev === 'eatDone') markDirty();
    },
  });

  // room
  const room = PAW.room.create(stage, state, {
    onEvent(ev, data) {
      if (ev === 'dustPop') {
        S.addCoins(state, data.coins);
        PAW.audio.play('coin');
        toast('Dust bunny cleaned! +' + data.coins + ' coins');
        updateHUD();
        markDirty();
      }
      if (ev === 'placementsChanged') markDirty();
      if (ev === 'itemSelect') renderDecorPanel();
    },
  });

  // mount the pet into the stage between floor and items layers
  function mountPet() {
    if (petSvg.parentNode) petSvg.parentNode.removeChild(petSvg);
    const g = el('g', { id: 'pet-mount', cursor: 'pointer' });
    g.appendChild(petSvg);
    petSvg.setAttribute('x', 0);
    petSvg.setAttribute('y', 0);
    room.layerItems.parentNode.insertBefore(g, room.layerDust);
    petMount = g;
    bindPetPointer();
  }
  let petMount = null;
  mountPet();

  function el(tag, attrs, parent) {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs || {}) if (attrs[k] != null) n.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(n);
    return n;
  }

  /* ---------------- minigames ---------------- */

  const mini = PAW.minigames.create({
    svg: stage,
    state,
    animator,
    audio: PAW.audio,
    toast,
    onScore() { updateHUD(); },
    onEnd(res) {
      if (res.aborted) { toast('Minigame stopped'); return; }
      const r = res.result;
      const xpRes = S.addXP(state, r.xp, 'minigame');
      S.addCoins(state, r.coins);
      PAW.audio.play('coin');
      toast(r.score > 0
        ? 'Score ' + r.score + '! +' + r.coins + ' coins, +' + xpRes.gained + ' XP'
        : 'Game over. +' + r.coins + ' coins, +' + xpRes.gained + ' XP');
      if (xpRes.levels > 0) levelUpFx(xpRes.levels);
      animator.setState('idle');
      updateHUD();
      markDirty();
    },
  });

  /* ---------------- needs tick ---------------- */

  let autosaveTimer = 0;
  let dirty = false;
  let lastWall = performance.now();
  let acc = 0;
  const STEP = 1 / 30; // fixed-step behavior loop (30 Hz)

  function markDirty() { dirty = true; }

  function tickNeeds() {
    const minutes = 1 / 60; // per real-time minute equivalent
    S.drainNeeds(state.needs, minutes, {
      personality: state.pet.personality,
      sleeping: state.sleeping || state.needs.energy <= 0,
    });
    // overfeed sigh
    if (state.needs.hunger > 95 && !overfedSigh) {
      overfedSigh = true;
      setTimeout(() => { overfedSigh = false; }, 60000);
      animator.burst('sweat', 1, 190, 120);
      toast(state.pet.name + ' lets out a cute "full tummy" sigh 🥱');
    }
    // auto-sleep when exhausted
    if (!state.sleeping && state.needs.energy < 10) {
      setSleep(true);
      toast(state.pet.name + ' flopped over asleep from exhaustion 💤');
    }
    // wake at full energy
    if (state.sleeping && state.needs.energy >= 100) {
      setSleep(false);
      toast(state.pet.name + ' woke up fully rested! ☀️');
    }
    // dirt overlay
    animator.dirtLayer(state.needs.hygiene < 35);
  }

  let overfedSigh = false;

  function setSleep(on) {
    state.sleeping = on;
    animator.sleep(on);
    room.setLampGlow(on || lampOn);
    $('#btn-sleep').classList.toggle('on', on);
    $('#btn-sleep').textContent = on ? '☀️ Wake' : '💤 Sleep';
    markDirty();
  }

  /* ---------------- main loop ---------------- */

  function frame(now) {
    const dt = Math.min(0.1, (now - lastWall) / 1000);
    lastWall = now;
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      step(STEP);
    }
    requestAnimationFrame(frame);
  }

  function step(dt) {
    // animator continuous + action states
    if (!mini.active) animator.tick(dt);
    else animator.tick(dt * 0.4); // keep breathing subtle during games
    mini.tick(dt);
    room.tickDust(dt);

    // needs tick every 1s of real time
    needAcc += dt;
    if (needAcc >= 1) {
      needAcc -= 1;
      tickNeeds();
      updateHUD();
    }

    // autosave every 5s if dirty
    autosaveTimer += dt;
    if (autosaveTimer >= 5 && dirty) {
      autosaveTimer = 0;
      dirty = false;
      S.save(state);
    }
  }
  let needAcc = 0;

  /* ---------------- HUD ---------------- */

  const MOOD_FACES = { Ecstatic: '😄', Happy: '🙂', Content: '😌', Hungry: '😋', Grimy: '😖', Sleepy: '😴', Lonely: '🥺' };

  function updateHUD() {
    const n = state.needs;
    for (const k of ['hunger', 'happiness', 'hygiene', 'energy']) {
      const bar = $('#bar-' + k);
      bar.style.width = Math.round(n[k]) + '%';
      bar.classList.toggle('low', n[k] < 30);
      bar.classList.toggle('mid', n[k] >= 30 && n[k] < 55);
      $('#val-' + k).textContent = Math.round(n[k]);
    }
    $('#coin-val').textContent = state.coins;
    $('#level-val').textContent = state.level;
    const need = S.xpForLevel(state.level);
    $('#xp-fill').style.width = Math.min(100, (state.xp / need) * 100) + '%';
    const mood = S.moodOf(state.needs);
    $('#mood-chip').textContent = (MOOD_FACES[mood] || '🙂') + ' ' + mood;
    $('#pet-name-chip').textContent = state.pet.name + ' · ' + state.pet.pronouns;
    animator.setMood(mood);
    const statLine = $('#stat-line');
    if (statLine) {
      statLine.textContent = 'treats ' + state.stats.treatsFed + ' · games ' + state.stats.gamesPlayed +
        ' · baths ' + state.stats.bathsGiven + ' · pets ' + state.stats.petsGiven + ' · visits ' + state.stats.visits;
    }
  }

  /* ---------------- toast ---------------- */

  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function levelUpFx(levels) {
    PAW.audio.play('levelup');
    animator.celebrate();
    toast('🎉 Level up! Now level ' + state.level + ' (+' + (levels * 25) + ' bonus coins)');
  }

  /* ---------------- pet pointer interactions ---------------- */

  let scrubbing = false;
  let scrubPos = null;
  let petHeld = false;

  function toSvgPoint(e) {
    const rect = stage.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width * 640,
      y: (e.clientY - rect.top) / rect.height * 320,
    };
  }

  function bindPetPointer() {
    if (!petMount) return;
    petMount.addEventListener('pointerdown', (e) => {
      if (mini.active) return;
      PAW.audio.unlock();
      const p = toSvgPoint(e);
      // head area => pet; body => scrub when wash mode
      if (washMode) {
        scrubbing = true;
        scrubPos = p;
        animator.washStart();
        PAW.audio.play('scrub');
        return;
      }
      petHeld = true;
      animator.pet(0);
      PAW.audio.play('purr');
      state.stats.petsGiven += 1;
      markDirty();
    });
    petMount.addEventListener('pointermove', (e) => {
      const p = toSvgPoint(e);
      animator.setPointer(p.x, p.y - 40);
      if (scrubbing) {
        const moved = Math.hypot(p.x - scrubPos.x, p.y - scrubPos.y);
        scrubPos = p;
        if (moved > 4) {
          PAW.audio.play('scrub');
          state.needs.hygiene = S.clamp(state.needs.hygiene + 0.4, 0, 100);
          markDirty();
        }
      }
    });
    const endHold = () => {
      if (petHeld) {
        petHeld = false;
        animator.petStop();
        // happiness from petting
        state.needs.happiness = S.clamp(state.needs.happiness + 6, 0, 100);
        S.addXP(state, 4, 'social');
        markDirty();
        updateHUD();
      }
      if (scrubbing) {
        scrubbing = false;
        animator.washStop();
        state.stats.bathsGiven += 1;
        markDirty();
      }
    };
    petMount.addEventListener('pointerup', endHold);
    petMount.addEventListener('pointerleave', endHold);
  }

  // global pointer for pupil tracking
  stage.addEventListener('pointermove', (e) => {
    const p = toSvgPoint(e);
    animator.setPointer(p.x, p.y);
    if (!petHeld && !scrubbing && !mini.active) {
      // walk on click (not on pet)
    }
  });

  stage.addEventListener('pointerdown', (e) => {
    PAW.audio.unlock();
    if (mini.active || petHeld || scrubbing) return;
    if (e.target.closest('#pet-mount')) return;
    if (e.target.closest('[data-prop]')) return;
    if (room.editMode) {
      // click empty grid cell to place selected inventory decor
      if (pendingPlace) tryPlaceAt(toSvgPoint(e));
      return;
    }
    // walk toward click
    const p = toSvgPoint(e);
    walkPetTo(p.x);
  });

  function walkPetTo(x) {
    if (state.sleeping) { toast(state.pet.name + ' is fast asleep 💤'); return; }
    const dir = x > 320 ? 1 : -1;
    animator.setFacing(dir);
    animator.walkTo(x, 0);
    // distance-based arrival
    const startX = currentPetX();
    const dist = Math.abs(x - startX);
    const dur = Math.max(0.4, dist / 220);
    clearTimeout(walkTimer);
    walkTimer = setTimeout(() => {
      animator.stopWalk();
      markDirty();
    }, dur * 1000);
    PAW.audio.play('swoosh');
  }
  let walkTimer = 0;

  function currentPetX() {
    // pet mounts at fixed position; treat as center
    return 320;
  }

  /* ---------------- room props ---------------- */

  stage.addEventListener('click', (e) => {
    const prop = e.target.closest('[data-prop]');
    if (!prop) return;
    PAW.audio.unlock();
    const kind = prop.getAttribute('data-prop');
    if (kind === 'lamp') {
      lampOn = !lampOn;
      room.setLampGlow(lampOn || state.sleeping);
      PAW.audio.play('click');
      if (!lampOn && state.sleeping) setSleep(false);
      markDirty();
    } else if (kind === 'fridge') {
      openFeedPicker('kitchen');
    } else if (kind === 'shower') {
      room.showShower(true);
      PAW.audio.play('splash');
      setTimeout(() => room.showShower(false), 1800);
      state.needs.hygiene = S.clamp(state.needs.hygiene + 30, 0, 100);
      state.stats.bathsGiven += 1;
      toast('Refreshing shower! +30 Hygiene');
      updateHUD();
      markDirty();
    } else if (kind === 'window') {
      toast('What a view today! 🪟');
    } else if (kind === 'planter') {
      PAW.audio.play('sparkle');
      animator.burst('sparkle', 4, 330, 200);
    }
  });
  let lampOn = false;

  /* ---------------- tabs ---------------- */

  $$('#tabs .tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      PAW.audio.unlock();
      PAW.audio.play('click');
      $$('#tabs .tab').forEach((b) => b.classList.toggle('on' === 'x', false));
      $$('#tabs .tab').forEach((b) => b.classList.toggle('active', b === btn));
      $$('.panel').forEach((p) => p.classList.toggle('active', p.id === 'panel-' + btn.dataset.tab));
      if (btn.dataset.tab === 'shop') renderShop();
      if (btn.dataset.tab === 'bag') renderBag();
      if (btn.dataset.tab === 'save') renderSavePanel();
    });
  });

  /* ---------------- pet creator ---------------- */

  const SEG_OPTIONS = {
    species: [['cat', 'Cat'], ['dog', 'Dog'], ['bunny', 'Bunny'], ['fox', 'Fox'], ['redpanda', 'Red Panda']],
    ears: [['pointy', 'Pointy'], ['floppy', 'Floppy'], ['loplong', 'Lop Long'], ['rounded', 'Rounded'], ['tufted', 'Tufted']],
    tail: [['swishy', 'Swishy Long'], ['fluffy', 'Fluffy Plume'], ['bob', 'Bobtail'], ['curled', 'Curled'], ['ringed', 'Ringed']],
    pattern: [['solid', 'Solid'], ['tabby', 'Tabby'], ['spots', 'Polka Spots'], ['tuxedo', 'Tuxedo'], ['calico', 'Calico'], ['star', 'Galaxy Stars']],
    eyes: [['round', 'Round'], ['almond', 'Almond'], ['starry', 'Starry'], ['wink', 'Wink'], ['sleepy', 'Sleepy']],
    mouth: [['smile', 'Smile'], ['open', 'Open'], ['cat', 'Cat Mouth'], ['fang', 'Fang']],
    eyeColor: [['amber', 'Amber'], ['ocean', 'Ocean'], ['moss', 'Moss'], ['violet', 'Violet']],
    voice: [['soft', 'Soft'], ['bright', 'Bright'], ['squeaky', 'Squeaky'], ['cozy', 'Cozy']],
    personality: [['playful', 'Playful'], ['foodie', 'Foodie'], ['neat', 'Neat'], ['dreamy', 'Dreamy']],
    hat: [[null, 'None'], ['cozy-beanie', 'Cozy Beanie'], ['crown', 'Crown'], ['red-bow-hat', 'Bow'], ['leaf', 'Leaf'], ['glasses', 'Glasses']],
    outfit: [[null, 'None'], ['star-cape', 'Star Cape'], ['red-bow', 'Red Bow'], ['striped-scarf', 'Striped Scarf'], ['cozy-overalls', 'Overalls']],
  };

  function buildSeg(key) {
    const host = $('#seg-' + key);
    host.textContent = '';
    SEG_OPTIONS[key].forEach((opt) => {
      const b = document.createElement('button');
      b.textContent = opt[1];
      b.dataset.val = String(opt[0]);
      b.classList.toggle('on', String(state.pet[key]) === String(opt[0]));
      b.addEventListener('click', () => {
        PAW.audio.unlock();
        PAW.audio.play('pop');
        state.pet[key] = opt[0];
        if (key === 'voice') PAW.audio.setVoice(opt[0]);
        applyPetChange(key === 'base' ? 'palette' : 'all');
        buildSeg(key);
        markDirty();
        updateHUD();
      });
      host.appendChild(b);
    });
  }

  function buildSwatches() {
    const host = $('#swatch-grid');
    host.textContent = '';
    const ownedPacks = state.owned.filter((id) => E.CATALOG[id] && E.CATALOG[id].cat === 'pack');
    const packsOwned = ownedPacks.length;
    const list = PAW.palette.allSwatches(packsOwned ? ['pastel-trio', 'sunset-gradient'].slice(0, 0) : []);
    // show base 18 + pack unlocks when owned
    let all = PAW.palette.SWATCHES.slice();
    if (state.owned.indexOf('pastel-trio') >= 0) all = all.concat(PAW.palette.swatchForPack('pastel-trio'));
    if (state.owned.indexOf('sunset-gradient') >= 0) all = all.concat(PAW.palette.swatchForPack('sunset-gradient'));
    all.forEach((sw) => {
      const d = document.createElement('div');
      d.className = 'swatch';
      d.title = sw.name;
      d.style.background = 'hsl(' + sw.h + ' ' + sw.s + '% ' + sw.l + '%)';
      const cur = state.pet.base;
      if (Math.abs(cur.h - sw.h) < 2 && Math.abs(cur.s - sw.s) < 3 && Math.abs(cur.l - sw.l) < 3) d.classList.add('on');
      d.addEventListener('click', () => {
        PAW.audio.unlock();
        PAW.audio.play('pop');
        state.pet.base = { h: sw.h, s: sw.s, l: sw.l };
        applyPetChange('palette');
        buildSwatches();
        syncSliders();
        markDirty();
      });
      host.appendChild(d);
    });
  }

  function syncSliders() {
    $('#sl-h').value = Math.round(state.pet.base.h);
    $('#sl-s').value = Math.round(state.pet.base.s);
    $('#sl-l').value = Math.round(state.pet.base.l);
    $('#sl-h-v').textContent = Math.round(state.pet.base.h);
    $('#sl-s-v').textContent = Math.round(state.pet.base.s);
    $('#sl-l-v').textContent = Math.round(state.pet.base.l);
  }

  ['h', 's', 'l'].forEach((k) => {
    $('#sl-' + k).addEventListener('input', () => {
      state.pet.base[k] = parseFloat($('#sl-' + k).value);
      syncSliders();
      applyPetChange('palette');
      markDirty();
    });
  });

  function applyPetChange(kind) {
    if (kind === 'palette') {
      rig.updatePalette(state.pet);
    } else {
      rig.updateAppearance(state.pet);
      PAW.audio.setVoice(state.pet.voice);
    }
    petSvg.setAttribute('aria-label', state.pet.name + ' the ' + state.pet.species);
    updateHUD();
  }

  function buildCreator() {
    $('#in-name').value = state.pet.name;
    $('#in-pronouns').value = state.pet.pronouns;
    Object.keys(SEG_OPTIONS).forEach(buildSeg);
    buildSwatches();
    syncSliders();
    // favorite food select
    const sel = $('#sel-favFood');
    sel.textContent = '';
    Object.values(E.CATALOG).filter((i) => i.cat === 'food').forEach((f) => {
      const id = Object.keys(E.CATALOG).find((k) => E.CATALOG[k] === f);
      const o = document.createElement('option');
      o.value = id;
      o.textContent = f.name;
      sel.appendChild(o);
    });
    sel.value = state.pet.favFood;
    sel.addEventListener('change', () => {
      state.pet.favFood = sel.value;
      markDirty();
    });
    $('#in-name').addEventListener('input', () => {
      state.pet.name = $('#in-name').value.slice(0, 16) || 'Biscuit';
      applyPetChange('palette');
      markDirty();
    });
    $('#in-pronouns').addEventListener('input', () => {
      state.pet.pronouns = $('#in-pronouns').value.slice(0, 24);
      markDirty();
    });
  }

  /* ---------------- shops ---------------- */

  let shopCat = 'food';

  function renderShopCats() {
    const host = $('#shop-cats');
    host.textContent = '';
    E.CATEGORIES.forEach((cat) => {
      const b = document.createElement('button');
      b.className = 'shop-cat' + (cat === shopCat ? ' on' : '');
      b.textContent = E.CAT_LABEL[cat];
      b.addEventListener('click', () => { shopCat = cat; PAW.audio.play('click'); renderShop(); });
      host.appendChild(b);
    });
  }

  function renderShop() {
    renderShopCats();
    const host = $('#shop-grid');
    host.textContent = '';
    Object.keys(E.CATALOG).filter((id) => E.CATALOG[id].cat === shopCat).forEach((id) => {
      const item = E.CATALOG[id];
      const owned = state.owned.indexOf(id) >= 0 && (item.cat !== 'food');
      const card = document.createElement('div');
      card.className = 'shop-item' + (state.coins < item.price ? ' cant' : '') + (owned ? ' owned-mark' : '');
      card.innerHTML = '<span class="ic">' + item.icon + '</span><span>' + item.name + '</span>' +
        '<span class="price">🪙 ' + item.price + '</span>' + (owned ? '<span class="qty">owned</span>' : '');
      card.addEventListener('click', () => {
        PAW.audio.unlock();
        if (owned && item.cat !== 'food' && item.cat !== 'pack') {
          toast('Already owned — check your Bag 🎒');
          return;
        }
        const res = E.buy(state, id);
        if (!res.ok) {
          PAW.audio.play('buzz');
          toast(res.reason);
          return;
        }
        PAW.audio.play('coin');
        toast('Bought ' + item.name + '!');
        if (item.cat === 'pack') {
          toast('🎨 New colors & patterns unlocked in the Pet tab!');
          buildSwatches();
        }
        updateHUD();
        renderShop();
        markDirty();
      });
      host.appendChild(card);
    });
  }

  /* ---------------- bag ---------------- */

  function renderBag() {
    const host = $('#bag-list');
    host.textContent = '';
    const groups = { food: [], toy: [], apparel: [], decor: [], pack: [] };
    Object.keys(state.inventory).forEach((id) => {
      const item = E.CATALOG[id];
      if (item) groups[item.cat].push(id);
    });
    const labels = { food: 'Snacks', toy: 'Toys', apparel: 'Apparel', decor: 'Furniture', pack: 'Unlocks' };
    let any = false;
    Object.keys(groups).forEach((cat) => {
      if (!groups[cat].length) return;
      any = true;
      const sec = document.createElement('div');
      sec.className = 'bag-section';
      const h = document.createElement('h4');
      h.textContent = labels[cat];
      sec.appendChild(h);
      const row = document.createElement('div');
      row.className = 'item-row';
      groups[cat].forEach((id) => {
        const item = E.CATALOG[id];
        const qty = state.inventory[id];
        const card = document.createElement('div');
        card.className = 'item-card';
        const equipped = (item.cat === 'apparel' && state.pet[item.slot] === id);
        if (equipped) card.classList.add('equipped');
        card.innerHTML = '<span class="ic">' + item.icon + '</span><span>' + item.name + '</span>' +
          (qty > 1 ? '<span class="qty">x' + qty + '</span>' : '') +
          (equipped ? '<span class="qty">worn ✓</span>' : '');
        card.addEventListener('click', () => bagItemAction(id, item));
        row.appendChild(card);
      });
      sec.appendChild(row);
      host.appendChild(sec);
    });
    if (!any) {
      host.innerHTML = '<p class="bag-empty">Your bag is empty. Visit the Shop! 🛍️</p>';
    }
  }

  function bagItemAction(id, item) {
    PAW.audio.unlock();
    if (item.cat === 'food') {
      feedItem(id);
    } else if (item.cat === 'apparel') {
      if (state.pet[item.slot] === id) {
        E.unequip(state, item.slot);
        toast('Took off the ' + item.name);
      } else {
        E.equip(state, id);
        PAW.audio.play('sparkle');
        toast(state.pet.name + ' loves the ' + item.name + '!');
        S.addXP(state, 3, 'social');
      }
      applyPetChange('all');
      buildCreator();
    } else if (item.cat === 'toy') {
      tossToy(id);
    } else if (item.cat === 'decor') {
      enterDecorMode(id);
    } else if (item.cat === 'pack') {
      toast('Already unlocked — find the new options in the Pet tab! 🎨');
      buildSwatches();
    }
    renderBag();
    updateHUD();
    markDirty();
  }

  /* ---------------- feeding ---------------- */

  function openFeedPicker() {
    const panel = $('#context-panel');
    panel.classList.remove('hidden');
    panel.textContent = '';
    const h = document.createElement('p');
    h.className = 'hint';
    h.textContent = 'Pick a snack to feed ' + state.pet.name + ' (favorite foods give a 1.5x happiness bonus):';
    h.style.margin = '0 0 8px';
    h.style.fontSize = '0.82rem';
    panel.appendChild(h);
    const row = document.createElement('div');
    row.className = 'item-row';
    const foods = Object.keys(state.inventory).filter((id) => E.CATALOG[id] && E.CATALOG[id].cat === 'food');
    if (!foods.length) {
      row.innerHTML = '<p class="bag-empty">No snacks in your bag — buy some in the Shop!</p>';
    }
    foods.forEach((id) => {
      const item = E.CATALOG[id];
      const fav = state.pet.favFood === id;
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = '<span class="ic">' + item.icon + '</span><span>' + item.name + '</span>' +
        '<span class="qty">x' + state.inventory[id] + (fav ? ' ★fav' : '') + '</span>';
      card.addEventListener('click', () => { closePanel(); feedItem(id); });
      row.appendChild(card);
    });
    panel.appendChild(row);
  }

  function feedItem(id) {
    const item = E.CATALOG[id];
    if (!item || !E.has(state, id)) { toast('No ' + (item ? item.name : 'item') + ' left!'); return; }
    if (state.sleeping) { toast(state.pet.name + ' is asleep 💤'); return; }
    E.removeItem(state, id, 1);
    const fav = state.pet.favFood === id;
    const hungerGain = item.hunger * (state.needs.hunger > 95 ? 0.4 : 1);
    state.needs.hunger = S.clamp(state.needs.hunger + hungerGain, 0, 100);
    state.needs.happiness = S.clamp(state.needs.happiness + item.happiness * (fav ? 1.5 : 1), 0, 100);
    state.stats.treatsFed += 1;
    const xpRes = S.addXP(state, item.xp, 'eat');
    if (xpRes.levels > 0) levelUpFx(xpRes.levels);
    // spawn the food node, then animate eat
    const foodNode = el('g', { transform: 'translate(250,150)' });
    el('circle', { cx: 0, cy: 0, r: 13, fill: item.fill, stroke: PAW.svgRig.INK, 'stroke-width': 2.6 }, foodNode);
    el('text', { x: 0, y: 5, 'text-anchor': 'middle', 'font-size': 14 }, foodNode).textContent = item.icon;
    foodNode.dataset.sx = '250';
    foodNode.dataset.sy = '150';
    animator.eat(foodNode);
    PAW.audio.play('crunch');
    toast((fav ? '★ Favorite food! ' : '') + item.name + ' yum! +' + Math.round(hungerGain) + ' Hunger');
    updateHUD();
    markDirty();
  }

  /* ---------------- toys ---------------- */

  function tossToy(id) {
    const item = E.CATALOG[id];
    if (!item) return;
    if (state.sleeping) { toast(state.pet.name + ' is asleep 💤'); return; }
    const toy = el('g', { transform: 'translate(420,240)' });
    el('circle', { cx: 0, cy: 0, r: 12, fill: item.fill, stroke: PAW.svgRig.INK, 'stroke-width': 2.6 }, toy);
    el('text', { x: 0, y: 5, 'text-anchor': 'middle', 'font-size': 13 }, toy).textContent = item.icon;
    room.layerItems.appendChild(toy);
    PAW.audio.play('bounce');
    let t = 0;
    const bounce = () => {
      t += 0.03;
      const y = 240 - Math.abs(Math.sin(t * 3)) * 90 * Math.max(0, 1 - t * 0.4);
      toy.setAttribute('transform', 'translate(' + (420 - t * 30) + ',' + y.toFixed(1) + ') rotate(' + (t * 200).toFixed(0) + ')');
      if (t < 3) requestAnimationFrame(bounce);
      else if (toy.parentNode) toy.parentNode.removeChild(toy);
    };
    requestAnimationFrame(bounce);
    animator.setState('play');
    setTimeout(() => {
      state.needs.happiness = S.clamp(state.needs.happiness + 12, 0, 100);
      const xpRes = S.addXP(state, 8, 'play');
      if (xpRes.levels > 0) levelUpFx(xpRes.levels);
      updateHUD();
      markDirty();
    }, 1400);
    toast('Played with the ' + item.name + '!');
  }

  /* ---------------- decorating ---------------- */

  let pendingPlace = null; // inventory decor id awaiting placement
  let decorSelUid = null;

  function enterDecorMode(inventoryId) {
    const on = !room.editMode || pendingPlace || inventoryId;
    room.setEditMode(true);
    $('#btn-decorate').classList.add('on');
    pendingPlace = inventoryId || null;
    renderDecorPanel();
    if (inventoryId) toast('Tap a grid cell to place the ' + E.CATALOG[inventoryId].name);
  }

  function exitDecorMode() {
    room.setEditMode(false);
    $('#btn-decorate').classList.remove('on');
    pendingPlace = null;
    closePanel();
  }

  function tryPlaceAt(p) {
    // floor slots are y>=250; wall slots y<250
    const wall = p.y < 230;
    let col, row;
    if (wall) {
      col = Math.max(0, Math.min(PAW.room.WALL_SLOTS - 1, Math.round((p.x - 104) / PAW.room.WALL_CELL_W || 0)));
      col = Math.max(0, Math.min(5, Math.floor((p.x - 56) / 48)));
    } else {
      col = Math.max(0, Math.min(PAW.room.FLOOR_COLS - 1, Math.floor((p.x - 27) / 26)));
      row = Math.max(0, Math.min(PAW.room.FLOOR_ROWS - 1, Math.floor((p.y - 241) / 18)));
    }
    if (!pendingPlace) return;
    const id = pendingPlace;
    if (!E.has(state, id)) return;
    // consume from "shelf" — furniture stays owned; placement is what matters
    const uid = 'pl' + Date.now().toString(36) + Math.floor(Math.random() * 999);
    E.placeItem(state, { uid, item: id, room: room.room, x: col, y: wall ? 0 : row, flip: false, wall });
    E.removeItem(state, id, 1);
    PAW.audio.play('pop');
    room.renderPlacements();
    pendingPlace = null;
    renderDecorPanel();
    updateHUD();
    markDirty();
  }

  function renderDecorPanel() {
    const panel = $('#context-panel');
    if (!room.editMode) { panel.classList.add('hidden'); return; }
    panel.classList.remove('hidden');
    panel.textContent = '';
    const h = document.createElement('p');
    h.style.cssText = 'margin:0 0 8px;font-size:0.82rem';
    h.innerHTML = pendingPlace
      ? '📍 Tap a grid cell to place <b>' + E.CATALOG[pendingPlace].name + '</b> (wall slots are above the floor).'
      : '🛠️ Decorating: tap furniture to select, arrow keys to nudge, <b>F</b> to flip. Drag placements by tapping then clicking a cell.';
    panel.appendChild(h);
    const row = document.createElement('div');
    row.className = 'item-row';
    // owned decor available to place
    const decor = Object.keys(state.inventory).filter((id) => E.CATALOG[id] && E.CATALOG[id].cat === 'decor');
    decor.forEach((id) => {
      const item = E.CATALOG[id];
      const card = document.createElement('div');
      card.className = 'item-card' + (pendingPlace === id ? ' equipped' : '');
      card.innerHTML = '<span class="ic">' + item.icon + '</span><span>' + item.name + '</span><span class="qty">x' + state.inventory[id] + '</span>';
      card.addEventListener('click', () => { pendingPlace = id; renderDecorPanel(); });
      row.appendChild(card);
    });
    if (!decor.length) {
      row.innerHTML = '<p class="bag-empty">No furniture in your bag. Buy Decor in the Shop!</p>';
    }
    panel.appendChild(row);
    // selected placement controls
    const sel = room.findPlacement(room.selectedUid);
    if (sel) {
      const ctl = document.createElement('div');
      ctl.className = 'btn-row';
      ctl.style.marginTop = '8px';
      const info = document.createElement('span');
      info.style.cssText = 'font-size:0.8rem;align-self:center';
      info.textContent = 'Selected: ' + (E.CATALOG[sel.item] ? E.CATALOG[sel.item].name : sel.item) +
        (sel.wall ? ' (wall)' : ' (floor ' + sel.x + ',' + sel.y + ')');
      ctl.appendChild(info);
      const flipB = document.createElement('button');
      flipB.className = 'btn';
      flipB.textContent = '🔄 Flip';
      flipB.addEventListener('click', () => { room.flipSelected(); PAW.audio.play('click'); });
      ctl.appendChild(flipB);
      const backB = document.createElement('button');
      backB.className = 'btn';
      backB.textContent = '📦 Return to storage';
      backB.addEventListener('click', () => {
        E.addItem(state, sel.item, 1);
        room.returnToStorage(sel.uid);
        toast('Returned to your bag');
        renderDecorPanel();
        renderBag();
        markDirty();
      });
      ctl.appendChild(backB);
      panel.appendChild(ctl);
    }
    const doneB = document.createElement('button');
    doneB.className = 'btn';
    doneB.style.marginTop = '8px';
    doneB.textContent = '✅ Done decorating';
    doneB.addEventListener('click', exitDecorMode);
    panel.appendChild(doneB);
  }

  // arrow-key nudging for selected furniture
  window.addEventListener('keydown', (e) => {
    if (!room.editMode || !room.selectedUid) return;
    let dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = -1;
    else if (e.key === 'ArrowRight') dx = 1;
    else if (e.key === 'ArrowUp') dy = -1;
    else if (e.key === 'ArrowDown') dy = 1;
    else if (e.key === 'f' || e.key === 'F') { room.flipSelected(); return; }
    else return;
    e.preventDefault();
    room.nudgeSelected(dx, dy);
  });

  /* ---------------- visiting neighbors ---------------- */

  function openVisitMenu() {
    const panel = $('#context-panel');
    panel.classList.remove('hidden');
    panel.textContent = '';
    const h = document.createElement('p');
    h.style.cssText = 'margin:0 0 8px;font-size:0.82rem';
    h.textContent = '🏡 Who should ' + state.pet.name + ' visit today?';
    panel.appendChild(h);
    const grid = document.createElement('div');
    grid.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap';
    PAW.neighbors.NEIGHBORS.forEach((def) => {
      const card = document.createElement('div');
      card.className = 'item-card';
      card.style.width = '110px';
      const hearts = PAW.neighbors.hearts(state, def.id);
      card.innerHTML = '<span class="ic">' + neighborEmoji(def) + '</span><span>' + def.name + '</span>' +
        '<span class="qty">' + '♥'.repeat(hearts) + '♡'.repeat(5 - hearts) + '</span>';
      card.addEventListener('click', () => openVisit(def.id));
      grid.appendChild(card);
    });
    panel.appendChild(grid);
  }

  function neighborEmoji(def) {
    return { mochi: '🐰', bramble: '🦊', yuzu: '🐱', pebble: '🐼' }[def.id] || '🐾';
  }

  let visitOverlay = null;

  function openVisit(id) {
    const def = PAW.neighbors.neighborDef(id);
    if (!def) return;
    closePanel();
    if (visitOverlay) { visitOverlay.remove(); visitOverlay = null; }

    const overlay = el('g', { id: 'visit-overlay' }, stage);
    visitOverlay = overlay;
    el('rect', { x: 0, y: 0, width: 640, height: 320, fill: 'rgba(43,35,48,0.55)' }, overlay);
    const card = el('g', { transform: 'translate(120,40)' }, overlay);
    el('rect', { x: 0, y: 0, width: 400, height: 240, rx: 16, fill: '#FFFDF8', stroke: PAW.svgRig.INK, 'stroke-width': 3 }, card);
    // house backdrop
    const hs = def.house;
    el('rect', { x: 20, y: 20, width: 120, height: 90, rx: 8, fill: hs.wall, stroke: PAW.svgRig.INK, 'stroke-width': 2.4 }, card);
    el('path', { d: 'M14,26 L80,0 L146,26 Z', fill: hs.roof, stroke: PAW.svgRig.INK, 'stroke-width': 2.4, 'stroke-linejoin': 'round' }, card);
    el('rect', { x: 62, y: 66, width: 34, height: 44, rx: 4, fill: hs.door, stroke: PAW.svgRig.INK, 'stroke-width': 2.4 }, card);
    el('circle', { cx: 88, cy: 88, r: 3, fill: '#FFD95B' }, card);

    el('text', { x: 160, y: 40, 'font-size': 18, 'font-weight': 800, fill: PAW.svgRig.INK, 'font-family': 'system-ui, sans-serif' }, card)
      .textContent = def.name + ' · ' + def.pronouns;
    const hearts = PAW.neighbors.hearts(state, id);
    el('text', { x: 160, y: 64, 'font-size': 15, fill: '#E24B8A', 'font-family': 'system-ui, sans-serif' }, card)
      .textContent = '♥'.repeat(hearts) + '♡'.repeat(5 - hearts) + '  friendship';
    el('text', { x: 160, y: 86, 'font-size': 12, fill: '#6B5F75', 'font-family': 'system-ui, sans-serif' }, card)
      .textContent = 'Personality: ' + S.PERSONALITIES[def.personality].label + ' · Loves: ' + def.favFood.replace('-', ' ');

    // neighbor rig (small)
    const rigBuilt = PAW.neighbors.buildRig(def, 130);
    const rigWrap = el('g', { transform: 'translate(258,96) scale(0.42)' }, card);
    rigWrap.appendChild(rigBuilt.svg);
    rigBuilt.api.setMood('Happy');

    // action buttons
    const actions = PAW.neighbors.availableActions(state, id);
    actions.forEach((a, i) => {
      const bx = 20 + (i % 2) * 185;
      const by = 130 + Math.floor(i / 2) * 44;
      const bg = el('g', { transform: 'translate(' + bx + ',' + by + ')', cursor: a.ok ? 'pointer' : 'not-allowed', opacity: a.ok ? 1 : 0.45 }, card);
      el('rect', { x: 0, y: 0, width: 175, height: 36, rx: 10, fill: a.ok ? '#FBEBC8' : '#EEE', stroke: PAW.svgRig.INK, 'stroke-width': 2 }, bg);
      el('text', { x: 12, y: 23, 'font-size': 13, 'font-weight': 700, fill: PAW.svgRig.INK, 'font-family': 'system-ui, sans-serif' }, bg)
        .textContent = a.label + (a.ok ? '' : ' — ' + a.reason);
      if (a.ok) {
        bg.addEventListener('click', () => {
          const res = PAW.neighbors.performAction(state, id, a.id);
          if (!res.ok) { toast(res.reason); return; }
          PAW.audio.play(res.action.id === 'play-tag' ? 'chirp' : 'chime');
          let msg = def.name + ' enjoyed the ' + res.action.label.toLowerCase() + '!';
          if (res.heartsGained > 0) msg += ' +' + res.heartsGained + ' ♥';
          if (res.coins) msg += ' +' + res.coins + ' coins';
          if (res.thanksGift) {
            const g = E.CATALOG[res.thanksGift];
            msg += ' 🎁 ' + def.name + ' sent a thank-you ' + (g ? g.name : res.thanksGift) + '!';
          }
          toast(msg);
          closeVisit();
          updateHUD();
          markDirty();
        });
      }
    });

    const closeB = el('g', { transform: 'translate(340,200)', cursor: 'pointer' }, card);
    el('rect', { x: 0, y: 0, width: 44, height: 28, rx: 8, fill: '#E24B6A', stroke: PAW.svgRig.INK, 'stroke-width': 2 }, closeB);
    el('text', { x: 22, y: 19, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 800, fill: '#FFF', 'font-family': 'system-ui, sans-serif' }, closeB).textContent = 'Bye';
    closeB.addEventListener('click', closeVisit);

    PAW.audio.play('pop');
  }

  function closeVisit() {
    if (visitOverlay) { visitOverlay.remove(); visitOverlay = null; }
  }

  /* ---------------- action bar ---------------- */

  let washMode = false;

  $$('#action-bar .act').forEach((btn) => {
    btn.addEventListener('click', () => {
      PAW.audio.unlock();
      const act = btn.dataset.act;
      if (mini.active) { toast('Finish the minigame first!'); return; }
      if (act === 'feed') { openFeedPicker(); }
      else if (act === 'wash') {
        washMode = !washMode;
        btn.classList.toggle('on', washMode);
        btn.style.background = washMode ? '#A8D8EA' : '';
        if (washMode) {
          toast('Scrub mode: drag over your pet to spawn bubbles, then release to rinse 🧼');
          animator.washStart();
        } else {
          animator.washStop();
        }
      }
      else if (act === 'pet') {
        if (state.sleeping) { toast(state.pet.name + ' is asleep 💤'); return; }
        animator.pet(0);
        PAW.audio.play('purr');
        setTimeout(() => {
          if (animator.state === 'pet') animator.petStop();
          state.needs.happiness = S.clamp(state.needs.happiness + 6, 0, 100);
          S.addXP(state, 4, 'social');
          state.stats.petsGiven += 1;
          animator.burst('heart', 3, 160, 120);
          updateHUD();
          markDirty();
        }, 1600);
        toast('You pet ' + state.pet.name + ' — purrrrr 💕');
      }
      else if (act === 'toy') {
        const toys = Object.keys(state.inventory).filter((id) => E.CATALOG[id] && E.CATALOG[id].cat === 'toy');
        if (!toys.length) { toast('No toys in your bag — buy one in the Shop!'); return; }
        tossToy(toys[(Math.random() * toys.length) | 0]);
      }
      else if (act === 'catch-treat' || act === 'fetch-arc' || act === 'bubble-pop') {
        const check = mini.canStart(act);
        if (!check.ok) { toast(check.reason); return; }
        const g = PAW.minigames.GAMES[act];
        const res = mini.start(act);
        if (res.ok) toast(g.name + ': ' + g.desc);
      }
      else if (act === 'visit') { openVisitMenu(); }
    });
  });

  /* ---------------- room tabs / sleep / decorate / mute ---------------- */

  $$('.room-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      PAW.audio.unlock();
      PAW.audio.play('click');
      $$('.room-tab').forEach((b) => b.classList.toggle('active', b === btn));
      room.setRoom(btn.dataset.room);
      if (room.editMode) renderDecorPanel();
      markDirty();
    });
  });

  $('#btn-decorate').addEventListener('click', () => {
    PAW.audio.unlock();
    if (room.editMode) exitDecorMode();
    else enterDecorMode(null);
  });

  $('#btn-sleep').addEventListener('click', () => {
    PAW.audio.unlock();
    setSleep(!state.sleeping);
    PAW.audio.play(state.sleeping ? 'purr' : 'chirp');
  });

  $('#btn-mute').addEventListener('click', () => {
    PAW.audio.unlock();
    state.settings.muted = !state.settings.muted;
    PAW.audio.setMuted(state.settings.muted);
    $('#btn-mute').textContent = state.settings.muted ? '🔇' : '🔊';
    markDirty();
  });

  $('#btn-reset').addEventListener('click', () => {
    if (!confirm('Reset all Pawville progress? This cannot be undone.')) return;
    S.wipe();
    location.reload();
  });

  function closePanel() { $('#context-panel').classList.add('hidden'); }

  /* ---------------- save panel ---------------- */

  function renderSavePanel() {
    $('#save-text').value = '';
  }

  $('#btn-export').addEventListener('click', () => {
    $('#save-text').value = S.exportJSON(state);
    toast('Save exported to the text box below — copy it anywhere!');
  });

  $('#btn-import').addEventListener('click', () => {
    const txt = $('#save-text').value.trim();
    if (!txt) { toast('Paste a save JSON into the box first'); return; }
    try {
      const imported = S.importJSON(txt);
      Object.keys(state).forEach((k) => delete state[k]);
      Object.assign(state, imported);
      S.save(state);
      location.reload();
    } catch (err) {
      PAW.audio.play('buzz');
      toast('Import failed: ' + err.message);
    }
  });

  $('#btn-save-now').addEventListener('click', () => {
    S.save(state);
    PAW.audio.play('click');
    toast('Saved! 💾');
  });

  $('#btn-wipe').addEventListener('click', () => {
    if (!confirm('Wipe the save and start fresh?')) return;
    S.wipe();
    location.reload();
  });

  $('#btn-ff').addEventListener('click', () => {
    S.time.advanceMinutes(60);
    toast('Advanced virtual time by 1 hour ⏩');
    S.applyOffline(state);
    updateHUD();
    markDirty();
  });

  $('#btn-ff24').addEventListener('click', () => {
    S.time.advanceMinutes(24 * 60);
    const mins = S.applyOffline(state);
    toast('Advanced 24h — needs decayed ' + Math.round(mins) + ' minutes worth (capped) ⏩');
    updateHUD();
    markDirty();
  });

  /* ---------------- debug handle ---------------- */

  function svgElementCount() {
    return document.querySelectorAll('svg, svg *').length;
  }

  window.__PAWVILLE__ = {
    version: S.VERSION,
    getSnapshot() {
      return {
        version: state.version,
        pet: Object.assign({}, state.pet),
        needs: Object.assign({}, state.needs),
        coins: state.coins,
        level: state.level,
        xp: state.xp,
        room: state.room,
        placedItems: state.placed.length,
        inventory: Object.assign({}, state.inventory),
        activeState: animator.activeStates,
        neighbors: Object.keys(state.friends).map((id) => ({ id, hearts: state.friends[id] })),
        svgElementCount: svgElementCount(),
        mood: S.moodOf(state.needs),
        sleeping: state.sleeping,
        miniGame: mini.active,
      };
    },
    getState() { return state; },
    getAnimator() { return animator; },
    getRoom() { return room; },
    getMini() { return mini; },
    advanceMinutes(n) {
      S.time.advanceMinutes(n);
      S.applyOffline(state);
      updateHUD();
      markDirty();
      return this.getSnapshot();
    },
    feed(id) { feedItem(id); },
    buy(id) { const r = E.buy(state, id); updateHUD(); markDirty(); return r; },
    startGame(id) { return mini.start(id); },
    visit(id, action) { const r = PAW.neighbors.performAction(state, id, action); updateHUD(); markDirty(); return r; },
    save() { return S.save(state); },
  };

  /* ---------------- boot ---------------- */

  // daily login
  const login = E.checkDailyLogin(state);
  if (login) {
    setTimeout(() => {
      toast('🌞 Daily login! Streak x' + login.streak + ' — +' + login.bonus + ' coins');
      PAW.audio.play('coin');
    }, 800);
  }
  if (elapsedMin > 5) {
    setTimeout(() => toast('Welcome back! ' + state.pet.name + ' missed you (' + Math.round(elapsedMin / 60 * 10) / 10 + 'h away)'), 1600);
  }

  // initial paint
  PAW.audio.setMuted(state.settings.muted);
  $('#btn-mute').textContent = state.settings.muted ? '🔇' : '🔊';
  $$('.room-tab').forEach((b) => b.classList.toggle('active', b.dataset.room === state.room));
  $('#btn-sleep').classList.toggle('on', state.sleeping);
  if (state.sleeping) { $('#btn-sleep').textContent = '☀️ Wake'; animator.sleep(true); }
  room.setLampGlow(lampOn || state.sleeping);

  buildCreator();
  updateHUD();
  requestAnimationFrame((t) => { lastWall = t; requestAnimationFrame(frame); });

  // unlock audio on first gesture anywhere
  window.addEventListener('pointerdown', function once() {
    PAW.audio.unlock();
    window.removeEventListener('pointerdown', once);
  }, { once: true });

  // save on unload
  window.addEventListener('beforeunload', () => { S.save(state); });
})();