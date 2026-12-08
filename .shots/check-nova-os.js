// temp headless smoke test for nova-os.html — deleted after use
const puppeteer = require('puppeteer-core');
const path = require('path');

const CHROME =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = false;
function check(label, ok, extra) {
  console.log('  ' + (ok ? 'OK  ' : 'FAIL') + ' ' + label + (extra ? '  ' + extra : ''));
  if (!ok) failed = true;
}

(async () => {
  const errors = [];
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--force-color-profile=srgb', '--hide-scrollbars', '--mute-audio'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 900, height: 950 });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });

  console.log('== nova-os smoke ==');
  await page.goto(fileUrl(path.join(REPO, 'nova-os.html')), { waitUntil: 'load', timeout: 60000 });
  await sleep(2600); // boot animation

  const booted = await page.evaluate(() =>
    getComputedStyle(document.getElementById('boot')).display === 'none');
  check('boot overlay finished', booted);

  const grid = await page.evaluate(() => {
    const labels = [...document.querySelectorAll('#appGrid .app-lbl')].map((n) => n.textContent);
    return { count: labels.length, labels };
  });
  check('app grid has 17 apps', grid.count === 17, 'got ' + grid.count);
  const paging = await page.evaluate(() => ({
    pages: document.querySelectorAll('#appGrid .grid-page').length,
    dots: document.querySelectorAll('#gridDots button').length,
    horizontal:
      getComputedStyle(document.getElementById('appGrid')).overflowX === 'auto',
  }));
  check('grid pages horizontally with dots', paging.pages >= 2 && paging.dots === paging.pages && paging.horizontal, JSON.stringify(paging));

  // --- mouse drag pages right ---
  const gb = await page.evaluate(() => {
    const r = document.getElementById('appGrid').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(gb.x, gb.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(gb.x - i * 25, gb.y);
    await sleep(16);
  }
  await page.mouse.up();
  await sleep(700);
  const slid = await page.evaluate(() => ({
    sl: document.getElementById('appGrid').scrollLeft,
    w: document.getElementById('appGrid').clientWidth,
  }));
  check('mouse drag pages right', slid.sl > slid.w * 0.5, JSON.stringify(slid));

  // --- dot tap returns to page 1 (non-drag alternative) ---
  await page.click('#gridDots button');
  await sleep(700);
  const back = await page.evaluate(() => document.getElementById('appGrid').scrollLeft);
  check('dot tap returns to page 1', back < 10, 'sl=' + back);
  const need = ['Pac-3D', 'War on Tanks', 'Drop Hero', 'Voxelcraft', 'Floating Pagoda', 'Minka Estate'];
  check('six new game icons present', need.every((n) => grid.labels.includes(n)), grid.labels.join(','));
  await page.screenshot({ path: path.join(OUT, 'nova-os-home.png') });

  // --- open Pac-3D (linked iframe) ---
  await page.click('#ico-pac');
  await sleep(400);
  const pacView = await page.evaluate(() => {
    const v = document.getElementById('view-pac');
    const f = v && v.querySelector('iframe');
    return { has: !!v, src: f ? f.getAttribute('src') : null, loader: !!(v && v.querySelector('.game-load')) };
  });
  check('pac view mounted with iframe src', pacView.has && pacView.src === 'pac-3d.html', JSON.stringify(pacView));
  // wait for the game iframe to finish loading (three.js from CDN) and drop its loader
  let loaded = false;
  for (let i = 0; i < 40; i++) {
    loaded = await page.evaluate(() => {
      const v = document.getElementById('view-pac');
      return !v.querySelector('.game-load');
    });
    if (loaded) break;
    await sleep(500);
  }
  check('pac game loaded inside OS (loader gone)', loaded);
  await sleep(1500);
  await page.screenshot({ path: path.join(OUT, 'nova-os-pac.png') });

  // --- weather app: live-or-simulated temp must render ---
  await page.click('#nbHome');
  await sleep(500);
  await page.click('#ico-wx');
  await sleep(1200);
  const wx = await page.evaluate(() => ({
    temp: (document.querySelector('#wxBody .wx-temp') || {}).textContent || '',
    src: (document.getElementById('wxSrc') || {}).textContent || '',
  }));
  check('weather renders a temperature', /\d+°/.test(wx.temp), wx.temp + ' [' + wx.src + ']');
  check('weather source labeled live/simulated', wx.src === 'live' || wx.src === 'simulated', wx.src);

  // --- battery bar + notifications ---
  const sys = await page.evaluate(() => ({
    bat: document.getElementById('sbBatFill').style.width,
    notifs: document.getElementById('shNotifs').children.length,
  }));
  check('battery bar rendered', sys.bat !== '', sys.bat);
  check('notifications present', sys.notifs >= 3, 'n=' + sys.notifs);

  // --- recents lists the game ---
  await page.click('#nbRec');
  await sleep(400);
  const rec = await page.evaluate(() => document.getElementById('rcCards').textContent);
  check('recents contains Pac-3D', rec.includes('Pac-3D'), rec.slice(0, 60));

  const realErrors = errors.filter(
    (e) => !/AudioContext|autoplay|Failed to load resource|net::|ERR_/i.test(e),
  );
  check('no page errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
  if (errors.length !== realErrors.length)
    console.log('  (ignored benign: ' + errors.filter((e) => !/AudioContext|autoplay|Failed to load resource|net::|ERR_/i.test(e) === false).length + ')');

  await browser.close();
  console.log(failed ? '=== SMOKE FAILED ===' : '=== SMOKE PASSED ===');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});