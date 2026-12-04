// Proof shot: fresh game at LEVEL 1 — Kuromi should have slid in already.
// Real in-game camera (no staging), paused so the frame is stable.
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const { PNG } = require('pngjs');
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cornerFractions(buf) {
  const img = PNG.sync.read(buf);
  const W = img.width,
    H = img.height;
  const boxes = [
    {
      x0: Math.floor(0.14 * W),
      x1: Math.floor(0.38 * W),
      y0: Math.floor(0.72 * H),
      y1: Math.floor(0.96 * H),
    }, // bottom-left
    {
      x0: Math.floor(0.62 * W),
      x1: Math.floor(0.86 * W),
      y0: Math.floor(0.72 * H),
      y1: Math.floor(0.96 * H),
    }, // bottom-right
  ];
  return boxes.map((r) => {
    const c = { dark: 0, pink: 0, white: 0, other: 0 };
    let n = 0;
    for (let y = r.y0; y < r.y1; y += 3) {
      for (let x = r.x0; x < r.x1; x += 3) {
        const i = (y * W + x) * 4;
        const rr = img.data[i],
          g = img.data[i + 1],
          b = img.data[i + 2];
        const mx = Math.max(rr, g, b),
          mn = Math.min(rr, g, b);
        if (mx < 70) c.dark++;
        else if (rr - g > 18 && b - g > 14 && rr > 60) c.pink++;
        else if (mn > 120 && mx - mn < 45) c.white++;
        else c.other++;
        n++;
      }
    }
    for (const k in c) c[k] = +(c[k] / n).toFixed(3);
    return c;
  });
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--use-gl=swiftshader', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.error('PAGE ERROR:', e.message));
  await page.goto(fileUrl(path.join(REPO, 'drop-hero.html')), {
    waitUntil: 'load',
  });
  const t0 = Date.now();
  while (Date.now() - t0 < 6000) {
    const s = await page.evaluate(() => window.dropHeroDebug.state).catch(() => null);
    if (s) break;
    await sleep(40);
  }
  await sleep(600);
  await page.keyboard.press('Space');
  let t = Date.now();
  while (Date.now() - t < 4000) {
    if (await page.evaluate(() => window.dropHeroDebug.state) === 'play') break;
    await sleep(40);
  }
  await sleep(1700); // Kuromi's 1.1s slide-in is done; level is 1
  const level = await page.evaluate(
    () => document.getElementById('levelVal').textContent.trim()
  );
  const friendVisible = await page.evaluate(
    () => window.dropHeroDebug.friendVisible()
  );
  await page.keyboard.press('KeyP');
  t = Date.now();
  while (Date.now() - t < 4000) {
    if (await page.evaluate(() => window.dropHeroDebug.state) === 'pause') break;
    await sleep(40);
  }
  await sleep(700);
  const shotPath = path.join(REPO, 'screenshots', 'drop-hero-level1-duo.png');
  await page.screenshot({ path: shotPath });
  const [left, right] = cornerFractions(fs.readFileSync(shotPath));
  await browser.close();
  console.log('level at capture:', level, '| friendVisible:', friendVisible);
  console.log('bottom-left  (Melody): ', JSON.stringify(left));
  console.log('bottom-right (Kuromi): ', JSON.stringify(right));
  console.log(
    left.pink > 0.015 && right.white > 0.015
      ? 'OK — both mascots present at level 1'
      : 'SUSPECT — one of them missing from frame'
  );
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
