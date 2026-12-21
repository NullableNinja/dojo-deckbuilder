// Viewport shots of the states no route reaches by itself: the face-off before a Ladder bout and a Boss case stage,
// the Story stage and the Story dock. Steady context like the shots harness (seeded, frozen clock, reduced motion,
// veteran save, animations stopped). ENV: DIST, PORT, OUT.
import { mkdirSync } from "node:fs";
import { serve } from "./serve.mjs";
const REPO = "/home/user/dojo-deckbuilder";
const { loadPlaywright, saveEntries, veteranSave } = await import(`${REPO}/scripts/measure/perf-audit.mjs`);
const { REPRINT_NOTE_READ, closePassingNotes, SIZES } = await import(`${REPO}/scripts/probes/shots.mjs`);
const { DIST, PORT, OUT } = process.env;
mkdirSync(OUT, { recursive: true });
const STEADY = ["--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none", "--disable-partial-raster", "--disable-skia-runtime-opts"];
const SEEDED = (seed) => { let state = seed >>> 0; const next = () => { state = (state + 0x6d2b79f5) >>> 0; let v = state; v = Math.imul(v ^ (v >>> 15), v | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; Math.random = next; crypto.getRandomValues = (array) => { const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength); for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(next() * 256); return array; }; };
const JOBS = [
  { name: "ladder-faceoff", route: "ladder", steps: ["^Clock in as", "^Fight it yourself"], wait: ".face-off", settle: 800 },
  { name: "boss-faceoff", route: "cases", steps: ["^Start stage 1"], wait: ".face-off", settle: 800 },
  { name: "story-stage", route: "campaigns", steps: ["^Open the first case"], wait: ".saga-next" },
  { name: "story-dock", route: "campaigns", steps: ["^Open the first case", "^Skip"], wait: ".saga-roll" },
];
const { server, origin } = await serve(DIST, Number(PORT));
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: STEADY });
for (const job of JOBS.filter((entry) => !process.env.ONLY || process.env.ONLY.split(",").includes(entry.name))) for (const size of SIZES) for (const theme of ["light", "dark"]) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2, isMobile: size.phone, hasTouch: size.phone, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript(SEEDED, 20261218);
  await context.clock.setFixedTime(new Date("2026-12-14T15:00:00Z"));
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [REPRINT_NOTE_READ, ...saveEntries(veteranSave())]);
  const page = await context.newPage();
  const file = `${job.name}-${size.name}-${theme}.png`;
  try {
    await page.goto(`${origin}#${job.route}`);
    await page.waitForFunction(() => { const stage = document.querySelector(".view-stage"); return stage && !stage.querySelector(".mat-loading") && (stage.textContent ?? "").trim().length > 40; }, null, { timeout: 30000 });
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(1000); await closePassingNotes(page);
    for (const [index, step] of job.steps.entries()) { await page.getByRole("button", { name: new RegExp(step) }).first().click({ timeout: 10000 }); if (index < job.steps.length - 1) { await page.waitForTimeout(2500); await closePassingNotes(page); } }
    await page.waitForSelector(job.wait, { state: "visible", timeout: 15000 });
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(job.settle ?? 2000);
    await page.waitForSelector(job.wait, { state: "visible", timeout: 1000 });
    await page.screenshot({ path: `${OUT}/${file}`, caret: "hide", animations: "disabled" });
    console.log("ok", file);
  } catch (error) { console.log("FAIL", file, error.message.split("\n")[0]); }
  await context.close();
}
await browser.close(); server.close();
