// Headless smoke test for war-on-tanks.html (repo convention: .shots/check-*.js).
// Asserts render state (visible meshes), not just game logic, plus a
// hue-based pixel probe on captured frames.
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
// hue-fraction probe (relative channel comparisons — ACES-safe per repo notes)
function probe(file) {
  const p = path.join(OUT, file);
  if (!fs.existsSync(p)) return null;
  const img = PNG.sync.read(fs.readFileSync(p));
  let sum = 0, n = 0, max = 0;
  let green = 0, red = 0, amber = 0, teal = 0;
  for (let y = 0; y < img.height; y += 2) {
    for (let x = 0; x < img.width; x += 2) {
      const i = (y * img.width + x) * 4;
      const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sum += lum; n++;
      if (lum > max) max = lum;
      if (g > 120 && g > r * 1.25 && g > b * 1.6) green++;      // player trim #9bf00b / olive hull
      if (r > 120 && r > g * 1.5 && r > b * 1.5) red++;         // enemy hulls / tracers
      if (r > 150 && g > 90 && g < r && b < g * 0.8) amber++;   // HUD amber / explosions
      if (g > 120 && b > 120 && r < g * 0.7) teal++;            // shield / heavy trim
    }
  }
  return { avg: sum / n, max, green, red, amber, teal, px: n };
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

  console.log('== war-on-tanks smoke ==');
  await page.goto(fileUrl(path.join(REPO, 'war-on-tanks.html')), { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('window.__wotBooted === true', { timeout: 60000 });
  console.log('  module booted (three.js loaded from CDN)');
  await sleep(2500);
  check('module fully initialized (debug hook present)', await page.evaluate(() => !!window.__wotDebug));
  if (!(await page.evaluate(() => !!window.__wotDebug))) {
    console.log('  page errors so far:', errors.slice(0, 3).join(' | '));
    await browser.close();
    process.exit(1);
  }

  // --- title ---
  check('title screen shown', await page.evaluate(() =>
    !document.getElementById('titleScr').classList.contains('hidden')));
  check('no CDN failure overlay', await page.evaluate(() =>
    document.getElementById('cdnfail').style.display !== 'flex'));
  await page.screenshot({ path: path.join(OUT, 'war-on-tanks-title.png') });
  let pr = probe('war-on-tanks-title.png');
  check('title frame rendered', pr && pr.avg > 6 && pr.max > 60,
    pr ? 'avg ' + pr.avg.toFixed(1) + ' max ' + pr.max.toFixed(0) : 'missing');

  // --- start ---
  await page.keyboard.press('Enter');
  await sleep(700);
  const st = await page.evaluate(() => ({
    hudOn: document.getElementById('hud').classList.contains('on'),
    titleHidden: document.getElementById('titleScr').classList.contains('hidden'),
    banner: document.getElementById('banner').classList.contains('on'),
    render: window.__wotDebug.render(),
  }));
  check('HUD on after start', st.hudOn);
  check('title hidden after start', st.titleHidden);
  check('WAVE banner showing', st.banner);
  check('player tank visible in scene (render state)', st.render.playerVisible, JSON.stringify(st.render));

  // --- enemies spawn + render ---
  await sleep(2600);
  let rv = await page.evaluate(() => ({
    render: window.__wotDebug.render(),
    enemies: window.__wotDebug.enemies(),
  }));
  check('enemies spawned', rv.enemies.length >= 1, 'alive=' + rv.enemies.length);
  check('enemy meshes visible == alive count (render state)',
    rv.render.enemiesVisible === rv.render.enemiesAlive && rv.render.enemiesVisible >= 1,
    'vis=' + rv.render.enemiesVisible + ' alive=' + rv.render.enemiesAlive);

  // --- drive ---
  const p0 = await page.evaluate(() => window.__wotDebug.player());
  await page.keyboard.down('w');
  await sleep(1200);
  await page.keyboard.up('w');
  const p1 = await page.evaluate(() => window.__wotDebug.player());
  check('player drives (position changed)', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 3,
    'moved ' + Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1) + 'u');

  // --- fire ---
  await page.keyboard.down(' ');
  await sleep(300);
  await page.keyboard.up(' ');
  const fired = await page.evaluate(() => ({
    shots: window.__wotDebug.shotsFired,
    shells: window.__wotDebug.render().shellsVisible,
  }));
  check('player fired a shell', fired.shots >= 1, 'shots=' + fired.shots);
  check('shell mesh visible while flying (render state)', fired.shells >= 1, 'vis=' + fired.shells);

  // --- enemies move + fight back ---
  const e0 = await page.evaluate(() => window.__wotDebug.enemies());
  await sleep(1600);
  const e1 = await page.evaluate(() => window.__wotDebug.enemies());
  let moved = 0;
  for (let i = 0; i < Math.min(e0.length, e1.length); i++) {
    if (Math.hypot(e1[i].x - e0[i].x, e1[i].z - e0[i].z) > 0.5) moved++;
  }
  check('enemies maneuver (AI moving)', moved >= 1, moved + ' moved');

  let combat = false;
  for (let i = 0; i < 24 && !combat; i++) {
    await sleep(500);
    combat = await page.evaluate(() => {
      const d = window.__wotDebug;
      return d.enemyShots > 0 || d.kills > 0 || d.hp < 100;
    });
  }
  const act = await page.evaluate(() => ({
    es: window.__wotDebug.enemyShots, k: window.__wotDebug.kills, hp: window.__wotDebug.hp,
  }));
  check('combat happens (enemies engage / damage lands)', combat,
    'enemyShots=' + act.es + ' kills=' + act.k + ' hp=' + act.hp);

  // --- pause (DOM churn) + resume, then capture fresh play frame ---
  await page.keyboard.press('p');
  await sleep(400);
  check('pause screen shows on P', await page.evaluate(() =>
    !document.getElementById('pauseScr').classList.contains('hidden')));
  await page.keyboard.press('p');
  await sleep(500);
  check('resume on second P', await page.evaluate(() =>
    document.getElementById('pauseScr').classList.contains('hidden')));
  await sleep(600);
  await page.screenshot({ path: path.join(OUT, 'war-on-tanks-play.png') });
  pr = probe('war-on-tanks-play.png');
  check('play frame rendered (not black)', pr && pr.avg > 6 && pr.max > 60,
    pr ? 'avg ' + pr.avg.toFixed(1) : 'missing');
  check('play frame has battlefield hues (green/red/amber)',
    pr && (pr.green + pr.red + pr.amber) > pr.px * 0.002,
    pr ? 'g=' + pr.green + ' r=' + pr.red + ' a=' + pr.amber : '');

  // --- soak for crashes ---
  await sleep(4000);
  const alive = await page.evaluate(() => ({
    state: window.__wotDebug.state,
    hudOn: document.getElementById('hud').classList.contains('on'),
    over: !document.getElementById('gameoverScr').classList.contains('hidden'),
  }));
  check('no crash during soak', alive.state === 'playing' || alive.over || alive.hudOn,
    'state=' + alive.state);

  const realErrors = errors.filter(e => !/AudioContext|autoplay/i.test(e));
  check('no page errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));

  await browser.close();
  console.log(failed ? '=== SMOKE FAILED ===' : '=== SMOKE PASSED ===');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });