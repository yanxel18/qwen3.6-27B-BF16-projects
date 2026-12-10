/* MEGA-CORE 10 — SheetArt.js
 * Ripped-sheet overlay. Crops cells out of the reference/*.png rips and
 * re-registers them under the exact texture keys + frame names that
 * SpriteGen.js bakes procedurally, so Player/Enemy/Boss/GameScene code
 * never notices which art pipeline produced a frame.
 *
 * Contract: every frame keeps SpriteGen's slot size (players 24x24, bosses
 * 48x48, enemies per their makeSheet call), bottom-center anchored (flying
 * enemies center), nearest-neighbour scaled — collision bodies are sized
 * from constants, not textures, so hitboxes do not move.
 *
 * Fallback: the procedural bake always runs first. Any source that fails
 * to load or taints the canvas (file:// opaque origins) is skipped whole,
 * leaving that texture procedural. Append ?art=proc to force it.
 */
(function () {
  'use strict';

  /* reference/ lives at the game root, but this module is loaded both from
   * index.html and from verify/ harnesses — anchor to our own script URL. */
  var BASE = (function () {
    var s = document.currentScript && document.currentScript.src;
    var i = s ? s.indexOf('js/graphics/SheetArt.js') : -1;
    return i >= 0 ? s.slice(0, i) + 'reference/' : 'reference/';
  })();

  /* colorKey: manual sweep for sheets whose tRNS chunk is mis-encoded
   * (mm10-commandoman stores the 8-bit triple in the low bytes of each
   * 16-bit sample, so browsers key (0,0,0) instead of the real matte). */
  var SOURCES = [
    /* ---- players, 24x24 slots ---- */
    {
      key: 'p_x', file: 'players/unity-megaman-full.png', anchor: 'bottom',
      frames: {
        idle0: [17, 46, 21, 24], idle1: [47, 46, 21, 24], blink: [17, 46, 21, 24],
        run0: [17, 74, 20, 24], run1: [45, 76, 24, 22], run2: [75, 74, 16, 24],
        run3: [96, 76, 21, 22],
        jump: [14, 106, 26, 30], fall: [20, 143, 16, 29], dash: [18, 180, 27, 21],
        wall: [71, 144, 16, 22], climb0: [20, 143, 16, 29], climb1: [47, 143, 16, 29],
        fire: [89, 212, 24, 24], charge: [48, 213, 28, 22], hurt: [16, 243, 31, 24]
      }
    },
    {
      key: 'p_z', file: 'players/unity-protoman-full.png', anchor: 'bottom',
      frames: {
        idle0: [16, 46, 22, 24], idle1: [46, 46, 22, 24], blink: [16, 46, 22, 24],
        run0: [16, 74, 22, 24], run1: [46, 75, 23, 23], run2: [72, 74, 19, 24],
        run3: [97, 75, 21, 23],
        jump: [13, 106, 27, 29], fall: [20, 143, 16, 29], dash: [17, 180, 28, 21],
        wall: [71, 144, 16, 22], climb0: [20, 143, 16, 29], climb1: [47, 143, 16, 29],
        slash1: [15, 274, 23, 23], slash2: [47, 273, 23, 24], slash3: [81, 274, 23, 23],
        hurt: [16, 244, 23, 23]
      }
    },
    {
      key: 'p_a', file: 'players/unity-x-full.png', anchor: 'bottom',
      frames: {
        idle0: [17, 46, 24, 24], idle1: [46, 46, 24, 24], blink: [17, 46, 24, 24],
        run0: [12, 74, 23, 24], run1: [61, 74, 24, 24], run2: [120, 74, 21, 24],
        run3: [167, 74, 27, 24],
        jump: [66, 102, 20, 29], fall: [94, 144, 24, 28], dash: [48, 214, 28, 20],
        wall: [120, 142, 20, 31], climb0: [94, 144, 24, 28], climb1: [18, 107, 21, 25],
        fire: [48, 243, 22, 29], charge: [22, 242, 23, 29], hurt: [16, 281, 26, 24]
      }
    },

    /* ---- robot masters, 48x48 slots, 9 poses each ---- */
    {
      key: 'b_flame', file: 'bosses/mm-bombman-bombsheet.png', anchor: 'bottom',
      frames: {
        intro: [21, 12, 24, 24], idle: [54, 12, 24, 24], walk: [90, 12, 23, 24],
        jump: [226, 7, 30, 28], telegraph: [121, 13, 31, 23], atk1: [191, 7, 27, 29],
        atk2: [158, 7, 27, 28], desp: [266, 6, 33, 28], stun: [301, 6, 33, 29]
      }
    },
    {
      key: 'b_stone', file: 'bosses/mm-metalman-metalsheet.png', anchor: 'bottom',
      frames: {
        intro: [94, 11, 23, 24], idle: [32, 11, 24, 24], walk: [26, 43, 21, 36],
        jump: [134, 50, 28, 27], telegraph: [121, 13, 24, 22], atk1: [60, 12, 28, 23],
        atk2: [5, 7, 23, 28], desp: [173, 13, 21, 22], stun: [151, 12, 16, 23]
      }
    },
    {
      key: 'b_tornado', file: 'bosses/mm6-windman.png', anchor: 'bottom',
      frames: {
        intro: [42, 3, 45, 42], idle: [5, 7, 32, 38], walk: [92, 11, 32, 34],
        jump: [130, 11, 32, 34], telegraph: [167, 6, 40, 39], atk1: [213, 10, 32, 35],
        atk2: [167, 6, 40, 39], desp: [130, 11, 32, 34], stun: [5, 7, 32, 38]
      }
    },
    {
      key: 'b_data', file: 'bosses/mm3-geminiman.png', anchor: 'bottom',
      frames: {
        intro: [221, 4, 27, 32], idle: [6, 9, 27, 27], walk: [101, 8, 29, 28],
        jump: [190, 8, 27, 28], telegraph: [71, 9, 27, 27], atk1: [136, 8, 23, 28],
        atk2: [37, 9, 27, 27], desp: [164, 6, 21, 30], stun: [6, 9, 27, 27]
      }
    },
    {
      key: 'b_spark', file: 'bosses/mmlabs-thunderman-idle.png', anchor: 'bottom',
      frames: { idle: [4, 6, 40, 35] }
    },
    {
      key: 'b_spark', file: 'bosses/mmlabs-thunderman-shoot.png', anchor: 'bottom',
      frames: { atk1: [2, 5, 43, 36] }
    },
    {
      key: 'b_spark', file: 'bosses/mmlabs-thunderman-jump.png', anchor: 'bottom',
      frames: { jump: [4, 3, 40, 41] }
    },
    {
      key: 'b_spark', file: 'bosses/mmlabs-thunderman-dash.png', anchor: 'bottom',
      frames: { desp: [6, 10, 37, 31] }
    },
    {
      key: 'b_spark', file: 'bosses/mm5-starman.png', anchor: 'bottom',
      frames: {
        intro: [237, 19, 26, 43], walk: [95, 31, 31, 31], telegraph: [131, 27, 27, 35],
        atk2: [163, 23, 30, 39], stun: [60, 33, 28, 29]
      }
    },
    {
      key: 'b_omega', file: 'bosses/mm9-galaxyman.png', anchor: 'bottom',
      frames: {
        intro: [243, 0, 37, 38], idle: [1, 4, 35, 32], walk: [91, 2, 34, 34],
        jump: [172, 5, 30, 26], telegraph: [135, 3, 30, 30], atk1: [287, 4, 35, 34],
        atk2: [347, 3, 34, 34], desp: [42, 2, 40, 30], stun: [408, 4, 30, 30]
      }
    },
    {
      key: 'b_guardian', file: 'bosses/mm10-commandoman.png', anchor: 'bottom',
      colorKey: [175, 192, 207],
      frames: {
        intro: [187, 13, 47, 50], idle: [17, 31, 43, 33], walk: [70, 26, 42, 38],
        jump: [117, 16, 45, 48], telegraph: [244, 37, 47, 29], atk1: [4, 84, 53, 33],
        atk2: [190, 81, 53, 39], desp: [258, 141, 43, 32], stun: [100, 137, 48, 39]
      }
    },

    /* ---- stage enemies ---- */
    {
      key: 'e_met', file: 'enemies/classic-enemies.png', anchor: 'bottom',
      frames: {
        idle0: [25, 779, 31, 27], idle1: [64, 779, 29, 27], alert: [139, 780, 29, 26],
        attack: [354, 778, 29, 28]
      }
    },
    {
      key: 'e_joe', file: 'enemies/classic-enemies.png', anchor: 'bottom',
      frames: {
        idle: [104, 1310, 34, 34], block: [144, 1307, 34, 37], jump: [226, 1313, 34, 31],
        fire: [269, 1309, 34, 35], stagger: [309, 1308, 34, 36]
      }
    },
    {
      key: 'e_batton', file: 'enemies/classic-enemies.png', anchor: 'center',
      frames: {
        hang0: [358, 824, 33, 31], hang1: [402, 815, 24, 31],
        swoop0: [305, 841, 41, 21], swoop1: [254, 847, 40, 24]
      }
    },
    {
      key: 'e_heli', file: 'enemies/classic-enemies.png', anchor: 'center',
      frames: {
        rotor0: [219, 1544, 26, 24], rotor1: [248, 1545, 22, 24],
        alert: [274, 1545, 22, 24], drop: [299, 1538, 28, 31]
      }
    },
    {
      key: 'e_hopper', file: 'enemies/classic-enemies.png', anchor: 'bottom',
      frames: {
        crouch: [12, 887, 31, 27], leap: [88, 887, 31, 27], air: [166, 886, 31, 28],
        land: [242, 885, 31, 29], fire: [320, 892, 31, 22]
      }
    },
    {
      key: 'e_gabyoall', file: 'enemies/classic-enemies.png', anchor: 'center',
      frames: {
        saw0: [172, 1062, 18, 11], saw1: [194, 1058, 18, 15],
        saw2: [217, 1059, 18, 14], mouth: [238, 1054, 18, 19]
      }
    },
    {
      key: 'e_shield', file: 'enemies/classic-enemies.png', anchor: 'bottom',
      frames: {
        move0: [196, 1148, 27, 22], move1: [228, 1148, 27, 24],
        telegraph: [260, 1148, 27, 25], charge: [292, 1148, 27, 25]
      }
    },
    {
      key: 'e_turret', file: 'enemies/classic-enemies.png', anchor: 'bottom',
      frames: {
        idle: [212, 1387, 29, 30], track: [246, 1389, 29, 28],
        charge: [283, 1396, 13, 17], fire: [304, 1398, 19, 13]
      }
    },
    {
      key: 'e_totem', file: 'enemies/classic-enemies.png', anchor: 'bottom',
      frames: {
        idle: [145, 1668, 30, 72], alert: [181, 1668, 30, 72],
        fire: [217, 1668, 30, 72], damaged: [253, 1668, 30, 72]
      }
    },
    {
      key: 'e_goliath', file: 'bosses/mm-metalman-metalsheet.png', anchor: 'bottom',
      frames: {
        idle: [32, 11, 24, 24], walk0: [26, 43, 21, 36], walk1: [52, 53, 26, 27],
        punch: [60, 12, 28, 23], pound: [121, 13, 24, 22], missile: [94, 11, 23, 24]
      }
    }
  ];

  /* slot sizes must mirror SpriteGen's makeSheet calls */
  var SLOT = {
    p_x: [24, 24], p_z: [24, 24], p_a: [24, 24],
    b_flame: [48, 48], b_frost: [48, 48], b_spark: [48, 48], b_tornado: [48, 48],
    b_stone: [48, 48], b_tidal: [48, 48], b_data: [48, 48], b_vine: [48, 48],
    b_guardian: [48, 48], b_omega: [48, 48],
    e_met: [16, 16], e_joe: [24, 24], e_batton: [16, 16], e_heli: [20, 20],
    e_hopper: [20, 24], e_gabyoall: [24, 16], e_shield: [28, 20],
    e_turret: [20, 20], e_totem: [16, 16], e_goliath: [40, 40]
  };

  function keyOut (ctx, w, h, key) {
    var id = ctx.getImageData(0, 0, w, h);
    var d = id.data;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i] === key[0] && d[i + 1] === key[1] && d[i + 2] === key[2]) d[i + 3] = 0;
    }
    ctx.putImageData(id, 0, 0);
  }

  /* One source part -> one slot canvas. Returns false if unusable. */
  function rasterize (img, part, fw, fh) {
    var probe = document.createElement('canvas');
    probe.width = 1; probe.height = 1;
    var pg = probe.getContext('2d');
    pg.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
    try { pg.getImageData(0, 0, 1, 1); } catch (e) { return null; } // tainted (file://)

    var slot = document.createElement('canvas');
    slot.width = fw; slot.height = fh;
    var g = slot.getContext('2d');
    g.imageSmoothingEnabled = false;
    var names = Object.keys(part.frames);
    var sheet = document.createElement('canvas');
    sheet.width = fw * names.length; sheet.height = fh;
    var sg = sheet.getContext('2d');
    sg.imageSmoothingEnabled = false;

    names.forEach(function (name, i) {
      var box = part.frames[name];
      var bw = box[2], bh = box[3];
      var sc = Math.min(fw / bw, fh / bh);
      var dw = Math.max(1, Math.round(bw * sc));
      var dh = Math.max(1, Math.round(bh * sc));
      var tmp = document.createElement('canvas');
      tmp.width = bw; tmp.height = bh;
      var tg = tmp.getContext('2d');
      tg.drawImage(img, box[0], box[1], bw, bh, 0, 0, bw, bh);
      if (part.colorKey) keyOut(tg, bw, bh, part.colorKey);
      var dx = i * fw + Math.floor((fw - dw) / 2);
      var dy = part.anchor === 'center'
        ? Math.floor((fh - dh) / 2) : fh - dh;
      sg.drawImage(tmp, 0, 0, bw, bh, dx, dy, dw, dh);
    });
    return sheet;
  }

  /* Load every manifest file once, then swap each affected texture key.
   * Calls done({overlaid: n, skipped: m}) when settled (or immediately if
   * there is nothing to do). */
  function overlay (scene, done) {
    var byKey = {};
    SOURCES.forEach(function (s) {
      var slot = SLOT[s.key];
      if (!slot) return;
      (byKey[s.key] = byKey[s.key] || { slot: slot, parts: [] }).parts.push(s);
    });
    var files = [];
    SOURCES.forEach(function (s) {
      if (files.indexOf(s.file) < 0) files.push(s.file);
    });
    if (!files.length) return done({ overlaid: 0, skipped: 0 });

    var imgs = {};
    var pending = files.length;
    var result = { overlaid: 0, skipped: 0 };
    files.forEach(function (file) {
      var img = new Image();
      img.onload = function () { imgs[file] = img; settle(); };
      img.onerror = function () { imgs[file] = null; settle(); };
      img.src = BASE + file;
    });

    function settle () {
      if (--pending > 0) return;
      Object.keys(byKey).forEach(function (key) {
        var entry = byKey[key];
        var fw = entry.slot[0], fh = entry.slot[1];
        var sheets = [];
        var names = [];
        var complete = true;
        entry.parts.forEach(function (part) {
          var img = imgs[part.file];
          if (!img) { complete = false; return; }
          var sheet = rasterize(img, part, fw, fh);
          if (!sheet) { complete = false; return; }
          Object.keys(part.frames).forEach(function (n) {
            if (names.indexOf(n) < 0) names.push(n);
          });
          sheets.push(sheet);
        });
        if (!complete) { result.skipped++; return; }
        // merge per-part sheets: each part laid its frames at slot-aligned
        // offsets starting at 0, so re-stamp by frame name instead
        var sheet = document.createElement('canvas');
        sheet.width = fw * names.length; sheet.height = fh;
        var sg = sheet.getContext('2d');
        sg.imageSmoothingEnabled = false;
        names.forEach(function (name, col) {
          var part = null;
          entry.parts.forEach(function (p) { if (p.frames[name]) part = p; });
          var pi = Object.keys(part.frames).indexOf(name);
          sg.drawImage(sheets[entry.parts.indexOf(part)],
            pi * fw, 0, fw, fh, col * fw, 0, fw, fh);
        });
        var old = scene.textures.exists(key);
        if (old) scene.textures.remove(key);
        var tex = scene.textures.addCanvas(key, sheet);
        names.forEach(function (name, i) {
          tex.add(name, 0, i * fw, 0, fw, fh);
        });
        result.overlaid++;
      });
      done(result);
    }
  }

  window.SheetArt = { overlay: overlay, SOURCES: SOURCES };
})();