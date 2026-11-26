// Verifies the captured screenshots: pixel stats + targeted color checks,
// then re-runs the pages headlessly to assert interactive DOM state.
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const puppeteer = require('puppeteer-core');

const CHROME =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stats(file) {
  const png = PNG.sync.read(fs.readFileSync(file));
  const { width: w, height: h, data } = png;
  let sum = 0,
    sum2 = 0,
    n = 0;
  for (let i = 0; i < data.length; i += 4) {
    const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    sum += l;
    sum2 += l * l;
    n++;
  }
  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  return { w, h, mean, std };
}

function colorCount(file, target, tol = 26, region = null) {
  const png = PNG.sync.read(fs.readFileSync(file));
  const { width: w, height: h, data } = png;
  const x0 = region ? region[0] : 0;
  const y0 = region ? region[1] : 0;
  const x1 = region ? region[0] + region[2] : w;
  const y1 = region ? region[1] + region[3] : h;
  let c = 0;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      if (
        Math.abs(data[i] - target[0]) <= tol &&
        Math.abs(data[i + 1] - target[1]) <= tol &&
        Math.abs(data[i + 2] - target[2]) <= tol
      )
        c++;
    }
  return c;
}

(async () => {
  console.log('== pixel stats ==');
  const files = fs
    .readdirSync(OUT)
    .filter((f) => f.endsWith('.png'))
    .sort();
  for (const f of files) {
    const s = stats(path.join(OUT, f));
    const flag =
      s.mean < 8 && s.std < 4 ? '  <<< BLANK?' : s.std < 3 ? '  <<< FLAT?' : '';
    console.log(
      `  ${f.padEnd(28)} ${s.w}x${s.h}  mean=${s.mean.toFixed(1)} std=${s.std.toFixed(1)}${flag}`
    );
  }

  // targeted checks
  console.log('\n== targeted color checks ==');
  const checks = [
    // space-impact: LCD green in center area
    ...['space-impact-boot', 'space-impact-title', 'space-impact-play', 'space-impact-paused'].map(
      (f) => [f + '.png', 'lcd-green', [181, 207, 171], 30, [400, 30, 480, 740]]
    ),
    // firewall: PULSE cyan + LANCE violet towers on the board
    ['firewall-play.png', 'pulse-cyan', [34, 211, 238], 40],
    ['firewall-play.png', 'lance-violet', [167, 139, 250], 40],
    ['firewall-tower.png', 'pulse-cyan', [34, 211, 238], 40],
    // nova subway in device: sky-blue gradient of the app (icon) present
    ['nova-os-subway.png', 'subway-blue', [14, 165, 233], 50],
    // safari: wallpaper orange glow present
    ['safari-start-page.png', 'autumn-orange', [255, 145, 60], 60],
  ];
  for (const [f, label, rgb, tol, region] of checks) {
    const c = colorCount(path.join(OUT, f), rgb, tol, region);
    console.log(`  ${f} ${label}: ${c} px ${c > 50 ? 'OK' : '<<< MISSING?'}`);
  }

  console.log('\n== DOM assertions ==');
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--mute-audio'],
  });

  // nova: seeded notes + calendar events render
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 1000, height: 950 });
    await p.goto(fileUrl(path.join(REPO, 'nova-os.html')), {
      waitUntil: 'load',
    });
    await p.waitForFunction(
      "document.getElementById('boot').classList.contains('done')",
      { timeout: 8000 }
    );
    await p.evaluate(() => {
      const now = Date.now();
      localStorage.setItem(
        'nova.notes',
        JSON.stringify([
          {
            id: 'n1',
            title: 'Nova OS launch plan',
            body: 'Ship the README with screenshots.',
            ts: now - 3600e3,
          },
        ])
      );
      const d = new Date();
      const iso =
        d.getFullYear() +
        '-' +
        String(d.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(d.getDate()).padStart(2, '0');
      localStorage.setItem(
        'nova.events',
        JSON.stringify({ [iso]: [{ id: 'e1', t: 'README tour', c: '#7C3AED' }] })
      );
    });
    await p.click('#ico-notes');
    await p.waitForFunction(
      "() => { const v = document.getElementById('view-notes'); return v && v.classList.contains('on'); }",
      { timeout: 8000 }
    );
    await sleep(650);
    const notesOk = await p.evaluate(
      () =>
        document
          .querySelector('#view-notes .note-list')
          ?.textContent.includes('Nova OS launch plan')
    );
    console.log(`  nova notes list shows seeded note: ${notesOk ? 'OK' : 'FAIL'}`);
    await p.click('#nbHome');
    await p.waitForFunction(
      "() => !document.getElementById('stage').classList.contains('live')",
      { timeout: 8000 }
    );
    await sleep(250);
    await p.click('#ico-calendar');
    await p.waitForFunction(
      "() => { const v = document.getElementById('view-calendar'); return v && v.classList.contains('on'); }",
      { timeout: 8000 }
    );
    await sleep(650);
    const dotsOk = await p.evaluate(
      () => document.querySelectorAll('#view-calendar .cd-dots i').length > 0
    );
    console.log(`  nova calendar shows event dots: ${dotsOk ? 'OK' : 'FAIL'}`);
    await p.close();
  }

  // firewall: placing PULSE+LANCE spends all 140 credits
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 800 });
    await p.goto(fileUrl(path.join(REPO, 'firewall.html')), {
      waitUntil: 'load',
    });
    await sleep(800);
    await p.click('#ovBtn');
    await sleep(600);
    const box = await p.$eval('#cv', (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
    const toScreen = (wx, wy) => [
      box.x + (wx / 960) * box.w,
      box.y + (wy / 540) * box.h,
    ];
    await p.keyboard.press('1');
    await p.mouse.click(...toScreen(400, 180));
    await sleep(200);
    await p.keyboard.press('2');
    await p.mouse.click(...toScreen(400, 360));
    await sleep(300);
    const cred = await p.evaluate(() =>
      document.getElementById('cred').textContent
    );
    console.log(`  firewall credits after 2 towers: ${cred} ${cred === '0' ? 'OK' : '<<< towers not placed?'}`);
    await p.close();
  }

  // space: state machine boot -> title -> play
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 800 });
    await p.goto(fileUrl(path.join(REPO, 'space-impact.html')), {
      waitUntil: 'load',
    });
    await sleep(500);
    const s0 = await p.evaluate(() => document.body.dataset.state);
    await p.mouse.click(640, 400);
    await sleep(400);
    const s1 = await p.evaluate(() => document.body.dataset.state);
    await p.mouse.click(640, 400);
    await sleep(400);
    const s2 = await p.evaluate(() => document.body.dataset.state);
    console.log(
      `  space states: ${s0} -> ${s1} -> ${s2} ${s0 === 'boot' && s1 === 'title' && s2 === 'play' ? 'OK' : '<<< unexpected'}`
    );
    await p.close();
  }

  // subway: menu visible, start works, crash shows overlay
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 800 });
    await p.goto(fileUrl(path.join(REPO, 'subway-rush.html')), {
      waitUntil: 'load',
    });
    await sleep(2500);
    const menuOk = await p.evaluate(
      () => !document.getElementById('menu').classList.contains('hidden')
    );
    await p.keyboard.press('Space');
    await sleep(1200);
    const playing = await p.evaluate(
      () => document.getElementById('hud').classList.contains('hidden') === false
    );
    await p.evaluate('crash()');
    await sleep(2100); // 1.2s slow-mo death, then overlay
    const overOk = await p.evaluate(
      () => !document.getElementById('over').classList.contains('hidden')
    );
    console.log(
      `  subway menu/playing/gameover: ${menuOk}/${playing}/${overOk} ${menuOk && playing && overOk ? 'OK' : '<<< unexpected'}`
    );
    await p.close();
  }

  await browser.close();
  console.log('\nverify done');
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
