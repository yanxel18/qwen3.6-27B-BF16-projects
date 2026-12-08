// temp headless smoke test for pac-3d.html — deleted after use
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const { PNG } = require('pngjs');

const CHROME =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = p => 'file:///' + p.replace(/\\/g, '/');
const sleep = ms => new Promise(r => setTimeout(r, ms));

let failed = false;
function check(label, ok, extra) {
  console.log('  ' + (ok ? 'OK  ' : 'FAIL') + ' ' + label + (extra ? '  ' + extra : ''));
  if (!ok) failed = true;
}
function notBlack(file) {
  const p = path.join(OUT, file);
  if (!fs.existsSync(p)) return { exists: false };
  const img = PNG.sync.read(fs.readFileSync(p));
  let sum = 0, n = 0, max = 0;
  for (let y = 0; y < img.height; y += 3) {
    for (let x = 0; x < img.width; x += 3) {
      const i = (y * img.width + x) * 4;
      const lum = 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2];
      sum += lum; n++;
      if (lum > max) max = lum;
    }
  }
  return { exists: true, avg: sum / n, max };
}

(async () => {
  const errors = [];
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--force-color-profile=srgb', '--hide-scrollbars', '--mute-audio'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  console.log('== pac-3d smoke ==');
  await page.goto(fileUrl(path.join(REPO, 'pac-3d.html')), { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('window.__pacBooted === true', { timeout: 60000 });
  console.log('  module booted (three.js loaded from CDN)');
  await sleep(3000); // scene build + attract mode settling

  // --- title state ---
  const titleVisible = await page.evaluate(() =>
    !document.getElementById('titleScr').classList.contains('hidden'));
  check('title screen shown', titleVisible);
  const cdnfail = await page.evaluate(() =>
    document.getElementById('cdnfail').style.display === 'flex');
  check('no CDN failure overlay', !cdnfail);
  await page.screenshot({ path: path.join(OUT, 'pacman3d-title.png') });
  let s = notBlack('pacman3d-title.png');
  check('title frame rendered', s.exists && s.avg > 6 && s.max > 60, 'avg ' + (s.avg || 0).toFixed(1) + ' max ' + (s.max || 0));

  // --- start game ---
  await page.keyboard.press('Enter');
  await sleep(600);
  const st1 = await page.evaluate(() => ({
    hudOn: document.getElementById('hud').classList.contains('on'),
    titleHidden: document.getElementById('titleScr').classList.contains('hidden'),
    ready: document.getElementById('readyMsg').classList.contains('on'),
  }));
  check('HUD on after start', st1.hudOn);
  check('title hidden after start', st1.titleHidden);
  check('READY! showing', st1.ready);

  // wait out the ready freeze, then move forward (camera-relative W = screen-up)
  await sleep(2200);
  await page.keyboard.down('ArrowUp');
  await sleep(1600);
  await page.keyboard.up('ArrowUp');
  await sleep(400);
  const g1 = await page.evaluate(() => ({
    score: document.getElementById('score').textContent,
    pellets: document.getElementById('pelletsLeft').textContent,
  }));
  check('score increased (pellets eaten)', parseInt(g1.score.replace(/,/g, ''), 10) > 0, 'score=' + g1.score);
  check('pellet counter decreased', parseInt(g1.pellets, 10) < 324, 'pellets=' + g1.pellets);
  await page.screenshot({ path: path.join(OUT, 'pacman3d-play.png') });
  s = notBlack('pacman3d-play.png');
  check('play frame rendered', s.exists && s.avg > 6 && s.max > 60, 'avg ' + (s.avg || 0).toFixed(1) + ' max ' + (s.max || 0));

  // keep playing a while so ghosts chase/frighten etc. run
  await page.keyboard.down('ArrowUp');
  await sleep(900);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowRight');
  await sleep(1400);
  await page.keyboard.up('ArrowRight');

  // --- pause / resume ---
  await page.keyboard.press('p');
  await sleep(400);
  const paused = await page.evaluate(() =>
    !document.getElementById('pauseScr').classList.contains('hidden'));
  check('pause screen shows on P', paused);
  await page.keyboard.press('p');
  await sleep(300);
  const resumed = await page.evaluate(() =>
    document.getElementById('pauseScr').classList.contains('hidden'));
  check('resume on second P', resumed);

  // --- soak: let ghosts run for a few seconds, watch for crashes ---
  await sleep(5000);
  const alive = await page.evaluate(() => ({
    hudOn: document.getElementById('hud').classList.contains('on'),
    over: !document.getElementById('gameoverScr').classList.contains('hidden'),
    score: document.getElementById('score').textContent,
  }));
  check('no crash during soak (hud still on or gameover reached)', alive.hudOn || alive.over, 'score=' + alive.score + ' over=' + alive.over);

  // --- electric FX: zap hook must fire visible lightning bolts ---
  await page.evaluate(() => window.__pacDebug.zap());
  await sleep(100);
  const fxAfter = await page.evaluate(() => window.__pacDebug.fx());
  check('lightning bolts render on zap', fxAfter.boltsVisible >= 1, JSON.stringify(fxAfter));
  await page.screenshot({ path: path.join(OUT, 'pacman3d-zap.png') });

  // --- ghost AI sanity: everyone out of the house and moving ---
  const dbg = await page.evaluate(() => window.__pacDebug ? {
    state: window.__pacDebug.state,
    ghosts: window.__pacDebug.ghosts(),
    pac: window.__pacDebug.pac(),
  } : null);
  if (dbg) {
    console.log('  debug: state=' + dbg.state + ' ghosts=' + JSON.stringify(dbg.ghosts));
    const outOfHouse = dbg.ghosts.filter(g => g.state !== 'house');
    check('ghosts left the house (AI released)', outOfHouse.length >= 3, outOfHouse.length + '/4 out');
    // Blinky must have moved from his start tile (11,9) — chase AI active
    const blinky = dbg.ghosts.find(g => g.name === 'BLINKY');
    check('Blinky is moving (not stuck at spawn)', !(blinky.tx === 11 && blinky.ty === 9), 'at ' + blinky.tx + ',' + blinky.ty);
  } else {
    check('debug hook present', false);
  }

  const realErrors = errors.filter(e => !/AudioContext|autoplay/i.test(e));
  check('no page errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
  if (errors.length !== realErrors.length) console.log('  (ignored benign: ' + errors.filter(e => /AudioContext|autoplay/i.test(e)).length + ')');

  await browser.close();
  console.log(failed ? '=== SMOKE FAILED ===' : '=== SMOKE PASSED ===');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });