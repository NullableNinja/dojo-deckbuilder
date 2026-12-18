#!/usr/bin/env node
// Accessibility probe (docs/qa/accessibility-2026-12.md): runs axe-core (WCAG 2.0/2.1/2.2 A and AA rules) over every
// main route of a built site, in light and in dark, at a 360 x 800 phone and a 1440 x 900 desktop (the smallest and
// widest definition-of-done sizes), with a veteran's career so every mode is open. It also opens a Quick Duel mat, the
// Field Agent menu and the screens only play reaches (Story mid-board, its receipts and arc complete, a Ladder run's
// report, a match result, the pack summary: scripts/probes/a11y-states.mjs).
// Exits 1 when any page has a serious or critical violation; moderate and minor ones are printed but do not fail the run.
//
//   npm run build && node scripts/probes/a11y-axe.mjs [--dist dist] [--json FILE] [--only home,play] [--all] [--sizes phone-360,desktop-1440]
//
// --all prints every violation with its first nodes; the default prints one line per rule and page.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { serveDist, loadPlaywright, saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { PLAYED_STATES } from "./a11y-states.mjs";

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const FAILING = new Set(["serious", "critical"]);

/**
 * Nodes axe cannot measure, each checked by hand. Keep this short and give the measured reason; a new entry needs the
 * same proof in docs/qa/accessibility-2026-12.md.
 */
const MEASURED_BY_HAND = [
  // The fighter card's HP badge is painted by a CSS mask (.cf-badge-shape); axe reads the masked box as #9b9498. The
  // painted pixels are --pf-type-character-on (#fffaf0) on --pf-type-character: 6.8:1 in dark, 9.4:1 in light.
  { rule: "color-contrast", target: /\.cf-badge\b.*\.cf-num/ },
  // The standard card face's cost badge, the same mask: --pf-type-*-on on --pf-type-* (item: 7.7:1 light, 12.6:1 dark).
  { rule: "color-contrast", target: /\.sf-badge\b.*\.sf-num/ },
];

const measuredByHand = (rule, target) => MEASURED_BY_HAND.some((entry) => entry.rule === rule && entry.target.test(target));

/** Every main screen. `ready` is a selector that is on the page once its data is in. */
export const A11Y_ROUTES = [
  { key: "home", hash: "#home", ready: "h1, h2" },
  { key: "play", hash: "#play", ready: "button" },
  { key: "story", hash: "#campaigns/story", ready: ".saga-arcs, .saga-screen, .story-mode" },
  { key: "ladder", hash: "#ladder", ready: "button" },
  { key: "today", hash: "#today", ready: "h1, h2" },
  { key: "collection", hash: "#collection", ready: "h1, h2" },
  { key: "packs", hash: "#collection/packs", ready: "h1, h2" },
  { key: "cards", hash: "#cards", ready: "h1, h2" },
  { key: "forge", hash: "#forge", ready: "h1, h2" },
  { key: "forge-fighter", hash: "#forge/fighter", ready: "h1, h2" },
  { key: "personnel", hash: "#personnel", ready: "h1, h2" },
  { key: "personnel-fighter", hash: "#personnel/core-character-auntie-parry", ready: "h1, h2" },
  { key: "learn", hash: "#learn", ready: "h1, h2" },
  { key: "fundamentals", hash: "#fundamentals", ready: "h1, h2" },
  { key: "jobs", hash: "#jobs", ready: "h1, h2" },
  { key: "review", hash: "#review", ready: "h1, h2" },
  { key: "duel", hash: "#duel", ready: "h1, h2" },
  { key: "rules", hash: "#rules", ready: "h1, h2" },
  { key: "quickstart", hash: "#quickstart", ready: "h1, h2" },
  { key: "manual", hash: "#manual", ready: "h1, h2" },
  { key: "settings", hash: "#settings", ready: "h1, h2" },
];

/** Every size the probe knows; the default run (and CI) uses DEFAULT_SIZES. --sizes picks others, e.g. phone-360,desktop-1440. */
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  "phone-360": { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1360, height: 900 }, isMobile: false, hasTouch: false },
  "desktop-1440": { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
};
const DEFAULT_SIZES = ["phone-360", "desktop-1440"];

function parseArgs(argv) {
  const opts = { dist: "dist", json: null, only: null, all: false, sizes: DEFAULT_SIZES };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--dist") opts.dist = argv[++index];
    else if (argv[index] === "--json") opts.json = argv[++index];
    else if (argv[index] === "--only") opts.only = new Set(argv[++index].split(","));
    else if (argv[index] === "--all") opts.all = true;
    else if (argv[index] === "--sizes") opts.sizes = argv[++index].split(",");
    else throw new Error(`Unknown option ${argv[index]}`);
  }
  return opts;
}

async function settle(page, selector) {
  await page.waitForFunction(() => { const stage = document.querySelector(".view-stage"); return stage && !stage.querySelector(".mat-loading, .page-loading") && (stage.textContent ?? "").trim().length > 40; }, null, { timeout: 30_000 });
  if (selector) await page.waitForSelector(selector, { state: "attached", timeout: 15_000 });
  await page.waitForTimeout(600);
}

async function runAxe(page) {
  await page.evaluate(AXE_SOURCE);
  return page.evaluate(async (tags) => {
    const result = await window.axe.run(document, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations"] });
    return result.violations.map((violation) => ({
      id: violation.id, impact: violation.impact, help: violation.help,
      nodes: violation.nodes.map((node) => ({ target: node.target.join(" "), summary: node.failureSummary?.split("\n").slice(1, 3).join(" ") ?? "" })),
    }));
  }, TAGS).then((violations) => violations
    .map((violation) => ({ ...violation, nodes: violation.nodes.filter((node) => !measuredByHand(violation.id, node.target)) }))
    .filter((violation) => violation.nodes.length));
}

/** The first-match offer ("Take the guided match / Play normally") opens over #play on a fresh visit. */
async function dismissTourOffer(page) {
  const offer = page.locator("dialog.tour-offer[open] .button.ghost");
  if (await offer.count()) await offer.click();
}

/** Presses Escape until no modal dialog is open. Returns whether one was open. */
async function closeOpenDialogs(page) {
  const open = () => page.evaluate(() => [...document.querySelectorAll("dialog[open]")].some((dialog) => dialog.matches(":modal")));
  if (!await open()) return false;
  for (let tries = 0; tries < 4 && await open(); tries += 1) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
  return true;
}

/** Opens a Quick Duel mat from #play and stops at its face-off. */
async function openFaceOff(page) {
  await dismissTourOffer(page);
  await page.locator(".play-phone-fight:visible, .play-ready__go:visible").first().click({ timeout: 10_000 });
  await page.waitForSelector(".playtest-shell .face-off", { timeout: 30_000 });
  await page.waitForTimeout(800);
}

/** Past the face-off: the opening scene card is up. */
async function openScene(page) {
  await openFaceOff(page);
  await page.locator(".face-off-go").click({ timeout: 10_000 });
  await page.waitForSelector(".scene-reveal-dismiss", { timeout: 15_000 });
  await page.waitForTimeout(800);
}

/** Past the opening scene: the mat itself (hand, HUD, Market). */
async function openMat(page) {
  await openScene(page);
  await page.locator(".scene-reveal-dismiss").click({ timeout: 10_000 });
  await page.waitForSelector(".scene-reveal-dismiss", { state: "detached", timeout: 15_000 });
  await page.waitForTimeout(1500);
}

/** Opens the Field Agent (account) menu from the shell. */
async function openAgentMenu(page) {
  const trigger = page.locator(".agent-badge:visible").first();
  await trigger.click({ timeout: 10_000 });
  await page.waitForTimeout(400);
}

const EXTRA_STATES = [
  { key: "mat-face-off", hash: "#play", ready: "button", act: openFaceOff },
  { key: "mat-scene", hash: "#play", ready: "button", act: openScene },
  { key: "mat", hash: "#play", ready: "button", act: openMat },
  { key: "agent-menu", hash: "#home", ready: "h1, h2", act: openAgentMenu },
];

/** Audits one route at one size and theme in a fresh context. Returns { violations } or { error }. */
async function auditOnce(browser, origin, save, size, theme, route) {
  const context = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: 1, isMobile: size.isMobile, hasTouch: size.hasTouch, colorScheme: theme, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(save));
  // A played state's own save goes in once, on the first load, so what the page then files is not put back.
  if (route.local || route.session) await context.addInitScript(({ local, session }) => {
    if (sessionStorage.getItem("a11y:seeded")) return;
    sessionStorage.setItem("a11y:seeded", "1");
    for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value);
    for (const [key, value] of Object.entries(session)) sessionStorage.setItem(key, value);
  }, { local: route.local?.() ?? {}, session: route.session?.() ?? {} });
  const page = await context.newPage();
  try {
    await page.goto(`${origin}${route.hash}`);
    await settle(page, route.ready);
    if (route.act) await route.act(page);
    const violations = await runAxe(page);
    // A notice that opened on arrival (a first-visit or "cards were reprinted" sheet) was audited above; close it with
    // Escape and audit the page under it too.
    if (await closeOpenDialogs(page)) violations.push(...(await runAxe(page)).map((violation) => ({ ...violation, underDialog: true })));
    return { violations };
  } catch (error) {
    return { error: String(error.message ?? error).split("\n")[0] };
  } finally {
    await context.close();
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const unknown = opts.sizes.filter((key) => !SIZES[key]);
  if (unknown.length) throw new Error(`Unknown size ${unknown.join(", ")}; known: ${Object.keys(SIZES).join(", ")}`);
  const viewports = opts.sizes.map((key) => ({ key, ...SIZES[key] }));
  const server = await serveDist(opts.dist);
  const origin = `${server.origin}${server.base}`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const save = veteranSave();
  const report = [];
  let failing = 0;
  try {
    for (const size of viewports) {
      for (const theme of ["light", "dark"]) {
        for (const route of [...A11Y_ROUTES, ...EXTRA_STATES, ...PLAYED_STATES]) {
          if (opts.only && !opts.only.has(route.key)) continue;
          const label = `${route.key} ${size.key} ${theme}`;
          let result = await auditOnce(browser, origin, save, size, theme, route);
          if (result.error) result = await auditOnce(browser, origin, save, size, theme, route); // one retry for a slow load
          if (result.error) {
            failing += 1;
            report.push({ page: route.key, size: size.key, theme, error: result.error });
            console.log(`✗ ${label}: could not audit: ${result.error}`);
            continue;
          }
          const { violations } = result;
          const bad = violations.filter((violation) => FAILING.has(violation.impact));
          failing += bad.length;
          report.push({ page: route.key, size: size.key, theme, violations });
          console.log(`${bad.length ? "✗" : "✓"} ${label}: ${violations.length ? violations.map((v) => `${v.id}[${v.impact}]×${v.nodes.length}`).join(", ") : "clean"}`);
          // Serious and critical findings always name their nodes, so a CI log says which element failed; --all adds the rest.
          for (const violation of opts.all ? violations : bad) for (const node of violation.nodes.slice(0, 6)) console.log(`    ${violation.id}: ${node.target} — ${node.summary}`);
        }
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (opts.json) writeFileSync(opts.json, `${JSON.stringify(report, null, 2)}\n`);
  console.log(failing ? `${failing} serious or critical finding(s).` : "No serious or critical findings.");
  if (failing) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => { console.error(error); process.exit(1); });
