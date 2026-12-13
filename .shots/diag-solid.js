// Isolate the welded island body (islandGroup child 0): hide the rest,
// capture underside + normal-material views, dump cone normals.
const path = require('path');
const puppeteer = require(path.join(__dirname, 'node_modules', 'puppeteer-core'));
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--use-gl=swiftshader', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', (e) => console.log('[pageerror] ' + e.message));
  await page.goto(fileUrl(path.join(REPO, 'floating-pagoda.html')), { waitUntil: 'load' });
  await sleep(6000);

  const kids = await page.evaluate(() => window.__pagodaKids());
  console.log('KIDS (first 6):');
  (kids || []).slice(0, 6).forEach((k) => console.log(' ' + JSON.stringify(k)));

  await page.evaluate(() => {
    for (let i = 0; i < 40; i++) window.__pagodaSetVis(i, i === 0);
  });
  await page.evaluate(() => window.__pagodaCam(16, -5, 20, 0, -4, 0));
  await sleep(600);
  await page.screenshot({ path: path.join(OUT, 'dbg-body-only-underside.png') });

  await page.evaluate(() => window.__pagodaMat(0, 'normal'));
  await sleep(600);
  await page.screenshot({ path: path.join(OUT, 'dbg-body-normals.png') });
  await page.evaluate(() => window.__pagodaMat(0, 'restore'));

  const dump = await page.evaluate(() => window.__pagodaDump(0, 61, 2400));
  console.log('cone verts : ' + JSON.stringify(dump.verts));
  console.log('cone norms : ' + JSON.stringify(dump.norms));
  console.log('idx sample : ' + JSON.stringify(dump.idxsSample || dump.idxSample));
  await browser.close();
  console.log('done');
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(2); });