// Screenshot capture for the qwen-27B-test-apps README.
// Usage: node .shots/shot.js   (from the repo root)
// Walks every app + screen with headless Chrome and writes PNGs to screenshots/.
const puppeteer = require('puppeteer-core');
const path = require('path');

const CHROME =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
let mismatches = 0;
async function shot(page, name, elSelector = null, expect = null) {
  // DOM fingerprint: assert what screen is actually on display
  if (expect) {
    const shown = await page.evaluate(() => {
      if (
        document.getElementById('boot') &&
        !document.getElementById('boot').classList.contains('done')
      )
        return 'boot';
      if (
        document.getElementById('shade') &&
        document.getElementById('shade').classList.contains('open')
      )
        return 'shade';
      if (
        document.getElementById('recents') &&
        document.getElementById('recents').classList.contains('shown')
      )
        return 'recents';
      const a = document.querySelector('.app.on');
      return a ? a.id.replace('view-', '') : 'home';
    });
    const ok = shown === expect;
    if (!ok) mismatches++;
    console.log(
      '  state=' +
        shown +
        ' expected=' +
        expect +
        (ok ? '  OK' : '  <<< MISMATCH')
    );
  }
  const el = elSelector ? await page.$(elSelector) : null;
  await (el || page).screenshot({ path: path.join(OUT, name) });
  n++;
  console.log('  [' + n + '] ' + name);
}

async function newPage(browser, w, h, dpr = 1) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr });
  return page;
}

(async () => {
  const errors = [];
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--force-color-profile=srgb', '--hide-scrollbars', '--mute-audio'],
  });
  const wire = (p) => {
    p.on('pageerror', (e) => errors.push(p._urlTag + ': ' + e.message));
    p.on('console', (m) => {
      if (m.type() === 'error')
        errors.push(p._urlTag + ' [console] ' + m.text());
    });
  };

  /* ================= NOVA OS ================= */
  console.log('== nova-os ==');
  let page = await newPage(browser, 1000, 950, 2);
  page._urlTag = 'nova';
  wire(page);
  await page.goto(fileUrl(path.join(REPO, 'nova-os.html')), {
    waitUntil: 'load',
  });
  await sleep(400);
  await shot(page, 'nova-os-boot.png', '.device', 'boot');
  await page.waitForFunction(
    "document.getElementById('boot').classList.contains('done')",
    { timeout: 8000 }
  );
  await sleep(500);
  await shot(page, 'nova-os-home.png', '.device', 'home');

  // seed notes + calendar events so those apps look alive
  await page.evaluate(() => {
    const now = Date.now();
    const notes = [
      {
        id: 'n1',
        title: 'Nova OS launch plan',
        body: 'Ship the README with screenshots.\nTag v1.0 and push to git.',
        ts: now - 3600e3,
      },
      {
        id: 'n2',
        title: 'Game ideas',
        body: 'Rooftop parkour mode for Rail Rush?',
        ts: now - 86400e3,
      },
    ];
    const iso = (off) => {
      const x = new Date(Date.now() + off * 86400e3);
      return (
        x.getFullYear() +
        '-' +
        String(x.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(x.getDate()).padStart(2, '0')
      );
    };
    const events = {
      [iso(0)]: [
        { id: 'e1', t: 'README tour', c: '#7C3AED' },
        { id: 'e2', t: 'Coffee with team', c: '#F59E0B' },
      ],
      [iso(2)]: [{ id: 'e3', t: 'Deploy to git', c: '#EC4899' }],
    };
    localStorage.setItem('nova.notes', JSON.stringify(notes));
    localStorage.setItem('nova.events', JSON.stringify(events));
  });

  const APPS = [
    ['calc', 'nova-os-calc.png'],
    ['wx', 'nova-os-weather.png'],
    ['calendar', 'nova-os-calendar.png'],
    ['notes', 'nova-os-notes.png'],
    ['snake', 'nova-os-snake.png'],
    ['g2048', 'nova-os-2048.png'],
    ['clock', 'nova-os-clock.png'],
    ['settings', 'nova-os-settings.png'],
  ];
  const waitApp = (id) =>
    page.waitForFunction(
      (aid) => {
        const v = document.getElementById('view-' + aid);
        return v && v.classList.contains('on');
      },
      { timeout: 8000 },
      id
    );
  const goHome = async () => {
    await page.click('#nbHome');
    await page.waitForFunction(
      "() => !document.getElementById('stage').classList.contains('live')",
      { timeout: 8000 }
    );
    await sleep(250);
  };

  for (const [id, name] of APPS) {
    await page.click('#ico-' + id);
    await waitApp(id);
    await sleep(650);
    if (id === 'calc') {
      // 12 × 8 =
      for (const k of ['1', '2', '*', '8', '=']) {
        await page.click('.ck[data-k="' + k + '"]');
        await sleep(90);
      }
      await sleep(150);
    }
    await shot(page, name, '.device', id);
    await goHome();
  }

  // embedded games (srcdoc iframes)
  await page.click('#ico-subway');
  await waitApp('subway');
  await page.waitForFunction(
    "() => { const f = document.querySelector('#view-subway iframe'); return f && f.contentDocument && f.contentDocument.readyState === 'complete'; }",
    { timeout: 30000 }
  );
  await sleep(2500);
  await shot(page, 'nova-os-subway.png', '.device', 'subway');
  await goHome();

  await page.click('#ico-firewall');
  await waitApp('firewall');
  await sleep(1200);
  await shot(page, 'nova-os-firewall.png', '.device', 'firewall');
  await goHome();

  await page.click('#ico-space');
  await waitApp('space');
  await sleep(2600); // boot anim -> title
  await shot(page, 'nova-os-space.png', '.device', 'space');
  await goHome();

  // notification shade
  await page.evaluate('openShade()');
  await sleep(750);
  await shot(page, 'nova-os-shade.png', '.device', 'shade');
  await page.evaluate('closeShade()');
  await sleep(400);

  // recents (all apps above are still in the stack)
  await page.evaluate('showRecents()');
  await sleep(800);
  await shot(page, 'nova-os-recents.png', '.device', 'recents');
  await page.close();

  /* ================= RAIL RUSH 3D ================= */
  console.log('== subway-rush ==');
  page = await newPage(browser, 1280, 800);
  page._urlTag = 'subway';
  wire(page);
  await page.goto(fileUrl(path.join(REPO, 'subway-rush.html')), {
    waitUntil: 'load',
  });
  const subState = () =>
    page.evaluate(() => {
      const vis = (id) => !document.getElementById(id).classList.contains('hidden');
      if (vis('cdnfail')) return 'cdnfail';
      if (vis('menu')) return 'menu';
      if (vis('over')) return 'over';
      if (vis('paused')) return 'paused';
      if (vis('hud')) return 'run';
      return 'unknown';
    });
  const checkState = async (label) => {
    const s = await subState();
    const ok = s === label;
    if (!ok) mismatches++;
    console.log(
      '  state=' + s + ' expected=' + label + (ok ? '  OK' : '  <<< MISMATCH')
    );
  };
  await sleep(2500); // three.js CDN + scene build
  await checkState('menu');
  await shot(page, 'rail-rush-menu.png');
  await page.keyboard.press('Space');
  await sleep(4200);
  await checkState('run');
  await shot(page, 'rail-rush-play.png');
  await page.keyboard.press('p');
  await sleep(500);
  await checkState('paused');
  await shot(page, 'rail-rush-paused.png');
  await page.keyboard.press('p');
  await sleep(700);
  await page.evaluate('crash()');
  await sleep(2100); // crash() plays a 1.2s slow-mo, then shows the overlay
  await checkState('over');
  await shot(page, 'rail-rush-gameover.png');
  await page.close();

  /* ================= FIREWALL ================= */
  console.log('== firewall ==');
  page = await newPage(browser, 1280, 800);
  page._urlTag = 'firewall';
  wire(page);
  await page.goto(fileUrl(path.join(REPO, 'firewall.html')), {
    waitUntil: 'load',
  });
  const fwState = () =>
    page.evaluate(() => {
      const vis = (id) => !document.getElementById(id).classList.contains('hidden');
      const cred = document.getElementById('cred').textContent;
      if (vis('tpanel')) return 'tower-panel (cred ' + cred + ')';
      if (vis('overlay'))
        return 'overlay: ' + document.getElementById('ovTitle').textContent;
      return 'game (cred ' + cred + ')';
    });
  const checkFw = async (prefix) => {
    const s = await fwState();
    const ok = s.startsWith(prefix);
    if (!ok) mismatches++;
    console.log(
      '  state=' + s + ' expected~' + prefix + (ok ? '  OK' : '  <<< MISMATCH')
    );
  };
  await sleep(1000);
  await checkFw('overlay: FIREWALL');
  await shot(page, 'firewall-boot.png');
  await page.click('#ovBtn');
  await sleep(800);
  await checkFw('game');
  // place PULSE + LANCE (140 credits exactly)
  const box = await page.$eval('#cv', (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  const toScreen = (wx, wy) => [
    box.x + (wx / 960) * box.w,
    box.y + (wy / 540) * box.h,
  ];
  // aim at cell CENTERS — points on 60px grid lines are floored by cellAt
  await page.keyboard.press('1');
  await sleep(150);
  let [x, y] = toScreen(400, 150);
  await page.mouse.click(x, y);
  await sleep(350);
  await page.keyboard.press('2');
  await sleep(150);
  [x, y] = toScreen(400, 390);
  await page.mouse.click(x, y);
  await sleep(350);
  await page.click('#waveBtn');
  await sleep(3800);
  await checkFw('game');
  await shot(page, 'firewall-play.png');
  // tower inspect panel (PULSE sits at cell 6,2 -> center 390,150)
  [x, y] = toScreen(390, 150);
  await page.mouse.click(x, y);
  await sleep(500);
  await checkFw('tower-panel');
  await shot(page, 'firewall-tower.png');
  await page.keyboard.press('Escape');
  await page.close();

  /* ================= SPACE IMPACT ================= */
  console.log('== space-impact ==');
  page = await newPage(browser, 1280, 800);
  page._urlTag = 'space';
  wire(page);
  await page.goto(fileUrl(path.join(REPO, 'space-impact.html')), {
    waitUntil: 'load',
  });
  const spState = () => page.evaluate(() => document.body.dataset.state);
  const checkSp = async (label) => {
    const s = await spState();
    const ok = s === label;
    if (!ok) mismatches++;
    console.log(
      '  state=' + s + ' expected=' + label + (ok ? '  OK' : '  <<< MISMATCH')
    );
  };
  await sleep(300); // boot anim runs ~0.75s from load; grab it early
  if ((await spState()) !== 'boot') {
    await page.reload({ waitUntil: 'load' });
    await sleep(300);
  }
  await checkSp('boot');
  await shot(page, 'space-impact-boot.png');
  await page.mouse.click(640, 400);
  await sleep(700);
  await checkSp('title');
  await shot(page, 'space-impact-title.png');
  await page.mouse.click(640, 400);
  await sleep(600);
  await page.keyboard.down('Space');
  await sleep(2600);
  await page.keyboard.up('Space');
  await checkSp('play');
  await shot(page, 'space-impact-play.png');
  await page.keyboard.press('p');
  await sleep(500);
  await checkSp('pause');
  await shot(page, 'space-impact-paused.png');
  await page.close();

  /* ================= SAFARI START PAGE ================= */
  console.log('== safari-start-page ==');
  page = await newPage(browser, 1280, 720);
  page._urlTag = 'safari';
  wire(page);
  await page.goto(fileUrl(path.join(REPO, 'safari-start-page.html')), {
    waitUntil: 'load',
  });
  await sleep(900);
  const clockTxt = await page.evaluate(
    () => document.getElementById('clock').textContent
  );
  console.log('  live clock shows: ' + clockTxt);
  await shot(page, 'safari-start-page.png');
  await page.close();

  await browser.close();
  console.log(
    '\nDone: ' +
      n +
      ' screenshots -> ' +
      OUT +
      (mismatches ? '  (' + mismatches + ' STATE MISMATCHES!)' : '  (all states verified)')
  );
  if (errors.length) {
    console.log('\nPage errors:');
    for (const e of errors) console.log('  - ' + e);
  } else {
    console.log('No page errors.');
  }
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
