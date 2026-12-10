/* MEGA-CORE 10 — ShopScene.js
 * The Lab Shop: spend bolts on the five spec upgrades. Everything is a
 * one-time install except the Extra Life Pack, which is repeatable.
 */
(function () {
  'use strict';

  var UI = window.PAL.ui.colors;

  function col (hex) { return Phaser.Display.Color.HexStringToColor(hex).color; }

  var ITEMS = [
    { key: 'subtank', name: 'EXTRA SUB-TANK',  desc: 'GAUGE CAP 28 → 56',     price: 300 },
    { key: 'shock',   name: 'SHOCK ABSORBER',  desc: 'NO KNOCKBACK ON HIT',   price: 450 },
    { key: 'saver',   name: 'ENERGY SAVER',    desc: '-50% BOSS WEAPON COST', price: 600 },
    { key: 'rapid',   name: 'RAPID MODULE',    desc: '+35% BUSTER FIRE RATE', price: 400 },
    { key: 'life2',   name: 'EXTRA LIFE PACK', desc: '+2 LIVES (REPEATABLE)', price: 150, repeat: true }
  ];

  function ShopScene () {
    Phaser.Scene.call(this, { key: 'Shop' });
  }
  ShopScene.prototype = Object.create(Phaser.Scene.prototype);
  ShopScene.prototype.constructor = ShopScene;

  ShopScene.prototype.owned = function (item) {
    if (item.repeat) return false;
    return !!window.MCG.Save.data.upgrades[item.key];
  };

  ShopScene.prototype.create = function () {
    var scene = this;
    var save = window.MCG.Save;
    window.SoundSynth.music('shop');

    this.add.rectangle(192, 108, 384, 216, col(UI[15]));

    this.add.text(12, 8, 'LAB SHOP', {
      fontFamily: 'monospace', fontSize: '11px', fontStyle: 'bold', color: UI[11]
    }).setOrigin(0, 0);
    this.boltsTxt = this.add.text(372, 10, 'BOLTS ' + save.data.bolts, {
      fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: UI[8]
    }).setOrigin(1, 0);
    this.add.text(12, 22, 'SPEND BOLTS SALVAGED FROM ENEMIES', {
      fontFamily: 'monospace', fontSize: '7px', color: UI[4]
    }).setOrigin(0, 0);

    this.cursor = 0;
    this.rows = [];
    ITEMS.forEach(function (item, i) {
      var y = 44 + i * 26;
      scene.add.rectangle(192, y + 9, 356, 24, col(UI[13]));
      var name = scene.add.text(20, y + 2, item.name, {
        fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: UI[2]
      }).setOrigin(0, 0);
      scene.add.text(20, y + 13, item.desc, {
        fontFamily: 'monospace', fontSize: '7px', color: UI[4]
      }).setOrigin(0, 0);
      var status = scene.add.text(364, y + 8, '', {
        fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: UI[8]
      }).setOrigin(1, 0.5);
      scene.rows.push({ item: item, y: y, name: name, status: status });
    });
    this.refreshRows();

    this.cursorRect = this.add.rectangle(192, this.rows[0].y + 9, 356, 24, col(UI[8]), 0)
      .setStrokeStyle(2, col(UI[8]));

    this.msg = this.add.text(192, 182, '', {
      fontFamily: 'monospace', fontSize: '8px', fontStyle: 'bold', color: UI[10]
    }).setOrigin(0.5);

    this.add.text(192, 202, '[↑↓] MOVE   [ENTER/X] BUY   [ESC] BACK', {
      fontFamily: 'monospace', fontSize: '7px', color: UI[4]
    }).setOrigin(0.5);

    var kb = this.input.keyboard;
    this.kc = kb.createCursorKeys();
    this.kW = kb.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.kS = kb.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.kEnter = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.kX = kb.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.kEsc = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.kBack = kb.addKey(Phaser.Input.Keyboard.KeyCodes.BACKSPACE);
  };

  ShopScene.prototype.refreshRows = function () {
    var scene = this;
    var save = window.MCG.Save;
    this.rows.forEach(function (row) {
      if (scene.owned(row.item)) {
        row.status.setText('OWNED').setColor(UI[10]);
        row.name.setColor(UI[4]);
      } else if (save.data.bolts < row.item.price) {
        row.status.setText(row.item.price + 'B').setColor(UI[7]);
        row.name.setColor(UI[3]);
      } else {
        row.status.setText(row.item.price + 'B').setColor(UI[8]);
        row.name.setColor(UI[2]);
      }
    });
    this.boltsTxt.setText('BOLTS ' + save.data.bolts);
  };

  ShopScene.prototype.update = function () {
    var jd = Phaser.Input.Keyboard.JustDown;
    var moved = 0;
    if (jd(this.kc.up) || jd(this.kW)) moved = -1;
    if (jd(this.kc.down) || jd(this.kS)) moved = 1;
    if (moved) {
      this.cursor = (this.cursor + moved + ITEMS.length) % ITEMS.length;
      window.SoundSynth.sfx('menu_move');
      this.cursorRect.y = this.rows[this.cursor].y + 9;
    }
    if (jd(this.kEnter) || jd(this.kX)) this.buy();
    if (jd(this.kEsc) || jd(this.kBack)) {
      window.SoundSynth.sfx('menu_back');
      this.scene.start('Select');
    }
  };

  ShopScene.prototype.buy = function () {
    var scene = this;
    var save = window.MCG.Save;
    var item = ITEMS[this.cursor];
    if (this.owned(item)) {
      window.SoundSynth.sfx('menu_back');
      this.flash('ALREADY INSTALLED', window.PAL.ui.colors[7]);
      return;
    }
    if (!save.spendBolts(item.price)) {
      window.SoundSynth.sfx('menu_back');
      this.flash('INSUFFICIENT BOLTS', window.PAL.ui.colors[7]);
      return;
    }
    if (item.repeat) save.data.lives += 2;
    else save.data.upgrades[item.key] = true;
    save.save();
    window.SoundSynth.sfx('menu_select');
    window.SoundSynth.sfx('bolt');
    this.flash(item.repeat ? '+2 LIVES!' : item.name + ' INSTALLED!', UI[10]);
    this.refreshRows();
  };

  ShopScene.prototype.flash = function (text, color) {
    this.msg.setText(text).setColor(color);
    if (this.msgTimer) this.msgTimer.remove();
    var scene = this;
    this.msgTimer = this.time.delayedCall(1300, function () { scene.msg.setText(''); });
  };

  window.ShopScene = ShopScene;
})();