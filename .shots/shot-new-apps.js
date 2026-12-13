// Captures marketing screenshots for the two newest apps:
//   screenshots/sakura-island.png, screenshots/sakura-petals.png,
//   screenshots/pawville-home.png
// Also reports console/page errors from each app's boot.
const puppeteer = require('puppeteer-core');
const path = require('path');
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const hardTimer = setTimeout(() => {
  console.error('HARD TIMEOUT');
  process.exit(2);
}, 150000);

(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: 'new',
    args: [
      '--no-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      '--mute-audio',
    ],
  });

  // ---------- Sakura Floating Island ----------
  {
    const errors = [];
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push('console: ' + m.text());
    });
    await page.goto(fileUrl(path.join(REPO, 'sakura-floating-island.html')), {
      waitUntil: 'load',
      timeout: 60000,
    });
    await page.waitForFunction(
      () => {
        const v = document.getElementById('veil');
        return v && v.classList.contains('gone');
      },
      { timeout: 60000 }
    );
    await sleep(3500); // let petals spread, koi settle, damping calm
    await page.screenshot({ path: path.join(OUT, 'sakura-island.png') });

    // close-up: low camera across the pond toward the blossom trees
    await page.evaluate(() => {
      window.__camera.position.set(9.2, 2.6, 10.2);
      window.__controls.target.set(3.6, 1.2, -3.0);
      window.__controls.update();
    });
    await sleep(3000);
    await page.screenshot({ path: path.join(OUT, 'sakura-petals.png') });

    console.log('sakura errors: ' + (errors.length ? errors.join(' | ') : 'none'));
    await page.close();
  }

  // ---------- Pawville ----------
  {
    const errors = [];
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push('console: ' + m.text());
    });
    await page.goto(fileUrl(path.join(REPO, 'pawville', 'index.html')), {
      waitUntil: 'load',
      timeout: 30000,
    });
    await sleep(3000); // let the SVG stage render + idle anim settle
    await page.screenshot({ path: path.join(OUT, 'pawville-home.png') });
    console.log('pawville errors: ' + (errors.length ? errors.join(' | ') : 'none'));
    await page.close();
  }

  await browser.close();
  clearTimeout(hardTimer);
  console.log('DONE');
})().catch((e) => {
  console.error('FAILED: ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});