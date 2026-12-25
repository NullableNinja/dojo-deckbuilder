#!/usr/bin/env node
// The touch tablet mat held sideways (app/mat/tablet-mat.css), checked on a built site:
//   npm run build && node scripts/probes/tablet-mat-check.mjs            serves dist/
//   node scripts/probes/tablet-mat-check.mjs --base http://localhost:5173/dojo-deckbuilder/
// At 900x680, 960x700, 1000x740, 1024x768 and 1180x820 with touch, a veteran save and a new one, on a seeded duel's
// first decision:
//   - the page never scrolls: the mat is one screen tall;
//   - the action bar's main button is on screen and a tap at its centre lands on it, and nothing in the bar is cut off;
//   - each fighter's name (its text box) does not meet its standee, the line above the name ("You", "Computer")
//     starts inside its rail, and the Loadout button ends inside it.
// Exits 1 with every problem listed.
import { createRequire } from "node:module";
import { saveEntries, serveDist, veteranSave } from "../measure/perf-audit.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const SIZES = [[900, 680], [960, 700], [1000, 740], [1024, 768], [1180, 820]];
const SAVES = ["veteran", "new"];
const SEED = 7;

/** Runs in the page: the mat's measures for this check. */
function measureMat() {
  const scroll = document.scrollingElement.scrollHeight - innerHeight;
  const primary = document.querySelector(".qd-action-pill .qd-pill-primary");
  const box = primary?.getBoundingClientRect();
  const hit = box && document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  const fighters = [...document.querySelectorAll(".fighter-panel")].map((panel) => {
    const name = panel.querySelector(".fighter-dossier-name");
    const standee = panel.querySelector(".fighter-panel-art img") ?? panel.querySelector(".fighter-panel-art");
    const eyebrow = panel.querySelector(".fighter-card-heading span");
    const loadout = panel.querySelector(".fighter-loadout")?.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(name);
    // The rail is the fighter's column (it clips); its panel can end above a Loadout that still sits inside the column.
    const text = range.getBoundingClientRect(), art = standee.getBoundingClientRect(), rail = (panel.closest(".fighter-column") ?? panel).getBoundingClientRect();
    const overlap = Math.max(0, Math.min(text.bottom, art.bottom) - Math.max(text.top, art.top)) * (Math.min(text.right, art.right) > Math.max(text.left, art.left) ? 1 : 0);
    return { name: name.textContent.trim(), overlap: Math.round(overlap), eyebrowAbove: Math.round(rail.top - eyebrow.getBoundingClientRect().top), loadoutBelow: loadout ? Math.round(loadout.bottom - rail.bottom) : 0 };
  });
  const bar = document.querySelector(".qd-hand-bar");
  const barCut = bar ? Math.max(0, bar.scrollHeight - bar.clientHeight) : 0;
  return { scroll, barCut, hasBar: Boolean(bar), primary: box ? { onScreen: box.bottom <= innerHeight && box.top >= 0, hittable: Boolean(hit && primary.contains(hit)) } : null, fighters };
}

/** A seeded duel on a touch tablet of this size, opened to the mat's first decision. */
async function openMat(browser, base, [width, height], save) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript(({ entries, start }) => {
    let seed = start;
    Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, { entries: save === "veteran" ? saveEntries(veteranSave()) : [], start: SEED });
  const page = await context.newPage();
  await page.goto(`${base}#play`);
  const normally = page.getByRole("button", { name: "Play normally" });
  // The first-match offer opens on a new save: decline it, as most players do. A save that never offers it times out here.
  const offered = await normally.waitFor({ state: "visible", timeout: 6000 }).then(() => true, (error) => { if (error.name !== "TimeoutError") throw error; return false; });
  if (offered) await normally.click();
  await page.getByRole("button", { name: /Start duel|Open the Quick Duel mat/ }).first().click();
  await page.getByRole("button", { name: /Fight!/ }).click();
  const reveal = page.locator("dialog[open] .scene-reveal-dismiss:enabled");
  for (let tries = 0; tries < 6; tries += 1) {
    await page.waitForTimeout(600);
    if (await reveal.count()) await reveal.first().click();
  }
  await page.locator(".qd-action-pill .qd-pill-primary").waitFor({ state: "visible" });
  return { context, page };
}

/** Every problem the mat shows at this size and save. */
export async function checkTabletMat(browser, base) {
  const problems = [];
  for (const size of SIZES) for (const save of SAVES) {
    const { context, page } = await openMat(browser, base, size, save);
    const at = `${size.join("x")} ${save}`;
    const mat = await page.evaluate(measureMat).finally(() => context.close());
    if (mat.scroll > 0) problems.push(`${at}: the page scrolls ${mat.scroll}px`);
    // A missing bar or panel would measure nothing and pass, so each is a problem of its own.
    if (!mat.hasBar) problems.push(`${at}: no action bar (.qd-hand-bar) to measure`);
    if (mat.fighters.length !== 2) problems.push(`${at}: ${mat.fighters.length} fighter panels on the mat, not 2`);
    if (mat.barCut) problems.push(`${at}: the action bar's content runs ${mat.barCut}px past its foot`);
    if (!mat.primary?.onScreen || !mat.primary?.hittable) problems.push(`${at}: the main action button is ${mat.primary ? "off screen or covered" : "missing"}`);
    for (const fighter of mat.fighters) {
      if (fighter.overlap) problems.push(`${at}: ${fighter.name}'s standee covers ${fighter.overlap}px of the name`);
      if (fighter.eyebrowAbove > 0) problems.push(`${at}: the line above ${fighter.name} starts ${fighter.eyebrowAbove}px above its rail`);
      if (fighter.loadoutBelow > 0) problems.push(`${at}: ${fighter.name}'s Loadout runs ${fighter.loadoutBelow}px past the foot of its rail`);
    }
  }
  return problems;
}

const at = process.argv.indexOf("--base");
const server = at >= 0 ? null : await serveDist("dist");
const base = at >= 0 ? process.argv[at + 1] : `${server.origin}${server.base}`;
const browser = await chromium.launch();
const problems = await checkTabletMat(browser, base).finally(() => { browser.close(); server?.close(); });
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`tablet mat held sideways: ${SIZES.length * SAVES.length} mats, one screen each, action on screen, names clear of the standees, Loadouts inside the rails`);
