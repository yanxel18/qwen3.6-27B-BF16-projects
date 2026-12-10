/* MEGA-CORE 10 — Projectile.js
 * Buster pellets, charge shots, the Unit-Z saber, all 8 boss weapons and
 * every enemy fire type. One sprite class with per-type behaviour ticks;
 * the GameScene wires overlaps and calls tick()/hit().
 */
(function () {
  'use strict';

  var PROJ = {
    // player buster family
    BUSTER: 'buster', CHARGE1: 'charge1', CHARGE2: 'charge2', SPIRAL: 'spiral',
    SLASH: 'slash',
    // boss weapons
    MAGMA: 'magma', ICE: 'ice', THUNDER: 'thunder', AERO: 'aero',
    TERRA: 'terra', GLITCH: 'glitch', LEAF: 'leaf',
    // enemy fire
    ESHOT: 'eshot', EORB: 'eorb', ELASER: 'elaser', EBOMB: 'ebomb',
    EMISSILE: 'emissile', ESHOCK: 'eshock', ESPORE: 'espore'
  };

  /* type -> defaults. dmg/vx are overridden at spawn. */
  var DEFS = {
    buster:   { tex: 'i_pellet', w: 4, h: 4, speed: 300, life: 1100 },
    charge1:  { tex: 'i_muzzle', w: 8, h: 8, speed: 280, life: 1300, tint: 0x6fd8ff },
    charge2:  { tex: 'i_muzzle', w: 10, h: 10, speed: 270, life: 1500, tint: 0xff4fd8, pierce: true },
    spiral:   { tex: 'i_muzzle', w: 12, h: 12, speed: 250, life: 1600, tint: 0xffd23e, pierce: true },
    slash:    { w: 22, h: 20, life: 130, destroysEshots: true },
    magma:    { tex: 'i_wave', w: 10, h: 8, speed: 150, life: 1600, ground: true },
    ice:      { tex: 'i_w_ice', w: 10, h: 10, speed: 260, life: 900, freeze: true },
    thunder:  { tex: 'i_w_thunder', w: 10, h: 10, speed: 300, life: 800 },
    aero:     { tex: 'i_w_aero', w: 10, h: 10, speed: 250, life: 1100, boomerang: true, magnet: true },
    terra:    { tex: 'i_w_terra', w: 10, h: 8, speed: 210, life: 1700, grav: 520, shatter: true },
    leaf:     { tex: 'i_w_leaf', w: 8, h: 8, speed: 240, life: 900 },
    eshot:    { tex: 'i_pellet_e', w: 4, h: 4, speed: 140, life: 2600 },
    eorb:     { tex: 'i_pellet_e', w: 6, h: 6, speed: 120, life: 3200, tint: 0x22e6b8 },
    elaser:   { tex: 'i_pellet_e', w: 8, h: 3, speed: 260, life: 1500, tint: 0xffd23e },
    ebomb:    { tex: 'i_bomb', w: 6, h: 6, speed: 0, life: 4000, grav: 420, fuse: 1200, blast: 48 },
    emissile: { tex: 'i_missile', w: 8, h: 4, speed: 110, life: 2800, homing: true },
    eshock:   { tex: 'i_wave', w: 10, h: 10, speed: 180, life: 900, ground: true, tint: 0xffb03e },
    espore:   { tex: 'i_spark', w: 6, h: 6, speed: 40, life: 3000, tint: 0x8cff6a }
  };

  function Projectile (scene, x, y, opts) {
    var def = DEFS[opts.type] || DEFS.buster;
    Phaser.GameObjects.Sprite.call(this, scene, x, y, def.tex || 'i_pellet');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.type = opts.type;
    this.owner = opts.owner || 'player';
    this.dmg = opts.dmg !== undefined ? opts.dmg : 1;
    this.pierce = !!def.pierce || !!opts.pierce;
    this.hits = 0;
    this.maxHits = this.pierce ? 99 : 1;
    this.dead = false;
    this.age = 0;
    this.life = opts.life || def.life;
    this.grav = opts.grav !== undefined ? opts.grav : (def.grav || 0);
    this.ground = !!def.ground;
    this.freeze = !!def.freeze;
    this.shatter = !!def.shatter;
    this.boomerang = !!def.boomerang;
    this.magnet = !!def.magnet;
    this.homing = !!def.homing;
    this.fuse = def.fuse || 0;
    this.blast = def.blast || 0;
    this.destroysEshots = !!def.destroysEshots;
    this.homeTarget = opts.home || null;
    this.dir = opts.dir || (this.owner === 'player' ? 1 : -1);
    this.wobble = Math.random() * Math.PI * 2;

    this.body.setAllowGravity(false);
    this.body.setSize(def.w, def.h);
    this.body.setOffset((this.width - def.w) / 2, (this.height - def.h) / 2);
    this.setDepth(20);
    if (def.tint !== undefined) this.setTint(def.tint);
    if (opts.tint !== undefined) this.setTint(opts.tint);

    var vx = opts.vx !== undefined ? opts.vx : this.dir * def.speed;
    var vy = opts.vy !== undefined ? opts.vy : 0;
    this.body.setVelocity(vx, vy);
    this.spawnVx = vx;
    this.spawnVy = vy;

    if (this.ground) {
      // hug the floor: snap to the tile surface below the spawn point
      this.y = y;
    }
    if (this.boomerang) this.spin = 0;
  }

  Projectile.prototype = Object.create(Phaser.GameObjects.Sprite.prototype);
  Projectile.prototype.constructor = Projectile;

  Projectile.prototype.tick = function (time, delta, scene) {
    if (this.dead) return;
    var dt = delta / 1000;
    this.age += delta;
    if (this.age > this.life) { this.expire(scene); return; }

    if (this.grav) this.body.setVelocityY(this.body.velocity.y + this.grav * dt);

    if (this.homing && this.homeTarget && this.homeTarget.active) {
      var tx = this.homeTarget.x - this.x, ty = this.homeTarget.y - this.y;
      var d = Math.max(1, Math.sqrt(tx * tx + ty * ty));
      var sp = this.body.speed || DEFS[this.type].speed;
      sp = Math.min(sp + 90 * dt, 220);
      this.body.setVelocity((tx / d) * sp, (ty / d) * sp);
      this.setRotation(Math.atan2(ty, tx));
    }

    if (this.boomerang) {
      this.spin += dt * 18;
      this.setRotation(this.spin);
      // out-phase then return phase steered back at the launcher
      if (this.age > 380 && this.homeTarget && this.homeTarget.active) {
        var bx = this.homeTarget.x - this.x, by = this.homeTarget.y - this.y;
        var bd = Math.max(1, Math.sqrt(bx * bx + by * by));
        var cur = this.body.velocity;
        this.body.setVelocity(
          cur.x * 0.82 + (bx / bd) * DEFS.aero.speed * 0.22,
          cur.y * 0.82 + (by / bd) * DEFS.aero.speed * 0.22
        );
        if (bd < 14) { this.despawn(scene); return; }
      }
    }

    if (this.magnet) this.collectNearby(scene);

    if (this.fuse && this.age > this.fuse) {
      this.explode(scene);
      return;
    }

    // ground-huggers track the floor under them
    if (this.ground && scene.floorYAt) {
      var fy = scene.floorYAt(this.x, this.y);
      if (fy !== null) this.y = fy - this.body.height / 2;
    }

    if (this.type === PROJ.ESPORE) {
      this.wobble += dt * 4;
      this.body.setVelocityY(Math.sin(this.wobble) * 24);
    }
    if (this.type === PROJ.SLASH) {
      this.setAlpha(0.85 - (this.age / this.life) * 0.6);
    }
  };

  /* Aero Cutter picks up loose pickups on its flight path. */
  Projectile.prototype.collectNearby = function (scene) {
    if (!scene.pickups) return;
    var self = this;
    scene.pickups.children.each(function (p) {
      if (p.dead || !p.magnetizable) return;
      if (Phaser.Math.Distance.Between(self.x, self.y, p.x, p.y) < 26) {
        p.magnetize(self);
      }
    });
  };

  /* Apply this projectile against an enemy / boss / player target. */
  Projectile.prototype.hit = function (target, scene) {
    if (this.dead) return;
    if (this.hits >= this.maxHits) { this.despawn(scene); return; }
    this.hits++;

    var result = target.takeDamage(this.dmg, this, scene);
    if (result === 'immune') {
      // clink — nothing happened (helmet down, shield front, invincible)
      if (window.SoundSynth) window.SoundSynth.sfx('clink');
      scene.spawnSpark(this.x, this.y, 0xb9c6d8);
    } else if (this.freeze && target.freeze) {
      target.freeze(3000, scene);
    }
    if (this.shatter && target.breakShield) target.breakShield(scene);

    if (!this.pierce || this.hits >= this.maxHits) this.despawn(scene);
  };

  /* Terrain / wall impact. */
  Projectile.prototype.hitWorld = function (scene) {
    if (this.dead) return;
    if (this.boomerang) return;           // boomerangs phase through walls once? no—
    if (this.shatter || this.fuse) { this.explode(scene); return; }
    scene.spawnSpark(this.x, this.y, this.type.startsWith('e') ? 0xff5a4e : 0x6fd8ff);
    this.despawn(scene);
  };

  Projectile.prototype.explode = function (scene) {
    if (this.dead) return;
    scene.explodeAt(this.x, this.y, this.blast || 16);
    if (this.blast && scene.damageArea) {
      scene.damageArea(this.x, this.y, this.blast, this.dmg, this.owner, this);
    }
    this.despawn(scene);
  };

  Projectile.prototype.expire = function (scene) { this.despawn(scene); };

  Projectile.prototype.despawn = function (scene) {
    if (this.dead) return;
    this.dead = true;
    this.destroy();
  };

  /* ------------------------------------------------------------------ */
  /* Factory helpers used by Player / Boss / Enemy                       */
  /* ------------------------------------------------------------------ */

  window.Projectile = Projectile;
  window.PROJ = PROJ;

  window.spawnProjectile = function (scene, x, y, opts) {
    var p = new Projectile(scene, x, y, opts);
    scene.projectiles.add(p);
    return p;
  };
})();