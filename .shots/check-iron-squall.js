// Headless verification for IRON SQUALL.
// Usage: node .shots/check-iron-squall.js  (from repo root)
// Boots the page in headless Chrome (SwiftShader), clicks Engage, simulates
// gameplay, and asserts: no shader/runtime errors, 1M+ live triangles,
// sane FPS, HUD updates, and captures screenshots.
const path = require("path");
const fs = require("fs");
const puppeteer = require("puppeteer-core");

const CHROME =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const REPO = path.resolve(__dirname, "..");
const OUT = path.join(REPO, "screenshots");
const FILE = "file:///" + path.join(REPO, "iron-squall.html").replace(/\\/g, "/");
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
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });

  const consoleErrors = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => consoleErrors.push("pageerror: " + e.message));

  await page.goto(FILE, { waitUntil: "load", timeout: 60000 });
  // boot does texture+mesh synthesis; give SwiftShader time
  await sleep(9000);

  const boot = await page.evaluate(() => ({
    errVisible: document.getElementById("errbox").style.display === "block",
    errText: document.getElementById("errbox").textContent.slice(0, 2000),
    overlayVisible: !document.getElementById("overlay").classList.contains("hidden"),
    hasCanvas: !!document.getElementById("gl"),
    tri: document.getElementById("triNum").textContent,
  }));
  check("no shader/boot errors", !boot.errVisible, boot.errText || "");
  check("start overlay shown", boot.overlayVisible);

  await page.screenshot({ path: path.join(OUT, "iron-squall-menu.png") });

  // engage
  await page.click("#playBtn");
  await sleep(4000);
  // pointer lock (granted in headless too) swallows real mouse clicks on HUD
  // buttons; release it before clicking chrome.
  await page.evaluate(() => document.exitPointerLock && document.exitPointerLock());

  // drive forward + fire for a while
  await page.keyboard.down("w");
  await sleep(1500);
  await page.keyboard.down("Shift");
  await sleep(1200);
  await page.keyboard.up("Shift");
  await page.mouse.down();
  await sleep(900);
  await page.mouse.up();
  await page.keyboard.up("w");
  await sleep(2500);

  const mid = await page.evaluate(() => ({
    errVisible: document.getElementById("errbox").style.display === "block",
    errText: document.getElementById("errbox").textContent.slice(0, 2000),
    tri: document.getElementById("triNum").textContent,
    fps: document.getElementById("fpsNum").textContent,
    wave: document.getElementById("waveNum").textContent,
    score: document.getElementById("scoreNum").textContent,
    hull: document.getElementById("hullFill").style.transform,
    overlayHidden: document.getElementById("overlay").classList.contains("hidden"),
  }));
  check("no runtime errors during play", !mid.errVisible, mid.errText || "");
  check("overlay hidden after engage", mid.overlayHidden);
  check("wave counter advanced", parseInt(mid.wave, 10) >= 1, "wave=" + mid.wave);
  const triM = mid.tri.endsWith("M") ? parseFloat(mid.tri) * 1e6 : parseFloat(mid.tri) * 1e3;
  check("live triangles >= 1,000,000 (ULTRA)", triM >= 1_000_000, "tris=" + mid.tri);
  check("FPS reported", parseInt(mid.fps, 10) > 0, "fps=" + mid.fps);

  await page.screenshot({ path: path.join(OUT, "iron-squall-play.png") });

  // preset toggle
  await page.evaluate(() => document.exitPointerLock && document.exitPointerLock());
  await page.click("#presetBtn");
  await sleep(2500);
  const bal = await page.evaluate(() => ({
    preset: document.getElementById("presetNum").textContent,
    tri: document.getElementById("triNum").textContent,
    errVisible: document.getElementById("errbox").style.display === "block",
  }));
  check("preset toggles to BALANCED", bal.preset === "BALANCED", bal.preset);
  const balM = bal.tri.endsWith("M") ? parseFloat(bal.tri) * 1e6 : parseFloat(bal.tri) * 1e3;
  check("balanced ~500k triangles", balM >= 400_000 && balM <= 700_000, "tris=" + bal.tri);
  check("no errors after preset toggle", !bal.errVisible);
  await page.screenshot({ path: path.join(OUT, "iron-squall-balanced.png") });

  // back to ultra + restart
  await page.evaluate(() => document.exitPointerLock && document.exitPointerLock());
  await page.click("#presetBtn");
  await sleep(1500);
  await page.click("#restartBtn");
  await sleep(2000);
  const rst = await page.evaluate(() => ({
    hull: document.getElementById("hullFill").style.transform,
    hullVal: (typeof tank !== "undefined") ? tank.hull : -1,
    score: document.getElementById("scoreNum").textContent,
    errVisible: document.getElementById("errbox").style.display === "block",
  }));
  check("restart resets hull", rst.hullVal === 100 || rst.hull === "scaleX(1)",
        "hull=" + rst.hullVal + " css=" + rst.hull);
  check("restart resets score", rst.score === "0", rst.score);
  check("no errors after restart", !rst.errVisible);

  // let it run to exercise lightning + waves
  await sleep(9000);
  await page.screenshot({ path: path.join(OUT, "iron-squall-storm.png") });

  const realErrors = consoleErrors.filter(
    (t) => !/Automatic fallback to software WebGL/i.test(t)
  );
  check("no console/page errors", realErrors.length === 0, realErrors.slice(0, 3).join(" | "));

  await browser.close();
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : "\n" + failures + " CHECK(S) FAILED");
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => {
  console.error("harness error:", e);
  process.exit(2);
});