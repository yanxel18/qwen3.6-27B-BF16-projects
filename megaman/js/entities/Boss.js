/* MEGA-CORE 10 — Boss.js
 * BossBase: intro / idle / attack / stun / despawn state machine, weakness
 * multiplier (3x + stun), hit-flash, contact damage, HP handoff to the
 * GameScene boss bar. Boss definitions: the 8 Robot Masters, the Goliath
 * mid-boss, the Twin Guardians (shared HP pool) and the two-phase Omega
 * Overlord.
 */
(function () {
  'use strict';

  /* ================================================================== */
  /* BossBase                                                            */
  /* ================================================================== */

  function BossBase (scene, x, y, cfg) {
    Phaser.GameObjects.Sprite.call(this, scene, x, y, cfg.tex, 'idle');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.cfg = cfg;
    this.hp = cfg.hp;
    this.maxHp = cfg.hp;
    this.contactDamage = cfg.contact || 4;
    this.dead = false;
    this.state = 'intro';
    this.stateUntil = scene.time.now + 1100;
    this.nextAttackAt = scene.time.now + 1600;
    this.frozenUntil = 0;
    this.setDepth(14);
    this.body.setSize(30, 40);
    this.body.setOffset(9, 8);
    this.setPose('intro');

    // fight inside the boss room
    this.roomX0 = cfg.roomX0 !== undefined ? cfg.roomX0 * 16 : 0;
    this.roomX1 = cfg.roomX1 !== undefined ? cfg.roomX1 * 16 : scene.worldWidthPx;

    if (scene.terrain) scene.physics.add.collider(this, scene.terrain);
    if (scene.player) {
      scene.physics.add.overlap(scene.player, this, function (p, b) {
        if (b.dead || b.state === 'intro' || b.state === 'desp') return;
        p.takeDamage(b.contactDamage, b, scene);
      });
    }
  }

  BossBase.prototype = Object.create(Phaser.GameObjects.Sprite.prototype);
  BossBase.prototype.constructor = BossBase;

  BossBase.prototype.setPose = function (pose) {
    this.currentPose = pose;
    this.setFrame(pose);
  };

  BossBase.prototype.player = function () {
    var s = this.scene;
    return s && s.player;
  };

  BossBase.prototype.freeze = function () { /* bosses shrug off ice stun */ };
  BossBase.prototype.breakShield = function () { /* no shields up here */ };

  BossBase.prototype.isWeak = function (src) {
    if (!src || !this.cfg.weak) return false;
    return this.cfg.weak.indexOf(src.type) !== -1;
  };

  /* Returns 'immune' | 'hit' | 'die' */
  BossBase.prototype.takeDamage = function (dmg, src, scene) {
    if (this.dead) return 'immune';
    if (this.state === 'intro' || this.state === 'desp') return 'immune';
    if (this.vulnerable === false) {
      scene.spawnSpark(this.x, this.y, 0xb9c6d8);
      return 'immune';
    }

    var weak = this.isWeak(src);
    var applied = weak ? dmg * 3 : dmg;
    this.hp -= applied;
    scene.hudDirty = true;

    if (weak) {
      window.SoundSynth.sfx('weakness');
      scene.spawnSpark(this.x, this.y - 8, 0xffd23e);
      this.hitStop(scene);
      if (this.hp > 0) this.enterStun(scene, 700);
    } else {
      window.SoundSynth.sfx('enemy_hit');
    }

    this.setTintFill(0xffffff);
    var self = this;
    scene.time.delayedCall(70, function () { if (!self.dead) self.clearTint(); });

    if (this.hp <= 0) { this.beginDesp(scene); return 'die'; }
    return 'hit';
  };

  BossBase.prototype.hitStop = function (scene) {
    if (scene.hitstop) scene.hitstop(40);
  };

  BossBase.prototype.enterStun = function (scene, ms) {
    this.state = 'stun';
    this.stateUntil = scene.time.now + ms;
    this.setPose('stun');
    this.body.setVelocityX(0);
  };

  BossBase.prototype.beginDesp = function (scene) {
    var self = this;
    this.dead = true;
    this.state = 'desp';
    this.vulnerable = false;
    this.body.setVelocity(0, 0);
    this.setPose('desp');
    window.SoundSynth.stopMusic();
    var i = 0;
    scene.time.addEvent({
      delay: 130, repeat: 7,
      callback: function () {
        if (!self.active) return;
        scene.explodeAt(
          self.x + (Math.random() - 0.5) * 36,
          self.y + (Math.random() - 0.5) * 36, 18);
        i++;
        if (i >= 8) {
          self.destroy();
          if (self.isMidboss && scene.onMidbossDefeated) scene.onMidbossDefeated();
          else if (scene.onBossDefeated) scene.onBossDefeated();
        }
      }
    });
  };

  /* ---- shared attack primitives ---- */

  BossBase.prototype.facePlayer = function () {
    var p = this.player();
    if (p) this.setFlipX(p.x < this.x);
    return p && (p.x > this.x ? 1 : -1);
  };

  BossBase.prototype.hop = function (dir, vy, vx) {
    this.body.setVelocityY(vy || -260);
    this.body.setVelocityX(dir * (vx || 90));
  };

  BossBase.prototype.shoot = function (type, vx, vy, dmg, tint) {
    var o = { type: type, owner: 'enemy', dmg: dmg || 3, vx: vx, vy: vy || 0 };
    if (tint !== undefined) o.tint = tint;
    window.spawnProjectile(this.scene, this.x + (vx > 0 ? 14 : -14), this.y - 4, o);
  };

  BossBase.prototype.shootSpread = function (type, n, speed, dmg, tint) {
    var dir = this.facePlayer() || 1;
    for (var i = 0; i < n; i++) {
      var a = (i - (n - 1) / 2) * 0.28;
      window.spawnProjectile(this.scene, this.x + dir * 12, this.y - 4, {
        type: type, owner: 'enemy', dmg: dmg || 3,
        vx: Math.cos(a) * speed * dir, vy: Math.sin(a) * speed, tint: tint
      });
    }
    window.SoundSynth.sfx('shoot');
  };

  BossBase.prototype.aimShot = function (type, speed, dmg) {
    var p = this.player();
    if (!p) return;
    var dx = p.x - this.x, dy = p.y - this.y;
    var d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    window.spawnProjectile(this.scene, this.x, this.y - 4, {
      type: type, owner: 'enemy', dmg: dmg || 3,
      vx: (dx / d) * speed, vy: (dy / d) * speed
    });
    window.SoundSynth.sfx('shoot');
  };

  BossBase.prototype.shockwave = function (dir) {
    window.spawnProjectile(this.scene, this.x + dir * 14, this.y + 14, {
      type: window.PROJ.ESHOCK, owner: 'enemy', dmg: 3, vx: dir * 180, vy: 0
    });
  };

  BossBase.prototype.blink = function (scene) {
    var p = this.player();
    scene.spawnSpark(this.x, this.y, 0x7ef0ff);
    window.SoundSynth.sfx('teleport');
    if (p) {
      var side = Math.random() < 0.5 ? -1 : 1;
      var nx = Phaser.Math.Clamp(p.x + side * 70, this.roomX0 + 24, this.roomX1 - 24);
      this.setPosition(nx, p.y - 10);
    }
    scene.spawnSpark(this.x, this.y, 0x7ef0ff);
  };

  BossBase.prototype.tick = function (time, delta) {
    if (this.dead) return;
    var scene = this.scene;
    var p = this.player();

    if (this.state === 'intro') {
      this.body.setVelocityX(0);
      if (time > this.stateUntil) { this.state = 'idle'; this.setPose('idle'); }
      return;
    }
    if (this.state === 'stun') {
      this.body.setVelocityX(0);
      if (time > this.stateUntil) {
        this.state = 'idle';
        this.setPose('idle');
        this.nextAttackAt = time + 500;
      }
      return;
    }
    if (this.state === 'idle') {
      // subclasses that walk or hover drive their own velocity (noIdleMove)
      if (!this.noIdleMove) this.body.setVelocityX(0);
      if (!this.hover) this.setPose('idle');
      var phase = this.hp < this.maxHp * 0.5 ? 0.65 : 1;
      if (p && !p.deadState && time > this.nextAttackAt) {
        this.chooseAttack(scene, time, phase);
      }
      return;
    }
    if (this.state === 'attack') {
      if (this.attackTick) this.attackTick(this, time, delta, scene);
      if (time > this.attackUntil) {
        this.state = 'idle';
        this.setPose('idle');
        this.nextAttackAt = time + (this.cfg.every || 1300) * (this.hp < this.maxHp * 0.5 ? 0.65 : 1);
        if (this.attackEnd) this.attackEnd(this, scene);
      }
      return;
    }
  };

  BossBase.prototype.chooseAttack = function (scene, time, phase) {
    var list = this.cfg.attacks;
    var atk = list[Math.floor(Math.random() * list.length)];
    this.state = 'attack';
    this.attackUntil = time + atk.dur;
    this.attackData = {};
    this.attackTick = atk.attackTick || null;
    this.attackEnd = atk.attackEnd || null;
    if (atk.begin) atk.begin(this, scene, time);
  };

  /* ================================================================== */
  /* Robot Master attack packs                                           */
  /* ================================================================== */

  var PACKS = {};

  /* --- Flame Man: magma waves + flame burst --- */
  PACKS.magmaHop = {
    dur: 1400,
    begin: function (b, scene) {
      b.setPose('telegraph');
      scene.time.delayedCall(300, function () {
        if (b.dead) return;
        b.setPose('walk');
        var dir = b.facePlayer();
        b.hop(dir, -280, 120);
      });
    },
    attackTick: function (b, time, delta, scene) {
      var grounded = b.body.blocked.down || b.body.touching.down;
      if (grounded && b.attackData.hops < 3 && time > (b.attackData.next || 0)) {
        b.attackData.hops = (b.attackData.hops || 0) + 1;
        b.attackData.next = time + 420;
        b.shoot(window.PROJ.MAGMA, (b.facePlayer() || 1) * 150, 0, 3);
        window.SoundSynth.sfx('laser');
        b.hop(b.facePlayer(), -280, 120);
      }
    }
  };
  PACKS.flameBurst = {
    dur: 1200,
    begin: function (b, scene) {
      b.setPose('jump');
      b.body.setVelocityY(-330);
      b.attackData.fired = false;
    },
    attackTick: function (b, time, delta, scene) {
      if (!b.attackData.fired && b.body.velocity.y > -40) {
        b.attackData.fired = true;
        b.setPose('atk1');
        b.shootSpread(window.PROJ.ESHOT, 3, 170, 3, 0xff7a3e);
      }
    }
  };

  /* --- Frost Man: ice slide + icicle rain --- */
  PACKS.iceSlide = {
    dur: 1300,
    begin: function (b, scene) {
      b.setPose('telegraph');
      scene.time.delayedCall(320, function () {
        if (b.dead) return;
        var dir = b.facePlayer();
        b.setFlipX(dir < 0);
        b.setPose('walk');
        b.body.setVelocityX(dir * 230);
        b.body.setVelocityY(-60);
        b.attackData.sliding = true;
      });
    },
    attackTick: function (b, time, delta, scene) {
      if (b.attackData.sliding) {
        if (Math.random() < 0.3) scene.spawnSpark(b.x - b.facePlayer() * 10, b.y + 12, 0x8ce8ff);
        if (b.body.blocked.left || b.body.blocked.right) {
          b.attackData.sliding = false;
          b.body.setVelocityX(0);
        }
      }
    }
  };
  PACKS.icicleRain = {
    dur: 1400,
    begin: function (b, scene) {
      b.setPose('jump');
      b.body.setVelocityY(-300);
      b.attackData.drops = 0;
    },
    attackTick: function (b, time, delta, scene) {
      var p = b.player();
      if (b.attackData.drops < 3 && time > (b.attackData.next || 0)) {
        b.attackData.next = time + 240;
        b.attackData.drops++;
        var ox = p ? (p.x - 40 + b.attackData.drops * 40) : b.x;
        window.spawnProjectile(scene, ox, 8, {
          type: window.PROJ.ESHOT, owner: 'enemy', dmg: 3, vx: 0, vy: 60, grav: 260, tint: 0x8ce8ff
        });
        window.SoundSynth.sfx('ice_break');
      }
    }
  };

  /* --- Spark Man: blink + thunder arcs --- */
  PACKS.blinkBolt = {
    dur: 1100,
    begin: function (b, scene, time) {
      b.setPose('telegraph');
      scene.time.delayedCall(250, function () {
        if (b.dead) return;
        b.blink(scene);
        b.setPose('atk1');
        b.shootSpread(window.PROJ.ELASER, 3, 240, 3, 0xffd23e);
      });
    }
  };
  PACKS.thunderArc = {
    dur: 1300,
    begin: function (b, scene) {
      b.setPose('telegraph');
      b.body.setVelocityX(0);
    },
    attackTick: function (b, time, delta, scene) {
      var p = b.player();
      if (!p) return;
      if (time > (b.attackData.next || 0)) {
        b.attackData.next = time + 380;
        b.attackData.pillars = (b.attackData.pillars || 0) + 1;
        if (b.attackData.pillars > 3) return;
        var cx = p.x + (b.attackData.pillars - 2) * 52;
        var fy = scene.floorYAt(cx, p.y);
        if (fy !== null) {
          window.spawnProjectile(scene, cx, fy - 6, {
            type: window.PROJ.ESHOT, owner: 'enemy', dmg: 3, vx: 0, vy: -220, tint: 0xffd23e
          });
          scene.spawnSpark(cx, fy - 6, 0xffd23e);
          window.SoundSynth.sfx('laser');
        }
      }
    }
  };

  /* --- Tornado Man: cutter toss + wind jump --- */
  PACKS.tossCutter = {
    dur: 1000,
    begin: function (b, scene) {
      b.setPose('atk1');
      b.aimShot(window.PROJ.EORB, 200, 3);
      b.scene.time.delayedCall(260, function () {
        if (!b.dead) b.aimShot(window.PROJ.EORB, 230, 3);
      });
    }
  };
  PACKS.windJump = {
    dur: 1200,
    begin: function (b, scene) {
      b.setPose('jump');
      var dir = b.facePlayer();
      b.hop(dir, -340, 150);
    },
    attackTick: function (b, time, delta, scene) {
      var grounded = b.body.blocked.down || b.body.touching.down;
      if (grounded && !b.attackData.done) {
        b.attackData.done = true;
        b.shockwave(-1);
        b.shockwave(1);
        scene.shake(120, 0.004);
      }
    }
  };

  /* --- Stone Man: boulder lob + pound shockwave --- */
  PACKS.boulderToss = {
    dur: 1300,
    begin: function (b, scene) {
      b.setPose('atk1');
      var p = b.player();
      var dx = p ? p.x - b.x : 100;
      window.spawnProjectile(scene, b.x, b.y - 10, {
        type: window.PROJ.ESPORE, owner: 'enemy', dmg: 3,
        vx: Phaser.Math.Clamp(dx * 0.9, -220, 220), vy: -180, tint: 0xc8a878
      });
      window.SoundSynth.sfx('bomb_drop');
    }
  };
  PACKS.poundShock = {
    dur: 1400,
    begin: function (b, scene) {
      b.setPose('jump');
      b.body.setVelocityY(-320);
      b.attackData.slammed = false;
    },
    attackTick: function (b, time, delta, scene) {
      var grounded = b.body.blocked.down || b.body.touching.down;
      if (grounded && b.body.velocity.y >= 0 && !b.attackData.slammed) {
        b.attackData.slammed = true;
        b.setPose('atk2');
        b.shockwave(-1);
        b.shockwave(1);
        scene.shake(160, 0.006);
        window.SoundSynth.sfx('shockwave');
      }
    }
  };

  /* --- Tidal Man: bubble rise + water burst --- */
  PACKS.bubbleRise = {
    dur: 1500,
    begin: function (b, scene) {
      b.setPose('jump');
      b.body.setAllowGravity(false);
      b.body.setVelocityY(-90);
      b.attackData.phasing = true;
    },
    attackTick: function (b, time, delta, scene) {
      var p = b.player();
      if (p) {
        b.body.setVelocityY(Phaser.Math.Clamp((p.y - 40) - b.y, -80, 80));
        b.body.setVelocityX(Phaser.Math.Clamp((p.x - 60) - b.x, -70, 70));
      }
      if (time > (b.attackData.next || 0)) {
        b.attackData.next = time + 400;
        b.aimShot(window.PROJ.EORB, 140, 3);
      }
    },
    attackEnd: function (b, scene) { b.body.setAllowGravity(true); }
  };
  PACKS.waterBurst = {
    dur: 1100,
    begin: function (b, scene) {
      b.setPose('atk1');
      b.shootSpread(window.PROJ.EORB, 5, 160, 3, 0x2ea8d8);
    }
  };

  /* --- Data Man: teleport grid + laser fan --- */
  PACKS.teleportGrid = {
    dur: 1200,
    begin: function (b, scene) {
      b.setPose('telegraph');
      scene.time.delayedCall(240, function () {
        if (b.dead) return;
        b.blink(scene);
        b.setPose('atk1');
        for (var i = 0; i < 8; i++) {
          var a = (i / 8) * Math.PI * 2;
          window.spawnProjectile(scene, b.x, b.y, {
            type: window.PROJ.ELASER, owner: 'enemy', dmg: 2,
            vx: Math.cos(a) * 170, vy: Math.sin(a) * 170
          });
        }
        window.SoundSynth.sfx('laser');
      });
    }
  };
  PACKS.laserFan = {
    dur: 1300,
    begin: function (b, scene) { b.setPose('atk2'); },
    attackTick: function (b, time, delta, scene) {
      if (time > (b.attackData.next || 0)) {
        b.attackData.next = time + 180;
        b.attackData.shots = (b.attackData.shots || 0) + 1;
        if (b.attackData.shots > 5) return;
        b.aimShot(window.PROJ.ELASER, 260, 2);
      }
    }
  };

  /* --- Vine Man: leaf fan + thorn wall --- */
  PACKS.leafFan = {
    dur: 1100,
    begin: function (b, scene) {
      b.setPose('atk1');
      b.shootSpread(window.PROJ.ESHOT, 3, 200, 3, 0x4ea82e);
    }
  };
  PACKS.thornWall = {
    dur: 1300,
    begin: function (b, scene) { b.setPose('atk2'); },
    attackTick: function (b, time, delta, scene) {
      var p = b.player();
      if (!p) return;
      if (time > (b.attackData.next || 0)) {
        b.attackData.next = time + 500;
        b.attackData.walls = (b.attackData.walls || 0) + 1;
        if (b.attackData.walls > 2) return;
        var mx = (p.x + b.x) / 2 + b.attackData.walls * 30;
        var fy = scene.floorYAt(mx, p.y);
        if (fy !== null) {
          window.spawnProjectile(scene, mx, fy - 6, {
            type: window.PROJ.ESHOT, owner: 'enemy', dmg: 3, vx: 0, vy: -160, tint: 0x4ea82e
          });
        }
      }
    }
  };

  /* ================================================================== */
  /* Boss definitions                                                    */
  /* ================================================================== */

  var BOSS_DEFS = {
    flame:    { tex: 'b_flame',    hp: 28, weak: ['bubble'],               contact: 4, every: 1200, attacks: [PACKS.magmaHop, PACKS.flameBurst] },
    frost:    { tex: 'b_frost',    hp: 28, weak: ['magma'],                contact: 4, every: 1200, attacks: [PACKS.iceSlide, PACKS.icicleRain] },
    spark:    { tex: 'b_spark',    hp: 28, weak: ['terra'],                contact: 4, every: 1100, attacks: [PACKS.blinkBolt, PACKS.thunderArc] },
    tornado:  { tex: 'b_tornado',  hp: 28, weak: ['thunder'],              contact: 4, every: 1100, attacks: [PACKS.tossCutter, PACKS.windJump] },
    stone:    { tex: 'b_stone',    hp: 28, weak: ['aero'],                 contact: 4, every: 1300, attacks: [PACKS.boulderToss, PACKS.poundShock] },
    tidal:    { tex: 'b_tidal',    hp: 28, weak: ['leaf'],                 contact: 4, every: 1200, attacks: [PACKS.bubbleRise, PACKS.waterBurst] },
    data:     { tex: 'b_data',     hp: 28, weak: ['ice'],                  contact: 4, every: 1100, attacks: [PACKS.teleportGrid, PACKS.laserFan] },
    vine:     { tex: 'b_vine',     hp: 28, weak: ['glitch'],               contact: 4, every: 1200, attacks: [PACKS.leafFan, PACKS.thornWall] }
  };

  /* ================================================================== */
  /* Goliath Mech — mid-boss, cockpit only vulnerable after attacks      */
  /* ================================================================== */

  var GOLIATH_FRAMES = ['idle', 'walk0', 'walk1', 'punch', 'pound', 'missile'];

  function Goliath (scene, x, y, cfg) {
    BossBase.call(this, scene, x, y, cfg);
    this.noIdleMove = true;           // walks on its own, doesn't stand still
    this.setTexture('e_goliath');
    this.body.setSize(32, 34);
    this.body.setOffset(4, 6);
    this.vulnerable = false;          // cockpit closed
    this.openUntil = 0;
    // the mech sheet has no intro/telegraph/atk/desp poses — map to what it has
    this.setPose = function (pose) {
      var mapped = pose;
      if (pose === 'intro' || pose === 'idle') mapped = 'idle';
      else if (pose === 'walk' || pose === 'telegraph') mapped = 'walk0';
      else if (pose === 'jump') mapped = 'pound';
      else if (pose === 'atk1' || pose === 'atk2') mapped = 'punch';
      else if (pose === 'stun') mapped = 'idle';
      else if (pose === 'desp') mapped = 'idle';
      if (GOLIATH_FRAMES.indexOf(mapped) === -1) mapped = 'idle';
      this.currentPose = pose;
      this.setFrame(mapped);
    };
    this.setFrame('idle');
  }
  Goliath.prototype = Object.create(BossBase.prototype);
  Goliath.prototype.constructor = Goliath;

  Goliath.prototype.openCockpit = function (scene, ms) {
    this.vulnerable = true;
    this.openUntil = scene.time.now + ms;
  };

  Goliath.prototype.tick = function (time, delta) {
    if (this.dead) return;
    if (this.vulnerable && time > this.openUntil) {
      this.vulnerable = false;
      this.scene.spawnSpark(this.x, this.y - 10, 0xb9c6d8);
    }
    if (this.state === 'idle') {
      var p = this.player();
      if (p && !p.deadState) {
        var dir = p.x > this.x ? 1 : -1;
        this.setFlipX(dir < 0);
        this.body.setVelocityX(dir * 55);
        this.setFrame(Math.floor(time / 160) % 2 ? 'walk1' : 'walk0');
      }
    }
    BossBase.prototype.tick.call(this, time, delta);
  };

  var GOLIATH_PACKS = {};
  GOLIATH_PACKS.rocketPunch = {
    dur: 1200,
    begin: function (b, scene) {
      b.setPose('punch');
      b.setFlipX((b.player() && b.player().x < b.x));
      b.body.setVelocityX((b.player() && b.player().x > b.x ? 1 : -1) * 260);
    },
    attackTick: function (b, time, delta, scene) {
      if (b.body.blocked.left || b.body.blocked.right) {
        b.body.setVelocityX(0);
        scene.shake(120, 0.005);
      }
    },
    attackEnd: function (b, scene) { b.openCockpit(scene, 1400); }
  };
  GOLIATH_PACKS.groundPound = {
    dur: 1400,
    begin: function (b, scene) {
      b.setPose('pound');
      b.body.setVelocityY(-300);
    },
    attackTick: function (b, time, delta, scene) {
      var grounded = b.body.blocked.down || b.body.touching.down;
      if (grounded && b.body.velocity.y >= 0 && !b.attackData.done) {
        b.attackData.done = true;
        b.shockwave(-1);
        b.shockwave(1);
        scene.shake(180, 0.007);
        window.SoundSynth.sfx('shockwave');
      }
    },
    attackEnd: function (b, scene) { b.openCockpit(scene, 1600); }
  };
  GOLIATH_PACKS.missiles = {
    dur: 1100,
    begin: function (b, scene) {
      b.setPose('missile');
      b.body.setVelocityX(0);
      b.aimShot(window.PROJ.EMISSILE, 120, 3);
      scene.time.delayedCall(240, function () {
        if (!b.dead) b.aimShot(window.PROJ.EMISSILE, 120, 3);
      });
    },
    attackEnd: function (b, scene) { b.openCockpit(scene, 1200); }
  };

  /* ================================================================== */
  /* Twin Guardians — shared HP pool, two bodies                         */
  /* ================================================================== */

  function Guardian (scene, x, y, cfg) {
    BossBase.call(this, scene, x, y, cfg);
    this.twin = scene.add.sprite(x + 56, y, 'b_guardian', 'idle').setDepth(14);
    scene.physics.add.existing(this.twin);
    this.twin.body.setSize(30, 40);
    this.twin.body.setOffset(9, 8);
    if (scene.terrain) scene.physics.add.collider(this.twin, scene.terrain);
    this.twinHpShare = 0;
  }
  Guardian.prototype = Object.create(BossBase.prototype);
  Guardian.prototype.constructor = Guardian;

  Guardian.prototype.tick = function (time, delta) {
    if (this.dead) {
      if (this.twin && this.twin.active) this.twin.destroy();
      return;
    }
    // twin shadows the main body, mirrored
    if (this.twin && this.twin.active) {
      this.twin.setPosition(this.x + 56, this.y);
      this.twin.setFlipX(!this.flipX);
      this.twin.setFrame(this.currentPose || 'idle');
    }
    BossBase.prototype.tick.call(this, time, delta);
  };

  Guardian.prototype.beginDesp = function (scene) {
    var self = this;
    BossBase.prototype.beginDesp.call(this, scene);
    if (this.twin) {
      scene.time.delayedCall(600, function () {
        if (self.twin && self.twin.active) {
          scene.explodeAt(self.twin.x, self.twin.y, 20);
          self.twin.destroy();
        }
      });
    }
  };

  var GUARDIAN_PACKS = {};
  GUARDIAN_PACKS.spreadVolley = {
    dur: 1100,
    begin: function (b, scene) {
      b.setPose('atk1');
      b.shootSpread(window.PROJ.ESHOT, 3, 190, 3);
      var t = b.twin;
      if (t && t.active) {
        // the twin covers with its own volley from its own position
        for (var i = 0; i < 2; i++) {
          window.spawnProjectile(scene, t.x, t.y - 4, {
            type: window.PROJ.ELASER, owner: 'enemy', dmg: 3,
            vx: (i === 0 ? -1 : 1) * 200, vy: 0, tint: 0x8ce8ff
          });
        }
      }
    }
  };
  GUARDIAN_PACKS.pincerDash = {
    dur: 1300,
    begin: function (b, scene) {
      b.setPose('walk');
      var dir = b.facePlayer();
      b.body.setVelocityX(dir * 180);
      if (b.twin && b.twin.active) {
        b.twin.body.setVelocityX(-dir * 180);
      }
    },
    attackEnd: function (b, scene) {
      if (b.twin && b.twin.active) b.twin.body.setVelocityX(0);
    }
  };

  /* ================================================================== */
  /* Omega Overlord — phase 1 mech, phase 2 levitating core              */
  /* ================================================================== */

  function Omega (scene, x, y, cfg) {
    BossBase.call(this, scene, x, y, cfg);
    this.phase = 1;
    this.body.setSize(34, 42);
    this.body.setOffset(7, 6);
  }
  Omega.prototype = Object.create(BossBase.prototype);
  Omega.prototype.constructor = Omega;

  Omega.prototype.takeDamage = function (dmg, src, scene) {
    if (this.dead) return 'immune';
    if (this.state === 'intro' || this.state === 'desp') return 'immune';

    // phase 2: only glitch pulses and the Z saber bite the core
    if (this.phase === 2 && src) {
      var ok = src.type === window.PROJ.GLITCH || src.type === window.PROJ.SLASH;
      if (!ok) {
        scene.spawnSpark(this.x, this.y, 0xb9c6d8);
        return 'immune';
      }
    }
    // phase 1: charged buster shots count as weak hits alongside terra
    var effSrc = src;
    if (this.phase === 1 && src &&
        (src.type === window.PROJ.CHARGE2 || src.type === window.PROJ.SPIRAL)) {
      effSrc = { type: window.PROJ.TERRA, x: src.x, y: src.y };
    }

    var weak = this.isWeak(effSrc);
    this.hp -= weak ? dmg * 3 : dmg;
    scene.hudDirty = true;
    if (weak) {
      window.SoundSynth.sfx('weakness');
      scene.spawnSpark(this.x, this.y - 8, 0xffd23e);
      this.hitStop(scene);
    } else {
      window.SoundSynth.sfx('enemy_hit');
    }
    this.setTintFill(0xffffff);
    var self = this;
    scene.time.delayedCall(70, function () { if (!self.dead) self.clearTint(); });

    if (this.hp <= 0) {
      if (this.phase === 1) { this.enterPhase2(scene); return 'hit'; }
      this.beginDesp(scene);
      return 'die';
    }
    if (weak) this.enterStun(scene, 700);
    return 'hit';
  };

  Omega.prototype.enterPhase2 = function (scene) {
    this.phase = 2;
    this.hp = 56;
    this.maxHp = 56;
    this.cfg.weak = ['glitch', 'slash'];
    this.cfg.attacks = [OMEGA_PACKS2.spikeRing, OMEGA_PACKS2.sweep];
    this.state = 'idle';
    this.attackData = null;
    this.attackTick = null;
    this.attackEnd = null;
    this.hover = true;
    this.body.setAllowGravity(false);
    this.body.setVelocity(0, 0);
    this.vulnerable = true;
    scene.shake(240, 0.008);
    scene.explodeAt(this.x, this.y, 26);
    scene.toast('CORE EXPOSED', '#ff5ad2');
    window.SoundSynth.music('boss');
  };

  Omega.prototype.tick = function (time, delta) {
    if (this.dead) return;
    if (this.phase === 2 && this.state !== 'desp') {
      // levitate: sine hover around a point above the floor
      var p = this.player();
      var baseY = (p ? p.y : this.y) - 70;
      if (this.state === 'idle' || this.state === 'attack') {
        this.body.setVelocityY(Math.sin(time / 420) * 40 + Phaser.Math.Clamp((baseY - this.y) * 2, -60, 60));
        this.body.setVelocityX(Phaser.Math.Clamp(((p ? p.x : this.x) - this.x) * 0.8, -60, 60));
      }
    }
    BossBase.prototype.tick.call(this, time, delta);
  };

  var OMEGA_PACKS1 = {};
  OMEGA_PACKS1.slam = {
    dur: 1400,
    begin: function (b, scene) {
      b.setPose('jump');
      b.body.setVelocityY(-340);
      b.body.setVelocityX((b.facePlayer() || 1) * 120);
    },
    attackTick: function (b, time, delta, scene) {
      var grounded = b.body.blocked.down || b.body.touching.down;
      if (grounded && b.body.velocity.y >= 0 && !b.attackData.done) {
        b.attackData.done = true;
        b.shockwave(-1);
        b.shockwave(1);
        scene.shake(180, 0.007);
        window.SoundSynth.sfx('shockwave');
      }
    }
  };
  OMEGA_PACKS1.fan = {
    dur: 1100,
    begin: function (b, scene) {
      b.setPose('atk1');
      b.shootSpread(window.PROJ.EORB, 5, 180, 3, 0xff5ad2);
    }
  };
  OMEGA_PACKS1.blinkVolley = {
    dur: 1200,
    begin: function (b, scene) {
      b.setPose('telegraph');
      scene.time.delayedCall(240, function () {
        if (b.dead) return;
        b.blink(scene);
        b.setPose('atk2');
        b.shootSpread(window.PROJ.ELASER, 4, 240, 3, 0xffd23e);
      });
    }
  };

  var OMEGA_PACKS2 = {};
  OMEGA_PACKS2.spikeRing = {
    dur: 1300,
    begin: function (b, scene) {
      b.setPose('atk1');
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * Math.PI * 2 + 0.4;
        window.spawnProjectile(scene, b.x, b.y, {
          type: window.PROJ.EORB, owner: 'enemy', dmg: 3,
          vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, tint: 0xff5ad2
        });
      }
      window.SoundSynth.sfx('laser');
    }
  };
  OMEGA_PACKS2.sweep = {
    dur: 1500,
    begin: function (b, scene) { b.setPose('atk2'); },
    attackTick: function (b, time, delta, scene) {
      if (time > (b.attackData.next || 0)) {
        b.attackData.next = time + 220;
        b.attackData.shots = (b.attackData.shots || 0) + 1;
        if (b.attackData.shots > 6) return;
        b.aimShot(window.PROJ.ELASER, 250, 3);
      }
    }
  };

  /* ================================================================== */

  window.spawnBoss = function (scene, id, x, y) {
    var cfg = {};
    var boss = null;
    var stage = scene.stage || {};
    var room = stage.boss || {};
    cfg.roomX0 = room.roomX0;
    cfg.roomX1 = room.roomX1;

    if (id === 'goliath') {
      cfg = Object.assign({}, BOSS_DEFS.stone, {
        tex: 'e_goliath', hp: 40, weak: ['terra'], contact: 4, every: 1000,
        attacks: [GOLIATH_PACKS.rocketPunch, GOLIATH_PACKS.groundPound, GOLIATH_PACKS.missiles]
      });
      boss = new Goliath(scene, x, y, cfg);
    } else if (id === 'guardian') {
      cfg = Object.assign({}, BOSS_DEFS.data, {
        tex: 'b_guardian', hp: 56, weak: ['thunder', 'magma'], contact: 4, every: 1000,
        attacks: [GUARDIAN_PACKS.spreadVolley, GUARDIAN_PACKS.pincerDash]
      });
      boss = new Guardian(scene, x, y, cfg);
    } else if (id === 'omega') {
      cfg = {
        tex: 'b_omega', hp: 48, weak: ['terra'], contact: 5, every: 1000,
        attacks: [OMEGA_PACKS1.slam, OMEGA_PACKS1.fan, OMEGA_PACKS1.blinkVolley],
        roomX0: cfg.roomX0, roomX1: cfg.roomX1
      };
      boss = new Omega(scene, x, y, cfg);
    } else {
      var def = BOSS_DEFS[id];
      if (!def) { console.warn('unknown boss', id); return null; }
      cfg = Object.assign({}, def, { roomX0: cfg.roomX0, roomX1: cfg.roomX1 });
      boss = new BossBase(scene, x, y, cfg);
    }
    scene.bosses.add(boss);
    return boss;
  };

  window.BOSS_DEFS = BOSS_DEFS;
  window.BossBase = BossBase;

  /* Shared boss metadata: Select bios, Shop flavor and reward grants all
   * read from here. `weapon` is the boss-weapon id granted on first defeat. */
  window.BOSS_META = {
    flame:    { name: 'FLAME MAN',       stage: 1,  weapon: 'magma',
      bio: 'Magma-core temper guardian. Summons fire pillars and rains meteors.' },
    frost:    { name: 'FROST MAN',       stage: 2,  weapon: 'ice',
      bio: 'Glacier warden. Slides across black ice and drops ceiling icicles.' },
    spark:    { name: 'SPARK MAN',       stage: 3,  weapon: 'thunder',
      bio: 'Dynamo core. Tesla-cages prey before firing twin electric bolts.' },
    tornado:  { name: 'TORNADO MAN',     stage: 4,  weapon: 'aero',
      bio: 'Sky warden. Pulls prey into updrafts, then dive-kicks them down.' },
    stone:    { name: 'STONE MAN',       stage: 5,  weapon: 'terra',
      bio: 'Quarry colossus. Earthquake stuns and boulder scatter.' },
    tidal:    { name: 'TIDAL MAN',       stage: 6,  weapon: 'bubble',
      bio: 'Dam spirit. Bubble traps and pressurized tidal waves.' },
    data:     { name: 'DATA MAN',        stage: 7,  weapon: 'glitch',
      bio: 'Grid phantom. Hologram decoys and pixel laser sweeps.' },
    vine:     { name: 'VINE MAN',        stage: 8,  weapon: 'leaf',
      bio: 'Canopy beast. Vine swings, spore clouds, root spikes.' },
    goliath:  { name: 'GOLIATH MECH',    stage: 9,  weapon: null,
      bio: 'Fortress mid-boss. Cockpit opens only between attacks.' },
    guardian: { name: 'TWIN GUARDIANS',  stage: 9,  weapon: null,
      bio: 'Two synced elite mechs sharing one 56 HP bar.' },
    omega:    { name: 'OMEGA OVERLORD',  stage: 10, weapon: null,
      bio: 'Final overlord. Armored walker, then levitating core.' }
  };
})();