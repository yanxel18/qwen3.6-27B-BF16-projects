// Debug shots: isolate what the black shards / white sheet actually are.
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
  await page.goto(fileUrl(path.join(REPO, 'floating-pagoda.html')), { waitUntil: 'load' });
  await sleep(6000);
  const shot = (n) => page.screenshot({ path: path.join(OUT, n) });

  await page.evaluate(() => window.__pagodaCam(70, -26, 84, 0.5, -36, 0.5));
  await sleep(600);
  await shot('dbg-default.png');

  await page.evaluate(() => window.__pagodaCam(46, -74, 54, 0, -66, 0));
  await sleep(600);
  await shot('dbg-underside.png');

  await page.evaluate(() => { window.__pagodaCam(70, -26, 84, 0.5, -36, 0.5); window.__pagodaSetVis(1, false); });
  await sleep(600);
  await shot('dbg-noskirt.png');
  await page.evaluate(() => window.__pagodaSetVis(1, true));

  await page.evaluate(() => { window.__pagodaSetVis(6, false); });
  await sleep(600);
  await shot('dbg-nowaterfall.png');
  await page.evaluate(() => window.__pagodaSetVis(6, true));

  await page.evaluate(() => { window.__pagodaMat(1, 'plain'); });
  await sleep(600);
  await shot('dbg-plain-skirt.png');
  await page.evaluate(() => window.__pagodaMat(1, 'restore'));

  await page.evaluate(() => window.__pagodaCam(0.5, 60, 0.6, 0.5, 0, 0));
  await sleep(600);
  await shot('dbg-top.png');
  await page.evaluate(() => window.__pagodaCam(88, -40, 100, 0.5, -40, 0.5));
  await sleep(600);
  await shot('dbg-lowside.png');

  await browser.close();
  console.log('done');
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(2); });