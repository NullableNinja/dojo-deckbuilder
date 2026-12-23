// Shots of the real kept-aside note, seeded through its visit-storage carry (paper-fu-kept-aside-v1): the note module
// reads undismissed notices back as the page loads, so the shot renders the real component with no code change.
// Uses the shot harness's own context (seeded randomness, frozen clock, reduced motion, veteran save).
//   node kept-note-shots.mjs <repo checkout with the harness> <built dist> <out dir>
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [repo, dist, out] = process.argv.slice(2).map((path) => resolve(path));
const harness = (path) => import(pathToFileURL(join(repo, path)).href);
const { SIZES, parseArgs, shotContext } = await harness("scripts/probes/shots.mjs");
const { loadPlaywright, serveDist, veteranSave } = await harness("scripts/measure/perf-audit.mjs");

const NOTES = {
  kept: { key: "paper-fu:paper-fu-field-test-v1", label: "Corporate Ladder record", result: "kept", outcome: "kept-here" },
  "not-stored": { key: "paper-fu:paper-fu-field-test-v1", label: "Corporate Ladder record", result: "not-stored", outcome: "kept-here" },
};
const sizes = SIZES.filter((size) => ["phone-390", "desktop"].includes(size.name));
const opts = parseArgs(["--routes", "home"]);
mkdirSync(out, { recursive: true });
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: ["--disable-font-subpixel-positioning"] });
const server = await serveDist(dist);
let failed = 0;
try {
  for (const [name, note] of Object.entries(NOTES)) for (const size of sizes) for (const theme of ["light", "dark"]) {
    const context = await shotContext(browser, { size, theme, saved: veteranSave(), opts });
    await context.addInitScript((entry) => sessionStorage.setItem("paper-fu:paper-fu-kept-aside-v1", JSON.stringify([entry])), note);
    const page = await context.newPage();
    await page.goto(`${server.origin}${server.base}`);
    const toast = page.locator(".paper-toast--note", { hasText: note.label }).first();
    try {
      await toast.waitFor({ state: "visible", timeout: 30_000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(2_000); // the shell settles (the nav marker) before the capture, so both builds are shot at rest
      const file = `${name}-note-${size.name}-${theme}`;
      await toast.screenshot({ path: join(out, `${file}.png`), animations: "disabled" });
      await page.screenshot({ path: join(out, `${file}-screen.png`), animations: "disabled" });
      console.log(`✓ ${file}: ${(await toast.innerText()).replace(/\s+/g, " ")}`);
    } catch (error) { failed += 1; console.log(`✗ ${name} ${size.name} ${theme}: ${error.message}`); }
    await context.close();
  }
} finally { await browser.close(); server.close(); }
process.exitCode = failed ? 1 : 0;
