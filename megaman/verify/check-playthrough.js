// MEGA-CORE 10 — full 10-stage playthrough verification harness.
// Boots index.html?stage=N for N=1..10 in headless Chrome (local static
// server on port 8475, all non-local requests aborted so the vendored
// phaser.min.js loads), then per stage:
//   1. asserts player + terrain + non-empty pickups group spawn,
//   2. walk test (held ArrowRight — press() can land between frames and be
//      missed by JustDown edge detection),
//   3. teleport sweep rightward to the stage's trigger zone, landing on the
//      topmost walkable surface per column (skips pit columns) and keeping
//      the player invulnerable so stray enemies can't end the sweep,
//   4. stage 9: Goliath mid-boss trigger -> spawn -> kill (cockpit only
//      vulnerable between attacks, so the kill loop retries through the
//      armored windows) -> goliathDown + stay in Game,
//   5. boss trigger -> WARNING -> awake -> kill loop. Omega phase 2 only
//      takes glitch/slash damage, so the loop switches src type per phase,
//   6. Victory scene capture (weapon modes / ending; stage 9's guardian has
//      weapon:null in BOSS_META and by design shows no Victory screen),
//   7. one screenshot per stage (verify/pt-XX-<stage>.png).
//   8. HUD check (i): pixel-probe the boss HP bar region (logical 361,9 13x107,
//      the only place refreshHUD draws the 0xff5a4e bar fill) via
//      renderer.snapshotArea — WebGL-safe readback, validated against the
//      always-drawn player HP bar. Sampled with no fight active (bar must be
//      absent), during the boss fight (bar must be present), after mid-boss
//      defeat and after boss death (bar must be absent). Any "drawn while no
//      fight active" sample is thrown as a HUD VIOLATION -> finding path.
//   9. HUD check (ii): tap KeyQ, dump iconImg.texture.key vs player.char at
//      +200ms (char flips at +150ms into the 300ms switch) and +800ms.
//  10. Evidence pack per stage: pickups list at spawn and after settle (with
//      floor-surface gap per pickup), checkpoint standability, active scenes.
// Per-stage deadline 45s; any failure is re-checked once after a 60s wait
// (the other agent's concurrent edits can make a failure transient) before
// it is recorded as a finding. Read-only against the game tree.
// Usage: node megaman/verify/check-playthrough.js [fromStage] [toStage]
'use strict';

const puppeteer = require('../../.shots/node_modules/puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8475;                       // this harness owns 8475 only
const CHROME =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SAVE_KEY = 'megacore10_save_v1';   // localStorage key used by main.js
const STAGE_DEADLINE_MS = 45000;         // a stage blocking longer = finding
const RECHECK_WAIT_MS = 60000;           // re-check any failure once after this
const KILL_ATTEMPTS = 34;                // ~11s of retry through armored windows

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.json': 'application/json', '.md': 'text/plain'
};

function serve () {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      let file = path.join(ROOT, urlPath);
      if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      if (urlPath === '/favicon.ico') { res.writeHead(204); return res.end(); }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
        file = path.join(file, 'index.html');
      }
      if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

let currentStage = 0;

// Never let a stray rejection (e.g. a late evaluate from a timed-out stage)
// crash the run and lose the report.
process.on('unhandledRejection', (r) => {
  console.log('UNHANDLED REJECTION (ignored): ' + (r && (r.stack || r.message) || r));
});

(async () => {
  const from = Math.max(1, parseInt(process.argv[2], 10) || 1);
  const to = Math.min(10, parseInt(process.argv[3], 10) || 10);
  if (from > to) { console.error('bad stage range ' + from + '..' + to); process.exit(1); }

  const errors = [];    // {stage, kind, text} — zero-tolerance console/pageerror
  const noise = [];     // filtered CDN/favicon noise, kept for transparency
  const results = [];   // {stage, pass, attempt, ms, notes, reason?, dump?, errors?}
  const hudSamples = [];    // HUD check (i): every boss-bar pixel sample
  const hudViolations = []; // ...those showing the bar while no fight is active
  const swapLog = [];       // HUD check (ii): KeyQ swap icon/char dumps
  const evidenceLog = [];   // per-stage pickups/checkpoints/scenes evidence
  const shots = [];
  const t0All = Date.now();

  console.log('=== MEGA-CORE 10 playthrough harness — stages ' + from + '..' + to +
    ', port ' + PORT + ' ===');

  const server = await serve();
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      '--no-proxy-server',
      '--disable-gpu',
      '--autoplay-policy=no-user-gesture-required'
    ]
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 800, height: 500 });

  // corporate proxy hangs on CDN requests: abort everything that is not our
  // local server (full scheme in the prefix check — omitting http:// once
  // aborted the harness's own document). index.html then falls through to
  // vendor/phaser.min.js, which is expected and fine.
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    if (req.url().indexOf('http://127.0.0.1:' + PORT) === 0) req.continue();
    else req.abort();
  });

  const NOISE = /favicon|cdnjs|jsdelivr|ERR_CONNECTION|ERR_FAILED/i;
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    const loc = (msg.location() && msg.location().url) || '';
    if (NOISE.test(text + ' ' + loc)) {
      noise.push('[stage ' + currentStage + '] ' + text + ' @ ' + loc);
      return;
    }
    errors.push({ stage: currentStage, kind: 'console.error', text: text + ' @ ' + loc });
  });
  page.on('pageerror', (err) => {
    errors.push({ stage: currentStage, kind: 'pageerror', text: (err.stack || err.message || String(err)) });
  });

  // Fresh save before every document load. The boss trigger skips bosses
  // already listed in Save.data.defeated, and a 60s re-check must start
  // from a clean slate even if attempt 1 made progress.
  await page.evaluateOnNewDocument((key) => {
    try { window.localStorage.removeItem(key); } catch (e) { /* private mode */ }
  }, SAVE_KEY);

  /* ---------------- helpers (patterns proven by check-m2.js) ---------- */

  async function shot (name) {
    const canvas = await page.$('canvas');
    if (!canvas) throw new Error('no canvas element for screenshot ' + name);
    await canvas.screenshot({ path: path.join(__dirname, name) });
    shots.push(name);
  }
  async function activeScenes () {
    return page.evaluate(() => {
      if (!window.MCG || !window.MCG.game) return [];
      return window.MCG.game.scene.getScenes(true).map((s) => s.sys.settings.key);
    });
  }
  async function waitForScene (key, timeout) {
    await page.waitForFunction(
      (k) => window.MCG && window.MCG.game && window.MCG.game.scene.isActive(k),
      { timeout: timeout || 15000 }, key);
  }
  async function waitFor (fn, timeout, interval) {
    const t0 = Date.now();
    for (;;) {
      const v = await fn();
      if (v) return v;
      if (Date.now() - t0 > (timeout || 5000)) return null;
      await sleep(interval || 150);
    }
  }
  async function gs () {
    return page.evaluate(() => {
      if (!window.MCG || !window.MCG.game) return null;
      const s = window.MCG.game.scene.getScene('Game');
      if (!s || !s.scene.isActive()) return null;
      const p = s.player;
      const b = s.boss;
      return {
        stageId: s.stage ? s.stage.id : null,
        stageName: s.stage ? s.stage.name : null,
        cols: s.cols, rows: s.rows,
        terrainOk: !!(s.terrain && s.map && s.grid && s.grid.length === s.rows && s.cols > 0),
        player: p ? { x: Math.round(p.x), y: Math.round(p.y), hp: p.hp, dead: !!p.deadState } : null,
        pickups: s.pickups ? s.pickups.getLength() : -1,
        bossFight: !!s.bossFight, midbossFight: !!s.midbossFight,
        paused: !!s.paused,
        boss: b ? {
          state: b.state, hp: Math.round(b.hp), maxHp: b.maxHp,
          phase: b.phase || 1, dead: !!b.dead, isMid: !!b.isMidboss,
          armored: b.vulnerable === false, vulnerable: b.vulnerable !== false
        } : null,
        defeated: (window.MCG.Save.data.defeated || []).slice(),
        goliathDown: !!window.MCG.Save.data.goliathDown,
        omegaDown: !!window.MCG.Save.data.omegaDown
      };
    });
  }
  async function victoryData () {
    return page.evaluate(() => {
      const v = window.MCG.game.scene.getScene('Victory');
      if (!v || !v.scene.isActive()) return null;
      return {
        mode: v.modeData && v.modeData.mode,
        weapon: v.modeData && v.modeData.weapon,
        boss: v.modeData && v.modeData.boss
      };
    });
  }
  async function goto (url) {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(
      'window.MCG && window.MCG.game && window.MCG.game.scene', { timeout: 15000 });
  }
  async function safeDump (n) {
    try {
      const st = await gs();
      const scenes = await activeScenes();
      return JSON.stringify({ stage: n, scenes, state: st });
    } catch (e) {
      return 'dump unavailable: ' + (e && e.message);
    }
  }

  // HUD check (i). Pixel-probe the boss HP bar region via
  // renderer.snapshotArea (the game boots Phaser.AUTO -> WEBGL here, so the
  // canvas has no 2d context; snapshotArea renders the area to a framebuffer
  // and hands back a loaded image — readback validated against the
  // always-drawn player HP bar at 12,12 before being wired in). The region
  // 361,9 13x107 covers exactly the bar geometry refreshHUD draws
  // (backdrop 362,10 10x104 + fill 364,.. 6xh in 0xff5a4e) and nothing else.
  // expectRed===false && red>0 => bar drawn while no fight is active =>
  // thrown as a HUD VIOLATION (goes through the re-check/finding path).
  async function barSample (n, tag, expectRed) {
    const rec = await page.evaluate(async () => {
      const g = window.MCG && window.MCG.game;
      if (!g) return { err: 'no game' };
      const s = g.scene.getScene('Game');
      if (!s || !s.scene.isActive()) return { gameActive: false };
      const b = s.boss;
      const flags = {
        bossFight: !!s.bossFight, midbossFight: !!s.midbossFight,
        boss: b ? {
          state: b.state, hp: Math.round(b.hp), dead: !!b.dead,
          vulnerable: b.vulnerable !== false
        } : null
      };
      if (!g.renderer || typeof g.renderer.snapshotArea !== 'function') {
        return { gameActive: true, err: 'no snapshotArea', flags };
      }
      const snap = await new Promise((resolve) => {
        const to = setTimeout(() => resolve({ err: 'snapshot timeout' }), 4000);
        try {
          g.renderer.snapshotArea(361, 9, 13, 107, (src) => {
            try {
              const c2 = document.createElement('canvas');
              c2.width = src.width || 13; c2.height = src.height || 107;
              const cx = c2.getContext('2d');
              cx.drawImage(src, 0, 0);
              const d = cx.getImageData(0, 0, c2.width, c2.height);
              let red = 0;
              for (let i = 0; i < d.data.length; i += 4) {
                const r = d.data[i], gg = d.data[i + 1], bb = d.data[i + 2];
                if (r >= 200 && gg <= 140 && bb <= 140 && r > gg + 60) red++;
              }
              clearTimeout(to);
              resolve({ red });
            } catch (e2) { clearTimeout(to); resolve({ err: 'drawImage: ' + e2.message }); }
          });
        } catch (e3) { clearTimeout(to); resolve({ err: 'snapshotArea: ' + e3.message }); }
      });
      return { gameActive: true, flags, red: snap.red, err: snap.err };
    });
    rec.stage = n; rec.tag = tag; rec.expectRed = expectRed;
    hudSamples.push(rec);
    if (rec.expectRed === false && rec.gameActive && rec.red > 0) {
      hudViolations.push(rec);
      throw new Error('HUD VIOLATION (boss bar drawn while no fight active): tag=' + tag +
        ' red=' + rec.red + ' dump=' + JSON.stringify(rec.flags));
    }
    return rec;
  }

  // Live pickups with the floor surface beneath each one (same standability
  // contract as teleportToSurface). gap = floorTop - (pickupY + 8): ~0 means
  // resting on the floor, large positive means hanging mid-air, offmap means
  // it fell through the world.
  async function pickupsList () {
    return page.evaluate(() => {
      const s = window.MCG.game.scene.getScene('Game');
      if (!s || !s.scene.isActive() || !s.pickups) return [];
      const STAND = [0, 1, 2, 3, 4, 5, 6, 7, 11, 13, 15];
      const solid = (i) => i >= 0 && STAND.indexOf(i) !== -1;
      const open = (i) => !(i >= 0 && i !== 13 && solid(i));
      return s.pickups.getChildren().filter((pk) => !pk.dead).map((pk) => {
        const col = Math.max(0, Math.min(s.cols - 1, Math.floor(pk.x / 16)));
        let floorY = null;
        for (let r = Math.max(0, Math.floor(pk.y / 16)); r < s.rows; r++) {
          const idx = s.grid[r][col];
          if (solid(idx) && open(s.grid[r - 1][col]) && open(s.grid[r - 2][col])) {
            floorY = r * 16; break;
          }
        }
        return {
          kind: pk.kind, x: Math.round(pk.x), y: Math.round(pk.y), floorY: floorY,
          gap: floorY === null ? null : floorY - (Math.round(pk.y) + 8),
          offmap: pk.y > s.rows * 16 + 32
        };
      });
    });
  }

  // Checkpoint standability: is there a walkable surface at the checkpoint's
  // column within 24px of its y? (StageBuilder places cp.y = row*16 - 8 on a
  // standable row, so surfaceY should equal cp.y + 8.)
  async function checkpointInfo () {
    return page.evaluate(() => {
      const s = window.MCG.game.scene.getScene('Game');
      if (!s || !s.scene.isActive()) return [];
      const STAND = [0, 1, 2, 3, 4, 5, 6, 7, 11, 13, 15];
      const solid = (i) => i >= 0 && STAND.indexOf(i) !== -1;
      const open = (i) => !(i >= 0 && i !== 13 && solid(i));
      return (s.stage.checkpoints || []).map((cp) => {
        const col = Math.max(0, Math.min(s.cols - 1, Math.floor(cp.x / 16)));
        let surfaceY = null;
        for (let r = 2; r < s.rows; r++) {
          const idx = s.grid[r][col];
          if (solid(idx) && open(s.grid[r - 1][col]) && open(s.grid[r - 2][col])) {
            if (surfaceY === null || Math.abs(r * 16 - cp.y) < Math.abs(surfaceY - cp.y)) {
              surfaceY = r * 16;
            }
          }
        }
        return {
          x: cp.x, y: cp.y, taken: !!cp.taken, surfaceY: surfaceY,
          standable: surfaceY !== null && Math.abs(surfaceY - (cp.y + 8)) <= 24
        };
      });
    });
  }

  // HUD check (ii). tap KeyQ (hold ~70ms so JustDown sees the edge), then dump
  // iconImg.texture.key vs player.char at +200ms (the switch flips char at
  // +150ms and applyCharVisual sets hudDirty, so the icon must already match)
  // and again at +800ms (switch animation fully done).
  async function swapProbe (n) {
    const dump = () => page.evaluate(() => {
      const s = window.MCG.game.scene.getScene('Game');
      if (!s || !s.player) return null;
      return {
        char: s.player.char,
        icon: s.iconImg ? s.iconImg.texture.key : null,
        switching: !!s.player.switching
      };
    });
    const before = await dump();
    await page.keyboard.down('KeyQ');
    await sleep(70);
    await page.keyboard.up('KeyQ');
    await sleep(200);
    const immediate = await dump();
    await sleep(600);
    const settled = await dump();
    const rec = { stage: n, before, immediate, settled };
    swapLog.push(rec);
    const match = (d) => d && d.icon === ('i_icon_' + d.char);
    if (!match(immediate) || !match(settled)) {
      throw new Error('HUD char-swap icon mismatch: dump=' + JSON.stringify(rec));
    }
    return rec;
  }

  // Teleport the player onto the topmost walkable surface at column px/16
  // (same standability contract as StageBuilder.surfaceRows). Pit columns
  // have no surface -> report and leave the player where they are. Also
  // refreshes invulnerability: harness convenience so contact damage from
  // strays spawned mid-sweep cannot end the run (disclosed in the report).
  async function teleportToSurface (px) {
    return page.evaluate((x) => {
      const s = window.MCG.game.scene.getScene('Game');
      if (!s || !s.scene.isActive() || !s.player) return { ok: false, why: 'noscene' };
      const p = s.player;
      const STAND = [0, 1, 2, 3, 4, 5, 6, 7, 11, 13, 15];
      const solid = (i) => i >= 0 && STAND.indexOf(i) !== -1;
      const open = (i) => !(i >= 0 && i !== 13 && solid(i));
      const tx = Math.max(1, Math.min(s.cols - 2, Math.floor(x / 16)));
      let best = null;
      for (let r = 2; r < s.rows; r++) {
        const idx = s.grid[r][tx];
        if (solid(idx) && open(s.grid[r - 1][tx]) && open(s.grid[r - 2][tx])) {
          if (best === null || Math.abs(r * 16 - p.y) < Math.abs(best * 16 - p.y)) best = r;
        }
      }
      p.invulnUntil = s.time.now + 60000;
      if (best === null) return { ok: false, why: 'nosurface' };
      p.body.reset(tx * 16 + 8, best * 16 - 8);
      return { ok: true, x: tx * 16 + 8, y: best * 16 - 8, row: best };
    }, px);
  }

  // Sweep the player rightward toward targetX in 80px probes, resetting onto
  // a surface wherever one exists (skips pits). Returns final state.
  async function sweepTo (targetX) {
    let st = await gs();
    if (!st) throw new Error('Game scene not active at sweep start (target ' + targetX + ')');
    let probe = st.player.x;
    let guard = 0;
    let skips = 0;
    while (probe < targetX - 2) {
      if (guard++ > 400) throw new Error('sweep guard exceeded heading to ' + targetX);
      const nx = Math.min(targetX, probe + 80);
      const r = await teleportToSurface(nx);
      if (!r.ok && r.why === 'noscene') {
        throw new Error('Game scene went inactive during sweep to ' + targetX);
      }
      if (!r.ok) skips++;
      probe = nx;
      await sleep(45);
    }
    st = await gs();
    if (!st) throw new Error('Game scene went inactive at end of sweep to ' + targetX);
    return { state: st, skips };
  }

  // Sweep to just past a trigger, with one surface-scanned fallback attempt.
  async function approachTrigger (triggerX, fallbackX) {
    const sw = await sweepTo(triggerX + 8);
    let st = sw.state;
    if (!st.player || st.player.x <= triggerX) {
      await teleportToSurface(fallbackX);
      st = await gs();
    }
    if (!st || !st.player || st.player.x <= triggerX) {
      throw new Error('player could not cross triggerX=' + triggerX +
        ' (last x=' + (st && st.player ? st.player.x : '?') + ', pit skips=' + sw.skips + ')');
    }
    return st;
  }

  // Kill loop: takeDamage(99999) retried until 'die'. Omega phase 2 rejects
  // every src type except glitch/slash, goliath is armored until its cockpit
  // opens after an attack, and bosses are immune during 'intro' — so retry
  // through the gates instead of assuming a single hit lands.
  async function killBoss (label) {
    const log = [];
    for (let i = 0; i < KILL_ATTEMPTS; i++) {
      const r = await page.evaluate(() => {
        const s = window.MCG.game.scene.getScene('Game');
        if (!s || !s.scene.isActive()) return { res: 'noscene' };
        if (!s.boss) return { res: 'noboss' };
        const b = s.boss;
        if (s.player) s.player.invulnUntil = s.time.now + 60000;
        const phase2 = b.phase === 2;
        const res = b.takeDamage(99999, { type: phase2 ? window.PROJ.GLITCH : 'buster' }, s);
        return {
          res, phase: b.phase || 1, state: b.state,
          hp: Math.round(b.hp), armored: b.vulnerable === false
        };
      });
      log.push(r);
      if (r.res === 'die') return { result: 'die', log };
      if (r.res === 'noscene') throw new Error(label + ': Game scene went inactive during kill');
      await sleep(300);
    }
    return { result: 'timeout', log };
  }

  function summarize (log) {
    return log.map((e, i) =>
      i + ':' + e.res + (e.phase ? '/p' + e.phase : '') + (e.armored ? '/armored' : '')).join(',');
  }

  /* ---------------- one stage, start to finish ------------------------ */

  async function runStage (n) {
    const notes = [];
    const t0 = Date.now();
    currentStage = n;

    await goto('http://127.0.0.1:' + PORT + '/index.html?stage=' + n);
    await waitForScene('Game', 15000);
    await sleep(450);

    let st = await gs();
    if (!st) throw new Error('Game scene not active after ?stage=' + n);

    // 1. spawn assertions
    if (!st.player) throw new Error('player did not spawn');
    if (!(st.player.hp > 0)) throw new Error('player hp <= 0 at spawn: ' + st.player.hp);
    if (!st.terrainOk) throw new Error('terrain/grid not built (terrainOk=false, cols=' + st.cols + ')');
    if (!(st.pickups > 0)) throw new Error('pickups group empty at stage start (count=' + st.pickups + ')');
    notes.push('pickups=' + st.pickups);
    const spawnXY = { x: st.player.x, y: st.player.y };
    const pkSpawn = await pickupsList();

    const scfg = await page.evaluate(() => {
      const s = window.MCG.game.scene.getScene('Game');
      return {
        name: s.stage.name, cols: s.cols,
        boss: s.stage.boss ? {
          id: s.stage.boss.id, triggerX: s.stage.boss.triggerX,
          roomX0: s.stage.boss.roomX0, x: s.stage.boss.x, y: s.stage.boss.y
        } : null,
        midboss: s.stage.midboss ? {
          id: s.stage.midboss.id, triggerX: s.stage.midboss.triggerX,
          x: s.stage.midboss.x, y: s.stage.midboss.y
        } : null
      };
    });
    if (!scfg.boss) throw new Error('stage ' + n + ' has no boss config');
    notes.push('cols=' + scfg.cols, 'boss=' + scfg.boss.id + '@' + scfg.boss.triggerX);

    // 2. walk test — held key, never press()
    const wx0 = st.player.x;
    await page.keyboard.down('ArrowRight');
    await sleep(450);
    await page.keyboard.up('ArrowRight');
    await sleep(150);
    st = await gs();
    if (!st) throw new Error('Game scene went inactive during walk test');
    const dx = st.player.x - wx0;
    if (dx <= 8) {
      throw new Error('walk test: held ArrowRight 450ms moved only ' + dx.toFixed(1) +
        'px (x ' + wx0 + ' -> ' + st.player.x + ')');
    }
    notes.push('walk dx=' + dx.toFixed(0));

    // HUD check (i) baseline: no fight active yet — the bar region must hold
    // no red bar fill.
    const hEarly = await barSample(n, 'noFight-early', false);
    notes.push('hudBar(early)=' + (hEarly.err ? 'ERR:' + hEarly.err
      : hEarly.gameActive === false ? 'GameInactive' : 'red' + hEarly.red));

    // HUD check (ii): character swap — icon must match char immediately
    const sw = await swapProbe(n);
    notes.push('swap ' + (sw.before ? sw.before.char : '?') + '->' +
      (sw.settled ? sw.settled.char : '?') + ' icon@200ms=' +
      (sw.immediate ? sw.immediate.icon : '?') + ' icon@800ms=' +
      (sw.settled ? sw.settled.icon : '?'));

    // evidence pack: pickups after they settle, checkpoint standability,
    // active scenes (specials are placed mid-air by config; with the
    // pickups-terrain collider they must fall and rest, not despawn)
    await sleep(1100);
    const pkSettled = await pickupsList();
    const cps = await checkpointInfo();
    const scenesSpawn = await activeScenes();
    evidenceLog.push({
      stage: n, playerAtSpawn: spawnXY, pickupsAtSpawn: pkSpawn,
      pickupsSettled: pkSettled, checkpoints: cps, scenes: scenesSpawn
    });

    // 3. mid-boss (stage 9: Goliath) before the guardian
    if (scfg.midboss) {
      await approachTrigger(scfg.midboss.triggerX, scfg.midboss.triggerX + 96);
      const mbOn = await waitFor(async () => {
        const s = await gs(); return (s && s.midbossFight) ? s : null;
      }, 4000);
      if (!mbOn) {
        throw new Error('midbossFight flag did not engage past triggerX=' + scfg.midboss.triggerX +
          ' (state=' + JSON.stringify(await gs()) + ')');
      }
      const spawned = await waitFor(async () => {
        const s = await gs(); return (s && s.boss && s.boss.isMid) ? s : null;
      }, 10000);
      if (!spawned) {
        throw new Error('midboss ' + scfg.midboss.id + ' never spawned after trigger: ' +
          JSON.stringify(await gs()));
      }
      notes.push('midboss=' + scfg.midboss.id);
      // observe-only: refreshHUD's guard draws the bar for midbossFight too,
      // but the update() dirty-check (bossNow) ignores midbossFight, so the
      // bar may never be redrawn during this fight — record, don't fail.
      const hMid = await barSample(n, 'midbossFight', null);
      notes.push('hudBar(midbossFight)=' + (hMid.err ? 'ERR:' + hMid.err
        : hMid.gameActive === false ? 'GameInactive' : 'red' + hMid.red) +
        (hMid.red === 0 ? ' OBS:bar-absent-during-midboss-fight' : ''));
      const kill = await killBoss('midboss ' + scfg.midboss.id);
      if (kill.result !== 'die') {
        throw new Error('midboss kill did not reach "die" (' + kill.result + ') log=' + summarize(kill.log));
      }
      const done = await waitFor(async () => {
        const s = await gs(); return (s && !s.midbossFight && s.goliathDown) ? s : null;
      }, 6000);
      if (!done) {
        throw new Error('midboss defeated but midbossFight/goliathDown did not settle: ' +
          JSON.stringify(await gs()));
      }
      const scenes = await activeScenes();
      if (scenes.indexOf('Game') < 0) {
        throw new Error('Game scene left after midboss defeat: ' + JSON.stringify(scenes));
      }
      notes.push('midboss killed, gatedHits=' + kill.log.filter((e) => e.res === 'immune').length);
      const hPostMid = await barSample(n, 'postMidboss', false);
      notes.push('hudBar(postMidboss)=' + (hPostMid.err ? 'ERR:' + hPostMid.err
        : hPostMid.gameActive === false ? 'GameInactive' : 'red' + hPostMid.red));
    }

    // 4. boss fight
    const roomFallback = scfg.boss.roomX0 !== undefined
      ? (scfg.boss.roomX0 + 2) * 16 + 8
      : scfg.boss.triggerX + 160;
    await approachTrigger(scfg.boss.triggerX, roomFallback);
    const bOn = await waitFor(async () => {
      const s = await gs(); return (s && s.bossFight) ? s : null;
    }, 4000);
    if (!bOn) {
      throw new Error('bossFight flag did not engage past triggerX=' + scfg.boss.triggerX +
        ' (state=' + JSON.stringify(await gs()) + ')');
    }
    const awake = await waitFor(async () => {
      const s = await gs();
      return (s && s.boss && !s.boss.dead && s.boss.state !== 'intro') ? s : null;
    }, 12000);
    if (!awake) {
      throw new Error('boss never spawned / never left intro: ' + JSON.stringify(await gs()));
    }
    notes.push('boss awake hp=' + awake.boss.hp + '/' + awake.boss.maxHp);

    // HUD check (i) positive control: fight active, boss alive — the bar must
    // be drawn. If this reads 0 red the probe is blind (or the bar is missing
    // during fights); record as an observation, the violation direction is
    // the expectRed===false samples.
    const hFight = await barSample(n, 'bossFight', true);
    notes.push('hudBar(bossFight)=' + (hFight.err ? 'ERR:' + hFight.err
      : hFight.gameActive === false ? 'GameInactive' : 'red' + hFight.red) +
      (!hFight.err && hFight.gameActive && hFight.red === 0 ? ' OBS:bar-absent-during-boss-fight' : ''));

    // cosmetic: pull the player next to the boss so the stage screenshot
    // shows the fight (never fatal if the landing spot has no surface)
    await page.evaluate((bx) => {
      const s = window.MCG.game.scene.getScene('Game');
      if (!s || !s.player || !s.boss) return;
      const STAND = [0, 1, 2, 3, 4, 5, 6, 7, 11, 13, 15];
      const solid = (i) => i >= 0 && STAND.indexOf(i) !== -1;
      const open = (i) => !(i >= 0 && i !== 13 && solid(i));
      const tx = Math.max(1, Math.min(s.cols - 2, Math.floor((bx - 56) / 16)));
      let best = null;
      for (let r = 2; r < s.rows; r++) {
        const idx = s.grid[r][tx];
        if (solid(idx) && open(s.grid[r - 1][tx]) && open(s.grid[r - 2][tx])) {
          if (best === null || Math.abs(r * 16 - s.player.y) < Math.abs(best * 16 - s.player.y)) best = r;
        }
      }
      s.player.invulnUntil = s.time.now + 60000;
      if (best !== null) s.player.body.reset(tx * 16 + 8, best * 16 - 8);
    }, scfg.boss.x);
    await sleep(250);

    const kill = await killBoss('boss ' + scfg.boss.id);
    if (kill.result !== 'die') {
      throw new Error('boss kill did not reach "die" (' + kill.result + ') log=' + summarize(kill.log));
    }
    notes.push('killed, attempts=' + kill.log.length +
      ', gated=' + kill.log.filter((e) => e.res === 'immune').length);

    // HUD check (i): boss dead — the guard excludes dead bosses, so the bar
    // must be gone even though bossFight may still be true until
    // onBossDefeated fires (~1.04s after 'die'). Catches a stale bar.
    await sleep(350);
    const hPost = await barSample(n, 'postDie', false);
    notes.push('hudBar(postDie)=' + (hPost.err ? 'ERR:' + hPost.err
      : hPost.gameActive === false ? 'GameInactive' : 'red' + hPost.red));

    if (n === 10) {
      const sawPhase2 = kill.log.some((e) => e.phase === 2);
      const sawPhase1Hit = kill.log.some((e) => e.res === 'hit');
      if (!sawPhase2 || !sawPhase1Hit) {
        throw new Error('omega phase 2 transition not observed in kill log: ' + summarize(kill.log));
      }
      notes.push('omega phase2 confirmed');
    }

    // 5. Victory screen first, rewards after: onBossDefeated only fires
    // ~1.04s after takeDamage returns 'die' (the desp explosion sequence),
    // and it is what pushes boss.id into save.defeated and sets omegaDown.
    // Victory activation (or the guardian no-weapon wait below) guarantees
    // that bookkeeping has happened.
    if (n === 9) {
      // Guardian carries weapon:null in BOSS_META -> onBossDefeated takes the
      // no-weapon branch: no Victory screen, stage music resumes (check-m2
      // asserts exactly this). Give the weapon branch every chance to appear.
      await sleep(3500);
      const v = await victoryData();
      if (v) {
        notes.push('NOTE: Victory unexpectedly active after guardian: ' + JSON.stringify(v));
      } else {
        const s2 = await gs();
        if (!s2) throw new Error('Game scene gone after guardian defeat (no Victory either)');
        notes.push('no Victory screen (guardian weapon:null — by design, matches check-m2)');
      }
    } else {
      await waitForScene('Victory', 9000);
      await sleep(500);
      const v = await victoryData();
      if (!v) throw new Error('Victory scene never activated for stage ' + n);
      const expect = n === 10 ? 'ending' : 'weapon';
      if (v.mode !== expect) {
        throw new Error('Victory mode "' + v.mode + '" !== expected "' + expect + '" for stage ' + n);
      }
      notes.push('victory=' + v.mode + (v.weapon ? ':' + v.weapon : ''));
    }

    const saveAfter = await page.evaluate(() => ({
      defeated: (window.MCG.Save.data.defeated || []).slice(),
      weapons: (window.MCG.Save.data.weapons || []).slice(),
      omegaDown: !!window.MCG.Save.data.omegaDown
    }));
    if (saveAfter.defeated.indexOf(scfg.boss.id) < 0) {
      throw new Error('boss ' + scfg.boss.id + ' not marked defeated: ' + JSON.stringify(saveAfter.defeated));
    }
    if (n === 10 && !saveAfter.omegaDown) throw new Error('omegaDown not set in save');
    notes.push('defeated=[' + saveAfter.defeated.join(',') + '] weapons=' + saveAfter.weapons.length);

    // 6. proof shot
    await shot('pt-' + String(n).padStart(2, '0') + '-' + slug(scfg.name) + '.png');

    return { notes, ms: Date.now() - t0, killLog: summarize(kill.log) };
  }

  /* ---------------- deadline + one 60s re-check ----------------------- */

  function withDeadline (p, ms, label) {
    const guarded = p.catch((e) => ({ error: e }));
    let to = null;
    const timer = new Promise((resolve) => {
      to = setTimeout(() => resolve({ timeout: true }), ms);
    });
    return Promise.race([guarded, timer]).then((r) => {
      clearTimeout(to);
      if (r.timeout) throw new Error('stage blocked > ' + ms + 'ms: ' + label);
      if (r.error) throw r.error;
      return r;
    });
  }

  async function runStageWithRetry (n) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const errBase = errors.length;
      let outcome;
      try {
        outcome = await withDeadline(runStage(n), STAGE_DEADLINE_MS,
          'stage ' + n + ' attempt ' + attempt);
      } catch (err) {
        outcome = { error: err };
      }
      const newErrs = errors.slice(errBase);
      if (!outcome.error && newErrs.length === 0) {
        results.push({
          stage: n, pass: true, attempt, ms: outcome.ms, notes: outcome.notes,
          killLog: outcome.killLog
        });
        console.log('[stage ' + n + '] PASS (' + (outcome.ms / 1000).toFixed(1) + 's' +
          (attempt > 1 ? ', attempt 2' : '') + ') — ' + outcome.notes.join(' | '));
        return true;
      }
      const reason = outcome.error
        ? outcome.error.message
        : 'runtime errors: ' + newErrs.map((e) => e.kind + ': ' + e.text).join(' | ');
      const dump = await safeDump(n);
      if (attempt === 1) {
        console.log('[stage ' + n + '] FAILED attempt 1: ' + reason);
        console.log('[stage ' + n + '] state dump: ' + dump);
        console.log('[stage ' + n + '] re-checking once after ' + (RECHECK_WAIT_MS / 1000) + 's wait...');
        await sleep(RECHECK_WAIT_MS);
        continue;
      }
      results.push({
        stage: n, pass: false, attempt, reason, dump,
        errors: newErrs, notes: (outcome && outcome.notes) || []
      });
      console.log('[stage ' + n + '] FINDING (survived re-check): ' + reason);
      return false;
    }
  }

  /* ---------------- run ------------------------------------------------ */

  try {
    for (let n = from; n <= to; n++) {
      await runStageWithRetry(n);
    }
  } finally {
    /* ---------------- final report ---------------- */
    console.log('');
    console.log('=== PER-STAGE RESULTS ===');
    results.forEach((r) => {
      const line = 'stage ' + String(r.stage).padStart(2) + '  ' +
        (r.pass ? 'PASS' : 'FINDING') + '  ' + ((r.ms || 0) / 1000).toFixed(1) + 's';
      console.log(line + (r.pass
        ? '  ' + r.notes.join(' | ') + (r.killLog ? '  killLog=' + r.killLog : '')
        : '  ' + r.reason));
    });
    const findings = results.filter((r) => !r.pass);
    if (findings.length) {
      console.log('');
      console.log('=== FINDINGS (' + findings.length + ') ===');
      findings.forEach((r) => {
        console.log('stage ' + r.stage + ': ' + r.reason);
        console.log('  dump: ' + r.dump);
        if (r.errors && r.errors.length) {
          r.errors.forEach((e) => console.log('  ' + e.kind + ': ' + e.text));
        }
        if (r.notes && r.notes.length) console.log('  notes before failure: ' + r.notes.join(' | '));
      });
    }
    console.log('');
    console.log('=== HUD CHECK (i): BOSS BAR PIXEL PROBE (snapshotArea region 361,9 13x107) ===');
    hudSamples.forEach((h) => {
      console.log('  stage ' + String(h.stage).padStart(2) + '  ' + String(h.tag).padEnd(14) +
        ' red=' + (h.err ? 'ERR(' + h.err + ')' : h.gameActive === false ? 'GameInactive' : h.red) +
        '  expect=' + (h.expectRed === null ? 'observe' : String(h.expectRed)) +
        '  flags=' + (h.flags ? JSON.stringify(h.flags) : '-'));
    });
    console.log('hud violations (bar drawn while bossFight===false && midbossFight===false): ' +
      hudViolations.length);
    hudViolations.forEach((v) => {
      console.log('  VIOLATION stage ' + v.stage + ' tag=' + v.tag + ': ' + JSON.stringify(v.flags));
    });
    console.log('');
    console.log('=== HUD CHECK (ii): CHAR SWAP (KeyQ) — icon must match char immediately ===');
    swapLog.forEach((w) => {
      const match = (d) => (d && d.icon === ('i_icon_' + d.char)) ? 'match' : 'MISMATCH';
      console.log('  stage ' + String(w.stage).padStart(2) + '  ' +
        (w.before ? w.before.char : '?') + '->' + (w.settled ? w.settled.char : '?') +
        '  icon@+200ms=' + (w.immediate ? w.immediate.icon + '(' + match(w.immediate) + ')' : '?') +
        '  icon@+800ms=' + (w.settled ? w.settled.icon + '(' + match(w.settled) + ')' : '?'));
    });
    console.log('');
    console.log('=== EVIDENCE PACK (per stage: spawn pickups / settled pickups / checkpoints / scenes) ===');
    evidenceLog.forEach((e) => {
      console.log('  stage ' + String(e.stage).padStart(2) + '  playerAtSpawn=' +
        JSON.stringify(e.playerAtSpawn) + '  scenes=' + JSON.stringify(e.scenes));
      console.log('    pickupsAtSpawn: ' + JSON.stringify(e.pickupsAtSpawn));
      console.log('    pickupsSettled: ' + JSON.stringify(e.pickupsSettled));
      console.log('    checkpoints:    ' + JSON.stringify(e.checkpoints));
    });
    console.log('');
    console.log('runtime errors captured: ' + errors.length +
      (errors.length ? ' (detail below; errors on stages that ultimately PASSED' +
        ' were transient — seen on attempt 1, absent on the 60s re-check)' : ''));
    errors.forEach((e) => console.log('  [stage ' + e.stage + '] ' + e.kind + ': ' + e.text));
    console.log('noise filtered (CDN/favicon/aborted): ' + noise.length +
      (noise.length ? ' — first: ' + noise[0] : ''));
    console.log('screenshots: ' + (shots.length ? shots.join(', ') : '(none)'));
    console.log('total runtime: ' + ((Date.now() - t0All) / 1000).toFixed(1) + 's');
    const allPass = results.length === (to - from + 1) && results.every((r) => r.pass);
    console.log(allPass
      ? 'PLAYTHROUGH CHECK PASSED — stages ' + from + '..' + to + ' all verified end-to-end'
      : 'PLAYTHROUGH CHECK FAILED (' + findings.length + ' finding(s))');
  }

  try { await browser.close(); } catch (e) { /* already gone */ }
  server.close();
  process.exit(results.every((r) => r.pass) && results.length === (to - from + 1) ? 0 : 1);
})().catch((err) => {
  console.error('HARNESS ERROR:', (err && (err.stack || err.message)) || err);
  process.exit(1);
});