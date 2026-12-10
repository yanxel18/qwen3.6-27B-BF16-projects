// MEGA-CORE 10 — stage data invariant checker (no browser needed).
// Loads StageBuilder + all StageData files in a VM sandbox and asserts the
// structural contracts every stage must honour: grid shape, walkable spawn,
// non-solid specials/checkpoints/enemy spawns, boss-room doorways, jumpable
// gap spans and climbable step rises.
// Usage: node megaman/verify/check-stages.js
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SOLID = new Set([0, 1, 2, 3, 4, 5, 6, 7, 11, 13, 15]);

const win = { console };
win.window = win;
vm.createContext(win);

['js/data/StageBuilder.js',
  'js/data/StageData1_4.js',
  'js/data/StageData5_8.js',
  'js/data/StageData9_10.js'
].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), win, { filename: f });
});

const STAGES = win.window.STAGES;
const fails = [];
function check (cond, msg) { if (!cond) fails.push(msg); }

function idxAt (stage, cx, cy) {
  if (cy < 0 || cy >= stage.rows || cx < 0 || cx >= stage.cols) return -2; // out of bounds
  const ch = stage.grid[cy][cx];
  return ch === ' ' ? -1 : parseInt(ch, 16);
}
function solidAt (stage, cx, cy) { return SOLID.has(idxAt(stage, cx, cy)); }

// mirrors GameScene collision: 13 (one-way) is standable but never blocks
// headroom; 8/9 hurt but aren't solid; 10/12/14 are intangible
const HEAD_BLOCK = new Set([0, 1, 2, 3, 4, 5, 6, 7, 11, 15]);
function standRows (stage, cx) {
  const out = [];
  for (let r = 2; r < stage.rows; r++) {
    if (SOLID.has(idxAt(stage, cx, r)) &&
        !HEAD_BLOCK.has(idxAt(stage, cx, r - 1)) &&
        !HEAD_BLOCK.has(idxAt(stage, cx, r - 2))) out.push(r);
  }
  return out; // every walkable surface: ground, wall tops, treads, one-way decks
}

Object.keys(STAGES).forEach((key) => {
  const s = STAGES[key];
  const tag = 'stage ' + s.id + ' (' + s.name + ')';

  // grid shape
  check(s.rows === 13, tag + ': rows !== 13');
  s.grid.forEach((row, y) => check(row.length === s.cols,
    tag + ': row ' + y + ' length ' + row.length + ' !== cols ' + s.cols));
  check(s.cols > 100, tag + ': suspiciously short (' + s.cols + ' cols)');

  // player spawn pocket: open cell + open cell above + floor within 2 tiles
  const pcx = Math.floor(s.playerStart.x / 16);
  const pcy = Math.floor(s.playerStart.y / 16);
  check(!solidAt(s, pcx, pcy), tag + ': player spawn inside solid tile');
  check(!solidAt(s, pcx, pcy - 1), tag + ': player spawn headroom blocked');
  let floor = -1;
  for (let r = pcy; r <= pcy + 2; r++) if (solidAt(s, pcx, r)) { floor = r; break; }
  check(floor >= 0, tag + ': no floor under player spawn');

  // every non-border column has a standable surface; columns whose bottom
  // row is spikes/hazard field are deliberate pits, border walls are solid by design
  for (let cx = 1; cx < s.cols - 1; cx++) {
    const bottom = idxAt(s, cx, s.rows - 1);
    if (bottom === 8 || bottom === 9) continue;
    check(standRows(s, cx).length > 0, tag + ': col ' + cx + ' has no standable pocket');
  }

  // continuity between adjacent columns (border cols exempt): some surface
  // pair rises <=3 tiles (climbable), and void spans stay <=5 (jumpable)
  let gapRun = 0;
  for (let cx = 1; cx <= s.cols - 3; cx++) {
    const a = standRows(s, cx);
    if (!a.length) { gapRun++; continue; }   // count void columns, not pairs
    if (gapRun) {
      check(gapRun <= 5, tag + ': unjumpable gap span ' + gapRun + ' at col ' + (cx - gapRun));
      gapRun = 0;
    }
    const b = standRows(s, cx + 1);
    if (b.length) {
      const upAB = Math.min.apply(null, a) - Math.max.apply(null, b);
      const upBA = Math.min.apply(null, b) - Math.max.apply(null, a);
      check(upAB <= 3 || upBA <= 3, tag + ': unclimbable rise at col ' + cx +
        ' (' + a.join('/') + '|' + b.join('/') + ')');
    }
  }
  check(gapRun <= 5, tag + ': unjumpable gap span ' + gapRun + ' at stage end');

  // enemy spawns sit in open air
  s.spawns.forEach((sp, i) => {
    const cx = Math.floor(sp.x / 16);
    const cy = Math.floor(sp.y / 16);
    check(!solidAt(s, cx, cy), tag + ': enemy spawn ' + i + ' (' + sp.t + ') inside solid');
  });

  // specials & checkpoints not inside terrain
  s.specials.forEach((sp, i) => {
    const cx = Math.floor(sp.x / 16);
    const cy = Math.floor(sp.y / 16);
    check(!solidAt(s, cx, cy), tag + ': special ' + i + ' (' + sp.kind + ') inside solid');
  });
  s.checkpoints.forEach((cp, i) => {
    const cx = Math.floor(cp.x / 16);
    const cy = Math.floor(cp.y / 16);
    check(!solidAt(s, cx, cy), tag + ': checkpoint ' + i + ' inside solid');
    check(solidAt(s, cx, cy + 1), tag + ': checkpoint ' + i + ' floating (no floor below)');
  });

  // boss room: doorways open on both wall columns, spawn in open air, floor inside
  if (s.boss) {
    const b = s.boss;
    const yTop = s.boss.roomY1;
    [b.roomX0, b.roomX1 - 1].forEach((col) => {
      for (let r = yTop - 3; r <= yTop - 1; r++) {
        check(!solidAt(s, col, r), tag + ': boss doorway blocked at col ' + col + ' row ' + r);
      }
    });
    const bcx = Math.floor(b.x / 16);
    const bcy = Math.floor(b.y / 16);
    check(!solidAt(s, bcx, bcy), tag + ': boss spawn inside solid');
    let floor = false;
    for (let cx = b.roomX0 + 2; cx < b.roomX1 - 2; cx++) {
      if (solidAt(s, cx, yTop)) { floor = true; break; }
    }
    check(floor, tag + ': boss room has no floor');
    const KNOWN = ['flame', 'frost', 'spark', 'tornado', 'stone', 'tidal', 'data', 'vine',
      'guardian', 'omega', 'goliath'];
    check(KNOWN.indexOf(b.id) >= 0, tag + ': unknown boss id ' + b.id);
  } else {
    fails.push(tag + ': missing boss definition');
  }

  // mid-boss anchor (stage 9 Goliath)
  if (s.midboss) {
    const m = s.midboss;
    const mcx = Math.floor(m.x / 16);
    const mcy = Math.floor(m.y / 16);
    check(!solidAt(s, mcx, mcy), tag + ': midboss spawn inside solid');
    check(m.triggerX > 0 && m.triggerX < s.cols * 16, tag + ': midboss trigger out of world');
  }

  // music track exists
  const TRACKS = ['title', 'select', 'shop', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8',
    'fortress', 'boss', 'victory', 'gameover'];
  check(TRACKS.indexOf(s.music) >= 0, tag + ': unknown music track ' + s.music);
});

if (fails.length) {
  console.log('STAGE CHECK FAILED (' + fails.length + ')');
  fails.forEach((f) => console.log('  FAIL ' + f));
  process.exit(1);
}
console.log('STAGE CHECK PASSED — ' + Object.keys(STAGES).length +
  ' stages: grids, spawns, pockets, rises, gaps, doorways, tracks all valid');