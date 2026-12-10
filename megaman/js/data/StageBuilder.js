/* MEGA-CORE 10 — StageBuilder.js
 * Declarative stage generator. Each stage config is a list of chunk specs;
 * the builder stamps terrain (using the spec tile-index contract), scatters
 * enemies, hazards, checkpoints and placed specials, and emits the grid as
 * rows of chars (space = empty, 0-9/a-f = tile index).
 *
 * Tile contract: 0 top 1 sub 2 deep 3 left edge 4 right edge 5 TL corner
 *  6 TR corner 7 inner corner 8 spikes 9 hazard field 10 ladder
 *  11 destructible 12 yoku 13 one-way platform 14 decor 15 conveyor
 */
(function () {
  'use strict';

  var ROWS = 13;

  /* deterministic RNG so layouts are stable between runs */
  function mulberry32 (a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* standable tile indices (matches GameScene SOLID); 13 one-way platforms
   * are standable but do not block headroom (players pass through from below) */
  var STAND = [0, 1, 2, 3, 4, 5, 6, 7, 11, 13, 15];
  function standable (idx) { return idx >= 0 && STAND.indexOf(idx) !== -1; }
  function headOpen (idx) { return !(idx >= 0 && idx !== 13 && STAND.indexOf(idx) !== -1); }

  /* walkable surface rows of one column, top of every solid stack that has
   * two rows of headroom (ground, wall tops, treads, one-way decks) */
  function surfaceRows (S, cx) {
    var out = [];
    for (var r = 2; r < S.rows; r++) {
      if (standable(S.cells[r][cx]) && headOpen(S.cells[r - 1][cx]) && headOpen(S.cells[r - 2][cx])) {
        out.push(r);
      }
    }
    return out;
  }

  function StageState (cfg, rng) {
    this.cfg = cfg;
    this.rng = rng;
    this.rows = cfg.rows || ROWS;
    this.cells = [];
    for (var y = 0; y < this.rows; y++) this.cells.push([]);
    this.col = 0;
    this.spawns = [];
    this.specials = [];
    this.checkpoints = [];
    this.hazards = [];
    this.chunkStarts = [];
  }

  StageState.prototype.set = function (x, y, idx) {
    if (x < 0 || y < 0 || y >= this.rows) return;
    while (this.cells[y].length <= x) this.cells[y].push(-1);
    this.cells[y][x] = idx;
  };

  StageState.prototype.rect = function (x0, y0, w, h, idx) {
    for (var y = y0; y < y0 + h; y++) {
      for (var x = x0; x < x0 + w; x++) this.set(x, y, idx);
    }
  };

  /* a ground run with themed surface / edge / sub tiles */
  StageState.prototype.groundRun = function (x0, w, yTop) {
    var S = this;
    for (var x = x0; x < x0 + w; x++) {
      S.set(x, yTop, 0);
      for (var y = yTop + 1; y < S.rows; y++) S.set(x, y, y === yTop + 1 ? 1 : 2);
    }
    if (w > 0) {
      S.set(x0, yTop, 5);                 // top-left corner
      S.set(x0 + w - 1, yTop, 6);         // top-right corner
      S.set(x0, yTop + 1, 3);             // left edge
      S.set(x0 + w - 1, yTop + 1, 4);     // right edge
    }
    // sparse decor on the surface
    for (var d = x0 + 2; d < x0 + w - 2; d += 5) {
      if (S.rng() < 0.5 && S.cells[yTop - 1] && S.cells[yTop - 1][d] === -1) {
        S.set(d, yTop - 1, 14);
      }
    }
  };

  StageState.prototype.wall = function (x, y0, y1, side) {
    for (var y = y0; y <= y1; y++) this.set(x, y, side);
  };

  StageState.prototype.enemy = function (t, x, y, opts) {
    this.spawns.push({ t: t, x: x * 16 + 8, y: y * 16 + 8, opts: opts || null });
  };

  /* ------------------------------------------------------------------ */
  /* chunk interpreters                                                  */
  /* ------------------------------------------------------------------ */

  var CHUNKS = {
    /* flat runway; opts: e=[enemy types], y=yTop (default 9) */
    flat: function (S, c) {
      var y = c.y !== undefined ? c.y : 9;
      var w = c.w;
      var x0 = S.col;
      S.groundRun(x0, w, y);
      if (c.conveyor) S.rect(x0 + 2, y, w - 4, 1, 15);
      if (c.breakwall) {
        var bx = x0 + Math.floor(w / 2);
        S.wall(bx, y - 3, y - 1, 11);
      }
      if (c.yoku) {
        S.rect(x0 + Math.floor(w / 2) - 1, y - 3, 3, 2, 12);
      }
      (c.e || []).forEach(function (t, i) {
        S.enemy(t, x0 + 3 + i * Math.floor((w - 6) / Math.max(1, (c.e || []).length - 1 || 1)), y - 1);
      });
      S.col += w;
    },

    /* gap with hazard floor; optional one-way bridge */
    gap: function (S, c) {
      var y = c.y !== undefined ? c.y : 9;
      var w = c.w;
      var x0 = S.col;
      var gw = Math.max(3, w - 4);
      S.groundRun(x0, 2, y);
      for (var x = x0 + 2; x < x0 + 2 + gw; x++) S.set(x, S.rows - 1, 9);
      if (c.bridge) S.rect(x0 + 2, y - 1, gw, 1, 13);
      S.groundRun(x0 + 2 + gw, w - 2 - gw, y);
      S.col += w;
    },

    /* stair steps up or down */
    step: function (S, c) {
      var y = c.y !== undefined ? c.y : 9;
      var dir = c.down ? 1 : -1;
      for (var i = 0; i < c.n; i++) {
        var w = c.w || 3;
        S.groundRun(S.col, w, y);
        y += dir;
        y = Math.max(4, Math.min(11, y));
        S.col += w;
      }
      S.groundRun(S.col, 2, y);
      S.col += 2;
    },

    /* vertical shaft with ladder and side platforms */
    shaft: function (S, c) {
      var y0 = c.y0 !== undefined ? c.y0 : 3;
      var y1 = c.y1 !== undefined ? c.y1 : 11;
      var w = c.w || 6;
      var x0 = S.col;
      S.groundRun(x0, w, y1);
      // pillars stop 2 tiles above the floor: the shaft stays walkable at
      // ground level, the ladder above is the vertical route
      S.wall(x0, y0, y1 - 3, 3);
      S.wall(x0 + w - 1, y0, y1 - 3, 4);
      var lx = x0 + 1;
      for (var y = y0; y < y1; y++) S.set(lx, y, 10);
      for (var p = y0 + 2; p < y1 - 1; p += 3) {
        S.rect(x0 + w - 3, p, 2, 1, 13);
      }
      if (c.e) S.enemy(c.e, x0 + 3, y1 - 1);
      S.col += w;
    },

    /* stacked one-way platforms to climb */
    climb: function (S, c) {
      var y = c.y !== undefined ? c.y : 9;
      var w = c.w || 8;
      var x0 = S.col;
      S.groundRun(x0, w, y);
      var levels = c.n || 3;
      for (var i = 0; i < levels; i++) {
        S.rect(x0 + 1 + (i % 2) * 3, y - 2 - i * 2, 4, 1, 13);
      }
      S.rect(x0 + 1, y - 2 - levels * 2, 4, 1, 13);
      if (c.e) S.enemy(c.e, x0 + Math.floor(w / 2), y - 1);
      S.col += w;
    },

    /* roofed corridor, maybe conveyor */
    corridor: function (S, c) {
      var y = c.y !== undefined ? c.y : 9;
      var cy = c.ceil !== undefined ? c.ceil : 5;
      var w = c.w;
      var x0 = S.col;
      S.groundRun(x0, w, y);
      S.rect(x0, cy - 1, w, 1, 0);
      S.rect(x0, cy, w, 1, 1);
      if (c.conveyor) S.rect(x0 + 2, y, w - 4, 1, 15);
      if (c.yoku) S.rect(x0 + Math.floor(w / 2) - 1, cy + 1, 3, 2, 12);
      (c.e || []).forEach(function (t, i) { S.enemy(t, x0 + 3 + i * 4, y - 1); });
      S.col += w;
    },

    /* open arena with pit in the middle — boss rooms use this shape */
    arena: function (S, c) {
      var y = c.y !== undefined ? c.y : 9;
      var w = c.w;
      var x0 = S.col;
      S.groundRun(x0, w, y);
      // walls leave a 3-tile doorway so the player can walk in; the
      // shutter doors (i_door sprites) cover the opening during the fight
      S.wall(x0, y - 6, y - 4, 3);
      S.wall(x0 + w - 1, y - 6, y - 4, 4);
      S.col += w;
    },

    /* ceiling cave with battons */
    cave: function (S, c) {
      var y = c.y !== undefined ? c.y : 9;
      var cy = c.ceil !== undefined ? c.ceil : 4;
      var w = c.w;
      var x0 = S.col;
      S.groundRun(x0, w, y);
      S.rect(x0, cy, w, 1, 1);
      var n = Math.floor(w / 5);
      for (var i = 0; i < n; i++) S.set(x0 + 3 + i * 5, cy + 1, 14);
      for (var b = 2; b < w - 2; b += 6) S.enemy('batton', x0 + b, cy + 2);
      S.col += w;
    }
  };

  /* theme-flavoured auto enemies when a chunk lists none */
  var AUTO = {
    1: ['met', 'hopper', 'heli'],
    2: ['met', 'turret', 'batton'],
    3: ['joe', 'met', 'turret'],
    4: ['batton', 'heli', 'met'],
    5: ['shield', 'met', 'joe'],
    6: ['heli', 'met', 'turret'],
    7: ['joe', 'shield', 'turret'],
    8: ['batton', 'shield', 'met'],
    9: ['joe', 'gabyoall', 'heli'],
    10: ['joe', 'shield', 'gabyoall']
  };

  window.StageBuilder = {
    ROWS: ROWS,

    gen: function (cfg) {
      var rng = mulberry32(cfg.seed || cfg.id * 7919);
      var S = new StageState(cfg, rng);

      cfg.chunks.forEach(function (c) {
        var fn = CHUNKS[c.k];
        if (!fn) { console.warn('unknown chunk', c.k); return; }
        S.chunkStarts.push(S.col);
        // auto-scatter theme enemies on plain chunks
        if (c.k === 'flat' && !c.e && S.col > 24 && rng() < 0.75) {
          var pool = AUTO[cfg.theme] || AUTO[1];
          c = Object.assign({}, c, { e: [pool[Math.floor(rng() * pool.length)]] });
        }
        fn(S, c);
      });

      // boss floor level: the arena chunk's surface can differ from startY
      // (e.g. stage 9 starts at y=11 but the guardian chamber sits on y=9)
      var startY = cfg.startY || 9;
      var bossFloorY = cfg.boss && cfg.boss.floorY !== undefined ? cfg.boss.floorY : startY;

      // border walls — the last column doubles as the boss arena's right
      // wall, so re-carve its 3-tile doorway or the fight room stays sealed
      for (var y = 0; y < S.rows; y++) {
        S.set(0, y, 3);
        S.set(S.col - 1, y, 4);
      }
      if (cfg.boss && cfg.boss.roomFromEnd) {
        for (var dy = bossFloorY - 3; dy <= bossFloorY - 1; dy++) S.set(S.col - 1, dy, -1);
      }

      // boss / mid-boss anchors
      if (cfg.boss && cfg.boss.roomFromEnd) {
        cfg.boss.roomX0 = S.col - 24;
        cfg.boss.roomX1 = S.col;
        cfg.boss.triggerX = (S.col - 27) * 16;
        if (cfg.boss.x === undefined) cfg.boss.x = (S.col - 12) * 16 + 8;
        // boss bodies are 40px tall with their bottom at y+24: spawn flush
        // on the arena floor instead of buried inside it
        if (cfg.boss.y === undefined) cfg.boss.y = bossFloorY * 16 - 24;
        if (cfg.boss.roomY0 === undefined) cfg.boss.roomY0 = 2;
        if (cfg.boss.roomY1 === undefined) cfg.boss.roomY1 = bossFloorY;
      }
      if (cfg.midboss && cfg.midboss.chunkIndex !== undefined) {
        var cs = S.chunkStarts[cfg.midboss.chunkIndex] || 20;
        cfg.midboss.triggerX = (cs + 1) * 16;
        if (cfg.midboss.x === undefined) cfg.midboss.x = (cs + 8) * 16 + 8;
        if (cfg.midboss.y === undefined) cfg.midboss.y = startY * 16 - 24;
      }

      // placed specials (tile coords -> px)
      (cfg.specials || []).forEach(function (s) {
        var sp = { kind: s.kind, x: s.x * 16 + 8, y: s.y * 16 + 8 };
        if (s.part) sp.part = s.part;
        S.specials.push(sp);
      });
      (cfg.checkpoints || []).forEach(function (cx) {
        // sit on the local ground surface — terraces and stair treads are
        // not all at startY height
        var sur = surfaceRows(S, cx);
        var row = sur.length ? Math.max.apply(null, sur) : startY;
        S.checkpoints.push({ x: cx * 16 + 8, y: row * 16 - 8 });
      });
      (cfg.hazards || []).forEach(function (h) {
        var hh = Object.assign({}, h);
        ['x', 'x0', 'x1'].forEach(function (k) { if (hh[k] !== undefined) hh[k] *= 16; });
        ['y', 'y0', 'y1'].forEach(function (k) { if (hh[k] !== undefined) hh[k] *= 16; });
        S.hazards.push(hh);
      });

      // grid -> char rows
      var grid = [];
      for (var gy = 0; gy < S.rows; gy++) {
        var row = '';
        for (var gx = 0; gx < S.col; gx++) {
          var idx = S.cells[gy][gx];
          if (idx === undefined || idx < 0) row += ' ';
          else row += idx.toString(16);
        }
        grid.push(row);
      }

      return {
        id: cfg.id,
        theme: cfg.theme,
        name: cfg.name,
        music: cfg.music || ('s' + cfg.id),
        cols: S.col,
        rows: S.rows,
        grid: grid,
        spawns: S.spawns,
        specials: S.specials,
        checkpoints: S.checkpoints,
        hazards: S.hazards,
        boss: cfg.boss || null,
        midboss: cfg.midboss || null,
        water: cfg.water || 0,
        playerStart: { x: (cfg.startCol !== undefined ? cfg.startCol : 3) * 16 + 8,
          y: (cfg.startY || 9) * 16 - 8 }
      };
    }
  };
})();