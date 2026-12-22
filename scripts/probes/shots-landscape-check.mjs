#!/usr/bin/env node
// Browser check that the screenshot harness draws each size as that device (scripts/probes/shots.mjs): real
// --full-page shots of Home, Play and Cards at phone-landscape (844x390), phone-390 and desktop, each PNG read for
// --mark-landscape's marks, which the page paints while the shot is taken: magenta where the landscape-phone layout
// applies, cyan where the touch pointer (pointer: coarse) does. Landscape needs both; the portrait phone only cyan; the
// desktop neither. Before #319, --full-page grew the window to the page (no landscape layout: the Mobile lane's report,
// Dec 18), and Playwright's fullPage capture drops the touch pointer while it draws (the lead's review of #319).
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

/** The PNG's size and the colours of its two marks (landscape at the corner, touch beside it), read in the browser. */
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
      const hex = (x) => `#${[...context.getImageData(x, 8, 1, 1).data].slice(0, 3).map((value) => value.toString(16).padStart(2, "0")).join("")}`;
      return { width: image.width, height: image.height, corner: hex(8), touch: hex(40) };
    }, readFileSync(file).toString("base64"));
  } finally {
    await page.close();
  }
}

/**
 * Whether a pixel shows a mark: magenta (red and blue far above green) for the landscape layout, cyan (green and blue
 * far above red) for the touch pointer. An open dialog's backdrop dims a mark but keeps its hue (a dialog's top layer
 * sits over any z-index, as on Play's first-match offer).
 */
function isMark(hex, kind) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return kind === "landscape" ? r > 2 * g + 20 && b > 2 * g + 20 : g > 2 * r + 20 && b > 2 * r + 20;
}

const server = await serveDist(resolve(option("--dist", "dist")));
const browser = await loadPlaywright().chromium.launch();
let failed = false;
try {
  for (const name of ROUTES) for (const size of ["phone-landscape", "phone-390", "desktop"].map((wanted) => SIZES.find((entry) => entry.name === wanted))) {
    const shot = await shoot(browser, `${server.origin}${server.base}`, { route: routeOf(name), size, theme: "light", save: "veteran", saved: null, opts });
    const png = await readCorner(browser, join(out, shot.file));
    const landscape = isMark(png.corner, "landscape");
    const touch = isMark(png.touch, "touch");
    const ok = !shot.problems.length && landscape === (size.name === "phone-landscape") && touch === size.phone && png.width === size.width && png.height >= size.height;
    if (!ok) failed = true;
    console.log(`${ok ? "✓" : "✗"} ${shot.file}: ${png.width}x${png.height} in a ${shot.window?.width}x${shot.window?.height} window; drawn ${landscape ? "as a landscape phone" : "not landscape"}, ${touch ? "with" : "without"} the touch pointer (marks ${png.corner} ${png.touch})${shot.problems.length ? `; ${shot.problems.join("; ")}` : ""}`);
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? "✗ a full-page shot was not drawn as its size" : `✓ full-page shots are drawn as their size: landscape and touch where they should be (${out})`);
if (failed) process.exit(1);
