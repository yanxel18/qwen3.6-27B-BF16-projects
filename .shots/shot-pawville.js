// Captures the extra Pawville screens the pitch page needs, so the Pawville
// section can show real Pawville shots instead of a stand-in from another app:
//   screenshots/pawville-garden.png   (the garden room)
//   screenshots/pawville-shop.png     (the shop panel)
// Every capture asserts the on-screen state it claims, so a shot that did not
// actually switch fails loudly instead of shipping. Also reports console errors.
const puppeteer = require("puppeteer-core");
const path = require("path");
const REPO = path.resolve(__dirname, "..");
const OUT = path.join(REPO, "screenshots");
const fileUrl = (p) => "file:///" + p.replace(/\\/g, "/");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const hardTimer = setTimeout(() => {
  console.error("HARD TIMEOUT");
  process.exit(2);
}, 120000);

let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? "  [" + detail + "]" : ""));
  if (!ok) failures++;
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: "new",
    args: [
      "--no-sandbox",
      "--hide-scrollbars",
      "--force-color-profile=srgb",
      "--mute-audio",
    ],
  });

  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("console: " + m.text());
  });

  await page.goto(fileUrl(path.join(REPO, "pawville", "index.html")), {
    waitUntil: "load",
    timeout: 30000,
  });
  await sleep(3000); // let the SVG stage render + idle anim settle

  // ---------- garden room ----------
  await page.click('.room-tab[data-room="garden"]');
  await sleep(2500);
  const garden = await page.evaluate(() => ({
    active: document
      .querySelector('.room-tab[data-room="garden"]')
      .classList.contains("active"),
    livingOff: !document
      .querySelector('.room-tab[data-room="living"]')
      .classList.contains("active"),
    stageKids: document.getElementById("stage").childElementCount,
  }));
  check("garden tab is active", garden.active);
  check("living tab deactivated", garden.livingOff);
  check("stage still has SVG content", garden.stageKids > 0, String(garden.stageKids));
  await page.screenshot({ path: path.join(OUT, "pawville-garden.png") });

  // ---------- shop panel ----------
  await page.click('#tabs .tab[data-tab="shop"]');
  await sleep(1500);
  const shop = await page.evaluate(() => ({
    panelActive: document.getElementById("panel-shop").classList.contains("active"),
    petOff: !document.getElementById("panel-pet").classList.contains("active"),
    items: document.getElementById("shop-grid").childElementCount,
    cats: document.getElementById("shop-cats").childElementCount,
  }));
  check("shop panel is active", shop.panelActive);
  check("creator panel deactivated", shop.petOff);
  check("shop grid populated", shop.items > 0, shop.items + " items");
  check("shop categories rendered", shop.cats > 0, shop.cats + " categories");
  await page.screenshot({ path: path.join(OUT, "pawville-shop.png") });

  check("no console errors", errors.length === 0, errors.join(" | "));

  console.log(
    failures === 0
      ? "PAWVILLE SHOTS: all checks passed"
      : "PAWVILLE SHOTS: " + failures + " check(s) failed"
  );
  await browser.close();
  clearTimeout(hardTimer);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => {
  console.error("FAILED: " + (e && e.stack ? e.stack : e));
  process.exit(1);
});