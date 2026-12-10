/* MEGA-CORE 10 — GameScene.js
 * The stage runtime: tilemap terrain (per-tile collision semantics),
 * room-based enemy spawning, hazard gimmicks, checkpoints, boss doors,
 * HUD with the three vertical bars + center readout + boss bar, pause
 * weapon menu, death/respawn and all the FX/spawn helpers the entity
 * classes call back into.
 *
 * Tile index contract (spec §4):
 *   0 top  1 sub  2 deep  3 left edge  4 right edge  5 TL corner
 *   6 TR corner  7 inner corner  8 spikes  9 hazard field  10 ladder
 *   11 destructible  12 yoku  13 one-way platform  14 decor  15 conveyor
 */
(function () {
  'use strict';

  var TILE = 16;
  var SOLID = [0, 1, 2, 3, 4, 5, 6, 7, 11, 13, 15];
  var SOLID_SET = {};
  SOLID.forEach(function (i) { SOLID_SET[i] = true; });
  // Tiles that stop player shots. One-way platforms (13) and yoku (12) stay
  // pass-through; spikes (8) / hazards (9) are thin and do not block bullets.
  // The tilemap overlap callback also fires for empty cells (index -1), so
  // projectile-vs-world has to gate on the index, not on the tile object.
  var PROJ_BLOCK = [0, 1, 2, 3, 4, 5, 6, 7, 11, 15];
  var PROJ_BLOCK_SET = {};
  PROJ_BLOCK.forEach(function (i) { PROJ_BLOCK_SET[i] = true; });

  function shade (c, k) {
    var r = Math.min(255, Math.floor(((c >> 16) & 255) * k));
    var g = Math.min(255, Math.floor(((c >> 8) & 255) * k));
    var b = Math.min(255, Math.floor((c & 255) * k));
    return (r << 16) | (g << 8) | b;
  }
  // palette entries are CSS strings ('#RRGGBB'); the color math needs numbers
  function hexCol (c, dflt) {
    if (typeof c === 'number') return c;
    if (typeof c === 'string' && c.charAt(0) === '#') return parseInt(c.slice(1), 16) || dflt;
    return dflt;
  }
  function lum (c) {
    return (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) +
      0.114 * (c & 255)) / 255;
  }
  // silhouettes must read against the sky: darken a light palette, but lift a
  // near-black one or the skyline vanishes into it
  function silCol (c, k) {
    return lum(c) > 0.35 ? shade(c, k) : shade(c, k * 4.2);
  }
  // deterministic per-theme randomness so a stage always looks the same
  function seedRng (str) {
    var s = 0;
    for (var i = 0; i < str.length; i++) s = (s * 31 + str.charCodeAt(i)) | 0;
    return function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function GameScene () {
    Phaser.Scene.call(this, { key: 'Game' });
  }
  GameScene.prototype = Object.create(Phaser.Scene.prototype);
  GameScene.prototype.constructor = GameScene;

  /* ------------------------------------------------------------------ */
  /* create                                                              */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.create = function (data) {
    var self = this;
    this.stage = data;
    this.stageId = data.id;
    this.save = window.MCG.Save;
    this.cols = data.cols;
    this.rows = data.rows;
    this.worldWidthPx = data.cols * TILE;
    this.worldHeightPx = data.rows * TILE;
    this.room = -1;
    this.bossFight = false;
    this.midbossFight = false;
    this.midbossDone = !!this.save.data.goliathDown;
    this.deathHandled = false;
    this.hudDirty = true;
    this.killedSpawns = {};
    this.activeEnemies = {};
    this.checkpoint = { x: data.playerStart.x, y: data.playerStart.y };
    this._hpCache = -1; this._enCache = -1; this._subCache = -1; this._bossCache = -1;

    this.parseGrid(data);
    this.buildTerrain();
    this.buildBackground();

    // plain group on purpose: a physics group re-enables bodies on add(),
    // which would replace the body Projectile's ctor configures (velocity,
    // gravity off, hitbox) with a fresh default one
    this.projectiles = this.add.group();
    this.enemies = this.physics.add.group();
    this.pickups = this.physics.add.group();
    this.bosses = this.physics.add.group();

    var start = data.playerStart;
    this.player = new window.Player(this, start.x, start.y);

    this.physics.world.setBounds(0, 0, this.worldWidthPx, this.worldHeightPx + 64);
    this.cameras.main.setBounds(0, 0, this.worldWidthPx, this.worldHeightPx);
    this.cameras.main.startFollow(this.player, false, 0.12, 0.12);
    this.cameras.main.setDeadzone(64, 48);

    this.wirePhysics();
    this.placeSpecials();
    this.buildHUD();
    this.buildPauseMenu();

    // stage music + intro beam
    window.SoundSynth.music(data.music || ('s' + data.id));
    var beam = this.add.image(start.x, start.y, 'i_beam').setDepth(30);
    this.tweens.add({
      targets: beam, alpha: 0, scaleX: 0.2, duration: 350,
      onComplete: function () { beam.destroy(); }
    });
    this.toast(data.name, '#8ce8ff');
  };

  /* grid: rows of chars — space empty, 0-9 / a-f tile indices */
  GameScene.prototype.parseGrid = function (data) {
    this.grid = [];
    for (var y = 0; y < this.rows; y++) {
      var row = [];
      var src = data.grid[y] || '';
      for (var x = 0; x < this.cols; x++) {
        var ch = src[x] || ' ';
        var idx = -1;
        if (ch >= '0' && ch <= '9') idx = ch.charCodeAt(0) - 48;
        else if (ch >= 'a' && ch <= 'f') idx = ch.charCodeAt(0) - 87;
        row.push(idx);
      }
      this.grid.push(row);
    }
  };

  GameScene.prototype.buildTerrain = function () {
    var self = this;
    this.map = this.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: this.cols, height: this.rows });
    // addTilesetImage(tilesetName, textureKey, ...) — texture is the 2nd arg
    var ts = this.map.addTilesetImage('ts' + this.stage.theme, 't_s' + this.stage.theme, TILE, TILE, 0, 0);
    this.terrain = this.map.createBlankLayer('terrain', ts, 0, 0);
    this.terrain.setDepth(5);

    this.yokuTiles = [];
    for (var y = 0; y < this.rows; y++) {
      for (var x = 0; x < this.cols; x++) {
        var idx = this.grid[y][x];
        if (idx < 0) continue;
        var tile = this.terrain.putTileAt(idx, x, y);
        if (!tile) continue;
        if (idx === 13) {
          // one-way: stand on top, pass through from below and the sides
          tile.setCollision(false, false, true, false);
        } else if (idx === 12) {
          // yoku: invisible + intangible until the player gets close
          tile.setCollision(false, false, false, false);
          tile.alpha = 0;
          this.yokuTiles.push({ tile: tile, x: x * TILE + 8, y: y * TILE + 8, revealed: false });
        }
      }
    }
    this.terrain.setCollision(SOLID);
    // re-apply the special cases after the bulk pass
    for (var yy = 0; yy < this.rows; yy++) {
      for (var xx = 0; xx < this.cols; xx++) {
        var t = this.terrain.getTileAt(xx, yy);
        if (!t) continue;
        if (t.index === 13) t.setCollision(false, false, true, false);
        if (t.index === 12) t.setCollision(false, false, false, false);
      }
    }
  };

  GameScene.prototype.buildBackground = function () {
    var pal = window.PAL.stage['s' + this.stage.theme];
    var theme = this.stage.theme || 'city';
    var sky = hexCol(pal && pal.colors[2], 0x101018);
    var mid = hexCol(pal && pal.colors[1], 0x181824);
    var W = this.worldWidthPx, H = this.worldHeightPx;

    var bg = this.add.rectangle(0, 0, W, H, sky).setOrigin(0).setDepth(0).setScrollFactor(0.2);
    bg.setStrokeStyle(0, 0);

    // per-theme parallax textures, generated once and cached across restarts
    var starKey = 'bg_stars_' + theme, farKey = 'bg_far_' + theme, nearKey = 'bg_near_' + theme;
    if (!this.textures.exists(starKey)) {
      var g = this.make.graphics({ add: false });
      var rnd = seedRng('stars:' + theme);
      for (var i = 0; i < 54; i++) {
        var sx = Math.floor(rnd() * 128), sy = Math.floor(rnd() * 128);
        g.fillStyle(0xffffff, 0.2 + rnd() * 0.55);
        g.fillRect(sx, sy, 1, 1);
        if (rnd() < 0.16) {
          g.fillStyle(0xffffff, 0.3);
          g.fillRect(sx, sy - 1, 1, 1); g.fillRect(sx, sy + 1, 1, 1);
          g.fillRect(sx - 1, sy, 1, 1); g.fillRect(sx + 1, sy, 1, 1);
        }
      }
      g.generateTexture(starKey, 128, 128);
      g.destroy();
    }
    if (!this.textures.exists(farKey)) {
      var gf = this.make.graphics({ add: false });
      var rf = seedRng('far:' + theme);
      gf.fillStyle(silCol(mid, 0.62), 1);
      var fx = 0;
      while (fx < 256) {
        var fw = 22 + Math.floor(rf() * 42);
        var fh = 26 + Math.floor(rf() * 58);
        gf.fillRect(fx, 96 - fh, fw, fh);
        if (rf() < 0.55) {
          gf.fillRect(fx + ((fw / 2) | 0) - 1, 96 - fh - 8 - Math.floor(rf() * 10), 2, 18);
        }
        fx += fw - 4;
      }
      gf.generateTexture(farKey, 256, 96);
      gf.destroy();
    }
    if (!this.textures.exists(nearKey)) {
      var gn = this.make.graphics({ add: false });
      var rn = seedRng('near:' + theme);
      gn.fillStyle(silCol(mid, 0.38), 1);
      var nx = 0;
      while (nx < 256) {
        var nw = 26 + Math.floor(rn() * 46);
        var nh = 48 + Math.floor(rn() * 74);
        gn.fillRect(nx, 128 - nh, nw, nh);
        for (var wy = 128 - nh + 4; wy < 120; wy += 6) {
          for (var wx = nx + 3; wx < nx + nw - 3; wx += 5) {
            if (rn() < 0.24) {
              gn.fillStyle(0xffd27e, 0.5);
              gn.fillRect(wx, wy, 1, 2);
              gn.fillStyle(silCol(mid, 0.38), 1);
            }
          }
        }
        nx += nw - 4;
      }
      gn.generateTexture(nearKey, 256, 128);
      gn.destroy();
    }
    if (!this.textures.exists('bg_mote')) {
      var gm = this.make.graphics({ add: false });
      gm.fillStyle(0xffffff, 1);
      gm.fillRect(0, 0, 2, 2);
      gm.generateTexture('bg_mote', 2, 2);
      gm.destroy();
    }

    var stars = this.add.tileSprite(0, 0, W, H, starKey).setOrigin(0).setDepth(0).setScrollFactor(0.25).setAlpha(0.9);
    var far = this.add.tileSprite(0, H - 96, W, 96, farKey).setOrigin(0).setDepth(1).setScrollFactor(0.45);
    var near = this.add.tileSprite(0, H - 128, W, 128, nearKey).setOrigin(0).setDepth(2).setScrollFactor(0.65);
    this.bgLayers = { stars: stars, far: far, near: near, motes: [] };

    // ambient motes: embers rise, snow falls, dust drifts both ways
    var icy = /ice|snow|frost/i.test(theme);
    var moteTint = /lava|fire|magma|ash/i.test(theme) ? 0xff8a3e : (icy ? 0xcfe8ff : 0xbfd4ff);
    var rv = seedRng('motes:' + theme);
    for (var mi = 0; mi < 14; mi++) {
      var m = this.add.image(rv() * W, rv() * H, 'bg_mote').setDepth(3).setTint(moteTint);
      m.moteVy = (icy ? 1 : -1) * (6 + rv() * 14);
      m.moteSw = 4 + rv() * 10;
      m.motePh = rv() * Math.PI * 2;
      m.moteA = 0.25 + rv() * 0.45;
      this.bgLayers.motes.push(m);
    }

    if (this.stage.water) {
      this.add.rectangle(0, this.stage.water, W, H - this.stage.water,
        0x1a4fd8).setOrigin(0).setDepth(6).setAlpha(0.16);
    }
  };

  /* Parallax drift + mote motion; called every frame from update(). */
  GameScene.prototype.updateBackground = function (time, delta) {
    var b = this.bgLayers;
    if (!b) return;
    var dt = delta / 1000;
    b.stars.setTilePosition(-time * 0.004, 0);
    b.far.setTilePosition(-time * 0.007, 0);
    b.near.setTilePosition(-time * 0.012, 0);
    var view = this.cameras.main.worldView;
    for (var i = 0; i < b.motes.length; i++) {
      var m = b.motes[i];
      m.y += m.moteVy * dt;
      m.x += Math.sin(time * 0.0012 + m.motePh) * m.moteSw * dt;
      if (m.y < view.y - 6) { m.y = view.y + view.height + 6; m.x = view.x + Math.random() * view.width; }
      if (m.y > view.y + view.height + 6) { m.y = view.y - 6; m.x = view.x + Math.random() * view.width; }
      if (m.x < view.x - 6) m.x = view.x + view.width + 6;
      if (m.x > view.x + view.width + 6) m.x = view.x - 6;
      m.setAlpha(m.moteA * (0.65 + 0.35 * Math.sin(time * 0.004 + m.motePh)));
    }
  };

  GameScene.prototype.wirePhysics = function () {
    var self = this;
    this.physics.add.collider(this.player, this.terrain);
    this.physics.add.collider(this.enemies, this.terrain);
    // without this, dropped loot and placed specials fall through the map
    this.physics.add.collider(this.pickups, this.terrain);
    // frozen enemies become platforms
    this.physics.add.collider(this.player, this.enemies, null, function (p, e) {
      return !!(e && e.isFrozen && e.isFrozen(self.time.now));
    });
    this.physics.add.overlap(this.player, this.enemies, function (p, e) {
      if (e.dead || e.isFrozen(self.time.now)) return;
      p.takeDamage(e.contactDamage, e, self);
    });
    this.physics.add.overlap(this.player, this.pickups, function (p, pk) {
      pk.collect(false);
    });
    this.physics.add.overlap(this.projectiles, this.terrain, function (proj, tile) {
      self.projHitsTile(proj, tile);
    });
    this.physics.add.overlap(this.projectiles, this.enemies, function (proj, e) {
      if (proj.dead || e.dead) return;
      if (proj.owner === 'player') proj.hit(e, self);
    });
    this.physics.add.overlap(this.projectiles, this.bosses, function (proj, b) {
      if (proj.dead || b.dead) return;
      if (proj.owner === 'player') proj.hit(b, self);
    });
    this.physics.add.overlap(this.projectiles, this.player, function (proj) {
      if (proj.dead || proj.owner !== 'enemy') return;
      proj.hit(self.player, self);
    });
    // player shots cancel enemy shots (slash / vulcan)
    this.physics.add.overlap(this.projectiles, this.projectiles, function (a, b) {
      if (a.dead || b.dead) return;
      if (a.destroysEshots && b.owner === 'enemy') b.despawn(self);
      if (b.destroysEshots && a.owner === 'enemy') a.despawn(self);
    });
  };

  GameScene.prototype.projHitsTile = function (proj, tile) {
    if (proj.dead || !tile || !PROJ_BLOCK_SET[tile.index]) return;
    var breaker = proj.type === window.PROJ.CHARGE2 || proj.type === window.PROJ.SPIRAL ||
      proj.type === window.PROJ.TERRA || proj.type === window.PROJ.MAGMA;
    if (tile.index === 11 && breaker) {
      this.terrain.removeTileAt(tile.x, tile.y, true, true);
      this.grid[tile.y][tile.x] = -1;
      this.explodeAt(tile.x * TILE + 8, tile.y * TILE + 8, 12);
      return;
    }
    if (proj.blast) { proj.explode(this); return; }
    proj.hitWorld(this);
  };

  /* ------------------------------------------------------------------ */
  /* placed specials (heart tanks / armor / hidden 1UP)                  */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.specialKey = function (s) {
    return this.stageId + ':' + (s.part || s.kind) + ':' + Math.round(s.x / TILE) + ':' + Math.round(s.y / TILE);
  };

  GameScene.prototype.placeSpecials = function () {
    var self = this;
    var collected = this.save.data.collected || (this.save.data.collected = {});
    (this.stage.specials || []).forEach(function (s) {
      var key = self.specialKey(s);
      if (collected[key]) return;
      if (s.kind === 'armor') window.spawnPickup(self, 'armor', s.x, s.y, { part: s.part, key: key });
      else window.spawnPickup(self, s.kind, s.x, s.y, { key: key });
    });
    (this.stage.checkpoints || []).forEach(function (cp) { cp.taken = false; });
  };

  /* ------------------------------------------------------------------ */
  /* FX / helper API used by entities                                    */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.spawnDust = function (x, y) {
    for (var i = 0; i < 2; i++) {
      var d = this.add.image(x + (Math.random() - 0.5) * 6, y, 'i_spark')
        .setTint(0x9aa7b8).setAlpha(0.5).setDepth(9).setScale(0.7);
      this.tweens.add({
        targets: d, y: y - 6, alpha: 0, duration: 240,
        onComplete: function (t) { t.targets[0].destroy(); }
      });
    }
  };

  GameScene.prototype.spawnJet = function (x, y) {
    var j = this.add.image(x, y + 12, 'i_spark').setTint(0xffb03e).setDepth(9).setScale(0.9);
    this.tweens.add({
      targets: j, y: y + 20, alpha: 0, scaleX: 0.4, duration: 180,
      onComplete: function (t) { t.targets[0].destroy(); }
    });
  };

  GameScene.prototype.spawnSpark = function (x, y, tint) {
    var s = this.add.image(x, y, 'i_spark').setTint(tint || 0xffffff).setDepth(21).setScale(1);
    this.tweens.add({
      targets: s, alpha: 0, scale: 1.7, duration: 170,
      onComplete: function (t) { t.targets[0].destroy(); }
    });
  };

  GameScene.prototype.spawnMuzzle = function (x, y, facing) {
    var m = this.add.image(x, y, 'i_muzzle').setDepth(21).setScale(0.9);
    m.setFlipX(facing < 0);
    this.tweens.add({
      targets: m, alpha: 0, duration: 70,
      onComplete: function (t) { t.targets[0].destroy(); }
    });
  };

  GameScene.prototype.explodeAt = function (x, y, radius) {
    var big = radius >= 24;
    var frames = big ? ['i_explb0', 'i_explb1', 'i_explb2', 'i_explb3']
      : ['i_expl0', 'i_expl1', 'i_expl2', 'i_expl3'];
    var img = this.add.image(x, y, frames[0]).setDepth(22);
    img.setScale(Math.max(0.8, radius / 14));
    var i = 0;
    var self = this;
    var ev = this.time.addEvent({
      delay: 42, repeat: 3,
      callback: function () {
        i++;
        if (i >= frames.length) { img.destroy(); ev.remove(); return; }
        if (img.active) img.setTexture(frames[i]);
      }
    });
    window.SoundSynth.sfx(big ? 'big_explode' : 'explode');
    if (big) this.shake(140, 0.006);
  };

  GameScene.prototype.damageArea = function (x, y, radius, dmg, owner, proj) {
    var r2 = radius * radius;
    var self = this;
    this.enemies.getChildren().forEach(function (e) {
      if (e.dead) return;
      var dx = e.x - x, dy = e.y - y;
      if (dx * dx + dy * dy <= r2) e.takeDamage(dmg, proj || { x: x, y: y }, self);
    });
    this.bosses.getChildren().forEach(function (b) {
      if (b.dead) return;
      var dx = b.x - x, dy = b.y - y;
      if (dx * dx + dy * dy <= r2 + 400) b.takeDamage(dmg, proj || { x: x, y: y }, self);
    });
    if (owner === 'enemy' && this.player && !this.player.deadState) {
      var dx = this.player.x - x, dy = this.player.y - y;
      if (dx * dx + dy * dy <= r2) this.player.takeDamage(dmg, { x: x, y: y }, this);
    }
  };

  GameScene.prototype.empBlast = function (x, y, dmg) {
    var ring = this.add.image(x, y, 'i_ring').setDepth(22).setTint(0x7ef0ff).setScale(0.4);
    this.tweens.add({
      targets: ring, scale: 4.2, alpha: 0, duration: 320,
      onComplete: function (t) { t.targets[0].destroy(); }
    });
    var self = this;
    this.projectiles.getChildren().forEach(function (p) {
      if (p.dead || p.owner !== 'enemy') return;
      if (Phaser.Math.Distance.Between(p.x, p.y, x, y) < 72) {
        self.spawnSpark(p.x, p.y, 0x7ef0ff);
        p.despawn(self);
      }
    });
    this.damageArea(x, y, 72, dmg, 'player', null);
    window.SoundSynth.sfx('weakness');
  };

  /* ------------------------------------------------------------------ */
  /* grid queries                                                        */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.gridIndexAt = function (px, py) {
    var tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return -1;
    return this.grid[ty][tx];
  };

  GameScene.prototype.solidAt = function (px, py) {
    var idx = this.gridIndexAt(px, py);
    if (SOLID_SET[idx]) return true;
    if (idx === 12) {
      // revealed yoku blocks are solid
      var tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
      for (var i = 0; i < this.yokuTiles.length; i++) {
        var yt = this.yokuTiles[i];
        if (yt.revealed && Math.floor(yt.x / TILE) === tx && Math.floor(yt.y / TILE) === ty) return true;
      }
    }
    return false;
  };

  GameScene.prototype.tileAtPixel = function (x, y) { return this.solidAt(x, y); };

  GameScene.prototype.floorYAt = function (x, y) {
    var ty = Math.floor(y / TILE);
    for (var i = 0; i < 8; i++) {
      var row = ty + i;
      if (row < 0 || row >= this.rows) continue;
      var idx = this.grid[row][Math.floor(x / TILE)];
      if (SOLID_SET[idx] || idx === 13) return row * TILE;
    }
    return null;
  };

  GameScene.prototype.ladderAt = function (x, y) {
    return this.gridIndexAt(x, y) === 10;
  };

  /* ------------------------------------------------------------------ */
  /* loot & pickups                                                      */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.spawnLoot = function (x, y) {
    var drops = window.rollLoot();
    for (var i = 0; i < drops.length; i++) {
      window.spawnPickup(this, drops[i].kind, x, y, {});
    }
  };

  GameScene.prototype.applyPickup = function (kind, part, weaponId, key) {
    var save = this.save;
    var p = this.player;
    if (kind === 'hp_s') { p.heal(2); this.toast('+HP', '#8cff6a'); }
    else if (kind === 'hp_l') { p.heal(8); this.toast('+HP', '#8cff6a'); }
    else if (kind === 'wp_s' || kind === 'wp_l') {
      var amt = kind === 'wp_s' ? 2 : 8;
      var owned = save.data.weapons || [];
      var target = p.activeWeapon !== 'buster' ? p.activeWeapon : owned[0];
      if (!target) { save.addBolts(50); this.toast('+50 BOLTS', '#ffd23e'); }
      else {
        p.energy[target] = Math.min(save.maxEnergy(), (p.energy[target] || 0) + amt);
        this.toast('ENERGY +', '#6fd8ff');
      }
      window.SoundSynth.sfx('pickup_energy');
      this.hudDirty = true;
    }
    else if (kind === 'bolt_b') { save.addBolts(10); this.toast('+10', '#ffd23e'); }
    else if (kind === 'bolt_s') { save.addBolts(50); this.toast('+50', '#ffd23e'); }
    else if (kind === 'bolt_g') { save.addBolts(200); this.toast('+200!', '#ffd23e'); }
    else if (kind === 'life') {
      save.data.lives++;
      save.save();
      this.toast('1UP!', '#ff6ad8');
    }
    else if (kind === 'heart') {
      save.data.hearts++;
      if (key) save.data.collected[key] = true;
      save.save();
      p.hp = save.maxHP();
      this.toast('HEART TANK!', '#ff5a4e');
      window.SoundSynth.sfx('heart_tank');
      this.hudDirty = true;
    }
    else if (kind === 'armor') {
      save.data.armor[part] = true;
      if (key) save.data.collected[key] = true;
      save.save();
      this.toast(part.toUpperCase() + ' GET!', '#ffd23e');
      window.SoundSynth.sfx('armor_get');
    }
  };

  GameScene.prototype.releaseTotemAbove = function (group, segIndex) {
    (group.segs || []).forEach(function (s) {
      if (s.segIndex > segIndex && !s.dead) s.released = true;
    });
  };

  /* ------------------------------------------------------------------ */
  /* HUD                                                                 */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.buildHUD = function () {
    this.hudG = this.add.graphics().setScrollFactor(0).setDepth(100);
    this.iconImg = this.add.image(186, 14, 'i_icon_x').setScrollFactor(0).setDepth(100);
    this.livesTxt = this.add.text(198, 8, '', { fontFamily: 'monospace', fontSize: '8px', color: '#ffffff' })
      .setScrollFactor(0).setDepth(100);
    this.boltsTxt = this.add.text(186, 22, '', { fontFamily: 'monospace', fontSize: '8px', color: '#ffd23e' })
      .setScrollFactor(0).setDepth(100);
    this.toastTxt = this.add.text(192, 60, '', { fontFamily: 'monospace', fontSize: '10px', color: '#ffffff' })
      .setOrigin(0.5).setScrollFactor(0).setDepth(101).setAlpha(0);
    this.pauseG = this.add.graphics().setScrollFactor(0).setDepth(120).setVisible(false);
    this.pauseTxts = [];
    for (var i = 0; i < 10; i++) {
      this.pauseTxts.push(this.add.text(150, 60 + i * 12, '', {
        fontFamily: 'monospace', fontSize: '9px', color: '#ffffff'
      }).setScrollFactor(0).setDepth(121).setVisible(false));
    }
  };

  GameScene.prototype.drawBar = function (g, x, y, units, max, color) {
    // vertical bar, fills top-down, 2px unit + 1px gap
    g.fillStyle(0x0d0d14, 1);
    g.fillRect(x - 1, y - 1, 8, max * 3 + 1);
    for (var i = 0; i < max; i++) {
      g.fillStyle(i < units ? color : 0x2a2a3a, 1);
      g.fillRect(x, y + i * 3, 6, 2);
    }
  };

  GameScene.prototype.refreshHUD = function () {
    var save = this.save;
    var p = this.player;
    var g = this.hudG;
    g.clear();
    var maxHP = save.maxHP();
    this.drawBar(g, 12, 12, Math.max(0, Math.ceil(p.hp)), maxHP, 0xff5a4e);
    if (p.activeWeapon !== 'buster') {
      var w = window.BOSS_WEAPONS[p.activeWeapon];
      this.drawBar(g, 24, 12, p.energy[p.activeWeapon] || 0, save.maxEnergy(), w ? w.tint : 0x6fd8ff);
    }
    this.drawBar(g, 36, 12, save.data.subtank, save.data.upgrades.subtank ? 56 : 28, 0x8cff6a);

    this.iconImg.setTexture('i_icon_' + p.char);
    this.livesTxt.setText('x' + Math.max(0, save.data.lives));
    this.boltsTxt.setText(save.data.bolts + 'B');

    if (this.boss && !this.boss.dead && (this.bossFight || this.midbossFight)) {
      var frac = Math.max(0, this.boss.hp / this.boss.maxHp);
      g.fillStyle(0x0d0d14, 1);
      g.fillRect(362, 10, 10, 104);
      var h = Math.round(frac * 100);
      g.fillStyle(0xff5a4e, 1);
      g.fillRect(364, 12 + (100 - h), 6, h);   // fills bottom-to-top
    }
  };

  GameScene.prototype.toast = function (msg, color) {
    var t = this.toastTxt;
    t.setText(msg).setColor(color || '#ffffff').setAlpha(1).setScale(1);
    if (this._toastTween) this._toastTween.stop();
    var self = this;
    this._toastTween = this.tweens.add({
      targets: t, alpha: 0, y: 52, duration: 1100, delay: 250,
      onComplete: function () { t.setY(60); }
    });
  };

  GameScene.prototype.flashHeal = function () {
    var f = this.add.rectangle(0, 0, 384, 216, 0x8cff6a, 0.25).setOrigin(0)
      .setScrollFactor(0).setDepth(110);
    this.tweens.add({ targets: f, alpha: 0, duration: 350, onComplete: function () { f.destroy(); } });
  };

  GameScene.prototype.shake = function (ms, intensity) {
    this.cameras.main.shake(ms, intensity || 0.004);
  };

  GameScene.prototype.hitstop = function (ms) {
    var self = this;
    this.physics.pause();
    this.time.delayedCall(ms, function () { self.physics.resume(); });
  };

  /* ------------------------------------------------------------------ */
  /* pause menu                                                          */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.buildPauseMenu = function () {
    this.paused = false;
    this.menuIndex = 0;
    var kb = this.input.keyboard;
    this.keyEsc = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.keyEnter = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.keyMenuUp = kb.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyMenuDown = kb.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyMenuSel = kb.addKey(Phaser.Input.Keyboard.KeyCodes.X);
  };

  GameScene.prototype.togglePause = function () {
    this.paused = !this.paused;
    if (this.paused) {
      this.physics.pause();
      this.pauseG.setVisible(true);
      this.pauseTxts.forEach(function (t) { t.setVisible(true); });
      window.SoundSynth.sfx('menu_open');
    } else {
      this.physics.resume();
      this.pauseG.setVisible(false);
      this.pauseTxts.forEach(function (t) { t.setVisible(false); });
      window.SoundSynth.sfx('menu_back');
    }
    this.drawPauseMenu();
  };

  GameScene.prototype.drawPauseMenu = function () {
    if (!this.paused) return;
    var save = this.save;
    var order = ['buster'].concat(save.data.weapons || []);
    var g = this.pauseG;
    g.clear();
    g.fillStyle(0x0d0d14, 0.82);
    g.fillRect(96, 24, 192, 168);
    g.lineStyle(1, 0x6fd8ff, 1);
    g.strokeRect(96, 24, 192, 168);
    var head = this.pauseTxts[0];
    head.setText('WEAPONS').setColor('#8ce8ff');
    head.setPosition(150, 32);
    for (var i = 1; i < order.length + 1 && i < this.pauseTxts.length; i++) {
      var id = order[i - 1];
      var t = this.pauseTxts[i];
      if (id === 'buster') {
        t.setText((i - 1 === this.menuIndex ? '> ' : '  ') + 'MEGA BUSTER');
      } else {
        var w = window.BOSS_WEAPONS[id];
        var en = this.player.energy[id] || 0;
        t.setText((i - 1 === this.menuIndex ? '> ' : '  ') + w.name + '  ' + en + '/28');
      }
      t.setColor(i - 1 === this.menuIndex ? '#ffd23e' : '#ffffff');
      t.setPosition(110, 52 + (i - 1) * 13);
    }
    var foot = this.pauseTxts[order.length + 1];
    if (foot) { foot.setText('W/S SELECT   X CONFIRM   ESC CLOSE').setColor('#8ce8ff').setPosition(104, 178); }
  };

  GameScene.prototype.handlePauseInput = function () {
    var order = ['buster'].concat(this.save.data.weapons || []);
    if (Phaser.Input.Keyboard.JustDown(this.keyEsc) || Phaser.Input.Keyboard.JustDown(this.keyEnter)) {
      this.togglePause();
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.keyMenuUp)) {
      this.menuIndex = (this.menuIndex - 1 + order.length) % order.length;
      window.SoundSynth.sfx('menu_move');
    }
    if (Phaser.Input.Keyboard.JustDown(this.keyMenuDown)) {
      this.menuIndex = (this.menuIndex + 1) % order.length;
      window.SoundSynth.sfx('menu_move');
    }
    if (Phaser.Input.Keyboard.JustDown(this.keyMenuSel)) {
      this.player.activeWeapon = order[this.menuIndex];
      window.SoundSynth.sfx('menu_select');
      this.hudDirty = true;
      this.drawPauseMenu();
    }
  };

  /* ------------------------------------------------------------------ */
  /* enemy rooms                                                         */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.defRoom = function (def) { return Math.floor(def.x / 384); };

  GameScene.prototype.updateRooms = function () {
    var room = Math.floor(this.player.x / 384);
    if (room === this.room) return;
    this.room = room;
    var self = this;
    // despawn out-of-room enemies
    Object.keys(this.activeEnemies).forEach(function (k) {
      var e = self.activeEnemies[k];
      var def = self.stage.spawns[k | 0];
      if (e && !e.dead && def && self.defRoom(def) !== room) e.destroy();
      delete self.activeEnemies[k];
    });
    // spawn in-room enemies that are still alive
    (this.stage.spawns || []).forEach(function (def, id) {
      if (self.defRoom(def) !== room) return;
      if (self.killedSpawns[id]) return;
      if (self.activeEnemies[id]) return;
      var e = window.spawnEnemy(self, def.t, def.x, def.y, def.opts);
      if (e) self.activeEnemies[id] = e;   // totem returns a seg array
    });
  };

  GameScene.prototype.sweepEnemies = function () {
    var self = this;
    Object.keys(this.activeEnemies).forEach(function (k) {
      var e = self.activeEnemies[k];
      if (Array.isArray(e)) {
        var alive = [];
        var anyDead = false;
        e.forEach(function (s) {
          if (s.dead || !s.active) { if (s.dead) anyDead = true; }
          else { alive.push(s); s.tick(self.time.now, 16); }
        });
        if (!alive.length) {
          if (anyDead) self.killedSpawns[k | 0] = true;
          delete self.activeEnemies[k];
        } else {
          self.activeEnemies[k] = alive;
        }
        return;
      }
      if (!e || e.dead || !e.active) {
        if (e && e.dead) self.killedSpawns[k | 0] = true;
        delete self.activeEnemies[k];
      } else {
        e.tick(self.time.now, 16);
      }
    });
  };

  /* ------------------------------------------------------------------ */
  /* hazards & gimmicks                                                  */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.updateGimmicks = function (time, delta) {
    var self = this;
    var dt = delta / 1000;
    var p = this.player;

    (this.stage.hazards || []).forEach(function (h) {
      if (h.type === 'geyser') {
        var period = h.period || 2000;
        var cyc = (time + (h.phase || 0)) % period;
        if (cyc < 300) {
          h._tel = true;
          if (Math.random() < 0.3) self.spawnSpark(h.x + (Math.random() - 0.5) * 8, h.y, 0xffb03e);
        } else if (cyc < 900 && h._tel) {
          h._tel = false;
          window.spawnProjectile(self, h.x, h.y - 8, {
            type: window.PROJ.ESHOCK, owner: 'enemy', dmg: 3, vx: 0, vy: -170
          });
        }
      } else if (h.type === 'icicle') {
        var ip = h.period || 2600;
        var ic = (time + (h.phase || 0)) % ip;
        if (ic < 60 && !h._dropped && Math.abs(p.x - h.x) < 56) {
          h._dropped = true;
          window.spawnProjectile(self, h.x, h.y, {
            type: window.PROJ.ESHOT, owner: 'enemy', dmg: 3, vx: 0, vy: 40, grav: 320, tint: 0x8ce8ff
          });
          window.SoundSynth.sfx('ice_break');
        }
        if (ic > 200) h._dropped = false;
      } else if (h.type === 'wind' || h.type === 'current') {
        var inside = p.x > h.x0 && p.x < h.x1 && p.y > h.y0 && p.y < h.y1;
        if (inside && !p.deadState) {
          p.body.x += (h.vx || 0) * dt;
          p.body.y += (h.vy || 0) * dt;
          if (Math.random() < 0.25) {
            var st = self.add.image(h.x0 + Math.random() * (h.x1 - h.x0),
              h.y0 + Math.random() * (h.y1 - h.y0), 'i_spark')
              .setTint(0xbfe8ff).setAlpha(0.5).setDepth(4).setScale(0.5, 1);
            self.tweens.add({
              targets: st, x: st.x + (h.vx || 60) * 0.4, alpha: 0, duration: 300,
              onComplete: function (t) { t.targets[0].destroy(); }
            });
          }
        }
      }
    });

    // yoku reveal
    this.yokuTiles.forEach(function (yt) {
      if (yt.revealed) return;
      if (Math.abs(p.x - yt.x) < 64 && Math.abs(p.y - yt.y) < 64) {
        yt.revealed = true;
        yt.tile.alpha = 1;
        yt.tile.setCollision(true, true, true, true);
        window.SoundSynth.sfx('yoku');
        self.spawnSpark(yt.x, yt.y, 0x8ce8ff);
      }
    });

    // conveyor carry
    var grounded = p.body.blocked.down || p.body.touching.down;
    if (grounded && this.gridIndexAt(p.x, p.y + 14) === 15 && !p.deadState) {
      p.body.x += 55 * dt;
    }

    // spikes / hazard field
    var foot = this.gridIndexAt(p.x, p.y + 10);
    var bodyT = this.gridIndexAt(p.x, p.y);
    var hazard = foot === 8 || bodyT === 8 ? 2 : (foot === 9 || bodyT === 9 ? 4 : 0);
    if (hazard && !p.deadState && time > (this.hazardAt || 0)) {
      this.hazardAt = time + 600;
      p.takeDamage(hazard, { x: p.x, y: p.y - 20 }, this);
    }

    // water: softened gravity below the waterline
    if (this.stage.water && p.y > this.stage.water && !p.deadState) {
      p.body.velocity.y -= 500 * dt;
      if (p.body.velocity.y < -140) p.body.velocity.y = -140;
      if (Math.random() < 0.05) this.spawnJet(p.x, p.y - 14);
    }
  };

  /* ------------------------------------------------------------------ */
  /* checkpoints & boss                                                  */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.updateCheckpoints = function () {
    var p = this.player;
    (this.stage.checkpoints || []).forEach(function (cp) {
      if (cp.taken) return;
      if (p.x > cp.x) {
        cp.taken = true;
        this.checkpoint = { x: cp.x, y: cp.y };
        window.SoundSynth.sfx('checkpoint');
        this.toast('CHECKPOINT', '#8cff6a');
      }
    }, this);
  };

  GameScene.prototype.startBossFight = function () {
    var self = this;
    var b = this.stage.boss;
    this.bossFight = true;
    window.SoundSynth.sfx('boss_warn');
    window.SoundSynth.music('boss');

    // shutter doors slam shut at the room edges
    this.doors = [];
    var y0 = Math.max(0, Math.floor((b.roomY0 || 0) * TILE));
    var y1 = Math.min(this.rows, Math.ceil((b.roomY1 || this.rows) * TILE / TILE));
    [b.roomX0, b.roomX1 - 1].forEach(function (col) {
      for (var r = y0; r < y1; r++) {
        var d = self.add.image(col * TILE + 8, r * TILE + 8, 'i_door').setDepth(8);
        self.doors.push(d);
      }
    });
    this.doors.forEach(function (d) {
      d.setY(d.y - 24);
      self.tweens.add({ targets: d, y: d.y + 24, duration: 220, ease: 'Bounce.easeOut' });
    });

    // camera locks to the room
    this.cameras.main.setBounds(b.roomX0 * TILE, 0, (b.roomX1 - b.roomX0) * TILE, this.worldHeightPx);

    // WARNING intro
    var warn = this.add.text(192, 96, 'WARNING', {
      fontFamily: 'monospace', fontSize: '22px', color: '#ff5a4e', fontStyle: 'bold'
    }).setOrigin(0.5).setScrollFactor(0).setDepth(130);
    var blinks = 0;
    var ev = this.time.addEvent({
      delay: 160, repeat: 9,
      callback: function () {
        warn.setAlpha(blinks % 2 ? 0.15 : 1);
        blinks++;
        if (blinks > 9) { warn.destroy(); ev.remove(); self.spawnBossNow(); }
      }
    });
  };

  GameScene.prototype.startMidbossFight = function () {
    var self = this;
    var mb = this.stage.midboss;
    this.midbossFight = true;
    window.SoundSynth.sfx('boss_warn');
    var warn = this.add.text(192, 96, 'WARNING', {
      fontFamily: 'monospace', fontSize: '22px', color: '#ff5a4e', fontStyle: 'bold'
    }).setOrigin(0.5).setScrollFactor(0).setDepth(130);
    var blinks = 0;
    var ev = this.time.addEvent({
      delay: 160, repeat: 7,
      callback: function () {
        warn.setAlpha(blinks % 2 ? 0.15 : 1);
        blinks++;
        if (blinks > 7) {
          warn.destroy();
          ev.remove();
          self.boss = window.spawnBoss(self, mb.id, mb.x, mb.y);
          if (self.boss) self.boss.isMidboss = true;
        }
      }
    });
  };

  GameScene.prototype.onMidbossDefeated = function () {
    this.midbossFight = false;
    this.midbossDone = true;
    this.save.data.goliathDown = true;
    this.save.save();
    window.SoundSynth.music('s' + this.stageId);
    this.toast('GOLIATH DOWN!', '#ffd23e');
  };

  GameScene.prototype.spawnBossNow = function () {
    var b = this.stage.boss;
    if (window.spawnBoss) {
      this.boss = window.spawnBoss(this, b.id, b.x, b.y);
    }
  };

  GameScene.prototype.onBossDefeated = function () {
    var self = this;
    this.bossFight = false;
    var b = this.stage.boss;
    var save = this.save;
    if (save.data.defeated.indexOf(b.id) < 0) save.data.defeated.push(b.id);

    // Robot Masters drop their weapon on first defeat (spec §6 rewards)
    var meta = (window.BOSS_META || {})[b.id];
    var gotWeapon = false;
    if (meta && meta.weapon && save.data.weapons.indexOf(meta.weapon) < 0) {
      save.data.weapons.push(meta.weapon);
      save.data.energy[meta.weapon] = window.MCG.Save.maxEnergy();
      gotWeapon = true;
    }
    if (b.id === 'omega') save.data.omegaDown = true;
    save.save();

    window.SoundSynth.music('victory');
    if (this.doors) {
      this.doors.forEach(function (d) {
        self.tweens.add({ targets: d, y: d.y - 40, alpha: 0, duration: 300, onComplete: function () { d.destroy(); } });
      });
      this.doors = null;
    }
    this.cameras.main.setBounds(0, 0, this.worldWidthPx, this.worldHeightPx);
    this.toast('BOSS DOWN!', '#ffd23e');

    if (b.id === 'omega') {
      this.time.delayedCall(2200, function () {
        window.MCG.game.scene.start('Victory', { mode: 'ending' });
      });
    } else if (gotWeapon) {
      this.time.delayedCall(1800, function () {
        window.MCG.game.scene.start('Victory', {
          mode: 'weapon', weapon: meta.weapon, boss: b.id, stage: self.stageId
        });
      });
    } else {
      this.time.delayedCall(1600, function () { window.SoundSynth.music('s' + self.stageId); });
    }
  };

  /* ------------------------------------------------------------------ */
  /* death & respawn                                                     */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.onPlayerDeath = function () {
    if (this.deathHandled) return;
    var save = this.save;
    if (save.data.lives > 0) {
      save.data.lives--;
      save.save();
      this.respawn();
    } else {
      this.deathHandled = true;
      this.cameras.main.fadeOut(900, 0, 0, 0);
      this.time.delayedCall(1100, function () {
        window.MCG.game.scene.start('Title');
      });
    }
  };

  GameScene.prototype.respawn = function () {
    var p = this.player;
    // died inside an arena: drop the boss and re-arm the trigger so the fight
    // can start again; unlock the camera until the player re-enters
    if (this.bossFight || this.midbossFight) {
      if (this.boss && !this.boss.dead) this.boss.destroy();
      this.boss = null;
      this.bossFight = false;
      this.midbossFight = false;
      this.bossIntroLock = false;
      this.cameras.main.setBounds(0, 0, this.worldWidthPx, this.worldHeightPx);
    }
    var cp = this.checkpoint;
    p.deadState = false;
    p.hp = this.save.maxHP();
    p.setVisible(true);
    p.body.enable = true;
    p.body.setVelocity(0, 0);
    p.setPosition(cp.x, cp.y);
    p.invulnUntil = this.time.now + 2000;
    p.setAlpha(1);
    this.hudDirty = true;
    var beam = this.add.image(cp.x, cp.y, 'i_beam').setDepth(30);
    this.tweens.add({ targets: beam, alpha: 0, duration: 400, onComplete: function () { beam.destroy(); } });
  };

  /* ------------------------------------------------------------------ */
  /* main update                                                         */
  /* ------------------------------------------------------------------ */

  GameScene.prototype.update = function (time, delta) {
    var p = this.player;

    if (Phaser.Input.Keyboard.JustDown(this.keyEsc) || Phaser.Input.Keyboard.JustDown(this.keyEnter)) {
      if (!this.paused && (p.deadState || this.bossIntroLock)) return;
      this.togglePause();
    }
    if (this.paused) {
      this.handlePauseInput();
      return;
    }

    this.updateBackground(time, delta);

    if (!p.deadState) {
      p.update(time, delta);
      this.updateRooms();
      this.updateCheckpoints();
      this.updateGimmicks(time, delta);

      // mid-boss trigger (Goliath in stage 9)
      var mb = this.stage.midboss;
      if (mb && !this.midbossDone && !this.midbossFight && p.x > mb.triggerX) {
        this.startMidbossFight();
      }
      // boss trigger
      var b = this.stage.boss;
      if (b && !this.bossFight && !this.save.data.defeated.some(function (d) { return d === b.id; }) &&
          p.x > b.triggerX) {
        this.startBossFight();
      }

      // bosses run their own state machine (intro -> idle -> attack); without
      // this tick they stay frozen in 'intro' and takeDamage stays immune
      if (this.boss && !this.boss.dead && this.boss.active) this.boss.tick(time, delta);

      // pit fall: the physics world bounds extend 64px below the map, so a
      // falling player would otherwise land on an invisible floor off-screen
      // and stay alive forever — below the map floor is an instant kill
      if (p.y > this.worldHeightPx + 24) p.die(this);
    }

    this.sweepEnemies();
    this.projectiles.getChildren().forEach(function (pr) { if (!pr.dead) pr.tick(time, delta, this); }, this);
    this.pickups.getChildren().forEach(function (pk) { if (!pk.dead) pk.tick(time, delta); }, this);

    // HUD refresh on change
    var energyNow = p.activeWeapon !== 'buster' ? (p.energy[p.activeWeapon] || 0) : 0;
    // mid-boss fights show the same bar, so they must dirty the HUD too
    var bossNow = this.boss && !this.boss.dead && (this.bossFight || this.midbossFight)
      ? Math.ceil(this.boss.hp) : -1;
    if (this.hudDirty || this._hpCache !== p.hp || this._enCache !== energyNow ||
        this._subCache !== this.save.data.subtank || this._bossCache !== bossNow) {
      this.refreshHUD();
      this._hpCache = p.hp; this._enCache = energyNow;
      this._subCache = this.save.data.subtank; this._bossCache = bossNow;
      this.hudDirty = false;
    }
  };

  window.GameScene = GameScene;
})();