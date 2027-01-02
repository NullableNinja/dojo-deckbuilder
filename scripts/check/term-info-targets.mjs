// Term chips are real 44px targets that cover nothing (A11Y-D24), run by scripts/check/shell-check.mjs. On pages that
// carry a term (the Collection's heading and Record, a filed Daily Bout's result and its pay sheet, the phone mat's Stats sheet), every ⓘ must take a tap anywhere in the 44 x 44px
// square centred on it, and no other control may sit in that square, where the pad would steal its taps. Then the first
// ⓘ is opened: on a touch phone it opens the sheet above the thumb bar with focus inside, on a desktop the slip beside
// it with focus left on the ⓘ; Escape closes either and focus is back on the ⓘ. From the Daily pay sheet, the Timesheet ⓘ
// must open the Manual at its part of Merit (MP-2), marked and in view. Phones at 360 and 390, one on its side (844x390:
// the Collection's one-line head keeps its Clearance ⓘ there) and a 1440 desktop, light and dark, with a Level 30 save.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { PLAYED_STATES } from "../probes/a11y-states.mjs";
import { openStatsSheet } from "../probes/mat-steps.mjs";
import { SEEDED_RANDOM } from "../probes/shots.mjs";

const PAGES = [
  { hash: "#collection", ready: ".collection-heading" },
  { hash: "#collection/record", ready: ".level-meter" },
  // The Card Library's "About these cards": running text with a chip row under it (Durability).
  { key: "card-library-about", hash: "#cards", ready: ".sp-about summary", act: (page) => page.locator(".sp-about summary").first().click() },
  { ...PLAYED_STATES.find((state) => state.key === "daily-result") },
  // Its "How it adds up" sheet (the shared PayrollSlip): the Timesheet and Merit-only lines end in their ⓘ. Only the
  // sheet's own ⓘ are checked; the receipt's sit under it.
  { ...PLAYED_STATES.find((state) => state.key === "daily-result"), key: "daily-result-pay", scope: ".payroll-slip", act: openPaySheet },
  // The phone mat's Stats sheet: its "Words on the mat" and status lines each end in an ⓘ, inside clipped items.
  { key: "stats-sheet", hash: "#play", ready: "button", phoneOnly: true, act: openStatsSheet },
];
async function openPaySheet(page) {
  await page.waitForSelector(".mr .term-info", { timeout: 15_000 }); // the receipt has filed: its way to the sheet is still
  await page.getByRole("button", { name: /How it adds up/ }).first().click({ timeout: 10_000 });
  await page.waitForSelector(".payroll-slip .term-info", { timeout: 10_000 });
}

const SIZES = [{ width: 360, height: 800, phone: true }, { width: 390, height: 844, phone: true }, { width: 844, height: 390, phone: true }, { width: 1440, height: 900, phone: false }];
const CONTROLS = "a[href], button, input, select, textarea, summary, [role=button], [tabindex='0']";

/** Runs in the page: every visible ⓘ and term chip (both are tap targets, so both keep the 44px rule: the lead, Dec 23),
 *  with what a tap at each edge of its 44px square lands on and what else is there. */
function measureChips([controls, scope]) {
  return [...(document.querySelector(scope) ?? document).querySelectorAll(".term-info, .term-chip")].filter((chip) => chip.getBoundingClientRect().width > 0).map((chip) => {
    chip.scrollIntoView({ block: "center" });
    const box = chip.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    const square = { left: x - 22, right: x + 22, top: y - 22, bottom: y + 22 };
    const misses = [[x - 21, y], [x + 21, y], [x, y - 21], [x, y + 21]].filter(([px, py]) => !chip.contains(document.elementFromPoint(px, py)));
    // Another control counts when, with the chip out of the way, a tap where it meets the square would reach it (so a
    // control under a sheet does not count, and one the pad sits on does).
    chip.style.pointerEvents = "none";
    const crowding = [...document.querySelectorAll(controls)].filter((other) => {
      if (other === chip || other.contains(chip) || chip.contains(other)) return false;
      const rect = other.getBoundingClientRect();
      const meet = { left: Math.max(rect.left, square.left), right: Math.min(rect.right, square.right), top: Math.max(rect.top, square.top), bottom: Math.min(rect.bottom, square.bottom) };
      if (rect.width <= 0 || meet.left >= meet.right || meet.top >= meet.bottom) return false;
      return other.contains(document.elementFromPoint((meet.left + meet.right) / 2, (meet.top + meet.bottom) / 2));
    }).map((other) => (other.getAttribute("aria-label") || other.textContent || other.tagName).trim().slice(0, 24));
    chip.style.pointerEvents = "";
    return { name: chip.getAttribute("aria-label"), misses: misses.length, crowding };
  });
}

/** Opens and closes one ⓘ or chip: what took focus, whether it says it is open, whether a phone's sheet covers it, and
 *  where focus is after Escape. */
async function openAndClose(page, chip, phone) {
  await chip.scrollIntoViewIfNeeded();
  await chip.click();
  const note = page.locator(phone ? ".term-sheet" : ".term-slip");
  await note.waitFor({ state: "visible", timeout: 3000 });
  const name = await chip.getAttribute("aria-label");
  const focusInside = await page.evaluate((selector) => Boolean(document.querySelector(selector)?.contains(document.activeElement)), phone ? ".term-sheet" : ".term-slip");
  const focusOnChip = await chip.evaluate((element) => element === document.activeElement);
  // A phone's sheet never covers the ⓘ (and the line it ends) that opened it.
  const covered = phone && await chip.evaluate((element) => element.getBoundingClientRect().bottom > document.querySelector(".term-sheet").getBoundingClientRect().top);
  const expanded = await chip.getAttribute("aria-expanded");
  await page.keyboard.press("Escape");
  await note.waitFor({ state: "detached", timeout: 3000 });
  const backOnChip = await chip.evaluate((element) => element === document.activeElement);
  return { name, focusInside, focusOnChip, expanded, backOnChip, covered };
}

/** Opens every visible ⓘ and chip on a phone (the sheet must clear each line), the first one on a desktop. */
async function checkNotes(page, phone, where, failures, scope = "body") {
  const chips = page.locator(scope).locator(".term-info:visible, .term-chip:visible");
  const count = phone ? await chips.count() : Math.min(1, await chips.count());
  for (let index = 0; index < count; index += 1) {
    const opened = await openAndClose(page, chips.nth(index), phone);
    const what = `${where}: "${opened.name}"`;
    if (opened.expanded !== "true") failures.push(`${what} does not say it is expanded when open`);
    if (phone && !opened.focusInside) failures.push(`${what}: the sheet opened without focus inside it`);
    if (!phone && !opened.focusOnChip) failures.push(`${what}: the slip took focus from the ⓘ`);
    if (!opened.backOnChip) failures.push(`${what}: Escape did not return focus to it`);
    if (opened.covered) failures.push(`${what}: the sheet opened over it`);
  }
}

/** From a pay sheet: closing the Timesheet ⓘ's note returns focus to it, and its Open lands at its part of Merit
 *  (#manual/rewards/merit/timesheet, MP-2), the paragraph marked and in view, so a folded term's ⓘ explains that term. */
/** How long the marked part may keep moving once it is drawn (the sheet's slide and the page's scroll to it). */
const PART_SETTLE_MS = 3000;

/**
 * Runs in the page: the marked part once it has come to rest. The sheet draws it a frame before the page scrolls it to
 * the sheet's top (app/learn/field-manual-page.tsx useOpenPart, in a requestAnimationFrame), and the sheet then slides
 * up, so its first frame is off the screen (y 980 of 800, then 405, 343 … 236): reading it there failed one run in a few
 * (the test-integrity lane, Dec 23). It is judged where it stops: still on two frames running, or failed as unsettled.
 */
function partAtRest(settleMs) {
  return new Promise((resolve) => {
    const part = document.querySelector(".manual-meaning.is-part");
    const read = () => { const box = part.getBoundingClientRect(); return { top: Math.round(box.top), inView: box.top >= 0 && box.top < innerHeight - 40 }; };
    const end = performance.now() + settleMs;
    let last = read(), still = 0;
    const step = () => {
      const now = read();
      still = now.top === last.top ? still + 1 : 0;
      last = now;
      if (still >= 2 || performance.now() > end) resolve({ ...now, settled: still >= 2, hash: location.hash, name: part.querySelector(".manual-part-name")?.textContent });
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

async function checkPartLanding(page, phone, where, failures) {
  const chip = page.locator(".payroll-slip .term-info[aria-label='About Timesheet']").first();
  if (!(await chip.count())) { failures.push(`${where}: the pay sheet has no Timesheet ⓘ`); return; }
  await chip.scrollIntoViewIfNeeded();
  // Closing its note first: focus comes back to this ⓘ, the Timesheet row's own (A11y, Dec 22).
  const note = page.locator(phone ? ".term-sheet" : ".term-slip");
  await chip.click();
  await note.waitFor({ state: "visible", timeout: 3000 });
  await page.keyboard.press("Escape");
  await note.waitFor({ state: "detached", timeout: 3000 });
  if (!(await chip.evaluate((element) => element === document.activeElement))) failures.push(`${where}: closing the Timesheet ⓘ's note did not return focus to it`);
  await chip.click();
  await note.getByRole("button", { name: /^Open/ }).click({ timeout: 3000 });
  await page.waitForSelector(".manual-meaning.is-part", { timeout: 10000 });
  const landed = await page.evaluate(partAtRest, PART_SETTLE_MS);
  if (!landed.settled) failures.push(`${where}: the Timesheet part was still moving ${PART_SETTLE_MS}ms after the sheet opened (top ${landed.top}px)`);
  if (!landed.hash.endsWith("#manual/rewards/merit/timesheet")) failures.push(`${where}: the Timesheet ⓘ opened ${landed.hash}, not its part of Merit`);
  if (landed.name !== "Timesheet") failures.push(`${where}: the marked part reads "${landed.name}", not Timesheet`);
  if (!landed.inView) failures.push(`${where}: the Timesheet part is not in view when the sheet opens`);
}

/** How long a page's chips may keep arriving, and how long their count must hold still to be all of them. */
const CHIPS_ARRIVE_MS = 8_000;
const CHIPS_STILL_MS = 600;

/**
 * Waits until the page's ⓘ and chips stop arriving (their count holds for CHIPS_STILL_MS): the first one can draw before
 * the rest of the page, and on a busy CPU the check measured only those.
 */
async function chipsSteady(page) {
  const count = () => page.locator(".term-info, .term-chip").count();
  let last = await count(), stillSince = Date.now();
  for (const started = Date.now(); Date.now() - started < CHIPS_ARRIVE_MS && Date.now() - stillSince < CHIPS_STILL_MS;) {
    await page.waitForTimeout(100);
    const now = await count();
    if (now !== last) { last = now; stillSince = Date.now(); }
  }
}

export async function checkTermInfoTargets(browser, base, failures) {
  let chips = 0;
  for (const size of SIZES) for (const theme of ["light", "dark"]) for (const target of PAGES.filter((page) => size.phone || !page.phoneOnly)) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, colorScheme: theme, isMobile: size.phone, hasTouch: size.phone, reducedMotion: "reduce", serviceWorkers: "block" });
    // A seeded deal (the screenshot harness's), so the mat opens the same way every run, with no decision over Stats.
    await context.addInitScript(SEEDED_RANDOM, 20261218);
    // A Daily Bout result is that day's official bout only on its day: the page reads the probe's clock.
    if (target.clock) await context.clock.setFixedTime(target.clock());
    await context.addInitScript((entries) => { for (const { key, value } of entries) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, saveEntries(veteranSave(target.clock?.())));
    if (target.session) await context.addInitScript((session) => {
      if (sessionStorage.getItem("terms:seeded")) return;
      sessionStorage.setItem("terms:seeded", "1");
      for (const [key, value] of Object.entries(session)) sessionStorage.setItem(key, value);
    }, target.session());
    const page = await context.newPage();
    const where = `${size.width}x${size.height} ${theme} ${target.hash}${target.key ? ` (${target.key})` : ""}`;
    try {
      await page.goto(base + target.hash);
      await page.waitForSelector(target.ready, { timeout: 20000 });
      if (target.act) await target.act(page);
      await page.waitForSelector(".term-info, .term-chip", { timeout: 8000 });
      await chipsSteady(page);
      const measured = await page.evaluate(measureChips, [CONTROLS, target.scope ?? "body"]);
      for (const chip of measured) {
        chips += 1;
        if (chip.misses) failures.push(`${where}: "${chip.name}" misses ${chip.misses} of 4 taps at the edge of its 44px square`);
        if (chip.crowding.length) failures.push(`${where}: "${chip.name}"'s 44px square covers ${chip.crowding.join(", ")}`);
      }
      await checkNotes(page, size.phone, where, failures, target.scope);
      // By page as well as in all: a page that measured no ⓘ or chip checked nothing.
      if (!measured.length) failures.push(`${where}: no ⓘ or chip was measured on this page`);
      if (target.key === "daily-result-pay") await checkPartLanding(page, size.phone, where, failures);
    } catch (error) {
      failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
    } finally {
      await context.close();
    }
  }
  if (!chips) failures.push("term chips: no ⓘ was found to check");
  return chips;
}
