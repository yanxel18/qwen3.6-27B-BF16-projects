// Dragon screenshots: freeze the dragon (page hook __setDragonT), aim the
// camera, then capture with DOM-churn + content verification.
// Headless swiftshader serves stale composited WebGL frames unless the DOM
// churns right before capture (see memory: headless-webgl-screenshot-stale-frames).
// Outputs: screenshots/dragon-head.png (3/4 close-up), screenshots/dragon-wide.png
const path = require('path');
const fs = require('fs');
const puppeteer = require('D:/GITBUCKET_JENKINS_2023/vba-studio/node_modules/puppeteer-core');
const { decodePng } = require('./png-luma');
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.error('HARD TIMEOUT'); process.exit(2); }, 240000);

// per-pixel hue/luma features inside a crop (0..1 coords)
function feats(png, x0, y0, x1, y1) {
  const W = png.width, H = png.height, CH = png.ch;
  let dark = 0, bright = 0, bronze = 0, n = 0;
  for (let y = Math.floor(H * y0); y < Math.floor(H * y1); y += 2) {
    for (let x = Math.floor(W * x0); x < Math.floor(W * x1); x += 2) {
      const i = (y * W + x) * CH;
      const r = png.data[i], g = png.data[i + 1], b = CH >= 3 ? png.data[i + 2] : png.data[i];
      const s = r + g + b; n++;
      if (s < 360) dark++;
      if (s > 560) bright++;
      if (r > g + 25 && g > b + 20) bronze++; // bronze scales / horns / plates
    }
  }
  return { dark: dark / n, bright: bright / n, bronze: bronze / n };
}

async function churn(page) {
  // show + hide a fixed overlay so the compositor re-samples the canvas layer
  await page.evaluate(() => {
    let d = document.getElementById('__churn');
    if (!d) {
      d = document.createElement('div');
      d.id = '__churn';
      d.style.cssText = 'position:fixed;left:0;bottom:0;width:160px;height:22px;z-index:9999;background:#111;color:#fff;font:11px monospace;padding:2px 6px';
      d.textContent = 'shot·';
      document.body.appendChild(d);
    }
    d.style.display = 'block';
  });
  await sleep(400);
  await page.evaluate(() => { document.getElementById('__churn').style.display = 'none'; });
  await sleep(150);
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
  page.on('pageerror', (e) => console.error('PAGE ERROR:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('CONSOLE ERROR:', m.text()); });
  await page.setViewport({ width: 960, height: 720 });
  await page.goto(fileUrl(path.join(REPO, 'floating-pagoda.html')), { waitUntil: 'load' });
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) {
    const stats = await page.evaluate(() => (window.__pagodaStats ? window.__pagodaStats() : null)).catch(() => null);
    if (stats && stats.frame > 0.3) break;
    await sleep(1500);
  }
  // Freeze the dragon (rest of scene keeps animating). t = π → jaw wide open.
  // No light boost: dusk lighting reads detail better than a blown-out frame.
  await page.evaluate(() => {
    window.__setDragonT(Math.PI);
  });

  // capture with retries: churn DOM, shoot, verify content features.
  // (The dragon is frozen; a wrong/stale frame fails the feature predicate.)
  async function shoot(out, crop, pred) {
    for (let attempt = 1; attempt <= 8; attempt++) {
      await churn(page);
      await page.screenshot({ path: out });
      const buf = fs.readFileSync(out);
      const f = feats(decodePng(buf), crop[0], crop[1], crop[2], crop[3]);
      console.log(path.basename(out) + ' attempt ' + attempt +
        ' dark=' + f.dark.toFixed(3) + ' bright=' + f.bright.toFixed(3) +
        ' bronze=' + f.bronze.toFixed(3));
      if (pred(f)) return attempt;
    }
    throw new Error('stale frames: ' + out + ' never passed content check');
  }

  // ---- shot 1: head 3/4 close-up (aim at the head's actual world pose) ----
  const head = await page.evaluate(() => {
    const { p, f } = window.__headAim();
    const fl = Math.hypot(f[0], f[2]) || 1;
    const face = { x: f[0] / fl, y: 0, z: f[2] / fl };      // 顔の進行方向（水平化）
    const side = { x: p[0], y: 0, z: p[2] };                // 軌道外側へ
    const sl = Math.hypot(side.x, side.z) || 1;
    side.x /= sl; side.z /= sl;
    window.__setCam(
      p[0] + face.x * 16 + side.x * 10,
      p[1] + 5,
      p[2] + face.z * 16 + side.z * 10,
      p[0] + face.x * 7,
      p[1] - 1,
      p[2] + face.z * 7
    );
    return p;
  });
  console.log('head world: ' + JSON.stringify(head.map((v) => +v.toFixed(1))));
  const d0 = await page.evaluate(() => {
    const d = window.__pagodaStats().dragon;
    return { headDot: d.headDot, aspect: d.aspect, spineLen: d.spineLen };
  });
  console.log('headDot: ' + d0.headDot.toFixed(3) + '  aspect: ' + d0.aspect + '  spineLen: ' + d0.spineLen.toFixed(1));
  await sleep(500);
  const p = await page.evaluate(() => window.__probeHead());
  console.log('probe: ' + JSON.stringify(p));
  await shoot(path.join(REPO, 'screenshots', 'dragon-head.png'),
    [0.25, 0.25, 0.75, 0.75],
    (f) => f.dark > 0.08 && f.bronze > 0.15);
  console.log('screenshot: dragon-head.png');

  // ---- shot 2: wide 3/4 (mane along back + tail, scale texture) ----
  await page.evaluate(() => {
    const { p, f } = window.__headAim();
    const fl = Math.hypot(f[0], f[2]) || 1;
    const face = { x: f[0] / fl, y: 0, z: f[2] / fl };
    const side = { x: p[0], y: 0, z: p[2] };
    const sl = Math.hypot(side.x, side.z) || 1;
    side.x /= sl; side.z /= sl;
    // pull the target partway to the orbit center so the coiled body fits
    const tx = p[0] * 0.45, tz = p[2] * 0.45;
    window.__setCam(
      tx + face.x * 40 + side.x * 52,
      p[1] + 34,
      tz + face.z * 40 + side.z * 52,
      tx, p[1] * 0.55, tz
    );
  });
  await sleep(500);
  await shoot(path.join(REPO, 'screenshots', 'dragon-wide.png'),
    [0.05, 0.05, 0.95, 0.95],
    (f) => f.dark > 0.08 && f.bronze > 0.06);
  console.log('screenshot: dragon-wide.png');

  await browser.close();
  process.exit(0);
})().catch((e) => {
  console.error('SCRIPT ERROR:', e);
  process.exit(2);
});
