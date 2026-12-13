// Throwaway diagnostic #2: isolate what makes check-index.js's image settle
// wait hang. Runs the predicate twice — once clean, once after the same
// lightbox interaction check-index.js performs — and reports per-image state.
const puppeteer = require("puppeteer-core");
const path = require("path");
const REPO = path.resolve(__dirname, "..");
const fileUrl = (p) => "file:///" + p.replace(/\\/g, "/");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PREDICT = `
  [...document.images].map((im, i) => ({
    i,
    src: im.getAttribute('src'),
    complete: im.complete,
    nw: im.naturalWidth,
    loading: im.loading,
    fails: !(im.complete || !im.getAttribute('src'))
  })).filter(o => o.fails)
`;

async function trial(label, doLightbox) {
  const t0 = Date.now();
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--force-color-profile=srgb", "--hide-scrollbars"],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto(fileUrl(path.join(REPO, "index.html")), { waitUntil: "load" });
  await sleep(3000);

  if (doLightbox) {
    await page.click("figure.shot .shot-frame");
    await sleep(300);
    await page.keyboard.press("ArrowRight");
    await sleep(150);
    await page.keyboard.press("Escape");
    await sleep(200);
  }

  await page.evaluate(async () => {
    const h = document.body.scrollHeight;
    for (let y = 0; y <= h; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 90));
    }
    window.scrollTo(0, 0);
  });

  // Poll the predicate for up to 20s, reporting what still fails.
  let last = null;
  for (let s = 0; s < 20; s++) {
    last = await page.evaluate(PREDICT);
    if (last.length === 0) break;
    await sleep(1000);
  }
  console.log(
    label + ": settle " + (last.length === 0 ? "OK" : "STILL FAILING") +
    " after " + (Date.now() - t0) + "ms; failing=" + last.length
  );
  if (last.length) console.log("  " + JSON.stringify(last.slice(0, 10)));
  await browser.close();
}

(async () => {
  await trial("clean        ", false);
  await trial("after-lightbox", true);
})().catch((e) => {
  console.error("FATAL " + (e && e.stack ? e.stack : e));
  process.exit(1);
});