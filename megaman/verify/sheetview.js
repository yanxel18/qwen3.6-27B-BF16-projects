// MEGA-CORE 10 — zoomed sheet-region viewer for manual pose mapping.
// Renders reference/<sheet> region (x,y,w,h) at N x zoom on a checkerboard
// background and screenshots it to verify/<out>.png for visual inspection.
// Usage: node megaman/verify/sheetview.js <sheet-rel-path> <x> <y> <w> <h> <zoom> <out>
'use strict';

const puppeteer = require('../../.shots/node_modules/puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8473;
const CHROME =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const [, , sheet, sx, sy, sw, sh, zoom, outName] = process.argv;
const X = parseInt(sx, 10), Y = parseInt(sy, 10);
const W = parseInt(sw, 10), H = parseInt(sh, 10);
const Z = parseInt(zoom, 10) || 4;

function viewHtml (q) {
  const g = (k, d) => (q[k] !== undefined ? q[k] : d);
  const sheet = g('s', ''), X = +g('x', 0), Y = +g('y', 0);
  const W = +g('w', 64), H = +g('h', 64), Z = +g('z', 4);
  return '<!doctype html><body style="margin:0;background:#20242c">' +
    '<canvas id="c"></canvas><script>' +
    'var img=new Image();' +
    'img.onerror=function(){window.__ERR=1;};' +
    'img.onload=function(){' +
    'var c=document.getElementById("c");c.width=' + W * Z + ';c.height=' + H * Z + ';' +
    'var g=c.getContext("2d");g.imageSmoothingEnabled=false;' +
    'for(var yy=0;yy<c.height;yy+=16)for(var xx=0;xx<c.width;xx+=16){g.fillStyle=((xx+yy)/16)%2?"#3a3f4a":"#2b303a";g.fillRect(xx,yy,16,16);}' +
    'g.drawImage(img,' + X + ',' + Y + ',' + W + ',' + H + ',0,0,' + W * Z + ',' + H * Z + ');' +
    'g.strokeStyle="rgba(255,64,64,.55)";g.lineWidth=1;' +
    'for(var gx=0;gx<=' + W + ';gx+=16){g.beginPath();g.moveTo(gx*' + Z + '+.5,0);g.lineTo(gx*' + Z + '+.5,c.height);g.stroke();}' +
    'for(var gy=0;gy<=' + H + ';gy+=16){g.beginPath();g.moveTo(0,gy*' + Z + '+.5);g.lineTo(c.width,gy*' + Z + '+.5);g.stroke();}' +
    'window.__READY=1;};' +
    'img.src="' + sheet + '";' +
    '</script></body>';
}

function serve () {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const raw = req.url.split('?');
      const urlPath = decodeURIComponent(raw[0]);
      if (urlPath === '/view') {
        const q = {};
        (raw[1] || '').split('&').forEach((kv) => {
          if (!kv) return;
          const i = kv.indexOf('=');
          q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
        });
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end(viewHtml(q));
      }
      const file = path.join(ROOT, urlPath);
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
        res.writeHead(404); return res.end('nf');
      }
      res.writeHead(200, { 'Content-Type': 'image/png' });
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
    args: ['--no-proxy-server', '--disable-gpu']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: W * Z + 40, height: H * Z + 60 });
  const qs = 's=' + encodeURIComponent('/reference/' + sheet) +
    '&x=' + X + '&y=' + Y + '&w=' + W + '&h=' + H + '&z=' + Z;
  await page.goto('http://127.0.0.1:' + PORT + '/view?' + qs,
    { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForFunction('window.__READY===1||window.__ERR===1', { timeout: 15000 });
  const err = await page.evaluate(() => window.__ERR || 0);
  if (err) throw new Error('image failed to load: ' + sheet);
  const el = await page.$('#c');
  await el.screenshot({ path: path.resolve(__dirname, outName || 'sheetview.png') });
  await browser.close();
  server.close();
  console.log('wrote ' + (outName || 'sheetview.png'));
})().catch((e) => { console.error(e); process.exit(1); });