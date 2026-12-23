#!/usr/bin/env node
// Route smoke for the load split (docs/performance-audit.md): every main route of a built site, on a phone
// (390 x 844), in light and in dark, with a veteran's career (every mode open). Each route must render its page with
// its data and log no error. Home is also checked wide (1360 x 900), where the Bulletin is its own column.
// Screenshots go to --shots DIR when given.
//
// Home and Cards walk the page the way a player sees it (R1 in the Dec 15 roadmap): Home dismisses the one-time
// "Your cards were reprinted" sheet on purpose and then needs a Department Bulletin a tap can reach; Cards checks the
// phone's List view, proves the check can fail with a search that matches nothing, then picks Cards and counts tiles.
//
//   node scripts/probes/route-smoke.mjs [--dist dist] [--shots DIR] [--only home,cards]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { ROUTES, serveDist, loadPlaywright, saveEntries, veteranSave } from "../measure/perf-audit.mjs";

const PHONE = { width: 390, height: 844 };
const WIDE = { width: 1360, height: 900 };
/** At least this many cards must show in each Card Library layout (one phone screen's worth). */
const MIN_CARDS = 6;
/** A search no card's name, ID, rules or tags can contain. */
const NO_SUCH_CARD = "zz-no-such-card-zz";

function expectThat(condition, message) {
  if (!condition) throw new Error(message);
}

/** Wait for a locator state, failing with what the player would miss rather than a bare timeout. */
async function waitOrFail(locator, state, timeout, message) {
  await locator.waitFor({ state, timeout }).catch(() => { throw new Error(message); });
}

/** The reprint sheet appears once for a save from before the one collection; close it with its own button. */
async function dismissReprintNotice(page) {
  const sheet = page.getByRole("dialog", { name: "Your cards were reprinted" });
  const shown = await sheet.waitFor({ state: "visible", timeout: 5_000 }).then(() => true, () => false);
  if (!shown) return "no reprint notice";
  await sheet.getByRole("button", { name: "Got it" }).click();
  await waitOrFail(sheet, "hidden", 5_000, "Got it did not close the reprint notice");
  return "reprint notice dismissed";
}

/** Home: the Bulletin is a region named "Department Bulletin" (in the phone's folder or the wide column) holding at
 *  least one notice, and nothing covers it (a trial tap must land on it). */
async function checkHome(page) {
  const notes = [await dismissReprintNotice(page)];
  const bulletin = page.getByRole("region", { name: /^Department Bulletin/ });
  await waitOrFail(bulletin.first(), "attached", 15_000, "no Department Bulletin on Home");
  expectThat(await bulletin.count() === 1, `expected one Department Bulletin, found ${await bulletin.count()}`);
  await bulletin.scrollIntoViewIfNeeded();
  const notices = bulletin.locator("h3");
  expectThat(await notices.count() > 0, "the Department Bulletin has no notices");
  await notices.first().click({ trial: true, timeout: 5_000 }).catch(() => { throw new Error("the Bulletin's first notice cannot be tapped (covered or hidden)"); });
  notes.push(`bulletin with ${await notices.count()} notices`);
  return notes.join(", ");
}

const cardRows = (page) => page.locator(".catalog-list .catalog-list-row");
const cardTiles = (page) => page.locator(".sp-grid .sp-tile");

async function expectAtLeast(locator, count, what) {
  await locator.nth(count - 1).waitFor({ state: "visible", timeout: 15_000 }).catch(async () => { throw new Error(`expected at least ${count} ${what}, found ${await locator.count()}`); });
  return locator.count();
}

/** Cards: the phone opens in List view with real rows; a search with no match empties it (so the count can fail);
 *  choosing Cards shows tiles. */
async function checkCards(page) {
  const layouts = page.getByRole("group", { name: "Card Library layout" });
  const listButton = layouts.getByRole("button", { name: "List", exact: true });
  const cardsButton = layouts.getByRole("button", { name: "Cards", exact: true });
  await waitOrFail(listButton, "visible", 15_000, "the Card Library has no List layout button");
  await waitOrFail(cardsButton, "visible", 5_000, "the Card Library has no Cards layout button");
  expectThat(await listButton.getAttribute("aria-pressed") === "true", "the phone should open the Card Library in List view");
  const rows = await expectAtLeast(cardRows(page), MIN_CARDS, "list rows");

  const search = page.locator("#catalog-search");
  await search.fill(NO_SUCH_CARD);
  await waitOrFail(page.getByText("No cards match."), "visible", 5_000, `a search for "${NO_SUCH_CARD}" did not say "No cards match."`);
  expectThat(await cardRows(page).count() === 0, `a search for "${NO_SUCH_CARD}" should list no cards`);
  await page.getByRole("button", { name: "Clear the search" }).click();
  await expectAtLeast(cardRows(page), MIN_CARDS, "list rows after clearing the search");

  await cardsButton.click();
  expectThat(await cardsButton.getAttribute("aria-pressed") === "true", "Cards did not become the chosen layout");
  const tiles = await expectAtLeast(cardTiles(page), MIN_CARDS, "card tiles");
  return `${rows} list rows, empty search, ${tiles} tiles`;
}

/** What each route must show once its data is in: a check, or a selector and how many of it at least, or a text. */
const EXPECT = {
  home: { check: checkHome },
  homeWide: { check: checkHome },
  story: { selector: ".saga-arcs, .saga-screen, .story-mode" },
  play: { text: /Quick Duel|Play/ },
  cards: { check: checkCards },
  collection: { text: /Collection|collection/ },
  forge: { text: /Forge/ },
  ladder: { text: /Ladder/ },
  settings: { text: /Agent identity/ },
  rules: { text: /Golden|Chapter|chapter/ },
  quickstart: { text: /Learn the mat/ },
  manual: { text: /Field Manual/ },
};
const EXTRA = [
  { key: "homeWide", label: "Home, wide", hash: "#home", viewport: WIDE },
  { key: "rules", label: "Full Rules", hash: "#rules" },
  { key: "quickstart", label: "Quick Start", hash: "#quickstart" },
  { key: "manual", label: "Field Manual", hash: "#manual" },
];

function parseArgs(argv) {
  const opts = { dist: "dist", shots: null, only: null };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--dist") opts.dist = argv[++index];
    else if (argv[index] === "--shots") opts.shots = argv[++index];
    else if (argv[index] === "--only") opts.only = argv[++index].split(",");
    else throw new Error(`Unknown option ${argv[index]}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const routes = [...ROUTES, ...EXTRA].filter((entry) => !opts.only || opts.only.includes(entry.key));
  // Nothing to smoke (a mistyped --only) is never a pass: said before a server or browser starts.
  if (!routes.length) throw new Error(`no route matches --only ${opts.only.join(",")}`);
  const server = await serveDist(opts.dist);
  const origin = `${server.origin}${server.base}`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const save = veteranSave();
  if (opts.shots) mkdirSync(opts.shots, { recursive: true });
  const failures = [];
  try {
    for (const theme of ["light", "dark"]) {
      for (const route of routes) {
        const viewport = route.viewport ?? PHONE;
        const phone = viewport.width < 600;
        const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, colorScheme: theme, serviceWorkers: "block" });
        // Unguarded: a save that can't be seeded throws, the page reports it (pageerror) and the route fails, rather than
        // smoking a new player's page as if it were the veteran's.
        await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(save));
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
        page.on("console", (message) => { if (message.type() === "error") errors.push(`console: ${message.text()}`); });
        let problem = null;
        let detail = "";
        try {
          await page.goto(`${origin}${route.hash}`);
          await page.waitForFunction(() => { const stage = document.querySelector(".view-stage"); return stage && !stage.querySelector(".mat-loading") && (stage.textContent ?? "").trim().length > 40; }, null, { timeout: 30_000 });
          const expect = EXPECT[route.key];
          if (expect?.selector) await page.waitForFunction(({ selector, count }) => document.querySelectorAll(selector).length >= (count ?? 1), expect, { timeout: 15_000 });
          if (expect?.check) detail = await expect.check(page);
          if (expect?.text) await page.waitForFunction((source) => new RegExp(source).test(document.querySelector(".view-stage")?.textContent ?? ""), expect.text.source, { timeout: 15_000 });
          await page.waitForTimeout(800);
          const applied = await page.evaluate(() => document.documentElement.dataset.theme);
          if (applied !== theme) problem = `theme is ${applied}`;
          if (opts.shots) await page.screenshot({ path: join(opts.shots, `${route.key}-${theme}.png`) });
        } catch (error) {
          problem = String(error.message ?? error).split("\n")[0];
          if (opts.shots) await page.screenshot({ path: join(opts.shots, `${route.key}-${theme}-failed.png`) }).catch(() => undefined);
        }
        if (errors.length) problem = [problem, ...errors].filter(Boolean).join(" | ");
        console.log(`${problem ? "✗" : "✓"} ${route.label} (${theme})${problem ? `: ${problem}` : detail ? `: ${detail}` : ""}`);
        if (problem) failures.push(`${route.label} (${theme})`);
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) { console.log(`${failures.length} failed: ${failures.join(", ")}`); process.exit(1); }
}

main().catch((error) => { console.error(error); process.exit(1); });
