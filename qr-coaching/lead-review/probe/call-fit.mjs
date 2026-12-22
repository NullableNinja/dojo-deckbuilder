// At the first coaching break: is the whole call (its last row, Take over) inside the reel's visible box, and does the
// reel scroll to reach it? Prints per size: the Take over button's bottom, the dialog's visible bottom, and overflow.
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const [repo, base, sizes = "phone-360,phone-390,phone-412"] = process.argv.slice(2);
const shots = await import(pathToFileURL(join(resolve(repo), "scripts/probes/shots.mjs")).href);
const { veteranSave } = await import(pathToFileURL(join(resolve(repo), "scripts/measure/perf-audit.mjs")).href);
const { chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright");
const browser = await chromium.launch();
for (const size of shots.SIZES.filter((entry) => sizes.split(",").includes(entry.name))) {
  const context = await shots.shotContext(browser, { size, theme: "light", saved: veteranSave(), opts: shots.parseArgs(["--routes", "review"]) });
  const page = await context.newPage();
  await page.goto(`${base}#review`); await shots.settle(page); await shots.closePassingNotes(page);
  await page.locator(".qr-start").click(); await page.locator(".bout-reel__skip").click();
  await page.waitForSelector(".qr-call", { state: "visible" }); if (process.env.EXTRA_CSS) await page.addStyleTag({ path: process.env.EXTRA_CSS }); await page.waitForTimeout(500);
  const fit = await page.evaluate(() => {
    const reel = document.querySelector(".bout-reel"); const box = reel.getBoundingClientRect();
    const take = document.querySelector(".qr-call-takeover button").getBoundingClientRect();
    const words = document.querySelector(".qr-call-takeover span").getBoundingClientRect();
    const style = getComputedStyle(reel);
    return { dialogBottom: Math.round(box.bottom), takeBottom: Math.round(take.bottom), wordsBottom: Math.round(words.bottom), overflowY: style.overflowY, scrolls: reel.scrollHeight > reel.clientHeight, scrollHeight: reel.scrollHeight, clientHeight: reel.clientHeight };
  });
  console.log(size.name, JSON.stringify(fit));
  await context.close();
}
await browser.close();
