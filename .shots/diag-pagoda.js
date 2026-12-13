// Diagnostic: find which geometries in floating-pagoda.html contain NaN
// positions and report island/camera/fog state.
const path = require('path');
const puppeteer = require(path.join(__dirname, 'node_modules', 'puppeteer-core'));
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--use-gl=swiftshader', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning')
      console.log('[console.' + m.type() + '] ' + m.text().slice(0, 200));
  });
  page.on('pageerror', (e) => console.log('[pageerror] ' + e.message));
  await page.goto(fileUrl(path.join(REPO, 'floating-pagoda.html')), {
    waitUntil: 'load',
  });
  await sleep(6000);
  const report = await page.evaluate(() => ({
    diag: window.__pagodaDiag ? window.__pagodaDiag() : { err: 'no hook' },
    kids: window.__pagodaKids ? window.__pagodaKids() : null,
  }));
  for (const off of [0, 60, 90]) {
    const dump = await page.evaluate((o) => (window.__pagodaDump ? window.__pagodaDump(1, 121, o) : null), off);
    if (dump) console.log('SKIRT COL off=' + off + ':\nverts ' + JSON.stringify(dump.verts) + '\nnorms ' + JSON.stringify(dump.norms));
  }
  const d = report.diag || {};
  console.log('nanTotal=' + (d.nan ? d.nan.length : '?') + ' ok=' + d.ok);
  if (d.nan && d.nan.length) console.log(JSON.stringify(d.nan.slice(0, 8), null, 1));
  console.log('LIGHTS: ' + JSON.stringify(d.lights || d));
  if (process.env.KIDS) { console.log('KIDS:'); for (const k of report.kids || []) console.log(' ' + JSON.stringify(k)); }
  await browser.close();
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(2); });