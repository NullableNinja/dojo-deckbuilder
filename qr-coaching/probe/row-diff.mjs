// For before/after shots of different heights: the first row that differs from the top, and the first that differs
// counting from the bottom (bottoms aligned), so a change that only adds height shows as one band.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright");
const [before, after] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage();
for (const file of readdirSync(after).filter((name) => name.endsWith(".png"))) {
  const urls = [before, after].map((dir) => `data:image/png;base64,${readFileSync(join(dir, file)).toString("base64")}`);
  const result = await page.evaluate(async ([a, b]) => {
    const load = (src) => new Promise((done) => { const image = new Image(); image.onload = () => done(image); image.src = src; });
    const [x, y] = await Promise.all([load(a), load(b)]);
    const data = (image) => { const canvas = new OffscreenCanvas(image.width, image.height); const context = canvas.getContext("2d"); context.drawImage(image, 0, 0); return context.getImageData(0, 0, image.width, image.height).data; };
    const [dx, dy] = [data(x), data(y)];
    const row = (d, w, r) => d.subarray(r * w * 4, (r + 1) * w * 4);
    const same = (r1, r2) => { const p = row(dx, x.width, r1), q = row(dy, y.width, r2); for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return false; return true; };
    let top = 0; while (top < Math.min(x.height, y.height) && same(top, top)) top++;
    let bottom = 0; while (bottom < Math.min(x.height, y.height) && same(x.height - 1 - bottom, y.height - 1 - bottom)) bottom++;
    return { w: x.width, before: x.height, after: y.height, top, bandBefore: x.height - bottom - top, bandAfter: y.height - bottom - top };
  }, urls);
  console.log(`${file}: ${result.before}->${result.after}px tall; identical above y=${result.top}; changed band ${result.bandBefore}px -> ${result.bandAfter}px; identical below`);
}
await browser.close();
