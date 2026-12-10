/* MEGA-CORE 10 — VictoryScene.js
 * Two modes:
 *   'weapon' — the classic WEAPON GET screen after a Robot Master falls,
 *              showing off the acquired boss weapon.
 *   'ending' — final campaign stats + scrolling credits after Omega.
 */
(function () {
  'use strict';

  var UI = window.PAL.ui.colors;

  function col (hex) { return Phaser.Display.Color.HexStringToColor(hex).color; }

  var WEAPON_DESC = {
    magma:   'GROUND-HUGGING FIRE WAVE',
    ice:     'FREEZES FOES INTO PLATFORMS',
    thunder: 'FIRES FORWARD, UP AND DOWN',
    aero:    'BOOMERANG DISC COLLECTS ITEMS',
    terra:   'ARCLING BOULDER SHATTERS SHIELDS',
    bubble:  'ORBITING SHIELD ABSORBS FIRE',
    glitch:  'SCREEN-WIDE EMP BLAST',
    leaf:    'THREE SPREADING LEAF BLADES'
  };

  function VictoryScene () {
    Phaser.Scene.call(this, { key: 'Victory' });
  }
  VictoryScene.prototype = Object.create(Phaser.Scene.prototype);
  VictoryScene.prototype.constructor = VictoryScene;

  VictoryScene.prototype.create = function (data) {
    var scene = this;
    var save = window.MCG.Save;
    data = data || {};
    this.modeData = data;
    window.SoundSynth.music('victory');

    this.add.rectangle(192, 108, 384, 216, col(UI[15]));
    for (var i = 0; i < 30; i++) {
      this.add.rectangle(Math.floor(Math.random() * 384), Math.floor(Math.random() * 216),
        1, 1, col(Math.random() < 0.5 ? UI[8] : UI[4])).setAlpha(0.3 + Math.random() * 0.4);
    }

    var kb = this.input.keyboard;
    this.kEnter = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.kX = kb.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.kZ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
    this.done = false;

    if (data.mode === 'ending') this.buildEnding(save);
    else this.buildWeapon(save, data);

    this.add.text(192, 206, '[ENTER] ' + (data.mode === 'ending' ? 'SKIP CREDITS' : 'CONTINUE'), {
      fontFamily: 'monospace', fontSize: '8px', color: UI[6]
    }).setOrigin(0.5);
    this.tweens.add({
      targets: this.children.list[this.children.list.length - 1],
      alpha: 0.3, duration: 600, yoyo: true, repeat: -1
    });
  };

  VictoryScene.prototype.buildWeapon = function (save, data) {
    var scene = this;
    var BW = window.BOSS_WEAPONS;
    var w = BW[data.weapon];
    var meta = window.BOSS_META[data.boss] || {};
    if (!w) { this.scene.start('Select'); return; }

    this.time.delayedCall(250, function () { window.SoundSynth.sfx('weapon_get'); });

    var banner = this.add.text(192, 34, 'WEAPON GET!', {
      fontFamily: 'monospace', fontSize: '22px', fontStyle: 'bold', color: UI[8]
    }).setOrigin(0.5);
    this.tweens.add({
      targets: banner, scaleX: 1.08, scaleY: 1.08,
      duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
    });

    // rotating ring + big weapon icon showcase
    var ring = this.add.image(192, 100, 'i_ring').setScale(3).setAlpha(0.7);
    this.tweens.add({ targets: ring, angle: 360, duration: 4000, repeat: -1 });
    var icon = this.add.image(192, 100, w.icon).setScale(4);
    this.tweens.add({
      targets: icon, scaleX: 4.4, scaleY: 4.4,
      duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
    });

    this.add.text(192, 140, w.name, {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: UI[2]
    }).setOrigin(0.5);
    this.add.text(192, 154, (WEAPON_DESC[data.weapon] || '') + '  ·  COST ' + w.cost, {
      fontFamily: 'monospace', fontSize: '8px', color: UI[6]
    }).setOrigin(0.5);
    this.add.text(192, 170, 'ACQUIRED FROM ' + (meta.name || 'A ROBOT MASTER'), {
      fontFamily: 'monospace', fontSize: '8px', color: UI[4]
    }).setOrigin(0.5);
    this.add.text(192, 182, 'EQUIP IT FROM THE PAUSE MENU', {
      fontFamily: 'monospace', fontSize: '7px', color: UI[4]
    }).setOrigin(0.5).setAlpha(0.8);
  };

  VictoryScene.prototype.buildEnding = function (save) {
    var d = save.data;
    var lines = [
      'MEGA-CORE 10',
      'MISSION COMPLETE',
      '',
      'OMEGA OVERLORD DESTROYED',
      'THE CORE REACTOR GOES DARK',
      '',
      '— CAMPAIGN STATS —',
      'BOLTS BANKED    ' + d.bolts,
      'HEART TANKS     ' + d.hearts + '/8',
      'EXTRA LIVES     ' + d.lives,
      'WEAPONS         ' + d.weapons.length + '/8',
      'MASTERS DOWN    ' + d.defeated.length + '/8',
      '',
      '— CREDITS —',
      'ENGINE   PHASER 3.80.1',
      'AUDIO    WEB-AUDIO CHIPTUNE SYNTH',
      'ART      RIP SHEETS + PROC FALLBACK',
      'LEVELS   10 STAGES · 8 MASTERS · FORTRESS',
      '',
      'THANK YOU FOR PLAYING',
      '© 27B CORE SYSTEMS — ON-PREMISE DGX A100'
    ];
    var credits = this.add.text(192, 236, lines.join('\n'), {
      fontFamily: 'monospace', fontSize: '9px', color: UI[2],
      align: 'center', lineSpacing: 4
    }).setOrigin(0.5, 0);
    var travel = 236 + credits.height + 20;
    this.tweens.add({
      targets: credits, y: -travel + 236, duration: 16000, ease: 'Linear',
      onComplete: function () { if (!this.done) { this.done = true; this.scene.start('Title'); } },
      callbackScope: this
    });
    var title = this.add.text(192, 24, 'FINAL TRANSMISSION', {
      fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: UI[11]
    }).setOrigin(0.5);
    this.tweens.add({ targets: title, alpha: 0.5, duration: 800, yoyo: true, repeat: -1 });
  };

  VictoryScene.prototype.update = function () {
    if (this.done) return;
    var jd = Phaser.Input.Keyboard.JustDown;
    if (jd(this.kEnter) || jd(this.kX) || jd(this.kZ)) {
      this.done = true;
      window.SoundSynth.sfx('menu_select');
      this.scene.start('Select');
    }
  };

  window.VictoryScene = VictoryScene;
})();