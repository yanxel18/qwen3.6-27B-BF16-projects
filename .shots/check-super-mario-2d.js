// Smoke test for super-mario-2d.html: boot card, canvas pixel probes, move,
// jump, coin pickup, ?-block bump, goomba stomp, mushroom power-up, hidden
// 1-up, timer tick, death/respawn, flagpole clear. Screenshots to screenshots/.
const puppeteer = require('puppeteer-core');
const path = require('path');
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hardTimer = setTimeout(() => {
  console.error('HARD TIMEOUT');
  process.exit(2);
}, 150000);
let failed = false;
function check(label, ok, extra) {
  console.log('  ' + (ok ? 'OK  ' : 'FAIL') + ' ' + label + (extra ? '  ' + extra : ''));
  if (!ok) failed = true;
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--force-color-profile=srgb'],
  });
  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  await page
    .goto(fileUrl(path.join(REPO, 'super-mario-2d.html')), { waitUntil: 'load' })
    .catch((e) => errors.push('goto: ' + e.message));
  await sleep(1500);

  const state = () => page.evaluate(() => window.gameDebug.state);
  const counts = () => page.evaluate(() => window.gameDebug.counts());
  async function waitState(want, timeout) {
    const t0 = Date.now();
    while (Date.now() - t0 < (timeout || 12000)) {
      const st = await state();
      if (st === want) return st;
      await sleep(60);
    }
    return await state();
  }
  async function poll(fn, arg, timeout) {
    const t0 = Date.now();
    while (Date.now() - t0 < (timeout || 6000)) {
      if (await page.evaluate(fn, arg)) return true;
      await sleep(60);
    }
    return false;
  }
  const pixel = (x, y) =>
    page.evaluate((px, py) => {
      const c = document.getElementById('game');
      const d = c.getContext('2d').getImageData(px, py, 1, 1).data;
      return [d[0], d[1], d[2]];
    }, x, y);
  // items walk once emerged, so snap the player onto them until collected
  async function chaseItem(want, lv0, timeout) {
    const t0 = Date.now();
    while (Date.now() - t0 < (timeout || 6000)) {
      const got = await page.evaluate((w, lv) => {
        const d = window.gameDebug;
        const it = d.items.find((i) => i.alive);
        if (it) d.teleport(it.x / 16, it.y / 16);
        const c = d.counts();
        return w === 'big' ? c.big : c.lives > lv;
      }, want, lv0);
      if (got) return true;
      await sleep(80);
    }
    return false;
  }

  // ---- boot ----
  const boot = await page.evaluate(() => ({
    cw: document.getElementById('game').width,
    ch: document.getElementById('game').height,
    dbg: !!window.gameDebug,
    state: window.gameDebug ? window.gameDebug.state : null,
  }));
  console.log('boot: ' + JSON.stringify(boot));
  check('canvas is 256x240 (NES res)', boot.cw === 256 && boot.ch === 240);
  check('debug hooks present', boot.dbg);
  check('starts on world card', boot.state === 'card');
  const cardPx = await pixel(10, 10);
  check('card renders black', cardPx[0] < 20 && cardPx[1] < 20 && cardPx[2] < 20,
    cardPx.join(','));
  await page.screenshot({ path: path.join(OUT, 'super-mario-2d-card.png') });

  // ---- into play ----
  await page.evaluate(() => window.gameDebug.advance());
  check('card advances to play', (await waitState('play')) === 'play');
  await sleep(400);
  const sky = await pixel(20, 60);
  const gnd = await pixel(200, 230);
  check('sky renders NES blue', sky[2] > 200 && sky[0] > 60 && sky[0] < 140, sky.join(','));
  check('ground renders brick orange', gnd[0] > 150 && gnd[2] < 90, gnd.join(','));
  await page.screenshot({ path: path.join(OUT, 'super-mario-2d-play.png') });

  // ---- movement ----
  const x0 = (await counts()).px;
  await page.evaluate(() => window.gameDebug.setInput('right', true));
  const moved = await poll(() => window.gameDebug.counts().px > 44, 5000);
  await page.screenshot({ path: path.join(OUT, 'super-mario-2d-run.png') });
  await page.evaluate(() => window.gameDebug.setInput('right', false));
  check('runs right', moved, `x ${x0} -> ` + (await counts()).px);

  // ---- jump ----
  await poll(() => window.gameDebug.player.onGround, 3000);
  const yBefore = (await counts()).py;
  await page.evaluate(() => window.gameDebug.setInput('jump', true));
  await sleep(200);
  const air = await counts();
  await page.evaluate(() => window.gameDebug.setInput('jump', false));
  check('jump leaves the ground', air.py < yBefore - 8 && !air.dead,
    `y ${yBefore} -> ${air.py}`);
  check('lands again', await poll(() => window.gameDebug.player.onGround, 5000));

  // ---- coin pickup ----
  await page.evaluate(() => window.gameDebug.teleport(53, 5));
  check('coin collected', await poll(() => window.gameDebug.counts().coins > 0, 4000),
    'coins ' + (await counts()).coins);

  // ---- ? block bump ----
  await page.evaluate(() => window.gameDebug.teleport(16, 11));
  await poll(() => window.gameDebug.player.onGround, 3000);
  await page.evaluate(() => window.gameDebug.setInput('jump', true));
  await sleep(400);
  await page.evaluate(() => window.gameDebug.setInput('jump', false));
  const bumped = await poll(
    () => window.gameDebug.grid[9][16] === 'X' && window.gameDebug.counts().score >= 200,
    4000
  );
  check('? block bumps to used + pays coin', bumped, 'score ' + (await counts()).score);

  // ---- goomba stomp ----
  const gi = await page.evaluate(() => {
    const e = window.gameDebug.enemies.find((e) => e.t === 'goomba' && e.alive);
    return window.gameDebug.enemies.indexOf(e);
  });
  const aliveBefore = (await counts()).alive;
  await page.evaluate((i) => {
    const e = window.gameDebug.enemies[i];
    window.gameDebug.teleport(e.x / 16, (e.y - 40) / 16);
  }, gi);
  const stomped = await poll(
    (before) => window.gameDebug.counts().alive < before,
    aliveBefore,
    5000
  );
  check('stomp defeats a goomba', stomped,
    `alive ${aliveBefore} -> ` + (await counts()).alive);

  // ---- mushroom power-up ----
  await page.evaluate(() => window.gameDebug.teleport(60, 11));
  await poll(() => window.gameDebug.player.onGround, 3000);
  await page.evaluate(() => window.gameDebug.setInput('jump', true));
  await sleep(400);
  await page.evaluate(() => window.gameDebug.setInput('jump', false));
  const itemOut = await poll(() => window.gameDebug.counts().items > 0, 4000);
  check('mushroom emerges from ? block', itemOut);
  check('mushroom makes mario big', await chaseItem('big', 0, 6000));
  await sleep(300);
  await page.screenshot({ path: path.join(OUT, 'super-mario-2d-big.png') });

  // ---- hidden 1-up block ----
  const livesBefore = (await counts()).lives;
  await page.evaluate(() => window.gameDebug.teleport(74, 11));
  await poll(() => window.gameDebug.player.onGround, 3000);
  await page.evaluate(() => window.gameDebug.setInput('jump', true));
  await sleep(400);
  await page.evaluate(() => window.gameDebug.setInput('jump', false));
  const hiddenOut = await poll(() => window.gameDebug.grid[9][74] === 'X', 4000);
  check('hidden 1-up block reveals', hiddenOut);
  check('1-up adds a life', await chaseItem('lives', livesBefore, 6000),
    `lives ${livesBefore} -> ` + (await counts()).lives);

  // ---- timer ticks ----
  const t1 = (await counts()).time;
  await sleep(1200);
  const t2 = (await counts()).time;
  check('clock counts down', t2 < t1, `${t1} -> ${t2}`);

  // ---- death + respawn ----
  const lv = (await counts()).lives;
  // mario is big here: first hit shrinks, second kills
  await page.evaluate(() => {
    const d = window.gameDebug;
    d.hurt();
    if (!d.counts().dead) d.hurt();
  });
  check('small mario dies on hit', (await waitState('dying', 3000)) === 'dying');
  const respawned = await poll(() => ['card', 'play'].includes(window.gameDebug.state), 8000);
  check('respawns after death', respawned, 'state ' + (await state()));
  check('life lost', (await counts()).lives === lv - 1, `lives ${lv} -> ` + (await counts()).lives);

  // ---- flagpole clear ----
  await page.evaluate(() => {
    if (window.gameDebug.state === 'card') window.gameDebug.advance();
  });
  await waitState('play', 6000);
  await page.evaluate(() => window.gameDebug.teleport(158, 11));
  await page.evaluate(() => window.gameDebug.setInput('right', true));
  check('flagpole starts the clear', (await waitState('clear', 12000)) === 'clear');
  await page.evaluate(() => window.gameDebug.setInput('right', false));
  await page.screenshot({ path: path.join(OUT, 'super-mario-2d-clear.png') });

  check('no page/console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  clearTimeout(hardTimer);
  await browser.close();
  console.log(failed ? 'RESULT: FAIL' : 'RESULT: PASS');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('Execution Error: ' + (e && e.message));
  process.exit(1);
});