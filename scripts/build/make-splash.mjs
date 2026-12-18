#!/usr/bin/env node
// Renders the iOS launch screens (apple-touch-startup-image) from the design tokens and the Paper-Fu mark, in light and
// dark, for the iPhones and iPads in DEVICES, and rewrites the matching <link> tags between the splash markers in
// index.html. Run it after the mark or the canvas tokens change; the PNGs are committed (public/splash/, not
// precached by the service worker, which only takes the build's bundle). Needs Playwright with Chromium:
//   node scripts/build/make-splash.mjs
// The colours are never typed here: the canvas comes from app/ui/globals.css (--pf-canvas, light and dark), the mark
// from public/favicon.svg, so a token change is one rerun. Each PNG is then reduced to a 64-colour palette with Python's
// PIL (as scripts/build/art-intake.mjs converts art): flat art, about a sixth of the size.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

/** Portrait CSS size and pixel ratio of each device class iOS asks a launch screen for. */
const DEVICES = [
  { name: "iPhone SE", width: 375, height: 667, ratio: 2 },
  { name: "iPhone 8 Plus", width: 414, height: 736, ratio: 3 },
  { name: "iPhone X, XS, 11 Pro, 12 mini, 13 mini", width: 375, height: 812, ratio: 3 },
  { name: "iPhone XR, 11", width: 414, height: 896, ratio: 2 },
  { name: "iPhone XS Max, 11 Pro Max", width: 414, height: 896, ratio: 3 },
  { name: "iPhone 12 to 14", width: 390, height: 844, ratio: 3 },
  { name: "iPhone 12 to 13 Pro Max, 14 Plus", width: 428, height: 926, ratio: 3 },
  { name: "iPhone 14 Pro to 16", width: 393, height: 852, ratio: 3 },
  { name: "iPhone 14 Pro Max to 16 Plus", width: 430, height: 932, ratio: 3 },
  { name: "iPhone 16 Pro", width: 402, height: 874, ratio: 3 },
  { name: "iPhone 16 Pro Max", width: 440, height: 956, ratio: 3 },
  { name: "iPad mini, 9.7-inch", width: 768, height: 1024, ratio: 2 },
  { name: "iPad Air, 10.9-inch", width: 820, height: 1180, ratio: 2 },
  { name: "iPad Pro 11-inch", width: 834, height: 1194, ratio: 2 },
  { name: "iPad Pro 12.9-inch", width: 1024, height: 1366, ratio: 2 },
];
const START = "<!-- splash:start (scripts/build/make-splash.mjs writes this block) -->";
const END = "<!-- splash:end -->";

/** The canvas colour of each theme, read from the token file: the first --pf-canvas is light, the dark block's is dark. */
function canvasTokens() {
  const css = readFileSync(`${root}app/ui/globals.css`, "utf8");
  const values = [...css.matchAll(/--pf-canvas:\s*(#[0-9a-fA-F]{3,8})/g)].map((match) => match[1]);
  if (values.length < 2) throw new Error("app/ui/globals.css: expected a light and a dark --pf-canvas");
  return { light: values[0], dark: values[1] };
}

/** One launch screen: the canvas, and the mark centred at a quarter of the short side. */
const page = (colour, mark, size) => `<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;background:${colour}">
  <div style="width:${size}px;height:${size}px">${mark.replace(/<svg/, `<svg width="${size}" height="${size}"`)}</div></body></html>`;

const fileOf = (device, theme) => `splash/${device.width * device.ratio}x${device.height * device.ratio}-${theme}.png`;
const linkOf = (device, theme) => `    <link rel="apple-touch-startup-image" href="%BASE_URL%${fileOf(device, theme)}" media="(device-width: ${device.width}px) and (device-height: ${device.height}px) and (-webkit-device-pixel-ratio: ${device.ratio}) and (orientation: portrait) and (prefers-color-scheme: ${theme})" />`;

const tokens = canvasTokens();
const mark = readFileSync(`${root}public/favicon.svg`, "utf8").replace(/<\?xml[^>]*>/, "");
rmSync(`${root}public/splash`, { recursive: true, force: true });
mkdirSync(`${root}public/splash`, { recursive: true });
const browser = await chromium.launch();
const links = [];
for (const device of DEVICES) for (const theme of ["light", "dark"]) {
  const context = await browser.newContext({ viewport: { width: device.width, height: device.height }, deviceScaleFactor: device.ratio });
  const tab = await context.newPage();
  await tab.setContent(page(tokens[theme], mark, Math.round(Math.min(device.width, device.height) / 4)));
  await tab.screenshot({ path: `${root}public/${fileOf(device, theme)}` });
  await context.close();
  links.push(linkOf(device, theme));
}
await browser.close();
const files = JSON.stringify(DEVICES.flatMap((device) => ["light", "dark"].map((theme) => `${root}public/${fileOf(device, theme)}`)));
execFileSync("python3", ["-c", "import json,sys\nfrom PIL import Image\nfor f in json.loads(sys.argv[1]): Image.open(f).convert('RGB').quantize(colors=64).save(f, optimize=True)", files], { stdio: "inherit" });

const html = readFileSync(`${root}index.html`, "utf8");
const block = `${START}\n${links.join("\n")}\n    ${END}`;
const at = html.indexOf(START);
const next = at >= 0 ? html.slice(0, at) + block + html.slice(html.indexOf(END) + END.length) : html.replace(/(\s*<meta name="apple-mobile-web-app-status-bar-style"[^>]*>)/, `$1\n    ${block}`);
if (next === html && at < 0) throw new Error("index.html: no apple-mobile-web-app-status-bar-style meta to place the splash links after");
writeFileSync(`${root}index.html`, next);
console.log(`${links.length} launch screens in public/splash/, links in index.html`);
