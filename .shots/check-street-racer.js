// Headless verification for STREET RACER (VESTA CORTE V12 showroom + night racer).
// Usage: node .shots/check-street-racer.js  (from repo root)
// Boots the page in headless Chrome (SwiftShader), exercises showroom UI,
// DRIVE NOW transition, driving / drift / nitro / camera / Tab-back, asserts
// no shader or runtime errors, and captures screenshots.
const path = require("path");
const fs = require("fs");
const puppeteer = require("puppeteer-core");

const CHROME =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const REPO = path.resolve(__dirname, "..");
const OUT = path.join(REPO, "screenshots");
const FILE = "file:///" + path.join(REPO, "street-racer", "index.html").replace(/\\/g, "/");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? "  [" + detail + "]" : ""));
  if (!ok) failures++;
}

(async () => {
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: "new",
    args: [
      "--no-sandbox",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--disable-gpu-sandbox",
      "--window-size=1280,720",
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });

  const consoleErrors = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => consoleErrors.push("pageerror: " + e.message));

  await page.goto(FILE, { waitUntil: "load", timeout: 90000 });
  // CDN import + PMREM bakes + shader compile under SwiftShader
  await sleep(12000);

  const boot = await page.evaluate(() => ({
    ready: !!window.__SR_READY,
    errVisible: document.getElementById("errbox").style.display === "block",
    errText: document.getElementById("errbox").textContent.slice(0, 1500),
    loaderHidden: document.getElementById("loader").classList.contains("hidden"),
    mode: window.__SR && window.__SR.mode,
  }));
  check("booted without fatal error", boot.ready && !boot.errVisible, boot.errText || "");
  check("loader hidden after boot", boot.loaderHidden);
  check("starts in showroom mode", boot.mode === "showroom", "mode=" + boot.mode);
  await page.screenshot({ path: path.join(OUT, "street-racer-showroom.png") });

  // paint swatch + headlight toggle + camera preset
  const waitTween = async (maxMs = 15000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs){
      if (!(await page.evaluate(() => window.__SR.tweening))) return;
      await sleep(250);
    }
  };
  await page.click('.swatch[data-paint="giallo"]');
  await page.click("#tglLights");
  await sleep(300);
  await page.click("#tglLights");
  await page.click('[data-cam="wheel"]');
  await waitTween();
  await sleep(400);
  await page.click('[data-cam="hero"]');
  await waitTween();
  await sleep(400);
  const ui = await page.evaluate(() => ({
    paint: document.querySelector(".swatch.on").dataset.paint,
    errVisible: document.getElementById("errbox").style.display === "block",
  }));
  check("paint swatch applies", ui.paint === "giallo", ui.paint);
  check("no errors during showroom UI", !ui.errVisible);

  // DRIVE NOW
  await page.click("#driveBtn");
  await sleep(2500);
  const drove = await page.evaluate(() => ({
    mode: window.__SR.mode,
    hudShown: !document.getElementById("hud").classList.contains("hidden"),
    showHidden: document.getElementById("showUI").classList.contains("hidden"),
  }));
  check("transitions to drive mode", drove.mode === "drive", "mode=" + drove.mode);
  check("drive HUD visible", drove.hudShown && drove.showHidden);

  // rivals must actually be on the road: a NaN road height would hide them
  // (three.js skips NaN transforms) while the minimap keeps drawing their dots
  const rivalsVis = await page.evaluate(() => {
    const S = window.__SR;
    return S.objs.RIVALS.map((r) => ({
      y: r.car.group.position.y,
      vis: r.car.group.visible,
      parent: r.car.group.parent === S.objs.drive,
    }));
  });
  check("rival cars mounted at finite road height",
    rivalsVis.every((r) => Number.isFinite(r.y) && Math.abs(r.y) < 3 && r.vis && r.parent),
    JSON.stringify(rivalsVis.map((r) => (Number.isFinite(r.y) ? +r.y.toFixed(2) : "NaN"))));

  // closed-loop auto-steer so the car follows the circuit instead of
  // ploughing straight into a guardrail under headless frame rates
  await page.evaluate(() => {
    const wrap = (a) => {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    };
    window.__auto = setInterval(() => {
      const S = window.__SR;
      const I = S.input;
      const errH = wrap(S.trackHeading - S.heading);
      // PD autopilot (analog+ = steer right = decreasing heading):
      // heading error, lateral centering, yaw-rate damping
      let st = -errH * 2.2 + S.lat * 0.10 + S.race.yaw * 0.30;
      // traffic avoidance: bias away from a rival directly ahead
      const fx = Math.cos(S.heading), fz = -Math.sin(S.heading);
      for (const rv of S.rivals){
        const dx = rv.x - S.race.pos.x, dz = rv.z - S.race.pos.z;
        const ahead = dx * fx + dz * fz;
        if (ahead > 2 && ahead < 45 && Math.abs(rv.off - S.lat) < 2.2)
          st += S.lat > rv.off ? 0.55 : -0.55;
      }
      I.analog = Math.max(-1, Math.min(1, st));
    }, 60);
  });

  // accelerate
  await page.evaluate(() => {
    window.__tel = [];
    window.__frames = 0;
    window.__maxKmh = 0;
    const count = () => { window.__frames++; requestAnimationFrame(count); };
    requestAnimationFrame(count);
    setInterval(() => {
      const S = window.__SR;
      window.__maxKmh = Math.max(window.__maxKmh, S.speedKmh);
      window.__tel.push([
        Math.round(performance.now() / 100) / 10,
        "kmh=" + S.speedKmh.toFixed(0),
        "lat=" + S.lat.toFixed(1),
        "idx=" + S.race.idx,
        "up=" + (S.input.up ? 1 : 0),
        "th=" + S.race.throttle.toFixed(2),
        "f=" + window.__frames,
      ].join(" "));
    }, 400);
  });
  await page.keyboard.down("w");
  await sleep(9000);
  const spd = await page.evaluate(() => ({
    kmh: window.__SR.speedKmh,
    max: window.__maxKmh,
    gear: document.getElementById("gearVal").textContent,
    errVisible: document.getElementById("errbox").style.display === "block",
    tel: window.__tel.slice(-16),
    frames: window.__frames,
  }));
  // peak speed proves the powertrain; final snapshot can follow a contact
  check("accelerates past 100 km/h peak", spd.max > 100 && spd.kmh > 40,
    "peak=" + Math.round(spd.max) + " final=" + Math.round(spd.kmh));
  if (!(spd.max > 100 && spd.kmh > 40)) console.log(spd.tel.join("\n"), "frames=" + spd.frames);
  check("gearbox engaged", spd.gear !== "N", "gear=" + spd.gear);
  check("no runtime errors while driving", !spd.errVisible);
  // mid-race chase view: the pack is bunched here, so traffic.png shows rivals
  await page.screenshot({ path: path.join(OUT, "street-racer-traffic.png") });
  await page.keyboard.press("c");
  await sleep(600);
  await page.screenshot({ path: path.join(OUT, "street-racer-drive.png") });
  await page.keyboard.press("c");
  await page.keyboard.press("c");
  await sleep(400);

  // day mode mid-race: T eases sky, stars, lamps, windows, water and fog
  await page.keyboard.press("t");
  await sleep(3500);
  const day = await page.evaluate(() => ({
    dayK: window.__SR.dayK,
    btn: document.getElementById("timeBtn").textContent,
    errVisible: document.getElementById("errbox").style.display === "block",
  }));
  check("T eases the world into daylight", day.dayK > 0.8 && day.btn === "Time: Day",
    "dayK=" + day.dayK.toFixed(2) + " btn=" + day.btn);
  check("no errors in day mode", !day.errVisible);
  await page.screenshot({ path: path.join(OUT, "street-racer-day.png") });
  await page.keyboard.press("t");
  await sleep(3000);

  // handbrake drift (autopilot off so the input is purely manual)
  await page.evaluate(() => {
    clearInterval(window.__auto);
    window.__SR.input.analog = null;
  });
  await page.keyboard.down("a");
  await page.keyboard.down("Space");
  await sleep(2200);
  const drift = await page.evaluate(() => ({
    drifting: window.__SR.drifting,
    nitro: window.__SR.nitro,
  }));
  await page.screenshot({ path: path.join(OUT, "street-racer-drift.png") });
  await page.keyboard.up("Space");
  await page.keyboard.up("a");
  check("handbrake breaks traction (drift flag)", drift.drifting || drift.nitro > 0.35,
    "drifting=" + drift.drifting + " nitro=" + drift.nitro.toFixed(2));

  // nitro: sample the boost flag + fov while held (headless fps is low)
  await page.evaluate(() => {
    window.__nitroMax = { boost: false, fov: 0 };
    window.__nint = setInterval(() => {
      const S = window.__SR;
      window.__nitroMax.boost = window.__nitroMax.boost || S.boosting;
      window.__nitroMax.fov = Math.max(window.__nitroMax.fov, S.fov);
    }, 80);
  });
  await page.keyboard.down("Shift");
  await sleep(1600);
  const nitro = await page.evaluate(() => {
    clearInterval(window.__nint);
    return { ...window.__nitroMax, kmh: window.__SR.speedKmh };
  });
  await page.keyboard.up("Shift");
  await page.keyboard.up("w");
  check("nitro engages and kicks FOV toward 74",
    nitro.boost && nitro.fov > 62,
    "boost=" + nitro.boost + " fovMax=" + nitro.fov.toFixed(1));
  await page.screenshot({ path: path.join(OUT, "street-racer-nitro.png") });

  // camera cycle + reset
  await page.keyboard.press("c");
  await sleep(400);
  await page.keyboard.press("r");
  await sleep(400);
  const after = await page.evaluate(() => ({
    kmh: window.__SR.speedKmh,
    errVisible: document.getElementById("errbox").style.display === "block",
  }));
  check("R resets to track", after.kmh < 5, "kmh=" + after.kmh.toFixed(1));
  check("no errors after cam/reset", !after.errVisible);

  // Tab back to showroom
  await page.keyboard.press("Tab");
  await sleep(2200);
  const back = await page.evaluate(() => ({
    mode: window.__SR.mode,
    showShown: !document.getElementById("showUI").classList.contains("hidden"),
  }));
  check("Tab returns to showroom", back.mode === "showroom" && back.showShown);

  const realErrors = consoleErrors.filter(
    (t) => !/Automatic fallback to software WebGL/i.test(t)
  );
  check("no console/page errors", realErrors.length === 0, realErrors.slice(0, 4).join(" | "));

  await browser.close();
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : "\n" + failures + " CHECK(S) FAILED");
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => {
  console.error("harness error:", e);
  process.exit(2);
});