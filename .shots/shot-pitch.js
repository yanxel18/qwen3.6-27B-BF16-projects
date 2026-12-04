// Quick render check for the pitch site after adding the Floating Pagoda.
// Loads index.html headlessly, captures the hero + lineup and the #pagoda
// section, then verifies no console errors.
const path = require('path');
const puppeteer = require('D:/GITBUCKET_JENKINS_2023/vba-studio/node_modules/puppeteer-core');
const REPO = path.resolve(__dirname, '..');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.error('HARD TIMEOUT'); process.exit(2); }, 120000);

(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(fileUrl(path.join(REPO, 'index.html')), { waitUntil: 'networkidle0' });

  const hero = await page.evaluate(() => {
    const h1 = document.getElementById('hero-h');
    const stats = Array.from(document.querySelectorAll('.stats b')).map((b) => b.textContent);
    const cards = document.querySelectorAll('.lineup-grid .lcard').length;
    const nav = Array.from(document.querySelectorAll('.nav-links a')).map((a) => a.getAttribute('href'));
    return { h1: h1.textContent.replace(/ /g, ' '), stats, cards, nav };
  });
  console.log('hero: ' + JSON.stringify(hero));

  const pg = await page.evaluate(() => {
    const s = document.getElementById('pagoda');
    if (!s) return null;
    s.scrollIntoView();
    return {
      kicker: s.querySelector('.kicker').textContent,
      h2: s.querySelector('.h2').textContent,
      shots: s.querySelectorAll('figure.shot').length,
      imgs: Array.from(s.querySelectorAll('img')).map((i) => i.getAttribute('src')),
    };
  });
  console.log('pagoda section: ' + JSON.stringify(pg, null, 1));
  await sleep(900);
  await page.screenshot({ path: path.join(REPO, 'screenshots', '__pitch-pagoda.png') });

  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(900);
  await page.screenshot({ path: path.join(REPO, 'screenshots', '__pitch-hero.png') });

  console.log(errors.length ? 'errors:\n' + errors.join('\n') : 'no page/console errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error('SCRIPT ERROR:', e); process.exit(2); });
