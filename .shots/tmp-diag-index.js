// Throwaway diagnostic: why does check-index.js time out in the image step?
const puppeteer = require("puppeteer-core");
const path = require("path");
const REPO = path.resolve(__dirname, "..");
const fileUrl = (p) => "file:///" + p.replace(/\\/g, "/");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const t0 = Date.now();
  const browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--force-color-profile=srgb", "--hide-scrollbars"],
  });
  const errors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("console: " + m.text());
  });
  await page.goto(fileUrl(path.join(REPO, "index.html")), { waitUntil: "load" });
  console.log("load at " + (Date.now() - t0) + "ms");

  // How many images are lazy, and how tall is the page?
  const meta = await page.evaluate(() => ({
    total: document.images.length,
    lazy: [...document.images].filter((i) => i.loading === "lazy").length,
    loaded: [...document.images].filter((i) => i.complete && i.naturalWidth > 0).length,
    height: document.body.scrollHeight,
    tokyo: !!document.getElementById("tokyo"),
    tokyoImgs: [...document.querySelectorAll("#tokyo img")].map(
      (i) => i.getAttribute("src")
    ),
    cards: document.querySelectorAll(".lcard").length,
    navLinks: document.querySelectorAll(".nav-links a").length,
  }));
  console.log(JSON.stringify(meta, null, 1));

  // Scroll fully with a realistic pause, then re-measure.
  await page.evaluate(async () => {
    const h = document.body.scrollHeight;
    for (let y = 0; y <= h; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 90));
    }
  });
  console.log("fast scroll done at " + (Date.now() - t0) + "ms");
  await sleep(2500);

  const after = await page.evaluate(() => ({
    loaded: [...document.images].filter((i) => i.complete && i.naturalWidth > 0).length,
    notLoaded: [...document.images]
      .filter((i) => !(i.complete && i.naturalWidth > 0))
      .map((i) => i.getAttribute("src")),
    revealsShown: [...document.querySelectorAll(".rv")].filter((e) =>
      e.classList.contains("in")
    ).length,
    revealsTotal: document.querySelectorAll(".rv").length,
  }));
  console.log(
    "after scroll+2.5s: loaded=" + after.loaded + "/" + meta.total +
    "  reveals=" + after.revealsShown + "/" + after.revealsTotal
  );
  console.log("still-unloaded (" + after.notLoaded.length + "): " + JSON.stringify(after.notLoaded.slice(0, 12)));

  // Now time the exact loop check-index.js runs, scrolled back to top.
  await page.evaluate(() => window.scrollTo(0, 0));
  const t1 = Date.now();
  const res = await page.evaluate(async () => {
    const wait = (im) =>
      new Promise((res) => {
        im.onload = res;
        im.onerror = res;
        setTimeout(res, 2500);
      });
    const imgs = [...document.images].filter((im) => im.getAttribute("src"));
    let bad = [], slow = 0;
    for (const im of imgs) {
      const s = Date.now();
      if (!(im.complete && im.naturalWidth > 0)) await wait(im);
      if (Date.now() - s > 1000) slow++;
      if (im.naturalWidth === 0) bad.push(im.src);
    }
    return { total: imgs.length, bad, slow };
  });
  console.log(
    "check-index image loop took " + (Date.now() - t1) + "ms for " + res.total +
    " images; slow(>1s)=" + res.slow + "; broken=" + JSON.stringify(res.bad)
  );
  console.log("errors: " + (errors.length ? errors.join(" | ") : "none"));
  await browser.close();
})().catch((e) => {
  console.error("FATAL " + (e && e.stack ? e.stack : e));
  process.exit(1);
});