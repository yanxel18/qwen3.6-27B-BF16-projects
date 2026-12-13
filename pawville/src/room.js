/* ============================================================
   Pawville — room.js
   3 switchable rooms (Living Room, Kitchen & Bath, Garden
   Patio) built with layered SVG walls, baseboards, floors,
   window sky gradients tied to the local clock, clickable
   props (lamp, fridge, showerhead), decorator mode with a
   12x4 floor + 6 wall slot grid, Y-baseline layering, and
   collectible dust bunnies.
   ============================================================ */
(function () {
  'use strict';
  window.PAW = window.PAW || {};
  const NS = 'http://www.w3.org/2000/svg';

  const FLOOR_COLS = 12, FLOOR_ROWS = 4, WALL_SLOTS = 6;
  const FLOOR_Y0 = 250, FLOOR_CELL_W = 26, FLOOR_CELL_H = 18; // slot centers
  const WALL_Y0 = 60, WALL_CELL_W = 48;
  const INK = '#2B2330';

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs || {}) if (attrs[k] != null) n.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(n);
    return n;
  }

  /* ---------- sky gradient by hour ---------- */

  function skyPhase(hours) {
    if (hours >= 5 && hours < 11) return 'morning';
    if (hours >= 11 && hours < 17) return 'day';
    if (hours >= 17 && hours < 20) return 'sunset';
    return 'night';
  }

  const SKY = {
    morning: ['#A8D8F0', '#F5D9A8', '#FFE9C9'],
    day:     ['#7EC8F2', '#A8D8F0', '#D8ECF8'],
    sunset:  ['#F2A65A', '#E8746A', '#9A5B8C'],
    night:   ['#1A2140', '#2C3A66', '#4A5A8C'],
  };

  /* ---------- furniture item SVG renderers ---------- */

  function drawItem(g, item, w) {
    const ink = { stroke: INK, 'stroke-width': 2.6, 'stroke-linejoin': 'round' };
    switch (item) {
      case 'plush-cushion':
        el('rect', Object.assign({ x: -18, y: -14, width: 36, height: 18, rx: 8, fill: '#E8A87C' }, ink), g);
        el('circle', { cx: -8, cy: -10, r: 3, fill: '#C9855C' }, g);
        el('circle', { cx: 8, cy: -8, r: 3, fill: '#C9855C' }, g);
        break;
      case 'potted-monstera':
        el('path', Object.assign({ d: 'M-12,4 L12,4 L9,18 L-9,18 Z', fill: '#C97B4A' }, ink), g);
        el('path', Object.assign({ d: 'M0,4 C-14,-8 -16,-22 -6,-26 C-2,-18 -2,-12 0,4', fill: '#4A7C3F' }, ink), g);
        el('path', Object.assign({ d: 'M0,4 C14,-10 18,-24 8,-28 C4,-20 2,-12 0,4', fill: '#5B9350' }, ink), g);
        el('path', Object.assign({ d: 'M0,2 C-2,-16 6,-24 12,-20 C10,-12 4,-6 0,2', fill: '#3F6B35' }, ink), g);
        break;
      case 'bookshelf':
        el('rect', Object.assign({ x: -26, y: -46, width: 52, height: 50, rx: 3, fill: '#8B6B4A' }, ink), g);
        el('rect', { x: -22, y: -42, width: 44, height: 20, fill: '#6B4F34' }, g);
        el('rect', { x: -22, y: -18, width: 44, height: 18, fill: '#6B4F34' }, g);
        [-18, -10, -2, 6].forEach((x, i) => el('rect', { x: x, y: -40, width: 6, height: 16, fill: ['#E24B6A', '#4E9BE0', '#8BD66B', '#FFD95B'][i], rx: 1 }, g));
        [-16, -6, 4, 12].forEach((x, i) => el('rect', { x: x, y: -16, width: 5, height: 14, fill: ['#C79BF0', '#E8A855', '#7FC7F0', '#E24B8A'][i], rx: 1 }, g));
        break;
      case 'tea-table':
        el('rect', Object.assign({ x: -28, y: -18, width: 56, height: 8, rx: 3, fill: '#C4956A' }, ink), g);
        el('rect', { x: -24, y: -10, width: 6, height: 14, fill: '#A87B52', stroke: INK, 'stroke-width': 2 }, g);
        el('rect', { x: 18, y: -10, width: 6, height: 14, fill: '#A87B52', stroke: INK, 'stroke-width': 2 }, g);
        el('path', Object.assign({ d: 'M-6,-18 C-6,-26 6,-26 6,-18 Z', fill: '#E24B6A' }, ink), g);
        el('circle', { cx: 0, cy: -25, r: 2.4, fill: '#E24B6A', stroke: INK, 'stroke-width': 1.6 }, g);
        break;
      case 'lava-lamp':
        el('path', Object.assign({ d: 'M-7,2 L7,2 L4,-8 L-4,-8 Z', fill: '#B8860B' }, ink), g);
        el('path', Object.assign({ d: 'M-4,-8 C-8,-20 -6,-34 0,-38 C6,-34 8,-20 4,-8 Z', fill: '#3A2A55' }, { stroke: INK, 'stroke-width': 2.4 }), g);
        el('circle', { cx: 0, cy: -24, r: 4.4, fill: '#E85D9A', opacity: 0.9 }, g);
        el('circle', { cx: -1.6, cy: -15, r: 3, fill: '#F28AC0', opacity: 0.85 }, g);
        break;
      case 'window-frame':
        el('rect', Object.assign({ x: -30, y: -24, width: 60, height: 48, rx: 4, fill: '#F5F0E4' }, ink), g);
        el('rect', { x: -24, y: -18, width: 48, height: 36, fill: '#A8D8F0' }, g);
        el('path', { d: 'M-24,6 L-10,-6 L2,4 L12,-4 L24,8 L24,18 L-24,18 Z', fill: '#8FBC6A' }, g);
        el('circle', { cx: 12, cy: -10, r: 5, fill: '#FFD95B' }, g);
        el('rect', { x: -1.6, y: -18, width: 3.2, height: 36, fill: '#F5F0E4' }, g);
        el('rect', { x: -24, y: -1.6, width: 48, height: 3.2, fill: '#F5F0E4' }, g);
        break;
      case 'cozy-rug':
        el('ellipse', Object.assign({ cx: 0, cy: 0, rx: 40, ry: 12, fill: '#D4956A' }, ink), g);
        el('ellipse', { cx: 0, cy: 0, rx: 30, ry: 8.4, fill: '#E8B88A', stroke: '#B87B4A', 'stroke-width': 2 }, g);
        el('ellipse', { cx: 0, cy: 0, rx: 18, ry: 5, fill: '#C9855C', stroke: '#A86B3A', 'stroke-width': 2 }, g);
        break;
      case 'gramophone':
        el('rect', Object.assign({ x: -14, y: -4, width: 28, height: 12, rx: 2, fill: '#8B6B4A' }, ink), g);
        el('path', Object.assign({ d: 'M0,-4 C-2,-14 -14,-16 -16,-28 C-8,-32 6,-30 8,-18 C9,-10 4,-6 0,-4 Z', fill: '#D4A017' }, ink), g);
        el('circle', { cx: -4, cy: -2, r: 5, fill: '#3A2A20', stroke: INK, 'stroke-width': 2 }, g);
        break;
      default:
        el('rect', Object.assign({ x: -12, y: -12, width: 24, height: 18, rx: 4, fill: '#CCC' }, ink), g);
    }
  }

  /* ---------- room builder ---------- */

  function create(svg, state, opts) {
    opts = opts || {};
    const onEvent = opts.onEvent || function () {};

    let currentRoom = state.room || 'living';
    let editMode = false;
    let selectedUid = null;
    const dustBunnies = [];

    const rootG = el('g', { id: 'room-root' }, svg);
    svg.insertBefore(rootG, svg.firstChild);

    // layers: back wall, windows/wall items, floor, floor items, dust, fx
    const layerWall = el('g', { id: 'room-wall' }, rootG);
    const layerFloor = el('g', { id: 'room-floor' }, rootG);
    const layerItems = el('g', { id: 'room-items' }, rootG);
    const layerGrid = el('g', { id: 'decor-grid', opacity: 0 }, rootG);
    const layerDust = el('g', { id: 'dust-layer' }, rootG);

    /* ---------- room chrome ---------- */

    function drawRoomChrome(room) {
      layerWall.textContent = '';
      layerFloor.textContent = '';
      const defs = svg.querySelector('defs') || el('defs', null, svg);
      svg.insertBefore(defs, svg.firstChild);
      // sky gradient
      let sky = defs.querySelector('#grad-room-sky');
      if (!sky) {
        sky = el('linearGradient', { id: 'grad-room-sky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
        el('stop', { offset: '0%' }, sky);
        el('stop', { offset: '55%' }, sky);
        el('stop', { offset: '100%' }, sky);
      }
      const phase = skyPhase(new Date().getHours());
      const cols = SKY[phase];
      const stops = sky.children;
      stops[0].setAttribute('stop-color', cols[0]);
      stops[1].setAttribute('stop-color', cols[1]);
      stops[2].setAttribute('stop-color', cols[2]);

      if (room === 'living') {
        el('rect', { x: 0, y: 0, width: 640, height: 250, fill: '#F2E8DC' }, layerWall);
        // wallpaper stripes
        for (let x = 20; x < 640; x += 46) el('rect', { x, y: 0, width: 14, height: 250, fill: '#EADDCB' }, layerWall);
        el('rect', { x: 0, y: 236, width: 640, height: 14, fill: '#C9B79B', stroke: INK, 'stroke-width': 2 }, layerWall);
        el('rect', { x: 0, y: 250, width: 640, height: 70, fill: '#D9B98C' }, layerFloor);
        for (let x = 0; x < 640; x += 52) el('line', { x1: x, y1: 250, x2: x - 14, y2: 320, stroke: '#C4A276', 'stroke-width': 2 }, layerFloor);
        // window
        const win = el('g', { id: 'prop-window', 'data-prop': 'window' }, layerWall);
        el('rect', Object.assign({ x: 420, y: 40, width: 150, height: 120, rx: 6, fill: 'url(#grad-room-sky)' }, { stroke: INK, 'stroke-width': 3 }), win);
        el('rect', { x: 420, y: 98, width: 150, height: 4, fill: '#F5F0E4' }, win);
        el('rect', { x: 493, y: 40, width: 4, height: 120, fill: '#F5F0E4' }, win);
        // lamp
        const lamp = el('g', { id: 'prop-lamp', 'data-prop': 'lamp', cursor: 'pointer' }, layerWall);
        el('rect', Object.assign({ x: 84, y: 120, width: 8, height: 120, fill: '#8B6B4A' }, { stroke: INK, 'stroke-width': 2.4 }), lamp);
        el('path', Object.assign({ d: 'M64,120 L112,120 L100,84 L76,84 Z', fill: '#E8C87C', class: 'lamp-shade' }, { stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }), lamp);
        el('ellipse', { cx: 88, cy: 242, rx: 26, ry: 7, fill: '#6B4F34', stroke: INK, 'stroke-width': 2.4 }, lamp);
        el('circle', { id: 'lamp-glow', cx: 88, cy: 124, r: 16, fill: '#FFE9A8', opacity: 0 }, lamp);
      } else if (room === 'kitchen') {
        el('rect', { x: 0, y: 0, width: 640, height: 250, fill: '#DCEDE8' }, layerWall);
        for (let y = 0; y < 250; y += 34) for (let x = 0; x < 640; x += 34) {
          el('rect', { x: x + 2, y: y + 2, width: 30, height: 30, rx: 4, fill: '#CFE6DF', stroke: '#B8D4CC', 'stroke-width': 1 }, layerWall);
        }
        el('rect', { x: 0, y: 236, width: 640, height: 14, fill: '#9BB8B0', stroke: INK, 'stroke-width': 2 }, layerWall);
        el('rect', { x: 0, y: 250, width: 640, height: 70, fill: '#B8CCd4'.toLowerCase() }, layerFloor);
        for (let x = 0; x < 640; x += 40) for (let y = 250; y < 320; y += 24) {
          el('rect', { x: x + (y % 48 ? 20 : 0), y, width: 40, height: 24, fill: 'none', stroke: '#9AB4BE', 'stroke-width': 1.4 }, layerFloor);
        }
        // fridge
        const fridge = el('g', { id: 'prop-fridge', 'data-prop': 'fridge', cursor: 'pointer' }, layerWall);
        el('rect', Object.assign({ x: 40, y: 60, width: 90, height: 180, rx: 8, fill: '#E8EEF2' }, { stroke: INK, 'stroke-width': 3 }), fridge);
        el('line', { x1: 40, y1: 130, x2: 130, y2: 130, stroke: INK, 'stroke-width': 2.6 }, fridge);
        el('rect', { x: 116, y: 84, width: 6, height: 30, rx: 3, fill: '#9AB4BE', stroke: INK, 'stroke-width': 1.8 }, fridge);
        el('rect', { x: 116, y: 146, width: 6, height: 30, rx: 3, fill: '#9AB4BE', stroke: INK, 'stroke-width': 1.8 }, fridge);
        // showerhead
        const shower = el('g', { id: 'prop-shower', 'data-prop': 'shower', cursor: 'pointer' }, layerWall);
        el('path', Object.assign({ d: 'M520,40 L520,70 M500,70 Q520,58 540,70 L536,84 L504,84 Z', fill: '#C8D8E0' }, { stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), shower);
        el('g', { id: 'shower-drops', opacity: 0 }, shower);
        [508, 516, 524, 532].forEach((x) => el('line', { x1: x, y1: 90, x2: x - 3, y2: 108, stroke: '#7FC7F0', 'stroke-width': 2.6, 'stroke-linecap': 'round' }, shower.querySelector('#shower-drops')));
      } else { // garden
        el('rect', { x: 0, y: 0, width: 640, height: 250, fill: '#BFE3F5' }, layerWall);
        el('circle', { id: 'garden-sun', cx: 560, cy: 56, r: 30, fill: '#FFD95B', opacity: 0.9 }, layerWall);
        el('path', { d: 'M0,250 Q160,190 320,232 Q480,270 640,214 L640,320 L0,320 Z', fill: '#8FBC6A' }, layerFloor);
        el('path', { d: 'M0,268 Q200,232 400,262 Q540,282 640,252 L640,320 L0,320 Z', fill: '#79A855' }, layerFloor);
        // fence
        for (let x = 10; x < 640; x += 44) {
          el('path', Object.assign({ d: 'M' + x + ',180 L' + x + ',240 M' + (x + 4) + ',172 L' + (x + 12) + ',172 L' + (x + 16) + ',180 L' + (x + 16) + ',240 L' + x + ',240 L' + x + ',180 Z' }, { fill: '#E8DCC8', stroke: INK, 'stroke-width': 2 }), layerWall);
        }
        el('rect', { x: 0, y: 196, width: 640, height: 8, fill: '#D9C9A8', stroke: INK, 'stroke-width': 2 }, layerWall);
        // planter box prop
        const planter = el('g', { id: 'prop-planter', 'data-prop': 'planter', cursor: 'pointer' }, layerWall);
        el('path', Object.assign({ d: 'M300,214 L360,214 L352,248 L308,248 Z', fill: '#C97B4A' }, { stroke: INK, 'stroke-width': 2.6 }), planter);
        [-14, 0, 14].forEach((dx, i) => {
          el('circle', { cx: 330 + dx, cy: 206 - (i === 1 ? 6 : 0), r: 7, fill: ['#E24B6A', '#FFD95B', '#C79BF0'][i], stroke: INK, 'stroke-width': 2 }, planter);
        });
      }
      onEvent('room', { room });
    }

    /* ---------- decor grid ---------- */

    function drawGrid() {
      layerGrid.textContent = '';
      if (!editMode) { layerGrid.setAttribute('opacity', 0); return; }
      layerGrid.setAttribute('opacity', 1);
      for (let r = 0; r < FLOOR_ROWS; r++) {
        for (let c = 0; c < FLOOR_COLS; c++) {
          const x = slotX(c), y = FLOOR_Y0 + r * FLOOR_CELL_H + 8;
          el('rect', { x: x - FLOOR_CELL_W / 2 + 1, y: y - FLOOR_CELL_H / 2 + 1, width: FLOOR_CELL_W - 2, height: FLOOR_CELL_H - 2, rx: 3,
            fill: 'rgba(120,90,200,0.08)', stroke: 'rgba(120,90,200,0.4)', 'stroke-width': 1.2, 'stroke-dasharray': '4 3' }, layerGrid);
        }
      }
      for (let w = 0; w < WALL_SLOTS; w++) {
        const x = 80 + w * WALL_CELL_W + 24, y = WALL_Y0 + 40;
        el('rect', { x: x - 24, y: y - 24, width: 48, height: 48, rx: 4,
          fill: 'rgba(90,150,220,0.07)', stroke: 'rgba(90,150,220,0.4)', 'stroke-width': 1.2, 'stroke-dasharray': '4 3' }, layerGrid);
      }
    }

    function slotX(col) { return 40 + col * FLOOR_CELL_W + FLOOR_CELL_W / 2; }
    function slotY(row) { return FLOOR_Y0 + row * FLOOR_CELL_H + 8; }
    function wallSlotX(w) { return 80 + w * WALL_CELL_W + 24; }

    /* ---------- placed items ---------- */

    function renderPlacements(room) {
      layerItems.textContent = '';
      const list = PAW.economy.getPlacements(state, room)
        .slice()
        .sort((a, b) => (a.wall === b.wall ? a.y - b.y : a.wall ? -1 : b.wall ? 1 : (a.y - b.y) || (a.x - b.x)));
      list.forEach((p) => {
        const item = PAW.economy.CATALOG[p.item];
        if (!item) return;
        const g = el('g', { 'data-uid': p.uid, 'data-item': p.item, cursor: 'pointer' }, layerItems);
        const px = p.wall ? wallSlotX(Math.min(WALL_SLOTS - 1, p.x)) : slotX(Math.min(FLOOR_COLS - 1, p.x));
        const py = p.wall ? WALL_Y0 + 40 : slotY(Math.min(FLOOR_ROWS - 1, p.y));
        g.setAttribute('transform', 'translate(' + px + ',' + py + ')' + (p.flip ? ' scale(-1,1)' : ''));
        drawItem(g, p.item, item.w || 1);
        if (editMode) {
          el('rect', { x: -28, y: -34, width: 56, height: 48, rx: 6, fill: 'none', stroke: selectedUid === p.uid ? '#5B4BD6' : 'rgba(120,90,200,0.6)', 'stroke-width': selectedUid === p.uid ? 3 : 2, 'stroke-dasharray': '5 3' }, g);
        }
        g.addEventListener('pointerdown', (ev) => {
          if (!editMode) return;
          ev.stopPropagation();
          selectedUid = p.uid;
          onEvent('itemSelect', { uid: p.uid, item: p.item, placement: p });
          renderPlacements(currentRoom);
        });
      });
    }

    /* ---------- dust bunnies ---------- */

    function spawnDust() {
      if (dustBunnies.length >= 3) return;
      const spots = [
        [70, 300], [560, 306], [330, 308], [180, 262], [480, 264],
      ];
      const spot = spots[(Math.random() * spots.length) | 0];
      const g = el('g', { 'data-dust': '1', cursor: 'pointer', transform: 'translate(' + spot[0] + ',' + spot[1] + ')' }, layerDust);
      el('circle', { cx: 0, cy: 0, r: 11, fill: '#B8B0C4', opacity: 0.9, stroke: '#8A8298', 'stroke-width': 2 }, g);
      el('circle', { cx: -7, cy: -5, r: 6, fill: '#C8C0D4', opacity: 0.9 }, g);
      el('circle', { cx: 7, cy: -4, r: 5.4, fill: '#C8C0D4', opacity: 0.9 }, g);
      el('circle', { cx: -3, cy: -1, r: 1.8, fill: INK }, g);
      el('circle', { cx: 4, cy: -1, r: 1.8, fill: INK }, g);
      g.addEventListener('pointerenter', () => {
        // hop away slightly when hovered
        const dx = (Math.random() * 24 - 12), dy = -(Math.random() * 10 + 4);
        g.dataset.hx = String(parseFloat(g.getAttribute('transform').match(/translate\(([-\d.]+)/)[1]) + dx);
        g.setAttribute('transform', 'translate(' + g.dataset.hx + ',' + (spot[1] + dy) + ')');
      });
      g.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        const idx = dustBunnies.indexOf(g);
        if (idx >= 0) dustBunnies.splice(idx, 1);
        g.parentNode && g.parentNode.removeChild(g);
        onEvent('dustPop', { coins: 5 });
      });
      dustBunnies.push(g);
    }

    let dustTimer = 20 + Math.random() * 20;
    function tickDust(dt) {
      dustTimer -= dt;
      if (dustTimer <= 0) {
        dustTimer = 25 + Math.random() * 30;
        if (Math.random() < 0.6) spawnDust();
      }
    }

    /* ---------- public ---------- */

    const api = {
      get room() { return currentRoom; },
      get editMode() { return editMode; },
      get selectedUid() { return selectedUid; },
      setRoom(room) {
        currentRoom = room;
        state.room = room;
        selectedUid = null;
        drawRoomChrome(room);
        drawGrid();
        renderPlacements(room);
      },
      setEditMode(on) {
        editMode = !!on;
        if (!editMode) selectedUid = null;
        drawGrid();
        renderPlacements(currentRoom);
      },
      renderPlacements() { renderPlacements(currentRoom); },
      nudgeSelected(dx, dy) {
        if (!selectedUid) return null;
        const p = state.placed.find((q) => q.uid === selectedUid);
        if (!p) return null;
        if (p.wall) p.x = Math.max(0, Math.min(WALL_SLOTS - 1, p.x + dx));
        else {
          p.x = Math.max(0, Math.min(FLOOR_COLS - 1, p.x + dx));
          p.y = Math.max(0, Math.min(FLOOR_ROWS - 1, p.y + dy));
        }
        renderPlacements(currentRoom);
        onEvent('placementsChanged', {});
        return p;
      },
      flipSelected() {
        if (!selectedUid) return null;
        const p = state.placed.find((q) => q.uid === selectedUid);
        if (!p) return null;
        p.flip = !p.flip;
        renderPlacements(currentRoom);
        onEvent('placementsChanged', {});
        return p;
      },
      returnToStorage(uid) {
        PAW.economy.removePlacement(state, uid);
        if (selectedUid === uid) selectedUid = null;
        renderPlacements(currentRoom);
        onEvent('placementsChanged', {});
      },
      findPlacement(uid) { return state.placed.find((q) => q.uid === uid) || null; },
      tickDust,
      spawnDust,
      dustCount() { return dustBunnies.length; },
      layerWall, layerFloor, layerItems, layerDust, layerGrid, rootG,
      setLampGlow(on) {
        const glow = svg.querySelector('#lamp-glow');
        if (glow) glow.setAttribute('opacity', on ? 0.85 : 0);
        const shade = svg.querySelector('.lamp-shade');
        if (shade) shade.setAttribute('fill', on ? '#FFE9A8' : '#E8C87C');
      },
      showShower(on) {
        const d = svg.querySelector('#shower-drops');
        if (d) d.setAttribute('opacity', on ? 1 : 0);
      },
      drawRoomChrome,
    };

    drawRoomChrome(currentRoom);
    drawGrid();
    renderPlacements(currentRoom);
    return api;
  }

  PAW.room = { create, skyPhase, SKY, FLOOR_COLS, FLOOR_ROWS, WALL_SLOTS };
})();