// Render the rebuilt minka inn: wide, front facade, and 3/4 roof views.
const fs = require('fs');
const path = require('path');
const puppeteer = require('D:/GITBUCKET_JENKINS_2023/vba-studio/node_modules/puppeteer-core');
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.error('HARD TIMEOUT'); process.exit(2); }, 240000);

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

  let stats = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 45000) {
    stats = await page.evaluate(() => (window.__estateStats ? window.__estateStats() : null)).catch(() => null);
    if (stats && stats.frame > 0.3) break;
    await sleep(1500);
  }
  if (!stats) { console.error('boot fail', errors); process.exit(1); }
  console.log('booted: ' + JSON.stringify(stats));

  const shoot = async (name, setup) => {
    await page.evaluate(setup);
    await sleep(1600);
    const p = path.join(OUT, name);
    await page.screenshot({ path: p });
    console.log('saved ' + p);
  };

  // 1) wide default view
  await shoot('minka-estate.png', () => {
    const cam = window.__camera, c = window.__controls;
    cam.zoom = 1.0; cam.updateProjectionMatrix();
    c.autoRotate = false; cam.position.set(16.5, 17.4, 16.5);
    c.target.set(0, 1.6, 0); c.update();
  });
  // 2) front facade — 1st-floor door (right) + 2nd-floor stair/balcony (left)
  await shoot('minka-estate-house.png', () => {
    const cam = window.__camera, c = window.__controls;
    cam.zoom = 1.7; cam.updateProjectionMatrix();
    c.autoRotate = false; cam.position.set(3.8, 4.7, 11.2);
    c.target.set(2.6, 4.1, -1.4); c.update();
  });
  // 3) 3/4 front-right-high — roof slopes, hips, ridge, two tiers + stair
  await shoot('minka-estate-house34.png', () => {
    const cam = window.__camera, c = window.__controls;
    cam.zoom = 1.6; cam.updateProjectionMatrix();
    c.autoRotate = false; cam.position.set(12, 11, 7);
    c.target.set(3.2, 4.3, -1.4); c.update();
  });
  // 4) cherry tree — tight on trunk + branch junction (diagnostic for solidity)
  await shoot('minka-estate-tree.png', () => {
    const cam = window.__camera, c = window.__controls;
    cam.zoom = 4.2; cam.updateProjectionMatrix();
    c.autoRotate = false; cam.position.set(-5.8, 3.0, 0.6);
    c.target.set(-2.9, 2.6, -2.05); c.update();
  });
  // 5) grass close-up — leafy clumps, no discs/balls
  await shoot('minka-estate-grass.png', () => {
    const cam = window.__camera, c = window.__controls;
    cam.zoom = 3.4; cam.updateProjectionMatrix();
    c.autoRotate = false; cam.position.set(3.2, 2.4, 6.8);
    c.target.set(0.8, 0.25, 4.2); c.update();
  });

  await browser.close();
  console.log(errors.length ? 'errors:\n' + errors.join('\n') : 'no errors');
  process.exit(0);
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(2); });
