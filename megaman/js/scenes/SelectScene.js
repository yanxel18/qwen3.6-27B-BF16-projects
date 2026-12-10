/* MEGA-CORE 10 — SelectScene.js
 * 3x3 stage-select grid: eight Robot Masters in any order plus the
 * endgame fortress cell (unlocked after all 8 masters fall). Right panel
 * shows boss bio, weakness and reward; [TAB] opens the Lab Shop.
 */
(function () {
  'use strict';

  var UI = window.PAL.ui.colors;
  var MASTERS = ['flame', 'frost', 'spark', 'tornado', 'stone', 'tidal', 'data', 'vine'];

  function col (hex) { return Phaser.Display.Color.HexStringToColor(hex).color; }

  function SelectScene () {
    Phaser.Scene.call(this, { key: 'Select' });
  }
  SelectScene.prototype = Object.create(Phaser.Scene.prototype);
  SelectScene.prototype.constructor = SelectScene;

  SelectScene.prototype.create = function () {
    var scene = this;
    var save = window.MCG.Save;
    window.SoundSynth.music('select');

    this.add.rectangle(192, 108, 384, 216, col(UI[15]));

    // header
    this.add.text(12, 8, 'STAGE SELECT', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: UI[6]
    }).setOrigin(0, 0);
    this.add.image(300, 14, 'i_icon_' + ((save.data && save.data.char) || 'x')).setScale(1);
    this.add.text(312, 8, 'BOLTS ' + ((save.data && save.data.bolts) || 0), {
      fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: UI[8]
    }).setOrigin(0, 0);
    this.add.text(372, 8, '[TAB] LAB', {
      fontFamily: 'monospace', fontSize: '7px', color: UI[4]
    }).setOrigin(1, 0);

    // 3x3 grid
    this.cursor = 0;
    this.cells = [];
    var gx = 12, gy = 26, cw = 46, chh = 40;
    for (var i = 0; i < 9; i++) {
      var cx = gx + (i % 3) * cw;
      var cy = gy + Math.floor(i / 3) * chh;
      var isFort = i === 8;
      this.add.rectangle(cx + cw / 2 - 2, cy + chh / 2 - 2, cw - 4, chh - 4, col(UI[13]));
      this.add.rectangle(cx + cw / 2 - 2, cy + chh / 2 - 2, cw - 4, chh - 4)
        .setStrokeStyle(1, col(UI[4]));
      var bossId = isFort ? 'omega' : MASTERS[i];
      this.add.image(cx + cw / 2 - 2, cy + 14, 'i_bicon_' + bossId).setScale(1.5);
      var label = isFort ? 'FORTRESS' : 'STAGE ' + (i + 1);
      this.add.text(cx + cw / 2 - 2, cy + chh - 9, label, {
        fontFamily: 'monospace', fontSize: '6px', color: isFort ? UI[11] : UI[3]
      }).setOrigin(0.5);
      this.cells.push({ x: cx, y: cy, w: cw, h: chh, isFort: isFort, bossId: bossId });
    }

    // status overlays on defeated / locked cells
    this.statusOverlays = [];
    var downCount = 0;
    MASTERS.forEach(function (id, i) {
      if (save.data.defeated.indexOf(id) >= 0) {
        downCount++;
        var c = scene.cells[i];
        scene.statusOverlays.push(
          scene.add.rectangle(c.x + c.w / 2 - 2, c.y + c.h / 2 - 2, c.w - 4, c.h - 4, 0x000000, 0.45),
          scene.add.text(c.x + c.w / 2 - 2, c.y + c.h / 2 - 4, 'DOWN', {
            fontFamily: 'monospace', fontSize: '8px', fontStyle: 'bold', color: UI[10]
          }).setOrigin(0.5));
      }
    });
    this.mastersDown = downCount;
    if (!save.fortressUnlocked()) {
      var fc = this.cells[8];
      this.statusOverlays.push(
        this.add.rectangle(fc.x + fc.w / 2 - 2, fc.y + fc.h / 2 - 2, fc.w - 4, fc.h - 4, 0x000000, 0.55),
        this.add.text(fc.x + fc.w / 2 - 2, fc.y + fc.h / 2 - 4, 'LOCKED', {
          fontFamily: 'monospace', fontSize: '7px', fontStyle: 'bold', color: UI[7]
        }).setOrigin(0.5));
    }

    // cursor highlight
    this.cursorRect = this.add.rectangle(0, 0, 42, 36, col(UI[8]), 0).setStrokeStyle(2, col(UI[8]));
    this.placeCursor();

    // bio panel (rect first so the text sits on top)
    this.add.rectangle(268, 128, 224, 176, col(UI[14])).setStrokeStyle(1, col(UI[4]));
    this.bio = this.add.text(162, 46, '', {
      fontFamily: 'monospace', fontSize: '8px', color: UI[2], lineSpacing: 3,
      wordWrap: { width: 214 }
    }).setOrigin(0, 0);

    // footer
    this.add.text(192, 202, '[←→↑↓] MOVE   [ENTER] DEPLOY   [TAB] LAB SHOP   [ESC] TITLE', {
      fontFamily: 'monospace', fontSize: '7px', color: UI[4]
    }).setOrigin(0.5);
    this.msg = this.add.text(192, 190, '', {
      fontFamily: 'monospace', fontSize: '8px', fontStyle: 'bold', color: UI[7]
    }).setOrigin(0.5);

    var kb = this.input.keyboard;
    this.kb = kb;
    kb.addCapture('TAB');
    this.kc = kb.createCursorKeys();
    this.kW = kb.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.kA = kb.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.kS = kb.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.kD = kb.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.kEnter = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.kX = kb.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.kTab = kb.addKey(Phaser.Input.Keyboard.KeyCodes.TAB);
    this.kEsc = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.refreshBio();
  };

  SelectScene.prototype.placeCursor = function () {
    var c = this.cells[this.cursor];
    this.cursorRect.setPosition(c.x + c.w / 2 - 2, c.y + c.h / 2 - 2);
  };

  SelectScene.prototype.refreshBio = function () {
    var save = window.MCG.Save;
    var BW = window.BOSS_WEAPONS;
    var text;
    if (this.cursor < 8) {
      var id = MASTERS[this.cursor];
      var meta = window.BOSS_META[id];
      var def = window.BOSS_DEFS[id];
      var weak = (def.weak || []).map(function (w) { return BW[w] ? BW[w].name : w; }).join(' + ');
      var reward = meta.weapon && BW[meta.weapon]
        ? BW[meta.weapon].name + ' (COST ' + BW[meta.weapon].cost + ')' : '—';
      var status = save.data.defeated.indexOf(id) >= 0 ? 'STATUS: DOWN' : 'STATUS: ACTIVE';
      text = '■ ' + meta.name + '\n' +
        'STAGE ' + (this.cursor + 1) + ' — ' + window.PAL.stage['s' + (this.cursor + 1)].name + '\n' +
        status + '\n\n' + meta.bio + '\n\n' +
        'WEAKNESS: ' + weak + '\n' +
        'REWARD: ' + reward;
    } else {
      var unlocked = save.fortressUnlocked();
      text = '■ ENDGAME FORTRESS\n' +
        (unlocked ? 'STATUS: UNLOCKED' : 'STATUS: LOCKED\nDEFEAT ALL 8 MASTERS') + '\n\n' +
        'STAGE 9 — OUTER CITADEL\nGOLIATH MECH + TWIN GUARDIANS\n\n' +
        'STAGE 10 — CORE REACTOR\nOMEGA OVERLORD (2 PHASES)\n\n' +
        'WEAKNESS: GUARDIANS THUNDER+MAGMA\nOMEGA P1 TERRA / P2 GLITCH+SLASH';
    }
    this.bio.setText(text);
  };

  SelectScene.prototype.update = function () {
    var jd = Phaser.Input.Keyboard.JustDown;
    var moved = 0;
    if (jd(this.kc.left) || jd(this.kA)) moved = -1;
    if (jd(this.kc.right) || jd(this.kD)) moved = 1;
    if (moved) {
      this.cursor = (this.cursor + moved + 9) % 9;
      window.SoundSynth.sfx('menu_move');
      this.placeCursor();
      this.refreshBio();
    }
    var v = 0;
    if (jd(this.kc.up) || jd(this.kW)) v = -3;
    if (jd(this.kc.down) || jd(this.kS)) v = 3;
    if (v) {
      this.cursor = (this.cursor + v + 9) % 9;
      window.SoundSynth.sfx('menu_move');
      this.placeCursor();
      this.refreshBio();
    }
    if (jd(this.kEnter) || jd(this.kX)) this.deploy();
    if (jd(this.kTab)) {
      window.SoundSynth.sfx('menu_open');
      this.scene.start('Shop');
    }
    if (jd(this.kEsc)) {
      window.SoundSynth.sfx('menu_back');
      this.scene.start('Title');
    }
  };

  SelectScene.prototype.deploy = function () {
    var save = window.MCG.Save;
    if (this.cursor < 8) {
      window.SoundSynth.sfx('teleport');
      this.scene.start('Game', window.STAGES[this.cursor + 1]);
      return;
    }
    if (!save.fortressUnlocked()) {
      window.SoundSynth.sfx('menu_back');
      this.flash('DEFEAT ALL 8 ROBOT MASTERS FIRST');
      return;
    }
    if (save.data.defeated.indexOf('guardian') < 0) {
      window.SoundSynth.sfx('teleport');
      this.scene.start('Game', window.STAGES[9]);
    } else if (!save.data.omegaDown) {
      window.SoundSynth.sfx('teleport');
      this.scene.start('Game', window.STAGES[10]);
    } else {
      window.SoundSynth.sfx('menu_back');
      this.flash('CORE CLEARED — THANKS FOR PLAYING');
    }
  };

  SelectScene.prototype.flash = function (text) {
    var scene = this;
    this.msg.setText(text);
    if (this.msgTimer) this.msgTimer.remove();
    this.msgTimer = this.time.delayedCall(1400, function () { scene.msg.setText(''); });
  };

  window.SelectScene = SelectScene;
})();