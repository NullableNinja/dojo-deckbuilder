// The phone hand with nothing standing (docs/decisions/landscape-idle-hand.md), run by scripts/check/shell-check.mjs or
// on its own:
//   node scripts/check/idle-hand.mjs --base http://localhost:5173/dojo-deckbuilder/
//   node scripts/check/idle-hand.mjs --base … --raise-floors   (after an improvement: raises the floors, never lowers)
// Seeded duels on the phone mat, the hand at 7, 6 and 5 cards (cards played in Yell), every card brought upright in
// turn. On every phone no card's edge leaves the screen, except in a loose hand (data-fit="loose": too crowded for any
// readable width, it keeps main's layout until the rail, LIH-B1). Held sideways:
//   - one of the three points a tour lights a card by is the card's own (app/learn/tour/spotlight-overlay.tsx);
//   - no card reaches under the action column, and the upright card is as wide as the hand's --pm-card-w says.
// Tap area is counted every 2px, as mat-stand.mjs does: at 844x390 and 915x412 every card keeps at least 1936px² (a
// 44px square); at 740x360 and upright at 360, 390 and 412 each case keeps its floor (idle-hand-floors.mjs). And in
// Orientation, sideways, the "Your hand" step lights the card its tour names, and a tap at that card's centre stands
// it up and moves the tour on.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { inPool } from "./check-pool.mjs";
import { matAtRest } from "./check-waits.mjs";
import { BAR_SIZES, HAND_SIZES, MIN_TAP_AREA, RATCHET_SIZES, caseName, floorProblems, raisedFloors, readFloors, writeFloors } from "./idle-hand-floors.mjs";

const require = createRequire(import.meta.url);
const SIDEWAYS = { width: 844, height: 390 };
const SEEDS = [7, 13];
const INTRO = "button.face-off-go, button.scene-reveal-dismiss, button:has-text('Back to the mat')";
/** The Orientation step that teaches the hand, by its id in the tour file. */
const HAND_STEP = "choose-card";

/** A seeded page with a veteran save (or a new one), on a phone of this size. */
async function phonePage(browser, { width, height }, seed, save) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce", isMobile: true, hasTouch: true, serviceWorkers: "block" });
  await context.addInitScript(({ entries, start }) => {
    let seed = start;
    Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, { entries: save ? saveEntries(save) : [], start: seed });
  return { context, page: await context.newPage() };
}

/** Clicks the first visible match once it shows within `timeout` ms; an intro that never comes is not a failure (a
 *  timeout says so), anything else is. */
async function clickIfShown(page, selector, timeout) {
  const target = page.locator(selector).filter({ visible: true }).first();
  try {
    await target.waitFor({ timeout });
  } catch (error) {
    if (error.name === "TimeoutError") return false;
    throw error;
  }
  await target.click();
  return true;
}

/** Runs in the page: each card of the fan, as a finger and the tour find it. */
function measureFan() {
  const dock = document.querySelector(".phone-mat .pm-dock")?.getBoundingClientRect();
  const sideways = innerWidth > innerHeight;
  const hand = document.querySelector(".phone-mat .pm-hand");
  const cardWidth = parseFloat(getComputedStyle(hand).getPropertyValue("--pm-card-w"));
  const loose = hand.dataset.fit === "loose";
  return [...document.querySelectorAll(".phone-mat .pm-fan .pm-slot")].map((slot) => {
    const button = slot.querySelector(".pm-card"), box = button.getBoundingClientRect();
    let hits = 0;
    for (let x = Math.max(0, box.left) + 1; x < Math.min(innerWidth, box.right); x += 2) for (let y = Math.max(0, box.top) + 1; y < Math.min(innerHeight, box.bottom); y += 2) {
      if (button.contains(document.elementFromPoint(x, y))) hits += 1;
    }
    const tour = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25]].some(([fx, fy]) => {
      const hit = document.elementsFromPoint(box.left + box.width * fx, box.top + box.height * fy).find((node) => !node.closest(".tour-layer"));
      return Boolean(hit && button.contains(hit));
    });
    const upright = !slot.classList.contains("is-behind");
    return { name: (button.getAttribute("aria-label") ?? "").split(".")[0].slice(0, 24), left: box.left, right: box.right, tap: hits * 4, tour, upright, loose,
      underDock: sideways && dock ? Math.max(0, box.right - dock.left) : 0, widthGap: upright ? Math.abs(box.width - cardWidth) : 0 };
  });
}

/** The problems with one measured hand, as sentences. `barred`: its cards must each keep MIN_TAP_AREA to tap. */
function fanProblems(cards, { sideways, barred, screenWidth }) {
  const problems = [];
  for (const card of cards) {
    // A loose hand found no readable width that keeps its corners on screen and keeps main's layout (LIH-B1): its floor
    // still holds it.
    if (!card.loose && (card.left < -0.5 || card.right > screenWidth + 0.5)) problems.push(`"${card.name}" leaves the screen (${Math.round(card.left)}..${Math.round(card.right)})`);
    if (barred && card.tap < MIN_TAP_AREA) problems.push(`"${card.name}" keeps only ${card.tap}px² to tap (needs ${MIN_TAP_AREA})`);
    if (!sideways) continue;
    if (!card.tour) problems.push(`"${card.name}" has none of the tour's three points uncovered`);
    if (card.underDock > 0.5) problems.push(`"${card.name}" reaches ${Math.round(card.underDock)}px under the action column`);
    if (card.widthGap > 1) problems.push(`the upright "${card.name}" is not as wide as --pm-card-w`);
  }
  return problems;
}

/** Brings each card of the hand upright in turn (Home, then → as a keyboard does) and measures the hand each time,
 *  focus let go first so no card is raised by its focus ring. */
async function everyUpright(page, onHand) {
  const count = await page.locator(".phone-mat .pm-fan .pm-slot").count();
  for (let at = 0; at < count; at += 1) {
    await page.locator(".phone-mat .pm-fan .pm-card").first().focus();
    await page.keyboard.press("Home");
    for (let step = 0; step < at; step += 1) await page.keyboard.press("ArrowRight");
    await page.evaluate(() => document.activeElement?.blur());
    await page.waitForTimeout(250);
    await matAtRest(page);
    await onHand(at, await page.evaluate(measureFan));
  }
}

/** Opens a seeded Quick Duel, answers the first attack and moves to Yell, where every card can be played. */
async function openDuelInYell(page, base) {
  await page.goto(`${base}#play`);
  await page.locator("button:has-text('Start duel')").filter({ visible: true }).first().click({ timeout: 20000 });
  for (let step = 0; step < 4; step += 1) { await page.waitForTimeout(1200); await clickIfShown(page, INTRO, 1200); }
  for (let step = 0; step < 4; step += 1) {
    const moved = await page.evaluate(() => {
      const dock = (tour) => document.querySelector(`.phone-mat .pm-dock [data-tour="${tour}"]`);
      const button = dock("dock-to-yell") ?? dock("dock-decline");
      button?.click();
      return Boolean(button);
    });
    if (!moved) return;
    await page.waitForTimeout(1200);
    await clickIfShown(page, INTRO, 500);
  }
}

/** Plays the first playable card from the hand (stand it, then the dock's play button). */
async function playOne(page) {
  await page.evaluate(() => document.querySelector(".phone-mat .pm-fan .pm-slot.is-playable .pm-card")?.click());
  await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector('.phone-mat .pm-dock [data-tour="dock-use"]')?.click());
  await page.waitForTimeout(1200);
}

/** One duel at one size and seed: plays the hand down to 7, 6 and 5 cards and measures every upright card; returns how
 *  many hands it measured, and lowers `minimums` (each case's smallest tap area) as it goes. */
async function duelCase(browser, base, failures, minimums, { width, height, seed, barred }) {
  let measured = 0;
  const shape = { sideways: width > height, barred, screenWidth: width };
  const { context, page } = await phonePage(browser, { width, height }, seed, veteranSave());
  await openDuelInYell(page, base);
  for (const size of HAND_SIZES) {
    // Bounded: a hand that will not play down (no playable card yet, on a busy CPU) is reported below, never waited on
    // for ever.
    for (let tries = 0; tries < PLAY_TRIES && await page.locator(".phone-mat .pm-fan .pm-slot").count() > size; tries += 1) await playOne(page);
    const count = await page.locator(".phone-mat .pm-fan .pm-slot").count();
    if (count !== size) { failures.push(`${width}x${height} seed ${seed}: the hand reached ${count} cards, not ${size}`); continue; }
    const name = caseName(width, height, size);
    await everyUpright(page, (at, cards) => {
      measured += 1;
      minimums[name] = Math.min(minimums[name] ?? Infinity, ...cards.map((card) => card.tap));
      for (const problem of fanProblems(cards, shape)) failures.push(`${width}x${height} seed ${seed}, ${size} cards, upright ${at + 1}: ${problem}`);
    });
  }
  await context.close();
  return measured;
}

/** How many plays a duel may try to bring its hand down to the next size (two per card it sheds). */
const PLAY_TRIES = 2 * (Math.max(...HAND_SIZES) - Math.min(...HAND_SIZES) + 2);

/** How many duels run at once (scripts/check/check-pool.mjs): each mostly waits on its mat. */
const DUEL_WORKERS = 2;

/** The veteran duels at every size, the hand at 7, 6 and 5 cards. Returns how many hands were measured and each
 *  case's smallest tap area (a minimum, so the duels' order does not matter). */
async function checkDuels(browser, base, failures) {
  const minimums = {};
  const barred = new Set(BAR_SIZES.map(([width, height]) => `${width}x${height}`));
  const duels = [...BAR_SIZES, ...RATCHET_SIZES].flatMap(([width, height]) => SEEDS.map((seed) => ({ width, height, seed, barred: barred.has(`${width}x${height}`) })));
  const counts = await inPool(duels, DUEL_WORKERS, (duel) => duelCase(browser, base, failures, minimums, duel));
  return { measured: counts.reduce((sum, count) => sum + count, 0), minimums };
}

/** The card the Orientation step names, from the tour file and the card list (never a name written here). */
function handStepCard() {
  const tour = JSON.parse(readFileSync(new URL("../../content/tours/first-match.json", import.meta.url), "utf8"));
  const step = tour.steps.find((one) => one.id === HAND_STEP);
  const { cards } = JSON.parse(readFileSync(new URL("../../content/cards.json", import.meta.url), "utf8"));
  // The note heads with the step's title, or folded (a phone held sideways) with its brief.
  const headings = [step.title, step.brief].filter(Boolean);
  return { title: step.title, onStep: (heading) => headings.includes(heading), name: cards.find((card) => card.catalogId === step.target.card).details["Card Name"] };
}

/** Runs in the page: the tour note's heading, and the names of the fan cards it lights. */
function tourNow() {
  return {
    title: document.querySelector(".tour-layer h2, .tour-layer h3")?.textContent?.trim() ?? null,
    lit: [...document.querySelectorAll(".phone-mat .pm-fan .pm-card[data-tour-lit]")].map((card) => (card.getAttribute("aria-label") ?? "").split(".")[0]),
  };
}

/** Orientation, sideways: walks the tour to its hand step, then taps the lit card at its centre. */
async function checkOrientation(browser, base, failures) {
  const { title, onStep, name } = handStepCard();
  const { context, page } = await phonePage(browser, SIDEWAYS, 20261218, null);
  await page.goto(`${base}#home`);
  await page.getByRole("button", { name: /Fight the Dummy/i }).first().click({ timeout: 20000 });
  let now = { title: null, lit: [] };
  for (let step = 0; step < 30 && !onStep(now.title); step += 1) {
    await page.waitForTimeout(900);
    now = await page.evaluate(tourNow);
    if (onStep(now.title)) break;
    // A step that only shows things (lit to look at) moves on by Next; one that asks for a press lights its control.
    if (await clickIfShown(page, `.tour-layer button:has-text('Next'), ${INTRO}`, 1500)) continue;
    await page.evaluate(() => document.querySelector("[data-tour-lit]")?.click());
  }
  const where = `Orientation ${SIDEWAYS.width}x${SIDEWAYS.height} "${title}"`;
  if (!onStep(now.title)) failures.push(`${where}: the tour never reached the step`);
  else if (now.lit.join() !== name) failures.push(`${where}: lights [${now.lit.join(", ")}], not ${name}`);
  else {
    const box = await page.locator(".phone-mat .pm-fan .pm-card[data-tour-lit]").first().boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(1200);
    const stood = await page.evaluate(() => (document.querySelector(".phone-mat .pm-stand-card")?.getAttribute("aria-label") ?? "").split(".")[0]);
    if (stood !== name) failures.push(`${where}: a tap at the centre of ${name} stood up "${stood || "nothing"}"`);
    if (onStep((await page.evaluate(tourNow)).title)) failures.push(`${where}: the tour did not move on after the tap`);
  }
  await context.close();
}

/** The cases held to a floor, out of every case measured. */
const ratchetCases = (minimums) => Object.fromEntries(Object.entries(minimums).filter(([name]) => RATCHET_SIZES.some(([width, height]) => name.startsWith(`${width}x${height},`))));

/** The gate: pushes one line per problem onto `failures`; returns how many hands were measured. With `raise`, the
 *  floors file takes this run's minimums where they are higher. */
export async function checkIdleHand(browser, base, failures, { raise = false } = {}) {
  const { measured, minimums } = await checkDuels(browser, base, failures);
  const held = ratchetCases(minimums);
  if (raise) writeFloors(raisedFloors(readFloors(), held));
  failures.push(...floorProblems(held, readFloors()));
  await checkOrientation(browser, base, failures);
  return measured;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require("playwright");
  const at = process.argv.indexOf("--base");
  const base = at >= 0 ? process.argv[at + 1] : "http://localhost:5173/dojo-deckbuilder/";
  const browser = await chromium.launch();
  const failures = [];
  const measured = await checkIdleHand(browser, base, failures, { raise: process.argv.includes("--raise-floors") }).finally(() => browser.close());
  if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
  console.log(`idle hand: ${measured} hands measured, every card on screen and in reach, each case at or above its floor, and Orientation's hand step tapped through`);
}
