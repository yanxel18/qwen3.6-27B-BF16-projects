// Smoke test for minecraft/index.html: boot, play, UI, errors.
const puppeteer = require('puppeteer-core');
const path = require('path');
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hardTimer = setTimeout(() => {
  console.error('HARD TIMEOUT');
  process.exit(2);
}, 120000);
(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--use-gl=swiftshader'],
  });
  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  await page
    .goto(fileUrl(path.join(REPO, 'minecraft', 'index.html')), {
      waitUntil: 'load',
    })
    .catch((e) => errors.push('goto: ' + e.message));
  await sleep(4000);

  const boot = await page.evaluate(() => ({
    chunks: world.chunks.size,
    playerY: player.y.toFixed(1),
    onScreen: renderer.info.render.calls,
    three: THREE.REVISION,
  }));
  console.log('boot: ' + JSON.stringify(boot));

  // start playing
  await page.click('#btnPlay');
  await sleep(6000);
  const play = await page.evaluate(() => ({
    playing,
    chunks: world.chunks.size,
    fps,
    player: [player.x.toFixed(1), player.y.toFixed(1), player.z.toFixed(1)],
    mobs: mobs.length,
    drawCalls: renderer.info.render.calls,
    webgl: renderer.info.programs ? renderer.info.programs.length : -1,
  }));
  console.log('play: ' + JSON.stringify(play));
  await page.screenshot({ path: path.join(REPO, 'screenshots', 'minecraft-play.png') });

  // inventory (E)
  await page.keyboard.press('KeyE');
  await sleep(400);
  const invOpen = await page.evaluate(
    () => !document.getElementById('inventory').classList.contains('hidden')
  );
  console.log('inventory opens on E: ' + invOpen);
  // icon pixel check: every non-empty slot must have a canvas with drawn pixels
  const iconCheck = await page.evaluate(() => {
    const slots = [...document.querySelectorAll('#invGrid .slot, #hotbar .slot')];
    const filled = slots.filter((s) => s.querySelector('canvas'));
    let painted = 0;
    for (const s of filled) {
      const cv = s.querySelector('canvas');
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let nonEmpty = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) nonEmpty++;
      if (nonEmpty > 40) painted++;
    }
    // hotbar icons too
    return { slots: slots.length, filled: filled.length, painted };
  });
  console.log('icons: ' + JSON.stringify(iconCheck));
  await page.screenshot({ path: path.join(REPO, 'screenshots', 'minecraft-inventory.png') });
  // interaction: lift -> held visible, place, right-click split, close returns stack
  const before = await page.evaluate(
    () => inv.reduce((n, s) => n + (s ? s.count : 0), 0)
  );
  await page.evaluate(() => {
    const s = document.querySelectorAll('#invGrid .slot');
    s[0].dispatchEvent(new MouseEvent('mousedown', { button: 0 })); // lift planks
  });
  const heldShown = await page.evaluate(
    () => document.getElementById('held').style.display === 'block'
  );
  await page.evaluate(() => {
    const s = document.querySelectorAll('#invGrid .slot');
    s[10].dispatchEvent(new MouseEvent('mousedown', { button: 0 })); // place in empty slot 10
  });
  await page.evaluate(() => {
    const s = document.querySelectorAll('#invGrid .slot');
    s[10].dispatchEvent(new MouseEvent('mousedown', { button: 2 })); // split in half
  });
  const split = await page.evaluate(() => ({
    held: picking ? picking.count : 0,
    slot10: inv[10] ? inv[10].count : 0,
  }));
  await page.keyboard.press('Escape'); // close -> held stack must return
  await sleep(300);
  const invClosed = await page.evaluate(
    () => document.getElementById('inventory').classList.contains('hidden')
  );
  const after = await page.evaluate(
    () => inv.reduce((n, s) => n + (s ? s.count : 0), 0)
  );
  console.log(
    `inventory: closed=${invClosed} heldVisible=${heldShown} split=${JSON.stringify(split)} conserved=${before === after} (${before} -> ${after})`
  );

  // creative flight: C to toggle, double-tap Space, hold Space to rise
  await page.evaluate(() => toggleMode());
  await sleep(200);
  await page.keyboard.press('Space');
  await sleep(160);
  await page.keyboard.press('Space');
  await sleep(200);
  const flying = await page.evaluate(() => player.flying);
  const y1 = await page.evaluate(() => player.y);
  await page.evaluate(() => { keys['Space'] = true; });
  await sleep(1500);
  await page.evaluate(() => { keys['Space'] = false; });
  const y2 = await page.evaluate(() => player.y);
  console.log(`flight: toggled=${flying} rose=${(y2 - y1).toFixed(1)}m in 1.5s`);

  // pause menu (Esc releases pointer lock in real life; simulate directly)
  const pauseOpen = await page.evaluate(() => {
    openPause();
    return !document.getElementById('pause').classList.contains('hidden');
  });
  console.log('pause menu: ' + pauseOpen);
  await page.screenshot({ path: path.join(REPO, 'screenshots', 'minecraft-pause.png') });

  await browser.close();
  clearTimeout(hardTimer);
  const realErrors = errors.filter(
    (e) => !/WebGL|GL Driver|SwiftShader|ANGLE|favicon/i.test(e)
  );
  if (realErrors.length) {
    console.log('\nERRORS:');
    realErrors.forEach((e) => console.log('  - ' + e));
    process.exit(1);
  }
  console.log('\nsmoke test passed: ' + (errors.length ? errors.length + ' benign warnings' : 'no console errors'));
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
