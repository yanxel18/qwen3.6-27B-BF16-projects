// Smoke test for super-mario-3d.html: boot, render state, move, jump,
// coin pickup, stomp, pause, and a full 3-stage playthrough to the win card.
// Asserts RENDER state (visible meshes / live counts), not just game logic.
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
const isNetNoise = (s) =>
  /net::|Failed to load resource|fonts\.googleapis|fonts\.gstatic|ERR_/i.test(s);

(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--use-gl=swiftshader', '--force-color-profile=srgb'],
  });
  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  await page
    .goto(fileUrl(path.join(REPO, 'super-mario-3d.html')), { waitUntil: 'load' })
    .catch((e) => errors.push('goto: ' + e.message));
  await sleep(3200);

  const dbg = () => page.evaluate(() => window.gameDebug);
  const state = () => page.evaluate(() => window.gameDebug.state);
  // Headless swiftshader runs ~15 fps and the game caps dt at 33 ms, so game
  // time advances at roughly half real time — poll for states, never sleep blindly.
  async function waitState(want, timeout) {
    const t0 = Date.now();
    while (Date.now() - t0 < (timeout || 15000)) {
      const st = await state();
      if (st === want) return st;
      await sleep(60);
    }
    return await state();
  }

  // ---- boot ----
  const boot = await page.evaluate(() => ({
    three: typeof THREE !== 'undefined' ? THREE.REVISION : null,
    cdnfail: !document.getElementById('cdnfail').classList.contains('hidden'),
    state: window.gameDebug ? window.gameDebug.state : null,
    menu: !document.getElementById('menu').classList.contains('hidden'),
  }));
  console.log('boot: ' + JSON.stringify(boot));
  check('three.js loaded', !!boot.three, 'r' + boot.three);
  check('no CDN failure screen', !boot.cdnfail);
  check('starts in menu', boot.state === 'menu' && boot.menu);
  await page.screenshot({ path: path.join(OUT, 'super-mario-menu.png') });

  // ---- render state on the menu backdrop (stage 1 is built live) ----
  const c0 = await page.evaluate(() => window.gameDebug.counts());
  console.log('menu counts: ' + JSON.stringify(c0));
  check('solids built', c0.solids > 20, 'n=' + c0.solids);
  check('coins built', c0.coinsTotal > 10, 'n=' + c0.coinsTotal);
  check('enemies built', c0.enemies > 3, 'n=' + c0.enemies);
  check('decorations instanced', c0.decorChildren > 5, 'n=' + c0.decorChildren);
  check('player mesh present', c0.playerVisible === true);

  // ---- start stage 1 ----
  await page.evaluate(() => window.gameDebug.start(0));
  await waitState('play');
  check('reaches play state', (await state()) === 'play', await state());
  check(
    'HUD visible',
    await page.evaluate(() => !document.getElementById('hud').classList.contains('hidden'))
  );

  // ---- move right ----
  const x0 = await page.evaluate(() => window.gameDebug.player.x);
  await page.evaluate(() => window.gameDebug.setInput('right', true));
  await sleep(520);
  await page.evaluate(() => window.gameDebug.setInput('right', false));
  const x1 = await page.evaluate(() => window.gameDebug.player.x);
  check('moves right', x1 > x0 + 1, `x ${x0.toFixed(2)} -> ${x1.toFixed(2)}`);

  // ---- jump ----
  await sleep(400); // settle on the ground
  const yBefore = await page.evaluate(() => window.gameDebug.player.y);
  await page.evaluate(() => window.gameDebug.setInput('jump', true));
  await sleep(160);
  const air = await page.evaluate(() => ({
    y: window.gameDebug.player.y,
    grounded: window.gameDebug.player.onGround,
  }));
  await page.evaluate(() => window.gameDebug.setInput('jump', false));
  check('jump leaves the ground', air.y > yBefore + 0.4 && !air.grounded,
    `y ${yBefore.toFixed(2)} -> ${air.y.toFixed(2)}`);
  // poll for landing — hang time stretches under headless time dilation
  let landed = false;
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 5000) {
      if (await page.evaluate(() => window.gameDebug.player.onGround)) { landed = true; break; }
      await sleep(60);
    }
  }
  check('lands again', landed);
  await page.screenshot({ path: path.join(OUT, 'super-mario-play.png') });

  // ---- coin pickup (teleport onto the first coin, let overlap collect it) ----
  const coinBefore = await page.evaluate(() => window.gameDebug.G.coins);
  const coinPos = await page.evaluate(() => {
    const c = window.gameDebug.stageData.coins.find((c) => !c.got);
    return c ? [c.x, c.y] : null;
  });
  check('a coin exists to grab', !!coinPos, JSON.stringify(coinPos));
  if (coinPos) {
    await page.evaluate((p) => window.gameDebug.teleport(p[0], p[1]), coinPos);
    let got = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 3000) {
      if ((await page.evaluate(() => window.gameDebug.G.coins)) > coinBefore) { got = true; break; }
      await sleep(50);
    }
    check('coin collected', got, `coins ${coinBefore} -> ${await page.evaluate(() => window.gameDebug.G.coins)}`);
  }

  // ---- bump a ? block from the ground (jump-reachability regression) ----
  const bump = await page.evaluate(() => {
    const d = window.gameDebug;
    const b = d.stageData.blocks.find((b) => b.type === 'q' && !b.used);
    if (!b) return null;
    d.teleport(b.x + 0.5, 0);
    return b.x;
  });
  check('a ? block exists to bump', bump !== null, 'x=' + bump);
  if (bump !== null) {
    await page.evaluate(() => window.gameDebug.setInput('jump', true));
    let used = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 3000) {
      if (await page.evaluate(() => window.gameDebug.stageData.blocks.some((b) => b.used))) { used = true; break; }
      await sleep(50);
    }
    await page.evaluate(() => window.gameDebug.setInput('jump', false));
    check('held jump bumps a ? block from the ground', used);
  }

  // ---- stomp a goomba (freeze it, drop the player on its head) ----
  const stomp = await page.evaluate(() => {
    const d = window.gameDebug;
    const e = d.enemies.find((e) => e.alive && e.type === 'goomba');
    if (!e) return null;
    e.dir = 0; // freeze patrol for a deterministic drop
    d.teleport(e.x, e.y + 3);
    return { aliveBefore: d.counts().enemiesAlive };
  });
  check('a goomba exists to stomp', !!stomp);
  if (stomp) {
    let stomped = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 4000) {
      const alive = await page.evaluate(() => window.gameDebug.counts().enemiesAlive);
      if (alive < stomp.aliveBefore) { stomped = true; break; }
      await sleep(50);
    }
    check('stomp defeats a goomba', stomped,
      `alive ${stomp.aliveBefore} -> ${await page.evaluate(() => window.gameDebug.counts().enemiesAlive)}`);
  }

  // ---- pause / resume ----
  await page.evaluate(() => window.gameDebug.pause());
  await sleep(120);
  check('pauses', (await state()) === 'pause', await state());
  await page.evaluate(() => window.gameDebug.pause());
  await sleep(120);
  check('resumes', (await state()) === 'play', await state());

  // ---- play through all three stages via the flag ----
  async function clearCurrentStage() {
    await page.evaluate(() => {
      const d = window.gameDebug;
      d.teleport(d.stageData.flagX, 2);
    });
    const t0 = Date.now();
    while (Date.now() - t0 < 9000) {
      const st = await state();
      if (st === 'clear' || st === 'win') return st;
      await sleep(60);
    }
    return await state();
  }
  async function toNextStage() {
    await page.evaluate(() => window.gameDebug.advance());
    await waitState('play');
  }

  let st = await clearCurrentStage();
  check('stage 1 clears at the flag', st === 'clear', st);
  await toNextStage();
  check(
    'stage 2 loads',
    (await page.evaluate(() => window.gameDebug.G.stage)) === 1 && (await state()) === 'play',
    'stage=' + (await page.evaluate(() => window.gameDebug.G.stage)) + ' state=' + (await state())
  );
  // spawn invuln flickers the player group for ~1 game-second after each stage
  // load; wait it out so the shot can't catch a flicker-hidden frame
  {
    const t1 = Date.now();
    while (Date.now() - t1 < 6000) {
      const inv = await page.evaluate(() => window.gameDebug.player.invuln);
      if (!(inv > 0)) break;
      await sleep(60);
    }
  }
  await page.screenshot({ path: path.join(OUT, 'super-mario-cave.png') });

  st = await clearCurrentStage();
  check('stage 2 clears at the flag', st === 'clear', st);
  await toNextStage();
  check(
    'stage 3 loads',
    (await page.evaluate(() => window.gameDebug.G.stage)) === 2 && (await state()) === 'play',
    'stage=' + (await page.evaluate(() => window.gameDebug.G.stage)) + ' state=' + (await state())
  );

  st = await clearCurrentStage();
  check('stage 3 wins the game', st === 'win', st);
  check(
    'win card shown',
    await page.evaluate(() => !document.getElementById('msg').classList.contains('hidden'))
  );
  await sleep(250);
  await page.screenshot({ path: path.join(OUT, 'super-mario-win.png') });

  await browser.close();
  clearTimeout(hardTimer);
  const real = errors.filter((e) => !isNetNoise(e));
  console.log(real.length ? 'errors:\n' + real.join('\n') : 'no page/console errors');
  if (real.length) failed = true;
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('SCRIPT ERROR:', e);
  process.exit(2);
});