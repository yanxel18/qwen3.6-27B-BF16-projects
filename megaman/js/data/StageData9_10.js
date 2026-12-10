/* MEGA-CORE 10 — StageData9_10.js
 *  9  Outer Citadel — fortress tower: ladder shafts, climbs, Goliath
 *     mid-boss yard and the Twin Guardians chamber.
 *  10 Core Reactor  — teleporter-hub gauntlet into the Omega chamber.
 *
 * Traversal contract honoured here: every ground-level route stays open
 * (shaft pillars stop 2 tiles above the floor, arena walls leave a 3-tile
 * doorway), checkpoints sit on walkable ground, and level changes only
 * happen via stairs or deliberate drops.
 */
(function () {
  'use strict';
  var B = window.StageBuilder;
  window.STAGES = window.STAGES || {};

  /* ---- 9. Outer Citadel ---- */
  /* chunk cols: 0:0-10 1:10-16 2:16-26 3:26-33 4:33-49 5:49-57 6:57-63
     7:63-75 8:75-87 9:87-95 10:95-105 11:105-129                        */
  window.STAGES[9] = B.gen({
    id: 9, theme: 9, name: 'OUTER CITADEL', seed: 9909, startY: 11, startCol: 3,
    music: 'fortress',
    chunks: [
      { k: 'flat', w: 10, y: 11 },
      { k: 'shaft', w: 6, y0: 6, y1: 11, e: 'joe' },               // ladder tower
      { k: 'flat', w: 10, y: 11, e: ['gabyoall'] },
      { k: 'gap', w: 7, y: 11 },
      { k: 'arena', w: 16, y: 11 },                                 // Goliath yard
      { k: 'climb', w: 8, y: 11, n: 3, e: ['joe'] },
      { k: 'shaft', w: 6, y0: 6, y1: 11, e: 'shield' },
      { k: 'flat', w: 12, y: 11, e: ['gabyoall'] },
      { k: 'corridor', w: 12, y: 11, ceil: 6, e: ['joe', 'turret'] },
      { k: 'step', w: 3, n: 2, y: 11 },                             // stairs up to 9
      { k: 'flat', w: 10, y: 9, e: ['turret'] },                    // upper terrace
      { k: 'arena', w: 24, y: 9 }                                   // guardian chamber
    ],
    hazards: [
      { type: 'geyser', x: 20, y: 11, period: 1800, phase: 0 },
      { type: 'geyser', x: 70, y: 11, period: 1600, phase: 600 }
    ],
    checkpoints: [22, 62, 88],
    specials: [
      { kind: 'heart', x: 12, y: 5 },                                // tower 1 top
      { kind: 'heart', x: 59, y: 5 },                                // tower 2 top
      { kind: 'heart', x: 80, y: 9 },                                // corridor
      { kind: 'life', x: 100, y: 8 }                                 // terrace
    ],
    midboss: { id: 'goliath', chunkIndex: 4 },
    boss: { id: 'guardian', roomFromEnd: true, floorY: 9 }
  });

  /* ---- 10. Core Reactor ---- */
  /* chunk cols: 0:0-10 1:10-16 2:16-28 3:28-40 4:40-46 5:46-58 6:58-66
     7:66-74 8:74-86 9:86-97 10:97-121                                  */
  window.STAGES[10] = B.gen({
    id: 10, theme: 10, name: 'CORE REACTOR', seed: 101010, startY: 9, startCol: 3,
    music: 'fortress',
    chunks: [
      { k: 'flat', w: 10, y: 9 },
      { k: 'shaft', w: 6, y0: 4, y1: 9 },                            // teleporter shaft
      { k: 'flat', w: 12, y: 9, yoku: true, e: ['joe'] },
      { k: 'corridor', w: 12, y: 9, ceil: 5, e: ['shield', 'turret'] },
      { k: 'shaft', w: 6, y0: 4, y1: 9, e: 'gabyoall' },
      { k: 'flat', w: 12, y: 9, breakwall: true, e: ['joe'] },
      { k: 'climb', w: 8, y: 9, n: 3, e: ['turret'] },
      { k: 'gap', w: 8, y: 9, bridge: true },
      { k: 'flat', w: 12, y: 9, yoku: true, e: ['shield'] },
      { k: 'flat', w: 11, y: 9, e: ['joe'] },
      { k: 'arena', w: 24, y: 9 }                                    // omega chamber
    ],
    hazards: [
      { type: 'geyser', x: 26, y: 9, period: 1500, phase: 0 },
      { type: 'geyser', x: 58, y: 9, period: 1400, phase: 500 },
      { type: 'geyser', x: 62, y: 9, period: 1400, phase: 1200 },
      { type: 'geyser', x: 90, y: 9, period: 1600, phase: 300 }
    ],
    checkpoints: [30, 60, 92],
    specials: [
      { kind: 'heart', x: 34, y: 7 },
      { kind: 'heart', x: 55, y: 7 },                                // clear of the breakwall at col 52
      { kind: 'heart', x: 83, y: 7 },                                // clear of the yoku block at cols 79-81
      { kind: 'life', x: 70, y: 6 }
    ],
    boss: { id: 'omega', roomFromEnd: true }
  });
})();