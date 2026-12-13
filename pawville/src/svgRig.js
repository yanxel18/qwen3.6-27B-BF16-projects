/* ============================================================
   Pawville — svgRig.js
   Modular parametric SVG pet builder. Exposes:
     PAW.svgRig.build(opts) -> { svg, api }
       opts: { size, pet:{...}, interactive:true|false, uid }
     api:
       updateAppearance(pet)  — rebuilds geometry, keeps DOM/CSS anims
       updatePalette(pet)     — live gradient stop edits (no node churn)
       setMood(mood)          — eyebrows / mouth curve / blush
       joint(name)            — get a joint <g> by name
       node(id)               — get any node by id
       vfxLayer()             — the <g id="vfx-layer">
   ============================================================ */
(function () {
  'use strict';
  window.PAW = window.PAW || {};
  const P = window.PAW.palette;

  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#2B2330';
  const SW = 3.2;

  // ---- pivot coordinates (per spec §3.1) ----
  const PIVOT = {
    root: [160, 0],
    tail: [108, 224],
    legBackL: [132, 240],
    legBackR: [188, 240],
    torso: [160, 222],
    armL: [118, 206],
    armR: [202, 206],
    head: [160, 166],
    earL: [122, 108],
    earR: [198, 108],
  };

  // ---- species presets: head aspect, muzzle width, ear/tail defaults ----
  const SPECIES = {
    cat:      { headRX: 52, headRY: 46, muzzleW: 30, earDefault: 'pointy', tailDefault: 'swishy', faceX: 0,  faceY: -2, earLen: 30 },
    dog:      { headRX: 54, headRY: 48, muzzleW: 40, earDefault: 'floppy', tailDefault: 'swishy', faceX: 0,  faceY: 4,  earLen: 34 },
    bunny:    { headRX: 48, headRY: 50, muzzleW: 26, earDefault: 'loplong', tailDefault: 'bob',   faceX: 0,  faceY: 0,  earLen: 46 },
    fox:      { headRX: 50, headRY: 44, muzzleW: 36, earDefault: 'pointy', tailDefault: 'fluffy', faceX: 0,  faceY: 2,  earLen: 34 },
    redpanda: { headRX: 56, headRY: 46, muzzleW: 34, earDefault: 'tufted', tailDefault: 'ringed', faceX: 0,  faceY: 0,  earLen: 30 },
  };

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) {
      if (attrs[k] == null) continue;
      n.setAttribute(k === 'text' ? 'data-text' : k, String(attrs[k]));
    }
    if (attrs && attrs.text != null) n.textContent = String(attrs.text);
    if (parent) parent.appendChild(n);
    return n;
  }

  function setA(node, attrs) {
    for (const k in attrs) {
      if (attrs[k] == null) node.removeAttribute(k);
      else node.setAttribute(k, String(attrs[k]));
    }
  }

  /* ============================ gradients ============================ */

  function ensureDefs(svg, uid) {
    const defs = el('defs', null, svg);
    const fg = el('linearGradient', { id: 'grad-fur-body-' + uid, x1: '0', y1: '0', x2: '0', y2: '1' }, defs);
    for (let i = 0; i < 3; i++) el('stop', { offset: (i * 52) + '%' }, fg);
    const fh = el('linearGradient', { id: 'grad-fur-head-' + uid, x1: '0', y1: '0', x2: '0.2', y2: '1' }, defs);
    for (let i = 0; i < 3; i++) el('stop', { offset: (i * 52) + '%' }, fh);
    const rg = el('radialGradient', { id: 'grad-fur-belly-' + uid, cx: '0.5', cy: '0.38', r: '0.75' }, defs);
    for (let i = 0; i < 3; i++) el('stop', { offset: (i * 52) + '%' }, rg);
    const eg = el('radialGradient', { id: 'grad-eye-iris-' + uid, cx: '0.5', cy: '0.42', r: '0.62' }, defs);
    for (let i = 0; i < 3; i++) el('stop', { offset: (i * 52) + '%' }, eg);
    return defs;
  }

  function setStops(grad, stops) {
    const kids = grad.children;
    for (let i = 0; i < stops.length && i < kids.length; i++) {
      kids[i].setAttribute('offset', stops[i].offset);
      kids[i].setAttribute('stop-color', stops[i].color);
    }
  }

  /* ============================ geometry ============================ */

  const BODY_PATH =
    'M160,150 C198,150 226,182 226,222 C226,258 200,278 160,278 ' +
    'C120,278 94,258 94,222 C94,182 122,150 160,150 Z';
  const HEAD_PATH = (sp) =>
    'M160,' + (166 - sp.headRY) +
    ' C' + (160 + sp.headRX * 0.86) + ',' + (166 - sp.headRY) + ' ' + (160 + sp.headRX) + ',' + (166 - sp.headRY * 0.4) + ' ' + (160 + sp.headRX) + ',166' +
    ' C' + (160 + sp.headRX) + ',' + (166 + sp.headRY * 0.62) + ' ' + (160 + sp.headRX * 0.7) + ',' + (166 + sp.headRY) + ' 160,' + (166 + sp.headRY) +
    ' C' + (160 - sp.headRX * 0.7) + ',' + (166 + sp.headRY) + ' ' + (160 - sp.headRX) + ',' + (166 + sp.headRY * 0.62) + ' ' + (160 - sp.headRX) + ',166' +
    ' C' + (160 - sp.headRX) + ',' + (166 - sp.headRY * 0.4) + ' ' + (160 - sp.headRX * 0.86) + ',' + (166 - sp.headRY) + ' 160,' + (166 - sp.headRY) + ' Z';

  function earPath(shape, side, len) {
    // side: -1 left, +1 right; pivot at earL/earR
    const s = side;
    switch (shape) {
      case 'floppy':
        return 'M' + (-14 * s) + ',4 C' + (-30 * s) + ',10 ' + (-34 * s) + ',' + (len * 0.7) + ' ' + (-20 * s) + ',' + (len) +
               ' C' + (-8 * s) + ',' + (len + 6) + ' ' + (6 * s) + ',' + (len - 4) + ' ' + (10 * s) + ',' + (len * 0.5) +
               ' C' + (14 * s) + ',' + (len * 0.2) + ' ' + (10 * s) + ',-6 ' + (4 * s) + ',-10 Z';
      case 'loplong':
        return 'M' + (-8 * s) + ',2 C' + (-26 * s) + ',' + (len * 0.25) + ' ' + (-24 * s) + ',' + (len * 0.85) + ' ' + (-10 * s) + ',' + (len * 1.5) +
               ' C' + (-2 * s) + ',' + (len * 1.62) + ' ' + (10 * s) + ',' + (len * 1.5) + ' ' + (12 * s) + ',' + (len * 0.7) +
               ' C' + (14 * s) + ',' + (len * 0.2) + ' ' + (12 * s) + ',-8 ' + (2 * s) + ',-10 Z';
      case 'rounded':
        return 'M' + (-16 * s) + ',6 C' + (-22 * s) + ',' + (-len * 0.5) + ' ' + (22 * s) + ',' + (-len * 0.5) + ' ' + (16 * s) + ',6' +
               ' C' + (12 * s) + ',14 ' + (-12 * s) + ',14 ' + (-16 * s) + ',6 Z';
      case 'tufted':
        return 'M' + (-15 * s) + ',8 L' + (-20 * s) + ',' + (-len * 0.4) + ' L' + (-14 * s) + ',' + (-len * 0.55) +
               ' L' + (-10 * s) + ',' + (-len * 0.95) + ' L' + (-2 * s) + ',' + (-len * 0.6) +
               ' L' + (8 * s) + ',' + (-len * 0.8) + ' L' + (10 * s) + ',' + (-len * 0.3) +
               ' L' + (16 * s) + ',4 C' + (10 * s) + ',14 ' + (-8 * s) + ',16 ' + (-15 * s) + ',8 Z';
      case 'pointy':
      default:
        return 'M' + (-16 * s) + ',8 C' + (-18 * s) + ',' + (-len * 0.4) + ' ' + (-8 * s) + ',' + (-len) + ' ' + (2 * s) + ',' + (-len - 4) +
               ' C' + (10 * s) + ',' + (-len * 0.5) + ' ' + (18 * s) + ',-6 ' + (16 * s) + ',8' +
               ' C' + (10 * s) + ',16 ' + (-8 * s) + ',16 ' + (-16 * s) + ',8 Z';
    }
  }

  function tailGroup(g, kind, ramp) {
    // sinusoidal-capable multi-band tail, pivot at (0,0) relative to PIVOT.tail
    const ink = { stroke: INK, 'stroke-width': SW, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
    const bands = [];
    if (kind === 'bob') {
      el('circle', Object.assign({ cx: -6, cy: -6, r: 16, fill: 'url(#__FUR__)' }, ink), g);
      return { bands };
    }
    if (kind === 'fluffy') {
      const radii = [[14, -10, 0], [13, -26, 6], [11, -40, 12], [8, -50, 18]];
      radii.forEach((r, i) => {
        bands.push(el('circle', Object.assign({ cx: r[1], cy: r[2], r: r[0], fill: 'url(#__FUR__)' }, ink), g));
      });
      return { bands };
    }
    if (kind === 'curled') {
      el('path', Object.assign({
        d: 'M0,0 C-16,-8 -30,-24 -20,-42 C-12,-56 8,-54 12,-40 C15,-30 6,-24 0,-28',
        fill: 'none', stroke: INK, 'stroke-width': 15, 'stroke-linecap': 'round',
      }, null), g);
      const p = el('path', {
        d: 'M0,0 C-16,-8 -30,-24 -20,-42 C-12,-56 8,-54 12,-40 C15,-30 6,-24 0,-28',
        fill: 'none', stroke: 'url(#__FUR__)', 'stroke-width': 10, 'stroke-linecap': 'round',
      }, g);
      return { bands: [p] };
    }
    if (kind === 'ringed') {
      const d = 'M0,0 C-18,-6 -34,-18 -40,-40 C-44,-56 -34,-66 -22,-64';
      el('path', Object.assign({ d, fill: 'none', stroke: INK, 'stroke-width': 17, 'stroke-linecap': 'round' }, null), g);
      const p = el('path', { d, fill: 'none', stroke: 'url(#__FUR__)', 'stroke-width': 12, 'stroke-linecap': 'round' }, g);
      // rings as clipped bands over the tail stroke
      for (let i = 1; i <= 3; i++) {
        el('circle', { cx: -8 * i - 6, cy: -14 * i - 8, r: 6.4, fill: INK, opacity: 0.75 }, g);
      }
      return { bands: [p] };
    }
    // swishy default
    const d = 'M0,0 C-20,-4 -38,-16 -46,-38 C-52,-54 -44,-68 -30,-68';
    el('path', Object.assign({ d, fill: 'none', stroke: INK, 'stroke-width': 16, 'stroke-linecap': 'round' }, null), g);
    const p = el('path', { d, fill: 'none', stroke: 'url(#__FUR__)', 'stroke-width': 11, 'stroke-linecap': 'round' }, g);
    return { bands: [p] };
  }

  function patternNodes(kind, parent, ramp, clipId) {
    // Pattern layer clipped to #clip-body; returns list of shape nodes.
    const g = el('g', { 'clip-path': 'url(#' + clipId + ')' }, parent);
    const dark = P.css(ramp.midShadow);
    const darker = P.css(ramp.deepShadow);
    const white = P.cssA({ h: ramp.highlight.h, s: 18, l: 94 }, 1);
    const shapes = [];
    function add(tag, attrs) { shapes.push(el(tag, attrs, g)); }
    switch (kind) {
      case 'tabby':
        [[160, 158, 42], [150, 182, 46], [172, 204, 48], [152, 228, 46], [168, 250, 42]].forEach((s, i) => {
          add('path', { d: 'M' + (s[0] - s[2] * 0.5) + ',' + s[1] + ' Q' + s[0] + ',' + (s[1] + 12) + ' ' + (s[0] + s[2] * 0.5) + ',' + s[1],
            fill: 'none', stroke: darker, 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.9 });
        });
        break;
      case 'spots':
        [[126, 186, 11], [196, 200, 13], [148, 238, 9], [186, 250, 11], [110, 226, 8], [212, 234, 7]].forEach((s) => {
          add('ellipse', { cx: s[0], cy: s[1], rx: s[2], ry: s[2] * 0.86, fill: darker, opacity: 0.92 });
        });
        break;
      case 'tuxedo':
        add('path', { d: 'M160,152 C196,152 222,182 222,220 C222,242 212,262 196,272 L124,272 C108,262 98,242 98,220 C98,182 124,152 160,152 Z M160,168 C136,168 118,190 118,220 C118,244 132,262 160,266 C188,262 202,244 202,220 C202,190 184,168 160,168 Z',
          fill: white, 'fill-rule': 'evenodd' });
        break;
      case 'calico':
        add('ellipse', { cx: 126, cy: 196, rx: 26, ry: 22, fill: darker, opacity: 0.95, transform: 'rotate(-14 126 196)' });
        add('ellipse', { cx: 200, cy: 244, rx: 22, ry: 18, fill: P.css({ h: 28, s: 70, l: 58 }), opacity: 0.95, transform: 'rotate(10 200 244)' });
        add('ellipse', { cx: 176, cy: 172, rx: 16, ry: 13, fill: white, opacity: 0.9, transform: 'rotate(6 176 172)' });
        break;
      case 'star': {
        const stars = [[124, 190, 1], [190, 178, 0.8], [206, 232, 1.1], [136, 246, 0.9], [166, 214, 0.7]];
        stars.forEach((s) => {
          const pts = [];
          for (let i = 0; i < 10; i++) {
            const r = (i % 2 === 0 ? 9 : 4) * s[2];
            const a = (Math.PI / 5) * i - Math.PI / 2;
            pts.push((s[0] + Math.cos(a) * r).toFixed(1) + ',' + (s[1] + Math.sin(a) * r).toFixed(1));
          }
          add('polygon', { points: pts.join(' '), fill: '#FFE9A8', stroke: '#E8B84B', 'stroke-width': 1.4 });
        });
        break;
      }
      default: break; // solid
    }
    return { g, shapes };
  }

  function faceMarkings(kind, parent, ramp, clipId, sp) {
    const g = el('g', { 'clip-path': 'url(#' + clipId + ')' }, parent);
    const darker = P.css(ramp.deepShadow);
    if (kind === 'tuxedo') {
      el('path', {
        d: 'M160,' + (166 - sp.headRY) + ' L' + (160 - sp.headRX) + ',' + (166 + sp.headRY * 0.3) +
           ' Q160,' + (166 + sp.headRY * 0.9) + ' ' + (160 + sp.headRX) + ',' + (166 + sp.headRY * 0.3) + ' Z',
        fill: P.cssA({ h: ramp.highlight.h, s: 18, l: 94 }, 1), opacity: 0.96,
      }, g);
    } else if (kind === 'calico') {
      el('ellipse', { cx: 160 - sp.headRX * 0.55, cy: 166 - sp.headRY * 0.45, rx: 20, ry: 16, fill: darker, opacity: 0.9, transform: 'rotate(-12 ' + (160 - sp.headRX * 0.55) + ' ' + (166 - sp.headRY * 0.45) + ')' }, g);
    } else if (kind === 'tabby') {
      [-18, 0, 18].forEach((dx) => {
        el('path', {
          d: 'M' + (160 + dx - 6) + ',' + (166 - sp.headRY + 2) + ' Q' + (160 + dx) + ',' + (166 - sp.headRY + 16) + ' ' + (160 + dx + 6) + ',' + (166 - sp.headRY + 2),
          fill: 'none', stroke: darker, 'stroke-width': 7, 'stroke-linecap': 'round', opacity: 0.85,
        }, g);
      });
    } else if (kind === 'star') {
      el('polygon', {
        points: starPoints(160 + sp.headRX * 0.5, 166 - sp.headRY * 0.5, 8, 3.6),
        fill: '#FFE9A8', stroke: '#E8B84B', 'stroke-width': 1.2,
      }, g);
    }
    return g;
  }

  function starPoints(cx, cy, R, r) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const rad = (i % 2 === 0 ? R : r);
      const a = (Math.PI / 5) * i - Math.PI / 2;
      pts.push((cx + Math.cos(a) * rad).toFixed(1) + ',' + (cy + Math.sin(a) * rad).toFixed(1));
    }
    return pts.join(' ');
  }

  /* ============================ eyes ============================ */

  function eyeNodes(style, parent, cx, cy, ramp) {
    // Returns { openG, closedG, pupil } — pupil offset clamped to r=5 by animator.
    const g = el('g', null, parent);
    const openG = el('g', null, g);
    const closedG = el('g', { opacity: 0 }, g);
    let pupil = null;
    const ink = P.faceInk(ramp);

    if (style === 'sleepy') {
      el('path', { d: 'M-13,2 Q0,-8 13,2', fill: 'none', stroke: ink.ink, 'stroke-width': 4, 'stroke-linecap': 'round' }, openG);
      el('path', { d: 'M-13,0 Q0,-9 13,0', fill: 'none', stroke: ink.ink, 'stroke-width': 4, 'stroke-linecap': 'round' }, closedG);
      return { openG, closedG, pupil: null, cx, cy };
    }
    if (style === 'wink') {
      // wink = permanently closed happy arc in both channels so blinks stay seamless
      el('path', { d: 'M-12,2 Q0,-9 12,2', fill: 'none', stroke: ink.ink, 'stroke-width': 4, 'stroke-linecap': 'round' }, openG);
      el('path', { d: 'M-12,2 Q0,-9 12,2', fill: 'none', stroke: ink.ink, 'stroke-width': 4, 'stroke-linecap': 'round' }, closedG);
      return { openG, closedG, pupil: null, cx, cy };
    }

    const rx = style === 'almond' ? 12 : 10.5;
    const ry = style === 'almond' ? 8 : 12;
    if (style === 'almond') {
      el('path', { d: 'M-12,0 Q0,-11 12,0 Q0,10 -12,0 Z', fill: '#FFFFFF', stroke: ink.ink, 'stroke-width': 2.6 }, openG);
      pupil = el('circle', { cx: 0, cy: 0, r: 5, fill: 'url(#__IRIS__)' }, openG);
      el('circle', { cx: -2.2, cy: -2.4, r: 1.8, fill: '#FFFFFF', opacity: 0.95 }, openG);
    } else if (style === 'starry') {
      el('ellipse', { cx: 0, cy: 0, rx: rx, ry: ry, fill: '#FFFFFF', stroke: ink.ink, 'stroke-width': 2.6 }, openG);
      pupil = el('polygon', { points: starPoints(0, 1, 6.4, 2.8), fill: 'url(#__IRIS__)' }, openG);
      el('circle', { cx: -3.4, cy: -3.8, r: 1.9, fill: '#FFFFFF', opacity: 0.95 }, openG);
      el('circle', { cx: 3.6, cy: 3.2, r: 1.3, fill: '#FFFFFF', opacity: 0.8 }, openG);
    } else {
      el('ellipse', { cx: 0, cy: 0, rx: rx, ry: ry, fill: '#FFFFFF', stroke: ink.ink, 'stroke-width': 2.6 }, openG);
      pupil = el('circle', { cx: 0, cy: 1, r: 5.2, fill: 'url(#__IRIS__)' }, openG);
      el('circle', { cx: -2.6, cy: -2.8, r: 2.2, fill: '#FFFFFF', opacity: 0.95 }, openG);
    }

    // closed (blink) lid — happy arc for blink-down
    el('path', { d: 'M-11,2 Q0,-8 11,2', fill: 'none', stroke: ink.ink, 'stroke-width': 3.6, 'stroke-linecap': 'round' }, closedG);
    return { openG, closedG, pupil, cx, cy };
  }

  /* ============================ build ============================ */

  function build(opts) {
    opts = opts || {};
    const uid = opts.uid || ('p' + Math.random().toString(36).slice(2, 8));
    const size = opts.size || 320;
    const pet = opts.pet || PAW.state.defaultPet();
    const sp = SPECIES[pet.species] || SPECIES.cat;

    const svg = el('svg', {
      viewBox: '0 0 320 320', width: size, height: size,
      role: 'img', 'aria-label': pet.name + ' the ' + pet.species,
    });
    svg.dataset.uid = uid;

    const defs = ensureDefs(svg, uid);
    // clip paths for pattern bleed control
    const cp = el('clipPath', { id: 'clip-body-' + uid }, defs);
    el('path', { d: BODY_PATH }, cp);
    const cph = el('clipPath', { id: 'clip-head-' + uid }, defs);
    const headPathD = HEAD_PATH(sp);
    el('path', { d: headPathD }, cph);

    // ---- root ----
    const root = el('g', { id: 'pet-root' }, svg);
    el('ellipse', { id: 'ground-shadow', cx: 160, cy: 282, rx: 64, ry: 14, fill: INK, opacity: 0.14 }, root);

    // ---- tail ----
    const tailG = el('g', { id: 'joint-tail' }, root);
    tailG.dataset.pivot = PIVOT.tail.join(',');

    // ---- back legs ----
    function leg(pivot, behind) {
      const g = el('g', { id: 'joint-leg-' + (behind ? 'back-l' : 'back-r') }, root);
      g.dataset.pivot = pivot.join(',');
      const ink = { stroke: INK, 'stroke-width': SW, 'stroke-linejoin': 'round' };
      el('rect', Object.assign({ x: pivot[0] - 13, y: pivot[1] - 26, width: 26, height: 46, rx: 12, fill: 'url(#__FUR__)' }, ink), g);
      el('ellipse', Object.assign({ cx: pivot[0], cy: pivot[1] + 18, rx: 16, ry: 8, fill: 'url(#__FUR__)' }, ink), g);
      return g;
    }
    const legBL = leg(PIVOT.legBackL, true);
    const legBR = leg(PIVOT.legBackR, false);

    // ---- torso ----
    const torsoG = el('g', { id: 'joint-torso' }, root);
    torsoG.dataset.pivot = PIVOT.torso.join(',');
    el('path', { id: 'body-base', d: BODY_PATH, fill: 'url(#__FUR__)', stroke: INK, 'stroke-width': SW, 'stroke-linejoin': 'round' }, torsoG);
    const bellyClip = 'clip-body-' + uid;
    el('path', { id: 'belly-patch', d: 'M160,178 C186,178 202,202 202,228 C202,254 184,268 160,268 C136,268 118,254 118,228 C118,202 134,178 160,178 Z',
      fill: 'url(#__BELLY__)', 'clip-path': 'url(#' + bellyClip + ')' }, torsoG);
    const patternLayer = el('g', { id: 'pattern-layer' }, torsoG);
    const outfitSlot = el('g', { id: 'slot-outfit' }, torsoG);

    // ---- arms ----
    function arm(pivot, id) {
      const g = el('g', { id: id }, root);
      g.dataset.pivot = pivot.join(',');
      el('rect', { x: pivot[0] - 11, y: pivot[1] - 8, width: 22, height: 40, rx: 11, fill: 'url(#__FUR__)', stroke: INK, 'stroke-width': SW, 'stroke-linejoin': 'round' }, g);
      el('ellipse', { cx: pivot[0], cy: pivot[1] + 30, rx: 13, ry: 9, fill: 'url(#__FUR__)', stroke: INK, 'stroke-width': SW, 'stroke-linejoin': 'round' }, g);
      return g;
    }
    const armL = arm(PIVOT.armL, 'joint-arm-l');
    const armR = arm(PIVOT.armR, 'joint-arm-r');

    // ---- head ----
    const headG = el('g', { id: 'joint-head' }, root);
    headG.dataset.pivot = PIVOT.head.join(',');
    const earL = el('g', { id: 'joint-ear-l' }, headG);
    earL.dataset.pivot = PIVOT.earL.join(',');
    const earR = el('g', { id: 'joint-ear-r' }, headG);
    earR.dataset.pivot = PIVOT.earR.join(',');
    el('path', { id: 'head-base', d: headPathD, fill: 'url(#__FUR__)', stroke: INK, 'stroke-width': SW, 'stroke-linejoin': 'round' }, headG);
    const faceMarkG = el('g', { id: 'face-markings' }, headG);
    const browG = el('g', { id: 'slot-eyebrows' }, headG);
    const eyesG = el('g', { id: 'slot-eyes' }, headG);
    const muzzleG = el('g', { id: 'slot-muzzle' }, headG);
    const blushG = el('g', { id: 'slot-blush', opacity: 0 }, headG);
    const hatG = el('g', { id: 'slot-hat' }, headG);

    // vfx layer above everything
    const vfx = el('g', { id: 'vfx-layer' }, svg);

    /* ---------------- nodes registry ---------------- */
    const nodes = {
      svg, root, shadow: svg.querySelector('#ground-shadow'),
      tail: tailG, legBL, legBR, torso: torsoG, bodyBase: torsoG.querySelector('#body-base'),
      belly: torsoG.querySelector('#belly-patch'), patternLayer, outfitSlot,
      armL, armR, head: headG, earL, earR,
      headBase: headG.querySelector('#head-base'), faceMarkG, browG, eyesG,
      muzzleG, blushG, hatG, vfx, defs,
    };

    /* ---------------- palette application ---------------- */

    function paintGradients(p) {
      const ramp = P.rampFor(p.base);
      const furStops = P.furGradientStops(ramp);
      const bellyStops = [
        { offset: '0%', color: P.css({ h: ramp.highlight.h, s: Math.max(8, ramp.base.s - 30), l: Math.min(96, ramp.base.l + 22) }) },
        { offset: '55%', color: P.css({ h: ramp.highlight.h, s: Math.max(8, ramp.base.s - 24), l: Math.min(94, ramp.base.l + 14) }) },
        { offset: '100%', color: P.css(ramp.base) },
      ];
      const irisStops = P.irisStops(p.eyeColor);
      setStops(svg.querySelector('#grad-fur-body-' + uid), furStops);
      setStops(svg.querySelector('#grad-fur-head-' + uid), furStops);
      setStops(svg.querySelector('#grad-fur-belly-' + uid), bellyStops);
      setStops(svg.querySelector('#grad-eye-iris-' + uid), irisStops);
      return ramp;
    }

    /* ---------------- geometry rebuild ---------------- */

    function rebuildGeometry(p) {
      const ramp = paintGradients(p);
      const ink = P.faceInk(ramp);
      setA(nodes.headBase, { d: headPathD });
      setA(nodes.bodyBase, { d: BODY_PATH });

      // resolve __FUR__ / __IRIS__ tokens across the rig (keeps DOM alive)
      svg.querySelectorAll('[fill="url(#__FUR__)"]').forEach((n) => n.setAttribute('fill', 'url(#grad-fur-body-' + uid + ')'));
      svg.querySelectorAll('[stroke="url(#__FUR__)"]').forEach((n) => n.setAttribute('stroke', 'url(#grad-fur-body-' + uid + ')'));

      // ---- ears ----
      rebuildEars(p, ink);
      // ---- tail ----
      tailG.textContent = '';
      tailG.setAttribute('transform', 'translate(' + PIVOT.tail[0] + ',' + PIVOT.tail[1] + ')');
      tailGroup(tailG, p.tail, ramp);
      tailG.querySelectorAll('[fill="url(#__FUR__)"]').forEach((n) => n.setAttribute('fill', 'url(#grad-fur-belly-' + uid + ')'));
      tailG.querySelectorAll('[stroke="url(#__FUR__)"]').forEach((n) => n.setAttribute('stroke', 'url(#grad-fur-body-' + uid + ')'));

      // ---- pattern + markings ----
      patternLayer.textContent = '';
      patternNodes(p.pattern, patternLayer, ramp, bellyClip);
      faceMarkG.textContent = '';
      faceMarkings(p.pattern, faceMarkG, ramp, 'clip-head-' + uid, sp);

      // ---- eyes ----
      eyesG.textContent = '';
      const eyeY = 166 + sp.faceY - 4;
      const lx = 160 - 24 + sp.faceX, rx = 160 + 24 + sp.faceX;
      const left = eyeNodes(p.eyes === 'wink' ? 'round' : p.eyes, eyesG, lx, eyeY, ramp);
      left.openG.setAttribute('transform', 'translate(' + lx + ',' + eyeY + ')');
      left.closedG.setAttribute('transform', 'translate(' + lx + ',' + eyeY + ')');
      const right = eyeNodes(p.eyes, eyesG, rx, eyeY, ramp);
      right.openG.setAttribute('transform', 'translate(' + rx + ',' + eyeY + ')');
      right.closedG.setAttribute('transform', 'translate(' + rx + ',' + eyeY + ')');
      eyesG.querySelectorAll('[fill="url(#__IRIS__)"]').forEach((n) => n.setAttribute('fill', 'url(#grad-eye-iris-' + uid + ')'));

      // ---- muzzle ----
      muzzleG.textContent = '';
      buildMuzzle(muzzleG, p, sp, ramp, ink);

      // ---- blush ----
      blushG.textContent = '';
      const blushColor = P.css({ h: Math.max(0, ramp.base.h - 10), s: 70, l: 70 });
      [-1, 1].forEach((s) => {
        el('ellipse', { cx: 160 + s * 34 + sp.faceX, cy: 166 + sp.faceY + 16, rx: 11, ry: 6.4, fill: blushColor, opacity: 0.8 }, blushG);
      });

      // ---- eyebrows ----
      browG.textContent = '';
      nodes.brows = {};
      buildBrows(browG, 'neutral', sp, ramp, ink);

      // ---- outfit & hat ----
      outfitSlot.textContent = '';
      buildOutfit(outfitSlot, p.outfit, ramp);
      hatG.textContent = '';
      buildHat(hatG, p.hat, sp, ramp);

      // re-paint any remaining tokens (pattern layer etc.)
      svg.querySelectorAll('[fill="url(#__FUR__)"],[stroke="url(#__FUR__)"]').forEach((n) => {
        if (n.getAttribute('fill') === 'url(#__FUR__)') n.setAttribute('fill', 'url(#grad-fur-body-' + uid + ')');
        if (n.getAttribute('stroke') === 'url(#__FUR__)') n.setAttribute('stroke', 'url(#grad-fur-body-' + uid + ')');
      });
      svg.querySelectorAll('[fill="url(#__IRIS__)"],[stroke="url(#__IRIS__)"]').forEach((n) => {
        if (n.getAttribute('fill') === 'url(#__IRIS__)') n.setAttribute('fill', 'url(#grad-eye-iris-' + uid + ')');
      });

      // keep iris references valid for rebuilt eye pupils
      svg.querySelectorAll('#slot-eyes [fill="url(#__IRIS__)"]').forEach((n) => n.setAttribute('fill', 'url(#grad-eye-iris-' + uid + ')'));

      nodes.ramp = ramp;
      nodes.ink = ink;
      nodes.sp = sp;
      return ramp;
    }

    function rebuildEars(p, ink) {
      const shape = p.ears;
      const innerTint = P.css({ h: Math.max(0, ramp(p).base.h - 14), s: 55, l: 78 });
      function ramp(x) { return P.rampFor(x.base); }
      earL.textContent = ''; earR.textContent = '';
      const inner = el('g', null, null);
      [[earL, -1, PIVOT.earL], [earR, 1, PIVOT.earR]].forEach((pair) => {
        const g = pair[0], s = pair[1], piv = pair[2];
        g.setAttribute('transform', 'translate(' + piv[0] + ',' + piv[1] + ')');
        const d = earPath(shape, s, sp.earLen);
        el('path', { d, fill: 'url(#grad-fur-body-' + uid + ')', stroke: INK, 'stroke-width': SW, 'stroke-linejoin': 'round' }, g);
        // inner-ear tint: same geometry scaled toward the pivot
        el('path', { d, fill: innerTint, stroke: 'none', opacity: 0.9, transform: 'scale(0.55)' }, g);
      });
    }

    function buildMuzzle(parent, p, sp, ramp, ink) {
      const my = 166 + sp.faceY + 14;
      const mx = 160 + sp.faceX;
      const w = sp.muzzleW;
      // snout patch
      el('ellipse', { cx: mx, cy: my, rx: w * 0.62, ry: w * 0.42,
        fill: P.css({ h: ramp.highlight.h, s: Math.max(10, ramp.base.s - 26), l: Math.min(95, ramp.base.l + 20) }),
        stroke: ink.line, 'stroke-width': 2, opacity: 0.9 }, parent);
      // nose
      el('path', { d: 'M' + (mx - 7) + ',' + (my - 8) + ' L' + (mx + 7) + ',' + (my - 8) + ' L' + mx + ',' + (my - 1) + ' Z',
        fill: ink.nose, stroke: ink.line, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, parent);
      // mouth — path#mouth is animated by the animator
      const mouth = el('path', { id: 'mouth', d: mouthPath(p.mouth, mx, my + 6), fill: 'none',
        stroke: ink.line, 'stroke-width': 3, 'stroke-linecap': 'round' }, parent);
      // whiskers for cat/fox
      if (p.species === 'cat' || p.species === 'fox') {
        [-1, 1].forEach((s) => {
          [0, 6].forEach((dy) => {
            el('path', { d: 'M' + (mx + s * 16) + ',' + (my + dy) + ' L' + (mx + s * (34 + w * 0.2)) + ',' + (my + dy - 3 + dy * 0.4),
              stroke: ink.line, 'stroke-width': 2, 'stroke-linecap': 'round', opacity: 0.75 }, parent);
          });
        });
      }
      nodes.mouth = mouth;
      nodes.mouthPos = { x: mx, y: my + 6 };
    }

    function mouthPath(mouth, mx, my) {
      switch (mouth) {
        case 'open': return 'M' + (mx - 9) + ',' + my + ' Q' + mx + ',' + (my + 14) + ' ' + (mx + 9) + ',' + my;
        case 'cat': return 'M' + (mx - 12) + ',' + (my - 3) + ' Q' + (mx - 6) + ',' + (my + 6) + ' ' + mx + ',' + my + ' Q' + (mx + 6) + ',' + (my + 6) + ' ' + (mx + 12) + ',' + (my - 3);
        case 'fang': return 'M' + (mx - 11) + ',' + (my - 2) + ' Q' + mx + ',' + (my + 10) + ' ' + (mx + 11) + ',' + (my - 2) + ' M' + (mx - 5) + ',' + (my + 3) + ' L' + (mx - 3) + ',' + (my + 9) + ' L' + (mx - 1) + ',' + (my + 3);
        case 'smile':
        default: return 'M' + (mx - 11) + ',' + my + ' Q' + mx + ',' + (my + 9) + ' ' + (mx + 11) + ',' + my;
      }
    }

    function buildBrows(parent, mood, sp, ramp, ink) {
      const y = 166 + sp.faceY - 26;
      const lx = 160 - 24 + sp.faceX, rx = 160 + 24 + sp.faceX;
      const cfg = {
        neutral:   { l: [[lx - 11, y, lx + 11, y]], r: [[rx - 11, y, rx + 11, y]], w: 3.4 },
        happy:     { l: [[lx - 11, y + 3, lx + 11, y - 1]], r: [[rx - 11, y - 1, rx + 11, y + 3]], w: 3.4 },
        sleepy:    { l: [[lx - 11, y + 2, lx + 11, y + 4]], r: [[rx - 11, y + 4, rx + 11, y + 2]], w: 3 },
        surprised: { l: [[lx - 10, y - 5, lx + 10, y - 7]], r: [[rx - 10, y - 7, rx + 10, y - 5]], w: 3 },
        grumpy:    { l: [[lx - 11, y - 4, lx + 11, y + 4]], r: [[rx - 11, y + 4, rx + 11, y - 4]], w: 4 },
      }[mood] || { l: [[lx - 11, y, lx + 11, y]], r: [[rx - 11, y, rx + 11, y]], w: 3.4 };
      const out = { l: [], r: [] };
      cfg.l.forEach((b) => out.l.push(el('path', { d: 'M' + b[0] + ',' + b[1] + ' L' + b[2] + ',' + b[3], stroke: ink.ink, 'stroke-width': cfg.w, 'stroke-linecap': 'round', fill: 'none' }, parent)));
      cfg.r.forEach((b) => out.r.push(el('path', { d: 'M' + b[0] + ',' + b[1] + ' L' + b[2] + ',' + b[3], stroke: ink.ink, 'stroke-width': cfg.w, 'stroke-linecap': 'round', fill: 'none' }, parent)));
      nodes.brows = { mood, left: out.l[0], right: out.r[0] };
    }

    function buildOutfit(parent, id, ramp) {
      if (!id) return;
      const ink = { stroke: INK, 'stroke-width': SW, 'stroke-linejoin': 'round' };
      switch (id) {
        case 'star-cape':
          el('path', Object.assign({ d: 'M118,196 L202,196 L214,286 L106,286 Z', fill: '#5B4BD6' }, ink), parent);
          el('polygon', { points: starPoints(160, 238, 20, 9), fill: '#FFD95B', stroke: '#E8A83B', 'stroke-width': 2 }, parent);
          break;
        case 'red-bow':
          el('path', Object.assign({ d: 'M140,176 L160,188 L140,200 Z', fill: '#E24B4B' }, ink), parent);
          el('path', Object.assign({ d: 'M180,176 L160,188 L180,200 Z', fill: '#E24B4B' }, ink), parent);
          el('circle', Object.assign({ cx: 160, cy: 188, r: 7, fill: '#C43232' }, ink), parent);
          break;
        case 'striped-scarf':
          el('path', Object.assign({ d: 'M124,190 Q160,214 196,190 L196,206 Q160,230 124,206 Z', fill: '#4E9BE0' }, ink), parent);
          el('path', Object.assign({ d: 'M178,214 L192,214 L188,258 L174,254 Z', fill: '#4E9BE0' }, ink), parent);
          [132, 150, 168, 186].forEach((x) => el('rect', { x: x, y: 196, width: 8, height: 26, fill: '#FFFFFF', opacity: 0.85, transform: 'rotate(-4 ' + x + ' 200)' }, parent));
          break;
        case 'cozy-overalls':
          el('path', Object.assign({ d: 'M128,208 L192,208 L196,272 L124,272 Z', fill: '#5B7FD6' }, ink), parent);
          el('rect', Object.assign({ x: 138, y: 186, width: 12, height: 26, rx: 4, fill: '#5B7FD6' }, ink), parent);
          el('rect', Object.assign({ x: 170, y: 186, width: 12, height: 26, rx: 4, fill: '#5B7FD6' }, ink), parent);
          el('circle', Object.assign({ cx: 144, cy: 212, r: 4, fill: '#FFD95B' }, ink), parent);
          el('circle', Object.assign({ cx: 176, cy: 212, r: 4, fill: '#FFD95B' }, ink), parent);
          break;
        default: break;
      }
    }

    function buildHat(parent, id, sp, ramp) {
      if (!id) return;
      const ink = { stroke: INK, 'stroke-width': SW, 'stroke-linejoin': 'round' };
      const topY = 166 - sp.headRY - 2;
      switch (id) {
        case 'cozy-beanie':
          el('path', Object.assign({ d: 'M' + (160 - 44) + ',' + (topY + 16) + ' Q160,' + (topY - 34) + ' ' + (160 + 44) + ',' + (topY + 16) + ' Z', fill: '#5BD68A' }, ink), parent);
          el('rect', Object.assign({ x: 160 - 46, y: topY + 10, width: 92, height: 16, rx: 8, fill: '#3BAE68' }, ink), parent);
          el('circle', Object.assign({ cx: 160, cy: topY - 26, r: 9, fill: '#FFFFFF' }, ink), parent);
          break;
        case 'crown':
          el('path', Object.assign({ d: 'M' + (160 - 36) + ',' + (topY + 12) + ' L' + (160 - 36) + ',' + (topY - 14) + ' L' + (160 - 18) + ',' + (topY + 2) + ' L160,' + (topY - 20) + ' L' + (160 + 18) + ',' + (topY + 2) + ' L' + (160 + 36) + ',' + (topY - 14) + ' L' + (160 + 36) + ',' + (topY + 12) + ' Z', fill: '#FFD95B' }, ink), parent);
          el('circle', { cx: 160, cy: topY - 4, r: 4, fill: '#E24B8A' }, parent);
          break;
        case 'red-bow-hat':
          el('path', Object.assign({ d: 'M' + (160 - 34) + ',' + (topY + 6) + ' L160,' + (topY - 14) + ' L' + (160 + 34) + ',' + (topY + 6) + ' Z', fill: '#E24B4B' }, ink), parent);
          break;
        case 'leaf':
          el('path', Object.assign({ d: 'M160,' + (topY + 8) + ' Q' + (160 - 26) + ',' + (topY - 20) + ' ' + (160 - 4) + ',' + (topY - 34) + ' Q' + (160 + 16) + ',' + (topY - 18) + ' ' + (160 + 4) + ',' + (topY + 8) + ' Z', fill: '#5BAA3F' }, ink), parent);
          el('path', { d: 'M160,' + (topY + 6) + ' L' + (160 - 8) + ',' + (topY - 26), stroke: '#3B7A28', 'stroke-width': 2, fill: 'none' }, parent);
          break;
        case 'glasses':
        case 'round-glasses': {
          const gy = 166 + sp.faceY - 4;
          [-24, 24].forEach((dx) => {
            el('circle', Object.assign({ cx: 160 + dx + sp.faceX, cy: gy, r: 14, fill: 'none' }, ink, { 'stroke-width': 3 }), parent);
          });
          el('path', Object.assign({ d: 'M' + (160 - 10) + ',' + gy + ' L' + (160 + 10) + ',' + gy, fill: 'none' }, ink), parent);
          break;
        }
        case 'frog-hat': {
          const ty = 166 - sp.headRY - 2;
          el('path', Object.assign({ d: 'M' + (160 - 40) + ',' + (ty + 14) + ' Q160,' + (ty - 26) + ' ' + (160 + 40) + ',' + (ty + 14) + ' Z', fill: '#6DBB45' }, ink), parent);
          [-20, 20].forEach((dx) => {
            el('circle', Object.assign({ cx: 160 + dx, cy: ty - 8, r: 11, fill: '#FFFFFF' }, ink), parent);
            el('circle', { cx: 160 + dx, cy: ty - 8, r: 4.4, fill: INK }, parent);
          });
          break;
        }
        default: break;
      }
    }

    /* ---------------- public api ---------------- */

    let currentPet = Object.assign({}, pet);
    rebuildGeometry(currentPet);

    const api = {
      uid, svg, nodes,
      getPet() { return currentPet; },
      updateAppearance(p) {
        currentPet = Object.assign({}, currentPet, p);
        // Keep gradient live for palette-only changes; rebuild geometry for the rest.
        rebuildGeometry(currentPet);
        return api;
      },
      updatePalette(p) {
        const prevInk = nodes.ink;
        currentPet = Object.assign({}, currentPet, p);
        const ramp = paintGradients(currentPet);
        const newInk = P.faceInk(ramp);
        // If the coat crossed the light/dark luminance threshold, face ink
        // must flip (dark hue-matched ink <-> soft light ink) — rebuild the
        // geometry so mouth, nose, brows and whiskers stay legible.
        if (prevInk && prevInk.dark !== newInk.dark) {
          rebuildGeometry(currentPet);
          return api;
        }
        // blush follows base hue
        const blushColor = P.css({ h: Math.max(0, ramp.base.h - 10), s: 70, l: 70 });
        nodes.blushG.querySelectorAll('ellipse').forEach((n) => n.setAttribute('fill', blushColor));
        nodes.ramp = ramp;
        nodes.ink = newInk;
        return api;
      },
      setMood(mood) {
        buildBrows(nodes.browG, mood === 'Ecstatic' || mood === 'Happy' ? 'happy'
          : mood === 'Sleepy' ? 'sleepy'
          : mood === 'Hungry' ? 'surprised'
          : mood === 'Grimy' || mood === 'Lonely' ? 'grumpy' : 'neutral',
          nodes.sp || sp, nodes.ramp || P.rampFor(currentPet.base), nodes.ink || P.faceInk(P.rampFor(currentPet.base)));
        // mouth curve follows mood
        if (nodes.mouth && nodes.mouthPos) {
          const mp = nodes.mouthPos;
          const d = mood === 'Ecstatic' ? 'M' + (mp.x - 12) + ',' + mp.y + ' Q' + mp.x + ',' + (mp.y + 13) + ' ' + (mp.x + 12) + ',' + mp.y
            : mood === 'Lonely' || mood === 'Hungry' ? 'M' + (mp.x - 10) + ',' + (mp.y + 4) + ' Q' + mp.x + ',' + (mp.y - 5) + ' ' + (mp.x + 10) + ',' + (mp.y + 4)
            : mouthPath(currentPet.mouth, mp.x, mp.y);
          nodes.mouth.setAttribute('d', d);
        }
        return api;
      },
      setEyes(open) {
        // each eye wrapper holds exactly [openG, closedG]
        Array.from(nodes.eyesG.children).forEach((wrapper) => {
          const openG = wrapper.children[0];
          const closedG = wrapper.children[1];
          if (openG) openG.setAttribute('opacity', open ? 1 : 0);
          if (closedG) closedG.setAttribute('opacity', open ? 0 : 1);
        });
        return api;
      },
      setBlush(a) {
        nodes.blushG.setAttribute('opacity', Math.max(0, Math.min(1, a)));
        return api;
      },
      joint(name) { return nodes[name] || null; },
      node(id) { return svg.querySelector('#' + id); },
      vfxLayer() { return nodes.vfx; },
      headWorld() { return { x: PIVOT.head[0], y: PIVOT.head[1] }; },
      mouthWorld() { return nodes.mouthPos || { x: 160, y: 190 }; },
      eyeNodes() {
        return Array.from(nodes.eyesG.querySelectorAll(':scope > g > g')).map((g) => g);
      },
      pupilNodes() {
        return Array.from(nodes.eyesG.querySelectorAll('[fill^="url(#grad-eye-iris"],circle, polygon')).filter((n) => n.getAttribute('fill') && n.getAttribute('fill').indexOf('grad-eye-iris') >= 0);
      },
    };
    return { svg, api };
  }

  PAW.svgRig = { build, SPECIES, INK, SW, PIVOT, BODY_PATH };
})();