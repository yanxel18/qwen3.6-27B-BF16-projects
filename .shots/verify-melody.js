// Deterministic portrait capture: force the portrait camera, flush the
// compositor, and only accept the screenshot once the frame's CENTER is a
// big pink hood (proves we grabbed a fresh close-up frame, not a stale one).
// Then project every face feature and sample those exact pixels.
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const { PNG } = require('pngjs');
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CAM = [-3.4, 2.6, 14.4];
const LOOK = [-6, 1.9, 11];
const FEATURES = [
  ['eyeL', -0.18, -0.02, 0.51, 'dark'],
  ['eyeR', 0.18, -0.02, 0.51, 'dark'],
  ['mouth', 0, -0.16, 0.52, 'dark'],
  ['cheekL', -0.35, -0.1, 0.42, 'pink'],
  ['cheekR', 0.35, -0.1, 0.42, 'pink'],
  ['earL mid', -0.64, 0.0, 0.02, 'pink'],
  ['earL low', -0.62, -0.15, 0.02, 'pink'],
  ['earR mid', 0.64, 0.0, 0.02, 'pink'],
  ['earR low', 0.62, -0.15, 0.02, 'pink'],
  ['face center', 0, -0.05, 0.56, 'white'],
  ['hood crown', 0, 0.5, 0, 'pink'],
  ['rim', 0, 0.149, 0.579, 'pink'],
];

function pinkFractionCenter(pngBuf) {
  const img = PNG.sync.read(pngBuf);
  const W = img.width,
    H = img.height;
  const x0 = Math.floor(W * 0.35),
    x1 = Math.floor(W * 0.65);
  const y0 = Math.floor(H * 0.15),
    y1 = Math.floor(H * 0.7);
  let pink = 0,
    n = 0;
  for (let y = y0; y < y1; y += 4) {
    for (let x = x0; x < x1; x += 4) {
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

  // enter pause first — empirically, headless swiftshader only composites
  // fresh WebGL frames into screenshots after the DOM has churned (start,
  // pause overlay); in the static menu the canvas layer goes stale
  await page.keyboard.press('Space');
  const p0 = Date.now();
  while (Date.now() - p0 < 4000) {
    if (await page.evaluate(() => window.dropHeroDebug.state) === 'play') break;
    await sleep(40);
  }
  await sleep(900);
  await page.keyboard.press('KeyP');
  const q0 = Date.now();
  while (Date.now() - q0 < 4000) {
    if (await page.evaluate(() => window.dropHeroDebug.state) === 'pause') break;
    await sleep(40);
  }
  await sleep(700);

  await page.evaluate(
    (camP, lookP) => {
      const dbg = window.dropHeroDebug;
      const r = dbg.renderer;
      const orig = r.render.bind(r);
      r.render = (scene, cam) => {
        cam.position.set(camP[0], camP[1], camP[2]);
        cam.lookAt(lookP[0], lookP[1], lookP[2]);
        return orig(scene, cam);
      };
    },
    CAM,
    LOOK
  );

  // capture + verify loop
  const tmp = path.join(REPO, 'screenshots', '_portrait_tmp.png');
  let good = false;
  for (let attempt = 1; attempt <= 6 && !good; attempt++) {
    // flush the compositor so the screenshot picks up the fresh frame
    await page.evaluate(() => {
      window.dispatchEvent(new Event('resize'));
      void document.body.offsetHeight;
    });
    await sleep(220);
    await page.screenshot({ path: tmp });
    const frac = pinkFractionCenter(fs.readFileSync(tmp));
    console.log(`attempt ${attempt}: center pink fraction = ${frac.toFixed(2)}`);
    if (frac > 0.1) {
      fs.copyFileSync(tmp, path.join(REPO, 'screenshots', 'melody-portrait.png'));
      good = true;
    }
  }
  if (!good) {
    console.error('could not capture a fresh portrait frame');
    await browser.close();
    process.exit(1);
  }
  console.log('portrait captured (fresh close-up confirmed)');

  const pts = await page.evaluate((feats) => {
    const cam = window.dropHeroDebug.camera;
    const by = window.dropHeroDebug.bot.position.y;
    const W = 1280,
      H = 800,
      DPR = 2;
    const out = [];
    for (const [name, x, y, z, exp] of feats) {
      const v = new THREE.Vector3(x, 1.32 + y, z).multiplyScalar(2);
      v.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.4);
      v.x += -6;
      v.y += by;
      v.z += 11;
      v.project(cam);
      out.push({
        name,
        exp,
        dx: Math.round(((v.x + 1) / 2) * W * DPR),
        dy: Math.round(((1 - v.y) / 2) * H * DPR),
      });
    }
    return { pts: out, cam: cam.position.toArray() };
  }, FEATURES);
  await browser.close();
  console.log('live camera', pts.cam.map((n) => n.toFixed(2)).join(','));

  const img = PNG.sync.read(
    fs.readFileSync(path.join(REPO, 'screenshots', 'melody-portrait.png'))
  );
  const W = img.width;
  // hue-based (ACES dulls raw material colors):
  //   pink  = red & blue both clearly above green (hood/ears/blush, shaded)
  //   white = all channels high and close together (fur, shaded)
  //   dark  = overall very dark (eyes/mouth OR background)
  function cls(r, g, b) {
    const mx = Math.max(r, g, b),
      mn = Math.min(r, g, b);
    if (mx < 70) return 'dark';
    if (r - g > 18 && b - g > 14 && r > 60) return 'pink';
    if (mn > 120 && mx - mn < 45) return 'white';
    return 'other';
  }
  function sample(dx, dy) {
    const counts = { dark: 0, pink: 0, white: 0, other: 0 };
    let rr = 0,
      gg = 0,
      bb = 0,
      n = 0;
    for (let y = dy - 7; y <= dy + 7; y++) {
      for (let x = dx - 7; x <= dx + 7; x++) {
        if (x < 0 || y < 0 || x >= W || y >= img.height) continue;
        const i = (y * W + x) * 4;
        counts[cls(img.data[i], img.data[i + 1], img.data[i + 2])]++;
        rr += img.data[i];
        gg += img.data[i + 1];
        bb += img.data[i + 2];
        n++;
      }
    }
    const top = n
      ? Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0]
      : 'OOB';
    return {
      top,
      counts,
      rgb: n
        ? [Math.round(rr / n), Math.round(gg / n), Math.round(bb / n)]
        : ['-', '-', '-'],
    };
  }
  let fails = 0;
  console.log('feature          expect   found    avgRGB             classes');
  for (const p of pts.pts) {
    const s = sample(p.dx, p.dy);
    const ok = s.top === p.exp;
    if (!ok) fails++;
    console.log(
      (p.name.padEnd(15) +
        p.exp.padEnd(9) +
        s.top.padEnd(8) +
        ('rgb(' + s.rgb.join(',') + ')').padEnd(21) +
        JSON.stringify(s.counts) +
        (ok ? '' : '   << MISMATCH'))
    );
  }
  console.log(fails === 0 ? 'ALL FEATURES MATCH' : fails + ' feature(s) mismatched');
  try {
    fs.unlinkSync(tmp);
  } catch (_) {}
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
