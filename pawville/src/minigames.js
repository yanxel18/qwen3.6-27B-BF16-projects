/* ============================================================
   Pawville — minigames.js
   Catch-the-Treat (25s), Fetch Arc (5 throws), Bubble Pop
   (20s). All run inside the main SVG stage with keyboard
   (ArrowLeft/ArrowRight/Space) and pointer controls, cost
   6 energy, award coins + XP scaled by score. Every game
   cleans up timers and listeners on end.
   ============================================================ */
(function () {
  'use strict';
  window.PAW = window.PAW || {};
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#2B2330';
  const ENERGY_COST = 6;

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs || {}) if (attrs[k] != null) n.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(n);
    return n;
  }

  const GAMES = {
    'catch-treat': { name: 'Catch the Treat', duration: 25, desc: 'Steer with ←/→ or pointer. Catch snacks, dodge boots! Combos build up to x4.' },
    'fetch-arc':   { name: 'Fetch Arc', throws: 5, desc: 'Drag back to aim, release to throw. Tap when the ring aligns for a Perfect!' },
    'bubble-pop':  { name: 'Bubble Pop', duration: 20, desc: 'Pop golden bubbles for bonus coins. Avoid the prickly burrs!' },
  };

  function create(ctx) {
    // ctx: { svg, state, animator, onEnd(result), onScore(score, delta), audio, toast }
    let active = null; // { id, layer, timer, cleanup[] }

    function stageLayer() {
      let g = ctx.svg.querySelector('#minigame-layer');
      if (!g) g = el('g', { id: 'minigame-layer' }, ctx.svg);
      return g;
    }

    function hud(layer, title, info) {
      const g = el('g', null, layer);
      const bar = el('rect', { x: 130, y: 8, width: 380, height: 34, rx: 10, fill: 'rgba(43,35,48,0.82)' }, g);
      el('text', { x: 148, y: 31, fill: '#FFF', 'font-size': 15, 'font-weight': 700, 'font-family': 'system-ui, sans-serif' }, g).textContent = title;
      const infoT = el('text', { x: 492, y: 31, fill: '#FFE066', 'font-size': 15, 'font-weight': 700, 'text-anchor': 'end', 'font-family': 'system-ui, sans-serif' }, g);
      infoT.textContent = info || '';
      return { g, infoT };
    }

    function endGame(result) {
      if (!active) return;
      active.cleanup.forEach((fn) => { try { fn(); } catch (e) {} });
      if (active.layer.parentNode) active.layer.parentNode.removeChild(active.layer);
      ctx.state.needs.energy = Math.max(0, ctx.state.needs.energy - ENERGY_COST);
      ctx.state.stats.gamesPlayed += 1;
      const id = active.id;
      active = null;
      ctx.onEnd({ id, result });
    }

    /* ============ Catch the Treat ============ */

    function startCatch() {
      const layer = el('g', null, stageLayer());
      const hudInfo = hud(layer, 'Catch the Treat!', '25s');
      const petG = el('g', null, layer);
      el('ellipse', { cx: 320, cy: 292, rx: 34, ry: 8, fill: INK, opacity: 0.15 }, petG);
      // simple catcher pet (bowl)
      el('path', { d: 'M296,270 L344,270 L336,292 L304,292 Z', fill: '#E24B6A', stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }, petG);
      el('ellipse', { cx: 320, cy: 270, rx: 24, ry: 7, fill: '#F0708A', stroke: INK, 'stroke-width': 3 }, petG);
      const itemsG = el('g', null, layer);
      const scoreT = el('text', { x: 20, y: 60, fill: INK, 'font-size': 20, 'font-weight': 800, 'font-family': 'system-ui, sans-serif' }, layer);
      const comboT = el('text', { x: 20, y: 84, fill: '#E24B8A', 'font-size': 15, 'font-weight': 700, 'font-family': 'system-ui, sans-serif', opacity: 0 }, layer);

      let px = 320, score = 0, combo = 1, comboTimer = 0, timeLeft = 25, over = false;
      let items = []; // {node, x, y, vx, vy, kind, caught}
      let spawnTimer = 0;
      let keys = { l: false, r: false };

      function spawnItem() {
        const kind = Math.random() < 0.28 ? 'boot' : 'snack';
        const g = el('g', null, itemsG);
        if (kind === 'boot') {
          el('path', { d: 'M-10,-14 L10,-14 L10,4 L18,8 L18,14 L-10,14 Z', fill: '#8B6B4A', stroke: INK, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }, g);
        } else {
          const colors = ['#E24B6A', '#FFD95B', '#8BD66B', '#7FC7F0', '#C79BF0'];
          el('circle', { cx: 0, cy: 0, r: 9, fill: colors[(Math.random() * colors.length) | 0], stroke: INK, 'stroke-width': 2.4 }, g);
          el('path', { d: 'M-3,-4 A5,5 0 0 1 3,-4', fill: 'none', stroke: '#FFF', 'stroke-width': 1.8, opacity: 0.8 }, g);
        }
        const it = {
          node: g, kind,
          x: 60 + Math.random() * 520, y: -20,
          vx: (Math.random() * 40 - 20), vy: 90 + Math.random() * 70,
        };
        items.push(it);
      }

      function finish() {
        if (over) return;
        over = true;
        const coins = Math.round(15 + Math.min(45, score * 1.6));
        const xp = 10 + Math.round(score * 1.1);
        ctx.audio.play('chime');
        endGame({ coins, xp, score });
      }

      function frame(dt) {
        if (over) return;
        timeLeft -= dt;
        hudInfo.infoT.textContent = Math.max(0, Math.ceil(timeLeft)) + 's';
        if (timeLeft <= 0) { finish(); return; }
        if (keys.l) px -= 260 * dt;
        if (keys.r) px += 260 * dt;
        px = Math.max(40, Math.min(600, px));
        petG.setAttribute('transform', 'translate(' + (px - 320) + ',0)');
        if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) { combo = 1; comboT.setAttribute('opacity', 0); } }

        spawnTimer -= dt;
        if (spawnTimer <= 0) { spawnTimer = 0.55 - Math.min(0.25, score * 0.004); spawnItem(); }

        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i];
          it.vy += 240 * dt;
          it.x += it.vx * dt;
          it.y += it.vy * dt;
          it.node.setAttribute('transform', 'translate(' + it.x.toFixed(1) + ',' + it.y.toFixed(1) + ') rotate(' + (it.y * 0.5 % 360).toFixed(0) + ')');
          // catch check
          if (it.y > 258 && it.y < 296 && Math.abs(it.x - px) < 34) {
            if (it.kind === 'snack') {
              score += 2 * combo;
              combo = Math.min(4, combo + (score % 10 === 0 ? 1 : 0));
              comboTimer = 3;
              comboT.textContent = 'x' + combo + ' combo!';
              comboT.setAttribute('opacity', 1);
              scoreT.textContent = 'Score: ' + score;
              ctx.audio.play('pop');
            } else {
              score = Math.max(0, score - 4);
              combo = 1; comboTimer = 0; comboT.setAttribute('opacity', 0);
              scoreT.textContent = 'Score: ' + score;
              ctx.audio.play('buzz');
            }
            it.node.parentNode.removeChild(it.node);
            items.splice(i, 1);
            continue;
          }
          if (it.y > 340) { it.node.parentNode.removeChild(it.node); items.splice(i, 1); }
        }
        if (combo > 1) comboT.setAttribute('opacity', 1);
      }

      const onKeyDown = (e) => {
        if (e.key === 'ArrowLeft') { keys.l = true; e.preventDefault(); }
        if (e.key === 'ArrowRight') { keys.r = true; e.preventDefault(); }
      };
      const onKeyUp = (e) => {
        if (e.key === 'ArrowLeft') keys.l = false;
        if (e.key === 'ArrowRight') keys.r = false;
      };
      const onPointer = (e) => {
        const rect = ctx.svg.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width * 640;
        px = Math.max(40, Math.min(600, x));
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      ctx.svg.addEventListener('pointermove', onPointer);
      ctx.svg.addEventListener('pointerdown', onPointer);

      active = {
        id: 'catch-treat', layer,
        cleanup: [
          () => window.removeEventListener('keydown', onKeyDown),
          () => window.removeEventListener('keyup', onKeyUp),
          () => ctx.svg.removeEventListener('pointermove', onPointer),
          () => ctx.svg.removeEventListener('pointerdown', onPointer),
        ],
      };
      return frame;
    }

    /* ============ Fetch Arc ============ */

    function startFetch() {
      const layer = el('g', null, stageLayer());
      const hudInfo = hud(layer, 'Fetch Arc', 'Throw 1/5');
      const aimG = el('g', null, layer);
      const toyG = el('g', null, layer);
      const ballG = el('g', null, toyG);
      el('circle', { cx: 0, cy: 0, r: 12, fill: '#E24B6A', stroke: INK, 'stroke-width': 3 }, ballG);
      el('path', { d: 'M-12,0 A12,12 0 0 1 12,0', fill: '#F0708A', stroke: INK, 'stroke-width': 2 }, ballG);
      el('path', { d: 'M0,-12 L0,12', stroke: INK, 'stroke-width': 2 }, ballG);
      const targetG = el('g', null, layer);
      const ring = el('circle', { cx: 0, cy: 0, r: 30, fill: 'none', stroke: '#E24B6A', 'stroke-width': 4 }, targetG);
      const ring2 = el('circle', { cx: 0, cy: 0, r: 12, fill: 'none', stroke: '#FFD95B', 'stroke-width': 3 }, targetG);
      const scoreT = el('text', { x: 20, y: 60, fill: INK, 'font-size': 20, 'font-weight': 800, 'font-family': 'system-ui, sans-serif' }, layer);
      scoreT.textContent = 'Score: 0';
      const msgT = el('text', { x: 320, y: 150, fill: INK, 'font-size': 24, 'font-weight': 800, 'text-anchor': 'middle', 'font-family': 'system-ui, sans-serif', opacity: 0 }, layer);

      let throwNum = 0, score = 0, phase = 'aim'; // aim | flight | time | done
      let tx = 380 + Math.random() * 180, ty = 180 + Math.random() * 60;
      let dragStart = null, dragCur = null;
      let flight = 0, flightDur = 1.1;
      let fx0 = 120, fy0 = 270, apex = 120;
      let ringT = 0, ringDur = 1.6, perfect = false;
      let finished = false;

      function setTarget() {
        tx = 340 + Math.random() * 240;
        ty = 150 + Math.random() * 110;
        targetG.setAttribute('transform', 'translate(' + tx + ',' + ty + ')');
        ring.setAttribute('r', 30); ring2.setAttribute('r', 12);
      }
      setTarget();
      toyG.setAttribute('transform', 'translate(120,270)');

      function drawAim() {
        aimG.textContent = '';
        if (!dragStart || !dragCur) return;
        const dx = dragStart.x - dragCur.x, dy = dragStart.y - dragCur.y;
        const power = Math.min(1, Math.hypot(dx, dy) / 160);
        // dotted preview arc
        const vx = dx * 2.2, vy = dy * 2.2;
        for (let i = 1; i <= 12; i++) {
          const t = i * 0.09;
          const x = 120 + vx * t;
          const y = 270 + vy * t + 260 * t * t;
          if (x > 640 || y > 320) break;
          el('circle', { cx: x, cy: y, r: 3.2 - i * 0.14, fill: INK, opacity: 0.5 - i * 0.03 }, aimG);
        }
        // power indicator
        el('rect', { x: 90, y: 300, width: 60, height: 8, rx: 4, fill: 'rgba(43,35,48,0.2)' }, aimG);
        el('rect', { x: 90, y: 300, width: 60 * power, height: 8, rx: 4, fill: power > 0.8 ? '#E24B6A' : '#8BD66B' }, aimG);
      }

      function toSvg(e) {
        const rect = ctx.svg.getBoundingClientRect();
        return { x: (e.clientX - rect.left) / rect.width * 640, y: (e.clientY - rect.top) / rect.height * 320 };
      }

      function onDown(e) {
        if (finished || phase !== 'aim') return;
        dragStart = toSvg(e);
        dragCur = { x: dragStart.x, y: dragStart.y };
        drawAim();
      }
      function onMove(e) {
        if (!dragStart) return;
        dragCur = toSvg(e);
        drawAim();
      }
      function onUp() {
        if (!dragStart || phase !== 'aim') return;
        const dx = dragStart.x - (dragCur ? dragCur.x : dragStart.x);
        const dy = dragStart.y - (dragCur ? dragCur.y : dragStart.y);
        const power = Math.min(1, Math.hypot(dx, dy) / 160);
        dragStart = null; dragCur = null;
        aimG.textContent = '';
        if (power < 0.12) return; // too weak, re-aim
        throwNum += 1;
        hudInfo.infoT.textContent = 'Throw ' + throwNum + '/5';
        phase = 'flight';
        flight = 0;
        fx0 = 120; fy0 = 270;
        const dist = Math.hypot(tx - 120, ty - 270);
        flightDur = 0.7 + dist / 420;
        apex = 90 + power * 130;
        ctx.audio.play('swoosh');
      }

      function onKey(e) {
        if (finished) return;
        if (e.code === 'Space' && phase === 'time') {
          e.preventDefault();
          judgeCatch();
        }
        if (e.code === 'Space' && phase === 'aim') {
          // quick throw toward target
          e.preventDefault();
          throwNum += 1;
          hudInfo.infoT.textContent = 'Throw ' + throwNum + '/5';
          phase = 'flight'; flight = 0; fx0 = 120; fy0 = 270;
          const dist = Math.hypot(tx - 120, ty - 270);
          flightDur = 0.7 + dist / 420;
          apex = 180;
          ctx.audio.play('swoosh');
        }
      }

      function judgeCatch() {
        // ring shrinks; closest to ring2 radius = perfect
        const rr = parseFloat(ring.getAttribute('r'));
        const diff = Math.abs(rr - 12);
        let pts = 0, label = '';
        if (diff < 3) { pts = 20; label = 'Perfect!'; ctx.audio.play('sparkle'); }
        else if (diff < 10) { pts = 12; label = 'Nice!'; ctx.audio.play('bounce'); }
        else if (diff < 20) { pts = 6; label = 'Okay'; ctx.audio.play('pop'); }
        else { pts = 2; label = 'Missed…'; ctx.audio.play('sad'); }
        score += pts;
        scoreT.textContent = 'Score: ' + score;
        msgT.textContent = label + ' +' + pts;
        msgT.setAttribute('opacity', 1);
        setTimeout(() => msgT.setAttribute('opacity', 0), 700);
        perfect = pts >= 20;
        phase = 'done';
        setTimeout(nextThrow, 900);
      }

      function nextThrow() {
        if (finished) return;
        if (throwNum >= 5) {
          const coins = Math.round(15 + score * 0.9);
          const xp = 8 + Math.round(score * 0.7);
          ctx.audio.play('chime');
          endGame({ coins, xp, score });
          return;
        }
        phase = 'aim';
        toyG.setAttribute('transform', 'translate(120,270)');
        setTarget();
      }

      function frame(dt) {
        if (finished) return;
        if (phase === 'flight') {
          flight += dt;
          const k = Math.min(1, flight / flightDur);
          // parabolic toward target (slightly imperfect if power was off)
          const x = fx0 + (tx - fx0) * k;
          const y = fy0 + (ty - fy0) * k - Math.sin(k * Math.PI) * apex;
          toyG.setAttribute('transform', 'translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') rotate(' + (k * 720).toFixed(0) + ')');
          if (k >= 1) {
            // ball lands near target -> timing phase
            phase = 'time';
            ringT = 0;
            ringDur = 1.6;
            ctx.audio.play('bounce');
          }
        } else if (phase === 'time') {
          ringT += dt;
          const k = Math.min(1, ringT / ringDur);
          ring.setAttribute('r', (30 - 24 * k).toFixed(1));
          ring.setAttribute('opacity', String(1 - k * 0.4));
          if (k >= 1) judgeCatch(); // auto-miss
        }
      }

      ctx.svg.addEventListener('pointerdown', onDown);
      ctx.svg.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('keydown', onKey);

      active = {
        id: 'fetch-arc', layer,
        cleanup: [
          () => ctx.svg.removeEventListener('pointerdown', onDown),
          () => ctx.svg.removeEventListener('pointermove', onMove),
          () => window.removeEventListener('pointerup', onUp),
          () => window.removeEventListener('keydown', onKey),
        ],
      };
      return frame;
    }

    /* ============ Bubble Pop ============ */

    function startBubbles() {
      const layer = el('g', null, stageLayer());
      const hudInfo = hud(layer, 'Bubble Pop!', '20s');
      const bubblesG = el('g', null, layer);
      const scoreT = el('text', { x: 20, y: 60, fill: INK, 'font-size': 20, 'font-weight': 800, 'font-family': 'system-ui, sans-serif' }, layer);
      scoreT.textContent = 'Score: 0';

      let score = 0, timeLeft = 20, over = false;
      let bubbles = []; // {node, x, y, r, vy, phase, kind, popped}
      let spawnTimer = 0;
      let pointerPos = { x: 320, y: 160 };

      function spawnBubble() {
        const kind = Math.random() < 0.2 ? 'burr' : (Math.random() < 0.25 ? 'gold' : 'soap');
        const r = kind === 'burr' ? 12 : 10 + Math.random() * 10;
        const g = el('g', { cursor: 'pointer' }, bubblesG);
        if (kind === 'burr') {
          el('circle', { cx: 0, cy: 0, r, fill: '#8A7358', stroke: INK, 'stroke-width': 2.4 }, g);
          for (let i = 0; i < 8; i++) {
            const a = (Math.PI / 4) * i;
            el('line', {
              x1: Math.cos(a) * r * 0.8, y1: Math.sin(a) * r * 0.8,
              x2: Math.cos(a) * (r + 5), y2: Math.sin(a) * (r + 5),
              stroke: INK, 'stroke-width': 2, 'stroke-linecap': 'round',
            }, g);
          }
        } else {
          const fill = kind === 'gold' ? 'rgba(255,217,91,0.55)' : 'rgba(190,228,255,0.45)';
          const stroke = kind === 'gold' ? '#E8B84B' : 'rgba(255,255,255,0.9)';
          el('circle', { cx: 0, cy: 0, r, fill, stroke, 'stroke-width': 2 }, g);
          el('path', { d: 'M' + (-r * 0.4) + ',' + (-r * 0.44) + ' A' + (r * 0.6) + ',' + (r * 0.6) + ' 0 0 1 ' + (r * 0.12) + ',' + (-r * 0.68),
            fill: 'none', stroke: '#FFF', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.9 }, g);
          if (kind === 'gold') {
            el('text', { x: 0, y: 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 800, fill: '#B8860B', 'font-family': 'system-ui, sans-serif' }, g).textContent = '★';
          }
        }
        bubbles.push({
          node: g, kind, r,
          x: 40 + Math.random() * 560, y: 340,
          vy: -(36 + Math.random() * 44), phase: Math.random() * Math.PI * 2,
          amp: 12 + Math.random() * 20, popped: false,
        });
      }

      function pop(b, byPointer) {
        if (b.popped) return;
        b.popped = true;
        if (b.kind === 'burr') {
          score = Math.max(0, score - 5);
          ctx.audio.play('buzz');
        } else {
          score += b.kind === 'gold' ? 8 : 3;
          ctx.audio.play('bubble');
        }
        scoreT.textContent = 'Score: ' + score;
        // burst ring
        const burst = el('circle', { cx: b.x, cy: b.y, r: b.r, fill: 'none', stroke: '#FFF', 'stroke-width': 3 }, bubblesG);
        burst.setAttribute('opacity', 0.9);
        let k = 0;
        const anim = () => {
          k += 0.08;
          burst.setAttribute('r', (b.r + k * 22).toFixed(1));
          burst.setAttribute('opacity', String(Math.max(0, 0.9 - k)));
          if (k < 1) requestAnimationFrame(anim);
          else if (burst.parentNode) burst.parentNode.removeChild(burst);
        };
        requestAnimationFrame(anim);
        if (b.node.parentNode) b.node.parentNode.removeChild(b.node);
      }

      function finish() {
        if (over) return;
        over = true;
        const coins = Math.round(15 + Math.min(45, score * 1.2));
        const xp = 8 + score;
        ctx.audio.play('chime');
        endGame({ coins, xp, score });
      }

      function onDown(e) {
        const rect = ctx.svg.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width * 640;
        const y = (e.clientY - rect.top) / rect.height * 320;
        pointerPos = { x, y };
        for (const b of bubbles) {
          if (b.popped) continue;
          if (Math.hypot(b.x - x, b.y - y) < b.r + 10) { pop(b, true); break; }
        }
      }
      ctx.svg.addEventListener('pointerdown', onDown);

      function frame(dt) {
        if (over) return;
        timeLeft -= dt;
        hudInfo.infoT.textContent = Math.max(0, Math.ceil(timeLeft)) + 's';
        if (timeLeft <= 0) { finish(); return; }
        spawnTimer -= dt;
        if (spawnTimer <= 0) { spawnTimer = 0.42; spawnBubble(); if (Math.random() < 0.3) spawnBubble(); }
        for (let i = bubbles.length - 1; i >= 0; i--) {
          const b = bubbles[i];
          if (b.popped) { bubbles.splice(i, 1); continue; }
          b.phase += dt * 2.2;
          b.y += b.vy * dt;
          const x = b.x + Math.sin(b.phase) * b.amp;
          b.node.setAttribute('transform', 'translate(' + x.toFixed(1) + ',' + b.y.toFixed(1) + ')');
          b.drawX = x;
          if (b.y < -30) { if (b.node.parentNode) b.node.parentNode.removeChild(b.node); bubbles.splice(i, 1); }
        }
      }

      active = {
        id: 'bubble-pop', layer,
        cleanup: [() => ctx.svg.removeEventListener('pointerdown', onDown)],
      };
      return frame;
    }

    /* ============ public ============ */

    const api = {
      GAMES, ENERGY_COST,
      get active() { return active ? active.id : null; },
      canStart(id) {
        if (active) return { ok: false, reason: 'A minigame is already running' };
        if (ctx.state.needs.energy < ENERGY_COST) return { ok: false, reason: 'Too sleepy — needs ' + ENERGY_COST + ' energy' };
        return { ok: true };
      },
      start(id) {
        const check = this.canStart(id);
        if (!check.ok) return check;
        let frame;
        if (id === 'catch-treat') frame = startCatch();
        else if (id === 'fetch-arc') frame = startFetch();
        else if (id === 'bubble-pop') frame = startBubbles();
        else return { ok: false, reason: 'Unknown minigame' };
        this._frame = frame;
        ctx.animator.setState('idle');
        ctx.audio.play('sparkle');
        return { ok: true };
      },
      tick(dt) {
        if (active && this._frame) this._frame(dt);
      },
      stop() { if (active) endGame({ coins: 0, xp: 0, score: 0, aborted: true }); },
    };
    return api;
  }

  PAW.minigames = { create, GAMES, ENERGY_COST };
})();