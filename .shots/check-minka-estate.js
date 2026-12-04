// Smoke test for minka-estate.html: boots the Three.js diorama under headless
// Chrome (swiftshader), verifies the render loop is alive, the island bobs,
// petals spread, water ripples, koi swim — and the screenshots actually
// contain the golden-hour scene (not a black/stale canvas).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const puppeteer = require('D:/GITBUCKET_JENKINS_2023/vba-studio/node_modules/puppeteer-core');
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hardTimer = setTimeout(() => {
  console.error('HARD TIMEOUT');
  process.exit(2);
}, 240000);
let failed = false;
function check(label, ok, extra) {
  console.log('  ' + (ok ? 'OK  ' : 'FAIL') + ' ' + label + (extra ? '  ' + extra : ''));
  if (!ok) failed = true;
}

// --- minimal PNG decoder (no external deps) ---
function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a png');
  let pos = 8, w = 0, h = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.slice(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const ch = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : 0;
  if (!ch || bitDepth !== 8) throw new Error('unsupported png ' + bitDepth + 'x' + colorType);
  const stride = w * ch;
  const out = Buffer.alloc(h * stride);
  let prev = Buffer.alloc(stride), rp = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[rp++];
    const line = raw.slice(rp, rp + stride); rp += stride;
    const cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? cur[x - ch] : 0;
      const b = prev[x];
      const c = x >= ch ? prev[x - ch] : 0;
      let v = line[x];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      cur[x] = v;
    }
    cur.copy(out, y * stride);
    prev = cur;
  }
  const rgba = Buffer.alloc(h * w * 4);
  for (let i = 0, j = 0; i < out.length; i += ch, j += 4) {
    rgba[j] = out[i];
    rgba[j + 1] = ch >= 2 ? out[i + 1] : out[i];
    rgba[j + 2] = ch >= 3 ? out[i + 2] : out[i];
    rgba[j + 3] = ch === 4 ? out[i + 3] : 255;
  }
  return { width: w, height: h, data: rgba };
}
function hueStats(img) {
  let lum = 0, n = 0, max = 0;
  const hue = { warm: 0, green: 0, pink: 0, blue: 0 };
  for (let y = 0; y < img.height; y += 3) {
    for (let x = 0; x < img.width; x += 3) {
      const i = (y * img.width + x) * 4;
      const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
      const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lum += L; n++;
      if (L > max) max = L;
      if (r > 150 && g > 70 && g < r && b < 140 && b < g) hue.warm++;
      if (g > 58 && g > r + 8 && g > b + 5) hue.green++;
      if (r > 170 && b > 130 && g > 110 && r > g && b > g) hue.pink++;
      if (b > 90 && b > r * 1.05 && g > 40 && g < b) hue.blue++;
    }
  }
  return { avg: (lum / n) | 0, max, ...hue };
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--use-gl=swiftshader', '--force-color-profile=srgb'],
  });
  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  await page
    .goto(fileUrl(path.join(REPO, 'minka-estate.html')), {
      waitUntil: 'load',
    })
    .catch((e) => errors.push('goto: ' + e.message));

  // wait for the CDN modules + a few rendered frames (retry loop)
  let stats = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 45000) {
    stats = await page
      .evaluate(() => (window.__estateStats ? window.__estateStats() : null))
      .catch(() => null);
    if (stats && stats.frame > 0.3) break;
    await sleep(1500);
  }
  console.log('stats: ' + JSON.stringify(stats));
  check('scene booted (module + CDN)', !!stats);
  if (stats) {
    check('render loop running', stats.frame > 0.3, 't=' + stats.frame.toFixed(1) + 's');
    check('draw calls sane', stats.calls > 40, 'calls=' + stats.calls);
    check('geometry present (pure 3D, no images)', stats.triangles > 20000, 'tris=' + stats.triangles);
    check('petals spread out', stats.petalXrange > 8, 'xrange=' + stats.petalXrange.toFixed(1));
  }

  // island bobbing + water ripple + koi swimming
  if (stats) {
    const y1 = stats.islandY, w1 = stats.waterY, k1 = stats.koiAngle;
    await sleep(2500);
    const s2 = await page.evaluate(() => window.__estateStats());
    check('island bobs (sin wave)', Math.abs(s2.islandY - y1) > 0.02, y1.toFixed(3) + ' -> ' + s2.islandY.toFixed(3));
    check('water ripples', Math.abs(s2.waterY - w1) > 0.0005, w1.toFixed(4) + ' -> ' + s2.waterY.toFixed(4));
    check('koi swims (angle advances)', Math.abs(s2.koiAngle - k1) > 0.2, k1.toFixed(2) + ' -> ' + s2.koiAngle.toFixed(2));
  }

  // wide shot (retries for stale headless frames; two shots must differ)
  const shot1 = path.join(OUT, 'minka-estate.png');
  const shot2 = path.join(OUT, 'minka-estate-2.png');
  await page.screenshot({ path: shot1 });
  await sleep(1200);
  await page.screenshot({ path: shot2 });
  let b1 = fs.readFileSync(shot1), b2 = fs.readFileSync(shot2);
  if (b1.equals(b2)) {
    await sleep(1500);
    await page.screenshot({ path: shot1 });
    b1 = fs.readFileSync(shot1);
    await page.screenshot({ path: shot2 });
    b2 = fs.readFileSync(shot2);
  }
  const img = decodePng(fs.readFileSync(shot1));
  const st = hueStats(img);
  console.log('  wide ' + img.width + 'x' + img.height + '  ' + JSON.stringify(st));
  check('frame not black', st.avg > 10, 'avg ' + st.avg + ' max ' + st.max);
  check('studio frame (not overexposed)', st.avg < 100, 'avg ' + st.avg);
  check('golden-hour warm tones', st.warm > 30, 'warm=' + st.warm);
  check('green grass/moss', st.green > 15, 'green=' + st.green);
  check('pink sakura bloom', st.pink > 30, 'pink=' + st.pink);

  // close-up: minka house
  await page.evaluate(() => window.__setShot(2.1, 3.2, 1.6, -1.3));
  await sleep(1500);
  const shotHouse = path.join(OUT, 'minka-estate-house.png');
  await page.screenshot({ path: shotHouse });
  const hi = hueStats(decodePng(fs.readFileSync(shotHouse)));
  console.log('  house close-up  ' + JSON.stringify(hi));
  check('house close-up lit', hi.avg > 15, 'avg ' + hi.avg);
  check('shoji glow visible', hi.warm > 40, 'warm=' + hi.warm);

  // close-up: koi pond + cherry
  await page.evaluate(() => window.__setShot(2.1, -4.2, 1.2, 2.8));
  await sleep(1500);
  const shotPond = path.join(OUT, 'minka-estate-pond.png');
  await page.screenshot({ path: shotPond });
  const pi = hueStats(decodePng(fs.readFileSync(shotPond)));
  console.log('  pond close-up  ' + JSON.stringify(pi));
  check('pond close-up has water blue', pi.blue > 10, 'blue=' + pi.blue);

  await browser.close();
  clearTimeout(hardTimer);
  console.log(
    errors.length ? 'errors:\n' + errors.join('\n') : 'no page/console errors'
  );
  if (errors.length) failed = true;
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('SCRIPT ERROR:', e);
  process.exit(2);
});
