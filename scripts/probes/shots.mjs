#!/usr/bin/env node
// The shared screenshot harness for pull requests (AGENTS.md, Verification): every route you name, at the six sizes the
// definition of done asks for (three phones, a landscape phone, a tablet, a desktop), in light and in dark, from a built
// site. One PNG per route, size and theme, plus index.md listing them, so a PR can link or attach one folder.
//
// Each shot waits for the route's page to finish loading (no loading card, fonts settled), checks the theme really
// applied, and notes any page error or sideways scroll. The one-time "Your cards were reprinted" note is filed as read
// before the page loads, and passing notes (toasts such as "New card faces") are closed with their own × button and
// listed beside the shot, so neither covers every veteran shot. A save-trouble note is never closed, and any dialog
// (a first-match offer) stays in the shot. --keep-notes leaves the toasts up.
//
//   npm run build
//   npm run shots -- --routes home,cards,#ladder --out shots/my-lane
//   npm run shots -- --routes play --save new --themes dark --sizes phone-390,desktop
//
//   --routes LIST     route keys or hashes, comma-separated (required): home, cards, #today/daily, ...
//   --out DIR         where the PNGs go (default: shots/)
//   --save KIND       veteran (default: Level 30, every mode open), new (an empty save) or both
//   --sizes LIST      a subset of: phone-360, phone-390, phone-412, phone-landscape, tablet, desktop
//   --themes LIST     light, dark or both (default)
//   --scale N         device pixel ratio (default 2: shots people look at)
//   --full-page       the whole scrolled page, not only the first screen
//   --reduced-motion  emulate prefers-reduced-motion: reduce
//   --keep-notes      leave passing notes (toasts) on screen
//   --dist DIR        the built site to serve (default: dist)
//   --base URL        an already running site instead (e.g. http://localhost:5173/dojo-deckbuilder/)
//   --launch FILE     a launch request (JSON, app/play/launch-queue.ts) queued before the page loads, so #play opens
//                     straight into that match (a Boss fight, a set position); use with --routes play
//   --click SEL       click this selector once the page settles (repeatable, in order), e.g. a fight intro's button
//   --wait-for SEL    then wait for this selector before the shot (e.g. .boss-v3)
//
// Exits 1 when a route fails to load, a theme does not apply or a page throws; sideways scroll is listed as a warning.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { loadPlaywright, serveDist, veteranSave } from "../measure/perf-audit.mjs";

/** The definition of done's sizes (owner brief, Dec 17): 360x800, 390x844, 412x915, a landscape phone, a tablet, a desktop. */
export const SIZES = [
  { name: "phone-360", width: 360, height: 800, phone: true },
  { name: "phone-390", width: 390, height: 844, phone: true },
  { name: "phone-412", width: 412, height: 915, phone: true },
  { name: "phone-landscape", width: 844, height: 390, phone: true },
  { name: "tablet", width: 820, height: 1180, phone: false },
  { name: "desktop", width: 1440, height: 900, phone: false },
];
const THEMES = ["light", "dark"];
const SAVES = ["veteran", "new"];

const list = (value) => value.split(",").map((entry) => entry.trim()).filter(Boolean);
const pick = (asked, known, what) => {
  const unknown = asked.filter((entry) => !known.includes(entry));
  if (unknown.length) throw new Error(`Unknown ${what}: ${unknown.join(", ")} (known: ${known.join(", ")})`);
  return asked;
};

export function parseArgs(argv) {
  const opts = { routes: [], out: "shots", saves: ["veteran"], sizes: SIZES, themes: THEMES, scale: 2, fullPage: false, reducedMotion: false, keepNotes: false, dist: "dist", base: null, launch: null, clicks: [], waitFor: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = () => { const next = argv[++index]; if (next === undefined) throw new Error(`${arg} needs a value`); return next; };
    if (arg === "--routes") opts.routes = list(value());
    else if (arg === "--out") opts.out = value();
    else if (arg === "--save") { const kind = value(); opts.saves = kind === "both" ? SAVES : pick([kind], SAVES, "save"); }
    else if (arg === "--sizes") { const names = pick(list(value()), SIZES.map((size) => size.name), "size"); opts.sizes = SIZES.filter((size) => names.includes(size.name)); }
    else if (arg === "--themes") { const themes = value(); opts.themes = themes === "both" ? THEMES : pick(list(themes), THEMES, "theme"); }
    else if (arg === "--scale") opts.scale = Number(value());
    else if (arg === "--full-page") opts.fullPage = true;
    else if (arg === "--reduced-motion") opts.reducedMotion = true;
    else if (arg === "--keep-notes") opts.keepNotes = true;
    else if (arg === "--dist") opts.dist = value();
    else if (arg === "--base") opts.base = value();
    else if (arg === "--launch") opts.launch = JSON.parse(readFileSync(value(), "utf8"));
    else if (arg === "--click") opts.clicks.push(value());
    else if (arg === "--wait-for") opts.waitFor = value();
    else throw new Error(`Unknown option ${arg}`);
  }
  if (!opts.routes.length) throw new Error("Name at least one route: --routes home,cards,#ladder");
  if (!(opts.scale > 0)) throw new Error("--scale must be a positive number");
  return opts;
}

/** A route as given ("cards", "#cards", "#today/daily") as its hash and a file-safe name. */
export function routeOf(entry) {
  const hash = entry.startsWith("#") ? entry : `#${entry}`;
  return { hash, name: hash.slice(1).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home" };
}

/** The reprint note's seen-record (app/cards/reprinted-cards-gate.ts), filed as read so the note never opens. */
export const REPRINT_NOTE_READ = { key: "paper-fu:paper-fu-reprints-seen-v1", value: JSON.stringify({ seen: true }) };

/** The page is on screen: the stage has words and no loading card, fonts are in, and a frame has painted. */
async function settle(page) {
  await page.waitForFunction(() => { const stage = document.querySelector(".view-stage"); return stage && !stage.querySelector(".mat-loading") && (stage.textContent ?? "").trim().length > 40; }, null, { timeout: 30_000 })
    .catch(() => { throw new Error("the page did not finish loading in 30 s (no page, or still on its loading card)"); });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}

/** More notes than this on one screen means the × is not closing them. */
const MAX_NOTES = 10;

/** Closes the passing notes on screen with their own × (never a save-trouble note); returns their titles. */
export async function closePassingNotes(page) {
  const closed = [];
  // Only notes on screen: a note the stack is holding back (or one leaving) draws its × at 0 x 0, and can't be tapped.
  const buttons = page.locator(".paper-toast-stack .paper-toast-close[aria-label^='Dismiss ']:not([aria-label$=\"isn't saved yet\"])").filter({ visible: true });
  for (let round = 0; round < 2; round += 1) {
    // Always the first one, re-queried: closing a note shifts the rest up the list.
    while (await buttons.count()) {
      if (closed.length >= MAX_NOTES) throw new Error(`more than ${MAX_NOTES} notes would not close`);
      const first = buttons.first();
      closed.push((await first.getAttribute("aria-label")).replace(/^Dismiss /, ""));
      await first.click();
      await page.waitForTimeout(100);
    }
    // A note can arrive a moment after the page settles (its module loads first): look once more.
    await page.waitForTimeout(400);
  }
  return closed;
}

async function shoot(browser, origin, { route, size, theme, save, saved, opts }) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: opts.scale, isMobile: size.phone, hasTouch: size.phone, colorScheme: theme, reducedMotion: opts.reducedMotion ? "reduce" : "no-preference", serviceWorkers: "block" });
  const records = [REPRINT_NOTE_READ, ...(saved ? [saved] : [])];
  await context.addInitScript((entries) => { try { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); } catch (error) { console.warn("shots: storage blocked, the shot shows a new player", error); } }, records);
  // The launch request is queued once per page (the queue clears it when #play takes it).
  if (opts.launch) await context.addInitScript((request) => { try { if (!sessionStorage.getItem("shots:launched")) { sessionStorage.setItem("paper-fu:paper-fu-launch-v1", request); sessionStorage.setItem("shots:launched", "1"); } } catch (error) { console.warn("shots: storage blocked, no launch", error); } }, JSON.stringify(opts.launch));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(`page error: ${error.message}`));
  const file = `${route.name}-${save}-${size.name}-${theme}.png`;
  const shot = { file, route: route.hash, save, size: size.name, theme, problems: [], warnings: [] };
  try {
    await page.goto(`${origin}${route.hash}`);
    await settle(page);
    for (const selector of opts.clicks) await page.locator(selector).first().click({ timeout: 30_000 }).catch(() => { throw new Error(`could not click ${selector}`); });
    if (opts.waitFor) await page.waitForSelector(opts.waitFor, { state: "visible", timeout: 30_000 }).catch(() => { throw new Error(`${opts.waitFor} did not appear in 30 s`); });
    if (opts.clicks.length || opts.waitFor) await page.waitForTimeout(900);
    if (!opts.keepNotes) shot.closedNotes = await closePassingNotes(page);
    const applied = await page.evaluate(() => document.documentElement.dataset.theme);
    if (applied !== theme) shot.problems.push(`theme is ${applied}, expected ${theme}`);
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (sideways > 1) shot.warnings.push(`scrolls sideways by ${sideways}px`);
  } catch (error) {
    shot.problems.push(String(error.message ?? error).split("\n")[0]);
  }
  await page.screenshot({ path: join(opts.out, file), fullPage: opts.fullPage }).catch((error) => shot.problems.push(`no screenshot: ${String(error.message ?? error).split("\n")[0]}`));
  shot.problems.push(...errors);
  await context.close();
  return shot;
}

function writeIndex(opts, shots) {
  const lines = [`# Screenshots`, "", `${shots.length} shots: ${opts.routes.join(", ")}; ${opts.saves.join(" and ")} save; ${opts.sizes.map((size) => `${size.name} ${size.width}x${size.height}`).join(", ")}; ${opts.themes.join(" and ")}; scale ${opts.scale}${opts.reducedMotion ? "; reduced motion" : ""}.`, ""];
  for (const shot of shots) lines.push(`- [${shot.file}](${shot.file})${[...shot.problems, ...shot.warnings].length ? `: ${[...shot.problems, ...shot.warnings].join("; ")}` : ""}`);
  writeFileSync(join(opts.out, "index.md"), `${lines.join("\n")}\n`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  opts.out = resolve(opts.out);
  mkdirSync(opts.out, { recursive: true });
  const server = opts.base ? null : await serveDist(resolve(opts.dist));
  const origin = opts.base ?? `${server.origin}${server.base}`;
  const saves = { veteran: opts.saves.includes("veteran") ? veteranSave() : null, new: null };
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const shots = [];
  try {
    for (const entry of opts.routes) for (const save of opts.saves) for (const size of opts.sizes) for (const theme of opts.themes) {
      const shot = await shoot(browser, origin, { route: routeOf(entry), size, theme, save, saved: saves[save], opts });
      shots.push(shot);
      const notes = [...shot.problems, ...shot.warnings.map((warning) => `warning: ${warning}`), ...(shot.closedNotes?.length ? [`closed note: ${shot.closedNotes.join(", ")}`] : [])];
      console.log(`${shot.problems.length ? "✗" : "✓"} ${shot.file}${notes.length ? `: ${notes.join("; ")}` : ""}`);
    }
  } finally {
    await browser.close();
    server?.close();
  }
  writeIndex(opts, shots);
  const failed = shots.filter((shot) => shot.problems.length);
  console.log(`${shots.length - failed.length} of ${shots.length} shots clean in ${opts.out}`);
  if (failed.length) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) main().catch((error) => { console.error(error.message ?? error); process.exit(1); });
