/* MEGA-CORE 10 — Enemy.js
 * EnemyBase (HP, contact damage, hit-flash, explosion burst, loot table,
 * freeze-to-platform) plus the stage enemy roster. Every enemy inherits the
 * base; AI lives in each subclass's tick().
 */
(function () {
  'use strict';

  /* ================================================================== */
  /* EnemyBase                                                           */
  /* ================================================================== */

  function EnemyBase (scene, x, y, opts) {
    opts = opts || {};
    Phaser.GameObjects.Sprite.call(this, scene, x, y, opts.tex || 'e_met', opts.frame || 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.hp = opts.hp !== undefined ? opts.hp : 2;
    this.maxHp = this.hp;
    this.contactDamage = opts.contact !== undefined ? opts.contact : 2;
    this.dead = false;
    this.frozenUntil = 0;
    this.released = false;
    this.totemGroup = null;
    this.setDepth(12);
    if (opts.w) this.body.setSize(opts.w, this.body.height);
    this.baseTexture = opts.tex || 'e_met';
    this.spawnX = x;
    this.spawnY = y;
  }

  EnemyBase.prototype = Object.create(Phaser.GameObjects.Sprite.prototype);
  EnemyBase.prototype.constructor = EnemyBase;

  EnemyBase.prototype.isFrozen = function (time) { return time < this.frozenUntil; };

  EnemyBase.prototype.freeze = function (ms, scene) {
    this.frozenUntil = scene.time.now + ms;
    this.setTint(0x8ce8ff);
    this.body.setAllowGravity(false);
    this.body.setVelocity(0, 0);
    window.SoundSynth.sfx('freeze');
    var f = scene.add.image(this.x, this.y, 'i_freeze').setDepth(13).setScale(
      this.body.width / 24, this.body.height / 24);
    this.freezeFx = f;
  };

  EnemyBase.prototype.updateFreeze = function (time) {
    if (this.freezeFx) {
      if (time < this.frozenUntil) {
        this.freezeFx.setPosition(this.x, this.y);
      } else {
        this.freezeFx.destroy();
        this.freezeFx = null;
        this.clearTint();
        if (!this.released && this.needsGravity) this.body.setAllowGravity(true);
        if (this.thawGravity) { this.body.setAllowGravity(true); this.thawGravity = false; }
      }
    }
  };

  /* Returns 'immune' | 'hit' | 'die' */
  EnemyBase.prototype.takeDamage = function (dmg, src, scene) {
    if (this.dead) return 'immune';
    var time = scene.time.now;

    if (this.immuneCheck && this.immuneCheck(src, scene) === true) return 'immune';

    this.hp -= dmg;
    if (scene.player) scene.player.addSubTank(1);   // overdrive gauge: +1 per hit
    this.hitFlash(scene);
    window.SoundSynth.sfx('enemy_hit');

    if (this.hp <= 0) { this.die(scene); return 'die'; }
    return 'hit';
  };

  EnemyBase.prototype.hitFlash = function (scene) {
    var self = this;
    this.setTintFill(0xffffff);
    scene.time.delayedCall(70, function () {
      if (self.dead) return;
      if (self.isFrozen(scene.time.now)) self.setTint(0x8ce8ff);
      else self.clearTint();
    });
  };

  EnemyBase.prototype.die = function (scene) {
    if (this.dead) return;
    this.dead = true;
    scene.explodeAt(this.x, this.y, 14);
    window.SoundSynth.sfx('explode');
    if (this.totemGroup) scene.releaseTotemAbove(this.totemGroup, this.segIndex);
    scene.spawnLoot(this.x, this.y);
    this.destroy();
  };

  EnemyBase.prototype.tick = function (time, delta) {
    if (this.dead) return;
    this.updateFreeze(time);
    if (this.isFrozen(time)) {
      this.body.setVelocity(0, 0);
      return;
    }
    if (this.tickAI) this.tickAI(time, delta);
  };

  /* ================================================================== */
  /* 1. Met-Guard — helmeted, pops to fire a 3-way spread                */
  /* ================================================================== */

  function MetGuard (scene, x, y) {
    EnemyBase.call(this, scene, x, y, { tex: 'e_met', hp: 2, contact: 2, w: 14 });
    this.helmetDown = true;
    this.nextPopAt = scene.time.now + 1200;
    this.setState('hidden');
  }
  MetGuard.prototype = Object.create(EnemyBase.prototype);
  MetGuard.prototype.constructor = MetGuard;

  MetGuard.prototype.setState = function (s) {
    this.state = s;
    this.setFrame(s === 'hidden' ? 'idle0' : (s === 'alert' ? 'alert' : 'attack'));
  };

  MetGuard.prototype.immuneCheck = function (src) {
    return this.helmetDown && src && src.type !== window.PROJ.TERRA;
  };

  MetGuard.prototype.tickAI = function (time) {
    var player = window.MCG.game.scene.getScene('Game').player;
    if (!player || player.deadState) return;
    var dist = Math.abs(player.x - this.x);
    var dy = Math.abs(player.y - this.y);
    if (dy > 40) return;

    if (this.state === 'hidden') {
      this.setFrame((Math.floor(time / 500) % 2) ? 'idle1' : 'idle0');
      if (dist < 140 && time > this.nextPopAt) {
        this.helmetDown = false;
        this.setState('alert');
        this.popUntil = time + 450;
        this.atkUntil = time + 450 + 500;
      }
    } else if (this.state === 'alert') {
      this.setFrame('alert');
      if (time > this.popUntil) this.setState('attack');
    } else if (this.state === 'attack') {
      this.setFrame('attack');
      if (!this.fired && time > this.popUntil + 200) {
        this.fired = true;
        var scene = this.scene;
        var dir = player.x > this.x ? 1 : -1;
        [-40, 0, 40].forEach(function (vy) {
          window.spawnProjectile(scene, this.x, this.y - 6, {
            type: window.PROJ.ESHOT, owner: 'enemy', dmg: 2,
            vx: dir * 140, vy: vy
          });
        }, this);
        window.SoundSynth.sfx('shoot');
      }
      if (time > this.atkUntil) {
        this.helmetDown = true;
        this.fired = false;
        this.nextPopAt = time + 2000;   // pops every 2.0s
        this.setState('hidden');
      }
    }
    this.body.setVelocityX(0);
  };

  /* ================================================================== */
  /* 2. Sniper Joe — shield, jump, 3 plasma shots                        */
  /* ================================================================== */

  function SniperJoe (scene, x, y) {
    EnemyBase.call(this, scene, x, y, { tex: 'e_joe', hp: 6, contact: 2, w: 14 });
    this.phase = 'block';
    this.phaseUntil = scene.time.now + 1500;
    this.shotsLeft = 0;
    this.nextShotAt = 0;
  }
  SniperJoe.prototype = Object.create(EnemyBase.prototype);
  SniperJoe.prototype.constructor = SniperJoe;

  SniperJoe.prototype.immuneCheck = function (src) {
    if (this.phase !== 'block') return false;
    var fromFront = (src.x - this.x) * this.facingDir() > 0;
    return fromFront && !(src && src.shatter);
  };

  SniperJoe.prototype.facingDir = function () {
    var player = window.MCG.game.scene.getScene('Game').player;
    return player && player.x < this.x ? -1 : 1;
  };

  SniperJoe.prototype.breakShield = function (scene) {
    this.phase = 'stagger';
    this.phaseUntil = scene.time.now + 900;
    scene.spawnSpark(this.x, this.y, 0xffd23e);
  };

  SniperJoe.prototype.tickAI = function (time) {
    var scene = this.scene;
    var player = window.MCG.game.scene.getScene('Game').player;
    if (!player || player.deadState) return;
    var dir = player.x < this.x ? -1 : 1;
    this.facing = dir > 0;

    if (time > this.phaseUntil) {
      if (this.phase === 'block') {
        if (Math.random() < 0.5) { this.phase = 'jump'; this.body.setVelocityY(-240); }
        else { this.phase = 'fire'; this.shotsLeft = 3; this.nextShotAt = time; }
        this.phaseUntil = time + 1200;
      } else if (this.phase === 'fire') {
        this.phase = 'block';
        this.phaseUntil = time + 1500;
      } else if (this.phase === 'stagger') {
        this.phase = 'block';
        this.phaseUntil = time + 800;
      } else { this.phase = 'block'; this.phaseUntil = time + 1000; }
    }

    if (this.phase === 'block') {
      this.setFrame('block');
      this.body.setVelocityX(0);
    } else if (this.phase === 'jump') {
      this.setFrame('jump');
      this.body.setVelocityX(dir * 60);
    } else if (this.phase === 'stagger') {
      this.setFrame('stagger');
      this.body.setVelocityX(0);
    } else if (this.phase === 'fire') {
      this.setFrame('fire');
      this.body.setVelocityX(0);
      if (this.shotsLeft > 0 && time > this.nextShotAt) {
        this.shotsLeft--;
        this.nextShotAt = time + 160;
        for (var i = 0; i < 3; i++) {
          window.spawnProjectile(scene, this.x + dir * 12, this.y - 2, {
            type: window.PROJ.ESHOT, owner: 'enemy', dmg: 2, vx: dir * 190, vy: (i - 1) * 12
          });
        }
        window.SoundSynth.sfx('shoot');
      }
    }
  };

  /* ================================================================== */
  /* 3. Batton — ceiling sleeper, sine swoop                             */
  /* ================================================================== */

  function Batton (scene, x, y) {
    EnemyBase.call(this, scene, x, y, { tex: 'e_batton', hp: 2, contact: 2, w: 12 });
    this.homeY = y;
    this.state = 'hang';
    this.body.setAllowGravity(false);   // hangs from the ceiling until it swoops
  }
  Batton.prototype = Object.create(EnemyBase.prototype);
  Batton.prototype.constructor = Batton;

  Batton.prototype.tickAI = function (time) {
    var scene = this.scene;
    var player = window.MCG.game.scene.getScene('Game').player;
    if (!player || player.deadState) { this.body.setVelocity(0, 0); return; }

    if (this.state === 'hang') {
      this.setFrame((Math.floor(time / 600) % 2) ? 'hang1' : 'hang0');
      this.body.setVelocity(0, 0);
      if (Math.abs(player.x - this.x) < 130 && Math.abs(player.y - this.y) < 120) {
        this.state = 'swoop';
        this.swoopT = 0;
        this.swoopDir = player.x > this.x ? 1 : -1;
      }
    } else if (this.state === 'swoop') {
      this.swoopT += 16;
      var t = this.swoopT / 1000;
      var vy = Math.sin(t * 7) * 90 + (player.y > this.y ? 30 : -10);
      this.body.setVelocity(this.swoopDir * 85, vy);
      this.setFrame((Math.floor(time / 80) % 2) ? 'swoop1' : 'swoop0');
      this.setFlipX(this.swoopDir < 0);
      if (t > 1.6 || this.y > this.homeY + 90) this.state = 'return';
    } else if (this.state === 'return') {
      // glide back up to the ceiling anchor
      this.body.setVelocityY(-70);
      this.setFrame('hang0');
      if (this.y <= this.homeY + 4) {
        this.y = this.homeY;
        this.body.setVelocity(0, 0);
        this.state = 'hang';
      }
    }
  };

  /* ================================================================== */
  /* 4. Bunby Heli — flies above player, drops timed bombs               */
  /* ================================================================== */

  function BunbyHeli (scene, x, y) {
    EnemyBase.call(this, scene, x, y, { tex: 'e_heli', hp: 3, contact: 2, w: 16 });
    this.nextBombAt = scene.time.now + 1600;
    this.dropUntil = 0;
  }
  BunbyHeli.prototype = Object.create(EnemyBase.prototype);
  BunbyHeli.prototype.constructor = BunbyHeli;

  BunbyHeli.prototype.tickAI = function (time) {
    var scene = this.scene;
    var player = window.MCG.game.scene.getScene('Game').player;
    this.setFrame((Math.floor(time / 90) % 2) ? 'rotor1' : 'rotor0');
    if (!player || player.deadState) { this.body.setVelocity(0, 0); return; }

    var targetY = player.y - 60;
    var targetX = player.x;
    this.body.setVelocityX(Phaser.Math.Clamp(targetX - this.x, -55, 55));
    this.body.setVelocityY(Phaser.Math.Clamp(targetY - this.y, -45, 45));

    if (time < this.dropUntil) {
      this.setFrame('drop');
    } else if (time > this.nextBombAt && Math.abs(targetX - this.x) < 50) {
      this.nextBombAt = time + 2200;
      this.dropUntil = time + 300;
      window.spawnProjectile(scene, this.x, this.y + 10, {
        type: window.PROJ.EBOMB, owner: 'enemy', dmg: 3, vx: this.body.velocity.x * 0.4
      });
      window.SoundSynth.sfx('bomb_drop');
    }
  };

  /* ================================================================== */
  /* 5. Cannon Hopper — high leaps, landing laser                        */
  /* ================================================================== */

  function CannonHopper (scene, x, y) {
    EnemyBase.call(this, scene, x, y, { tex: 'e_hopper', hp: 4, contact: 2, w: 16 });
    this.state = 'crouch';
    this.stateUntil = scene.time.now + 600;
  }
  CannonHopper.prototype = Object.create(EnemyBase.prototype);
  CannonHopper.prototype.constructor = CannonHopper;

  CannonHopper.prototype.tickAI = function (time) {
    var scene = this.scene;
    var player = window.MCG.game.scene.getScene('Game').player;
    var grounded = this.body.blocked.down || this.body.touching.down;

    if (this.state === 'crouch') {
      this.setFrame('crouch');
      this.body.setVelocityX(0);
      if (grounded && time > this.stateUntil && player && !player.deadState) {
        var dir = player.x > this.x ? 1 : -1;
        this.setFlipX(dir < 0);
        this.body.setVelocityY(-260);
        this.body.setVelocityX(dir * 120);
        this.state = 'air';
        this.stateUntil = time + 250;
      }
    } else if (this.state === 'air') {
      this.setFrame(this.body.velocity.y < 0 ? 'leap' : 'air');
      if (grounded && time > this.stateUntil) {
        this.state = 'land';
        this.stateUntil = time + 500;    // 0.5s pause, then laser
      }
    } else if (this.state === 'land') {
      this.setFrame('land');
      this.body.setVelocityX(0);
      if (time > this.stateUntil) {
        this.setFrame('fire');
        var dir2 = player && player.x > this.x ? 1 : -1;
        window.spawnProjectile(scene, this.x + dir2 * 12, this.y - 2, {
          type: window.PROJ.ELASER, owner: 'enemy', dmg: 2, vx: dir2 * 260
        });
        window.SoundSynth.sfx('laser');
        this.state = 'crouch';
        this.stateUntil = time + 700;
      }
    }
  };

  /* ================================================================== */
  /* 6. Gabyoall — invincible saw crawler (explosives/ice only)          */
  /* ================================================================== */

  function Gabyoall (scene, x, y, opts) {
    opts = opts || {};
    EnemyBase.call(this, scene, x, y, { tex: 'e_gabyoall', hp: 99, contact: 3, w: 22 });
    this.dir = opts.dir || 1;
    this.onCeiling = !!opts.ceiling;
    this.body.setAllowGravity(!this.onCeiling);
    if (this.onCeiling) this.body.setVelocityY(0);
  }
  Gabyoall.prototype = Object.create(EnemyBase.prototype);
  Gabyoall.prototype.constructor = Gabyoall;

  Gabyoall.prototype.immuneCheck = function (src) {
    var explosive = src && (src.type === window.PROJ.TERRA || src.type === window.PROJ.MAGMA ||
      src.type === window.PROJ.ICE);
    return !explosive;
  };

  /* spec: normal shots bounce off — explosives/ice destroy it outright */
  Gabyoall.prototype.takeDamage = function (dmg, src, scene) {
    if (this.dead) return 'immune';
    if (this.immuneCheck(src) === true) return 'immune';
    if (scene.player) scene.player.addSubTank(1);
    this.hp = 0;
    this.die(scene);
    return 'die';
  };

  Gabyoall.prototype.tickAI = function (time) {
    var player = window.MCG.game.scene.getScene('Game').player;
    var samePlane = player && Math.abs(player.y - this.y) < 24;
    var speed = samePlane ? 120 : 60;    // doubles on shared Y-plane
    this.body.setVelocityX(this.dir * speed);
    if (this.onCeiling) this.body.setVelocityY(0);
    this.setFlipX(this.dir < 0);
    this.setFrame('saw' + (Math.floor(time / 70) % 3));
    // turn at walls
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;
  };

  /* ================================================================== */
  /* 7. Shield Attacker — spiked bumper, charges, weak from behind/above */
  /* ================================================================== */

  function ShieldAttacker (scene, x, y) {
    EnemyBase.call(this, scene, x, y, { tex: 'e_shield', hp: 5, contact: 3, w: 24 });
    this.dir = 1;
    this.state = 'move';
    this.stateUntil = 0;
  }
  ShieldAttacker.prototype = Object.create(EnemyBase.prototype);
  ShieldAttacker.prototype.constructor = ShieldAttacker;

  ShieldAttacker.prototype.immuneCheck = function (src) {
    if (!src) return false;
    var fromBehind = (src.x - this.x) * this.dir < 0;
    var fromAbove = src.y < this.y - 10;
    return !(fromBehind || fromAbove);
  };

  ShieldAttacker.prototype.tickAI = function (time) {
    var grounded = this.body.blocked.down || this.body.touching.down;
    if (this.state === 'move') {
      this.setFrame((Math.floor(time / 120) % 2) ? 'move1' : 'move0');
      this.body.setVelocityX(this.dir * 90);
      this.setFlipX(this.dir < 0);
      // turn at ledges/walls
      var ahead = this.x + this.dir * 16;
      var groundAhead = this.scene.tileAtPixel(ahead, this.y + 14);
      if ((this.body.blocked.left && this.dir < 0) || (this.body.blocked.right && this.dir > 0) ||
          (grounded && !groundAhead)) {
        this.state = 'telegraph';
        this.stateUntil = time + 400;
      }
    } else if (this.state === 'telegraph') {
      this.setFrame('telegraph');
      this.body.setVelocityX(0);
      if (time > this.stateUntil) {
        this.dir *= -1;
        this.state = 'charge';
        this.stateUntil = time + 1400;
      }
    } else {
      this.setFrame('charge');
      this.body.setVelocityX(this.dir * 170);
      this.setFlipX(this.dir < 0);
      if (time > this.stateUntil) this.state = 'move';
    }
  };

  /* ================================================================== */
  /* 8. Wall Turret — aimed energy orbs every 1.8s                       */
  /* ================================================================== */

  function WallTurret (scene, x, y, opts) {
    opts = opts || {};
    EnemyBase.call(this, scene, x, y, { tex: 'e_turret', hp: 4, contact: 2, w: 16 });
    this.aim = 0;
    this.nextShotAt = scene.time.now + 1200;
    this.body.setAllowGravity(false);
    this.body.setVelocity(0, 0);
  }
  WallTurret.prototype = Object.create(EnemyBase.prototype);
  WallTurret.prototype.constructor = WallTurret;

  WallTurret.prototype.tickAI = function (time) {
    var scene = this.scene;
    var player = window.MCG.game.scene.getScene('Game').player;
    if (!player || player.deadState) return;
    var target = Math.atan2(player.y - this.y, player.x - this.x);
    // smooth tracking
    var diff = Phaser.Math.Angle.Wrap(target - this.aim);
    this.aim += diff * 0.06;
    this.setRotation(this.aim);
    this.setFrame(Math.abs(diff) > 0.2 ? 'track' : 'idle');

    if (time > this.nextShotAt && Math.abs(player.x - this.x) < 220) {
      this.nextShotAt = time + 1800;
      this.setFrame('charge');
      var self = this;
      scene.time.delayedCall(220, function () {
        if (self.dead) return;
        self.setFrame('fire');
        window.spawnProjectile(scene, self.x + Math.cos(self.aim) * 10, self.y + Math.sin(self.aim) * 10, {
          type: window.PROJ.EORB, owner: 'enemy', dmg: 2,
          vx: Math.cos(self.aim) * 120, vy: Math.sin(self.aim) * 120
        });
        window.SoundSynth.sfx('laser');
      });
    }
  };

  /* ================================================================== */
  /* 9. Totem Bot — 3 stacked segments, 2 HP each, staggered fire        */
  /* ================================================================== */

  function TotemSeg (scene, x, y, segIndex, group) {
    EnemyBase.call(this, scene, x, y, { tex: 'e_totem', hp: 2, contact: 2, w: 14 });
    this.segIndex = segIndex;
    this.totemGroup = group;
    this.nextShotAt = scene.time.now + 1400 + segIndex * 800;
    this.body.setAllowGravity(false);
  }
  TotemSeg.prototype = Object.create(EnemyBase.prototype);
  TotemSeg.prototype.constructor = TotemSeg;

  TotemSeg.prototype.tickAI = function (time) {
    var scene = this.scene;
    var player = window.MCG.game.scene.getScene('Game').player;
    this.setFrame('idle');
    if (!player || player.deadState) return;
    if (this.released) {
      // support destroyed — fall with gravity, stop firing
      this.body.setAllowGravity(true);
      this.thawGravity = false;
      return;
    }
    if (time > this.nextShotAt) {
      this.nextShotAt = time + 2400;
      this.setFrame('fire');
      var dir = player.x > this.x ? 1 : -1;
      window.spawnProjectile(scene, this.x + dir * 10, this.y - 2, {
        type: window.PROJ.ESHOT, owner: 'enemy', dmg: 2, vx: dir * 150
      });
      window.SoundSynth.sfx('shoot');
    } else if (Math.abs(player.x - this.x) < 150) {
      this.setFrame('alert');
    }
  };

  /* ================================================================== */

  var ENEMY_TYPES = {
    met: MetGuard,
    joe: SniperJoe,
    batton: Batton,
    heli: BunbyHeli,
    hopper: CannonHopper,
    gabyoall: Gabyoall,
    shield: ShieldAttacker,
    turret: WallTurret,
    totem: TotemSeg
  };

  window.EnemyBase = EnemyBase;
  window.ENEMY_TYPES = ENEMY_TYPES;
  window.ENEMY_CLASSES = {
    met: MetGuard, joe: SniperJoe, batton: Batton, heli: BunbyHeli,
    hopper: CannonHopper, gabyoall: Gabyoall, shield: ShieldAttacker,
    turret: WallTurret, totem: TotemSeg
  };

  window.spawnEnemy = function (scene, type, x, y, opts) {
    if (type === 'totem') {
      // build a 3-segment column; segments share a group for support logic
      var group = { segs: [] };
      var segs = [];
      for (var i = 0; i < 3; i++) {
        var seg = new TotemSeg(scene, x, y - i * 16, i, group);
        segs.push(seg);
        scene.enemies.add(seg);
      }
      group.segs = segs;
      return segs;
    }
    var Cls = ENEMY_TYPES[type];
    if (!Cls) { console.warn('unknown enemy type', type); return null; }
    var e = new Cls(scene, x, y, opts);
    scene.enemies.add(e);
    return e;
  };
})();