// MEGA-CORE 10 — diagnostic 2: identify every sprite drawn on/around the
// player while firing, plus player state (frame/alpha/tint/scale).
'use strict';
const puppeteer = require('../../.shots/node_modules/puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8480;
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
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 768, height: 432 });
  page.on('pageerror', e => console.log('PAGE EXC:', e.message));
  await page.goto(`http://127.0.0.1:${PORT}/index.html?stage=1`, { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 6000));

  const state = async () => page.evaluate(() => {
    const scene = window.MCG.game.scene.getScene('Game');
    const p = scene.player;
    const near = [];
    scene.children.list.forEach(c => {
      if (!c.active || c.type !== 'Image') return;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < 40) near.push({ tex: c.texture.key, x: Math.round(c.x), y: Math.round(c.y),
        sx: +c.scaleX.toFixed(2), sy: +c.scaleY.toFixed(2), alpha: +c.alpha.toFixed(2),
        depth: c.depth, tint: c.tintTopLeft.toString(16), frame: c.frame ? c.frame.name : null });
    });
    return {
      player: { x: Math.round(p.x), y: Math.round(p.y), frame: p.frame.name, tex: p.texture.key,
        alpha: +p.alpha.toFixed(2), sx: p.scaleX, sy: p.scaleY,
        tint: p.tintTopLeft.toString(16), visible: p.visible, flipX: p.flipX },
      near
    };
  });

  await page.keyboard.down('KeyX');
  for (let i = 0; i < 8; i++) {
    await new Promise(r => setTimeout(r, 100));
    const s = await state();
    console.log('--- t' + i, JSON.stringify(s.player));
    s.near.forEach(n => console.log('    near', JSON.stringify(n)));
    await page.screenshot({ path: path.join(__dirname, `diag2-hold-${i}.png`) });
  }
  await page.keyboard.up('KeyX');
  // quick taps: charge pose never reaches T1, only fire pose + muzzle
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('KeyX');
    await new Promise(r => setTimeout(r, 90));
    const s = await state();
    console.log('=== tap' + i, JSON.stringify(s.player));
    s.near.forEach(n => console.log('    near', JSON.stringify(n)));
    await page.screenshot({ path: path.join(__dirname, `diag2-tap-${i}.png`) });
  }
  await browser.close();
  server.close();
})().catch(e => { console.error(e); process.exit(1); });