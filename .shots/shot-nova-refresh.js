// one-shot capture of the refreshed Nova OS shots for README / pitch page:
//   nova-os-home.png    home page 1 (carousel layout, 17 apps)
//   nova-os-home2.png   home page 2 after paging
//   nova-os-weather.png weather app with the live/simulated source badge
//   nova-os-pac.png     Pac-3D running inside the OS
// Run: node .shots/shot-nova-refresh.js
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
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--force-color-profile=srgb', '--hide-scrollbars', '--mute-audio'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 900, height: 950 });

  console.log('== nova-os shot refresh ==');
  await page.goto(fileUrl(path.join(REPO, 'nova-os.html')), { waitUntil: 'load', timeout: 60000 });
  await sleep(2600); // boot animation

  check('boot finished', await page.evaluate(() =>
    getComputedStyle(document.getElementById('boot')).display === 'none'));

  // 1) home, page 1
  await page.screenshot({ path: path.join(OUT, 'nova-os-home.png') });

  // 2) page 2 via the dot buttons
  const dots = await page.evaluate(() => document.querySelectorAll('#gridDots button').length);
  await page.click('#gridDots button:nth-child(2)');
  await sleep(800);
  const p2 = await page.evaluate(() => ({
    sl: document.getElementById('appGrid').scrollLeft,
    w: document.getElementById('appGrid').clientWidth,
  }));
  check('paged to page 2', dots >= 2 && p2.sl > p2.w * 0.5, JSON.stringify(p2));
  await page.screenshot({ path: path.join(OUT, 'nova-os-home2.png') });

  // 3) weather app
  await page.click('#nbHome');
  await sleep(500);
  await page.click('#ico-wx');
  await sleep(1500);
  const wx = await page.evaluate(() => ({
    temp: (document.querySelector('#wxBody .wx-temp') || {}).textContent || '',
    src: (document.getElementById('wxSrc') || {}).textContent || '',
  }));
  check('weather temp + source badge', /\d+°/.test(wx.temp) && (wx.src === 'live' || wx.src === 'simulated'), wx.temp + ' [' + wx.src + ']');
  await page.screenshot({ path: path.join(OUT, 'nova-os-weather.png') });

  // 4) Pac-3D inside the OS
  await page.click('#nbHome');
  await sleep(500);
  await page.click('#ico-pac');
  // the CDN can transiently hang on this network; one remount retry
  let loaded = false;
  for (let attempt = 0; attempt < 2 && !loaded; attempt++) {
    for (let i = 0; i < 40; i++) {
      loaded = await page.evaluate(() => {
        const v = document.getElementById('view-pac');
        return v && !v.querySelector('.game-load');
      });
      if (loaded) break;
      await sleep(500);
    }
    if (!loaded) {
      await page.click('#nbHome');
      await sleep(500);
      await page.click('#ico-pac');
    }
  }
  check('pac game loaded inside OS', loaded);
  await sleep(1500);
  await page.screenshot({ path: path.join(OUT, 'nova-os-pac.png') });

  await browser.close();
  console.log(failed ? '=== SHOT REFRESH FAILED ===' : '=== SHOT REFRESH PASSED ===');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});