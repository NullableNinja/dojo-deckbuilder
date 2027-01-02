#!/usr/bin/env node
// The shared screenshot harness for pull requests (AGENTS.md, Verification): every route you name, at the six sizes the
// definition of done asks for (three phones, a landscape phone, a tablet, a desktop), in light and in dark, from a built
// site. One PNG per route, size and theme, plus index.md listing them, so a PR can link or attach one folder.
//
// Each shot waits for the route's page to finish loading (no loading card, fonts settled), checks the theme really
// applied, and notes any page error or sideways scroll. The one-time "Your cards were reprinted" note is filed as read
// before the page loads, and passing notes (toasts such as "New card faces") are closed with their own × button and
// listed beside the shot, so neither covers every veteran shot. What's new is filed as opened too, so its badge dot
// never moves a route's pixels (--whats-new-unseen keeps the dot). A save-trouble note is never closed, and any dialog
// (a first-match offer) stays in the shot. --keep-notes leaves the toasts up. A match's Face-off (the VS intro) plays on
// its own timers, so a shot could catch any of its turns: on a live mat the harness taps Fight! and then "Got it" on the
// opening scene, as a player does, and the shot shows the dealt hand. --keep-intro leaves the intro up.
//
//   npm run build
//   npm run shots -- --routes home,cards,#ladder --out shots/my-lane
//   npm run shots -- --routes play --save new --themes dark --sizes phone-390,desktop
//
//   --routes LIST     route keys or hashes, comma-separated (required): home, cards, #today/daily, ...
//   --out DIR         where the PNGs go (default: shots/)
//   --save KIND       veteran (default: Level 30, every mode open), new (an empty save) or both
//   --sizes LIST      a subset of: phone-360, phone-390, phone-412, phone-landscape, tablet, desktop (the default six),
//                     phone-landscape-wide (915x412), phone-landscape-short (667x375), or tablet-landscape
//                     (1180x820 with touch)
//   --themes LIST     light, dark or both (default)
//   --scale N         device pixel ratio (default 2: shots people look at)
//   --full-page       the whole scrolled page, not only the first screen
//   --mark-landscape  checks only: corner squares where the landscape-phone layout (magenta) and touch pointer (cyan) apply
//   --motion          full motion (default: prefers-reduced-motion: reduce, the steady picture)
//   --seed N          the deal for Math.random and crypto random values (default 20261218)
//   --date ISO        the frozen clock (default 2026-12-14T15:00:00Z, a Monday: the Bulletin's week starts)
//   --live            none of the above: the real clock and real randomness
//   --keep-notes      leave passing notes (toasts) on screen
//   --whats-new-unseen  leave What's new unopened, so the badge and the card's row wear the dot (a What's new shot)
//   --keep-intro      leave a match's intro (the Face-off, then the opening scene) up instead of tapping through it
//   --dist DIR        the built site to serve (default: dist)
//   --base URL        an already running site instead (e.g. http://localhost:5173/dojo-deckbuilder/)
//   --launch FILE     a launch request (JSON, app/play/launch-queue.ts) queued before the page loads, so #play opens
//                     straight into that match (a Boss fight, a set position); use with --routes play
//   --click SEL       click this selector once the page settles (repeatable, in order), e.g. a fight intro's button
//   --wait-for SEL    then wait for this selector before the shot (e.g. .boss-v3)
//
// The same build gives the same pixels every run, so a refactor's before and after compare with
// `npm run shots:compare -- <before> <after>`: random values are seeded (Math.random and crypto, so agent names and
// the day's picks), the clock is frozen (Date only; timers run), motion is reduced and running animations are stopped
// at their end for the capture. Every requested image and font is loaded and the layout has stopped moving before the capture;
// with --full-page the page is scrolled through once (waiting at each screenful for what it loads), then captured a
// window at a time and joined (shots-capture.mjs): the window and its touch emulation never change, so a landscape
// phone keeps max-height: 500px and every phone keeps pointer: coarse. Glyphs are placed on whole pixels
// (--disable-font-subpixel-positioning, STEADY_RENDERING): with subpixel placement a line of text whose baseline falls
// within a few hundredths of a pixel boundary was drawn a pixel up or down at random, about one page load in 25 (#daily's
// week dates). Layout is the same either way; only where the rasteriser puts each glyph changes. Text is also laid out
// again once the fonts have loaded (relayTextOut): a line laid out mid font swap could keep a baseline a pixel off.
// A capture that stalls fails its shot after two minutes instead of hanging the run. Each shot records the window and its media as
// they were during the capture, and fails if they are not the size's or changed while it was taken. Known limit: the Ladder's Building
// Notice is rotated, and Chromium draws its text one of two ways a fraction of a pixel apart, at random, on full-page
// shots (the landscape phone and tablet most often). A compare that differs only there is that, not a change.
// `npm run shots:deal-check` proves the bout #play deals is the same every run, however soon Start is pressed: a page
// that draws randomness while rendering (React may run a render twice) would deal differently from run to run.
//
// Exits 1 when a route fails to load, a theme does not apply or a page throws; sideways scroll is listed as a warning.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { newestKey } from "../../app/platform/whats-new-key.ts";
import { loadPlaywright, saveEntries, serveDist, veteranSave } from "../measure/perf-audit.mjs";
import { LANDSCAPE_PHONE_QUERY, WATCHED_MEDIA, captureWholePage, clearMediaFlips, fontsSettled, readWindow, relayTextOut, watchMedia, windowProblems, duelLine, readDuel } from "./shots-capture.mjs";

export { LANDSCAPE_PHONE_QUERY, windowProblems };

/** The definition of done's sizes (owner brief, Dec 17): 360x800, 390x844, 412x915, a landscape phone, a tablet, a desktop. */
export const SIZES = [
  { name: "phone-360", width: 360, height: 800, phone: true },
  { name: "phone-390", width: 390, height: 844, phone: true },
  { name: "phone-412", width: 412, height: 915, phone: true },
  { name: "phone-landscape", width: 844, height: 390, phone: true },
  { name: "tablet", width: 820, height: 1180, phone: false },
  { name: "desktop", width: 1440, height: 900, phone: false },
];
/** Sizes a run asks for by name, outside the definition of done (not in the default set): two more phones on their side,
 *  the widest and the shortest that still lay out as a phone; and an 11-inch tablet held sideways, with touch (the tablet
 *  mat takes touch screens up to 1200px wide; a mouse screen that size gets the desktop table). */
export const EXTRA_SIZES = [
  { name: "phone-landscape-wide", width: 915, height: 412, phone: true },
  { name: "phone-landscape-short", width: 667, height: 375, phone: true },
  { name: "tablet-landscape", width: 1180, height: 820, phone: false, touch: true },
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
  const opts = { routes: [], out: "shots", saves: ["veteran"], sizes: SIZES, themes: THEMES, scale: 2, fullPage: false, motion: false, seed: 20261218, date: "2026-12-14T15:00:00Z", live: false, keepNotes: false, keepIntro: false, whatsNewUnseen: false, dist: "dist", base: null, launch: null, clicks: [], waitFor: null, markLandscape: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = () => { const next = argv[++index]; if (next === undefined) throw new Error(`${arg} needs a value`); return next; };
    if (arg === "--routes") opts.routes = list(value());
    else if (arg === "--out") opts.out = value();
    else if (arg === "--save") { const kind = value(); opts.saves = kind === "both" ? SAVES : pick([kind], SAVES, "save"); }
    else if (arg === "--sizes") { const known = [...SIZES, ...EXTRA_SIZES]; const names = pick(list(value()), known.map((size) => size.name), "size"); opts.sizes = known.filter((size) => names.includes(size.name)); }
    else if (arg === "--themes") { const themes = value(); opts.themes = themes === "both" ? THEMES : pick(list(themes), THEMES, "theme"); }
    else if (arg === "--scale") opts.scale = Number(value());
    else if (arg === "--full-page") opts.fullPage = true;
    else if (arg === "--mark-landscape") opts.markLandscape = true;
    else if (arg === "--motion") opts.motion = true;
    else if (arg === "--seed") opts.seed = Number(value());
    else if (arg === "--date") opts.date = value();
    else if (arg === "--live") opts.live = true;
    else if (arg === "--keep-notes") opts.keepNotes = true;
    else if (arg === "--keep-intro") opts.keepIntro = true;
    else if (arg === "--whats-new-unseen") opts.whatsNewUnseen = true;
    else if (arg === "--dist") opts.dist = value();
    else if (arg === "--base") opts.base = value();
    else if (arg === "--launch") opts.launch = JSON.parse(readFileSync(value(), "utf8"));
    else if (arg === "--click") opts.clicks.push(value());
    else if (arg === "--wait-for") opts.waitFor = value();
    else throw new Error(`Unknown option ${arg}`);
  }
  if (!opts.routes.length) throw new Error("Name at least one route: --routes home,cards,#ladder");
  if (!(opts.scale > 0)) throw new Error("--scale must be a positive number");
  if (!Number.isInteger(opts.seed) || opts.seed < 0) throw new Error("--seed must be a whole number");
  if (Number.isNaN(Date.parse(opts.date))) throw new Error(`--date is not a date: ${opts.date}`);
  return opts;
}

/** A route as given ("cards", "#cards", "#today/daily") as its hash and a file-safe name. */
export function routeOf(entry) {
  const hash = entry.startsWith("#") ? entry : `#${entry}`;
  return { hash, name: hash.slice(1).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home" };
}

/**
 * Seeds the page's randomness before any app code runs: Math.random and crypto.getRandomValues / randomUUID draw from
 * one seeded generator (mulberry32), so agent names, run seeds and the day's random picks are the same every run.
 */
export const SEEDED_RANDOM = (seed) => {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = next;
  crypto.getRandomValues = (array) => {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(next() * 256);
    return array;
  };
  crypto.randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (digit) => (Number(digit) ^ (Math.floor(next() * 256) & (15 >> (Number(digit) / 4)))).toString(16));
};

/** Chromium flags for a steady raster: software rendering, one colour profile, no LCD text or hinting. */
const STEADY_RENDERING = ["--disable-gpu", "--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none", "--disable-font-subpixel-positioning", "--disable-partial-raster", "--disable-skia-runtime-opts"];

/** The reprint note's seen-record (app/cards/reprinted-cards-gate.ts), filed as read so the note never opens. */
export const REPRINT_NOTE_READ = { key: "paper-fu:paper-fu-reprints-seen-v1", value: JSON.stringify({ seen: true }) };
/**
 * What's new opened on its newest entry (app/platform/whats-new-seen.ts), so the badge's dot never moves a route's
 * pixels when an entry is added; --whats-new-unseen leaves it off for a shot of the dot itself.
 */
export const WHATS_NEW_READ = { key: "paper-fu:paper-fu-whats-new-seen-v1", value: JSON.stringify(newestKey(JSON.parse(readFileSync(new URL("../../content/whats-new.json", import.meta.url), "utf8")).entries)) };
/**
 * The one-time notes every probe files as read before the page loads (the reprint note, What's new), so no probe's
 * pixels or focus depend on them. Every probe takes this list; a new note is added here once.
 */
export const notesFiledAsRead = ({ whatsNewUnseen = false } = {}) => [REPRINT_NOTE_READ, ...(whatsNewUnseen ? [] : [WHATS_NEW_READ])];

/** The page is on screen: the stage has words and no loading card, fonts are in, and a frame has painted. */
export async function settle(page) {
  await page.waitForFunction(() => { const stage = document.querySelector(".view-stage"); return stage && !stage.querySelector(".mat-loading") && (stage.textContent ?? "").trim().length > 40; }, null, { timeout: 30_000 })
    .catch(() => { throw new Error("the page did not finish loading in 30 s (no page, or still on its loading card)"); });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}

/** How long a live mat may take to open its Face-off, or its opening scene after the bell. */
const INTRO_WAIT_MS = 5_000;

/** Waits for `selector` to show, taps it and waits for what it closes to go; false when it never showed. */
async function tapThrough(page, selector, closes) {
  const button = page.locator(selector);
  if (!(await button.waitFor({ state: "visible", timeout: INTRO_WAIT_MS }).then(() => true, () => false))) return false;
  await button.click();
  await page.locator(closes).waitFor({ state: "detached", timeout: 10_000 });
  return true;
}

/**
 * On a live mat, plays the match's intro through as a player does: taps Fight! on the Face-off (app/mat/face-off.tsx),
 * then "Got it" on the opening scene card. The Face-off's turns and bell run on timers and the hand is dealt behind the
 * scene card, so without this one run's shot shows the Face-off's second line and another's a half-dealt hand. Returns
 * whether anything was tapped (false off a mat).
 */
export async function passMatchIntro(page) {
  if (!(await page.locator(".playtest-shell").count())) return false;
  const rang = await tapThrough(page, ".face-off .face-off-go", ".face-off");
  const read = await tapThrough(page, ".scene-reveal-dismiss", ".scene-reveal-dismiss");
  return rang || read;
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

/** How long the images may take to arrive before the shot goes ahead (and says how many were still loading). */
const IMAGE_WAIT_MS = 10_000;

/**
 * Waits until every image the page has asked for is loaded and decoded; returns how many were still loading at the
 * limit. A lazy image outside the viewport (below it, or off to the side in a scrolling row) is never requested, and
 * is not in the picture, so it is skipped rather than waited on forever; a broken one counts as settled.
 */
const imagesSettled = (page) => page.evaluate((limit) => {
  const inView = (image) => { const box = image.getBoundingClientRect(); return box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth; };
  const pending = [...document.images].filter((image) => image.complete || image.loading !== "lazy" || inView(image));
  const settle = (image) => (image.complete ? image.decode() : new Promise((done) => { image.addEventListener("load", done, { once: true }); image.addEventListener("error", done, { once: true }); })).then(() => true, () => true);
  const all = Promise.all(pending.map(settle)).then(() => 0);
  return Promise.race([all, new Promise((done) => setTimeout(() => done(pending.filter((image) => !image.complete).length), limit))]);
}, IMAGE_WAIT_MS);

/** How long the page may keep moving before the shot goes ahead (and says so). */
const LAYOUT_WAIT_MS = 10_000;

/**
 * Waits until nothing on the page has changed for 600 ms (sampled every 200 ms): every element's box, how many
 * controls are disabled or busy, how much text shows and how many images are in. A section that mounts late, or a
 * button that waits for its data (Home's "Draw another"), must be settled before the capture, or two runs of one build
 * differ. Returns true when the page went still, false at the limit.
 */
async function layoutSteady(page) {
  const sample = () => page.evaluate(() => { let hash = document.fonts.status === "loaded" ? 1 : 0; for (const element of document.querySelectorAll("body *")) { const box = element.getBoundingClientRect(); for (const value of [box.top, box.left, box.width, box.height]) hash = (Math.imul(hash, 31) + Math.round(value * 256)) | 0; } return [document.scrollingElement.scrollHeight, hash, document.querySelectorAll(":disabled, [aria-busy=true], [aria-disabled=true]").length, document.body.innerText.length, [...document.images].filter((image) => image.complete).length].join(":"); });
  let last = await sample();
  let still = 0;
  for (const started = Date.now(); Date.now() - started < LAYOUT_WAIT_MS;) {
    await page.waitForTimeout(200);
    const now = await sample();
    still = now === last ? still + 1 : 0;
    last = now;
    if (still >= 3) return true;
  }
  return false;
}

/** Counts the page's requests in flight, so a step can wait for the loads it started (a section's data file). */
function trackRequests(page) {
  const open = new Set();
  page.on("request", (request) => open.add(request));
  for (const done of ["requestfinished", "requestfailed"]) page.on(done, (request) => open.delete(request));
  return async function requestsDone(limit = IMAGE_WAIT_MS) {
    for (const started = Date.now(); open.size && Date.now() - started < limit;) await page.waitForTimeout(50);
    return open.size === 0;
  };
}

/** A full-page shot needs the whole page in: scroll it through once so lazy images and sections mount, wait for them. */
async function settleWholePage(page, requestsDone) {
  const step = await page.evaluate(() => window.innerHeight);
  const height = () => page.evaluate(() => document.scrollingElement.scrollHeight);
  let loading = 0;
  // Each screenful's lazy images and sections arrive as it comes into view: wait there until what they started has
  // loaded and the page is still. A section cancels its load when it leaves the screen (Home's card of the day), so
  // moving on early leaves it empty on one run and filled on the next. The page grows as sections below mount, so
  // its height is read again at every step.
  for (let top = 0; top < await height(); top += step) {
    await page.evaluate((y) => window.scrollTo(0, y), top);
    await page.waitForTimeout(150);
    await requestsDone();
    loading += await imagesSettled(page);
    await layoutSteady(page);
  }
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => window.scrollTo(0, 0));
  await layoutSteady(page);
  // The window keeps its size: the capture takes the page a window at a time (shots-capture.mjs captureWholePage), so
  // every media query (a landscape phone's max-height: 500px, a touch phone's pointer: coarse) reads as on the device.
  return loading;
}

/** A capture may take this long (a stalled screenshot under load fails its shot instead of hanging the run). */
const CAPTURE_LIMIT_MS = 120_000;

/** One shot may take this long in all (a page that never settles is reported, not waited on forever). */
const SHOT_LIMIT_MS = 120_000;

/** `promise`, or a rejection naming `what()` once `ms` have passed. */
export function withLimit(promise, ms, what) {
  let timer;
  return Promise.race([promise, new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(what())), ms); })]).finally(() => clearTimeout(timer));
}

/**
 * A browser context set up as every shot is: the size and theme, the seeded randomness and fixed clock (unless --live),
 * the save's records and the queued launch. Shared with scripts/probes/shots-deal-check.mjs, so the check proves this.
 */
export async function shotContext(browser, { size, theme, saved, opts }) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: opts.scale, isMobile: size.phone, hasTouch: size.phone || Boolean(size.touch), colorScheme: theme, reducedMotion: opts.motion || opts.live ? "no-preference" : "reduce", serviceWorkers: "block" });
  if (!opts.live) {
    await context.addInitScript(SEEDED_RANDOM, opts.seed);
    await context.clock.setFixedTime(new Date(opts.date));
  }
  await context.addInitScript(watchMedia, WATCHED_MEDIA);
  if (opts.markLandscape) await context.addInitScript(([landscape, touch, colors]) => addEventListener("DOMContentLoaded", () => { const style = document.createElement("style"); style.textContent = `html::before, html::after { content: ""; position: absolute; top: 0; width: 24px; height: 24px; z-index: 2147483647; } html::after { left: 0; } html::before { left: 32px; } @media ${landscape} { html::after { background: ${colors.landscape}; } } @media ${touch} { html::before { background: ${colors.touch}; } }`; document.head.append(style); }), [LANDSCAPE_PHONE_QUERY, WATCHED_MEDIA.coarsePointer, MARK_COLORS]);
  const records = [...notesFiledAsRead({ whatsNewUnseen: opts.whatsNewUnseen }), ...saveEntries(saved)];
  await context.addInitScript((entries) => { try { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); } catch (error) { console.warn("shots: storage blocked, the shot shows a new player", error); } }, records);
  // The launch request is queued once per page (the queue clears it when #play takes it).
  if (opts.launch) await context.addInitScript((request) => { try { if (!sessionStorage.getItem("shots:launched")) { sessionStorage.setItem("paper-fu:paper-fu-launch-v1", request); sessionStorage.setItem("shots:launched", "1"); } } catch (error) { console.warn("shots: storage blocked, no launch", error); } }, JSON.stringify(opts.launch));
  return context;
}

export async function shoot(browser, origin, { route, size, theme, save, saved, opts }) {
  const context = await shotContext(browser, { size, theme, saved, opts });
  const page = await context.newPage();
  const requestsDone = trackRequests(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(`page error: ${error.message}`));
  const file = `${route.name}-${save}-${size.name}-${theme}.png`;
  const shot = { file, route: route.hash, save, size: size.name, theme, step: "opening the page", problems: [], warnings: [] };
  try {
    await withLimit(prepare(page, shot, { origin, route, theme, opts, requestsDone }), SHOT_LIMIT_MS, () => `stuck ${shot.step} after ${SHOT_LIMIT_MS / 1000} s`);
  } catch (error) {
    shot.problems.push(String(error.message ?? error).split("\n")[0]);
  }
  await capture(page, shot, { size, path: join(opts.out, file), opts }).catch((error) => shot.problems.push(`no screenshot: ${String(error.message ?? error).split("\n")[0]}`));
  shot.problems.push(...errors);
  await withLimit(context.close(), 15_000, () => "the page would not close").catch((error) => shot.problems.push(error.message));
  delete shot.step;
  return shot;
}

/**
 * Takes the shot (--full-page: the whole page a window at a time, shots-capture.mjs) and checks the window and its
 * media as they were while it was taken: any media query that changed during the capture fails the shot.
 */
async function capture(page, shot, { size, path, opts }) {
  const animations = opts.live ? "allow" : "disabled";
  await clearMediaFlips(page);
  if (!(await withLimit(fontsSettled(page), CAPTURE_LIMIT_MS, () => `the fonts did not finish loading in ${CAPTURE_LIMIT_MS / 1000} s`))) shot.warnings.push("a font was still loading at the capture");
  await relayTextOut(page);
  if (opts.fullPage) {
    const whole = await withLimit(captureWholePage(page, { animations }), CAPTURE_LIMIT_MS, () => `the capture did not finish in ${CAPTURE_LIMIT_MS / 1000} s`);
    writeFileSync(path, whole.png);
    if (whole.cut) shot.warnings.push("the page is taller than one capture can hold; the shot stops at 32000 px");
  } else {
    await page.screenshot({ path, caret: "hide", animations });
  }
  await page.waitForTimeout(50);
  shot.window = await readWindow(page);
  shot.problems.push(...windowProblems(size, shot.window));
  shot.duel = await readDuel(page);
}

/** Everything between opening the page and the capture; `shot.step` names where it is, for a stuck page's report. */
async function prepare(page, shot, { origin, route, theme, opts, requestsDone }) {
  await page.goto(`${origin}${route.hash}`);
  shot.step = "waiting for the page to load";
  await settle(page);
  for (const selector of opts.clicks) {
    shot.step = `clicking ${selector}`;
    await page.locator(selector).first().click({ timeout: 30_000 });
  }
  // A click can open a page that loads first (Start duel loads the mat): settle again before the steps that follow.
  if (opts.clicks.length) await settle(page);
  if (opts.waitFor) {
    shot.step = `waiting for ${opts.waitFor}`;
    await page.waitForSelector(opts.waitFor, { state: "visible", timeout: 30_000 });
  }
  shot.step = "playing the match's intro through";
  if (!opts.keepIntro && await passMatchIntro(page)) shot.passedIntro = true;
  shot.step = "closing passing notes";
  if (!opts.keepNotes) shot.closedNotes = await closePassingNotes(page);
  shot.step = opts.fullPage ? "scrolling the whole page in" : "waiting for images";
  const loading = (opts.fullPage ? await settleWholePage(page, requestsDone) : 0) + await imagesSettled(page);
  await requestsDone();
  if (loading) shot.warnings.push(`${loading} images still loading after ${IMAGE_WAIT_MS / 1000} s`);
  shot.step = "waiting for the layout to stop moving";
  if (!(await layoutSteady(page))) shot.warnings.push(`the page was still moving after ${LAYOUT_WAIT_MS / 1000} s`);
  shot.step = "checking the theme";
  const applied = await page.evaluate(() => document.documentElement.dataset.theme);
  if (applied !== theme) shot.problems.push(`theme is ${applied}, expected ${theme}`);
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (sideways > 1) shot.warnings.push(`scrolls sideways by ${sideways}px`);
}

/** --mark-landscape's squares (scripts/probes/shots-landscape-check.mjs reads them from the PNG): magenta at the corner
 * where the landscape-phone layout applies, cyan beside it where the touch pointer does. */
export const MARK_COLORS = { landscape: "#ff00ff", touch: "#00ffff" };

function writeIndex(opts, shots) {
  const lines = [`# Screenshots`, "", `${shots.length} shots: ${opts.routes.join(", ")}; ${opts.saves.join(" and ")} save; ${opts.sizes.map((size) => `${size.name} ${size.width}x${size.height}`).join(", ")}; ${opts.themes.join(" and ")}; scale ${opts.scale}${opts.live ? "; live clock and randomness" : `; seed ${opts.seed}, clock ${opts.date}${opts.motion ? ", full motion" : ", reduced motion"}`}.`, ""];
  for (const shot of shots) {
    const notes = [...shot.problems, ...shot.warnings, duelLine(shot.duel)].filter(Boolean);
    lines.push(`- [${shot.file}](${shot.file})${notes.length ? `: ${notes.join("; ")}` : ""}`);
  }
  writeFileSync(join(opts.out, "index.md"), `${lines.join("\n")}\n`);
  // The same, read by shots:compare: a shot that differs because its duel dealt differently says so.
  writeFileSync(join(opts.out, "shots.json"), `${JSON.stringify(shots.map(({ file, duel, problems, warnings }) => ({ file, duel: duel ?? null, problems, warnings })), null, 2)}\n`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  opts.out = resolve(opts.out);
  mkdirSync(opts.out, { recursive: true });
  const server = opts.base ? null : await serveDist(resolve(opts.dist));
  const origin = opts.base ?? `${server.origin}${server.base}`;
  const saves = { veteran: opts.saves.includes("veteran") ? veteranSave(opts.live ? new Date() : new Date(opts.date)) : null, new: null };
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ args: opts.live ? [] : STEADY_RENDERING });
  const shots = [];
  try {
    for (const entry of opts.routes) for (const save of opts.saves) for (const size of opts.sizes) for (const theme of opts.themes) {
      const shot = await shoot(browser, origin, { route: routeOf(entry), size, theme, save, saved: saves[save], opts });
      shots.push(shot);
      const notes = [...shot.problems, ...shot.warnings.map((warning) => `warning: ${warning}`), ...(shot.closedNotes?.length ? [`closed note: ${shot.closedNotes.join(", ")}`] : []), duelLine(shot.duel)].filter(Boolean);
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
