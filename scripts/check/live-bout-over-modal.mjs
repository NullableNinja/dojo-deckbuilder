// The live bout pop-up stays usable under any modal sheet (app/mat/live-bout-host.ts), run by scripts/check/shell-check.mjs.
// A modal <dialog> makes the rest of the page inert, so a Quick Duel playing in the pop-up while another page's sheet
// opened could not be taken over. With a bout playing in the pop-up (a duel save left to the reel, built here by the
// engine's own Auto), at 390 and 1440 in light and dark:
//   - the Field Agent ID card opens over it: the pop-up moves into the card and makes itself small, its chip anchored
//     where the dock stands, so it hides none of the card's controls;
//   - Tab from the card reaches the chip; the chip opens the pop-up; Tab from its last control wraps back into the card;
//     Escape in it makes it small again and leaves the card open; Take over takes focus and a tap, and opens the mat;
//   - over the card inspector (which closes on a window Escape and pages on the arrows), Escape and the arrows in the
//     pop-up stay with the pop-up;
//   - with motion on (390, light), the dock neither rides the card's opening animation nor blinks as it moves, and a new
//     bout moving into the pop-up afterwards gets its slide-in back.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { notesFiledAsRead } from "../probes/shots.mjs";
import { newMatSession } from "../../app/mat/mat-session.ts";
import { handToAuto } from "../../app/mat/auto-battle-controls.ts";
import { LIVE_BOUT_EVENT } from "../../app/mat/auto-finished.ts";
import gameDefinition from "../../app/data/game-definition.json" with { type: "json" };

export const LIVE_SIZES = [[390, 844], [1440, 900]];
/** Where the mat keeps its duel (app/mat/duel-save.ts); `reel` marks one the pop-up is playing. */
const DUEL_KEY = "paper-fu:ddb-engine-duel";
const MAX_TABS = 60;
/** How far (px) the dock's anchored bottom edge may wander while a sheet opens over it, and how long to watch (ms). */
const DRIFT = 2;
const WATCH_MS = 900;

/** A Quick Duel handed to Auto on its first turn and left to the pop-up, as the mat saves it when the player leaves. */
function playingInPopup() {
  const start = { mode: "quick-duel", fighterId: "DDB-CHR-CORE-014", opponentId: "DDB-CHR-CORE-031", seed: 11, table: {}, difficulty: "certified" };
  const session = newMatSession(start, { rulesVersion: gameDefinition.rulesRevision, table: {}, difficulty: "certified", player: "" });
  handToAuto(session, 0, "balanced");
  return { key: DUEL_KEY, value: JSON.stringify({ ...session.save(), reel: true }) };
}

/** Runs in the page: where the pop-up is drawn, the dock's anchored corner, whether it is small, the open modal. */
function popupState() {
  const dock = document.querySelector(".live-dock")?.getBoundingClientRect();
  const modal = [...document.querySelectorAll("dialog")].find((dialog) => dialog.matches(":modal"));
  const hostParent = document.querySelector(".live-bout-host")?.parentElement;
  return { host: hostParent?.id || hostParent?.className.split(" ")[0] || hostParent?.tagName.toLowerCase(),
    corner: dock ? `${Math.round(dock.right)},${Math.round(dock.bottom)}` : null,
    small: Boolean(document.querySelector(".live-dock.is-small")), modal: modal?.id || modal?.className.split(" ")[0] || null,
    inDock: Boolean(document.activeElement?.closest(".live-dock")), inCard: Boolean(document.activeElement?.closest("#agent-card")) };
}

/**
 * Closes whatever notice is open on arrival (a first-visit note), so the sheet under test is the one. The reprint sheet
 * is marked read before the page loads instead: it opens a moment after arrival, at no fixed time, so a check made on
 * arrival can miss it and a later click lands on it (the flaky "locator.click: Timeout 30000ms exceeded").
 */
async function closeArrivalNotices(page) {
  for (let tries = 0; tries < 4 && (await page.evaluate(popupState)).modal; tries += 1) {
    await page.evaluate(() => [...document.querySelectorAll("dialog")].find((dialog) => dialog.matches(":modal"))?.querySelector("button")?.focus());
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
}

/** A page with a bout playing in the open pop-up (expanded), arrival notices closed. */
async function openWithBout(browser, base, hash, { width, height, theme, motion = "reduce" }) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: width < 600, hasTouch: width < 600, reducedMotion: motion, serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) localStorage.setItem(key, value); }, [...saveEntries(veteranSave()), ...notesFiledAsRead(), playingInPopup()]);
  const page = await context.newPage();
  await page.goto(`${base}${hash}`);
  await page.waitForSelector(".live-dock", { timeout: 20_000 });
  await closeArrivalNotices(page);
  if ((await page.evaluate(popupState)).small) await page.locator(".live-chip").click();
  return { context, page };
}

/** The ID card over the pop-up: small inside the card, Tab, the chip, the wrap, Escape, and Take over. */
async function checkUnderCard(page, where, failures) {
  const before = await page.evaluate(popupState);
  await page.locator(".agent-badge:visible").first().click();
  await page.waitForFunction(() => document.querySelector(".live-bout-host")?.parentElement?.id === "agent-card", null, { timeout: 5_000 }).catch(() => {});
  const over = await page.evaluate(popupState);
  if (over.host !== "agent-card") failures.push(`${where}: the pop-up is drawn in "${over.host}", not in the open ID card`);
  if (!over.small) failures.push(`${where}: the pop-up stays open over the card and hides its controls (WCAG 2.4.11)`);
  if (over.corner !== before.corner) failures.push(`${where}: the dock moved (${before.corner} → ${over.corner})`);
  let tabs = 0;
  while (tabs < MAX_TABS && !(await page.evaluate(popupState)).inDock) { await page.keyboard.press("Tab"); tabs += 1; }
  if (tabs >= MAX_TABS) failures.push(`${where}: ${MAX_TABS} Tabs from the ID card never reached the pop-up's chip`);
  await page.locator(".live-chip").click();
  await page.evaluate(() => [...document.querySelectorAll(".live-bout button")].filter((button) => button.offsetParent).at(-1)?.focus());
  await page.keyboard.press("Tab");
  if (!(await page.evaluate(popupState)).inCard) failures.push(`${where}: Tab from the pop-up's last control left the ID card`);
  await page.evaluate(() => document.querySelector(".live-bout button")?.focus());
  await page.keyboard.press("Escape");
  const escaped = await page.evaluate(popupState);
  if (!escaped.small || escaped.modal !== "agent-card") failures.push(`${where}: Escape in the pop-up left ${JSON.stringify(escaped)}`);
  await page.locator(".live-chip").click({ timeout: 5_000 });
  const takeOver = page.locator(".live-bout").getByRole("button", { name: /take over/i });
  if (!await takeOver.evaluate((button) => { button.focus(); return document.activeElement === button; })) failures.push(`${where}: Take over cannot take focus`);
  await takeOver.click({ timeout: 5_000 });
  await page.waitForFunction(() => location.hash.startsWith("#play"), null, { timeout: 10_000 });
}

/** The card inspector over the pop-up: Escape and the arrows pressed in the pop-up are the pop-up's alone. */
async function checkUnderInspector(page, where, failures) {
  await page.locator("main .sp-tile").first().click();
  await page.waitForSelector(".universal-card-inspector");
  await page.waitForTimeout(300);
  await page.locator(".live-chip").click();
  await page.evaluate(() => document.querySelector(".live-bout button")?.focus());
  const title = () => page.evaluate(() => document.querySelector("#universal-card-inspector-title")?.textContent ?? null);
  const card = await title();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  const after = await title();
  if (after === null) failures.push(`${where}: Escape in the pop-up also closed the card inspector`);
  else if (after !== card) failures.push(`${where}: an arrow in the pop-up also paged the card inspector (${card} → ${after})`);
}

/** With motion on: watch the dock's anchored corner and its opacity for each frame while the ID card opens. */
async function checkMotion(page, where, failures) {
  // The pop-up's own entrance (its first showing, or the chip just opened) plays out before the watch starts. One cut
  // short (the dock re-rendered mid-entrance) has ended too: its `finished` rejects with an AbortError, so wait on both.
  await page.evaluate(() => Promise.allSettled(document.querySelector(".live-dock").getAnimations({ subtree: true }).map((animation) => animation.finished)));
  const watch = page.evaluate((ms) => new Promise((resolve) => {
    const samples = []; const end = performance.now() + ms;
    const step = () => {
      const dock = document.querySelector(".live-dock");
      const shown = dock?.querySelector(".live-chip, .live-bout:not([hidden])");
      if (dock && shown) samples.push({ bottom: dock.getBoundingClientRect().bottom, opacity: Number(getComputedStyle(shown).opacity) });
      if (performance.now() < end) requestAnimationFrame(step); else resolve(samples);
    };
    requestAnimationFrame(step);
  }), WATCH_MS);
  await page.locator(".agent-badge:visible").first().click();
  const samples = await watch;
  // No sample means the dock was never on screen to watch: the drift and blink checks would read Infinity and pass.
  if (!samples.length) { failures.push(`${where}: the dock was never on screen while the card opened, so nothing was measured`); return; }
  const bottoms = samples.map((sample) => sample.bottom);
  const drift = Math.max(...bottoms) - Math.min(...bottoms);
  const faintest = Math.min(...samples.map((sample) => sample.opacity));
  if (drift > DRIFT) failures.push(`${where}: the dock jumped ${Math.round(drift)}px while the card opened`);
  if (faintest < 0.99) failures.push(`${where}: the dock blinked (opacity down to ${faintest.toFixed(2)}) while it moved`);
  // A new bout moving into the pop-up (LIVE_BOUT_EVENT, app/mat/auto-finished.ts) is an entrance again: its dock slides in.
  const fresh = await page.evaluate((event) => { window.dispatchEvent(new Event(event)); return !("moved" in (document.querySelector(".live-bout-host")?.dataset ?? {})); }, LIVE_BOUT_EVENT);
  if (!fresh) failures.push(`${where}: a new bout's dock would not slide in after a move (data-moved kept)`);
}

async function run(browser, base, where, hash, size, check, failures) {
  let opened = null;
  try {
    opened = await openWithBout(browser, base, hash, size);
    await check(opened.page, where, failures);
  } catch (error) {
    failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
  } finally {
    await opened?.context.close();
  }
}

export async function checkLiveBoutOverModal(browser, base, failures) {
  let views = 0;
  for (const [width, height] of LIVE_SIZES) for (const theme of ["light", "dark"]) {
    await run(browser, base, `${width} ${theme} live bout under the ID card`, "#home", { width, height, theme }, checkUnderCard, failures);
    views += 1;
  }
  await run(browser, base, "1440 light live bout under the card inspector", "#cards", { width: 1440, height: 900, theme: "light" }, checkUnderInspector, failures);
  await run(browser, base, "390 light live bout with motion on", "#home", { width: 390, height: 844, theme: "light", motion: "no-preference" }, checkMotion, failures);
  return views + 2;
}
