/* ============================================================
   Pawville — animator.js
   Continuous secondary motion (breath, blink, ear twitch, tail
   sway, pupil tracking) + mutually exclusive action states.
   Driven by a rAF loop registered through PAW.main.registerTicker.
   Honors prefers-reduced-motion: rapid hops/shakes become gentle
   opacity/tint transitions while gameplay state still advances.
   ============================================================ */
(function () {
  'use strict';
  window.PAW = window.PAW || {};
  const SVGNS = 'http://www.w3.org/2000/svg';

  const DURATION = { eat: 2.4, play: 2.5, celebrate: 2.2, wash: 0 };
  const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  function el(tag, attrs, parent) {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs || {}) if (attrs[k] != null) n.setAttribute(k, String(attrs[k]));
    if (parent) parent.appendChild(n);
    return n;
  }

  function create(rig, opts) {
    opts = opts || {};
    const api = rig.api;
    const nodes = api.nodes;
    const vfx = nodes.vfx;

    let state = 'idle';
    let t = 0;                 // seconds since state start
    let clock = 0;             // total seconds
    let stateTimer = 0;        // countdown for timed states
    let loopState = null;      // 'wash' | 'sleep' | null
    let blinkNext = 2.4 + Math.random() * 3.1;
    let blinking = 0;
    let earTwitchNext = 3 + Math.random() * 6;
    let earTwitch = 0;
    let blinkHold = false;
    let pointer = { x: 160, y: 166 };
    let facing = 1;
    let walkTarget = null;
    let onEvent = opts.onEvent || function () {};
    let callbacks = opts.callbacks || {};
    let motionScale = reduced.matches ? 0.35 : 1;
    const particles = [];      // {node, life, ttl, vx, vy, spin}
    let idleSpeed = 1;

    /* ---------------- particles ---------------- */

    function spawn(kind, x, y, opt) {
      opt = opt || {};
      if (particles.length > 60) {
        const old = particles.shift();
        if (old.node.parentNode) old.node.parentNode.removeChild(old.node);
      }
      let n;
      if (kind === 'heart') {
        n = el('path', { d: 'M0,4 C-6,-3 -9,3 -4,7 L0,11 L4,7 C9,3 6,-3 0,4 Z', fill: '#FF6B8A', opacity: 0.95 }, vfx);
      } else if (kind === 'crumb') {
        n = el('polygon', { points: '-3,-2 2,-3 3,2 -2,3', fill: opt.color || '#C99B5F' }, vfx);
      } else if (kind === 'bubble') {
        n = el('g', null, vfx);
        el('circle', { cx: 0, cy: 0, r: opt.r || 8, fill: 'rgba(190,228,255,0.42)', stroke: 'rgba(255,255,255,0.85)', 'stroke-width': 1.4 }, n);
        el('path', { d: 'M-3.4,-3.6 A5,5 0 0 1 1,-5.6', fill: 'none', stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.9 }, n);
      } else if (kind === 'sparkle') {
        n = el('polygon', { points: '0,-6 1.6,-1.6 6,0 1.6,1.6 0,6 -1.6,1.6 -6,0 -1.6,-1.6', fill: opt.color || '#FFE066' }, vfx);
      } else if (kind === 'zzz') {
        n = el('text', { x: 0, y: 0, fill: '#8FB6E8', 'font-size': 15, 'font-weight': 700, 'font-family': 'system-ui, sans-serif' }, vfx);
        n.textContent = 'z';
      } else if (kind === 'sweat') {
        n = el('path', { d: 'M0,-6 C3,-1 5,2 5,4 A5,5 0 0 1 -5,4 C-5,2 -3,-1 0,-6 Z', fill: '#7FC7F0', stroke: '#3E86B8', 'stroke-width': 1.2 }, vfx);
      } else if (kind === 'puff') {
        n = el('circle', { cx: 0, cy: 0, r: opt.r || 5, fill: '#D9CFE4', opacity: 0.75 }, vfx);
      } else if (kind === 'stink') {
        n = el('path', { d: 'M0,0 q4,-6 0,-11 q-4,-5 0,-10', fill: 'none', stroke: '#7FA83D', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.85 }, vfx);
      } else if (kind === 'dirt') {
        n = el('circle', { cx: 0, cy: 0, r: opt.r || 3.4, fill: '#8A7358', opacity: 0.85 }, vfx);
      } else if (kind === 'confetti') {
        n = el('polygon', { points: star(6, 2.6), fill: opt.color || '#FFD95B' }, vfx);
      } else {
        n = el('circle', { cx: 0, cy: 0, r: 3, fill: '#FFF' }, vfx);
      }
      const p = {
        node: n, x, y, life: 0,
        ttl: opt.ttl || 1.1,
        vx: opt.vx || 0, vy: opt.vy || 0,
        spin: opt.spin || 0, scale: opt.scale || 1,
        kind, drift: opt.drift || 0,
      };
      n.setAttribute('transform', 'translate(' + x + ',' + y + ')');
      particles.push(p);
      return p;
    }

    function star(R, r) {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? R : r;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        pts.push((Math.cos(a) * rad).toFixed(1) + ',' + (Math.sin(a) * rad).toFixed(1));
      }
      return pts.join(' ');
    }

    function clearVFX() {
      particles.forEach((p) => { if (p.node.parentNode) p.node.parentNode.removeChild(p.node); });
      particles.length = 0;
      while (vfx.firstChild) vfx.removeChild(vfx.firstChild);
    }

    /* ---------------- state machine ---------------- */

    function setState(next, data) {
      if (state === next && next !== 'eat') { /* still refresh data */ }
      state = next;
      t = 0;
      stateTimer = DURATION[next] || 0;
      clearVFX();
      if (next === 'sleep') {
        blinkHold = true;
      } else {
        blinkHold = false;
        api.setEyes(true);
      }
      applyPose(next);
      onEvent('state', { state: next, data: data || {} });
    }

    function applyPose(s) {
      const R = nodes.root;
      switch (s) {
        case 'sleep':
          R.setAttribute('transform', 'translate(0,26) scale(1,0.9)');
          break;
        case 'pet':
          nodes.head.setAttribute('transform', 'translate(0,0) rotate(-6 160 166)');
          break;
        default:
          R.setAttribute('transform', 'translate(0,0) scale(1,1)');
          nodes.head.setAttribute('transform', 'translate(0,0)');
      }
    }

    /* ---------------- continuous motion ---------------- */

    function continuous(dt) {
      const moodSpeed = idleSpeed;
      // breathing: 2.8s torso breath scaleY 1 -> 1.03 (4.2s when sleeping)
      const breathPeriod = state === 'sleep' ? 4.2 : 2.8;
      const breath = Math.sin((clock / breathPeriod) * Math.PI * 2) * 0.5 + 0.5;
      const bs = 1 + breath * (state === 'sleep' ? 0.045 : 0.03) * motionScale;

      if (state !== 'walk') {
        nodes.torso.setAttribute('transform',
          'translate(160,222) scale(1,' + bs.toFixed(4) + ') translate(-160,-222)');
      }

      // tail sway
      const wag = Math.sin(clock * (state === 'play' || state === 'celebrate' ? 6 : 2.2)) * (state === 'sleep' ? 4 : 11) * motionScale;
      nodes.tail.setAttribute('transform', 'translate(108,224) rotate(' + wag.toFixed(2) + ')');

      // blink cycle
      if (!blinkHold && state !== 'sleep') {
        if (blinking > 0) {
          blinking -= dt;
          if (blinking <= 0) { api.setEyes(true); blinkNext = 2.4 + Math.random() * 3.1; }
        } else {
          blinkNext -= dt;
          if (blinkNext <= 0) { api.setEyes(false); blinking = 0.13; }
        }
      }

      // ear twitch
      if (earTwitch > 0) {
        earTwitch -= dt;
        const a = Math.sin(earTwitch * 42) * 9 * motionScale;
        nodes.earL.setAttribute('transform', 'translate(122,108) rotate(' + a.toFixed(2) + ')');
        nodes.earR.setAttribute('transform', 'translate(198,108) rotate(' + (-a).toFixed(2) + ')');
      } else {
        earTwitchNext -= dt;
        if (earTwitchNext <= 0) { earTwitch = 0.35; earTwitchNext = 3 + Math.random() * 6; }
        nodes.earL.setAttribute('transform', 'translate(122,108)');
        nodes.earR.setAttribute('transform', 'translate(198,108)');
      }

      // pupil tracking within 5px radius
      const dx = Math.max(-5, Math.min(5, (pointer.x - 160) * 0.06));
      const dy = Math.max(-5, Math.min(5, (pointer.y - 170) * 0.05));
      api.pupilNodes().forEach((p) => {
        const base = p.dataset.baseX != null ? parseFloat(p.dataset.baseX) : (p.tagName === 'circle' ? parseFloat(p.getAttribute('cx') || 0) : 0);
        const baseY = p.dataset.baseY != null ? parseFloat(p.dataset.baseY) : (p.tagName === 'circle' ? parseFloat(p.getAttribute('cy') || 0) : 0);
        if (p.dataset.baseX == null) { p.dataset.baseX = base; p.dataset.baseY = baseY; }
        if (p.tagName === 'circle') {
          p.setAttribute('cx', (base + dx).toFixed(2));
          p.setAttribute('cy', (baseY + dy).toFixed(2));
        } else {
          p.setAttribute('transform', 'translate(' + dx.toFixed(2) + ',' + dy.toFixed(2) + ')');
        }
      });

      // arm idle sway
      const armS = Math.sin(clock * 1.6) * 3 * motionScale;
      if (state !== 'pet') {
        nodes.armL.setAttribute('transform', 'translate(118,206) rotate(' + armS.toFixed(2) + ')');
        nodes.armR.setAttribute('transform', 'translate(202,206) rotate(' + (-armS).toFixed(2) + ')');
      }
    }

    /* ---------------- action states ---------------- */

    function stepEat(dt) {
      t += dt;
      const total = DURATION.eat;
      const stage = t < total * 0.36 ? 0 : t < total * 0.7 ? 1 : 2;
      const sizes = [1, 0.6, 0.25];
      // chew cycle 6Hz
      const chew = Math.abs(Math.sin(t * Math.PI * 6)) * (motionScale > 0.5 ? 5 : 2);
      if (nodes.mouth) {
        const mp = nodes.mouthPos;
        nodes.mouth.setAttribute('transform', 'translate(0,' + chew.toFixed(2) + ')');
      }
      // jaw open amount
      nodes.head.setAttribute('transform', 'translate(0,' + (chew * 0.3).toFixed(2) + ')');
      // crumb particles at each bite stage
      if (stage !== eatStage) {
        eatStage = stage;
        if (stage > 0) {
          const mp = api.mouthWorld();
          for (let i = 0; i < 4; i++) {
            spawn('crumb', mp.x + (Math.random() * 20 - 10), mp.y, {
              vx: (Math.random() * 60 - 30), vy: -40 - Math.random() * 40, ttl: 0.7,
            });
          }
          if (callbacks.onChew) callbacks.onChew(stage);
        }
      }
      // the food item shrinking toward the mouth
      if (eatItem && eatItem.parentNode) {
        const mp = api.mouthWorld();
        const k = Math.min(1, t / (total * 0.45));
        const ix = eatItem.dataset.sx ? parseFloat(eatItem.dataset.sx) : 250;
        const iy = eatItem.dataset.sy ? parseFloat(eatItem.dataset.sy) : 150;
        const x = ix + (mp.x - ix) * k;
        const y = iy + (mp.y - iy) * k;
        eatItem.setAttribute('transform', 'translate(' + x + ',' + y + ') scale(' + (sizes[stage] * (1 - k * 0.2)).toFixed(2) + ')');
        eatItem.setAttribute('opacity', String(Math.max(0, 1 - k * 0.9)));
      }
      if (t >= total) {
        if (eatItem && eatItem.parentNode) eatItem.parentNode.removeChild(eatItem);
        eatItem = null; eatStage = -1;
        nodes.mouth.removeAttribute('transform');
        nodes.head.removeAttribute('transform');
        setState('idle');
        onEvent('eatDone', {});
      }
    }
    let eatItem = null, eatStage = -1;

    function stepWash(dt) {
      t += dt;
      // scrub wobble + rising bubbles with specular arcs
      const wob = Math.sin(t * 9) * 4 * motionScale;
      nodes.head.setAttribute('transform', 'translate(' + wob.toFixed(2) + ',0) rotate(' + (wob * 0.4).toFixed(2) + ' 160 166)');
      bubbleTimer -= dt;
      if (bubbleTimer <= 0) {
        bubbleTimer = 0.16;
        const bx = 120 + Math.random() * 80;
        const p = spawn('bubble', bx, 150 + Math.random() * 40, {
          r: 5 + Math.random() * 7, vy: -34 - Math.random() * 26, vx: (Math.random() * 16 - 8), ttl: 1.5 + Math.random(),
        });
        if (callbacks.onBubble) callbacks.onBubble(p);
      }
    }
    let bubbleTimer = 0;

    function stepPlay(dt) {
      t += dt;
      const total = DURATION.play + 0.4;
      if (t < 0.18) {
        // anticipation crouch
        const k = t / 0.18;
        nodes.root.setAttribute('transform', 'translate(0,' + (k * 10).toFixed(1) + ') scale(' + (1 + k * 0.06) + ',' + (1 - k * 0.1) + ')');
      } else if (t < 1.05) {
        // squash-and-stretch jump arc
        const k = (t - 0.18) / 0.87;
        const arc = Math.sin(k * Math.PI);
        nodes.root.setAttribute('transform',
          'translate(0,' + (-arc * 54 * motionScale).toFixed(1) + ') scale(' + (1 - arc * 0.05 + (k < 0.5 ? 0.06 : -0.02)) + ',' + (1 + arc * 0.07) + ')');
        // ear lag
        nodes.earL.setAttribute('transform', 'translate(122,108) rotate(' + (-18 * arc * motionScale).toFixed(1) + ')');
        nodes.earR.setAttribute('transform', 'translate(198,108) rotate(' + (18 * arc * motionScale).toFixed(1) + ')');
        if (arc > 0.95 && !playBurst) {
          playBurst = true;
          for (let i = 0; i < 5; i++) {
            spawn(i % 2 ? 'heart' : 'sparkle', 130 + Math.random() * 60, 120 + Math.random() * 40, {
              vx: Math.random() * 50 - 25, vy: -30 - Math.random() * 30, ttl: 1.2, scale: 0.8 + Math.random() * 0.6,
            });
          }
          if (callbacks.onBurst) callbacks.onBurst();
        }
      } else {
        nodes.root.setAttribute('transform', 'translate(0,0) scale(1,1)');
      }
      if (t >= total) {
        playBurst = false;
        nodes.root.setAttribute('transform', 'translate(0,0) scale(1,1)');
        setState('idle');
        onEvent('playDone', {});
      }
    }
    let playBurst = false;

    function stepPet(dt) {
      t += dt;
      // head tilts toward cursor, eyes close into happy arcs, blush rises
      const tilt = Math.max(-10, Math.min(10, (pointer.x - 160) * 0.09));
      nodes.head.setAttribute('transform', 'rotate(' + tilt.toFixed(2) + ' 160 166)');
      api.setEyes(false);
      api.setBlush(Math.min(0.85, api.blushNow = (api.blushNow || 0) + dt * 1.6));
      heartTimer -= dt;
      if (heartTimer <= 0) {
        heartTimer = 0.42;
        spawn('heart', 130 + Math.random() * 60, 120 + Math.random() * 30, {
          vx: Math.random() * 22 - 11, vy: -34, ttl: 1.4, scale: 0.7 + Math.random() * 0.5,
        });
      }
      if (callbacks.onPet) callbacks.onPet(dt);
    }
    let heartTimer = 0;

    function stepSleep(dt) {
      t += dt;
      nodes.root.setAttribute('transform', 'translate(0,26) scale(1,0.9)');
      zTimer -= dt;
      if (zTimer <= 0) {
        zTimer = 1.5;
        spawn('zzz', 196 + Math.random() * 10, 130, { vx: 14, vy: -18, ttl: 2.4, scale: 1 });
      }
      if (callbacks.onSleep) callbacks.onSleep(dt);
    }
    let zTimer = 0;

    function stepCelebrate(dt) {
      t += dt;
      const total = DURATION.celebrate;
      // double hop
      const k = t / total;
      const hop = Math.abs(Math.sin(k * Math.PI * 2)) * (motionScale > 0.5 ? 34 : 10);
      nodes.root.setAttribute('transform', 'translate(0,' + (-hop).toFixed(1) + ') scale(1,' + (1 + Math.sin(k * Math.PI * 4) * 0.04).toFixed(3) + ')');
      // arm wave
      nodes.armR.setAttribute('transform', 'translate(202,206) rotate(' + (-40 + Math.sin(t * 14) * 30).toFixed(1) + ')');
      nodes.armL.setAttribute('transform', 'translate(118,206) rotate(' + (-14).toFixed(1) + ')');
      if (Math.floor(t * 6) !== confFrame) {
        confFrame = Math.floor(t * 6);
        const colors = ['#FFD95B', '#FF6B8A', '#7FC7F0', '#8BD66B', '#C79BF0'];
        for (let i = 0; i < 3; i++) {
          spawn('confetti', 60 + Math.random() * 200, 60 + Math.random() * 60, {
            vx: Math.random() * 70 - 35, vy: 30 + Math.random() * 50, spin: Math.random() * 200 - 100,
            ttl: 1.3, color: colors[(Math.random() * colors.length) | 0],
          });
        }
      }
      if (t >= total) {
        nodes.root.setAttribute('transform', 'translate(0,0) scale(1,1)');
        setState('idle');
        onEvent('celebrateDone', {});
      }
    }
    let confFrame = -1;

    let walkPhase = 0;
    function stepWalk(dt) {
      t += dt;
      if (!walkTarget) { setState('idle'); return; }
      walkPhase += dt * 7;
      const sw = Math.sin(walkPhase) * 16 * motionScale;
      nodes.legBL.setAttribute('transform', 'translate(132,240) rotate(' + sw.toFixed(1) + ')');
      nodes.legBR.setAttribute('transform', 'translate(188,240) rotate(' + (-sw).toFixed(1) + ')');
      nodes.armL.setAttribute('transform', 'translate(118,206) rotate(' + (-sw * 0.7).toFixed(1) + ')');
      nodes.armR.setAttribute('transform', 'translate(202,206) rotate(' + (sw * 0.7).toFixed(1) + ')');
      const bob = Math.abs(Math.sin(walkPhase)) * 6;
      nodes.root.setAttribute('transform', 'translate(0,' + (-bob).toFixed(1) + ') scale(' + facing + ',1)');
      if (walkPhase % 1.4 < dt * 7) {
        spawn('puff', 160 - facing * 40, 268, { vx: -facing * 20, vy: -8, ttl: 0.6, r: 4 });
      }
      if (callbacks.onWalkStep) callbacks.onWalkStep(dt);
    }

    /* ---------------- particles update ---------------- */

    function stepParticles(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.ttl) {
          if (p.node.parentNode) p.node.parentNode.removeChild(p.node);
          particles.splice(i, 1);
          continue;
        }
        p.vy += 42 * dt; // gentle gravity, negative vy floats up
        p.x += (p.vx + (p.kind === 'bubble' ? Math.sin(p.life * 3) * 12 : 0)) * dt;
        p.y += p.vy * dt;
        const k = p.life / p.ttl;
        const s = p.scale * (p.kind === 'bubble' ? 1 + k * 0.4 : 1 - k * 0.35);
        let tr = 'translate(' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ') scale(' + s.toFixed(2) + ')';
        if (p.spin) tr += ' rotate(' + (p.spin * p.life).toFixed(1) + ')';
        p.node.setAttribute('transform', tr);
        p.node.setAttribute('opacity', String(Math.max(0, 1 - k * k)));
      }
    }

    /* ---------------- public ---------------- */

    const animator = {
      get state() { return state; },
      get activeStates() { return loopState ? [state, loopState] : [state]; },
      get reducedMotion() { return !!reduced.matches; },
      setState,
      setPointer(x, y) { pointer.x = x; pointer.y = y; },
      setFacing(dir) { facing = dir >= 0 ? 1 : -1; nodes.root.setAttribute('transform', 'scale(' + facing + ',1)'); },
      walkTo(x, y) { walkTarget = { x, y }; setState('walk'); },
      stopWalk() {
        walkTarget = null;
        nodes.legBL.setAttribute('transform', 'translate(132,240)');
        nodes.legBR.setAttribute('transform', 'translate(188,240)');
        nodes.root.setAttribute('transform', 'translate(0,0) scale(' + facing + ',1)');
        if (state === 'walk') setState('idle');
      },
      eat(foodNode) {
        eatItem = foodNode || null;
        if (eatItem) {
          eatItem.dataset.sx = eatItem.dataset.sx || '250';
          eatItem.dataset.sy = eatItem.dataset.sy || '150';
          vfx.appendChild(eatItem);
        }
        eatStage = -1;
        setState('eat');
      },
      washStart() { loopState = 'wash'; setState('wash'); },
      washStop() {
        loopState = null;
        nodes.head.removeAttribute('transform');
        if (callbacks.onRinse) callbacks.onRinse();
        setState('idle');
      },
      pet(dt) { if (state !== 'pet' && state !== 'sleep') setState('pet'); },
      petStop() {
        api.setEyes(true);
        nodes.head.removeAttribute('transform');
        api.setBlush(0);
        api.blushNow = 0;
        if (state === 'pet') setState('idle');
      },
      celebrate() { setState('celebrate'); },
      sleep(on) {
        if (on) { loopState = 'sleep'; setState('sleep'); }
        else if (loopState === 'sleep') { loopState = null; setState('idle'); }
      },
      setMood(mood) {
        api.setMood(mood);
        idleSpeed = mood === 'Ecstatic' || mood === 'Happy' ? 1.25 : mood === 'Sleepy' || mood === 'Lonely' ? 0.7 : 1;
      },
      tick(dt) {
        clock += dt;
        continuous(dt);
        switch (state) {
          case 'eat': stepEat(dt); break;
          case 'wash': stepWash(dt); break;
          case 'play': stepPlay(dt); break;
          case 'pet': stepPet(dt); break;
          case 'sleep': stepSleep(dt); break;
          case 'celebrate': stepCelebrate(dt); break;
          case 'walk': stepWalk(dt); break;
          default: break;
        }
        stepParticles(dt);
      },
      burst(kind, n, x, y) {
        for (let i = 0; i < (n || 5); i++) {
          spawn(kind, (x || 160) + Math.random() * 40 - 20, (y || 150) + Math.random() * 30 - 15, {
            vx: Math.random() * 60 - 30, vy: -30 - Math.random() * 40, ttl: 1.2,
          });
        }
      },
      spawn, clearVFX,
      dirtLayer(on) {
        // 2-4 drifting dirt specks + stink squiggles when hygiene < 35
        if (!on) {
          nodes.vfx.querySelectorAll('[data-dirt]').forEach((n) => n.parentNode && n.parentNode.removeChild(n));
          return;
        }
        const count = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < count; i++) {
          const dx = 110 + Math.random() * 100;
          const dy = 170 + Math.random() * 90;
          const d = spawn('dirt', dx, dy, { ttl: 9999, r: 2.6 + Math.random() * 1.6 });
          d.node.setAttribute('data-dirt', '1');
          d.node.setAttribute('opacity', '0.5');
          spawn('stink', dx + 4, dy - 10, { ttl: 9999 }).node.setAttribute('data-dirt', '1');
        }
      },
    };

    if (reduced.matches && reduced.addEventListener) {
      reduced.addEventListener('change', (e) => { motionScale = e.matches ? 0.35 : 1; });
    }

    return animator;
  }

  PAW.animator = { create, DURATION };
})();