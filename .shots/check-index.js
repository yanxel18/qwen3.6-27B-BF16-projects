// QA for index.html (the pitch page): console errors, image loads,
// lightbox behavior, reveal animation, plus preview screenshots.
const puppeteer = require('puppeteer-core');
const path = require('path');
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hardTimer = setTimeout(() => {
  console.error('HARD TIMEOUT — giving up');
  process.exit(2);
}, 100000);
(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--force-color-profile=srgb', '--hide-scrollbars'],
  });
  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  await page
    .goto(fileUrl(path.join(REPO, 'index.html')), { waitUntil: 'load' })
    .catch((e) => errors.push('goto: ' + e.message));
  await sleep(3000); // let fonts + first images settle

  // 2. lightbox: open first shot, arrow, esc
  await page.click('figure.shot .shot-frame');
  await sleep(300);
  const lbOpen = await page.evaluate(
    () => !document.getElementById('lightbox').hidden
  );
  const lbCount1 = await page.evaluate(
    () => document.getElementById('lbCount').textContent
  );
  await page.keyboard.press('ArrowRight');
  await sleep(150);
  const lbCount2 = await page.evaluate(
    () => document.getElementById('lbCount').textContent
  );
  const focusOnClose = await page.evaluate(
    () => document.activeElement === document.getElementById('lbClose')
  );
  await page.keyboard.press('Escape');
  await sleep(200);
  const lbClosed = await page.evaluate(
    () => document.getElementById('lightbox').hidden
  );
  const focusRestored = await page.evaluate(
    () => document.activeElement && document.activeElement.classList.contains('shot-frame')
  );
  console.log(
    `lightbox: open=${lbOpen} count=${lbCount1} next=${lbCount2} closeFocused=${focusOnClose} escCloses=${lbClosed} focusRestored=${focusRestored}`
  );

  // 3. scroll through the page; reveals should all fire
  await page.evaluate(async () => {
    const h = document.body.scrollHeight;
    for (let y = 0; y <= h; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 90));
    }
    window.scrollTo(0, 0);
  });
  // The page is ~36,000px tall and 85 of its 87 images are lazy, so a fast
  // scroll sweep only *triggers* them — and scrolling back to the top leaves
  // most of them never started at all (verified: ~44 stay complete:false).
  // Measuring reveals or image state here reads as a false failure, and the
  // decode loop below then burns its 2.5s per-image cap on every one. Force
  // them all eager and load in parallel, so the report below is truthful.
  await page.evaluate(async () => {
    const imgs = [...document.images].filter((im) => im.getAttribute('src'));
    imgs.forEach((im) => {
      im.loading = 'eager';
    });
    await Promise.all(
      imgs.map(
        (im) =>
          im.complete
            ? Promise.resolve()
            : new Promise((res) => {
                im.onload = res;
                im.onerror = res;
                setTimeout(res, 8000);
              })
      )
    );
  });
  await sleep(600);
  const reveal = await page.evaluate(() => {
    const all = [...document.querySelectorAll('.rv')];
    return {
      total: all.length,
      shown: all.filter((el) => el.classList.contains('in')).length,
    };
  });
  console.log(`reveals: ${reveal.shown}/${reveal.total} shown after full scroll`);

  // 1b. every image must actually decode (checked after the scroll so
  // lazy-loaded images have been pulled in)
  const imgReport = await page.evaluate(async () => {
    const wait = (im) =>
      new Promise((res) => {
        im.onload = res;
        im.onerror = res;
        setTimeout(res, 2500); // never block on a src that won't fire
      });
    // skip the lightbox placeholder (src="") — its empty attr resolves to this
    // page's URL and would be reported as a fake broken image
    const imgs = [...document.images].filter(
      (im) => im.getAttribute('src')
    );
    let bad = [];
    for (const im of imgs) {
      if (!(im.complete && im.naturalWidth > 0)) await wait(im);
      if (im.naturalWidth === 0) bad.push(im.src);
    }
    return { total: imgs.length, bad };
  });
  console.log(
    'images: ' +
      imgReport.total +
      ' total, ' +
      (imgReport.bad.length ? 'BROKEN: ' + imgReport.bad.join(', ') : 'all decoded OK')
  );

  // 4. pitch-page screenshots for the README (full-viewport, top-aligned)
  const OUT = path.join(REPO, 'screenshots');
  const shots = [
    ['pitch-hero.png', null],
    ['pitch-lineup.png', 'lineup'],
    ['pitch-nova.png', 'nova'],
    ['pitch-rail.png', 'rail'],
    ['pitch-firewall.png', 'firewall'],
    ['pitch-space.png', 'space'],
    ['pitch-run.png', 'run'],
  ];
  for (const [name, anchor] of shots) {
    if (anchor) {
      await page.evaluate((id) => {
        document.getElementById(id).scrollIntoView({ block: 'start' });
      }, anchor);
    } else {
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await sleep(650);
    await page.screenshot({ path: path.join(OUT, name) });
    console.log('  pitch shot: ' + name);
  }
  console.log('pitch screenshots written to screenshots/pitch-*.png');

  await browser.close();
  clearTimeout(hardTimer);
  if (errors.length) {
    console.log('\nPAGE ERRORS:');
    errors.forEach((e) => console.log('  - ' + e));
    process.exit(1);
  }
  console.log('no page errors.');
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
