/* MEGA-CORE 10 — Pickup.js
 * Enemy loot (health / weapon capsules, bolts, 1UP) plus placed specials
 * (Heart Tanks, Armor Capsules). Bolts auto-magnet; everything else is
 * collected on touch. Heart Tanks and Armor Capsules persist in the save.
 */
(function () {
  'use strict';

  var TEX = {
    hp_s: 'i_health_s', hp_l: 'i_health_l',
    wp_s: 'i_weapon_s', wp_l: 'i_weapon_l',
    bolt_b: 'i_bolt_b', bolt_s: 'i_bolt_s', bolt_g: 'i_bolt_g',
    life: 'i_1up', heart: 'i_heart'
  };

  var SPEC = {
    hp_s:   { w: 12, h: 10, magnet: false, sfx: 'pickup_hp' },
    hp_l:   { w: 14, h: 12, magnet: false, sfx: 'pickup_hp' },
    wp_s:   { w: 12, h: 10, magnet: false, sfx: 'pickup_energy' },
    wp_l:   { w: 14, h: 12, magnet: false, sfx: 'pickup_energy' },
    bolt_b: { w: 8,  h: 8,  magnet: true,  sfx: 'bolt' },
    bolt_s: { w: 8,  h: 8,  magnet: true,  sfx: 'bolt' },
    bolt_g: { w: 10, h: 10, magnet: true,  sfx: 'bolt' },
    life:   { w: 12, h: 12, magnet: false, sfx: 'one_up' },
    heart:  { w: 14, h: 14, magnet: false, sfx: 'heart_tank' },
    armor:  { w: 16, h: 16, magnet: false, sfx: 'armor_get' }
  };

  function Pickup (scene, x, y, kind, opts) {
    opts = opts || {};
    var spec = SPEC[kind] || SPEC.bolt_b;
    var tex = kind === 'armor' ? ('i_armor_' + (opts.part || 'boots')) : TEX[kind];
    Phaser.GameObjects.Sprite.call(this, scene, x, y, tex);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.kind = kind;
    this.part = opts.part || null;
    this.weaponId = opts.weaponId || null;
    this.key = opts.key || null;   // save-key for one-time specials
    this.dead = false;
    this.magnetizable = !!spec.magnet;
    this.magnetized = false;
    this.setDepth(11);
    this.body.setSize(spec.w, spec.h);
    this.body.setBounce(0.35, 0);
    this.body.setDragX(140);
    this.body.setVelocity((Math.random() - 0.5) * 90, -90 - Math.random() * 40);
    this.spawnAt = scene.time.now;

    if (kind === 'heart' || kind === 'armor' || kind === 'life') {
      // specials glow softly so they read as important
      this.glow = scene.add.image(x, y, 'i_spark').setDepth(10).setAlpha(0.25)
        .setTint(0xfff2b0).setScale(1.6);
      scene.tweens.add({
        targets: this.glow, alpha: 0.05, scale: 2.1, duration: 700,
        yoyo: true, repeat: -1
      });
    }
  }

  Pickup.prototype = Object.create(Phaser.GameObjects.Sprite.prototype);
  Pickup.prototype.constructor = Pickup;

  /* Aero Cutter (or any projectile) pulls this pickup toward the player. */
  Pickup.prototype.magnetize = function (proj) {
    if (this.magnetized || this.dead) return;
    this.magnetized = true;
  };

  Pickup.prototype.tick = function (time, delta) {
    if (this.dead) return;
    var scene = this.scene;
    var player = scene.player;

    if (this.glow && !this.dead) this.glow.setPosition(this.x, this.y);

    if (this.magnetized && player && !player.deadState) {
      var dx = player.x - this.x, dy = player.y - this.y;
      var d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      var sp = 260;
      this.body.setVelocity((dx / d) * sp, (dy / d) * sp);
    } else if (this.magnetizable && player && !player.deadState) {
      // bolts drift toward a nearby player on their own
      var bdx = player.x - this.x, bdy = player.y - this.y;
      var bd = Math.sqrt(bdx * bdx + bdy * bdy);
      if (bd < 42) this.body.setVelocity((bdx / bd) * 180, (bdy / bd) * 180);
    }

    // idle bob for placed specials
    if ((this.kind === 'heart' || this.kind === 'armor') && Math.abs(this.body.velocity.y) < 5) {
      this.body.setVelocityY(Math.sin(time / 300) * 8);
    }

    // despawn loot that fell into a pit
    if (this.y > scene.worldHeightPx + 48) this.collect(true);
  };

  /* true = silently remove (fell in a pit), false/undefined = collected */
  Pickup.prototype.collect = function (silent) {
    if (this.dead) return;
    this.dead = true;
    if (this.glow) { this.glow.destroy(); this.glow = null; }
    var scene = this.scene;
    if (!silent) scene.applyPickup(this.kind, this.part, this.weaponId, this.key);
    this.destroy();
  };

  /* ================================================================== */
  /* Loot table — spec roll rates, independent per category              */
  /* ================================================================== */

  window.rollLoot = function () {
    var drops = [];
    var r = Math.random();
    if (r < 0.08) drops.push({ kind: 'hp_l' });
    else if (r < 0.33) drops.push({ kind: 'hp_s' });      // 25% / 8%

    r = Math.random();
    if (r < 0.07) drops.push({ kind: 'wp_l' });
    else if (r < 0.27) drops.push({ kind: 'wp_s' });      // 20% / 7%

    r = Math.random();
    if (r < 0.03) drops.push({ kind: 'bolt_g' });
    else if (r < 0.15) drops.push({ kind: 'bolt_s' });
    else if (r < 0.45) drops.push({ kind: 'bolt_b' });    // 30% / 12% / 3%

    if (Math.random() < 0.02) drops.push({ kind: 'life' });
    return drops;
  };

  window.Pickup = Pickup;

  window.spawnPickup = function (scene, kind, x, y, opts) {
    var p = new Pickup(scene, x, y, kind, opts || {});
    scene.pickups.add(p);
    return p;
  };
})();