// Render the minka estate in all four seasons (spring/summer/autumn/winter).
// One browser session; sets the season via window.__setSeason then screenshots.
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

  const shoot = async (season) => {
    await page.evaluate((s) => {
      window.__setSeason(s);
      const cam = window.__camera, c = window.__controls;
      cam.zoom = 1.0; cam.updateProjectionMatrix();
      c.autoRotate = false;
      cam.position.set(15.5, 12.5, 15.5);   // elevated 3/4: shows ground, tree, pond + lighting
      c.target.set(0, 1.6, 0); c.update();
    }, season);
    await sleep(1700);
    const got = await page.evaluate(() => window.__getSeason());
    const p = path.join(OUT, `minka-estate-${season}.png`);
    await page.screenshot({ path: p });
    console.log(`saved ${p} (season=${got})`);
  };

  for (const s of ['spring', 'summer', 'autumn', 'winter']) await shoot(s);

  await browser.close();
  console.log(errors.length ? 'errors:\n' + errors.join('\n') : 'no errors');
  process.exit(0);
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(2); });
