#!/usr/bin/env node
// The phone screen budget (docs/design/pages/pages-plan.md, M1; design.md §5). Serves the built site with
// `vite preview` and loads every route, and every tab of every paged route, at 360x780 and 390x844, as a brand-new
// player and as a veteran (scripts/lib/phone-budget-veteran.mjs), in light and in dark. It prints one table and writes
// reports/phone-budget.json. Report only: it never fails a build unless asked with --strict (milestone 12).
//
// What it measures, per page or tab, in "screens" (one screen = the viewport height, chrome included):
//   doc      the whole document (what the audit measured), footer and all
//   content  the page down to the bottom of its content: the document minus the site footer
//   tab      for a paged route, the page down to the bottom of the open tab's own panel (the page head counts,
//            the other tabs and the footer do not), so a short tab reads short even when the page is long
// and checks each against its kind's budget: task and hub 1.5, reference 2.5, reading 4 (B2-B5), never over 4 (B1).
//
//   npm run build && npm run budget
//   npm run budget -- --quick                     (390x844, light, both profiles)
//   npm run budget -- --routes manual,settings    (only these; a route is its hash without "#")
//   npm run budget -- --base http://localhost:4700/dojo-deckbuilder/   (an already running server)
//   npm run budget -- --strict                    (exit 1 when anything is over its budget)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { veteranRecords } from "../lib/phone-budget-veteran.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const flag = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : null; };
const quick = args.includes("--quick");
const strict = args.includes("--strict");

/** The budget per kind of page, in screens at 360x780 (design.md §5). */
const BUDGETS = { task: 1.5, hub: 1.5, reference: 2.5, reading: 4 };
const HARD_CAP = 4;
/** Every route the budget walks, with its kind. Paged routes are measured tab by tab as well. */
const ROUTES = [
  ["home", "hub"], ["today", "hub"], ["play", "task"], ["daily", "task"], ["duel", "task"], ["jobs", "task"], ["review", "task"],
  ["replay", "task"], ["search", "task"], ["ladder", "hub"], ["campaigns/story", "hub"], ["cases", "hub"],
  ["collection", "hub"], ["personnel", "hub"], ["kata", "hub"], ["forge", "hub"], ["forge/binder", "hub"],
  ["forge/improve", "hub"], ["settings", "hub"], ["save", "hub"], ["fundamentals", "hub"], ["quickstart", "hub"],
  // The Glossary, Official Rulings and House Rules are the Field Manual's tabs now (their old addresses redirect).
  ["cards", "reference"], ["manual", "reference"], ["rules", "reading"], ["story", "reading"],
];

const SIZES = quick ? [[390, 844]] : [[360, 780], [390, 844]];
const THEMES = quick ? ["light"] : ["light", "dark"];
const PROFILES = ["fresh", "veteran"];
const only = flag("--routes")?.split(",").map((entry) => entry.trim().replace(/^#/, ""));
const routes = only ? ROUTES.filter(([hash]) => only.includes(hash)) : ROUTES;

const freePort = () => new Promise((resolve) => { const server = createServer(); server.listen(0, () => { const { port } = server.address(); server.close(() => resolve(port)); }); });

async function serve() {
  const port = await freePort();
  const child = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(port), "--strictPort"], { stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("vite preview did not start")), 20000);
    child.stdout.on("data", (chunk) => { if (String(chunk).includes(String(port))) { clearTimeout(timer); resolve(); } });
    child.on("exit", (code) => reject(new Error(`vite preview exited ${code}`)));
  });
  return { base: `http://localhost:${port}/dojo-deckbuilder/`, stop: () => child.kill() };
}

/** Runs in the page: the heights of the page as it stands, and of the open tab when the route is paged. */
function measure() {
  const vh = window.innerHeight;
  const doc = document.documentElement.scrollHeight;
  const footer = document.querySelector(".site-footer")?.getBoundingClientRect().height ?? 0;
  const stage = document.querySelector(".view-stage");
  const pager = stage?.querySelector(".page-tabs-shell");
  const panel = pager?.querySelector(":scope > .page-tabpanel");
  const bottom = (element) => element.getBoundingClientRect().bottom + window.scrollY;
  return {
    vh, doc, footer: Math.round(footer), content: Math.round(doc - footer),
    panel: panel ? Math.round(bottom(panel)) : null,
    sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
}

/**
 * Waits until the page holds still: fonts loaded, and the document's height unchanged for `quietMs` (late pieces such as
 * Home's Card of the day, a note or lazy art land first). Gives up after `maxMs` and measures what is there.
 */
async function holdStill(page, quietMs = 700, maxMs = 8000) {
  await page.evaluate(async ({ quietMs, maxMs }) => {
    await document.fonts?.ready;
    const started = performance.now();
    let height = document.documentElement.scrollHeight;
    let since = performance.now();
    while (performance.now() - started < maxMs) {
      await new Promise((done) => setTimeout(done, 100));
      const now = document.documentElement.scrollHeight;
      if (now !== height) { height = now; since = performance.now(); }
      else if (performance.now() - since >= quietMs && [...document.images].every((image) => image.complete)) return;
    }
  }, { quietMs, maxMs });
}

async function settle(page) {
  await page.waitForSelector(".shell-top", { timeout: 15000 });
  await holdStill(page);
  // Scroll once through the page so lazy art and late sections are in before measuring.
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight) { window.scrollTo(0, y); await new Promise((done) => setTimeout(done, 60)); }
    window.scrollTo(0, 0);
  });
  await holdStill(page);
}

/** The route's own tabs (not a tab strip nested inside a tab's panel), and the picker a phone layout may show instead. */
const TABS = ".view-stage .page-tabs-shell:not(.page-tabpanel *) > .page-tabs-bar [role=tab]";
// The picker sits beside the tabs (the Field Manual's labelled folder select comes just before them), never in a panel.
const TAB_PICKER = ".view-stage :has(> .page-tabs-shell:not(.page-tabpanel *)) > :not(.page-tabs-shell) select";

/**
 * Opens the route's tab at `index` the way a player would: a tap on the tab, or, where a phone layout hides the tab bar
 * and shows a picker instead (the Field Manual's folder select), a choice in the picker, whose options follow the tabs.
 */
async function openTab(page, index) {
  const tab = page.locator(TABS).nth(index);
  if (await tab.isVisible()) return tab.click();
  const picker = page.locator(TAB_PICKER).first();
  if (!(await picker.count())) throw new Error(`tab ${index + 1} is hidden and the page shows no tab picker`);
  await picker.selectOption({ index });
}

const server = flag("--base") ? { base: flag("--base"), stop: () => {} } : await serve();
const veteran = veteranRecords();
const rows = [];
const errors = [];
const browser = await chromium.launch();
try {
  for (const [width, height] of SIZES) for (const theme of THEMES) for (const profile of PROFILES) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: "reduce", isMobile: true, hasTouch: true, serviceWorkers: "block" });
    // Seed once per context, not on every load.
    await context.addInitScript(({ records, profile: who }) => {
      try {
        if (sessionStorage.getItem("phone-budget-seeded")) return;
        sessionStorage.setItem("phone-budget-seeded", "1");
        if (who === "veteran") for (const [name, value] of Object.entries(records)) localStorage.setItem(name, value);
      } catch { /* storage blocked */ }
    }, { records: veteran, profile });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on("pageerror", (error) => errors.push(`${width} ${theme} ${profile} ${page.url().split("#")[1] ?? ""}: ${error.message}`));
    for (const [hash, kind] of routes) try {
      await page.goto(`${server.base}#${hash}`);
      await settle(page);
      const tabs = await page.$$eval(TABS, (found) => found.map((tab) => (tab.querySelector("b") ?? tab).textContent.trim()));
      const base = { route: hash, kind, width, height, theme, profile };
      if (!tabs.length) { rows.push({ ...base, tab: null, ...(await page.evaluate(measure)) }); continue; }
      for (let index = 0; index < tabs.length; index += 1) {
        await openTab(page, index);
        await holdStill(page, 400);
        rows.push({ ...base, tab: tabs[index], ...(await page.evaluate(measure)) });
      }
    } catch (error) {
      // One page that will not settle is reported and skipped; the rest of the walk goes on.
      errors.push(`${width} ${theme} ${profile} #${hash}: not measured (${error.message.split("\n")[0]})`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.stop();
}

// One line per route and tab: the worst height at each width (over themes and profiles), in screens.
const screens = (px, vh) => Math.round((px / vh) * 100) / 100;
const keyOf = (row) => `${row.route}${row.tab ? ` › ${row.tab}` : ""}`;
const lines = new Map();
for (const row of rows) {
  const key = keyOf(row);
  const line = lines.get(key) ?? { key, kind: row.kind, budget: BUDGETS[row.kind], cells: {}, drift: 0 };
  const measured = screens(row.panel ?? row.content, row.height);
  const cell = `${row.width}-${row.profile}`;
  line.cells[cell] = Math.max(line.cells[cell] ?? 0, measured);
  line.doc = Math.max(line.doc ?? 0, screens(row.doc, row.height));
  lines.set(key, line);
}
// Light and dark must measure the same: report the largest difference per route.
for (const row of rows) if (row.theme === "dark") {
  const light = rows.find((other) => other.theme === "light" && keyOf(other) === keyOf(row) && other.width === row.width && other.profile === row.profile);
  if (light) lines.get(keyOf(row)).drift = Math.max(lines.get(keyOf(row)).drift, Math.abs((light.panel ?? light.content) - (row.panel ?? row.content)));
}
const cellNames = SIZES.flatMap(([width]) => PROFILES.map((profile) => `${width}-${profile}`));
const over = [];
console.log(`\nPhone budget (screens; the page to the end of its content, or of the open tab)\n`);
console.log(["route", "kind", "budget", ...cellNames, "doc max", "drift px", ""].join("\t"));
for (const line of lines.values()) {
  const worst = Math.max(...Object.values(line.cells));
  const mark = worst > HARD_CAP ? "OVER CAP" : worst > line.budget ? "over" : "ok";
  if (mark !== "ok") over.push(`${line.key}: ${worst} > ${line.budget}`);
  console.log([line.key, line.kind, line.budget, ...cellNames.map((cell) => line.cells[cell] ?? "-"), line.doc, Math.round(line.drift), mark].join("\t"));
}
const sideways = rows.filter((row) => row.sideways).map(keyOf);
if (sideways.length) console.log(`\nScrolls sideways: ${[...new Set(sideways)].join(", ")}`);
if (errors.length) console.log(`\nPage errors:\n  ${[...new Set(errors)].join("\n  ")}`);
mkdirSync("reports", { recursive: true });
writeFileSync("reports/phone-budget.json", JSON.stringify({ measuredAt: new Date().toISOString(), budgets: BUDGETS, hardCap: HARD_CAP, lines: [...lines.values()], rows, errors }, null, 2));
console.log(`\n${over.length} over budget. Full report: reports/phone-budget.json`);
if (strict && over.length) process.exitCode = 1;
