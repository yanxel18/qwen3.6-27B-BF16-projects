// Capture (1) a paused game frame — pause overlay is now transparent, so
// the arena + mascots show through; (2) a portrait of Melody with the
// camera forced close to her (menu state).
const puppeteer = require('puppeteer-core');
const path = require('path');
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitState(page, want, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await page.evaluate(() => window.dropHeroDebug.state);
    if (s === want) return true;
    await sleep(40);
  }
  return false;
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
  if (!(await waitState(page, 'menu', 6000))) {
    console.error('did not reach menu');
    process.exit(1);
  }
  await sleep(800);

  // (1) start, then pause — the see-through overlay frame
  await page.keyboard.press('Space');
  if (!(await waitState(page, 'play', 4000))) {
    console.error('did not start');
    process.exit(1);
  }
  await sleep(900);
  await page.keyboard.press('KeyP');
  if (!(await waitState(page, 'pause', 4000))) {
    console.error('did not pause');
    process.exit(1);
  }
  await sleep(700);
  await page.screenshot({
    path: path.join(REPO, 'screenshots', 'drop-hero-paused.png'),
  });
  console.log('paused frame saved');

  // (2) portrait: force the camera onto Melody for every render
  await page.evaluate(() => {
    const dbg = window.dropHeroDebug;
    const r = dbg.renderer;
    const orig = r.render.bind(r);
    r.render = (scene, cam) => {
      cam.position.set(-3.4, 2.6, 14.4);
      cam.lookAt(-6, 1.9, 11);
      return orig(scene, cam);
    };
  });
  await sleep(400);
  await page.screenshot({
    path: path.join(REPO, 'screenshots', 'melody-portrait.png'),
  });
  console.log('portrait saved');
  await browser.close();
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
