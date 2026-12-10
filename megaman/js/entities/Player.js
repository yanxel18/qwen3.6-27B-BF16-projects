/* MEGA-CORE 10 — Player.js
 * Unit-X / Unit-Z / Unit-A: instant character switching, tight platforming
 * (coyote time, jump buffering, wall-slide/jump, dashes), 3-tier charge
 * shots, the crimson saber combo, 8-way vulcan + hover, and all 8 boss
 * weapons with an energy economy.
 */
(function () {
  'use strict';

  /* ---- tight-platforming constants (spec §3) ---- */
  var PHYS = {
    WALK: 115,
    DASH: 245, DASH_MS: 280,
    JUMP_V: -330, JUMP_CUT: 0.5,
    COYOTE: 90, BUFFER: 100,
    WALL_FALL: 55,
    WJ_VX: 175, WJ_VY: -315, WJ_LOCK: 160,
    IFRAME: 1000, STUN: 250,
    CHARGE_T1: 600, CHARGE_T2: 1400,
    BUSTER_MAX: 3, BUSTER_RATE: 180,
    VULCAN_RATE: 90,
    HOVER_MS: 1800,
    CLIMB_SPEED: 85
  };
  window.PLAYER_PHYS = PHYS;

  /* ---- boss weapon table (costs per spec §6) ---- */
  window.BOSS_WEAPONS = {
    magma:   { cost: 2, name: 'MAGMA WAVE',  icon: 'i_w_magma',   tint: 0xff6a1c },
    ice:     { cost: 2, name: 'ICE SLASHER', icon: 'i_w_ice',     tint: 0x8ce8ff },
    thunder: { cost: 2, name: 'THUNDER BEAM',icon: 'i_w_thunder', tint: 0xffd23e },
    aero:    { cost: 1, name: 'AERO CUTTER', icon: 'i_w_aero',    tint: 0x6ad8c2 },
    terra:   { cost: 3, name: 'TERRA CRUSHER',icon: 'i_w_terra',  tint: 0xc8a878 },
    bubble:  { cost: 3, name: 'BUBBLE SHIELD',icon: 'i_w_bubble', tint: 0x2ea8d8 },
    glitch:  { cost: 4, name: 'GLITCH PULSE',icon: 'i_w_glitch',  tint: 0xff5ad2 },
    leaf:    { cost: 1, name: 'RAZOR LEAF',  icon: 'i_w_leaf',    tint: 0x4ea82e }
  };

  function Player (scene, x, y) {
    Phaser.GameObjects.Sprite.call(this, scene, x, y, 'p_x');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(15);
    this.body.setSize(14, 22);
    this.body.setOffset(5, 2);
    this.scene2 = scene;

    var save = window.MCG.Save;
    this.char = (save.data && save.data.char) || 'x';
    this.facing = 1;

    this.hp = save.maxHP();
    this.invulnUntil = 0;
    this.stunUntil = 0;
    this.dashUntil = 0;
    this.dashDir = 1;
    this.wjLockUntil = 0;
    this.lastGroundAt = -9999;
    this.bufferedJumpAt = -9999;
    this.airJumpUsed = false;
    this.airDashUsed = false;
    this.hoverFuel = PHYS.HOVER_MS;
    this.hovering = false;
    this.climbing = false;
    this.charging = false;
    this.chargeStart = 0;
    this.nextFireAt = 0;
    this.comboStep = 0;
    this.comboUntil = 0;
    this.switching = false;
    this.deadState = false;
    this.activeWeapon = 'buster';
    this.shieldOn = false;
    this.shieldSprite = null;
    this.shieldHitAt = 0;
    this.regenAt = 0;
    this.animPhase = 0;
    this.lastGrounded = false;
    this.wasJumpHeld = false;

    // energy pools per owned weapon (persisted)
    this.energy = {};
    (save.data.weapons || []).forEach(function (w) {
      this.energy[w] = save.data.energy[w] !== undefined ? save.data.energy[w] : 28;
    }, this);

    this.bindInput();
    this.applyCharVisual();
  }

  Player.prototype = Object.create(Phaser.GameObjects.Sprite.prototype);
  Player.prototype.constructor = Player;

  /* ------------------------------------------------------------------ */

  Player.prototype.bindInput = function () {
    var kb = this.scene2.input.keyboard;
    this.keys = kb.addKeys({
      left: 'LEFT', right: 'RIGHT', up: 'UP', down: 'DOWN',
      a: 'A', d: 'D', w: 'W', s: 'S',
      jump: 'SPACE', jump2: 'Z',
      fire: 'X', fire2: 'J',
      dash: 'SHIFT', dash2: 'C',
      swap: 'Q', cycle: 'E',
      heal: 'V', heal2: 'F'
    });
    this.touch = { left: false, right: false, up: false, down: false, jump: false, fire: false, dash: false, swap: false };
    if ('ontouchstart' in window) this.buildTouchPad();
  };

  Player.prototype.buildTouchPad = function () {
    var self = this;
    var scene = this.scene2;
    var pads = [
      { k: 'left', x: 30, y: 186, w: 26, h: 26, label: '<' },
      { k: 'right', x: 62, y: 186, w: 26, h: 26, label: '>' },
      { k: 'up', x: 46, y: 160, w: 26, h: 24, label: '^' },
      { k: 'down', x: 46, y: 188, w: 26, h: 24, label: 'v' },
      { k: 'dash', x: 300, y: 160, w: 30, h: 24, label: 'DSH' },
      { k: 'swap', x: 336, y: 160, w: 30, h: 24, label: 'SWP' },
      { k: 'jump', x: 320, y: 186, w: 30, h: 26, label: 'JMP' },
      { k: 'fire', x: 352, y: 186, w: 30, h: 26, label: 'FIRE' }
    ];
    pads.forEach(function (p) {
      var r = scene.add.rectangle(p.x, p.y, p.w, p.h, 0x6fd8ff, 0.12)
        .setStrokeStyle(1, 0x6fd8ff, 0.5).setDepth(90).setInteractive();
      scene.add.text(p.x, p.y, p.label, {
        fontFamily: 'monospace', fontSize: '8px', color: '#6fd8ff'
      }).setOrigin(0.5).setDepth(91);
      r.on('pointerdown', function () { self.touch[p.k] = true; });
      r.on('pointerup', function () { self.touch[p.k] = false; });
      r.on('pointerout', function () { self.touch[p.k] = false; });
    });
  };

  Player.prototype.down = function (name) {
    var k = this.keys[name];
    return (k && k.isDown) || this.touch[name === 'jump' ? 'jump' : name] === true;
  };
  Player.prototype.pressed = function (name) {
    var k = this.keys[name];
    return k && Phaser.Input.Keyboard.JustDown(k);
  };

  Player.prototype.left = function () { return this.down('left') || this.down('a'); };
  Player.prototype.right = function () { return this.down('right') || this.down('d'); };
  Player.prototype.upHeld = function () { return this.down('up') || this.down('w'); };
  Player.prototype.downHeld = function () { return this.down('down') || this.down('s'); };
  Player.prototype.jumpHeld = function () { return this.down('jump') || this.down('jump2'); };
  Player.prototype.fireHeld = function () { return this.down('fire') || this.down('fire2'); };
  Player.prototype.jumpPress = function () {
    return this.pressed('jump') || this.pressed('jump2');
  };
  Player.prototype.firePress = function () { return this.pressed('fire') || this.pressed('fire2'); };
  Player.prototype.dashPress = function () { return this.pressed('dash') || this.pressed('dash2'); };

  /* ------------------------------------------------------------------ */

  Player.prototype.applyCharVisual = function () {
    this.setTexture('p_' + this.char);
    this.frameName = 'idle0';
    // keep the HUD char icon in sync; swaps used to leave it stale until the
    // next unrelated hudDirty refresh
    if (this.scene2) this.scene2.hudDirty = true;
  };

  Player.prototype.hasBoots = function () { return window.MCG.Save.data.armor.boots; };

  /* ------------------------------------------------------------------ */
  /* Main update                                                         */
  /* ------------------------------------------------------------------ */

  Player.prototype.update = function (time, delta) {
    if (this.deadState) return;
    var dt = delta / 1000;
    var grounded = this.body.blocked.down || this.body.touching.down;

    // gamepad polling (optional support)
    this.pollGamepad();

    if (this.switching) { this.updateSwitch(time); return; }

    if (grounded) {
      this.lastGroundAt = time;
      this.airJumpUsed = false;
      this.airDashUsed = false;
      this.hoverFuel = PHYS.HOVER_MS;
      this.climbing = false;
    }

    if (this.pressed('swap')) this.startSwitch(time);

    if (time < this.stunUntil) {
      // knockback stun: physics only
      this.playFrame('hurt');
      return;
    }

    /* ---- ladder / climbing ---- */
    var onLadder = this.scene2.ladderAt ? this.scene2.ladderAt(this.x, this.y + 8) : false;
    var onLadderUp = this.scene2.ladderAt ? this.scene2.ladderAt(this.x, this.y - 8) : false;
    if (!this.climbing && onLadder && (this.upHeld() || (this.downHeld() && !grounded))) {
      this.climbing = true;
      this.body.setAllowGravity(false);
    }
    if (this.climbing && (!onLadder && !onLadderUp)) {
      this.climbing = false;
      this.body.setAllowGravity(true);
    }
    if (this.climbing) {
      this.body.setVelocityX(0);
      var cy = 0;
      if (this.upHeld()) cy = -PHYS.CLIMB_SPEED;
      else if (this.downHeld()) cy = PHYS.CLIMB_SPEED;
      this.body.setVelocityY(cy);
      this.x = Math.round(this.x); // snap toward ladder center handled by scene
      this.animPhase += delta;
      this.setFrame((Math.floor(this.animPhase / 160) % 2) ? 'climb1' : 'climb0');
      this.setFlipX(this.facing < 0);
      this.handleWeaponInput(time);
      return;
    }

    /* ---- horizontal movement ---- */
    var dir = (this.right() ? 1 : 0) - (this.left() ? 1 : 0);
    if (dir !== 0) this.facing = dir;

    var dashing = time < this.dashUntil;
    var wjLock = time < this.wjLockUntil;

    if (dashing) {
      this.body.setVelocityX(PHYS.DASH * this.dashDir);
      this.maybeGhost(time);
    } else if (wjLock) {
      // keep wall-jump momentum, reduced steering
      this.body.setVelocityX(this.body.velocity.x * 0.98 + dir * 20);
    } else if (this.climbing) {
      // (handled above)
    } else {
      var target = dir * PHYS.WALK;
      this.body.setVelocityX(target);
    }

    /* ---- dash ---- */
    if (this.dashPress() && !dashing && time > this.dashUntil) {
      var canAirDash = (this.char === 'z' || this.char === 'a' || this.hasBoots());
      if (grounded || canAirDash) {
        if (!grounded && this.airDashUsed && this.char !== 'x') { /* allow once */ }
        this.startDash(time, dir !== 0 ? dir : this.facing);
      }
    }

    /* ---- jump ---- */
    if (this.jumpPress()) this.bufferedJumpAt = time + PHYS.BUFFER;

    var canGroundJump = grounded || time < this.lastGroundAt + PHYS.COYOTE;
    if (time < this.bufferedJumpAt) {
      if (canGroundJump && !this.climbing) {
        this.bufferedJumpAt = -9999;
        this.doJump(time, false);
      } else if (this.char === 'z' && !this.airJumpUsed && !grounded) {
        this.bufferedJumpAt = -9999;
        this.airJumpUsed = true;
        this.doJump(time, true);
      } else if (this.wallSlideDir() !== 0) {
        this.bufferedJumpAt = -9999;
        this.doWallJump(time);
      }
    }
    // variable jump height
    var jumpHeld = this.jumpHeld();
    if (this.wasJumpHeld && !jumpHeld && this.body.velocity.y < -160) {
      this.body.setVelocityY(this.body.velocity.y * PHYS.JUMP_CUT);
    }
    this.wasJumpHeld = jumpHeld;

    /* ---- wall slide ---- */
    var wsd = this.wallSlideDir();
    if (wsd !== 0 && !grounded && this.body.velocity.y > 0 && !dashing) {
      this.body.setVelocityY(Math.min(this.body.velocity.y, PHYS.WALL_FALL));
      if (Math.random() < 0.25) this.scene2.spawnDust(this.x + wsd * 7, this.y + 8);
      this.playFrame('wall');
      this.setFlipX(wsd > 0);
      this.handleWeaponInput(time);
      return;
    }

    /* ---- hover (Unit-A) ---- */
    this.hovering = false;
    if (this.char === 'a' && !grounded && jumpHeld && this.hoverFuel > 0 && this.body.velocity.y > -40) {
      this.hovering = true;
      this.hoverFuel -= delta;
      this.body.setVelocityY(this.body.velocity.y * 0.82 - 6);
      if (Math.random() < 0.5) this.scene2.spawnJet(this.x - this.facing * 4, this.y + 10);
      if (Math.random() < 0.12) window.SoundSynth.sfx('hover');
    }

    /* ---- attacks ---- */
    this.handleWeaponInput(time);

    /* ---- sub-tank ---- */
    if (this.pressed('heal') || this.pressed('heal2')) this.useSubTank();

    /* ---- helmet armor: regen energy while standing still ---- */
    if (window.MCG.Save.data.armor.helmet && grounded && dir === 0 &&
        this.activeWeapon !== 'buster' && time > this.regenAt) {
      this.regenAt = time + 400;
      this.energy[this.activeWeapon] = Math.min(28, (this.energy[this.activeWeapon] || 0) + 1);
    }

    /* ---- bubble shield upkeep ---- */
    this.updateShield(time);

    /* ---- animation ---- */
    this.animate(time, grounded, dashing);
  };

  Player.prototype.wallSlideDir = function () {
    if (this.body.blocked.left) return -1;
    if (this.body.blocked.right) return 1;
    return 0;
  };

  Player.prototype.doJump = function (time, isAir) {
    this.body.setVelocityY(PHYS.JUMP_V);
    this.climbing = false;
    this.body.setAllowGravity(true);
    window.SoundSynth.sfx('jump');
    if (isAir) this.scene2.spawnDust(this.x, this.y + 10);
  };

  Player.prototype.doWallJump = function (time) {
    var wsd = this.wallSlideDir();
    var away = -wsd || 1;
    this.body.setVelocityX(PHYS.WJ_VX * away);
    this.body.setVelocityY(PHYS.WJ_VY);
    this.wjLockUntil = time + PHYS.WJ_LOCK;
    this.facing = away;
    window.SoundSynth.sfx('jump');
    this.scene2.spawnDust(this.x + wsd * 7, this.y + 6);
  };

  Player.prototype.startDash = function (time, dir) {
    this.dashDir = dir || this.facing;
    this.dashUntil = time + PHYS.DASH_MS;
    if (!this.body.blocked.down) this.airDashUsed = true;
    window.SoundSynth.sfx('teleport');
    window.SoundSynth.sfx('slash');
  };

  Player.prototype.maybeGhost = function (time) {
    if (!this._lastGhost || time - this._lastGhost > 45) {
      this._lastGhost = time;
      var g = this.scene2.add.image(this.x, this.y, 'p_' + this.char)
        .setFrame(this.frameName).setFlipX(this.flipX).setDepth(14).setAlpha(0.45)
        .setTint(0x6fd8ff);
      this.scene2.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: function () { g.destroy(); } });
    }
  };

  /* ------------------------------------------------------------------ */
  /* Attacks                                                             */
  /* ------------------------------------------------------------------ */

  Player.prototype.handleWeaponInput = function (time) {
    var scene = this.scene2;

    // weapon quick-cycle
    if (this.pressed('cycle')) {
      var order = ['buster'].concat(scene.save.data.weapons || []);
      var idx = order.indexOf(this.activeWeapon);
      this.activeWeapon = order[(idx + 1) % order.length];
      this.shieldOn = false;
      window.SoundSynth.sfx('menu_select');
      scene.hudDirty = true;
    }

    if (this.activeWeapon === 'buster') this.handleBuster(time);
    else this.handleBossWeapon(time);
  };

  Player.prototype.handleBuster = function (time) {
    var scene = this.scene2;
    var rate = window.MCG.Save.data.upgrades.rapid ? PHYS.BUSTER_RATE * 0.65 : PHYS.BUSTER_RATE;

    if (this.char === 'z') {
      if (this.firePress()) this.slashAttack(time);
      return;
    }

    if (this.char === 'a') {
      // 8-way twin vulcan while held
      if (this.fireHeld() && time > this.nextFireAt) {
        this.nextFireAt = time + PHYS.VULCAN_RATE;
        var dx = 0, dy = 0;
        if (this.upHeld()) dy = -1;
        else if (this.downHeld() && !this.body.blocked.down) dy = 1;
        if (this.left()) dx = -1; else if (this.right()) dx = 1;
        if (dx === 0 && dy === 0) dx = this.facing;
        var len = Math.sqrt(dx * dx + dy * dy);
        window.spawnProjectile(scene, this.x + dx * 10, this.y + dy * 6, {
          type: window.PROJ.BUSTER, owner: 'player', dmg: 0.75,
          vx: (dx / len) * 300, vy: (dy / len) * 300, tint: 0x8cffc9
        });
        window.SoundSynth.sfx('vulcan');
        this.playPose('fire', 90);
      }
      return;
    }

    // Unit-X buster + charge
    if (this.firePress()) {
      this.charging = true;
      this.chargeStart = time;
    }
    if (this.charging) {
      var held = time - this.chargeStart;
      if (held >= PHYS.CHARGE_T1) this.playPose('charge', 60);
      if (!this.fireHeld()) {
        this.charging = false;
        var t2 = held >= PHYS.CHARGE_T2;
        var t1 = held >= PHYS.CHARGE_T1;
        if (t2 || t1) {
          var type = (t2 && window.MCG.Save.data.armor.buster) ? window.PROJ.SPIRAL
            : (t2 ? window.PROJ.CHARGE2 : window.PROJ.CHARGE1);
          var dmg = type === window.PROJ.SPIRAL ? 6 : (type === window.PROJ.CHARGE2 ? 4 : 2);
          window.spawnProjectile(scene, this.x + this.facing * 12, this.y - 1, {
            type: type, owner: 'player', dmg: dmg, vx: this.facing * 280
          });
          window.SoundSynth.sfx('charge_shot');
          scene.cameras.main.shake(60, 0.004);
        } else if (time > this.nextFireAt) {
          this.firePellet(time, rate);
        }
        this.charging = false;
      }
    } else if (this.fireHeld() && time > this.nextFireAt) {
      // auto-fire while holding with no charge intent yet
      this.firePellet(time, rate);
    }
  };

  Player.prototype.firePellet = function (time, rate) {
    var scene = this.scene2;
    var active = 0;
    scene.projectiles.children.each(function (p) {
      if (!p.dead && p.owner === 'player' &&
          (p.type === window.PROJ.BUSTER || p.type === window.PROJ.CHARGE1 ||
           p.type === window.PROJ.CHARGE2 || p.type === window.PROJ.SPIRAL)) active++;
    });
    if (active >= PHYS.BUSTER_MAX) return;
    this.nextFireAt = time + rate;
    window.spawnProjectile(scene, this.x + this.facing * 11, this.y - 1, {
      type: window.PROJ.BUSTER, owner: 'player', dmg: 1, vx: this.facing * 300
    });
    window.SoundSynth.sfx('shoot');
    scene.spawnMuzzle(this.x + this.facing * 12, this.y - 1, this.facing);
    this.playPose('fire', 90);
  };

  Player.prototype.slashAttack = function (time) {
    var scene = this.scene2;
    var airborne = !(this.body.blocked.down || this.body.touching.down);
    var dashing = time < this.dashUntil;
    if (time < this.comboUntil) this.comboStep = (this.comboStep + 1) % 3;
    else this.comboStep = 0;
    this.comboUntil = time + 500;

    var dmg = [2, 2, 4][this.comboStep];
    var slash = window.spawnProjectile(scene, this.x + this.facing * 12, this.y - (airborne ? 2 : 0), {
      type: window.PROJ.SLASH, owner: 'player', dmg: dmg, vx: this.facing * 10, dir: this.facing
    });
    slash.home = this; // follow the player for its short life
    window.SoundSynth.sfx('slash');
    this.playFrame(this.comboStep === 0 ? 'slash1' : (this.comboStep === 1 ? 'slash2' : 'slash3'));
    if (dashing || airborne) scene.cameras.main.shake(40, 0.003);
  };

  Player.prototype.handleBossWeapon = function (time) {
    if (!this.fireHeld() || time < this.nextFireAt) return;
    var scene = this.scene2;
    var id = this.activeWeapon;
    var def = window.BOSS_WEAPONS[id];
    var cost = window.MCG.Save.data.upgrades.saver ? Math.max(1, Math.ceil(def.cost / 2)) : def.cost;

    if (id === 'bubble') {
      if (!this.shieldOn) {
        if ((this.energy[id] || 0) < cost) return;
        this.energy[id] -= cost;
        this.shieldOn = true;
        this.nextFireAt = time + 300;
        window.SoundSynth.sfx('charge_tier');
        scene.hudDirty = true;
      }
      return;
    }
    if ((this.energy[id] || 0) < cost) {
      window.SoundSynth.sfx('clink');
      this.nextFireAt = time + 250;
      return;
    }
    this.energy[id] -= cost;
    this.nextFireAt = time + 320;
    scene.hudDirty = true;

    var fx = this.x + this.facing * 10, fy = this.y - 2;
    switch (id) {
      case 'magma':
        window.spawnProjectile(scene, fx, this.y + 8, {
          type: window.PROJ.MAGMA, owner: 'player', dmg: 3, vx: this.facing * 150
        });
        window.SoundSynth.sfx('charge_shot');
        break;
      case 'ice':
        window.spawnProjectile(scene, fx, fy, {
          type: window.PROJ.ICE, owner: 'player', dmg: 2, vx: this.facing * 260
        });
        window.SoundSynth.sfx('freeze');
        break;
      case 'thunder':
        window.spawnProjectile(scene, fx, fy, { type: window.PROJ.THUNDER, owner: 'player', dmg: 2, vx: this.facing * 300 });
        window.spawnProjectile(scene, this.x, this.y - 12, { type: window.PROJ.THUNDER, owner: 'player', dmg: 2, vx: 0, vy: -300 });
        window.spawnProjectile(scene, this.x, this.y + 12, { type: window.PROJ.THUNDER, owner: 'player', dmg: 2, vx: 0, vy: 300 });
        window.SoundSynth.sfx('laser');
        break;
      case 'aero':
        window.spawnProjectile(scene, fx, fy, {
          type: window.PROJ.AERO, owner: 'player', dmg: 2, vx: this.facing * 250, home: this
        });
        window.SoundSynth.sfx('slash');
        break;
      case 'terra':
        window.spawnProjectile(scene, fx, fy - 4, {
          type: window.PROJ.TERRA, owner: 'player', dmg: 6, vx: this.facing * 210, vy: -60
        });
        window.SoundSynth.sfx('charge_shot');
        break;
      case 'glitch':
        scene.empBlast(this.x, this.y, 4);
        window.SoundSynth.sfx('big_explode');
        scene.cameras.main.shake(180, 0.008);
        break;
      case 'leaf':
        [-70, 0, 70].forEach(function (vy) {
          window.spawnProjectile(scene, fx, fy, {
            type: window.PROJ.LEAF, owner: 'player', dmg: 2, vx: this.facing * 240, vy: vy
          });
        }, this);
        window.SoundSynth.sfx('slash');
        break;
    }
    this.playPose('fire', 110);
  };

  /* ---- bubble shield ---- */
  Player.prototype.updateShield = function (time) {
    var scene = this.scene2;
    if (!this.shieldOn) {
      if (this.shieldSprite) { this.shieldSprite.destroy(); this.shieldSprite = null; }
      return;
    }
    if (!this.shieldSprite) {
      this.shieldSprite = scene.add.image(this.x, this.y, 'i_w_bubble').setDepth(16).setAlpha(0.85);
    }
    var a = time / 220;
    this.shieldSprite.setPosition(this.x + Math.cos(a) * 16, this.y + Math.sin(a) * 16);
    // drain
    if (!this._shieldDrainAt || time > this._shieldDrainAt) {
      this._shieldDrainAt = time + 500;
      this.energy.bubble = (this.energy.bubble || 0) - 1;
      scene.hudDirty = true;
      if ((this.energy.bubble || 0) <= 0) { this.shieldOn = false; }
    }
  };

  Player.prototype.absorbShot = function (shot, time) {
    if (!this.shieldOn) return false;
    shot.despawn(this.scene2);
    this.scene2.spawnSpark(shot.x, shot.y, 0x2ea8d8);
    window.SoundSynth.sfx('clink');
    return true;
  };

  /* ------------------------------------------------------------------ */

  Player.prototype.useSubTank = function () {
    var save = window.MCG.Save;
    if (save.data.subtank >= 28 && this.hp < save.maxHP()) {
      save.data.subtank = 0;
      this.hp = save.maxHP();
      window.SoundSynth.sfx('subtank');
      this.scene2.hudDirty = true;
      this.scene2.flashHeal();
    } else {
      window.SoundSynth.sfx('menu_back');
    }
  };

  Player.prototype.heal = function (n) {
    var save = window.MCG.Save;
    var max = save.maxHP();
    var before = this.hp;
    this.hp = Math.min(max, this.hp + n);
    var overflow = (n - (this.hp - before));
    if (overflow > 0) {
      var cap = save.data.upgrades.subtank ? 56 : 28;
      save.data.subtank = Math.min(cap, save.data.subtank + overflow);
    }
    this.scene2.hudDirty = true;
  };

  Player.prototype.addSubTank = function (n) {
    var save = window.MCG.Save;
    var cap = save.data.upgrades.subtank ? 56 : 28;
    save.data.subtank = Math.min(cap, save.data.subtank + n);
    this.scene2.hudDirty = true;
  };

  /* ------------------------------------------------------------------ */

  Player.prototype.takeDamage = function (dmg, src, scene) {
    var time = scene.time.now;
    if (this.deadState || this.switching || time < this.invulnUntil) return 'immune';

    var mult = window.MCG.Save.data.armor.chest ? 0.5 : 1;
    this.hp -= dmg * mult;
    this.invulnUntil = time + PHYS.IFRAME;
    window.SoundSynth.sfx('hurt');
    scene.hudDirty = true;

    if (!window.MCG.Save.data.upgrades.shock) {
      var kdir = (src && src.x !== undefined && src.x < this.x) ? 1 : -1;
      this.body.setVelocityX(120 * kdir);
      this.body.setVelocityY(-140);
      this.stunUntil = time + PHYS.STUN;
    }

    if (this.hp <= 0) { this.die(scene); return 'hit'; }
    this.flash(time);
    return 'hit';
  };

  Player.prototype.flash = function (time) {
    var self = this;
    var end = this.invulnUntil;
    var ev = this.scene2.time.addEvent({
      delay: 60, repeat: Math.floor((end - time) / 60),
      callback: function () {
        if (self.deadState) { ev.remove(); return; }
        self.setAlpha(self.alpha > 0.5 ? 0.25 : 1);
        if (self.scene2.time.now > end) { self.setAlpha(1); ev.remove(); }
      }
    });
  };

  Player.prototype.die = function (scene) {
    if (this.deadState) return;
    this.deadState = true;
    this.hp = 0;
    window.SoundSynth.stopMusic();
    window.SoundSynth.sfx('gameover');
    scene.explodeAt(this.x, this.y, 20);
    this.setVisible(false);
    this.body.enable = false;
    scene.time.delayedCall(900, function () { scene.onPlayerDeath(); });
  };

  /* ---- character switching (teleport beam) ---- */
  Player.prototype.startSwitch = function (time) {
    var order = ['x', 'z', 'a'];
    var next = order[(order.indexOf(this.char) + 1) % 3];
    this.switching = true;
    this.switchTo = next;
    this.switchStart = time;
    this.setVisible(false);
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);
    var beam = this.scene2.add.image(this.x, this.y, 'i_beam').setDepth(30);
    this.switchBeam = beam;
    window.SoundSynth.sfx('switch_char');
  };

  Player.prototype.updateSwitch = function (time) {
    var el = time - this.switchStart;
    if (this.switchBeam) {
      this.switchBeam.setAlpha(el < 150 ? el / 150 : Math.max(0, 1 - (el - 150) / 150));
      this.switchBeam.setScale(1, Math.min(1, el / 120));
    }
    if (el >= 150 && this.char !== this.switchTo) {
      this.char = this.switchTo;
      window.MCG.Save.data.char = this.char;
      this.applyCharVisual();
      this.charging = false;
      this.climbing = false;
      this.body.setAllowGravity(true);
    }
    if (el >= 300) {
      this.switching = false;
      if (this.switchBeam) { this.switchBeam.destroy(); this.switchBeam = null; }
      this.setVisible(true);
      this.invulnUntil = Math.max(this.invulnUntil, time + 300);
    }
  };

  /* ------------------------------------------------------------------ */

  Player.prototype.playPose = function (frame, ms) {
    this._poseUntil = this.scene2.time.now + ms;
    this._poseFrame = frame;
  };

  Player.prototype.playFrame = function (frame) { this._forceFrame = frame; };

  Player.prototype.animate = function (time, grounded, dashing) {
    if (this._forceFrame) {
      this.setFrame(this._forceFrame);
      this._forceFrame = null;
      this.setFlipX(this.facing < 0);
      return;
    }
    if (this._poseFrame && time < this._poseUntil) {
      this.setFrame(this._poseFrame);
      this.setFlipX(this.facing < 0);
      return;
    }
    this._poseFrame = null;

    var frame;
    if (dashing) frame = 'dash';
    else if (!grounded) frame = this.body.velocity.y < 0 ? 'jump' : 'fall';
    else if (Math.abs(this.body.velocity.x) > 12) {
      this.animPhase += 16;
      frame = 'run' + (Math.floor(this.animPhase / 90) % 4);
    } else {
      var cyc = Math.floor(time / 480) % 2;
      var blink = (time % 3200) < 130;
      frame = blink ? 'blink' : (cyc ? 'idle1' : 'idle0');
    }
    this.setFrame(frame);
    this.setFlipX(this.facing < 0);
  };

  /* ---- optional gamepad ---- */
  Player.prototype.pollGamepad = function () {
    var gps = navigator.getGamepads ? navigator.getGamepads() : [];
    var gp = null;
    for (var i = 0; i < gps.length; i++) { if (gps[i] && gps[i].connected) { gp = gps[i]; break; } }
    this._gp = gp;
    if (!gp) return;
    var ax = gp.axes[0] || 0;
    this.touch.left = ax < -0.4;
    this.touch.right = ax > 0.4;
    var b = gp.buttons;
    this.touch.jump = !!(b[0] && b[0].pressed);
    this.touch.fire = !!(b[2] && b[2].pressed);
    this.touch.dash = !!(b[1] && b[1].pressed);
  };

  window.Player = Player;
})();