/* MEGA-CORE 10 — StageData5_8.js
 *  5 Quarry Depths — breakable walls, boulders, shafts       (Stone Man)
 *  6 Hydro Dam    — underwater body, currents, mines         (Tidal Man)
 *  7 Neon Cyber-Grid — teleporters, laser grids, yoku        (Data Man)
 *  8 Timber Canopy — ziplines, mushrooms, thorns             (Vine Man)
 */
(function () {
  'use strict';
  var B = window.StageBuilder;
  window.STAGES = window.STAGES || {};

  /* ---- 5. Quarry Depths ---- */
  window.STAGES[5] = B.gen({
    id: 5, theme: 5, name: 'QUARRY DEPTHS', seed: 5505, startY: 9, startCol: 3,
    chunks: [
      { k: 'flat', w: 10, y: 9 },
      { k: 'flat', w: 12, y: 9, breakwall: true, e: ['shield'] },
      { k: 'shaft', w: 6, y0: 4, y1: 9, e: 'joe' },
      { k: 'flat', w: 12, y: 9, e: ['hopper', 'hopper'] },
      { k: 'gap', w: 7, y: 9 },
      { k: 'flat', w: 10, y: 9, breakwall: true, yoku: false, e: ['met'] },
      { k: 'climb', w: 8, y: 9, n: 3, e: ['shield'] },
      { k: 'corridor', w: 12, y: 9, ceil: 5, breakwall: false, e: ['joe'] },
      { k: 'step', w: 3, n: 3, y: 9 },
      { k: 'flat', w: 12, y: 9, e: ['hopper'] },
      { k: 'arena', w: 24, y: 9 }
    ],
    hazards: [
      { type: 'geyser', x: 44, y: 9, period: 2600, phase: 0 }     // falling dust burst
    ],
    checkpoints: [34, 70],
    specials: [
      { kind: 'heart', x: 28, y: 5 },
      { kind: 'armor', part: 'buster', x: 56, y: 5 },
      { kind: 'life', x: 94, y: 4 }
    ],
    boss: { id: 'stone', roomFromEnd: true }
  });

  /* ---- 6. Hydro Dam ---- */
  window.STAGES[6] = B.gen({
    id: 6, theme: 6, name: 'HYDRO DAM', seed: 6606, startY: 9, startCol: 3,
    water: 6 * 16,
    chunks: [
      { k: 'flat', w: 10, y: 9 },
      { k: 'flat', w: 14, y: 9, e: ['heli'] },                    // mine field over water
      { k: 'gap', w: 9, y: 9, water: true },
      { k: 'climb', w: 8, y: 9, n: 3, e: ['turret'] },
      { k: 'shaft', w: 6, y0: 4, y1: 9 },
      { k: 'flat', w: 12, y: 9, conveyor: true, e: ['met'] },
      { k: 'gap', w: 8, y: 9, water: true, bridge: true },
      { k: 'corridor', w: 12, y: 9, ceil: 5, e: ['heli'] },
      { k: 'step', w: 3, n: 2, down: true, y: 9 },
      { k: 'flat', w: 10, y: 9, e: ['turret'] },
      { k: 'arena', w: 24, y: 9 }
    ],
    hazards: [
      { type: 'current', x0: 14, x1: 26, y0: 6, y1: 9, vx: 50 },
      { type: 'current', x0: 60, x1: 74, y0: 6, y1: 9, vx: -55 },
      { type: 'current', x0: 92, x1: 104, y0: 6, y1: 9, vx: 45 }
    ],
    checkpoints: [36, 76],
    specials: [
      { kind: 'heart', x: 32, y: 5 },
      { kind: 'heart', x: 78, y: 7 },
      { kind: 'life', x: 100, y: 4 }
    ],
    boss: { id: 'tidal', roomFromEnd: true }
  });

  /* ---- 7. Neon Cyber-Grid ---- */
  window.STAGES[7] = B.gen({
    id: 7, theme: 7, name: 'NEON CYBER-GRID', seed: 7707, startY: 9, startCol: 3,
    chunks: [
      { k: 'flat', w: 10, y: 9 },
      { k: 'flat', w: 12, y: 9, yoku: true, e: ['joe'] },
      { k: 'shaft', w: 6, y0: 3, y1: 9 },                          // teleporter shaft
      { k: 'corridor', w: 12, y: 9, ceil: 5, yoku: true, e: ['turret', 'turret'] },
      { k: 'flat', w: 12, y: 9, yoku: true, breakwall: true, e: ['shield'] },
      { k: 'climb', w: 8, y: 9, n: 3, e: ['joe'] },
      { k: 'gap', w: 7, y: 9, bridge: true },
      { k: 'flat', w: 12, y: 9, yoku: true, e: ['met', 'met'] },
      { k: 'step', w: 3, n: 3, y: 9 },
      { k: 'arena', w: 24, y: 9 }
    ],
    hazards: [
      { type: 'geyser', x: 24, y: 9, period: 1500, phase: 0 },     // laser grid columns
      { type: 'geyser', x: 30, y: 9, period: 1500, phase: 750 },
      { type: 'geyser', x: 66, y: 9, period: 1700, phase: 400 },
      { type: 'geyser', x: 70, y: 9, period: 1700, phase: 1200 }
    ],
    checkpoints: [34, 72],
    specials: [
      { kind: 'heart', x: 40, y: 5 },
      { kind: 'armor', part: 'helmet', x: 58, y: 4 },
      { kind: 'life', x: 96, y: 4 }
    ],
    boss: { id: 'data', roomFromEnd: true }
  });

  /* ---- 8. Timber Canopy ---- */
  window.STAGES[8] = B.gen({
    id: 8, theme: 8, name: 'TIMBER CANOPY', seed: 8808, startY: 9, startCol: 3,
    chunks: [
      { k: 'flat', w: 10, y: 9 },
      { k: 'climb', w: 8, y: 9, n: 4, e: ['batton'] },             // mushroom stack
      { k: 'cave', w: 10, y: 9, ceil: 4 },
      { k: 'flat', w: 12, y: 9, e: ['shield'] },
      { k: 'shaft', w: 6, y0: 4, y1: 9, e: 'batton' },
      { k: 'gap', w: 8, y: 9 },
      { k: 'climb', w: 8, y: 9, n: 3, e: ['met'] },
      { k: 'corridor', w: 12, y: 9, ceil: 5, e: ['joe'] },
      { k: 'cave', w: 10, y: 9, ceil: 4 },
      { k: 'step', w: 3, n: 2, down: true, y: 9 },
      { k: 'arena', w: 24, y: 9 }
    ],
    hazards: [
      { type: 'icicle', x: 46, y: 3, period: 2800, phase: 0 },     // thorn drop
      { type: 'icicle', x: 84, y: 3, period: 2600, phase: 900 }
    ],
    checkpoints: [38, 78],
    specials: [
      { kind: 'heart', x: 30, y: 4 },
      { kind: 'heart', x: 72, y: 7 },
      { kind: 'life', x: 102, y: 4 }
    ],
    boss: { id: 'vine', roomFromEnd: true }
  });
})();