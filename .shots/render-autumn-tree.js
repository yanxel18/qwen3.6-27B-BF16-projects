// Close-up render of the cherry tree in AUTUMN to confirm the leaf canopy + falling leaves.
const path = require('path');
const puppeteer = require('D:/GITBUCKET_JENKINS_2023/vba-studio/node_modules/puppeteer-core');
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.error('HARD TIMEOUT'); process.exit(2); }, 180000);

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--use-gl=swiftshader', '--force-color-profile=srgb'],
  });
  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(fileUrl(path.join(REPO, 'minka-estate.html')), { waitUntil: 'load' });

  const t0 = Date.now();
  let stats = null;
  while (Date.now() - t0 < 45000) {
    stats = await page.evaluate(() => (window.__estateStats ? window.__estateStats() : null)).catch(() => null);
    if (stats && stats.frame > 0.3) break;
    await sleep(1500);
  }
  if (!stats) { console.error('boot fail', errors); process.exit(1); }

  await page.evaluate(() => {
    window.__setSeason('autumn');
    const cam = window.__camera, c = window.__controls;
    c.autoRotate = false;
    const tx = -2.1, ty = 3.4, tz = -1.7;   // world canopy of the cherry tree
    cam.position.set(tx + 6, ty + 5.5, tz + 6);
    c.target.set(tx, ty, tz); c.update();
    cam.zoom = 3.6; cam.updateProjectionMatrix();
  });
  await sleep(2200);
  const got = await page.evaluate(() => window.__getSeason());
  const p = path.join(OUT, 'minka-estate-autumn-tree.png');
  await page.screenshot({ path: p });
  console.log('saved ' + p + ' (season=' + got + ')');
  await browser.close();
  console.log(errors.length ? 'errors:\n' + errors.join('\n') : 'no errors');
  process.exit(0);
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(2); });
