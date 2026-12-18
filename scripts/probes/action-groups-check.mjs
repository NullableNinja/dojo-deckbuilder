#!/usr/bin/env node
// Browser check of the shell's action groups (U1, docs/owner-decisions.md): at every width each group either sits on one
// row or gives every control a full row of its own (never a lone half-width straggler), every control is at least
// 44×44, and a label only breaks when the control already has a full row to itself. Exits 1 on any problem.
//   npm run dev   (or: npm run build && npm run preview)
//   node scripts/probes/action-groups-check.mjs --base http://localhost:5173/dojo-deckbuilder/ [--widths 320,360] [--themes light,dark]
import { createRequire } from "node:module";
import { veteranRecords } from "../lib/phone-budget-veteran.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const flag = (name, fallback) => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : fallback; };
const base = flag("--base", "http://localhost:5173/dojo-deckbuilder/");
const widths = flag("--widths", "320,360,375,390,412,430,740,820,1024,1280,1440").split(",").map(Number);
const themes = flag("--themes", "light,dark").split(",");
const HEIGHTS = { 740: 360, 820: 1180, 1024: 768, 1280: 800, 1440: 900 };

/** Each group: where it lives, which save shows it, the selector of the row whose children are the controls, and
 *  (for controls that stack an icon, a name and a count) the element holding the name. */
const GROUPS = [
  { name: "Home · Orientation Day", hash: "home", profile: "fresh", row: ".home-lead-actions" },
  { name: "Play · first-match offer", hash: "play", profile: "fresh", row: ".tour-offer__actions" },
  { name: "Ladder · first-visit card", hash: "ladder", profile: "fresh", row: ".hero-card__actions" },
  { name: "Ladder · roster filters", hash: "ladder", profile: "fresh", row: ".field-roster-filter" },
  { name: "Duel · ways to play a friend", hash: "duel", profile: "veteran", row: ".friend-ways", phoneOnly: true },
  { name: "Search · filter chips (4 groups)", hash: "search/strike", profile: "veteran", row: ".search-dashboard-filters", label: "b" },
];

const SEED = { fresh: {}, veteran: veteranRecords() };

/** Runs in the page: the layout of one row of controls (`label` picks the text inside a structured control). */
function measureRow({ selector, label }) {
  const row = document.querySelector(selector);
  if (!row) return null;
  const controls = [...row.children].filter((child) => child.getBoundingClientRect().width > 0);
  // Measure the layout, not the decoration: a tilted stamp button (.bout-fight) would read as uneven rows.
  const tilts = controls.map((control) => [control, control.style.transform]);
  for (const [control] of tilts) control.style.transform = "none";
  const rowBox = row.getBoundingClientRect();
  const style = getComputedStyle(row);
  const inner = rowBox.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
  // A new line starts below the previous one's bottom; boxes that overlap vertically (an arrow beside its words) share a line.
  const lineCount = (element) => { const range = document.createRange(); range.selectNodeContents(element); let lines = 0; let bottom = -Infinity; for (const rect of [...range.getClientRects()].filter((box) => box.width > 0).sort((a, b) => a.top - b.top)) { if (rect.top >= bottom - 1) lines += 1; bottom = Math.max(bottom, rect.bottom); } return lines; };
  const measured = { inner, controls: controls.map((control) => { const box = control.getBoundingClientRect(); return { label: control.textContent.trim().slice(0, 32), top: Math.round(box.top), left: Math.round(box.left), width: box.width, height: box.height, lines: lineCount(label ? control.querySelector(label) ?? control : control) }; }) };
  for (const [control, transform] of tilts) control.style.transform = transform;
  return measured;
}

/** The problems with one measured row ([] when it is fine). */
export function rowProblems(measured) {
  if (!measured || measured.controls.length === 0) return ["row not found"];
  const { inner, controls } = measured;
  const problems = [];
  const rows = new Map();
  for (const control of controls) rows.set(control.top, [...(rows.get(control.top) ?? []), control]);
  const stacked = controls.every((control) => control.width >= inner - 1);
  // A grid of equal rows (2×2) is deliberate; one control per row is only deliberate when each fills its row.
  const lines = [...rows.values()];
  const evenGrid = lines[0].length > 1 && lines.every((line) => line.length === lines[0].length);
  if (rows.size > 1 && !stacked && !evenGrid) problems.push(`uneven rows: ${[...rows.values()].map((line) => line.map((control) => control.label).join(" + ")).join(" / ")}`);
  for (const control of controls) {
    if (control.width < 44 || control.height < 44) problems.push(`"${control.label}" is ${Math.round(control.width)}×${Math.round(control.height)}`);
    if (control.lines > 1 && control.width < inner - 1) problems.push(`"${control.label}" breaks onto ${control.lines} lines beside another control`);
  }
  return problems;
}

const browser = await chromium.launch();
let failures = 0;
for (const width of widths) for (const theme of themes) for (const profile of ["fresh", "veteran"]) {
  const groups = GROUPS.filter((group) => group.profile === profile && !(group.phoneOnly && width > 760));
  if (!groups.length) continue;
  const phone = width < 1000;
  const context = await browser.newContext({ viewport: { width, height: HEIGHTS[width] ?? 800 }, colorScheme: theme, reducedMotion: "reduce", isMobile: phone, hasTouch: phone, serviceWorkers: "block" });
  // Seed once per tab, so a reload inside the page keeps whatever the page saved since.
  await context.addInitScript((records) => { if (sessionStorage.getItem("probe-seeded")) return; sessionStorage.setItem("probe-seeded", "1"); for (const [key, value] of Object.entries(records)) localStorage.setItem(key, value); }, SEED[profile]);
  for (const group of groups) {
    const page = await context.newPage();
    await page.goto(`${base}#${group.hash}`);
    // A row that never appears is reported by rowProblems ("row not found"), not thrown.
    await page.waitForSelector(group.row, { timeout: 30000 }).then(() => true, () => false);
    await page.waitForTimeout(400);
    const problems = rowProblems(await page.evaluate(measureRow, { selector: group.row, label: group.label }));
    if (problems.length) { failures += 1; console.log(`✗ ${group.name} @${width} ${theme}: ${problems.join("; ")}`); }
    else console.log(`✓ ${group.name} @${width} ${theme}`);
    await page.close();
  }
  await context.close();
}
await browser.close();
if (failures) { console.error(`${failures} action group check(s) failed`); process.exit(1); }
