// The standing card never hides the hand (mat-clunky PR 1), run by scripts/check/shell-check.mjs or on its own:
//   node scripts/check/mat-stand.mjs --base http://localhost:5173/dojo-deckbuilder/
// A seeded duel on the phone mat moves to Yell and stands a playable card, then pages to one mid-hand. At 360, 390
// and 412 upright and one
// phone held sideways (844x390, a real viewport), in light and dark, with motion and with reduced motion:
//   - the stood card overlaps no card of the fan (0%);
//   - every card of the fan keeps at least 1936px² (a 44px square) that a tap lands on;
//   - the picked card's empty slot is at least 44px each way, and the pager meets neither Hand list nor the piles;
//   - each card behind wears its state in shape and word (▲ for one it can play, ✕ NOT NOW for one it can't);
//   - upright, the stood card covers at most 30% of either fighter;
//   - a tap on the stood card reads it; a tap on plain arena or on its empty slot puts it back, a tap on a fighter
//     leaves it standing; Enter on a card focuses the dock's play button and a second Enter plays it; a swipe up that
//     starts on the card's lower third (under its hint) plays it;
//   - in Initiate, in Yell and while a card stands, no fan chip sits under Hand list, the tip or the pager;
//   - upright, the computer's incoming panel never covers your own fighter's head; answering it (also on short phones,
//     375x667 and 360x740, in both themes), the stood guard covers at most 5% of that panel and the arena keeps 100px;
//   - in Yell, none of the mat's own words (its bar, strips, hand row, edge strips, dock) is under 12px, and upright,
//     before any touch, no card is buried (each keeps at least a 44x10 strip; the idle-hand fix raises this).
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { matAtRest, present, until } from "./check-waits.mjs";

const require = createRequire(import.meta.url);
export const STAND_SIZES = [[360, 800], [390, 844], [412, 915], [844, 390]];
/** The seeded deals: 7 at every size, theme and motion; 13 (a crowded hand: two Bad Habits, Wild Swing, seven cards)
 *  at the narrowest upright phone and sideways, in one theme with reduced motion (the layout is the same in both). */
const STAND_CASES = [
  ...STAND_SIZES.flatMap(([width, height]) => ["light", "dark"].flatMap((theme) => ["reduce", "no-preference"].map((motion) => ({ width, height, theme, motion, seed: 7 })))),
  { width: 360, height: 800, theme: "light", motion: "reduce", seed: 13 },
  { width: 844, height: 390, theme: "light", motion: "reduce", seed: 13 },
];
const MIN_TAP_AREA = 44 * 44;
/** The least a card of the idle hand keeps to tap before any touch, until the idle-hand fix: a 44x10 strip. */
const IDLE_MIN_TAP_AREA = 44 * 10;
const MAX_FIGHTER_COVER = 0.3;
/** Answering a strike: the most of the incoming panel the stood guard may cover, and the least height the arena keeps. */
const MAX_INCOMING_COVER = 0.05;
const MIN_ANSWER_ARENA = 100;
/** Short phones (an iPhone SE, a short Android) where the answer's dock and the stood guard compete with the arena. */
const SHORT_SIZES = [[375, 667], [360, 740]];
/** How long Yell may take to offer a playable card (the computer's turn first, on a busy CI runner). */
const YELL_READY_MS = 15_000;
const INTRO = "button.face-off-go, button.scene-reveal-dismiss, button:has-text('Back to the mat')";

/** Runs in the page: the stood card, the fan's cards (each one's tappable area, sampled every 2px), the empty slot, the
 *  marks behind, and how much of each fighter the stood card covers. */
export function measureStand() {
  const stand = document.querySelector(".pm-stand-card")?.getBoundingClientRect();
  const area = (box) => Math.max(0, box.width) * Math.max(0, box.height);
  const meet = (a, b) => ({ width: Math.min(a.right, b.right) - Math.max(a.left, b.left), height: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) });
  const slots = [...document.querySelectorAll(".phone-mat .pm-fan .pm-slot")];
  const cards = slots.filter((slot) => !slot.classList.contains("is-selected")).map((slot) => {
    const button = slot.querySelector(".pm-card"), box = button.getBoundingClientRect();
    let hits = 0;
    for (let x = Math.max(0, box.left) + 1; x < Math.min(innerWidth, box.right); x += 2) for (let y = Math.max(0, box.top) + 1; y < Math.min(innerHeight, box.bottom); y += 2) {
      if (button.contains(document.elementFromPoint(x, y))) hits += 1;
    }
    const mark = slot.querySelector(".pm-edge-mark")?.textContent ?? null;
    return { name: (button.getAttribute("aria-label") ?? "").split(".")[0].slice(0, 24), tappable: hits * 4, overlap: stand ? area(meet(stand, box)) : 0,
      behind: slot.classList.contains("is-behind"), playable: slot.classList.contains("is-playable"), mark };
  });
  const empty = document.querySelector(".phone-mat .pm-fan .pm-slot.is-selected .pm-card")?.getBoundingClientRect();
  const fighters = [...document.querySelectorAll(".phone-mat .pm-fighter")].map((fighter) => {
    const box = fighter.getBoundingClientRect();
    return stand ? area(meet(stand, box)) / Math.max(1, area(box)) : 0;
  });
  const pager = document.querySelector(".phone-mat .pm-stand-tools")?.getBoundingClientRect();
  const crowded = !pager ? [] : [".pm-hand-list-trigger", ".pm-piles"].filter((selector) => { const other = document.querySelector(`.phone-mat ${selector}`)?.getBoundingClientRect(); return other && area(meet(pager, other)) > 0 && meet(pager, other).width > 0 && meet(pager, other).height > 0; });
  return { stood: Boolean(stand), cards, empty: empty ? { width: empty.width, height: empty.height } : null, fighters, crowded, upright: innerHeight > innerWidth };
}

/** Runs in the page: the fan chips (why-chips and hints) that sit under one of the hand's controls. */
function chipsUnderControls() {
  const box = (element) => element.getBoundingClientRect();
  const chips = [...document.querySelectorAll(".phone-mat .pm-fan :is(.sf-why, .pm-card-hint)")].filter((chip) => getComputedStyle(chip).visibility === "visible" && box(chip).width > 0);
  const controls = [...document.querySelectorAll(".phone-mat .pm-hand :is(.pm-hand-list-trigger, .pm-stand-tools)")].filter((control) => box(control).width > 0);
  const under = [];
  for (const chip of chips) for (const control of controls) {
    const a = box(chip), b = box(control);
    if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) under.push(`the chip "${chip.textContent.trim().slice(0, 16)}" is under ${control.className.split(" ")[0]}`);
  }
  return under;
}

/** Runs in the page: the mat's own words drawn under 12px (a card's printed face or a sticker on it is the faces' own type;
 *  a card behind is drawn at 0.7, so its edge strip counts at that size). */
function wordsUnderTwelve() {
  const small = new Set();
  const walker = document.createTreeWalker(document.querySelector(".phone-mat"), NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement, text = node.textContent.trim();
    const printed = element.closest(".pm-card, .pm-stand-card, .pm-clash-card, .card-fx") && !element.closest(".pm-card-name, .pm-card-hint");
    if (!text || printed || element.closest(".sr-only, [hidden]")) continue;
    const style = getComputedStyle(element), box = element.getBoundingClientRect();
    if (!box.width || style.visibility === "hidden" || box.bottom < 0 || box.top > innerHeight) continue;
    const size = parseFloat(style.fontSize) * (element.closest(".pm-slot.is-behind") ? 0.7 : 1);
    if (size < 11.95) small.add(`"${text.slice(0, 16)}" is ${size.toFixed(1)}px`);
  }
  return [...small];
}

/** Clicks past a phase's intro card. Not every phase shows one, so a missing intro is the normal case, not a failure. */
export function skipIntro(page, timeout) {
  return page.locator(INTRO).filter({ visible: true }).first().click({ timeout }).then(() => true, () => false);
}

/** Opens #play, starts the seeded duel and clicks through its opening intros. */
export async function startDuel(page, base) {
  await page.goto(`${base}#play`);
  await page.locator("button:has-text('Start duel')").filter({ visible: true }).first().click({ timeout: 20000 });
  for (let step = 0; step < 4; step += 1) { await page.waitForTimeout(1200); await skipIntro(page, 1200); }
}

/** Opens a seeded duel, moves to Yell and stands the first playable card, checking on the way (in Initiate and in
 *  Yell) that no fan chip sits under a hand control. Returns false when no card could stand. */
async function standACard(page, base, problems) {
  await startDuel(page, base);
  for (const problem of await page.evaluate(chipsUnderControls)) problems.push(`Initiate: ${problem}`);
  await page.evaluate(() => document.querySelector('.phone-mat .pm-dock [data-tour="dock-to-yell"]')?.click());
  await page.waitForTimeout(1200);
  await skipIntro(page, 800);
  // Yell is ready once the hand has a playable card: on a busy CPU the computer's turn can still be thinking after the
  // pauses above. A hand that never gets one still fails below ("no playable card to stand").
  await until(page, present(page, ".phone-mat .pm-fan .pm-slot.is-playable"), YELL_READY_MS);
  for (const problem of await page.evaluate(chipsUnderControls)) problems.push(`Yell: ${problem}`);
  for (const words of await page.evaluate(wordsUnderTwelve)) problems.push(`Yell: the mat's own words go under 12px: ${words}`);
  // Before any touch, upright, no card of the hand is buried: each keeps at least a 44x10 strip to tap. The idle fan's
  // outer cards still fall short of a 44px square; L15's idle-hand fix raises this to MIN_TAP_AREA, and sideways.
  await matAtRest(page);
  const idle = await page.evaluate(measureStand);
  if (idle.upright) for (const card of idle.cards) if (card.tappable < IDLE_MIN_TAP_AREA) problems.push(`Yell, before any touch: "${card.name}" keeps only ${card.tappable}px² to tap (needs ${IDLE_MIN_TAP_AREA})`);
  const picked = await page.evaluate(() => { const card = document.querySelector(".phone-mat .pm-fan .pm-slot.is-playable .pm-card"); card?.click(); return Boolean(card); });
  await page.waitForTimeout(900);
  return picked;
}

/** Taps the middle of the first element matching `selector` (a touch, as a phone does). */
async function tapOn(page, selector) {
  const box = await page.locator(selector).first().boundingBox();
  if (box) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(600);
}

/** The stood card's gestures: a tap on it reads it (never plays it); a tap on the arena, or on its empty slot, puts it
 *  back. Returns the problems, as sentences. */
async function gestureProblems(page) {
  const problems = [];
  const standing = () => page.locator(".phone-mat .pm-stand").count();
  await tapOn(page, ".phone-mat .pm-stand-card");
  if (!(await page.locator("dialog[open]").count())) problems.push("a tap on the stood card did not open it to read");
  if (!(await standing())) problems.push("a tap on the stood card played or dropped it");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  // A plain spot on the mat: nothing to press within 12px (a touch snaps to a nearby button, and a fighter opens its
  // loadout), and not the card, the fan or the dock.
  const gap = await page.evaluate(() => {
    const plain = (x, y) => { const hit = document.elementFromPoint(x, y); return Boolean(hit?.closest(".phone-mat")) && !hit.closest("button, a, input, select, summary, [role='button'], [role='radio'], .pm-stand, .pm-stand-tools, .pm-fan, .pm-dock, .pm-top, .pm-hud, .pm-fighter"); };
    for (let y = 60; y < innerHeight - 60; y += 8) for (let x = 16; x < innerWidth - 16; x += 8) {
      if ([[0, 0], [-12, -12], [12, -12], [-12, 12], [12, 12]].every(([dx, dy]) => plain(x + dx, y + dy))) return { x, y };
    }
    return null;
  });
  if (!gap) problems.push("found no plain spot on the mat to tap");
  if (gap) await page.touchscreen.tap(gap.x, gap.y);
  await page.waitForTimeout(600);
  if (await standing()) problems.push("a tap on the arena did not put the card back");
  if (await page.locator("dialog[open]").count()) { problems.push("a tap on the arena opened a dialog"); await page.keyboard.press("Escape"); }
  await page.evaluate(() => document.querySelector(".phone-mat .pm-fan .pm-slot.is-playable .pm-card")?.click());
  await page.waitForTimeout(700);
  await tapOn(page, ".phone-mat .pm-fan .pm-slot.is-selected .pm-card");
  if (await standing()) problems.push("a tap on the empty slot did not put the card back");
  // A fighter does its own job (its loadout) and leaves the card standing.
  await page.evaluate(() => document.querySelector(".phone-mat .pm-fan .pm-slot.is-playable .pm-card")?.click());
  await page.waitForTimeout(700);
  await tapOn(page, ".phone-mat .pm-fighter");
  if (!(await standing())) problems.push("a tap on a fighter put the card back");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  if (await standing()) await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  problems.push(...await playProblems(page, "keyboard", async () => {
    await page.evaluate(() => document.querySelector(".phone-mat .pm-fan .pm-slot.is-playable .pm-card")?.focus());
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    if (!(await page.evaluate(() => document.activeElement?.matches('.pm-dock [data-tour="dock-use"]')))) problems.push("Enter on a card did not move focus to the dock's play button");
    await page.keyboard.press("Enter");
  }));
  problems.push(...await playProblems(page, "a swipe up from the card's lower third", async () => {
    await page.evaluate(() => document.querySelector(".phone-mat .pm-fan .pm-slot.is-playable .pm-card")?.click());
    await page.waitForTimeout(700);
    // With full motion the card is still rising: the swipe starts on its box once it stands still.
    await matAtRest(page);
    const card = await page.locator(".phone-mat .pm-stand-card").first().boundingBox();
    if (!card) { problems.push("a swipe up: no card stood to swipe"); return; }
    // A real touch (a mouse drag would start the picture's native drag instead).
    const x = card.x + card.width / 2, y = card.y + card.height - 8;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, at) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: at }] });
    await touch("touchStart", y);
    for (let step = 1; step <= 6; step += 1) { await touch("touchMove", y - step * 20); await page.waitForTimeout(16); }
    await touch("touchEnd", y - 120);
    await cdp.detach();
  }));
  return problems;
}

/** Whether `act` plays the card that stands (the hand shrinks, or the play asks its choice): one problem if not. */
/** How long a play may take to land (the hand shrinks, or its choice opens) before it counts as not played. */
const PLAY_LANDS_MS = 4_000;

async function playProblems(page, how, act) {
  const handSize = () => page.locator(".phone-mat .pm-fan .pm-slot").count();
  // No card left to play means this way of playing went unchecked: a problem, never a pass.
  if (!(await page.locator(".phone-mat .pm-fan .pm-slot.is-playable").count())) return [`${how}: no playable card was left to play`];
  const before = await handSize();
  await act();
  // Waits for the play to land rather than a fixed pause: on a busy CPU (a CI runner) a
  // played card can take longer than a frame budget to leave the hand.
  let played = false;
  for (const started = Date.now(); !played && Date.now() - started < PLAY_LANDS_MS; await page.waitForTimeout(100)) {
    played = (await handSize()) < before || (await page.locator("dialog[open]").count()) > 0;
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  return played ? [] : [`${how} did not play the stood card`];
}

/** The problems with one measured stand, as sentences. */
function standProblems(found) {
  const problems = [];
  if (!found.stood) return ["no card stood up"];
  for (const card of found.cards) {
    if (card.overlap > 0) problems.push(`the stood card covers ${Math.round(card.overlap)}px² of "${card.name}"`);
    if (card.tappable < MIN_TAP_AREA) problems.push(`"${card.name}" keeps only ${card.tappable}px² to tap (needs ${MIN_TAP_AREA})`);
    if (card.behind && !(card.playable ? card.mark?.startsWith("▲") : card.mark?.startsWith("✕"))) problems.push(`"${card.name}" (${card.playable ? "playable" : "not playable"}) wears "${card.mark ?? "no mark"}" on its edge`);
  }
  if (!found.empty || found.empty.width < 44 || found.empty.height < 44) problems.push(`the picked card's empty slot is ${found.empty ? `${Math.round(found.empty.width)}x${Math.round(found.empty.height)}` : "missing"}`);
  for (const selector of found.crowded) problems.push(`the pager overlaps ${selector}`);
  if (found.upright && found.fighters.length !== 2) problems.push(`the stood card was measured against ${found.fighters.length} fighters, not 2`);
  if (found.upright) found.fighters.forEach((share, index) => { if (share > MAX_FIGHTER_COVER) problems.push(`the stood card covers ${Math.round(share * 100)}% of fighter ${index + 1}`); });
  return problems;
}

/** The computer's first strike, upright: its incoming panel never covers your own fighter's head (the top 40% of
 *  the fighter). It sits over the attacker, whose strike it names. Then a guard stands to answer it (mobile audit
 *  mat-5): the stood card covers at most MAX_INCOMING_COVER of the incoming panel, which you read with it, and the
 *  arena keeps MIN_ANSWER_ARENA of height (the dock does not grow into it). */
async function incomingProblems(browser, base, save, [width, height], theme = "light") {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript(({ entries }) => {
    let seed = 7;
    Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, { entries: saveEntries(save) });
  const page = await context.newPage();
  await startDuel(page, base);
  for (const id of ["to-yell", "to-ascend", "finish"]) { await page.evaluate((id) => document.querySelector(`.phone-mat .pm-dock [data-tour="dock-${id}"]`)?.click(), id); await page.waitForTimeout(1500); await page.keyboard.press("Escape"); }
  const came = await page.locator(".phone-mat .pm-incoming").first().waitFor({ timeout: 25000 }).then(() => true, () => false);
  const overlap = came ? await page.evaluate(() => {
    const panel = document.querySelector(".phone-mat .pm-incoming").getBoundingClientRect(), you = document.querySelector(".phone-mat .pm-fighter--player")?.getBoundingClientRect();
    if (!you) return null;
    const width = Math.min(panel.right, you.right) - Math.max(panel.left, you.left), height = Math.min(panel.bottom, you.top + you.height * 0.4) - Math.max(panel.top, you.top);
    return width > 0 && height > 0 ? Math.round(width * height) : 0;
  }) : 0;
  const answer = came ? await standAGuard(page) : null;
  await context.close();
  const where = `${width}x${height} ${theme}`;
  if (!came) return [`${where}: the computer's strike never showed its incoming panel`];
  if (overlap === null) return [`${where}: no fighter of yours to measure the incoming panel against`];
  const problems = overlap ? [`${where}: the incoming panel covers ${overlap}px² of your fighter's head`] : [];
  if (!answer) problems.push(`${where}: no guard could stand to answer the strike`);
  else if (answer.left) problems.push(`${where}: the incoming panel left when the guard stood`);
  else {
    if (answer.cover > MAX_INCOMING_COVER) problems.push(`${where}: the stood guard covers ${Math.round(answer.cover * 100)}% of the incoming panel`);
    if (answer.arena < MIN_ANSWER_ARENA) problems.push(`${where}: answering the strike squeezes the arena to ${answer.arena}px (needs ${MIN_ANSWER_ARENA})`);
  }
  return problems;
}

/** Stands the first card the hand can answer the strike with and measures, at rest, how much of the incoming panel it
 *  covers (a share) and the arena's height; `left` when the panel is gone once it stands; null when none could stand. */
async function standAGuard(page) {
  await until(page, present(page, ".phone-mat .pm-fan .pm-slot.is-playable"), YELL_READY_MS);
  const picked = await page.evaluate(() => { const card = document.querySelector(".phone-mat .pm-fan .pm-slot.is-playable .pm-card"); card?.click(); return Boolean(card); });
  if (!picked || !await page.locator(".phone-mat .pm-hand > .pm-stand").first().waitFor({ timeout: 5000 }).then(() => true, () => false)) return null;
  await matAtRest(page);
  return page.evaluate(() => {
    const panel = document.querySelector(".phone-mat .pm-incoming")?.getBoundingClientRect(), stand = document.querySelector(".phone-mat .pm-hand > .pm-stand").getBoundingClientRect();
    const arena = Math.round(document.querySelector(".phone-mat .pm-arena").getBoundingClientRect().height);
    if (!panel) return { cover: 0, arena, left: true };
    const width = Math.min(panel.right, stand.right) - Math.max(panel.left, stand.left), height = Math.min(panel.bottom, stand.bottom) - Math.max(panel.top, stand.top);
    return { cover: width > 0 && height > 0 ? (width * height) / (panel.width * panel.height) : 0, arena };
  });
}

/** One stand case: deals a seeded match at its size, theme and motion, stands a card and measures it; returns how
 *  many stands it measured (pushing one line per problem onto `failures`). */
async function standCase(browser, base, save, { width, height, theme, motion, seed }, failures) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: motion, isMobile: true, hasTouch: true, serviceWorkers: "block" });
  // A seeded deal, so the same build stands the same card every run.
  await context.addInitScript(({ entries, start }) => {
    let seed = start;
    Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
  }, { entries: saveEntries(save), start: seed });
  const page = await context.newPage();
  const where = `${width}x${height} ${theme} motion:${motion} seed:${seed}`;
  const chipProblems = [];
  let measured = 0;
  const stood = await standACard(page, base, chipProblems);
  for (const problem of chipProblems) failures.push(`${where} ${problem}`);
  if (!stood) failures.push(`${where}: no playable card to stand in Yell`);
  else {
    // The first playable card (the rest fanned to one side), then one from the middle of the hand (both sides).
    for (const which of ["first", "middle"]) {
      if (which === "middle") {
        const steps = await page.evaluate(() => Math.floor(document.querySelectorAll(".phone-mat .pm-fan .pm-slot").length / 2) - [...document.querySelectorAll(".phone-mat .pm-fan .pm-slot")].findIndex((slot) => slot.classList.contains("is-selected")));
        for (let step = 0; step < steps; step += 1) await page.evaluate(() => document.querySelector('.phone-mat .pm-stand-tools [aria-label="Next card"]')?.click());
        await page.waitForTimeout(700);
      }
      await matAtRest(page);
      measured += 1;
      const wordsStanding = (await page.evaluate(wordsUnderTwelve)).map((words) => `the mat's own words go under 12px: ${words}`);
      for (const problem of [...standProblems(await page.evaluate(measureStand)), ...await page.evaluate(chipsUnderControls), ...wordsStanding]) failures.push(`${where} ${which} card: ${problem}`);
    }
    for (const problem of await gestureProblems(page)) failures.push(`${where}: ${problem}`);
  }
  await context.close();
  return measured;
}

/** The gate: pushes one line per problem onto `failures`; returns how many stands were measured. */
export async function checkStandingCard(browser, base, failures) {
  const save = veteranSave();
  let measured = 0;
  for (const stand of STAND_CASES) measured += await standCase(browser, base, save, stand, failures);
  for (const size of STAND_SIZES.filter(([width, height]) => height > width)) failures.push(...await incomingProblems(browser, base, save, size));
  for (const size of SHORT_SIZES) for (const theme of ["light", "dark"]) failures.push(...await incomingProblems(browser, base, save, size, theme));
  return measured;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require("playwright");
  const at = process.argv.indexOf("--base");
  const base = at >= 0 ? process.argv[at + 1] : "http://localhost:5173/dojo-deckbuilder/";
  const browser = await chromium.launch();
  const failures = [];
  const measured = await checkStandingCard(browser, base, failures).finally(() => browser.close());
  if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
  console.log(`standing card: ${measured} stands measured, the hand clear every time`);
}
