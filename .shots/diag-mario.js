// One-off diagnostic: measure intro duration in headless, then log the
// stomp scenario frame-by-frame to find why the stomp check fails.
const puppeteer = require('puppeteer-core');
const path = require('path');
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--use-gl=swiftshader', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
  await page.goto(fileUrl(path.join(REPO, 'super-mario-3d.html')), { waitUntil: 'load' });
  await sleep(3000);

  const t0 = Date.now();
  await page.evaluate(() => window.gameDebug.start(0));
  let st = '';
  while (Date.now() - t0 < 20000) {
    st = await page.evaluate(() => window.gameDebug.state);
    if (st === 'play') break;
    await sleep(50);
  }
  console.log('intro took ' + (Date.now() - t0) + 'ms to reach state=' + st);

  const fps = await page.evaluate(
    () =>
      new Promise((res) => {
        let n = 0;
        const t = performance.now();
        const loop = () => {
          n++;
          if (performance.now() - t < 1000) requestAnimationFrame(loop);
          else res(n);
        };
        requestAnimationFrame(loop);
      })
  );
  console.log('render fps ~' + fps);

  await page.evaluate(() => {
    const d = window.gameDebug;
    const e = d.enemies.find((en) => en.alive && en.type === 'goomba');
    window.__diag = { log: [], target: null };
    if (!e) return;
    e.dir = 0;
    window.__diag.target = { x0: e.x, y0: e.y, hw: e.hw, h: e.h };
    d.teleport(e.x, e.y + 3);
    const iv = setInterval(() => {
      const p = d.player;
      const t = window.__diag.target;
      const g = d.enemies.find(
        (en) => en.type === 'goomba' && Math.abs(en.x - t.x0) < 0.001
      );
      window.__diag.log.push({
        t: Math.round(performance.now()),
        state: d.state,
        py: +p.y.toFixed(3),
        vy: +p.vy.toFixed(2),
        prevY: p.prevY === undefined ? null : +p.prevY.toFixed(3),
        dead: p.dead,
        flagging: p.flagging,
        invuln: +p.invuln.toFixed(2),
        ex: g ? +g.x.toFixed(2) : null,
        ey: g ? g.y : null,
        alive: g ? g.alive : null,
      });
      if (window.__diag.log.length > 120) clearInterval(iv);
    }, 25);
  });

  await sleep(3000);
  const diag = await page.evaluate(() => window.__diag);
  console.log('target: ' + JSON.stringify(diag.target));
  for (const r of diag.log) console.log(JSON.stringify(r));

  await browser.close();
})().catch((e) => {
  console.error('SCRIPT ERROR:', e);
  process.exit(2);
});