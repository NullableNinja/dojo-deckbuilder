// Measures, in the browser, each listed element's ember colour and the pixels just around it (a ring 3-8px outside its
// box, the surface it sits on), and the WCAG ratio of the two. ENV: DIST, PORT, THEME, JOBS (JSON: [{route, steps, selectors, prop}]), OUT.
import { writeFileSync } from "node:fs";
import { serve } from "./serve.mjs";
const REPO = "/home/user/dojo-deckbuilder";
const { loadPlaywright, saveEntries, veteranSave } = await import(`${REPO}/scripts/measure/perf-audit.mjs`);
const { REPRINT_NOTE_READ, closePassingNotes } = await import(`${REPO}/scripts/probes/shots.mjs`);
const { DIST, PORT = "4292", THEME = "light", OUT } = process.env;
const JOBS = JSON.parse(process.env.JOBS);
const SIZES = (process.env.SIZES ?? "phone-390:390x844:1,desktop:1440x900:0").split(",").map((entry) => { const [name, dims, phone] = entry.split(":"); const [width, height] = dims.split("x").map(Number); return { name, width, height, phone: phone === "1" }; });
const lum = (rgb) => { const [r, g, b] = rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const { server, origin } = await serve(DIST, Number(PORT));
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: ["--disable-gpu", "--force-color-profile=srgb"] });
const rows = [];
for (const job of JOBS) for (const size of SIZES) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.phone, hasTouch: size.phone, colorScheme: THEME, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.clock.setFixedTime(new Date("2026-12-14T15:00:00Z"));
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [REPRINT_NOTE_READ, ...saveEntries(job.save === "new" ? null : veteranSave())]);
  const page = await context.newPage();
  try {
    await page.goto(`${origin}#${job.route}`);
    await page.waitForFunction(() => { const stage = document.querySelector(".view-stage"); return stage && !stage.querySelector(".mat-loading") && (stage.textContent ?? "").trim().length > 40; }, null, { timeout: 30000 });
    await page.waitForTimeout(1200); await closePassingNotes(page);
    for (const step of job.steps ?? []) { await page.getByRole("button", { name: new RegExp(step) }).first().click({ timeout: 8000 }).catch(() => {}); await page.waitForTimeout(2500); await closePassingNotes(page); }
    for (const selector of job.selectors) {
      const element = page.locator(selector).first();
      if (!(await element.count()) || !(await element.isVisible())) { rows.push({ route: job.route, size: size.name, selector, missing: true }); continue; }
      await element.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      const info = await element.evaluate((node, prop) => { const style = getComputedStyle(node); const box = node.getBoundingClientRect(); return { color: style[prop], text: style.color, box: { x: box.x, y: box.y, w: box.width, h: box.height } }; }, job.prop ?? "backgroundColor");
      const rgb = info.color.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
      const pad = 10, clip = { x: Math.max(0, info.box.x - pad), y: Math.max(0, info.box.y - pad), width: info.box.w + pad * 2, height: info.box.h + pad * 2 };
      const png = await page.screenshot({ clip });
      const pixels = await page.evaluate(async ({ data, inner }) => {
        const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height); const ctx = canvas.getContext("2d"); ctx.drawImage(image, 0, 0);
        const scale = image.width / inner.cw; const { data: px } = ctx.getImageData(0, 0, image.width, image.height); const counts = new Map();
        for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
          const cx = x / scale, cy = y / scale; const out = Math.max(inner.x0 - cx, cx - inner.x1, inner.y0 - cy, cy - inner.y1);
          if (out < 3 || out > 8) continue; const i = (y * image.width + x) * 4; const key = `${px[i]},${px[i + 1]},${px[i + 2]}`; counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      }, { data: png.toString("base64"), inner: { cw: clip.width, x0: info.box.x - clip.x, x1: info.box.x - clip.x + info.box.w, y0: info.box.y - clip.y, y1: info.box.y - clip.y + info.box.h } });
      const total = pixels.reduce((sum, [, n]) => sum + n, 0);
      const around = pixels.map(([key, n]) => { const c = key.split(",").map(Number); return { rgb: key, share: +(n / total).toFixed(2), ratio: +ratio(rgb, c).toFixed(2) }; });
      rows.push({ route: job.route, size: size.name, selector, ember: info.color, onText: info.text, textRatio: +ratio(rgb, info.text.match(/\d+/g).slice(0, 3).map(Number)).toFixed(2), around });
    }
  } catch (error) { rows.push({ route: job.route, size: size.name, error: error.message.split("\n")[0] }); }
  await context.close();
}
await browser.close(); server.close();
writeFileSync(OUT, JSON.stringify(rows, null, 1));
for (const row of rows) console.log(row.route, row.size, row.selector, row.missing ? "MISSING" : row.error ?? `${row.ember} text ${row.textRatio} | ${row.around.map((a) => `${a.rgb} ${a.share} -> ${a.ratio}`).join(" ; ")}`);
