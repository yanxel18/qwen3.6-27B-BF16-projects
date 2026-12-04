// Close-up capture of the Melody mascot for likeness comparison.
// Loads drop-hero.html fresh, waits for the menu, then screenshots:
//  1. full frame
//  2. a tight clip centered on the bot's projected head position
const puppeteer = require('puppeteer-core');
const path = require('path');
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
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 });
  await page.goto(fileUrl(path.join(REPO, 'drop-hero.html')), {
    waitUntil: 'load',
  });
  await sleep(3000);

  await page.screenshot({
    path: path.join(REPO, 'screenshots', 'melody-check-full.png'),
  });
  console.log('full frame saved');

  const clip = await page.evaluate(() => {
    const cam = window.dropHeroDebug.camera;
    // bot root at (-6, 0, 11); head center ≈ local y 1.32 × scale 2.0
    const v = new THREE.Vector3(-6.0, 2.7, 11.0).project(cam);
    const x = ((v.x + 1) / 2) * 1280;
    const y = ((1 - v.y) / 2) * 800;
    return { x: Math.round(x), y: Math.round(y) };
  });
  console.log('head at px', JSON.stringify(clip));
  const w = 420,
    h = 520;
  await page.screenshot({
    path: path.join(REPO, 'screenshots', 'melody-check-closeup.png'),
    clip: {
      x: Math.max(0, clip.x - w / 2),
      y: Math.max(0, clip.y - h / 2),
      width: w,
      height: h,
    },
  });
  console.log('close-up saved');
  await browser.close();
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
