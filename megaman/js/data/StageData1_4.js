/* MEGA-CORE 10 — StageData1_4.js
 * Stages 1-4 built through StageBuilder. Gimmick notes per spec:
 *  1 Magma Foundry  — geysers, conveyors, slag bridges      (Flame Man)
 *  2 Glacier Spire  — ice fields, icicles, blizzard          (Frost Man)
 *  3 Volt Dynamo    — arc fields, dark rooms, elevators      (Spark Man)
 *  4 Gale Skyway    — wind tunnels, cloud platforms          (Tornado Man)
 */
(function () {
  'use strict';
  var B = window.StageBuilder;
  window.STAGES = window.STAGES || {};

  /* ---- 1. Magma Foundry ---- */
  window.STAGES[1] = B.gen({
    id: 1, theme: 1, name: 'MAGMA FOUNDRY', seed: 1101, startY: 9, startCol: 3,
    chunks: [
      { k: 'flat', w: 10, y: 9 },
      { k: 'gap', w: 8, y: 9, bridge: true },              // slag bridge
      { k: 'flat', w: 14, y: 9, conveyor: true, e: ['heli'] },
      { k: 'climb', w: 8, y: 9, n: 3, e: ['met'] },
      { k: 'gap', w: 7, y: 9 },
      { k: 'shaft', w: 6, y0: 4, y1: 9, e: 'joe' },
      { k: 'flat', w: 12, y: 9, breakwall: true, e: ['hopper'] },
      { k: 'corridor', w: 12, y: 9, ceil: 5, conveyor: true, e: ['met', 'met'] },
      { k: 'cave', w: 10, y: 9, ceil: 4 },
      { k: 'step', w: 3, n: 3, down: true, y: 9 },
      { k: 'flat', w: 10, y: 9, e: ['heli'] },
      { k: 'arena', w: 24, y: 9 }
    ],
    hazards: [
      { type: 'geyser', x: 18, y: 9, period: 1900, phase: 0 },
      { type: 'geyser', x: 24, y: 9, period: 1900, phase: 900 },
      { type: 'geyser', x: 62, y: 9, period: 2200, phase: 400 }
    ],
    checkpoints: [46, 84],
    specials: [
      { kind: 'heart', x: 30, y: 5 },
      { kind: 'armor', part: 'boots', x: 66, y: 7 },
      { kind: 'life', x: 96, y: 4 }
    ],
    boss: { id: 'flame', roomFromEnd: true }
  });

  /* ---- 2. Glacier Spire ---- */
  window.STAGES[2] = B.gen({
    id: 2, theme: 2, name: 'GLACIER SPIRE', seed: 2202, startY: 9, startCol: 3,
    chunks: [
      { k: 'flat', w: 10, y: 9 },
      { k: 'climb', w: 8, y: 9, n: 3, e: ['batton'] },
      { k: 'flat', w: 12, y: 9, e: ['turret'] },
      { k: 'shaft', w: 6, y0: 3, y1: 9 },
      { k: 'gap', w: 8, y: 9 },
      { k: 'cave', w: 10, y: 9, ceil: 4 },
      { k: 'flat', w: 12, y: 9, conveyor: true, e: ['met', 'met'] },
      { k: 'step', w: 3, n: 3, y: 9 },
      { k: 'corridor', w: 12, y: 9, ceil: 5, e: ['batton'] },
      { k: 'climb', w: 8, y: 9, n: 4, e: ['turret'] },
      { k: 'arena', w: 24, y: 9 }
    ],
    hazards: [
      { type: 'icicle', x: 20, y: 3, period: 2400, phase: 0 },
      { type: 'icicle', x: 26, y: 3, period: 2400, phase: 1200 },
      { type: 'wind', x0: 58, x1: 70, y0: 4, y1: 9, vx: -60 },   // blizzard
      { type: 'icicle', x: 88, y: 3, period: 2000, phase: 600 }
    ],
    checkpoints: [34, 78],
    specials: [
      { kind: 'heart', x: 34, y: 4 },
      { kind: 'heart', x: 74, y: 6 },
      { kind: 'life', x: 100, y: 4 }
    ],
    boss: { id: 'frost', roomFromEnd: true }
  });

  /* ---- 3. Volt Dynamo ---- */
  window.STAGES[3] = B.gen({
    id: 3, theme: 3, name: 'VOLT DYNAMO', seed: 3303, startY: 9, startCol: 3,
    chunks: [
      { k: 'flat', w: 10, y: 9 },
      { k: 'corridor', w: 12, y: 9, ceil: 5, yoku: true, e: ['joe'] },
      { k: 'shaft', w: 6, y0: 4, y1: 9 },
      { k: 'flat', w: 12, y: 9, yoku: true, e: ['turret', 'turret'] },
      { k: 'gap', w: 7, y: 9, bridge: true },
      { k: 'climb', w: 8, y: 9, n: 3, e: ['joe'] },
      { k: 'flat', w: 14, y: 9, conveyor: true, e: ['met'] },
      { k: 'cave', w: 10, y: 9, ceil: 4 },
      { k: 'step', w: 3, n: 2, down: true, y: 9 },
      { k: 'arena', w: 24, y: 9 }
    ],
    hazards: [
      { type: 'geyser', x: 22, y: 9, period: 1600, phase: 0 },    // arc field
      { type: 'geyser', x: 27, y: 9, period: 1600, phase: 800 },
      { type: 'geyser', x: 64, y: 9, period: 1800, phase: 300 },
      { type: 'geyser', x: 68, y: 9, period: 1800, phase: 1100 }
    ],
    checkpoints: [36, 72],
    specials: [
      { kind: 'heart', x: 30, y: 5 },
      { kind: 'armor', part: 'chest', x: 58, y: 5 },
      { kind: 'life', x: 92, y: 4 }
    ],
    boss: { id: 'spark', roomFromEnd: true }
  });

  /* ---- 4. Gale Skyway ---- */
  window.STAGES[4] = B.gen({
    id: 4, theme: 4, name: 'GALE SKYWAY', seed: 4404, startY: 9, startCol: 3,
    chunks: [
      { k: 'flat', w: 10, y: 9 },
      { k: 'climb', w: 8, y: 9, n: 4, e: ['heli'] },            // cloud platforms
      { k: 'gap', w: 9, y: 9, bridge: true },
      { k: 'flat', w: 12, y: 9, e: ['batton'] },
      { k: 'shaft', w: 6, y0: 3, y1: 9, e: 'heli' },
      { k: 'climb', w: 8, y: 9, n: 3 },
      { k: 'corridor', w: 12, y: 9, ceil: 5, e: ['heli', 'met'] },
      { k: 'step', w: 3, n: 3, y: 9 },
      { k: 'cave', w: 10, y: 9, ceil: 4 },
      { k: 'arena', w: 24, y: 9 }
    ],
    hazards: [
      { type: 'wind', x0: 16, x1: 30, y0: 3, y1: 9, vx: 70 },    // wind tunnel
      { type: 'wind', x0: 52, x1: 64, y0: 3, y1: 9, vx: -80 },
      { type: 'wind', x0: 86, x1: 98, y0: 3, y1: 9, vx: 60 }
    ],
    checkpoints: [38, 76],
    specials: [
      { kind: 'heart', x: 26, y: 4 },
      { kind: 'heart', x: 66, y: 5 },
      { kind: 'life', x: 98, y: 4 }
    ],
    boss: { id: 'tornado', roomFromEnd: true }
  });
})();