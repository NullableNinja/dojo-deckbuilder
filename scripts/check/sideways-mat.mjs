// The phone held sideways (docs/decisions/sideways-hand-sheets.md), run by scripts/check/shell-check.mjs or on its own:
//   node scripts/check/sideways-mat.mjs --base http://localhost:5173/dojo-deckbuilder/
// Seeded hands of 5 and 8 cards (tests/fixtures/sideways-hands.mjs) on the phone mat in Yell, at 667x375, 844x390 and
// 915x412. The layout is the same in both themes, so the geometry is measured once, in light:
//   - every card of the hand keeps at least 1936px² (a 44px square) to tap, with each card brought upright in turn and
//     with a card of the 8 standing (the first, then the one that asks for its zone); tap area is counted every 2px, as
//     idle-hand.mjs and mat-stand.mjs count it, by their own in-page measures;
//   - Hand list sits in the action column under the right thumb, just above the answers.
// In light and in dark:
//   - the mat menu and the zone sheet open as right-hand panels the full height of the screen; Back to the fight and
//     Leave the mat are wholly on screen; no answer of the zone sheet is below its fold;
//   - the card detail opened from the mat has Previous, Next and Close wholly on screen, in a foot under the thumb, and
//     its star row clear of the card;
//   - every Character's name (the longest found from the card data), in either strip, shows whole in its box, breaks no
//     word across lines but after a hyphen (printed or soft), meets neither the portrait, HP, Focus nor Stats, and the
//     strip still fits.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { veteranSave } from "../measure/perf-audit.mjs";
import { parseArgs, passMatchIntro, closePassingNotes, settle, shotContext } from "../probes/shots.mjs";
import { sidewaysLaunch, zoneCardIndex } from "../../tests/fixtures/sideways-hands.mjs";
import { matAtRest } from "./check-waits.mjs";
import { everyUpright } from "./idle-hand.mjs";
import { measureStand } from "./mat-stand.mjs";

const require = createRequire(import.meta.url);
export const SIDEWAYS_SIZES = [[667, 375], [844, 390], [915, 412]];
const THEMES = ["light", "dark"];
/** The theme the layout is measured in: tap areas and Hand list's place do not change with the colours. */
const GEOMETRY_THEME = "light";
const MIN_TAP_AREA = 44 * 44;
/** The least room between the card detail's card and its star row (Use the star…), so neither grazes the other. */
const MIN_STAR_GAP = 8;
const FAN = ".phone-mat .pm-fan .pm-card";
const DOCK = ".phone-mat .pm-dock";
/** Presses a control as a keyboard or screen reader does: a card behind the fan is pressable though another overlaps
 *  its middle. */
const press = (page, selector, index = 0) => page.locator(selector).nth(index).evaluate((control) => control.click());

/** A seeded page on the mat in Yell, the human holding the hand of `count` cards. */
async function openHand(browser, base, { width, height, theme, count }) {
  const opts = { ...parseArgs(["--routes", "play"]), scale: 1, launch: sidewaysLaunch(count) };
  const context = await shotContext(browser, { size: { width, height, phone: true }, theme, saved: veteranSave(), opts });
  const page = await context.newPage();
  await page.goto(`${base}#play`);
  await settle(page);
  await passMatchIntro(page);
  await closePassingNotes(page);
  await page.locator(`${DOCK} [data-tour="dock-to-yell"]`).click({ timeout: 20_000 });
  // These positions open Yell without an intro card: a second passMatchIntro only waited out its 10s for nothing.
  await page.locator(".phone-mat .pm-fan .pm-slot.is-playable").first().waitFor({ timeout: 15_000 });
  await matAtRest(page);
  return { context, page };
}

/** Runs in the page: where Hand list sits against the dock's primary answer and the screen's thumb quarter. */
function handListPlace() {
  const list = document.querySelector(".phone-mat .pm-dock .pm-dock-list")?.getBoundingClientRect();
  const primary = document.querySelector(".phone-mat .pm-dock .pm-dock-primary")?.getBoundingClientRect();
  if (!list) return "Hand list is not in the action column";
  if (primary && list.bottom > primary.top + 0.5) return "Hand list is not above the primary answer";
  if (list.left < innerWidth / 2 || list.top < innerHeight / 2) return `Hand list is out of the right thumb's reach (${Math.round(list.left)},${Math.round(list.top)})`;
  return list.width < 44 || list.height < 44 ? `Hand list is ${Math.round(list.width)}x${Math.round(list.height)}` : null;
}

/** Runs in the page: each of `selectors` (name → selector) not wholly on screen, or above the screen's lower half when
 *  `low`; one sentence each. */
function offScreen([selectors, low]) {
  return Object.entries(selectors).flatMap(([name, selector]) => {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    if (!box) return [`${name} is missing`];
    if (box.top < 0 || box.left < 0 || box.bottom > innerHeight + 0.5 || box.right > innerWidth + 0.5) return [`${name} is not wholly on screen (${Math.round(box.left)},${Math.round(box.top)}..${Math.round(box.bottom)})`];
    return low && box.top < innerHeight / 2 ? [`${name} is at y ${Math.round(box.top)}, out of the thumb's reach`] : [];
  });
}

/** Runs in the page: a sentence if `selector` is not a right-hand panel the full height of the screen, with the field
 *  in view at its left. */
function notSidePanel(selector) {
  const box = document.querySelector(selector)?.getBoundingClientRect();
  if (!box) return `${selector} is missing`;
  const flush = box.top <= 0.5 && box.bottom >= innerHeight - 0.5 && box.right >= innerWidth - 0.5 && box.left >= innerWidth * 0.25;
  return flush ? null : `it is not a full-height right-hand panel (${Math.round(box.left)},${Math.round(box.top)} ${Math.round(box.width)}x${Math.round(box.height)})`;
}

/** Runs in the page: the zone sheet's answers that a player would have to scroll to reach. */
function sheetBelowFold() {
  const sheet = document.querySelector(".qd-choice__sheet");
  if (!sheet) return ["no zone sheet"];
  const fold = Math.min(innerHeight, sheet.getBoundingClientRect().top + sheet.clientHeight);
  return [...sheet.querySelectorAll("button")].filter((button) => button.getBoundingClientRect().bottom > fold + 0.5).map((button) => `"${button.textContent.trim().slice(0, 20)}" is below the fold`);
}

/** Runs in the page: puts each of `names` in both strips' name boxes in turn, and returns a sentence for each name that
 *  is clipped (text past its box), breaks a word across lines other than after a hyphen, meets the strip's portrait,
 *  HP, Focus or Stats, or no longer fits its strip. The boxes get their own words back afterwards. */
function nameProblems(names) {
  const problems = new Set();
  const meet = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const brokenWord = (node) => {
    const range = document.createRange();
    let at = 0;
    // A line may end after a printed or a soft hyphen (the hyphen shows where the word goes on); never inside a run of letters.
    for (const part of node.textContent.split(/(?<=[ \u00ad-])/)) {
      const word = part.trimEnd();
      range.setStart(node, at); range.setEnd(node, at + word.length);
      at += part.length;
      const lines = new Set([...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => Math.round(rect.top)));
      if (lines.size > 1) return word;
    }
    return null;
  };
  for (const box of document.querySelectorAll(".phone-mat .pm-hud-name > b")) {
    const own = box.textContent;
    const strip = box.closest(".pm-hud");
    const seat = strip.classList.contains("pm-hud--player") ? "your strip" : "their strip";
    for (const name of names) {
      box.textContent = name;
      const where = `"${name}" in ${seat}`;
      if (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1) problems.add(`${where} is clipped`);
      const word = brokenWord(box.firstChild);
      if (word) problems.add(`${where} breaks "${word}" across lines`);
      const neighbours = [...strip.querySelectorAll(".pm-hud-portrait, .pm-stat-glossary-trigger, .pm-hp, .pm-focus, .pm-hp-value")];
      if (neighbours.some((other) => meet(box.getBoundingClientRect(), other.getBoundingClientRect()))) problems.add(`${where} meets the portrait, HP, Focus or Stats`);
      if (strip.scrollHeight > strip.clientHeight + 1 || strip.getBoundingClientRect().bottom > innerHeight + 0.5) problems.add(`${where} no longer fits its strip`);
    }
    box.textContent = own;
  }
  return [...problems];
}

/** Every Character's name, the longest first: the one most likely to be clipped, found from the card data. */
const CHARACTER_NAMES = JSON.parse(readFileSync(new URL("../../content/cards.json", import.meta.url), "utf8")).cards
  .filter((card) => card.cardType === "Character").map((card) => card.details["Card Name"]).sort((a, b) => b.length - a.length);

const tapProblems = (cards, key) => cards.filter((card) => card[key] < MIN_TAP_AREA).map((card) => `"${card.name}" keeps only ${card[key]}px² to tap`);

/** Stands the card at `index`, measures the hand around it, and puts it back. */
async function standProblems(page, index) {
  await press(page, FAN, index);
  await page.locator(".phone-mat .pm-stand-card").waitFor({ timeout: 10_000 });
  await matAtRest(page);
  const stand = await page.evaluate(measureStand);
  const problems = [...tapProblems(stand.cards, "tappable"), ...stand.cards.filter((card) => card.overlap > 0).map((card) => `the stood card covers "${card.name}"`)];
  await press(page, ".phone-mat .pm-fan .pm-slot.is-selected .pm-card");
  await page.locator(".phone-mat .pm-stand-card").waitFor({ state: "detached", timeout: 10_000 });
  return problems;
}

/** Every card upright in turn: the cards that keep less than a 44px square. */
async function uprightProblems(page) {
  const problems = [];
  await everyUpright(page, (at, cards) => problems.push(...tapProblems(cards, "tap").map((problem) => `upright ${at + 1}: ${problem}`)));
  await page.evaluate(() => document.activeElement?.blur());
  return problems;
}

/** The hand of 5, in the geometry theme: every card upright in turn and Hand list's place. */
async function handOfFive(page) {
  const problems = await uprightProblems(page);
  const list = await page.evaluate(handListPlace);
  if (list) problems.push(list);
  return problems;
}

/** The hand of 8, in the geometry theme: every card upright in turn and two cards standing. */
async function handOfEight(page) {
  const problems = await uprightProblems(page);
  for (const index of [0, zoneCardIndex(8)]) problems.push(...(await standProblems(page, index)).map((problem) => `card ${index + 1} standing: ${problem}`));
  return problems;
}

/** The hand of 8, in each theme: the names, the mat menu, the card detail and, last (it stays open), the zone sheet. */
async function sheets(page) {
  const problems = (await page.evaluate(nameProblems, CHARACTER_NAMES)).map((problem) => `names: ${problem}`);
  await page.locator(".phone-mat .pm-menu-button").click();
  await page.locator(".pm-menu[open]").waitFor();
  await matAtRest(page);
  const menu = await page.evaluate(notSidePanel, ".pm-menu[open]");
  problems.push(...[menu, ...(await page.evaluate(offScreen, [{ "Back to the fight": ".pm-menu[open] footer .primary", "Leave the mat": ".pm-menu[open] .pm-leave" }, false]))].filter(Boolean).map((problem) => `mat menu: ${problem}`));
  await page.keyboard.press("Escape");
  await press(page, FAN);
  await page.locator(`${DOCK} .pm-dock-read`).click();
  await page.locator(".universal-card-inspector").waitFor();
  await matAtRest(page);
  problems.push(...(await page.evaluate(offScreen, [{ Previous: ".card-inspector-nav > button:first-child", Next: ".card-inspector-nav > button:last-child", Close: ".card-inspector-close" }, true])).map((problem) => `card detail: ${problem}`));
  const starGap = await page.evaluate(() => document.querySelector(".card-inspector-save-row").getBoundingClientRect().top - document.querySelector(".card-inspector-print").getBoundingClientRect().bottom);
  if (starGap < MIN_STAR_GAP) problems.push(`card detail: the star row is ${Math.round(starGap)}px from the card (needs ${MIN_STAR_GAP})`);
  await page.keyboard.press("Escape");
  await page.locator(".universal-card-inspector").waitFor({ state: "detached" });
  await press(page, FAN, zoneCardIndex(8));
  await page.locator(`${DOCK} [data-tour="dock-use"]`).click();
  // Its play effect (+1 Focus or +1 Power) comes first; the zone sheet follows it.
  await page.locator(".qd-choice__options button").first().click({ timeout: 10_000 });
  await page.locator(".qd-choice__zones").waitFor({ timeout: 10_000 });
  await matAtRest(page);
  const zones = await page.evaluate(notSidePanel, ".qd-choice__sheet");
  problems.push(...[zones, ...(await page.evaluate(sheetBelowFold))].filter(Boolean).map((problem) => `zone sheet: ${problem}`));
  return problems;
}

/** What each page checks: the geometry in one theme, the sheets and names in both. */
const RUNS = [
  { count: 5, themes: [GEOMETRY_THEME], run: handOfFive },
  { count: 8, themes: [GEOMETRY_THEME], run: handOfEight },
  { count: 8, themes: THEMES, run: sheets },
];

/** The gate: pushes one line per problem onto `failures`; returns how many hands it measured. */
export async function checkSidewaysMat(browser, base, failures) {
  let measured = 0;
  for (const [width, height] of SIDEWAYS_SIZES) for (const { count, themes, run } of RUNS) for (const theme of themes) {
    const { context, page } = await openHand(browser, base, { width, height, theme, count });
    const dealt = await page.locator(FAN).count();
    if (dealt !== count) failures.push(`${width}x${height} ${theme}: the hand holds ${dealt} cards, not ${count}`);
    else for (const problem of await run(page)) failures.push(`${width}x${height} ${theme}, hand of ${count}: ${problem}`);
    measured += 1;
    await context.close();
  }
  return measured;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require("playwright");
  const at = process.argv.indexOf("--base");
  const base = at >= 0 ? process.argv[at + 1] : "http://localhost:5173/dojo-deckbuilder/";
  const browser = await chromium.launch();
  const failures = [];
  const measured = await checkSidewaysMat(browser, base, failures).finally(() => browser.close());
  if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
  console.log(`sideways mat: ${measured} hands measured at ${SIDEWAYS_SIZES.length} sizes, every card in reach, Hand list under the thumb, every sheet a side panel with its answers on screen, and every name whole`);
}
