// Renders the installable-app icons from the Paper-Fu mark in public/favicon.svg (docs/platform-plan.md, section 3).
// Run once after the mark changes; the PNGs are committed. Needs Playwright with Chromium:
//   node scripts/build/make-icons.mjs            (Playwright installed in the project)
//   PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node scripts/build/make-icons.mjs
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const mark = await readFile(`${root}public/favicon.svg`, "utf8");
const INK = "#0e2943";
/** The folded star without its rounded tile, for icons that bring their own background. */
const star = mark.replace(/<rect[^>]*\/>/, "").replace(/<svg[^>]*>/, "").replace("</svg>", "").replace(/<!--[\s\S]*?-->/g, "");

const ICONS = [
  // "any": the tile as it is, rounded corners and all.
  { file: "icon-192.png", size: 192, svg: mark },
  { file: "icon-512.png", size: 512, svg: mark },
  // "maskable": full-bleed ink with the star inside the 80% safe circle, so Android's round or squircle crop keeps it.
  { file: "icon-maskable-512.png", size: 512, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${INK}"/><g transform="translate(32 32) scale(.74) translate(-32 -32)">${star}</g></svg>` },
  // iOS: a square with no transparency (iOS rounds the corners itself).
  { file: "apple-touch-icon.png", size: 180, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${INK}"/><g transform="translate(32 32) scale(.86) translate(-32 -32)">${star}</g></svg>` },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const icon of ICONS) {
  const sized = icon.svg.replace(/<svg([^>]*?)(\swidth="\d+")?(\sheight="\d+")?/, `<svg$1 width="${icon.size}" height="${icon.size}"`);
  await page.setViewportSize({ width: icon.size, height: icon.size });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${sized}</body></html>`);
  await page.locator("svg").screenshot({ path: `${root}public/icons/${icon.file}`, omitBackground: true });
  console.log(`public/icons/${icon.file}`);
}
await browser.close();
