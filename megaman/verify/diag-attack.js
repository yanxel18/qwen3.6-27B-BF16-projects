// MEGA-CORE 10 — diagnostic: capture what the player looks like while firing.
// Boots index.html?stage=1, holds KeyX, screenshots a burst of frames, and
// dumps the runtime 'fire' frame of p_x/p_a plus i_muzzle as PNGs.
'use strict';
const puppeteer = require('../../.shots/node_modules/puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8479;
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };

function serve () {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      let file = path.join(ROOT, urlPath);
      if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

(async () => {
  const server = await serve();
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--window-size=800,480'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 800, height: 480 });
  page.on('console', m => { if (m.type() === 'error') console.log('PAGE ERR:', m.text()); });
  page.on('pageerror', e => console.log('PAGE EXC:', e.message));
  await page.goto(`http://127.0.0.1:${PORT}/index.html?stage=1`, { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 6000));

  // dump runtime frames
  const dumps = await page.evaluate(() => {
    const out = {};
    const grab = (key, frame) => {
      const tex = window.MCG.game.textures.get(key);
      if (!tex) return null;
      const src = tex.getSourceImage();
      const fm = tex.get(frame);
      const c = document.createElement('canvas');
      c.width = fm.width; c.height = fm.height;
      c.getContext('2d').drawImage(src, fm.x, fm.y, fm.width, fm.height, 0, 0, fm.width, fm.height);
      return c.toDataURL('image/png');
    };
    out.p_x_fire = grab('p_x', 'fire');
    out.p_x_idle0 = grab('p_x', 'idle0');
    out.p_a_fire = grab('p_a', 'fire');
    out.i_muzzle = grab('i_muzzle', '__BASE');
    return out;
  });
  for (const [name, data] of Object.entries(dumps)) {
    if (!data) { console.log('dump', name, 'missing'); continue; }
    fs.writeFileSync(path.join(__dirname, 'diag-' + name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
    console.log('dump', name, 'saved');
  }

  // hold fire and capture
  await page.keyboard.down('KeyX');
  for (let i = 0; i < 6; i++) {
    await new Promise(r => setTimeout(r, 120));
    await page.screenshot({ path: path.join(__dirname, `diag-shot-${i}.png`) });
  }
  await page.keyboard.up('KeyX');
  console.log('done');
  await browser.close();
  server.close();
})().catch(e => { console.error(e); process.exit(1); });