/* MEGA-CORE 10 — main.js
 * Phaser game instance (384x216 logical, integer-scaled FIT) and the
 * localStorage SaveManager (bolts, lives, upgrades, progress, unlocks).
 */
(function () {
  'use strict';

  /* ================================================================== */
  /* SaveManager                                                         */
  /* ================================================================== */

  var SAVE_KEY = 'megacore10_save_v1';

  function defaultSave () {
    return {
      v: 1,
      bolts: 0,
      lives: 3,
      hearts: 0,              // Heart Tanks collected (0..8) -> maxHP 28 + 2*hearts
      armor: { boots: false, chest: false, buster: false, helmet: false },
      upgrades: { subtank: false, shock: false, saver: false, rapid: false, life2: false },
      defeated: [],           // robot master ids beaten
      weapons: [],            // boss weapon ids owned
      energy: {},             // weaponId -> current energy (max 28)
      char: 'x',              // last-used playable unit
      subtank: 0,             // sub-tank charge 0..28
      goliathDown: false,     // fortress mid-boss cleared
      omegaDown: false,       // game cleared
      seenIntro: false
    };
  }

  var SaveManager = {
    data: null,

    load: function () {
      var save = defaultSave();
      try {
        var raw = window.localStorage.getItem(SAVE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && parsed.v === 1) {
            // merge defensively so older/corrupt saves never crash the game
            for (var k in save) {
              if (parsed[k] !== undefined) save[k] = parsed[k];
            }
            save.armor = Object.assign(defaultSave().armor, parsed.armor || {});
            save.upgrades = Object.assign(defaultSave().upgrades, parsed.upgrades || {});
            if (!Array.isArray(save.defeated)) save.defeated = [];
            if (!Array.isArray(save.weapons)) save.weapons = [];
            if (!save.energy || typeof save.energy !== 'object') save.energy = {};
          }
        }
      } catch (e) {
        console.warn('[MEGA-CORE 10] save load failed, starting fresh', e);
      }
      this.data = save;
      return save;
    },

    save: function () {
      if (!this.data) return;
      try {
        window.localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
      } catch (e) { /* private mode etc. — game still playable */ }
    },

    reset: function () {
      this.data = defaultSave();
      try { window.localStorage.removeItem(SAVE_KEY); } catch (e) {}
    },

    hasSave: function () {
      try { return !!window.localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
    },

    maxHP: function () { return 28 + 2 * (this.data ? this.data.hearts : 0); },
    maxEnergy: function () { return 28; },
    fortressUnlocked: function () {
      return this.data && this.data.defeated.length >= 8;
    },
    addBolts: function (n) { this.data.bolts += n; this.save(); },
    spendBolts: function (n) {
      if (this.data.bolts >= n) { this.data.bolts -= n; this.save(); return true; }
      return false;
    }
  };

  /* ================================================================== */
  /* Game instance                                                       */
  /* ================================================================== */

  function boot () {
    SaveManager.load();

    var config = {
      type: Phaser.AUTO,
      parent: 'game-root',
      width: 384,
      height: 216,
      pixelArt: true,
      roundPixels: true,
      backgroundColor: '#05060a',
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        pixelArt: true,
        roundPixels: true
      },
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { y: 980 },
          fixedStep: true,
          fps: 60,
          debug: false
        }
      },
      scene: [window.BootScene, window.TitleScene, window.SelectScene,
              window.ShopScene, window.GameScene, window.VictoryScene]
    };

    var game = new Phaser.Game(config);
    window.MCG = {
      game: game,
      Save: SaveManager,
      version: '1.0.0'
    };

    // Hide the boot loader once the first frame is up.
    var loader = document.getElementById('loader-screen');
    if (loader) loader.hidden = true;

    // Unlock audio on the first user gesture (browser autoplay policy).
    var unlock = function () {
      window.SoundSynth.init();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    // Never let the page scroll or context-menu during play.
    window.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  window.MCGBoot = boot;

  // Scripts are injected by index.html in order; boot as soon as main.js runs.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();