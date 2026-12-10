// MEGA-CORE 10 — Milestone 2-5 verification: headless gameplay smoke test.
// Drives the real index.html in headless Chrome and exercises the whole
// pipeline: Title -> Select -> Shop -> Game scene routing, movement / jump /
// dash / charge / char swap, pickups, pause menu, boss WARNING + defeat flow,
// mid-boss (Goliath), omega phase 2 and the weapon / ending Victory screens.
// Zero console / pageerror tolerance; canvas screenshots as visual proof.
// Usage: node megaman/verify/check-m2.js
'use strict';

const puppeteer = require('../../.shots/node_modules/puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8472;
const CHROME =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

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

(async () => {
  const server = await serve();
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      '--no-proxy-server',
      '--disable-gpu',
      '--window-size=800,500',
      '--autoplay-policy=no-user-gesture-required'
    ]
  });

  const errors = [];
  const fails = [];
  const shots = [];
  function check (cond, msg) { if (!cond) fails.push(msg); }

  const page = await browser.newPage();
  await page.setViewport({ width: 800, height: 500 });
  // offline box: abort CDN hosts so index.html falls through to its vendored
  // phaser.min.js immediately instead of burning proxy timeouts
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    if (req.url().indexOf('http://127.0.0.1:' + PORT) === 0) req.continue();
    else req.abort();
  });
  page.on('console', (msg) => {
    const text = msg.text();
    const loc = (msg.location() && msg.location().url) || '';
    const noise = /favicon|cdnjs\.cloudflare|jsdelivr/i.test(text + loc);
    if (msg.type() === 'error' && !noise) {
      errors.push('console.error: ' + text + ' ' + loc);
    }
  });
  page.on('pageerror', (err) => errors.push('pageerror: ' + (err.stack || err.message)));

  async function shot (name) {
    const canvas = await page.$('canvas');
    if (canvas) {
      const p = path.join(__dirname, name);
      await canvas.screenshot({ path: p });
      shots.push(name);
    }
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
  async function gs () {
    return page.evaluate(() => {
      const s = window.MCG.game.scene.getScene('Game');
      if (!s || !s.scene.isActive()) return null;
      const p = s.player;
      const projs = [];
      s.projectiles.children.each((q) => { if (!q.dead) projs.push(q.dmg); });
      const b = s.boss;
      return {
        x: p.x, y: p.y, vx: p.body.velocity.x, vy: p.body.velocity.y, dead: !!p.deadState,
        char: p.char, tex: p.texture.key, projs, weapon: p.activeWeapon,
        pickups: s.pickups.getChildren().filter((q) => !q.dead)
          .map((q) => ({ kind: q.kind, x: Math.round(q.x), y: Math.round(q.y) })),
        paused: !!s.paused, bossFight: !!s.bossFight, midbossFight: !!s.midbossFight,
        bossId: s.stage.boss ? s.stage.boss.id : null,
        midId: s.stage.midboss ? s.stage.midboss.id : null,
        boss: b ? {
          state: b.state, hp: b.hp, maxHp: b.maxHp, dead: !!b.dead,
          phase: b.phase || 0, isMid: !!b.isMidboss, vuln: b.vulnerable === true
        } : null,
        save: JSON.parse(JSON.stringify(window.MCG.Save.data))
      };
    });
  }
  async function victoryData () {
    return page.evaluate(() => {
      const v = window.MCG.game.scene.getScene('Victory');
      if (!v || !v.scene.isActive()) return null;
      return { mode: v.modeData && v.modeData.mode, weapon: v.modeData && v.modeData.weapon };
    });
  }
  // a 0ms press can land between two game frames and be missed by JustDown
  // edge detection; hold briefly like a human tap would
  async function tap (key) {
    await page.keyboard.down(key);
    await sleep(70);
    await page.keyboard.up(key);
  }
  async function goto (url) {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction('window.MCG && window.MCG.game && window.MCG.game.scene', { timeout: 15000 });
  }
  async function waitBossAwake () {
    for (let i = 0; i < 40; i++) {
      const s = await gs();
      if (s && s.boss && s.boss.state !== 'intro') return s;
      await sleep(150);
    }
    return gs();
  }
  async function killBoss (type) {
    return page.evaluate((t) => {
      const s = window.MCG.game.scene.getScene('Game');
      if (!s || !s.boss) return 'noboss';
      return s.boss.takeDamage(99999, { type: t || 'buster' }, s);
    }, type);
  }
  // Goliath's cockpit is only vulnerable in the window after an attack
  // (Boss.js openCockpit); kill inside that window or takeDamage is immune.
  async function waitVuln (timeoutMs) {
    const t0 = Date.now();
    while (Date.now() - t0 < (timeoutMs || 15000)) {
      const s = await gs();
      if (s && s.boss && s.boss.vuln === true) return s;
      await sleep(100);
    }
    return gs();
  }
  async function teleport (x) {
    return page.evaluate((px) => {
      const s = window.MCG.game.scene.getScene('Game');
      s.player.body.reset(px, s.player.y);
    }, x);
  }

  try {
    /* ---------- PART A: scene routing + core mechanics (stage 1) ---------- */
    await goto(`http://127.0.0.1:${PORT}/index.html`);
    await waitForScene('Title');
    await sleep(600);
    await shot('m2-01-title.png');

    await tap('Enter');
    await waitForScene('Select');
    await sleep(400);
    await shot('m2-02-select.png');

    await tap('Tab');
    await waitForScene('Shop');
    await sleep(300);
    await shot('m2-03-shop.png');
    await tap('Escape');
    await waitForScene('Select');

    await tap('Enter');
    await waitForScene('Game');
    await sleep(500);

    // walk right
    const before = await gs();
    await page.keyboard.down('ArrowRight');
    await sleep(500);
    await page.keyboard.up('ArrowRight');
    await sleep(120);
    const after = await gs();
    check(after.x - before.x > 8, 'walk right: moved ' + (after.x - before.x).toFixed(1) + 'px');

    // jump: leaves the ground and comes back down
    const gy = after.y;
    await tap('Space');
    let minY = gy;
    for (let i = 0; i < 14; i++) {
      const s = await gs();
      if (s) minY = Math.min(minY, s.y);
      await sleep(35);
    }
    check(minY < gy - 10, 'jump: apex only ' + (gy - minY).toFixed(1) + 'px above ground');
    await sleep(700);
    const landed = await gs();
    check(Math.abs(landed.y - gy) < 8, 'jump: did not land back on ground');

    // dash: velocity spike well above run speed
    let maxVx = 0;
    await page.keyboard.down('Shift');
    for (let i = 0; i < 10; i++) {
      const s = await gs();
      if (s) maxVx = Math.max(maxVx, Math.abs(s.vx));
      await sleep(25);
    }
    await page.keyboard.up('Shift');
    check(maxVx >= 200, 'dash: peak |vx| only ' + maxVx.toFixed(0));

    // instrument spawnProjectile: pellets can die within a frame (wall /
    // enemy hit), so "a shot is in flight N ms later" is the wrong contract.
    // We assert the input produced a spawn instead.
    await page.evaluate(() => {
      window.__shotLog = [];
      const orig = window.spawnProjectile;
      window.spawnProjectile = function (scene, x, y, opts) {
        window.__shotLog.push({ type: opts.type, dmg: opts.dmg, owner: opts.owner });
        return orig.apply(this, arguments);
      };
    });
    const clearShots = () => page.evaluate(() => { window.__shotLog.length = 0; });
    const getShots = () => page.evaluate(() => window.__shotLog.slice());
    // in-flight contract: a fired shot must actually travel with velocity
    // applied. Spawn-log alone hid the physics-group body-replacement bug
    // (pellets spawned with vx 0 and fell to their doom).
    async function liveShot (timeoutMs) {
      const t0 = Date.now();
      while (Date.now() - t0 < (timeoutMs || 400)) {
        const live = await page.evaluate(() => {
          const sc = window.MCG.game.scene.getScene('Game');
          return sc.projectiles.getChildren()
            .filter((q) => !q.dead && q.owner === 'player' && q.body &&
              Math.abs(q.body.velocity.x) > 100)
            .map((q) => ({ type: q.type, vx: Math.round(q.body.velocity.x), dmg: q.dmg }));
        });
        if (live.length) return live;
        await sleep(40);
      }
      return [];
    }

    // tap fire spawns a pellet
    await clearShots();
    await page.keyboard.down('KeyX');
    await sleep(120);
    await page.keyboard.up('KeyX');
    await sleep(100);
    const p1 = await gs();
    const fly1 = await liveShot(500);
    const raw1 = await page.evaluate(() => window.__shotLog.slice());
    const shots1 = raw1.filter((s) => s.owner === 'player');
    check(shots1.length > 0, 'tap fire: no projectile spawned (char=' + p1.char +
      ' weapon=' + p1.weapon + ' projs=' + JSON.stringify(p1.projs) +
      ' raw=' + JSON.stringify(raw1) + ' fly=' + JSON.stringify(fly1) + ')');
    check(fly1.some((s) => s.type === 'buster' && Math.abs(s.vx) > 100),
      'tap fire: buster pellet not in flight: ' + JSON.stringify(fly1));

    // charge >=600ms then release -> charged shot (dmg 2+)
    await clearShots();
    await page.keyboard.down('KeyX');
    await sleep(800);
    await page.keyboard.up('KeyX');
    await sleep(120);
    const p2 = await gs();
    const shots2 = (await getShots()).filter((s) => s.owner === 'player');
    check(shots2.some((s) => s.dmg >= 2), 'charge: no charged shot (dmg>=2), log=' +
      JSON.stringify(shots2) + ' projs=' + JSON.stringify(p2.projs));
    const fly2 = await liveShot(500);
    check(fly2.some((s) => (s.type === 'charge1' || s.type === 'charge2') &&
      s.dmg >= 2 && Math.abs(s.vx) > 100),
      'charge: charged shot not in flight: ' + JSON.stringify(fly2));

    // char swap Q
    const char0 = (await gs()).char;
    await tap('KeyQ');
    await sleep(1000);
    const char1 = (await gs()).char;
    check(char1 !== char0, 'char swap: char stayed ' + char0);

    // pause toggle
    await tap('Enter');
    await sleep(200);
    check((await gs()).paused === true, 'pause: Enter did not pause');
    await shot('m2-04-pause.png');
    await tap('Enter');
    await sleep(200);
    check((await gs()).paused === false, 'pause: Enter did not resume');

    // heart tank pickup — teleport onto the live special wherever it rests
    // (placed hearts can bob, settle or drift after spawn; hard-coded tiles
    //  went stale whenever a special fell into a gap)
    const hearts = (await gs()).pickups.filter((q) => q.kind === 'heart');
    check(hearts.length > 0, 'pickup: no heart special present in world');
    if (hearts.length) {
      await page.evaluate((h) => {
        const s = window.MCG.game.scene.getScene('Game');
        s.player.body.reset(h.x, h.y);
      }, hearts[0]);
      await sleep(500);
    }
    check((await gs()).save.hearts >= 1, 'pickup: heart tank not collected');
    await shot('m2-05-gameplay.png');

    // pit fall: below the map floor must kill, spend a life and respawn at
    // the checkpoint (physics bounds used to catch the player off-screen)
    const livesBefore = (await gs()).save.lives;
    await page.evaluate(() => {
      const s = window.MCG.game.scene.getScene('Game');
      s.player.body.reset(s.player.x, s.worldHeightPx + 80);
    });
    await sleep(1500);
    const afterFall = await gs();
    check(afterFall.dead === false && afterFall.save.lives === livesBefore - 1,
      'pit fall: life not spent / still dead (lives=' + afterFall.save.lives +
      ' expected=' + (livesBefore - 1) + ' dead=' + afterFall.dead + ')');
    check(afterFall.x < 100 && afterFall.y < 200,
      'pit fall: did not respawn at checkpoint, at ' +
      Math.round(afterFall.x) + ',' + Math.round(afterFall.y));

    /* ---------- PART B: boss WARNING + defeat -> WEAPON GET (stage 1) ---------- */
    await goto(`http://127.0.0.1:${PORT}/index.html?stage=1`);
    await waitForScene('Game');
    await sleep(400);
    const trig = await page.evaluate(() => window.MCG.game.scene.getScene('Game').stage.boss.triggerX);
    await teleport(trig + 8);
    await sleep(400);
    check((await gs()).bossFight === true, 'boss: crossing triggerX did not start the fight');
    await sleep(1200);
    await shot('m2-06-boss-warning.png');
    await waitBossAwake();
    await sleep(400);
    await shot('m2-07-boss.png');
    const killRes = await killBoss();
    check(killRes === 'die', 'boss: takeDamage did not return "die" (' + killRes + ')');
    await waitForScene('Victory', 9000);
    const vData = await victoryData();
    check(vData && vData.mode === 'weapon' && vData.weapon === 'magma',
      'victory: expected weapon/magma screen, got ' + JSON.stringify(vData));
    const wep = await page.evaluate(() => ({
      weapons: window.MCG.Save.data.weapons, defeated: window.MCG.Save.data.defeated
    }));
    check(wep.weapons.indexOf('magma') >= 0, 'reward: magma weapon not granted');
    check(wep.defeated.indexOf('flame') >= 0, 'reward: flame not marked defeated');
    await shot('m2-08-weapon-get.png');
    await tap('Enter');
    await waitForScene('Select');

    /* ---------- PART C: fortress mid-boss + guardian (stage 9) ---------- */
    await goto(`http://127.0.0.1:${PORT}/index.html?stage=9`);
    await waitForScene('Game');
    await sleep(400);
    const mtrig = await page.evaluate(() => window.MCG.game.scene.getScene('Game').stage.midboss.triggerX);
    await teleport(mtrig + 8);
    await sleep(300);
    check((await gs()).midbossFight === true, 'midboss: trigger did not start the fight');
    await sleep(1500);
    const mid = await gs();
    check(mid.boss && mid.boss.isMid && mid.midId === 'goliath',
      'midboss: goliath did not spawn, got ' + JSON.stringify(mid.boss));
    await shot('m2-09-midboss.png');
    await waitBossAwake();
    await waitVuln();
    const mKill = await killBoss();
    check(mKill === 'die', 'midboss: goliath takeDamage returned ' + mKill);
    await sleep(1800);
    const afterMid = await gs();
    check(afterMid && afterMid.save.goliathDown === true, 'midboss: goliathDown not set');
    check(afterMid.midbossFight === false, 'midboss: fight flag stuck');
    check((await activeScenes()).indexOf('Game') >= 0, 'midboss: scene left Game after mid-boss');

    const btrig = await page.evaluate(() => window.MCG.game.scene.getScene('Game').stage.boss.triggerX);
    await teleport(btrig + 8);
    await sleep(400);
    check((await gs()).bossFight === true, 'boss: guardian trigger did not start the fight');
    await sleep(1200);
    await waitBossAwake();
    const gKill = await killBoss();
    check(gKill === 'die', 'boss: guardian takeDamage returned ' + gKill);
    await sleep(2200);
    const afterG = await gs();
    check(afterG && afterG.save.defeated.indexOf('guardian') >= 0, 'boss: guardian not marked defeated');
    check(afterG && afterG.save.weapons.length === wep.weapons.length,
      'boss: guardian should not drop a master weapon');

    /* ---------- PART D: omega phase 2 + ending (stage 10) ---------- */
    await goto(`http://127.0.0.1:${PORT}/index.html?stage=10`);
    await waitForScene('Game');
    await sleep(400);
    const otrig = await page.evaluate(() => window.MCG.game.scene.getScene('Game').stage.boss.triggerX);
    await teleport(otrig + 8);
    await sleep(400);
    check((await gs()).bossFight === true, 'omega: trigger did not start the fight');
    await sleep(1400);
    await waitBossAwake();
    await shot('m2-10-omega.png');
    await killBoss();
    await sleep(400);
    const ph2 = await gs();
    check(ph2.boss && ph2.boss.hp > 0 && ph2.boss.phase === 2,
      'omega: phase 2 not entered (hp=' + (ph2.boss && ph2.boss.hp) + ' phase=' + (ph2.boss && ph2.boss.phase) + ')');
    await waitBossAwake();
    // phase 2 core only accepts glitch / slash sources (Omega.takeDamage)
    await killBoss('glitch');
    // the despawn explosion sequence (~1.0s of ticks) runs before the save
    // flag lands; poll instead of guessing a fixed sleep
    await page.waitForFunction('window.MCG.Save.data.omegaDown === true', { timeout: 6000 })
      .catch(() => {});
    check((await gs()).save.omegaDown === true, 'omega: omegaDown not set');
    await waitForScene('Victory', 9000);
    const vEnd = await victoryData();
    check(vEnd && vEnd.mode === 'ending', 'victory: expected ending screen, got ' + JSON.stringify(vEnd));
    await sleep(600);
    await shot('m2-11-ending.png');
    await tap('Enter');
    await waitForScene('Select');

    /* ---------- verdict ---------- */
    errors.forEach((e) => console.log('  RUNTIME ' + e));
    fails.forEach((f) => console.log('  FAIL ' + f));
    console.log('screenshots: ' + shots.join(', '));
    const ok = fails.length === 0 && errors.length === 0;
    console.log(ok
      ? 'M2 CHECK PASSED — routing, mechanics, boss/midboss/omega flow, rewards and victory screens all verified'
      : `M2 CHECK FAILED (${fails.length} assertion failures, ${errors.length} runtime errors)`);
    await browser.close();
    server.close();
    process.exit(ok ? 0 : 1);
  } catch (err) {
    console.error('M2 CHECK ERROR:', err.message);
    errors.forEach((e) => console.log('  ' + e));
    fails.forEach((f) => console.log('  ' + f));
    try {
      console.log('active scenes at crash: ' + JSON.stringify(await activeScenes()));
    } catch (e) { /* page gone */ }
    try { await page.screenshot({ path: path.join(__dirname, 'm2-crash.png') }); } catch (e) {}
    try { await browser.close(); } catch (e) {}
    server.close();
    process.exit(1);
  }
})();