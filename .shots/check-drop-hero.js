// Smoke test for drop-hero.html: boot, play, clear, hold, pause,
// top-out, restart — plus README/pitch screenshots.
const puppeteer = require('puppeteer-core');
const path = require('path');
const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'screenshots');
const fileUrl = (p) => 'file:///' + p.replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hardTimer = setTimeout(() => {
  console.error('HARD TIMEOUT');
  process.exit(2);
}, 120000);
let failed = false;
function check(label, ok, extra) {
  console.log('  ' + (ok ? 'OK  ' : 'FAIL') + ' ' + label + (extra ? '  ' + extra : ''));
  if (!ok) failed = true;
}
(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--mute-audio', '--use-gl=swiftshader', '--force-color-profile=srgb'],
  });
  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  await page
    .goto(fileUrl(path.join(REPO, 'drop-hero.html')), {
      waitUntil: 'load',
    })
    .catch((e) => errors.push('goto: ' + e.message));
  await sleep(3000);

  const boot = await page.evaluate(() => ({
    three: typeof THREE !== 'undefined' ? THREE.REVISION : null,
    state: G.state,
    menuShown: !document.getElementById('menu').classList.contains('hidden'),
  }));
  console.log('boot: ' + JSON.stringify(boot));
  check('three.js loaded', !!boot.three, 'r' + boot.three);
  check('starts in menu', boot.state === 'menu' && boot.menuShown);
  await page.screenshot({ path: path.join(OUT, 'drop-hero-menu.png') });

  // poke reactions: clicking a mascot triggers a random cute mood
  const REACT_MOODS = ['shake', 'shy', 'tummy'];
  const moodOf = (who) =>
    page.evaluate(
      (w) =>
        (w === 'melody' ? window.dropHeroDebug.bot : window.dropHeroDebug.friend)
          .userData.mood,
      who
    );
  async function pokeAt(worldPt, who) {
    const px = await page.evaluate((pt) => {
      const c = window.dropHeroDebug.camera;
      const v = new THREE.Vector3(pt[0], pt[1], pt[2]).project(c);
      return {
        x: ((v.x + 1) / 2) * innerWidth,
        y: ((1 - v.y) / 2) * innerHeight,
      };
    }, worldPt);
    await page.mouse.click(px.x, px.y);
    const t0 = Date.now();
    let mood = null;
    while (Date.now() - t0 < 1500) {
      mood = await moodOf(who);
      if (REACT_MOODS.includes(mood)) return mood;
      await sleep(40);
    }
    return mood;
  }
  async function waitIdle(who, ms = 3000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if ((await moodOf(who)) === 'idle') return true;
      await sleep(40);
    }
    return false;
  }

  const pokeHead = await pokeAt([-6, 2.9, 11.6], 'melody');
  check('poke Melody head reacts', REACT_MOODS.includes(pokeHead), pokeHead);
  check(
    'Melody returns to idle',
    await waitIdle('melody'),
    await moodOf('melody')
  );
  const pokeTummy = await pokeAt([-6, 1.15, 11.5], 'melody');
  check('poke Melody tummy reacts', REACT_MOODS.includes(pokeTummy), pokeTummy);
  check('Melody idle again', await waitIdle('melody'));
  // empty click (far from both mascots) must not change her mood
  await page.mouse.click(1180, 700);
  await sleep(450);
  check(
    'empty click stays idle',
    (await moodOf('melody')) === 'idle',
    await moodOf('melody')
  );

  // start. NOTE: headless Chrome can deliver a stray trusted Space during
  // the screenshot->press window, which starts the game a bit early — the
  // checks below are timing-tolerant.
  await page.keyboard.press('Space');
  await sleep(400);
  const st = await page.evaluate(() => ({
    state: G.state,
    piece: G.piece && [G.piece.type, G.piece.x, G.piece.y],
    hud: !document.getElementById('hud').classList.contains('hidden'),
    next: (G.queue || []).length,
  }));
  check(
    'space starts game',
    st.state === 'play' && !!st.piece,
    JSON.stringify(st.piece)
  );
  check('HUD visible', st.hud);
  check('next queue has 3', st.next === 3);

  // Kuromi slides in at game start — poke her once she's on stage
  await sleep(1700);
  const pokeKuromi = await pokeAt([6, 2.9, 11.6], 'kuromi');
  check('poke Kuromi reacts', REACT_MOODS.includes(pokeKuromi), pokeKuromi);

  // framing: the whole well must fit in view (project corners to NDC)
  const frame = await page.evaluate(() => {
    const c = window.dropHeroDebug.camera;
    const proj = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(c);
      return [v.x.toFixed(3), v.y.toFixed(3)];
    };
    const worldY = (by) => H - by - 0.5;
    return {
      topLeft: proj(-5.2, 20.4, 0),
      topRight: proj(5.2, 20.4, 0),
      bottomFront: proj(0, 0, 0.8),
      pieceTop: (() => {
        const p = G.piece;
        if (!p) return null;
        return cellsOf(p.m, p.x, p.y).map(([x, y]) => proj(x - 4.5, worldY(y), 0));
      })(),
    };
  });
  const inView = (ndc, mx = 0.94, my = 0.97) =>
    Math.abs(ndc[0]) < mx && Math.abs(ndc[1]) < my;
  check(
    'well top in frame',
    inView(frame.topLeft) && inView(frame.topRight),
    JSON.stringify([frame.topLeft, frame.topRight])
  );
  check('well bottom in frame', inView(frame.bottomFront), JSON.stringify(frame.bottomFront));
  if (frame.pieceTop)
    check(
      'active piece on screen',
      frame.pieceTop.every((p) => inView(p)),
      JSON.stringify(frame.pieceTop)
    );

  // gravity: y grows downward (row 0 = top), 1.2 rows/s at level 1
  const g1 = await page.evaluate(() => G.piece && G.piece.y);
  await sleep(1900);
  const g2 = await page.evaluate(() => ({
    y: G.piece && G.piece.y,
    occupied: G.board.flat().filter(Boolean).length,
  }));
  check('gravity works', g2.y > g1, `y ${g1} -> ${g2.y}`);

  // move + rotate (swap in a T if we drew an O — O is rotationally invariant)
  const before = await page.evaluate(() => {
    if (G.piece.type === 'O') {
      G.piece.type = 'T';
      G.piece.m = SHAPES.T.map((r) => r.slice());
    }
    return [G.piece.x, JSON.stringify(G.piece.m)];
  });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await sleep(120);
  const after = await page.evaluate(() => [G.piece.x, JSON.stringify(G.piece.m)]);
  check('move left works', after[0] < before[0], `${before[0]} -> ${after[0]}`);
  check('rotate works', after[1] !== before[1]);

  // force a line clear and screenshot the judgment popup + ring
  const clr = await page.evaluate(() => {
    for (let x = 0; x < W; x++) if (x !== 5) G.board[19][x] = (x % 7) + 1;
    G.piece = { type: 'I', m: rotMat(SHAPES.I, 1), x: 3, y: 16 };
    const s0 = G.score, l0 = G.lines;
    hardDrop();
    return {
      s0,
      l0,
      score: G.score,
      lines: G.lines,
      judge: document.getElementById('judge').textContent,
      cls: document.getElementById('judge').className,
      hudScore: document.getElementById('scoreVal').textContent,
    };
  });
  check('line clears', clr.lines === clr.l0 + 1, JSON.stringify(clr));
  check('clear scores', clr.score > clr.s0, `+${clr.score - clr.s0}`);
  check('judgment popup', clr.judge === 'GOOD' && /good/.test(clr.cls), clr.judge);
  check('HUD score padded', /^\d{7}$/.test(clr.hudScore), clr.hudScore);
  check(
    'bot cheers on a single clear',
    (await page.evaluate(() => window.dropHeroDebug.botMood())) === 'cheer'
  );

  // regression: locked blocks must persist as stack meshes (they used to
  // vanish because the stack was never re-synced after a lock)
  const stack = await page.evaluate(() => {
    G.board = Array.from({ length: H }, () => Array(W).fill(0));
    G.piece = { type: 'O', m: SHAPES.O.map((r) => r.slice()), x: 0, y: 18 };
    lockPiece();
    return {
      occupied: G.board.flat().filter(Boolean).length,
      visible: window.dropHeroDebug.stackVisible(),
    };
  });
  check(
    'locked blocks persist in the stack',
    stack.occupied === 4 && stack.visible === 4,
    JSON.stringify(stack)
  );
  await sleep(240);
  await page.screenshot({ path: path.join(OUT, 'drop-hero-play.png') });

  // TETRIS: four rows at once — bot explodes, friend slides in
  const t4 = await page.evaluate(() => {
    for (let y = 16; y < 20; y++)
      for (let x = 0; x < W; x++) if (x !== 5) G.board[y][x] = (x % 7) + 1;
    G.piece = { type: 'I', m: rotMat(SHAPES.I, 1), x: 3, y: 16 };
    hardDrop();
    return {
      judge: document.getElementById('judge').textContent,
      mood: window.dropHeroDebug.botMood(),
      friend: window.dropHeroDebug.friendVisible(),
    };
  });
  check('tetris judgment', t4.judge === 'TETRIS!', t4.judge);
  check('bot explodes on tetris', t4.mood === 'explode', t4.mood);
  check('friend slides in on tetris', t4.friend === true);

  // hold
  const h = await page.evaluate(() => {
    const t0 = G.piece.type;
    doHold();
    return { t0, hold: G.holdType, piece: G.piece.type, can: G.canHold };
  });
  check('hold works', h.hold === h.t0 && !h.can, JSON.stringify(h));

  // pause / resume
  await page.keyboard.press('KeyP');
  await sleep(150);
  const p1 = await page.evaluate(() => ({
    state: G.state,
    shown: !document.getElementById('paused').classList.contains('hidden'),
  }));
  check('pause works', p1.state === 'pause' && p1.shown);
  await page.keyboard.press('KeyP');
  await sleep(150);
  check('resume works', (await page.evaluate(() => G.state)) === 'play');

  // top-out -> game over
  await page.evaluate(() => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) G.board[y][x] = (x % 7) + 1;
    G.piece = { type: 'O', m: SHAPES.O.map((r) => r.slice()), x: 4, y: -2 };
    lockPiece();
  });
  await sleep(1500);
  const over = await page.evaluate(() => ({
    state: G.state,
    shown: !document.getElementById('over').classList.contains('hidden'),
    best: localStorage.getItem('drophero_best'),
    final: document.getElementById('finalScore').textContent,
  }));
  check('game over after top-out', over.state === 'over' && over.shown, JSON.stringify(over));
  check('best persisted', over.best !== null && parseInt(over.best, 10) > 0, 'best=' + over.best);
  check('final score 7-digit', /^\d{7}$/.test(over.final), over.final);
  await sleep(300);
  await page.screenshot({ path: path.join(OUT, 'drop-hero-over.png') });

  // restart with R
  await page.keyboard.press('KeyR');
  await sleep(400);
  check('R restarts', (await page.evaluate(() => G.state)) === 'play');

  // mute toggle
  await page.keyboard.press('KeyM');
  const muted = await page.evaluate(() => Sfx.getMuted());
  check('M mutes', muted === true);

  await browser.close();
  clearTimeout(hardTimer);
  console.log(
    errors.length
      ? 'errors:\n' + errors.join('\n')
      : 'no page/console errors'
  );
  if (errors.length) failed = true;
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('SCRIPT ERROR:', e);
  process.exit(2);
});
