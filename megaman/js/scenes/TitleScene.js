/* MEGA-CORE 10 — TitleScene.js
 * Animated title screen: pulsing logo, idle-animating unit lineup,
 * NEW GAME / CONTINUE menu (Continue stays locked without a save).
 */
(function () {
  'use strict';

  var UI = window.PAL.ui.colors;

  function TitleScene () {
    Phaser.Scene.call(this, { key: 'Title' });
  }
  TitleScene.prototype = Object.create(Phaser.Scene.prototype);
  TitleScene.prototype.constructor = TitleScene;

  TitleScene.prototype.create = function () {
    var scene = this;
    var save = window.MCG.Save;
    window.SoundSynth.music('title');

    this.add.rectangle(192, 108, 384, 216, Phaser.Display.Color.HexStringToColor(UI[15]).color);

    // sparse starfield + slow scan sweep (background dressing only)
    for (var i = 0; i < 46; i++) {
      var sx = Math.floor(Math.random() * 384);
      var sy = Math.floor(Math.random() * 216);
      this.add.rectangle(sx, sy, 1, 1,
        Phaser.Display.Color.HexStringToColor(Math.random() < 0.3 ? UI[6] : UI[4]).color)
        .setAlpha(0.25 + Math.random() * 0.5);
    }
    var sweep = this.add.rectangle(192, -8, 384, 10,
      Phaser.Display.Color.HexStringToColor(UI[6]).color).setAlpha(0.05);
    this.tweens.add({ targets: sweep, y: 224, duration: 5200, repeat: -1 });

    // logo
    var logo = this.add.text(192, 44, 'MEGA-CORE', {
      fontFamily: 'monospace', fontSize: '30px', fontStyle: 'bold', color: UI[6]
    }).setOrigin(0.5);
    var ten = this.add.text(192, 70, '— 10 —', {
      fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color: UI[8]
    }).setOrigin(0.5);
    this.tweens.add({ targets: logo, scaleX: 1.04, scaleY: 1.04, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: ten, alpha: 0.55, duration: 700, yoyo: true, repeat: -1 });

    // unit lineup on a panel ledge
    this.add.rectangle(192, 152, 240, 6, Phaser.Display.Color.HexStringToColor(UI[13]).color);
    this.add.rectangle(192, 156, 240, 2, Phaser.Display.Color.HexStringToColor(UI[4]).color);
    ['x', 'z', 'a'].forEach(function (ch, i) {
      var key = 'title_idle_' + ch;
      if (!scene.anims.exists(key)) {
        scene.anims.create({
          key: key,
          frames: [{ key: 'p_' + ch, frame: 'idle0' }, { key: 'p_' + ch, frame: 'idle1' }],
          frameRate: 2, repeat: -1
        });
      }
      var spr = scene.add.sprite(132 + i * 60, 136, 'p_' + ch).setScale(2).play(key);
      if (ch === 'z') spr.setFlipX(true);
    });
    this.add.text(192, 166, 'UNIT-X · UNIT-Z · UNIT-A  —  SWITCH IN-GAME WITH [Q]', {
      fontFamily: 'monospace', fontSize: '7px', color: UI[4]
    }).setOrigin(0.5);

    // menu
    this.hasSave = save.hasSave();
    this.items = ['NEW GAME', 'CONTINUE'];
    this.cursor = 0;
    this.menuTexts = [];
    this.menuTexts.push(this.add.text(192, 182, '', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: UI[2]
    }).setOrigin(0.5));
    this.refreshMenu();

    this.add.text(192, 202, 'ARROWS MOVE · Z/SPACE JUMP · X FIRE (HOLD=CHARGE)', {
      fontFamily: 'monospace', fontSize: '7px', color: UI[4]
    }).setOrigin(0.5);
    this.add.text(192, 210, 'V1.1 · RIP-SHEET SPRITES + PROC FALLBACK · CHIPTUNES', {
      fontFamily: 'monospace', fontSize: '6px', color: UI[4]
    }).setOrigin(0.5).setAlpha(0.7);

    var kb = this.input.keyboard;
    this.kc = kb.createCursorKeys();
    this.kEnter = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.kX = kb.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.kZ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
    this.kUp = kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP);
    this.kDown = kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN);
  };

  TitleScene.prototype.refreshMenu = function () {
    var UI2 = window.PAL.ui.colors;
    var locked = this.cursor === 1 && !this.hasSave;
    this.menuTexts[0].setText(
      (this.cursor === 0 ? '▶ ' : '   ') + this.items[0] + '\n' +
      (this.cursor === 1 ? '▶ ' : '   ') + this.items[1]);
    this.menuTexts[0].setColor(UI2[2]);
    // dim the locked continue line by drawing a second overlay text
    if (this.lockTxt) this.lockTxt.destroy();
    if (locked) {
      this.lockTxt = this.add.text(192, 193, '(NO SAVE DATA)', {
        fontFamily: 'monospace', fontSize: '7px', color: UI2[7]
      }).setOrigin(0.5);
    }
  };

  TitleScene.prototype.update = function () {
    var kb = Phaser.Input.Keyboard.JustDown;
    if (kb(this.kUp) || kb(this.kc.up)) this.move(-1);
    if (kb(this.kDown) || kb(this.kc.down)) this.move(1);
    if (kb(this.kEnter) || kb(this.kX) || kb(this.kZ) || kb(this.kc.space)) this.confirm();
  };

  TitleScene.prototype.move = function (dir) {
    this.cursor = (this.cursor + dir + this.items.length) % this.items.length;
    window.SoundSynth.sfx('menu_move');
    this.refreshMenu();
  };

  TitleScene.prototype.confirm = function () {
    var save = window.MCG.Save;
    if (this.cursor === 0) {
      save.reset();
      window.SoundSynth.sfx('menu_select');
      window.SoundSynth.sfx('teleport');
      this.scene.start('Select');
    } else {
      if (!this.hasSave) {
        window.SoundSynth.sfx('menu_back');
        return;
      }
      window.SoundSynth.sfx('menu_select');
      this.scene.start('Select');
    }
  };

  window.TitleScene = TitleScene;
})();