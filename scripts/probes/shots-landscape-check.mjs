#!/usr/bin/env node
// Browser check that the screenshot harness's landscape phone stays a landscape phone (scripts/probes/shots.mjs). It
// takes real --full-page shots at phone-landscape (844x390) of tall pages and reads each PNG: the page must be captured
// whole (taller than the window) AND laid out as the app lays out a landscape phone, which --mark-landscape shows as a
// magenta square in the corner wherever "(orientation: landscape) and (max-height: 500px)" matches. A portrait phone is
// the control: no square. Before this check, --full-page grew the window to the page's height, so the landscape media
// queries stopped matching and "landscape" full-page shots were not sideways (the Mobile lane's report, Dec 18).
//
//   npm run build && npm run shots:landscape-check -- [--dist dist]
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadPlaywright, serveDist } from "../measure/perf-audit.mjs";
import { SIZES, parseArgs, routeOf, shoot } from "./shots.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : fallback; };
const out = mkdtempSync(join(tmpdir(), "shots-landscape-"));
const opts = parseArgs(["--routes", "home", "--themes", "light", "--scale", "1", "--full-page", "--mark-landscape", "--out", out]);
const ROUTES = ["home", "play", "cards"];

/** The PNG's size and its top-left corner's colour, read in the browser (no image library in the repo). */
async function readCorner(browser, file) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const [r, g, b] = context.getImageData(8, 8, 1, 1).data;
      return { width: image.width, height: image.height, corner: `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}` };
    }, readFileSync(file).toString("base64"));
  } finally {
    await page.close();
  }
}

/**
 * Whether a corner shows the mark: magenta (red and blue far above green), also where an open dialog's backdrop dims
 * it (a dialog's top layer sits over any z-index, as on Play's first-match offer).
 */
function isMark(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return r > 2 * g + 20 && b > 2 * g + 20;
}

const server = await serveDist(resolve(option("--dist", "dist")));
const browser = await loadPlaywright().chromium.launch();
let failed = false;
try {
  for (const name of ROUTES) for (const size of [SIZES.find((entry) => entry.name === "phone-landscape"), SIZES.find((entry) => entry.name === "phone-390")]) {
    const shot = await shoot(browser, `${server.origin}${server.base}`, { route: routeOf(name), size, theme: "light", save: "veteran", saved: null, opts });
    const png = await readCorner(browser, join(out, shot.file));
    const landscape = size.name === "phone-landscape";
    const marked = isMark(png.corner);
    const whole = png.height > size.height;
    const ok = !shot.problems.length && marked === landscape && (!landscape || whole) && png.width === size.width;
    if (!ok) failed = true;
    console.log(`${ok ? "✓" : "✗"} ${shot.file}: ${png.width}x${png.height}, window ${shot.window?.width}x${shot.window?.height}, landscape layout ${shot.window?.landscapePhone}, corner ${png.corner}${shot.problems.length ? `; ${shot.problems.join("; ")}` : ""}`);
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? "✗ a landscape full-page shot was not a landscape phone" : `✓ landscape full-page shots keep the landscape layout (${out})`);
if (failed) process.exit(1);
