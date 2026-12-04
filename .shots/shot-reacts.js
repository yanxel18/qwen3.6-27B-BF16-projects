// Staged captures of the three poke-reaction poses (shy / tummy / shake),
// portrait camera, content-verified (center-pink) like the other captures.
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const { PNG } = require('pngjs');
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const POS = {
  shy: { dur: 1.4, at: 0.62 },
  tummy: { dur: 1.2, at: 0.45 },
  shake: { dur: 1.0, at: 0.3 },
};

function centerPink(buf) {
  const img = PNG.sync.read(buf);
  const W = img.width,
    H = img.height;
  let pink = 0,
    n = 0;
  for (let y = Math.floor(H * 0.15); y < H * 0.7; y += 4) {
    for (let x = Math.floor(W * 0.35); x < W * 0.65; x += 4) {
      const i = (y * W + x) * 4;
      const r = img.data[i],
        g = img.data[i + 1],
        b = img.data[i + 2];
      n++;
      if (r > 150 && g < r - 30 && b > 110) pink++;
    }
  }
  return pink / n;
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
  await sleep(800);
  // priming for fresh frames: start + pause, hide the PAUSED panel text
  await page.keyboard.press('Space');
  let t = Date.now();
  while (Date.now() - t < 4000) {
    if (await page.evaluate(() => window.dropHeroDebug.state) === 'play') break;
    await sleep(40);
  }
  await sleep(1700);
  await page.keyboard.press('KeyP');
  t = Date.now();
  while (Date.now() - t < 4000) {
    if (await page.evaluate(() => window.dropHeroDebug.state) === 'pause') break;
    await sleep(40);
  }
  await sleep(700);
  await page.evaluate(() => {
    const panel = document.querySelector('#paused .panel');
    if (panel) panel.style.visibility = 'hidden';
    const dbg = window.dropHeroDebug;
    const r = dbg.renderer;
    if (!r.__origRender) r.__origRender = r.render.bind(r);
    r.render = (scene, c) => {
      c.position.set(-3.4, 2.6, 14.4);
      c.lookAt(-6, 1.9, 11);
      return r.__origRender(scene, c);
    };
  });
  await sleep(400);

  for (const pose of Object.keys(POS)) {
    await page.evaluate(
      ({ pose, at, dur }) => {
        const b = window.dropHeroDebug.bot;
        b.userData.mood = pose;
        b.userData.moodT = at;
        b.userData.dur = dur;
      },
      { pose, ...POS[pose] }
    );
    await sleep(350);
    const out = path.join(REPO, 'screenshots', `melody-${pose}.png`);
    await page.screenshot({ path: out });
    const frac = centerPink(fs.readFileSync(out));
    console.log(`${pose}: centerPink=${frac.toFixed(2)} ${frac > 0.1 ? 'OK' : 'STALE?'}`);
  }
  await browser.close();
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
