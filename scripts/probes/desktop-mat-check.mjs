#!/usr/bin/env node
// The desktop mat's fighter panels, checked on a built site:
//   npm run build && node scripts/probes/desktop-mat-check.mjs            serves dist/
//   node scripts/probes/desktop-mat-check.mjs --base http://localhost:5173/dojo-deckbuilder/
// At 1024x768, 1180x820, 1280x720, 1366x768, 1440x900 and 1920x1080 with a mouse, a veteran save and a new one, on a
// seeded duel's first decision, each fighter's panel keeps its foot whole: the Loadout button and the Combos chip do not
// overlap (the chip drew over the Loadout's bottom 21px on short desktops), and both end inside the fighter's column.
// Exits 1 with every problem listed. (Touch tablets held sideways: scripts/probes/tablet-mat-check.mjs.)
import { createRequire } from "node:module";
import { saveEntries, serveDist, veteranSave } from "../measure/perf-audit.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const SIZES = [[1024, 768], [1180, 820], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]];
const SAVES = ["veteran", "new"];
const SEED = 7;

/** Runs in the page: each panel's Loadout and Combos chip, and the column that clips them. */
function measurePanels() {
  return [...document.querySelectorAll(".fighter-panel")].map((panel) => {
    const box = (selector) => panel.querySelector(selector)?.getBoundingClientRect() ?? null;
    const loadout = box(".fighter-loadout"), chip = box(".fighter-combo-chip");
    const column = (panel.closest(".fighter-column") ?? panel).getBoundingClientRect();
    const overlap = loadout && chip ? Math.max(0, Math.min(loadout.bottom, chip.bottom) - Math.max(loadout.top, chip.top)) : 0;
    const below = Math.max(0, ...[loadout, chip].filter(Boolean).map((part) => part.bottom - column.bottom));
    return { name: panel.querySelector(".fighter-dossier-name")?.textContent.trim() ?? "a fighter", overlap: Math.round(overlap), below: Math.round(below), loadout: Boolean(loadout), chip: Boolean(chip) };
  });
}

/** A seeded duel on a mouse screen of this size, opened to the mat's first decision. */
async function openMat(browser, base, [width, height], save) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript(({ entries, start }) => {
    let seed = start;
    Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, { entries: save === "veteran" ? saveEntries(veteranSave()) : [], start: SEED });
  const page = await context.newPage();
  await page.goto(`${base}#play`);
  // The first-match offer opens on a new save: decline it, as most players do. A save that never offers it times out here.
  const normally = page.getByRole("button", { name: "Play normally" });
  const offered = await normally.waitFor({ state: "visible", timeout: 6000 }).then(() => true, (error) => { if (error.name !== "TimeoutError") throw error; return false; });
  if (offered) await normally.click();
  await page.getByRole("button", { name: /Start duel|Open the Quick Duel mat/ }).first().click();
  await page.getByRole("button", { name: /Fight!/ }).click();
  const reveal = page.locator("dialog[open] .scene-reveal-dismiss:enabled");
  for (let tries = 0; tries < 6; tries += 1) {
    await page.waitForTimeout(600);
    if (await reveal.count()) await reveal.first().click();
  }
  await page.locator(".fighter-loadout").first().waitFor({ state: "visible" });
  return { context, page };
}

/** Every problem the panels show at each size and save. */
export async function checkDesktopMat(browser, base) {
  const problems = [];
  for (const size of SIZES) for (const save of SAVES) {
    const { context, page } = await openMat(browser, base, size, save);
    const at = `${size.join("x")} ${save}`;
    const panels = await page.evaluate(measurePanels).finally(() => context.close());
    // Two fighters, each with a Loadout; the overlap reads 0 without a Combos chip, so the veteran's mat (a new player
    // has no Combos yet, so no chip) must show one, or the chip check measured nothing.
    if (panels.length !== 2) problems.push(`${at}: ${panels.length} fighter panels on the mat, not 2`);
    if (save === "veteran" && !panels.some((panel) => panel.chip)) problems.push(`${at}: no Combos chip on either panel, so the overlap was not measured`);
    for (const panel of panels) {
      if (!panel.loadout) problems.push(`${at}: ${panel.name}'s panel has no Loadout to measure`);
      if (panel.overlap) problems.push(`${at}: ${panel.name}'s Combos chip covers ${panel.overlap}px of the Loadout`);
      if (panel.below) problems.push(`${at}: ${panel.name}'s panel foot runs ${panel.below}px past the column`);
    }
  }
  return problems;
}

const at = process.argv.indexOf("--base");
const server = at >= 0 ? null : await serveDist("dist");
const base = at >= 0 ? process.argv[at + 1] : `${server.origin}${server.base}`;
const browser = await chromium.launch();
const problems = await checkDesktopMat(browser, base).finally(() => { browser.close(); server?.close(); });
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`desktop mat: ${SIZES.length * SAVES.length} mats, every Loadout clear of its Combos chip and inside its column`);
