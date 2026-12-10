// MEGA-CORE 10 — Milestone 1 verification.
// Serves megaman/ locally, boots the texture-bake harness in headless Chrome,
// fails loudly on any console/page error or missing/blank texture, and writes
// verify/m1-atlas.png as visual proof of the baked pixel art.
// Usage: node megaman/verify/check-m1.js
'use strict';

const puppeteer = require('../../.shots/node_modules/puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8471;
const CHROME =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.json': 'application/json', '.md': 'text/plain'
};

function serve () {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      let file = path.join(ROOT, urlPath);
      if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      if (urlPath === '/favicon.ico') { res.writeHead(204); return res.end(); }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
        file = path.join(file, 'index.html');
      }
      if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

(async () => {
  const server = await serve();
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      '--no-proxy-server',
      '--disable-gpu',
      '--window-size=800,500',
      '--autoplay-policy=no-user-gesture-required'
    ]
  });

  const errors = [];
  const logs = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 800, height: 500 });
    page.on('console', (msg) => {
      const text = msg.text();
      const loc = (msg.location() && msg.location().url) || '';
      logs.push(text + (loc ? '  @' + loc : ''));
      // favicon 404s are noise, not game errors
      if (msg.type() === 'error' && !/favicon/i.test(text + loc)) {
        errors.push('console.error: ' + text + ' ' + loc);
      }
    });
    page.on('pageerror', (err) => errors.push('pageerror: ' + (err.stack || err.message)));

    await page.goto(`http://127.0.0.1:${PORT}/verify/m1_harness.html?atlas=1`, {
      waitUntil: 'networkidle0', timeout: 30000
    });

    // Wait for the harness to finish baking + verifying.
    await page.waitForFunction('window.__DONE === true', { timeout: 20000 });
    const report = await page.evaluate(() => window.__VERIFY);

    // Visual proof of the baked atlas.
    const canvas = await page.$('canvas');
    await canvas.screenshot({ path: path.join(__dirname, 'm1-atlas.png') });

    console.log(`M1 texture verification: ${report.count} keys checked`);
    if (report.errors.length) {
      report.errors.forEach((e) => console.log('  FAIL ' + e));
    }
    logs.filter((l) => l.includes('MEGA-CORE')).forEach((l) => console.log('  log: ' + l));

    const failed = !report.ok || errors.length > 0;
    errors.forEach((e) => console.log('  RUNTIME ' + e));
    console.log(failed
      ? `M1 CHECK FAILED (${report.errors.length} texture errors, ${errors.length} runtime errors)`
      : `M1 CHECK PASSED — ${report.count} textures baked, verified non-blank, zero runtime errors`);
    await browser.close();
    server.close();
    process.exit(failed ? 1 : 0);
  } catch (err) {
    console.error('M1 CHECK ERROR:', err.message);
    errors.forEach((e) => console.log('  ' + e));
    try { await browser.close(); } catch (e) {}
    server.close();
    process.exit(1);
  }
})();