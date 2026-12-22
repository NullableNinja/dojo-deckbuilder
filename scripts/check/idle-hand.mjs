// The phone hand with nothing standing (docs/decisions/landscape-idle-hand.md), run by scripts/check/shell-check.mjs or
// on its own:
//   node scripts/check/idle-hand.mjs --base http://localhost:5173/dojo-deckbuilder/
// Seeded duels on the phone mat, the hand at 7, 6 and 5 cards (cards played in Yell), every card brought upright in
// turn. Held sideways (844x390):
//   - every card keeps at least 1936px² (a 44px square) that a tap lands on, counted every 2px as mat-stand.mjs does;
//   - one of the three points a tour lights a card by is the card's own (app/learn/tour/spotlight-overlay.tsx);
//   - no card reaches under the action column, and the upright card is as wide as the hand's --pm-card-w says.
// Upright at 360, 390 and 412, no card's edge leaves the screen. And in Orientation, sideways, the "Your hand" step
// lights the card its tour names, and a tap at that card's centre stands it up and moves the tour on.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";

const require = createRequire(import.meta.url);
const SIDEWAYS = { width: 844, height: 390 };
const UPRIGHT_SIZES = [[360, 800], [390, 844], [412, 915]];
const SEEDS = [7, 13];
const HAND_SIZES = [7, 6, 5];
const MIN_TAP_AREA = 44 * 44;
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
  const cardWidth = parseFloat(getComputedStyle(document.querySelector(".phone-mat .pm-hand")).getPropertyValue("--pm-card-w"));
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
    return { name: (button.getAttribute("aria-label") ?? "").split(".")[0].slice(0, 24), left: box.left, right: box.right, tap: hits * 4, tour, upright,
      underDock: sideways && dock ? Math.max(0, box.right - dock.left) : 0, widthGap: upright ? Math.abs(box.width - cardWidth) : 0 };
  });
}

/** The problems with one measured hand, as sentences. */
function fanProblems(cards, sideways, screenWidth) {
  const problems = [];
  for (const card of cards) {
    if (card.left < -0.5 || card.right > screenWidth + 0.5) problems.push(`"${card.name}" leaves the screen (${Math.round(card.left)}..${Math.round(card.right)})`);
    if (!sideways) continue;
    if (card.tap < MIN_TAP_AREA) problems.push(`"${card.name}" keeps only ${card.tap}px² to tap (needs ${MIN_TAP_AREA})`);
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

/** The veteran duels: sideways at 7, 6 and 5 cards, upright at 7. Returns how many hands were measured. */
async function checkDuels(browser, base, failures) {
  let measured = 0;
  const sizes = [[SIDEWAYS.width, SIDEWAYS.height], ...UPRIGHT_SIZES];
  for (const [width, height] of sizes) for (const seed of SEEDS) {
    const sideways = width > height;
    const { context, page } = await phonePage(browser, { width, height }, seed, veteranSave());
    await openDuelInYell(page, base);
    for (const size of sideways ? HAND_SIZES : [HAND_SIZES[0]]) {
      while (await page.locator(".phone-mat .pm-fan .pm-slot").count() > size) await playOne(page);
      const count = await page.locator(".phone-mat .pm-fan .pm-slot").count();
      if (count !== size) { failures.push(`${width}x${height} seed ${seed}: the hand reached ${count} cards, not ${size}`); continue; }
      await everyUpright(page, (at, cards) => {
        measured += 1;
        for (const problem of fanProblems(cards, sideways, width)) failures.push(`${width}x${height} seed ${seed}, ${size} cards, upright ${at + 1}: ${problem}`);
      });
    }
    await context.close();
  }
  return measured;
}

/** The card the Orientation step names, from the tour file and the card list (never a name written here). */
function handStepCard() {
  const tour = JSON.parse(readFileSync(new URL("../../content/tours/first-match.json", import.meta.url), "utf8"));
  const step = tour.steps.find((one) => one.id === HAND_STEP);
  const { cards } = JSON.parse(readFileSync(new URL("../../content/cards.json", import.meta.url), "utf8"));
  return { title: step.title, name: cards.find((card) => card.catalogId === step.target.card).details["Card Name"] };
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
  const { title, name } = handStepCard();
  const { context, page } = await phonePage(browser, SIDEWAYS, 20261218, null);
  await page.goto(`${base}#home`);
  await page.getByRole("button", { name: /Fight the Dummy/i }).first().click({ timeout: 20000 });
  let now = { title: null, lit: [] };
  for (let step = 0; step < 30 && now.title !== title; step += 1) {
    await page.waitForTimeout(900);
    now = await page.evaluate(tourNow);
    if (now.title === title) break;
    const lit = await page.evaluate(() => { const element = document.querySelector("[data-tour-lit]"); element?.click(); return Boolean(element); });
    if (!lit) await clickIfShown(page, `.tour-layer button:has-text('Next'), ${INTRO}`, 1500);
  }
  const where = `Orientation ${SIDEWAYS.width}x${SIDEWAYS.height} "${title}"`;
  if (now.title !== title) failures.push(`${where}: the tour never reached the step`);
  else if (now.lit.join() !== name) failures.push(`${where}: lights [${now.lit.join(", ")}], not ${name}`);
  else {
    const box = await page.locator(".phone-mat .pm-fan .pm-card[data-tour-lit]").first().boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(1200);
    const stood = await page.evaluate(() => (document.querySelector(".phone-mat .pm-stand-card")?.getAttribute("aria-label") ?? "").split(".")[0]);
    if (stood !== name) failures.push(`${where}: a tap at the centre of ${name} stood up "${stood || "nothing"}"`);
    if ((await page.evaluate(tourNow)).title === title) failures.push(`${where}: the tour did not move on after the tap`);
  }
  await context.close();
}

/** The gate: pushes one line per problem onto `failures`; returns how many hands were measured. */
export async function checkIdleHand(browser, base, failures) {
  const measured = await checkDuels(browser, base, failures);
  await checkOrientation(browser, base, failures);
  return measured;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require("playwright");
  const at = process.argv.indexOf("--base");
  const base = at >= 0 ? process.argv[at + 1] : "http://localhost:5173/dojo-deckbuilder/";
  const browser = await chromium.launch();
  const failures = [];
  const measured = await checkIdleHand(browser, base, failures).finally(() => browser.close());
  if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
  console.log(`idle hand: ${measured} hands measured, every card on screen and in reach, and Orientation's hand step tapped through`);
}
