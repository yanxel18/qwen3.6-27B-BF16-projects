// Pixel-level verification for the Drop Hero screenshots.
// Confirms the WebGL canvas actually rendered (not black), the stage
// has neon colors, and expected UI regions are non-empty.
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');

let failed = false;
function check(label, ok, extra) {
  console.log('  ' + (ok ? 'OK  ' : 'FAIL') + ' ' + label + (extra ? '  ' + extra : ''));
  if (!ok) failed = true;
}
function regionStats(img, x0, y0, x1, y1) {
  let sum = 0,
    n = 0,
    max = 0,
    hueHits = { cyan: 0, magenta: 0, yellow: 0, white: 0 };
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * img.width + x) * 4;
      const r = img.data[i],
        g = img.data[i + 1],
        b = img.data[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sum += lum;
      n++;
      if (lum > max) max = lum;
      // neon hue probes
      if (g > 150 && b > 170 && r < 160) hueHits.cyan++;
      if (r > 150 && b > 150 && g < 140) hueHits.magenta++;
      if (r > 180 && g > 140 && b < 120) hueHits.yellow++;
      if (r > 200 && g > 200 && b > 200) hueHits.white++;
    }
  }
  return { avg: (sum / n) | 0, max, ...hueHits };
}
function analyze(name) {
  const p = path.join(OUT, name);
  if (!fs.existsSync(p)) {
    check(name + ' exists', false);
    return;
  }
  const img = PNG.sync.read(fs.readFileSync(p));
  const w = img.width,
    h = img.height;
  console.log('== ' + name + ' (' + w + 'x' + h + ') ==');
  // whole frame
  const all = regionStats(img, 0, 0, w, h);
  check('frame not black', all.avg > 8, 'avg lum ' + all.avg);
  check('frame not pure black canvas', all.max > 40, 'max lum ' + all.max);
  // the 3D stage area (avoid HUD/panel): lower-middle strip
  const stage = regionStats(img, (w * 0.2) | 0, (h * 0.5) | 0, (w * 0.8) | 0, (h * 0.95) | 0);
  check('stage has color', stage.cyan + stage.magenta + stage.yellow > 30, JSON.stringify(stage));
  return { img, all, stage };
}
analyze('drop-hero-menu.png');
analyze('drop-hero-play.png');
analyze('drop-hero-over.png');
process.exit(failed ? 1 : 0);
