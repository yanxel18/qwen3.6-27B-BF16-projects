/* MEGA-CORE 10 — BootScene.js
 * Bakes every sprite, tileset and icon procedurally, runs the texture
 * verification pass (Milestone 1 check), then hands off to the title screen.
 * Append ?atlas=1 to the URL to inspect the full baked texture atlas.
 */
(function () {
  'use strict';

  function BootScene () {
    Phaser.Scene.call(this, { key: 'Boot' });
  }
  BootScene.prototype = Object.create(Phaser.Scene.prototype);
  BootScene.prototype.constructor = BootScene;

  BootScene.prototype.create = function () {
    var scene = this;
    var status = this.add.text(192, 108, 'BAKING PIXEL ART…', {
      fontFamily: 'monospace', fontSize: '10px', color: '#6FD8FF'
    }).setOrigin(0.5);

    // Let the status line paint before the (synchronous) bake.
    this.time.delayedCall(30, function () {
      var t0 = performance.now();
      window.SpriteGen.bake(scene);
      var bakeMs = Math.round(performance.now() - t0);

      var report = window.SpriteGen.verify(scene);
      if (!report.ok) {
        console.error('[MEGA-CORE 10] Texture verification FAILED:', report.errors);
        status.setText('ART VERIFICATION FAILED — see console (' +
          report.errors.length + ' errors)').setColor('#FF5A4E');
        return;
      }
      console.log('[MEGA-CORE 10] ' + report.count + ' textures baked & verified in ' +
        bakeMs + 'ms');

      var params = new URLSearchParams(window.location.search);
      var handoff = function () {
        var stageParam = parseInt(params.get('stage'), 10);
        if (params.get('atlas') === '1') {
          scene.buildAtlasDebug(report);
        } else if (stageParam && window.STAGES && window.STAGES[stageParam]) {
          // smoke-test hook: drop straight into a generated stage
          window.SoundSynth.init();
          scene.scene.start('Game', window.STAGES[stageParam]);
        } else {
          window.SoundSynth.init();
          scene.scene.start('Title');
        }
      };

      // Re-skin the baked keys with the ripped reference sheets when
      // available; ?art=proc keeps the pure procedural pipeline.
      if (params.get('art') === 'proc') { handoff(); return; }
      status.setText('LOADING RIP SHEETS…');
      window.SheetArt.overlay(scene, function (r) {
        console.log('[MEGA-CORE 10] sheet overlay: ' + r.overlaid +
          ' textures re-skinned, ' + r.skipped + ' left procedural');
        handoff();
      });
    });
  };

  /* Debug atlas: every texture, every frame, on a scrolling grid. */
  BootScene.prototype.buildAtlasDebug = function (report) {
    this.children.removeAll();
    this.add.rectangle(192, 108, 384, 216, 0x0a0e18);
    this.add.text(192, 8, 'TEXTURE ATLAS — ' + report.count + ' KEYS OK', {
      fontFamily: 'monospace', fontSize: '9px', color: '#8CFF9E'
    }).setOrigin(0.5);

    var keys = this.textures.getTextureKeys().filter(function (k) {
      return k !== '__DEFAULT' && k !== '__MISSING' && k !== '__WHITE';
    });
    var x = 6, y = 20, rowH = 0;
    var self = this;
    keys.forEach(function (key) {
      var tex = self.textures.get(key);
      var names = Object.keys(tex.frames);
      if (!names.length) return;
      var frame = tex.frames[names[0]];
      var fw = frame.cutWidth || frame.width;
      var fh = frame.cutHeight || frame.height;
      if (x + fw > 380) { x = 6; y += rowH + 12; rowH = 0; }
      self.add.image(x, y, key, names[0]).setOrigin(0, 0);
      self.add.text(x, y + fh + 1, key, {
        fontFamily: 'monospace', fontSize: '6px', color: '#6E7E96'
      }).setOrigin(0, 0);
      x += fw + 6;
      rowH = Math.max(rowH, fh);
    });
    this.input.on('pointerdown', function () { self.scene.start('Title'); });
    this.add.text(192, 208, 'CLICK TO CONTINUE', {
      fontFamily: 'monospace', fontSize: '8px', color: '#6FD8FF'
    }).setOrigin(0.5);
  };

  window.BootScene = BootScene;
})();