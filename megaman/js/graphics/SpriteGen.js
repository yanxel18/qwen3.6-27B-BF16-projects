/* MEGA-CORE 10 — SpriteGen.js
 * Procedural pixel-art bakery. Every sprite in the game is generated here at
 * boot: parametric rigs + shaded primitives baked into offscreen canvases and
 * registered in Phaser's TextureManager with named frames. No image files.
 *
 * Baked texture keys (see SpriteGen.KEYS):
 *   p_x / p_z / p_a        player sheets, 24x24 frames
 *   e_met … e_goliath      enemy sheets
 *   b_flame … b_omega      boss sheets, 48x48 frames
 *   t_s1 … t_s10           stage tilesets, 16 tiles of 16x16
 *   i_*                    items, icons, FX
 */
(function () {
  'use strict';

  /* ================================================================== */
  /* Pixel canvas helpers                                               */
  /* ================================================================== */

  function newCanvas (w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    return { c: c, g: g };
  }

  /* An undefined palette color is always a bug (index 0 / null means
   * transparent and is intentional); fail loudly at the call site. */
  function need (col) {
    if (col === undefined) throw new Error('SpriteGen: undefined palette color');
    return col;
  }

  function px (g, x, y, col) {
    if (col === undefined) need(col);
    if (!col) return;
    g.fillStyle = col;
    g.fillRect(x, y, 1, 1);
  }

  function rect (g, x, y, w, h, col) {
    if (col === undefined) need(col);
    if (!col || w <= 0 || h <= 0) return;
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  }

  function frameRect (g, x, y, w, h, col) {
    if (col === undefined) need(col);
    if (!col) return;
    g.fillStyle = col;
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y + h - 1, w, 1);
    g.fillRect(x, y, 1, h);
    g.fillRect(x + w - 1, y, 1, h);
  }

  function ellipseFill (g, cx, cy, rx, ry, col) {
    if (col === undefined) need(col);
    if (!col) return;
    g.fillStyle = col;
    for (var y = -ry; y <= ry; y++) {
      var span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
      if (span > 0) g.fillRect(cx - span, cy + y, span * 2 + 1, 1);
    }
  }

  /* Shaded rect: light top rows, base fill, dark bottom rows (16-bit look). */
  function srect (g, x, y, w, h, pal, light, base, dark) {
    if (base === undefined) need(base);
    rect(g, x, y, w, h, base);
    if (light) rect(g, x, y, w, 1, light);
    if (w > 1 && light) rect(g, x, y + 1, 1, h - 2, light);
    if (dark) rect(g, x, y + h - 1, w, 1, dark);
  }

  function ellipseShade (g, cx, cy, rx, ry, pal, light, base, dark) {
    if (base === undefined) need(base);
    if (light === undefined) need(light);
    ellipseFill(g, cx, cy, rx, ry, base);
    // top highlight
    g.fillStyle = light;
    for (var y = -ry; y <= -Math.ceil(ry * 0.35); y++) {
      var span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
      if (span > 0) g.fillRect(cx - span + 1, cy + y, Math.max(1, span * 2 - 1), 1);
    }
    // bottom shadow
    g.fillStyle = dark;
    for (var y2 = Math.ceil(ry * 0.45); y2 <= ry; y2++) {
      var span2 = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y2 * y2) / (ry * ry))));
      if (span2 > 0) g.fillRect(cx - span2, cy + y2, span2 * 2 + 1, 1);
    }
  }

  /* Convert silhouette edges to outline color (crisp 16-bit contour). */
  function autoOutline (g, w, h, col) {
    var img = g.getImageData(0, 0, w, h);
    var d = img.data;
    var add = [];
    function opaque (x, y) {
      if (x < 0 || y < 0 || x >= w || y >= h) return false;
      return d[(y * w + x) * 4 + 3] > 8;
    }
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (opaque(x, y)) continue;
        if (opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1)) {
          add.push(x, y);
        }
      }
    }
    g.fillStyle = col;
    for (var i = 0; i < add.length; i += 2) g.fillRect(add[i], add[i + 1], 1, 1);
  }

  /* Parse a palette array into [idx] -> css color shortcuts. */
  function C (pal) { return pal; }

  /* ================================================================== */
  /* Hero rig — 24x24 chibi robot, facing right                         */
  /* ================================================================== */
  /* opts: { char, leg, arm, blink, dy, lean, jet }
   * leg:  stand|run0|run1|run2|run3|tuck|spread|dash|climbA|climbB
   * arm:  down|fwd|up|fire|charge|slash1|slash2|slash3|hurt|climb
   */

  function drawHero (g, pal, opts) {
    var P = C(pal);
    var o = P[1], li = P[2], ba = P[3], da = P[4];
    var tl = P[5], tm = P[6], td = P[7];
    var skin = P[8], glow = P[9];
    var char = opts.char || 'x';
    var dx = opts.lean ? 1 : 0;
    var dy = opts.dy || 0;

    function R (x, y, w, h, col) { rect(g, x + dx, y + dy, w, h, col); }
    function S (x, y, w, h) { srect(g, x + dx, y + dy, w, h, P, li, ba, da); }

    /* ---- back arm ---- */
    if (opts.arm === 'climb') {
      R(5, 8, 2, 5, ba); R(5, 8, 2, 1, li);           // raised back arm
      R(5, 7, 2, 2, tl);                               // hand
    } else if (opts.arm === 'hurt') {
      R(5, 9, 2, 4, ba); R(4, 8, 2, 2, tl);
    } else {
      // relaxed back arm; swings with the run cycle so the stride reads
      var swing = opts.leg === 'run0' ? -1 : (opts.leg === 'run2' ? 1 : 0);
      R(5 + swing, 11, 2, 5, da);
      R(5 + swing, 15, 2, 2, td);
    }

    /* ---- back leg (behind torso) ---- */
    drawHeroLeg(g, opts, R, S, true);

    /* ---- torso ---- */
    S(7, 10, 10, 7);                                   // chest block
    R(8, 10, 8, 1, tl);                                // collar trim
    R(7, 13, 10, 1, da);                               // chest seam
    R(11, 11, 2, 2, glow);                             // core light
    px(g, 11 + dx, 11 + dy, P[14] || '#fff');
    R(7, 16, 10, 1, da);                               // waist

    /* ---- front leg ---- */
    drawHeroLeg(g, opts, R, S, false);

    /* ---- head ---- */
    // helmet dome — big smooth NES-style shell
    ellipseShade(g, 12 + dx, 5 + dy, 7, 5, P, li, ba, da);
    R(5, 5, 15, 4, ba);                                // helmet body
    R(7, 1, 11, 1, li);                                // dome highlight
    // crest groove — raised ridge with dark centre line
    R(11, 0, 3, 5, tm);
    R(12, 0, 1, 4, da);
    // ear pods with light rim + trim dot
    ellipseFill(g, 5 + dx, 6 + dy, 2, 2, td);
    ellipseFill(g, 19 + dx, 6 + dy, 2, 2, td);
    px(g, 5 + dx, 5 + dy, li); px(g, 19 + dx, 5 + dy, li);
    px(g, 5 + dx, 7 + dy, tl); px(g, 19 + dx, 7 + dy, tl);
    // face plate — wide, big eyes
    R(7, 4, 11, 5, P[15]);
    if (opts.blink) {
      R(8, 6, 3, 1, P[13]);
      R(13, 6, 3, 1, P[13]);
    } else {
      ellipseFill(g, 9 + dx, 6 + dy, 1, 2, P[13]);
      ellipseFill(g, 15 + dx, 6 + dy, 1, 2, P[13]);
      px(g, 9 + dx, 7 + dy, o); px(g, 15 + dx, 7 + dy, o);
    }
    // chin / mouth guard
    R(8, 9, 9, 1, da);

    /* ---- character-specific head details ---- */
    if (char === 'z') {                                 // Z fin crest
      R(11, 0, 2, 2, P[9]); px(g, 12 + dx, 0 + dy, P[14] || '#fff');
    } else if (char === 'a') {                          // A antenna pods
      R(5, 3, 2, 3, tm); R(17, 3, 2, 3, tm);
      px(g, 5 + dx, 3 + dy, glow); px(g, 18 + dx, 3 + dy, glow);
    }

    /* ---- front arm / weapon ---- */
    drawHeroArm(g, opts, pal, R, S);

    /* ---- dash jets (Unit-A) ---- */
    if (opts.jet) {
      ellipseFill(g, 5 + dx, 13 + dy, 2, 1, P[10]);
      ellipseFill(g, 4 + dx, 13 + dy, 1, 1, P[12]);
    }

    autoOutline(g, 24, 24, o);
  }

  function drawHeroLeg (g, opts, R, S, back) {
    var P = C(opts._pal);
    var da = P[4], ba = P[3], li = P[2];
    var sole = P[7];
    var leg = opts.leg || 'stand';
    var shade = back ? function (x, y, w, h) { rect(g, x, y, w, h, da); } :
                       function (x, y, w, h) { S(x, y, w, h); };

    function legPair (fx, bx) {
      // back leg — oversized NES boots with light rim + dark sole
      if (back) {
        rect(g, bx, 16, 3, 4, da);
        rect(g, bx - 1, 20, 6, 3, da);
        rect(g, bx - 1, 22, 6, 1, sole);
      } else {
        S(fx, 16, 4, 4);
        S(fx - 1, 20, 6, 3);
        rect(g, fx - 1, 20, 6, 1, li);
        rect(g, fx - 1, 22, 6, 1, sole);
      }
    }

    switch (leg) {
      case 'run0': legPair(14, 8); break;    // full contact stride
      case 'run1': legPair(11, 12); break;   // passing pose (bobs)
      case 'run2': legPair(8, 14); break;    // mirrored full stride
      case 'run3': legPair(12, 10); break;   // recovery stride (bobs)
      case 'tuck':
        if (back) { rect(g, 8, 17, 3, 3, da); rect(g, 7, 19, 5, 2, sole); }
        else { S(12, 17, 3, 4); S(12, 20, 5, 2); rect(g, 12, 21, 5, 1, sole); }
        break;
      case 'spread':
        if (back) { rect(g, 7, 17, 3, 4, da); rect(g, 6, 20, 4, 2, sole); }
        else { S(13, 17, 3, 5); S(13, 21, 5, 2); rect(g, 13, 22, 5, 1, sole); }
        break;
      case 'dash':
        if (back) { rect(g, 6, 18, 5, 3, da); rect(g, 5, 20, 4, 2, sole); }
        else { S(11, 17, 4, 3); S(13, 19, 5, 2); rect(g, 13, 20, 5, 1, sole); }
        break;
      case 'climbA': legPair(12, 9); break;
      case 'climbB': legPair(9, 12); break;
      default: // stand
        legPair(12, 8);
    }
  }

  function drawHeroArm (g, opts, pal, R, S) {
    var P = C(pal);
    var o = P[1], li = P[2], ba = P[3], da = P[4], tl = P[5], tm = P[6];
    var skin = P[8], glow = P[9];
    var arm = opts.arm || 'down';
    var char = opts.char || 'x';

    function hand (x, y) { R(x, y, 2, 2, tl); }

    switch (arm) {
      case 'fwd':
        R(16, 11, 4, 2, ba); hand(19, 11);
        break;
      case 'up':
        R(16, 8, 2, 4, ba); hand(16, 7);
        break;
      case 'fire': // buster / vulcan extended
        if (char === 'a') {
          R(16, 10, 5, 2, ba); R(16, 13, 5, 2, ba);
          R(20, 10, 2, 2, tm); R(20, 13, 2, 2, tm);
          px(g, 22 + (opts.lean ? 1 : 0), 11, P[12]);
          px(g, 22 + (opts.lean ? 1 : 0), 14, P[12]);
        } else {
          R(16, 11, 5, 4, ba);                    // buster barrel
          R(16, 11, 5, 1, li);
          R(16, 14, 5, 1, da);
          rect(g, 21, 11, 2, 4, tm);              // muzzle ring
          frameRect(g, 21, 11, 2, 4, o);
          px(g, 22, 12, '#fff');
        }
        break;
      case 'charge':
        R(16, 11, 5, 4, ba);
        ellipseFill(g, 23, 13, 2, 2, P[10]);
        ellipseFill(g, 23, 13, 1, 1, P[11]);
        break;
      case 'slash1': // horizontal saber
        R(16, 11, 3, 2, ba);
        rect(g, 18, 11, 6, 1, P[12]);             // blade
        rect(g, 18, 12, 5, 1, P[13] || '#fff');
        break;
      case 'slash2': // raised blade
        R(15, 9, 3, 3, ba);
        rect(g, 17, 3, 1, 7, P[12]);
        rect(g, 18, 4, 1, 6, P[13] || '#fff');
        break;
      case 'slash3': // overhead finisher
        R(16, 8, 3, 3, ba);
        rect(g, 18, 10, 6, 2, P[12]);
        rect(g, 18, 11, 6, 1, P[13] || '#fff');
        break;
      case 'hurt':
        break; // back arm already flung
      case 'climb':
        R(16, 8, 2, 5, ba); hand(16, 7);
        break;
      default: // down
        R(16, 11, 2, 5, ba);
        R(16, 15, 2, 2, tm);
    }
  }

  /* Frame tables ------------------------------------------------------ */

  function heroFrames (charId) {
    var f = [];
    function add (name, o) { f.push({ name: name, o: o }); }
    add('idle0', { leg: 'stand', arm: 'down' });
    add('idle1', { leg: 'stand', arm: 'down', dy: 1 });
    add('blink', { leg: 'stand', arm: 'down', blink: true });
    add('run0', { leg: 'run0', arm: 'down', lean: 1 });
    add('run1', { leg: 'run1', arm: 'down', lean: 1, dy: 1 });
    add('run2', { leg: 'run2', arm: 'down', lean: 1 });
    add('run3', { leg: 'run3', arm: 'down', lean: 1, dy: 1 });
    add('jump', { leg: 'tuck', arm: 'up' });
    add('fall', { leg: 'spread', arm: 'up' });
    add('dash', { leg: 'dash', arm: 'fwd', lean: 1, jet: charId === 'a' });
    add('wall', { leg: 'tuck', arm: 'up', lean: 1 });
    add('climb0', { leg: 'climbA', arm: 'climb' });
    add('climb1', { leg: 'climbB', arm: 'climb' });
    if (charId === 'z') {
      add('slash1', { leg: 'stand', arm: 'slash1' });
      add('slash2', { leg: 'run1', arm: 'slash2' });
      add('slash3', { leg: 'spread', arm: 'slash3' });
      add('hurt', { leg: 'spread', arm: 'hurt', lean: 0 });
    } else {
      add('fire', { leg: 'stand', arm: 'fire' });
      add('charge', { leg: 'stand', arm: 'charge' });
      add('hurt', { leg: 'spread', arm: 'hurt' });
    }
    return f;
  }

  function bakePlayerSheet (scene, palObj, charId) {
    // PAL.x/z/a are {id,label,colors}; the rigs index raw arrays.
    var pal = palObj.colors || palObj;
    var frames = heroFrames(charId);
    var tex = makeSheet(scene, 'p_' + charId, 24, 24, frames.map(function (fr) {
      return {
        name: fr.name,
        draw: function (g) {
          var o = {};
          for (var k in fr.o) o[k] = fr.o[k];
          o.char = charId;
          o._pal = pal;
          drawHero(g, pal, o);
        }
      };
    }));
    return tex;
  }

  /* ================================================================== */
  /* Sheet builder                                                      */
  /* ================================================================== */

  function makeSheet (scene, key, fw, fh, frames) {
    var sheet = newCanvas(fw * frames.length, fh);
    var sg = sheet.c.getContext('2d');
    sg.imageSmoothingEnabled = false;
    var tex = scene.textures.addCanvas(key, sheet.c);
    frames.forEach(function (fr, i) {
      var tmp = newCanvas(fw, fh);
      fr.draw(tmp.g);
      sg.drawImage(tmp.c, i * fw, 0);
      tex.add(fr.name, 0, i * fw, 0, fw, fh);
    });
    tex.refresh && tex.refresh();
    return tex;
  }

  function makeFrame (scene, key, w, h, draw) {
    var tmp = newCanvas(w, h);
    draw(tmp.g);
    return scene.textures.addCanvas(key, tmp.c);
  }

  /* ================================================================== */
  /* Enemy builders                                                     */
  /* ================================================================== */

  function drawMet (g, P, f) { // 16x16 — f: 0/1 helmet idle, 2 pop, 3 attack
    var o = P[1];
    if (f <= 1) {
      ellipseShade(g, 8, 11, 7, 4, P, P[3], P[4], P[13]);       // helmet dome
      rect(g, 2, 12, 13, 3, P[4]);
      rect(g, 2, 14, 13, 1, P[13]);
      rect(g, 4, 8, 9, 1, P[3]);
      if (f === 1) { rect(g, 6, 9, 5, 1, P[14]); }              // seam glint
    } else {
      ellipseFill(g, 8, 6, 6, 5, P[2]);                          // body popped up
      ellipseFill(g, 8, 6, 5, 4, P[3]);
      rect(g, 3, 9, 11, 4, P[4]);                                // body base
      rect(g, 3, 12, 11, 2, P[13]);
      // eyes
      rect(g, 5, 4, 2, 2, o); rect(g, 9, 4, 2, 2, o);
      px(g, 5, 4, P[9]); px(g, 10, 4, P[9]);
      if (f === 3) { rect(g, 6, 8, 4, 2, o); px(g, 7, 8, P[9]); } // mouth open
      // helmet pushed back on head
      ellipseFill(g, 8, 1, 6, 2, P[4]);
    }
    autoOutline(g, 16, 16, o);
  }

  function drawJoe (g, P, f) { // 24x24 — 0 idle,1 block,2 jump,3 fire,4 stagger
    var o = P[1], li = P[2], ba = P[3], da = P[4], tl = P[5];
    function body (dx, dy) {
      ellipseShade(g, 12 + dx, 6 + dy, 5, 4, P, li, ba, da);     // helmet
      rect(g, 8 + dx, 9 + dy, 9, 3, P[15]);                       // face
      rect(g, 9 + dx, 10 + dy, 2, 1, f === 4 ? o : P[9]);        // eyes (x when stagger)
      rect(g, 13 + dx, 10 + dy, 2, 1, f === 4 ? o : P[9]);
      srect(g, 8 + dx, 12 + dy, 8, 6, P, li, ba, da);             // torso
      rect(g, 9 + dx, 18 + dy, 2, 4, da); rect(g, 13 + dx, 18 + dy, 2, 4, da); // legs
      rect(g, 8 + dx, 21 + dy, 4, 2, P[7]); rect(g, 12 + dx, 21 + dy, 4, 2, P[7]);
    }
    if (f === 1) { // block: shield forward
      body(0, 0);
      rect(g, 17, 6, 3, 14, P[6]); frameRect(g, 17, 6, 3, 14, o);
      rect(g, 18, 8, 1, 10, P[5]);
    } else if (f === 2) { // jump: knees up
      body(0, -1);
      rect(g, 9, 19, 2, 2, da); rect(g, 13, 19, 2, 2, da);
    } else if (f === 3) { // fire: rifle out
      body(0, 0);
      rect(g, 16, 13, 7, 2, P[6]); frameRect(g, 16, 13, 7, 2, o);
      px(g, 23, 13, P[9]); px(g, 23, 14, P[9]);
    } else if (f === 4) { // stagger
      body(-1, 0);
      px(g, 10, 3, P[9]); px(g, 14, 2, P[9]);
    } else {
      body(0, 0);
      rect(g, 16, 13, 3, 2, da);
    }
    autoOutline(g, 24, 24, o);
  }

  function drawBatton (g, P, f) { // 16x16 — 0/1 hang, 2/3 swoop
    var o = P[1], li = P[2], ba = P[3], da = P[4];
    if (f <= 1) {
      ellipseShade(g, 8, 5, 4, 3, P, li, ba, da);                // folded body
      rect(g, 5, 8, 6, 3, da);
      px(g, 6, 5, f === 1 ? P[9] : o); px(g, 9, 5, f === 1 ? P[9] : o);
      rect(g, 7, 11, 2, 2, P[6]);                                 // claws
    } else {
      // wings spread
      rect(g, 0, 4, 6, 2, ba); rect(g, 10, 4, 6, 2, ba);
      rect(g, 1, 6, 5, 2, da); rect(g, 10, 6, 5, 2, da);
      ellipseShade(g, 8, 7, 3, 3, P, li, ba, da);
      px(g, 7, 6, P[9]); px(g, 9, 6, P[9]);
      rect(g, 7, 10, 2, 2, da);
      if (f === 3) { rect(g, 2, 2, 4, 1, li); rect(g, 10, 2, 4, 1, li); }
    }
    autoOutline(g, 16, 16, o);
  }

  function drawHeli (g, P, f) { // 20x20 — 0/1 rotor, 2 alert, 3 drop
    var o = P[1], li = P[2], ba = P[3], da = P[4];
    // rotor
    if (f % 2 === 0) { rect(g, 1, 1, 18, 1, P[6]); rect(g, 9, 2, 2, 2, da); }
    else { rect(g, 6, 1, 8, 1, P[5]); rect(g, 9, 2, 2, 2, da); }
    ellipseShade(g, 10, 9, 6, 4, P, li, ba, da);                 // body
    rect(g, 4, 9, 12, 3, da);
    ellipseFill(g, 13, 8, 3, 2, P[8]);                           // cockpit glass
    px(g, 13, 8, P[9]);
    rect(g, 3, 11, 3, 2, P[6]);                                  // tail
    rect(g, 2, 10, 1, 4, P[5]);
    if (f === 2) { px(g, 6, 12, P[9]); px(g, 8, 12, P[9]); }     // alert eyes
    if (f === 3) {                                               // bomb bay open
      rect(g, 8, 14, 4, 2, o);
      ellipseFill(g, 10, 17, 2, 2, P[10]);
      px(g, 10, 16, P[12]);
    } else {
      rect(g, 8, 13, 4, 1, da);
    }
    autoOutline(g, 20, 20, o);
  }

  function drawHopper (g, P, f) { // 20x24 — 0 crouch,1 leap,2 air,3 land,4 fire
    var o = P[1], li = P[2], ba = P[3], da = P[4];
    var yOff = (f === 0 || f === 3) ? 3 : 0;
    // legs
    if (f === 1 || f === 2) {
      rect(g, 5, 18 + yOff, 3, 4, da); rect(g, 12, 17, 3, 5, da);
      rect(g, 4, 21, 5, 2, P[7]); rect(g, 11, 21, 5, 2, P[7]);
    } else {
      rect(g, 4, 17, 4, 4, da); rect(g, 12, 17, 4, 4, da);
      rect(g, 3, 20, 6, 3, P[7]); rect(g, 11, 20, 6, 3, P[7]);
    }
    ellipseShade(g, 10, 10 + yOff, 7, 6, P, li, ba, da);         // body
    rect(g, 4, 12 + yOff, 12, 3, da);
    // cannon snout
    if (f === 4) {
      rect(g, 14, 8 + yOff, 6, 3, P[6]); frameRect(g, 14, 8 + yOff, 6, 3, o);
      px(g, 19, 9 + yOff, P[9]);
    } else {
      rect(g, 13, 9 + yOff, 4, 3, P[6]);
    }
    // eyes
    rect(g, 7, 6 + yOff, 2, 2, o); rect(g, 11, 6 + yOff, 2, 2, o);
    px(g, 7, 6 + yOff, P[11]); px(g, 11, 6 + yOff, P[11]);
    autoOutline(g, 20, 24, o);
  }

  function drawGabyoall (g, P, f) { // 24x16 — saw crawler, 0-2 saw spin, 3 mouth
    var o = P[1], li = P[2], ba = P[3], da = P[4];
    // treads
    rect(g, 2, 11, 20, 4, da);
    for (var i = 0; i < 5; i++) px(g, 3 + i * 4 + (f % 2), 12, P[6]);
    for (var j = 0; j < 5; j++) px(g, 5 + j * 4 + (f % 2), 14, P[6]);
    // body
    srect(g, 4, 4, 16, 7, P, li, ba, da);
    // saw teeth on front
    var sx = f === 3 ? 20 : 19;
    rect(g, sx, 6, 3, 3, P[5]);
    px(g, sx + 2, 6, P[12]); px(g, sx + 2, 8, P[12]);
    // eye
    rect(g, 7, 6, 3, 2, f === 3 ? P[9] : o);
    px(g, 8, 6, f === 3 ? '#fff' : P[9]);
    // ceiling/floor spikes
    px(g, 6, 3, P[6]); px(g, 12, 3, P[6]); px(g, 17, 3, P[6]);
    autoOutline(g, 24, 16, o);
  }

  function drawShield (g, P, f) { // 28x20 — 0/1 move, 2 telegraph, 3 charge
    var o = P[1], li = P[2], ba = P[3], da = P[4];
    var lean = (f === 2) ? -2 : (f === 3 ? 2 : 0);
    // spikes bumper (front = right)
    for (var i = 0; i < 4; i++) {
      rect(g, 24 + lean, 5 + i * 3, 3, 2, P[6]);
      px(g, 27 + lean, 5 + i * 3, P[5]);
    }
    srect(g, 4 + lean, 6, 20, 9, P, li, ba, da);                  // hull
    rect(g, 6 + lean, 15, 4, 4, da); rect(g, 16 + lean, 15, 4, 4, da); // wheels
    ellipseFill(g, 8 + lean, 17, 2, 2, P[7]);
    ellipseFill(g, 18 + lean, 17, 2, 2, P[7]);
    rect(g, 8 + lean, 8, 6, 3, P[15]);                            // visor slit
    px(g, 9 + lean, 9, f === 2 ? P[9] : P[10]);
    px(g, 12 + lean, 9, f === 2 ? P[9] : P[10]);
    if (f === 3) { rect(g, 0, 8, 4, 1, P[6]); rect(g, 0, 11, 3, 1, P[5]); } // speed lines
    autoOutline(g, 28, 20, o);
  }

  function drawTurret (g, P, f) { // 20x20 — 0 idle,1 track,2 charge,3 fire
    var o = P[1], li = P[2], ba = P[3], da = P[4];
    ellipseShade(g, 10, 12, 7, 6, P, li, ba, da);                 // dome base
    rect(g, 3, 14, 14, 5, da);
    var ang = f === 1 ? 1 : 0;
    // barrel (points right, tilts with frame)
    rect(g, 12, 8 - ang, 7, 3, P[6]);
    frameRect(g, 12, 8 - ang, 7, 3, o);
    if (f === 2) { ellipseFill(g, 19, 9 - ang, 2, 2, P[9]); }
    if (f === 3) { px(g, 19, 9 - ang, '#fff'); px(g, 19, 8 - ang, P[9]); }
    rect(g, 7, 9, 4, 3, P[15]);
    px(g, 8, 10, f === 2 ? P[9] : P[10]);
    autoOutline(g, 20, 20, o);
  }

  function drawTotem (g, P, f) { // 16x16 segment — 0 idle,1 alert,2 fire,3 damaged
    var o = P[1], li = P[2], ba = P[3], da = P[4];
    srect(g, 3, 2, 10, 12, P, li, ba, da);
    rect(g, 3, 2, 10, 1, li);
    rect(g, 2, 13, 12, 2, da);                                    // joint ring
    // eye band
    rect(g, 4, 5, 8, 3, P[15]);
    var eye = f === 2 ? P[9] : (f === 1 ? P[10] : o);
    rect(g, 5, 6, 2, 1, eye); rect(g, 9, 6, 2, 1, eye);
    if (f === 2) { rect(g, 12, 6, 4, 2, P[6]); px(g, 15, 6, P[9]); } // cannon out
    if (f === 3) {
      rect(g, 5, 9, 6, 1, o);
      px(g, 4, 4, P[12]); px(g, 11, 11, P[12]);
    }
    autoOutline(g, 16, 16, o);
  }

  function drawGoliath (g, P, f) { // 40x40 — mid-boss mech, 0..5 frames
    var o = P[1], li = P[2], ba = P[3], da = P[4], tl = P[5];
    var walk = (f === 1 || f === 2) ? (f === 1 ? 1 : -1) : 0;
    // legs
    srect(g, 10, 28, 7, 8, P, li, ba, da);
    srect(g, 23, 28, 7, 8, P, li, ba, da);
    rect(g, 9, 35, 9, 4, da); rect(g, 22, 35, 9, 4, da);
    if (walk > 0) { rect(g, 10, 28, 7, 3, da); }
    // torso
    srect(g, 8, 12, 24, 16, P, li, ba, da);
    rect(g, 8, 12, 24, 2, tl);
    // cockpit weak point
    ellipseFill(g, 20, 20, 5, 4, P[15]);
    ellipseFill(g, 20, 20, 4, 3, P[8]);
    ellipseFill(g, 20, 20, 2, 2, f === 5 ? P[9] : P[10]);
    px(g, 19, 19, '#fff');
    // head
    srect(g, 15, 5, 10, 7, P, li, ba, da);
    rect(g, 17, 8, 6, 2, P[15]);
    px(g, 18, 8, f === 3 ? P[9] : P[10]); px(g, 21, 8, f === 3 ? P[9] : P[10]);
    // shoulder cannons
    srect(g, 2, 10, 7, 8, P, li, ba, da);
    srect(g, 31, 10, 7, 8, P, li, ba, da);
    if (f === 3) { // rocket punch extended
      rect(g, 31, 12, 9, 4, tl); frameRect(g, 31, 12, 9, 4, o);
      ellipseFill(g, 38, 14, 3, 3, P[10]); px(g, 38, 14, '#fff');
    }
    if (f === 4) { // ground pound — arms raised
      rect(g, 3, 4, 6, 7, ba); rect(g, 31, 4, 6, 7, ba);
      rect(g, 2, 2, 8, 3, tl); rect(g, 30, 2, 8, 3, tl);
    }
    if (f === 5) { // missiles
      rect(g, 3, 6, 2, 2, P[10]); rect(g, 35, 6, 2, 2, P[10]);
      rect(g, 5, 3, 2, 2, P[12]); rect(g, 33, 3, 2, 2, P[12]);
    }
    autoOutline(g, 40, 40, o);
  }

  function bakeEnemies (scene) {
    var E = PAL.enemy;
    makeSheet(scene, 'e_met', 16, 16, [
      { name: 'idle0', draw: function (g) { drawMet(g, E.met, 0); } },
      { name: 'idle1', draw: function (g) { drawMet(g, E.met, 1); } },
      { name: 'alert', draw: function (g) { drawMet(g, E.met, 2); } },
      { name: 'attack', draw: function (g) { drawMet(g, E.met, 3); } }
    ]);
    makeSheet(scene, 'e_joe', 24, 24, [
      { name: 'idle', draw: function (g) { drawJoe(g, E.joe, 0); } },
      { name: 'block', draw: function (g) { drawJoe(g, E.joe, 1); } },
      { name: 'jump', draw: function (g) { drawJoe(g, E.joe, 2); } },
      { name: 'fire', draw: function (g) { drawJoe(g, E.joe, 3); } },
      { name: 'stagger', draw: function (g) { drawJoe(g, E.joe, 4); } }
    ]);
    makeSheet(scene, 'e_batton', 16, 16, [
      { name: 'hang0', draw: function (g) { drawBatton(g, E.batton, 0); } },
      { name: 'hang1', draw: function (g) { drawBatton(g, E.batton, 1); } },
      { name: 'swoop0', draw: function (g) { drawBatton(g, E.batton, 2); } },
      { name: 'swoop1', draw: function (g) { drawBatton(g, E.batton, 3); } }
    ]);
    makeSheet(scene, 'e_heli', 20, 20, [
      { name: 'rotor0', draw: function (g) { drawHeli(g, E.heli, 0); } },
      { name: 'rotor1', draw: function (g) { drawHeli(g, E.heli, 1); } },
      { name: 'alert', draw: function (g) { drawHeli(g, E.heli, 2); } },
      { name: 'drop', draw: function (g) { drawHeli(g, E.heli, 3); } }
    ]);
    makeSheet(scene, 'e_hopper', 20, 24, [
      { name: 'crouch', draw: function (g) { drawHopper(g, E.hopper, 0); } },
      { name: 'leap', draw: function (g) { drawHopper(g, E.hopper, 1); } },
      { name: 'air', draw: function (g) { drawHopper(g, E.hopper, 2); } },
      { name: 'land', draw: function (g) { drawHopper(g, E.hopper, 3); } },
      { name: 'fire', draw: function (g) { drawHopper(g, E.hopper, 4); } }
    ]);
    makeSheet(scene, 'e_gabyoall', 24, 16, [
      { name: 'saw0', draw: function (g) { drawGabyoall(g, E.gabyoall, 0); } },
      { name: 'saw1', draw: function (g) { drawGabyoall(g, E.gabyoall, 1); } },
      { name: 'saw2', draw: function (g) { drawGabyoall(g, E.gabyoall, 2); } },
      { name: 'mouth', draw: function (g) { drawGabyoall(g, E.gabyoall, 3); } }
    ]);
    makeSheet(scene, 'e_shield', 28, 20, [
      { name: 'move0', draw: function (g) { drawShield(g, E.shield, 0); } },
      { name: 'move1', draw: function (g) { drawShield(g, E.shield, 1); } },
      { name: 'telegraph', draw: function (g) { drawShield(g, E.shield, 2); } },
      { name: 'charge', draw: function (g) { drawShield(g, E.shield, 3); } }
    ]);
    makeSheet(scene, 'e_turret', 20, 20, [
      { name: 'idle', draw: function (g) { drawTurret(g, E.turret, 0); } },
      { name: 'track', draw: function (g) { drawTurret(g, E.turret, 1); } },
      { name: 'charge', draw: function (g) { drawTurret(g, E.turret, 2); } },
      { name: 'fire', draw: function (g) { drawTurret(g, E.turret, 3); } }
    ]);
    makeSheet(scene, 'e_totem', 16, 16, [
      { name: 'idle', draw: function (g) { drawTotem(g, E.totem, 0); } },
      { name: 'alert', draw: function (g) { drawTotem(g, E.totem, 1); } },
      { name: 'fire', draw: function (g) { drawTotem(g, E.totem, 2); } },
      { name: 'damaged', draw: function (g) { drawTotem(g, E.totem, 3); } }
    ]);
    makeSheet(scene, 'e_goliath', 40, 40, [
      { name: 'idle', draw: function (g) { drawGoliath(g, E.goliath, 0); } },
      { name: 'walk0', draw: function (g) { drawGoliath(g, E.goliath, 1); } },
      { name: 'walk1', draw: function (g) { drawGoliath(g, E.goliath, 2); } },
      { name: 'punch', draw: function (g) { drawGoliath(g, E.goliath, 3); } },
      { name: 'pound', draw: function (g) { drawGoliath(g, E.goliath, 4); } },
      { name: 'missile', draw: function (g) { drawGoliath(g, E.goliath, 5); } }
    ]);
  }

  /* ================================================================== */
  /* Boss rig — 48x48 Robot Masters, facing right                       */
  /* ================================================================== */
  /* opts: { pose, pal, variant, t }
   * pose: intro|idle|walk|jump|telegraph|atk1|atk2|desp|stun
   */

  function drawBossRig (g, P, opts) {
    var o = P[1], li = P[2], ba = P[3], da = P[4];
    var tl = P[5], tm = P[6], td = P[7];
    var pose = opts.pose || 'idle';
    var variant = opts.variant || 'rm';
    var breath = (pose === 'idle' || pose === 'intro') ? (opts.t % 2) : 0;
    var dy = breath;
    var lean = (pose === 'telegraph') ? -2 : (pose === 'desp' || pose === 'atk1' ? 2 : 0);
    if (pose === 'stun') { /* handled below */ }

    function R (x, y, w, h, col) { rect(g, x + lean, y + dy, w, h, col); }
    function S (x, y, w, h) { srect(g, x + lean, y + dy, w, h, P, li, ba, da); }

    if (variant === 'goliath') {
      // bulkier mech proportions
      S(12, 26, 10, 12); S(26, 26, 10, 12);                       // legs
      rect(g, 10, 36, 13, 5, da); rect(g, 25, 36, 13, 5, da);
      S(9, 10, 30, 17);                                            // torso
      rect(g, 9, 10, 30, 2, tl);
      ellipseFill(g, 24, 19, 6, 5, P[15]);
      ellipseFill(g, 24, 19, 4, 4, P[8]);
      ellipseFill(g, 24, 19, 2, 2, pose === 'stun' ? o : P[10]);
      S(17, 2, 14, 8);                                             // head
      rect(g, 19, 5, 10, 3, P[15]);
      R(20, 6, 3, 1, pose === 'atk1' ? P[9] : P[10]);
      R(25, 6, 3, 1, pose === 'atk1' ? P[9] : P[10]);
      S(2, 8, 8, 10); S(38, 8, 8, 10);                             // shoulder pods
      if (pose === 'atk1') { rect(g, 38, 11, 10, 4, tl); ellipseFill(g, 46, 13, 3, 3, P[10]); }
      if (pose === 'atk2') { rect(g, 2, 0, 8, 8, ba); rect(g, 38, 0, 8, 8, ba); }
      if (pose === 'stun') { rect(g, 18, 0, 12, 2, P[9]); }
      autoOutline(g, 48, 48, o);
      return;
    }

    /* ---- legs ---- */
    var legSpread = (pose === 'jump') ? 2 : 0;
    var walkOff = (pose === 'walk') ? ((opts.t % 2) ? 2 : -2) : 0;
    S(16 - legSpread + walkOff, 34, 6, 9);
    S(26 + legSpread - walkOff, 34, 6, 9);
    R(14 - legSpread + walkOff, 42, 9, 4, td);                     // big boots
    R(25 + legSpread - walkOff, 42, 9, 4, td);
    R(14 - legSpread + walkOff, 44, 9, 2, P[15]);
    R(25 + legSpread - walkOff, 44, 9, 2, P[15]);

    /* ---- torso ---- */
    S(14, 20, 20, 15);
    R(16, 20, 16, 2, tl);                                          // collar
    R(14, 27, 20, 1, da);
    ellipseFill(g, 24 + lean, 24 + dy, 3, 3, P[15]);               // chest core
    ellipseFill(g, 24 + lean, 24 + dy, 2, 2, pose === 'desp' ? P[9] : glowColor(P));
    px(g, 23 + lean, 23 + dy, '#fff');

    /* ---- arms ---- */
    var armY = 21;
    if (pose === 'intro' || pose === 'telegraph' || pose === 'desp') {
      S(6, armY - 4, 7, 7); S(35, armY - 4, 7, 7);                 // raised arms
      R(5, armY - 7, 5, 4, tl); R(38, armY - 7, 5, 4, tl);
    } else if (pose === 'atk1') {
      S(6, armY, 7, 6);                                             // back arm
      S(33, armY, 9, 6);                                            // punching arm
      R(41, armY, 6, 6, tl); frameRect(g, 41, armY, 6, 6, o);
      ellipseFill(g, 45, armY + 3, 3, 3, P[10]);
      px(g, 45, armY + 3, '#fff');
    } else if (pose === 'atk2') {
      S(6, armY - 2, 7, 6); S(35, armY - 2, 7, 6);
      R(4, armY - 4, 5, 3, tl); R(39, armY - 4, 5, 3, tl);
    } else if (pose === 'stun') {
      S(7, armY + 2, 6, 8); S(35, armY + 2, 6, 8);
    } else {
      S(7, armY, 6, 9); S(35, armY, 6, 9);                          // relaxed
      R(7, armY + 8, 6, 3, tm); R(35, armY + 8, 6, 3, tm);
    }

    /* ---- head ---- */
    var headY = 4 + dy;
    ellipseShade(g, 24 + lean, headY + 8, 11, 9, P, li, ba, da);    // helmet
    R(13, headY + 8, 22, 7, ba);
    R(15, headY + 1, 18, 2, li);
    // face
    R(16, headY + 8, 16, 7, P[15]);
    if (pose === 'stun') {
      R(18, headY + 10, 4, 1, P[9]); R(26, headY + 10, 4, 1, P[9]);
      R(20, headY + 12, 8, 1, P[9]);
    } else {
      ellipseFill(g, 19 + lean, headY + 11 + dy, 2, 3, '#fff');
      ellipseFill(g, 29 + lean, headY + 11 + dy, 2, 3, '#fff');
      var pup = (pose === 'desp' || pose === 'atk1' || pose === 'atk2') ? P[9] : o;
      R(18, headY + 10, 2, 3, pup); R(28, headY + 10, 2, 3, pup);
      px(g, 18, headY + 10, '#fff'); px(g, 29, headY + 10, '#fff');
    }
    R(18, headY + 16, 12, 2, da);                                   // chin guard

    /* ---- per-boss body hardware ---- */
    drawBossTrim(g, P, opts, lean, dy);

    /* ---- per-boss accessory crest ---- */
    drawBossCrest(g, P, opts, lean, dy, headY);

    if (pose === 'stun') {
      // stars
      px(g, 10, 0, P[10]); px(g, 36, 2, P[10]); px(g, 24, -0 + 0, P[12]);
    }
    autoOutline(g, 48, 48, o);
  }

  function glowColor (P) { return P[9]; }

  function drawBossCrest (g, P, opts, lean, dy, headY) {
    var id = opts.id;
    var cx = 24 + lean;
    if (id === 'flame') {                                            // fire mane
      for (var i = 0; i < 5; i++) {
        rect(g, cx - 10 + i * 5, headY - 3 + (i % 2), 3, 5, P[10]);
        px(g, cx - 9 + i * 5, headY - 4 + (i % 2), P[12]);
      }
    } else if (id === 'frost') {                                     // ice crown
      rect(g, cx - 8, headY - 2, 16, 3, P[10]);
      for (var j = 0; j < 4; j++) {
        rect(g, cx - 7 + j * 5, headY - 6, 2, 4, P[2]);
        px(g, cx - 7 + j * 5, headY - 7, '#fff');
      }
    } else if (id === 'spark') {                                     // tesla rods
      rect(g, cx - 12, headY - 6, 2, 8, P[6]);
      rect(g, cx + 10, headY - 6, 2, 8, P[6]);
      ellipseFill(g, cx - 11, headY - 7, 2, 2, P[10]);
      ellipseFill(g, cx + 11, headY - 7, 2, 2, P[10]);
      px(g, cx - 11, headY - 7, '#fff'); px(g, cx + 11, headY - 7, '#fff');
    } else if (id === 'tornado') {                                   // swirl scarf
      ellipseFill(g, cx, headY - 2, 10, 3, P[6]);
      ellipseFill(g, cx, headY - 3, 7, 2, P[2]);
      rect(g, cx + 8, headY - 1, 6, 2, P[5]);
    } else if (id === 'stone') {                                     // boulder shoulders
      ellipseFill(g, cx - 13, headY + 10, 5, 4, P[6]);
      ellipseFill(g, cx + 13, headY + 10, 5, 4, P[6]);
      px(g, cx - 14, headY + 8, P[2]); px(g, cx + 12, headY + 8, P[2]);
      rect(g, cx - 6, headY - 3, 12, 4, P[6]);
    } else if (id === 'tidal') {                                     // fin crest
      rect(g, cx - 2, headY - 6, 4, 8, P[10]);
      rect(g, cx - 6, headY - 3, 4, 5, P[6]);
      rect(g, cx + 2, headY - 3, 4, 5, P[6]);
      px(g, cx, headY - 6, '#fff');
    } else if (id === 'data') {                                      // grid visor + pixels
      rect(g, cx - 9, headY - 2, 18, 2, P[6]);
      for (var k = 0; k < 6; k++) px(g, cx - 8 + k * 3, headY - 4 - (k % 2) * 2, P[6]);
      px(g, cx - 12, headY + 4, P[6]); px(g, cx + 11, headY + 6, P[6]);
    } else if (id === 'vine') {                                      // leaf crown
      ellipseFill(g, cx - 7, headY - 2, 4, 2, P[10]);
      ellipseFill(g, cx, headY - 4, 4, 2, P[2]);
      ellipseFill(g, cx + 7, headY - 2, 4, 2, P[10]);
      px(g, cx, headY - 6, P[9]);
    } else if (id === 'guardian') {                                  // halo + wing fins
      rect(g, cx - 9, headY - 5, 18, 2, P[10]);
      px(g, cx - 10, headY - 5, '#fff'); px(g, cx + 9, headY - 5, '#fff');
      rect(g, cx - 14, headY + 2, 4, 10, P[6]);
      rect(g, cx + 10, headY + 2, 4, 10, P[6]);
    } else if (id === 'omega') {                                     // crown + core
      rect(g, cx - 8, headY - 4, 16, 3, P[8]);
      for (var m = 0; m < 3; m++) rect(g, cx - 6 + m * 6, headY - 8, 2, 4, P[8]);
      ellipseFill(g, cx, headY + 20, 4, 3, P[15]);
      ellipseFill(g, cx, headY + 20, 2, 2, P[9]);
    }
  }

  /* Body hardware per Robot Master — shoulders / chest / crown features that
   * give each boss its own silhouette beyond the palette swap. Grounded in the
   * mapped reference sheets (see reference/README.md). */
  function drawBossTrim (g, P, opts, lean, dy) {
    var id = opts.id;
    var cx = 24 + lean;
    var i;
    if (id === 'flame') {                                            // bomb shoulders + chest vents
      ellipseFill(g, 10 + lean, 22 + dy, 4, 4, P[3]);
      ellipseFill(g, 38 + lean, 22 + dy, 4, 4, P[3]);
      px(g, 9 + lean, 20 + dy, P[2]); px(g, 37 + lean, 20 + dy, P[2]);
      for (i = 0; i < 3; i++) rect(g, 19 + i * 4, 29 + dy, 2, 4, P[15]);
    } else if (id === 'frost') {                                     // shoulder crystal spikes
      for (i = 0; i < 3; i++) {
        rect(g, 7 + i * 2, 18 - i * 3 + dy, 2, 6 + i * 3, P[2]);
        rect(g, 37 - i * 2, 18 - i * 3 + dy, 2, 6 + i * 3, P[2]);
      }
      px(g, 8, 14 + dy, '#fff'); px(g, 38, 14 + dy, '#fff');
    } else if (id === 'spark') {                                     // chest coil band
      rect(g, 15, 29 + dy, 18, 2, P[6]);
      rect(g, 15, 31 + dy, 18, 1, P[15]);
      px(g, 19, 29 + dy, '#fff'); px(g, 24, 29 + dy, '#fff'); px(g, 29, 29 + dy, '#fff');
    } else if (id === 'tornado') {                                   // turbine intake
      ellipseFill(g, cx, 27 + dy, 4, 3, P[15]);
      rect(g, cx - 3, 26 + dy, 7, 1, P[6]);
      rect(g, cx - 1, 24 + dy, 2, 6, P[6]);
    } else if (id === 'stone') {                                     // sawblade crown (Metal Man)
      ellipseFill(g, cx, 4 + dy, 5, 4, P[6]);
      for (i = 0; i < 8; i++) {
        var a = i * Math.PI / 4;
        px(g, Math.round(cx + Math.cos(a) * 6), Math.round(4 + dy + Math.sin(a) * 5), P[2]);
      }
      px(g, cx, 4 + dy, '#fff');
    } else if (id === 'tidal') {                                     // bubble shoulder orbs
      ellipseFill(g, 9 + lean, 20 + dy, 3, 3, P[2]);
      ellipseFill(g, 39 + lean, 20 + dy, 3, 3, P[2]);
      px(g, 8 + lean, 18 + dy, '#fff'); px(g, 38 + lean, 18 + dy, '#fff');
    } else if (id === 'data') {                                      // split seam + loose pixels
      rect(g, 24, 20 + dy, 1, 15, P[6]);
      rect(g, 14, 33 + dy, 20, 1, P[6]);
      px(g, 10, 24 + dy, P[6]); px(g, 38, 28 + dy, P[6]); px(g, 36, 16 + dy, P[6]);
    } else if (id === 'vine') {                                      // leaf pauldrons
      ellipseFill(g, 9 + lean, 19 + dy, 4, 2, P[10]);
      ellipseFill(g, 39 + lean, 19 + dy, 4, 2, P[10]);
      px(g, 9 + lean, 17 + dy, P[2]); px(g, 39 + lean, 17 + dy, P[2]);
    } else if (id === 'guardian') {                                  // missile pod tube slits
      rect(g, 8, 22 + dy, 5, 1, P[15]); rect(g, 8, 25 + dy, 5, 1, P[15]);
      rect(g, 35, 22 + dy, 5, 1, P[15]); rect(g, 35, 25 + dy, 5, 1, P[15]);
      px(g, 10, 19 + dy, P[9]); px(g, 37, 19 + dy, P[9]);
    } else if (id === 'omega') {                                     // floating halo bar
      rect(g, cx - 7, 0 + dy, 14, 2, P[8]);
      px(g, cx - 8, 0 + dy, P[9]); px(g, cx + 7, 0 + dy, P[9]);
    }
  }

  var BOSS_POSES = ['intro', 'idle', 'walk', 'jump', 'telegraph', 'atk1', 'atk2', 'desp', 'stun'];

  function bakeBosses (scene) {
    var ids = ['flame', 'frost', 'spark', 'tornado', 'stone', 'tidal', 'data', 'vine'];
    ids.forEach(function (id) {
      var P = PAL.boss[id];
      makeSheet(scene, 'b_' + id, 48, 48, BOSS_POSES.map(function (pose, i) {
        return {
          name: pose,
          draw: function (g) { drawBossRig(g, P, { pose: pose, id: id, t: i }); }
        };
      }));
    });
    // Twin Guardian (shared sheet; Alpha/Beta differ by tint at runtime)
    makeSheet(scene, 'b_guardian', 48, 48, BOSS_POSES.map(function (pose, i) {
      return { name: pose, draw: function (g) { drawBossRig(g, PAL.boss.guardian, { pose: pose, id: 'guardian', t: i }); } };
    }));
    // Omega Overlord — phase 2 levitating core form
    makeSheet(scene, 'b_omega', 48, 48, BOSS_POSES.map(function (pose, i) {
      return { name: pose, draw: function (g) { drawBossRig(g, PAL.boss.omega, { pose: pose, id: 'omega', t: i }); } };
    }));
  }

  /* ================================================================== */
  /* Tilesets — 16 tiles per theme                                      */
  /* ================================================================== */
  /* Tile index contract (used by StageBuilder + collision maps):
   *  0 top surface   1 sub-surface   2 deep fill    3 left edge
   *  4 right edge    5 top-left corner 6 top-right corner 7 inner corner
   *  8 spikes        9 hazard field (lava/arc)     10 ladder
   * 11 destructible 12 yoku block   13 one-way platform 14 decor panel
   * 15 conveyor
   */

  function noiseDots (g, x, y, w, h, col, seed, density) {
    var s = seed;
    function rnd () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }
    g.fillStyle = col;
    for (var i = 0; i < w * h * density; i++) {
      var nx = x + Math.floor(rnd() * w), ny = y + Math.floor(rnd() * h);
      g.fillRect(nx, ny, 1, 1);
    }
  }

  function drawTile (g, theme, idx) {
    var P = PAL.stage[theme].colors;
    var o = P[1], base = P[2], mid = P[3], dark = P[4], lite = P[5];
    switch (idx) {
      case 0: // top surface
        rect(g, 0, 0, 16, 16, base);
        rect(g, 0, 0, 16, 3, mid);
        rect(g, 0, 0, 16, 1, lite);
        noiseDots(g, 0, 4, 16, 12, dark, idx * 7 + theme.length, 0.10);
        break;
      case 1: // sub-surface
        rect(g, 0, 0, 16, 16, base);
        noiseDots(g, 0, 0, 16, 16, mid, idx * 13 + 3, 0.14);
        noiseDots(g, 0, 0, 16, 16, dark, idx * 29 + 7, 0.08);
        break;
      case 2: // deep fill
        rect(g, 0, 0, 16, 16, dark);
        noiseDots(g, 0, 0, 16, 16, mid, idx * 17 + 11, 0.07);
        break;
      case 3: // left edge
        rect(g, 0, 0, 16, 16, base);
        rect(g, 0, 0, 2, 16, lite);
        rect(g, 2, 0, 1, 16, mid);
        noiseDots(g, 3, 0, 13, 16, dark, 5, 0.1);
        break;
      case 4: // right edge
        rect(g, 0, 0, 16, 16, base);
        rect(g, 14, 0, 2, 16, dark);
        rect(g, 13, 0, 1, 16, mid);
        noiseDots(g, 0, 0, 13, 16, dark, 9, 0.1);
        break;
      case 5: // top-left corner
        rect(g, 0, 0, 16, 16, base);
        rect(g, 0, 0, 16, 3, mid); rect(g, 0, 0, 3, 16, mid);
        rect(g, 0, 0, 16, 1, lite); rect(g, 0, 0, 1, 16, lite);
        break;
      case 6: // top-right corner
        rect(g, 0, 0, 16, 16, base);
        rect(g, 0, 0, 16, 3, mid); rect(g, 13, 0, 3, 16, dark);
        rect(g, 0, 0, 16, 1, lite);
        break;
      case 7: // inner corner (top-left inside)
        rect(g, 0, 0, 16, 16, base);
        rect(g, 0, 0, 4, 4, dark);
        rect(g, 4, 0, 1, 5, mid); rect(g, 0, 4, 5, 1, mid);
        break;
      case 8: // spikes
        rect(g, 0, 12, 16, 4, dark);
        for (var s = 0; s < 4; s++) {
          var bx = s * 4;
          rect(g, bx + 1, 6, 2, 6, lite);
          rect(g, bx + 1, 6, 1, 6, P[6] || lite);
          px(g, bx + 1, 4, '#fff');
        }
        break;
      case 9: // hazard field (theme energy)
        rect(g, 0, 0, 16, 16, P[10]);
        noiseDots(g, 0, 0, 16, 16, P[11] || P[10], 21, 0.2);
        rect(g, 0, 0, 16, 2, P[12] || P[11]);
        break;
      case 10: // ladder
        rect(g, 2, 0, 2, 16, P[6]); rect(g, 12, 0, 2, 16, P[6]);
        rect(g, 2, 3, 12, 2, P[5]); rect(g, 2, 11, 12, 2, P[5]);
        px(g, 2, 0, '#fff'); px(g, 13, 0, '#fff');
        break;
      case 11: // destructible
        rect(g, 0, 0, 16, 16, mid);
        frameRect(g, 0, 0, 16, 16, dark);
        rect(g, 4, 3, 1, 5, dark); rect(g, 5, 8, 1, 4, dark);
        rect(g, 10, 2, 1, 6, dark); rect(g, 9, 8, 1, 5, dark);
        rect(g, 0, 0, 16, 1, lite);
        break;
      case 12: // yoku block
        rect(g, 0, 0, 16, 16, P[15]);
        frameRect(g, 0, 0, 16, 16, P[6]);
        rect(g, 3, 3, 10, 10, P[3]);
        rect(g, 6, 6, 4, 4, P[9]);
        px(g, 7, 7, '#fff');
        break;
      case 13: // one-way platform
        rect(g, 0, 0, 16, 5, mid);
        rect(g, 0, 0, 16, 1, lite);
        rect(g, 0, 5, 16, 1, dark);
        px(g, 3, 2, P[6]); px(g, 12, 2, P[6]);
        break;
      case 14: // decor panel
        rect(g, 0, 0, 16, 16, P[3]);
        frameRect(g, 1, 1, 14, 14, P[4]);
        px(g, 3, 3, P[5]); px(g, 12, 3, P[5]); px(g, 3, 12, P[5]); px(g, 12, 12, P[5]);
        rect(g, 6, 7, 4, 2, P[4]);
        break;
      case 15: // conveyor
        rect(g, 0, 0, 16, 16, dark);
        rect(g, 0, 0, 16, 4, mid);
        for (var c = 0; c < 4; c++) rect(g, c * 4 + 1, 1, 2, 2, P[6]);
        rect(g, 0, 4, 16, 1, lite);
        break;
    }
  }

  function bakeTilesets (scene) {
    Object.keys(PAL.stage).forEach(function (theme) {
      var sheet = newCanvas(16 * 16, 16);
      var sg = sheet.c.getContext('2d');
      sg.imageSmoothingEnabled = false;
      for (var i = 0; i < 16; i++) {
        var tmp = newCanvas(16, 16);
        drawTile(tmp.g, theme, i);
        sg.drawImage(tmp.c, i * 16, 0);
      }
      scene.textures.addCanvas('t_' + theme, sheet.c);
    });
  }

  /* ================================================================== */
  /* Items, icons & FX                                                  */
  /* ================================================================== */

  function capsule (g, w, h, body, trim, glow) {
    var o = '#0D0D14';
    ellipseShade(g, Math.floor(w / 2), Math.floor(h / 2), Math.floor(w / 2) - 1, Math.floor(h / 2) - 1,
      [null, o, trim, body, trim], trim, body, trim);
    frameRect(g, 0, 0, w, h, o);
    px(g, 2, 2, glow);
    autoOutline(g, w, h, o);
  }

  function bakeItems (scene) {
    var U = PAL.ui.colors;

    // Health / weapon capsules
    makeFrame(scene, 'i_health_s', 10, 8, function (g) { capsule(g, 10, 8, '#E8484E', '#F2F7FF', '#fff'); });
    makeFrame(scene, 'i_health_l', 14, 12, function (g) { capsule(g, 14, 12, '#E8484E', '#F2F7FF', '#fff'); });
    makeFrame(scene, 'i_weapon_s', 10, 8, function (g) { capsule(g, 10, 8, '#2E9BE8', '#F2F7FF', '#fff'); });
    makeFrame(scene, 'i_weapon_l', 14, 12, function (g) { capsule(g, 14, 12, '#2E9BE8', '#F2F7FF', '#fff'); });

    // Bolts
    function bolt (col, lite) {
      return function (g) {
        var o = '#0D0D14';
        rect(g, 3, 0, 2, 8, col); rect(g, 1, 2, 6, 2, col);
        rect(g, 5, 4, 2, 4, col); rect(g, 3, 6, 4, 2, col);
        px(g, 3, 1, lite); px(g, 2, 2, lite);
        autoOutline(g, 8, 8, o);
      };
    }
    makeFrame(scene, 'i_bolt_b', 8, 8, bolt('#B0703E', '#E8A86C'));
    makeFrame(scene, 'i_bolt_s', 8, 8, bolt('#B8C4D8', '#FFFFFF'));
    makeFrame(scene, 'i_bolt_g', 8, 8, bolt('#FFD23E', '#FFF29A'));

    // 1-UP helmet
    makeFrame(scene, 'i_1up', 12, 12, function (g) {
      var o = '#0D0D14';
      ellipseShade(g, 6, 6, 5, 5, [null, o, '#8CFF9E', '#2EA84E', '#146C32'], '#8CFF9E', '#2EA84E', '#146C32');
      rect(g, 3, 6, 6, 2, o);
      px(g, 4, 4, '#fff');
      autoOutline(g, 12, 12, o);
    });

    // Heart Tank
    makeFrame(scene, 'i_heart', 12, 14, function (g) {
      var o = '#0D0D14';
      rect(g, 1, 2, 10, 10, '#B8323E');
      frameRect(g, 1, 2, 10, 10, o);
      rect(g, 2, 3, 8, 2, '#FF6A6A');
      rect(g, 3, 0, 6, 2, '#F2F7FF');
      rect(g, 4, 5, 4, 4, '#FF9A9A');
      px(g, 5, 6, '#fff');
      autoOutline(g, 12, 14, o);
    });

    // Armor capsules
    function armorIcon (drawInner) {
      return function (g) {
        var o = '#0D0D14';
        rect(g, 0, 0, 12, 12, '#1A2233');
        frameRect(g, 0, 0, 12, 12, '#6FD8FF');
        drawInner(g);
      };
    }
    makeFrame(scene, 'i_armor_boots', 12, 12, armorIcon(function (g) {
      rect(g, 3, 2, 4, 6, '#6FD8FF'); rect(g, 3, 8, 7, 2, '#F2F7FF');
      px(g, 4, 3, '#fff');
    }));
    makeFrame(scene, 'i_armor_chest', 12, 12, armorIcon(function (g) {
      rect(g, 2, 2, 8, 7, '#FFD23E'); rect(g, 3, 3, 6, 2, '#FFF29A');
      rect(g, 4, 9, 4, 1, '#B08A10');
    }));
    makeFrame(scene, 'i_armor_buster', 12, 12, armorIcon(function (g) {
      rect(g, 2, 4, 8, 4, '#2E9BE8'); rect(g, 8, 3, 3, 6, '#6FD8FF');
      px(g, 10, 5, '#fff');
    }));
    makeFrame(scene, 'i_armor_helmet', 12, 12, armorIcon(function (g) {
      ellipseFill(g, 6, 6, 4, 4, '#22E6B8');
      rect(g, 3, 6, 6, 2, '#0D0D14');
      px(g, 4, 4, '#fff');
    }));

    // Boss weapon icons
    var wicons = {
      i_w_magma: function (g) { rect(g, 2, 6, 8, 4, '#FF6A1C'); rect(g, 3, 3, 3, 3, '#FFB03E'); rect(g, 7, 2, 3, 4, '#FFD23E'); },
      i_w_ice: function (g) { rect(g, 5, 1, 2, 10, '#8CE8FF'); rect(g, 1, 5, 10, 2, '#8CE8FF'); rect(g, 3, 3, 2, 2, '#fff'); rect(g, 7, 7, 2, 2, '#fff'); },
      i_w_thunder: function (g) { rect(g, 5, 1, 3, 4, '#FFD23E'); rect(g, 3, 5, 5, 2, '#FFD23E'); rect(g, 4, 7, 3, 4, '#FFD23E'); px(g, 6, 2, '#fff'); },
      i_w_aero: function (g) { ellipseFill(g, 6, 6, 4, 4, '#6AD8C2'); ellipseFill(g, 6, 6, 2, 2, '#C4FFF2'); px(g, 6, 2, '#fff'); },
      i_w_terra: function (g) { ellipseFill(g, 6, 7, 4, 3, '#94703E'); rect(g, 3, 3, 2, 2, '#C8A878'); rect(g, 7, 2, 2, 3, '#C8A878'); },
      i_w_bubble: function (g) { ellipseFill(g, 6, 6, 4, 4, '#2EA8D8'); ellipseFill(g, 5, 5, 2, 2, '#7AE8FF'); px(g, 4, 4, '#fff'); },
      i_w_glitch: function (g) { rect(g, 2, 2, 3, 3, '#FF5AD2'); rect(g, 7, 4, 3, 3, '#22E6FF'); rect(g, 3, 7, 3, 3, '#C4FF6A'); rect(g, 8, 8, 2, 2, '#FF5AD2'); },
      i_w_leaf: function (g) { ellipseFill(g, 6, 6, 4, 3, '#4EA82E'); rect(g, 2, 6, 8, 1, '#A8E86A'); px(g, 8, 4, '#fff'); }
    };
    Object.keys(wicons).forEach(function (key) {
      makeFrame(scene, key, 12, 12, function (g) {
        var o = '#0D0D14';
        rect(g, 0, 0, 12, 12, '#10141E');
        frameRect(g, 0, 0, 12, 12, '#6E7E96');
        wicons[key](g);
      });
    });

    // Character head icons (HUD)
    ['x', 'z', 'a'].forEach(function (ch) {
      var pal = PAL[ch];
      makeFrame(scene, 'i_icon_' + ch, 16, 16, function (g) {
        var o = pal.colors[1], P = pal.colors;
        ellipseShade(g, 8, 7, 6, 5, P, P[2], P[3], P[4]);       // helmet dome
        rect(g, 2, 7, 12, 3, P[3]);                              // helmet body
        rect(g, 4, 2, 8, 1, P[2]);                               // dome highlight
        rect(g, 7, 1, 2, 5, P[6]);                               // crest groove
        px(g, 8, 2, P[4]);
        ellipseFill(g, 2, 8, 2, 2, P[7]);                        // ear pods
        ellipseFill(g, 13, 8, 2, 2, P[7]);
        px(g, 2, 7, P[2]); px(g, 13, 7, P[2]);
        rect(g, 4, 7, 8, 4, P[15]);                              // face plate
        rect(g, 5, 8, 2, 2, P[13]); rect(g, 9, 8, 2, 2, P[13]);  // white eyes
        px(g, 5, 9, o); px(g, 10, 9, o);
        rect(g, 5, 11, 6, 1, P[4]);                              // chin guard
        autoOutline(g, 16, 16, o);
      });
    });

    // Boss head icons (PAL.boss entries are plain 16-color arrays)
    Object.keys(PAL.boss).forEach(function (id) {
      var pal = PAL.boss[id];
      makeFrame(scene, 'i_bicon_' + id, 16, 16, function (g) {
        var o = pal[1];
        ellipseShade(g, 8, 8, 6, 6, pal, pal[2], pal[3], pal[4]);
        rect(g, 3, 7, 10, 4, pal[15]);
        rect(g, 4, 8, 3, 2, '#fff'); rect(g, 9, 8, 3, 2, '#fff');
        px(g, 5, 8, o); px(g, 10, 8, o);
        autoOutline(g, 16, 16, o);
      });
    });

    // FX: muzzle flash
    makeFrame(scene, 'i_muzzle', 8, 8, function (g) {
      ellipseFill(g, 4, 4, 3, 3, '#FFB03E');
      ellipseFill(g, 4, 4, 2, 2, '#FFE3C4');
      px(g, 4, 4, '#fff');
      px(g, 0, 4, '#FFB03E'); px(g, 7, 4, '#FFB03E');
      px(g, 4, 0, '#FFB03E'); px(g, 4, 7, '#FFB03E');
    });

    // FX: explosion frames (16px + 24px)
    function explosion (size, stage) {
      return function (g) {
        var cx = size / 2, cy = size / 2;
        var r = (stage + 1) * (size / 8);
        if (stage === 0) {
          ellipseFill(g, cx, cy, r, r, '#FFD23E');
          ellipseFill(g, cx, cy, r - 2, r - 2, '#fff');
        } else if (stage === 1) {
          ellipseFill(g, cx, cy, r, r, '#FFB03E');
          ellipseFill(g, cx, cy, r - 2, r - 2, '#FFD23E');
          ellipseFill(g, cx, cy, r - 4, r - 4, '#FFE3C4');
        } else if (stage === 2) {
          ellipseFill(g, cx, cy, r, r, '#FF6A1C');
          for (var i = 0; i < 8; i++) {
            var a = i * Math.PI / 4;
            ellipseFill(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2, '#FFB03E');
          }
        } else {
          for (var j = 0; j < 10; j++) {
            var a2 = j * Math.PI / 5 + 0.3;
            var rr = r * (0.6 + (j % 3) * 0.25);
            ellipseFill(g, cx + Math.cos(a2) * rr, cy + Math.sin(a2) * rr, 2, 2, j % 2 ? '#FF5A4E' : '#8C6A52');
          }
        }
      };
    }
    for (var e = 0; e < 4; e++) {
      makeFrame(scene, 'i_expl' + e, 16, 16, explosion(16, e));
      makeFrame(scene, 'i_explb' + e, 24, 24, explosion(24, e));
    }

    // FX: teleport beam (character switch)
    makeFrame(scene, 'i_beam', 16, 24, function (g) {
      for (var y = 0; y < 24; y++) {
        var wdt = Math.max(1, Math.round(6 * Math.sin((y / 24) * Math.PI)));
        rect(g, 8 - Math.floor(wdt / 2), y, wdt, 1, y % 3 === 0 ? '#fff' : '#6FD8FF');
      }
    });

    // FX: spark particle
    makeFrame(scene, 'i_spark', 4, 4, function (g) {
      px(g, 1, 1, '#fff'); px(g, 2, 1, '#FFD23E');
      px(g, 1, 2, '#FFD23E'); px(g, 2, 2, '#FFB03E');
    });

    // Projectile cores
    makeFrame(scene, 'i_pellet', 4, 4, function (g) {
      px(g, 1, 0, '#B9E4F2'); px(g, 0, 1, '#6FD8FF'); px(g, 1, 1, '#fff');
      px(g, 2, 1, '#6FD8FF'); px(g, 1, 2, '#6FD8FF'); px(g, 2, 2, '#2E9BE8');
    });
    makeFrame(scene, 'i_pellet_e', 4, 4, function (g) {
      px(g, 1, 0, '#FFB0A8'); px(g, 0, 1, '#FF5A4E'); px(g, 1, 1, '#fff');
      px(g, 2, 1, '#FF5A4E'); px(g, 1, 2, '#E8484E'); px(g, 2, 2, '#B03210');
    });
    makeFrame(scene, 'i_wave', 8, 8, function (g) {
      var o = '#0D0D14';
      ellipseFill(g, 4, 5, 3, 2, '#FF6A1C');
      ellipseFill(g, 4, 4, 2, 2, '#FFB03E');
      px(g, 4, 3, '#FFE3C4'); px(g, 2, 5, '#FFD23E'); px(g, 6, 5, '#FFD23E');
      autoOutline(g, 8, 8, o);
    });
    makeFrame(scene, 'i_ring', 16, 16, function (g) {
      for (var a = 0; a < 24; a++) {
        var t = a * Math.PI / 12;
        px(g, 8 + Math.round(Math.cos(t) * 7), 8 + Math.round(Math.sin(t) * 7), '#22E6FF');
        px(g, 8 + Math.round(Math.cos(t) * 6), 8 + Math.round(Math.sin(t) * 6), '#B9E4F2');
      }
    });
    makeFrame(scene, 'i_bomb', 6, 6, function (g) {
      var o = '#0D0D14';
      ellipseFill(g, 3, 3, 2, 2, '#424C64');
      px(g, 2, 2, '#8C98B0'); px(g, 4, 1, '#FFD23E');
      autoOutline(g, 6, 6, o);
    });
    makeFrame(scene, 'i_missile', 8, 4, function (g) {
      var o = '#0D0D14';
      rect(g, 0, 1, 6, 2, '#B8C4D8');
      rect(g, 6, 1, 2, 2, '#FF5A4E');
      px(g, 0, 2, '#FFD23E'); px(g, 1, 0, '#8C98B0');
      autoOutline(g, 8, 4, o);
    });

    // FX: freeze block overlay
    makeFrame(scene, 'i_freeze', 24, 24, function (g) {
      rect(g, 1, 1, 22, 22, 'rgba(140,232,255,0.55)');
      frameRect(g, 1, 1, 22, 22, '#CFF2FF');
      px(g, 4, 4, '#fff'); px(g, 18, 6, '#fff'); px(g, 6, 18, '#fff');
      rect(g, 10, 8, 1, 6, '#fff'); rect(g, 8, 11, 5, 1, '#fff');
    });

    // Checkpoint flag
    makeFrame(scene, 'i_checkpoint', 12, 16, function (g) {
      var o = '#0D0D14';
      rect(g, 2, 0, 2, 16, '#B8C4D8');
      rect(g, 4, 1, 7, 5, '#22E6B8');
      px(g, 5, 2, '#fff');
      rect(g, 1, 14, 6, 2, '#6E7E96');
      autoOutline(g, 12, 16, o);
    });

    // Boss door shutter
    makeFrame(scene, 'i_door', 16, 48, function (g) {
      var o = '#0D0D14';
      rect(g, 0, 0, 16, 48, '#424C64');
      for (var y = 0; y < 48; y += 6) {
        rect(g, 0, y, 16, 1, '#2A3244');
        rect(g, 0, y + 1, 16, 1, '#5E6A84');
      }
      frameRect(g, 0, 0, 16, 48, o);
      px(g, 7, 22, '#FF5A4E'); px(g, 8, 22, '#FF5A4E');
    });
  }

  /* ================================================================== */
  /* Master bake + verification                                         */
  /* ================================================================== */

  function bakeAll (scene) {
    bakePlayerSheet(scene, PAL.x, 'x');
    bakePlayerSheet(scene, PAL.z, 'z');
    bakePlayerSheet(scene, PAL.a, 'a');
    bakeEnemies(scene);
    bakeBosses(scene);
    bakeTilesets(scene);
    bakeItems(scene);
  }

  /* Every registered texture must exist and contain non-transparent pixels. */
  function verify (scene) {
    var expected = [];
    ['x', 'z', 'a'].forEach(function (ch) { expected.push('p_' + ch); });
    ['met', 'joe', 'batton', 'heli', 'hopper', 'gabyoall', 'shield', 'turret', 'totem', 'goliath']
      .forEach(function (e) { expected.push('e_' + e); });
    ['flame', 'frost', 'spark', 'tornado', 'stone', 'tidal', 'data', 'vine', 'guardian', 'omega']
      .forEach(function (b) { expected.push('b_' + b); });
    Object.keys(PAL.stage).forEach(function (t) { expected.push('t_' + t); });
    ['health_s', 'health_l', 'weapon_s', 'weapon_l', 'bolt_b', 'bolt_s', 'bolt_g', '1up',
     'heart', 'armor_boots', 'armor_chest', 'armor_buster', 'armor_helmet',
     'w_magma', 'w_ice', 'w_thunder', 'w_aero', 'w_terra', 'w_bubble', 'w_glitch', 'w_leaf',
     'icon_x', 'icon_z', 'icon_a', 'muzzle', 'expl0', 'expl3', 'explb0', 'beam', 'spark',
     'freeze', 'checkpoint', 'door', 'pellet', 'pellet_e', 'wave', 'ring', 'bomb', 'missile']
      .forEach(function (i) { expected.push('i_' + i); });
    Object.keys(PAL.boss).forEach(function (b) { expected.push('i_bicon_' + b); });

    var errors = [];
    expected.forEach(function (key) {
      var tex = scene.textures.exists(key) ? scene.textures.get(key) : null;
      if (!tex) { errors.push('MISSING texture: ' + key); return; }
      var frameNames = Object.keys(tex.frames);
      if (!frameNames.length) { errors.push('EMPTY sheet: ' + key); return; }
      // sample first frame pixels — a registered-but-empty sheet must fail loudly
      var frame = tex.frames[frameNames[0]];
      var src = frame.source && frame.source.image;
      if (src && src.getContext) {
        try {
          var fg = src.getContext('2d');
          var data = fg.getImageData(frame.cutX || 0, frame.cutY || 0,
            frame.cutWidth, frame.cutHeight).data;
          var any = false;
          for (var i = 3; i < data.length; i += 4) { if (data[i] > 8) { any = true; break; } }
          if (!any) errors.push('BLANK frame: ' + key);
        } catch (err) { /* tainted/odd source — existence check is enough */ }
      }
    });

    return { ok: errors.length === 0, errors: errors, count: expected.length };
  }

  window.SpriteGen = {
    bake: bakeAll,
    verify: verify,
    // physics/art constants shared with gameplay code
    TILE: 16,
    PLAYER_W: 24, PLAYER_H: 24
  };
})();