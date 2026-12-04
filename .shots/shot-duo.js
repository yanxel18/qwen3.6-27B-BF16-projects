// Stage a "reunion" pair of shots:
//  A) Melody alone, sad mood (portrait camera)
//  B) Kuromi slides in from the side, both cheering (duo camera)
// Uses the proven fresh-frame recipe (start + pause) and content-verified
// captures (region color probes) instead of trusting timing alone.
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const { PNG } = require('pngjs');
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PORTRAIT = { pos: [-3.4, 2.6, 14.4], look: [-6, 1.9, 11] };
const DUO = { pos: [0, 2.6, 21], look: [0, 2, 11] };

function regionFractions(buf) {
  const img = PNG.sync.read(buf);
  const W = img.width,
    H = img.height;
  const regions = [
    { x0: 0.1 * W, x1: 0.45 * W, y0: 0.2 * H, y1: 0.8 * H }, // left
    { x0: 0.55 * W, x1: 0.9 * W, y0: 0.2 * H, y1: 0.8 * H }, // right
  ];
  return regions.map((r) => {
    const c = { dark: 0, pink: 0, white: 0, other: 0 };
    let n = 0;
    for (let y = r.y0; y < r.y1; y += 4) {
      for (let x = r.x0; x < r.x1; x += 4) {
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
  await sleep(800);

  // priming: start + pause (fresh frames + transparent overlay)
  await page.keyboard.press('Space');
  let t = Date.now();
  while (Date.now() - t < 4000) {
    if (await page.evaluate(() => window.dropHeroDebug.state) === 'play') break;
    await sleep(40);
  }
  await sleep(900);
  await page.keyboard.press('KeyP');
  t = Date.now();
  while (Date.now() - t < 4000) {
    if (await page.evaluate(() => window.dropHeroDebug.state) === 'pause') break;
    await sleep(40);
  }
  await sleep(700);

  await page.evaluate(() => {
    // clean duo/solo photos: no PAUSED panel text over the scene
    const panel = document.querySelector('#paused .panel');
    if (panel) panel.style.visibility = 'hidden';
  });

  const setCam = async (cam) => {
    await page.evaluate((pos, look) => {
      const r = window.dropHeroDebug.renderer;
      if (!r.__origRender) r.__origRender = r.render.bind(r);
      r.render = (scene, c) => {
        c.position.set(pos[0], pos[1], pos[2]);
        c.lookAt(look[0], look[1], look[2]);
        return r.__origRender(scene, c);
      };
    }, cam.pos, cam.look);
  };

  // ---- Shot A: Melody alone, sad
  await setCam(PORTRAIT);
  await page.evaluate(() => {
    const b = window.dropHeroDebug.bot;
    b.userData.mood = 'sad';
    b.userData.moodT = 0;
    b.userData.dur = 2.4;
  });
  await sleep(1300); // k≈0.54 → head tilted down, little bounce
  const soloPath = path.join(REPO, 'screenshots', 'melody-solo-sad.png');
  await page.screenshot({ path: soloPath });
  const solo = regionFractions(fs.readFileSync(soloPath));
  console.log('solo   left:', JSON.stringify(solo[0]));
  const soloOk = solo[0].pink > 0.12;

  // ---- Shot B: Kuromi arrives, both happy
  await setCam(DUO);
  await page.evaluate(() => {
    const dbg = window.dropHeroDebug;
    dbg.bot.userData.mood = 'cheer';
    dbg.bot.userData.moodT = 0;
    dbg.bot.userData.dur = 2.2;
    const f = dbg.friend;
    f.visible = true;
    f.userData.slide = 0; // natural easeOutBack slide-in from the right
    f.userData.mood = 'wave';
    f.userData.moodT = 0;
    f.userData.dur = 2.8;
  });
  await sleep(1600); // slide done (1.1s), cheer k≈0.73, wave at peak
  const duoPath = path.join(REPO, 'screenshots', 'melody-kuromi-duo.png');
  await page.screenshot({ path: duoPath });
  const duo = regionFractions(fs.readFileSync(duoPath));
  console.log('duo    left:', JSON.stringify(duo[0]), 'right:', JSON.stringify(duo[1]));
  const duoOk = duo[0].pink > 0.05 && duo[1].white > 0.02;

  await browser.close();
  console.log(
    soloOk ? 'solo shot OK (pink Melody present)' : 'solo shot SUSPECT (no pink Melody)'
  );
  console.log(
    duoOk
      ? 'duo shot OK (Melody pink on left, Kuromi white fur on right)'
      : 'duo shot SUSPECT'
  );
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
