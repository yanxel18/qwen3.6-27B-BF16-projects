// Headless verification for TOKYO TOWER.
// Usage: node .shots/check-tokyo-tower.js  (from repo root)
// Boots the page in headless Chrome (SwiftShader), waits for the "raising
// 333 meters of steel…" veil to lift, then asserts: no runtime errors, the HUD
// is populated (truss members / triangles / fps), the day-dusk-night modes
// switch, the camera presets fly, and the orbit toggle works. Re-captures the
// four tokyo-tower-*.png shots on the way through.
const path = require("path");
const fs = require("fs");
const puppeteer = require("puppeteer-core");

const CHROME =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const REPO = path.resolve(__dirname, "..");
const OUT = path.join(REPO, "screenshots");
const FILE =
  "file:///" + path.join(REPO, "tokyo-tower.html").replace(/\\/g, "/");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const hardTimer = setTimeout(() => {
  console.error("HARD TIMEOUT");
  process.exit(2);
}, 240000);

let failures = 0;
function check(name, ok, detail) {
  console.log(
    (ok ? "PASS" : "FAIL") + "  " + name + (detail ? "  [" + detail + "]" : "")
  );
  if (!ok) failures++;
}

const num = (s) => parseInt(String(s).replace(/[^0-9]/g, ""), 10) || 0;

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
      "--hide-scrollbars",
      "--force-color-profile=srgb",
      "--mute-audio",
      "--window-size=1280,800",
    ],
  });

  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("console: " + m.text());
  });

  await page.goto(FILE, { waitUntil: "load", timeout: 60000 });

  // The tower is ~19 bays of merged beams + 340 instanced subdivided boxes;
  // SwiftShader needs a while to compile and draw it.
  await page.waitForFunction(
    () => {
      const v = document.getElementById("veil");
      return v && v.classList.contains("gone");
    },
    { timeout: 90000 }
  );
  await sleep(4000); // let the first frames settle and the HUD fill in

  const boot = await page.evaluate(() => ({
    errShown: document.getElementById("err").style.display === "flex",
    errText: document.getElementById("err").textContent.slice(0, 400),
    hasCanvas: !!document.querySelector("canvas"),
    veilGone: document.getElementById("veil").classList.contains("gone"),
    truss: document.getElementById("stTruss").textContent,
    tris: document.getElementById("stPoly").textContent,
    fps: document.getElementById("stFps").textContent,
    mode: document.getElementById("stMode").textContent,
    cam: document.getElementById("stCam").textContent,
  }));

  check("no runtime errors on boot", !boot.errShown, boot.errText);
  check("loading veil lifted", boot.veilGone);
  check("webgl canvas mounted", boot.hasCanvas);
  check("HUD reports truss members", num(boot.truss) > 0, boot.truss);
  check("HUD reports live triangles", num(boot.tris) > 0, boot.tris);
  check("HUD reports fps", num(boot.fps) > 0, boot.fps);
  check("boots in night mode", boot.mode === "night", boot.mode);

  // ---- time-of-day modes -------------------------------------------------
  // Every mode parameter is exponentially lerped, so give each switch time to
  // land before reading the HUD back.
  const modes = [
    ["#bDay", "day", "tokyo-tower-day.png"],
    ["#bDusk", "dusk", "tokyo-tower-dusk.png"],
    ["#bNight", "night", "tokyo-tower-night.png"],
  ];
  for (const [sel, want, shot] of modes) {
    await page.click(sel);
    await sleep(4500);
    const got = await page.evaluate(
      () => document.getElementById("stMode").textContent
    );
    check("mode button switches to " + want, got === want, got);
    const on = await page.evaluate(
      (s) => document.querySelector(s).classList.contains("on"),
      sel
    );
    check(want + " button shows active state", on);
    await page.screenshot({ path: path.join(OUT, shot) });
  }

  // ---- camera presets ----------------------------------------------------
  const camBefore = await page.evaluate(
    () => document.getElementById("stCam").textContent
  );
  await page.click("#bTop");
  await sleep(3000);
  const camTop = await page.evaluate(
    () => document.getElementById("stCam").textContent
  );
  check("main-deck preset flies the camera in", num(camTop) < num(camBefore), camBefore + " -> " + camTop);
  await sleep(1500);
  await page.screenshot({ path: path.join(OUT, "tokyo-tower-deck.png") });

  await page.click("#bFoot");
  await sleep(3000);
  const camFoot = await page.evaluate(
    () => document.getElementById("stCam").textContent
  );
  check("foot preset pulls the camera back", num(camFoot) > num(camTop), camTop + " -> " + camFoot);

  // ---- orbit toggle ------------------------------------------------------
  const orbitBefore = await page.evaluate(
    () => document.getElementById("bOrbit").classList.contains("on")
  );
  await page.click("#bOrbit");
  const orbitAfter = await page.evaluate(
    () => document.getElementById("bOrbit").classList.contains("on")
  );
  check("orbit toggle flips", orbitBefore !== orbitAfter);

  // ---- frame is actually drawing ----------------------------------------
  // Two captures a second apart must differ: cars, pedestrians, beacons and
  // the searchlights all move every frame.
  const a = await page.screenshot({ encoding: "base64" });
  await sleep(1200);
  const b = await page.screenshot({ encoding: "base64" });
  check("scene is animating frame to frame", a !== b);

  check("no console errors across the whole run", errors.length === 0, errors.join(" | "));

  console.log(
    "\nHUD  truss=" + boot.truss + "  triangles=" + boot.tris +
    "  fps=" + boot.fps + "  cam=" + camFoot
  );
  console.log(
    failures === 0
      ? "TOKYO TOWER: all checks passed"
      : "TOKYO TOWER: " + failures + " check(s) failed"
  );

  await browser.close();
  clearTimeout(hardTimer);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => {
  console.error("FAILED: " + (e && e.stack ? e.stack : e));
  process.exit(1);
});