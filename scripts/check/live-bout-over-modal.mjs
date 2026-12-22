// The live bout pop-up stays usable under any modal sheet (app/mat/live-bout-host.ts), run by scripts/check/shell-check.mjs.
// A modal <dialog> makes the rest of the page inert, so a Quick Duel playing in the pop-up while another page's sheet
// opened could not be taken over: the sheet took the click and kept focus. With a bout playing in the pop-up (a duel
// save left to the reel, built here by the engine's own Auto) and the Field Agent ID card open over it, at 390 and
// 1440 in light and dark: the pop-up stays where it was; Tab from the card reaches it, and from its last control wraps
// back into the card; Escape in the pop-up makes it small and leaves the card open; its chip opens it again; Take over
// takes focus and a tap, and opens the mat.
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { newMatSession } from "../../app/mat/mat-session.ts";
import { handToAuto } from "../../app/mat/auto-battle-controls.ts";
import gameDefinition from "../../app/data/game-definition.json" with { type: "json" };

export const LIVE_SIZES = [[390, 844], [1440, 900]];
/** Where the mat keeps its duel (app/mat/duel-save.ts); `reel` marks one the pop-up is playing. */
const DUEL_KEY = "paper-fu:ddb-engine-duel";
const MAX_TABS = 60;

/** A Quick Duel handed to Auto on its first turn and left to the pop-up, as the mat saves it when the player leaves. */
function playingInPopup() {
  const start = { mode: "quick-duel", fighterId: "DDB-CHR-CORE-014", opponentId: "DDB-CHR-CORE-031", seed: 11, table: {}, difficulty: "certified" };
  const session = newMatSession(start, { rulesVersion: gameDefinition.rulesRevision, table: {}, difficulty: "certified", player: "" });
  handToAuto(session, 0, "balanced");
  return { key: DUEL_KEY, value: JSON.stringify({ ...session.save(), reel: true }) };
}

/** Runs in the page: where the pop-up is drawn, its box, whether it is small, and which modal dialog is open. */
function popupState() {
  const box = document.querySelector(".live-bout:not([hidden])")?.getBoundingClientRect();
  const modal = [...document.querySelectorAll("dialog")].find((dialog) => dialog.matches(":modal"));
  return { host: document.querySelector(".live-bout-host")?.parentElement?.id || document.querySelector(".live-bout-host")?.parentElement?.tagName.toLowerCase(),
    box: box ? `${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}` : null,
    small: Boolean(document.querySelector(".live-dock.is-small")), modal: modal?.id || modal?.className.split(" ")[0] || null,
    inPopup: Boolean(document.activeElement?.closest(".live-bout")) };
}

/** Closes whatever notice opened on arrival (a reprint sheet, a first-visit note), so the ID card is the one sheet. */
async function closeArrivalNotices(page) {
  for (let tries = 0; tries < 4 && (await page.evaluate(popupState)).modal; tries += 1) {
    await page.evaluate(() => [...document.querySelectorAll("dialog")].find((dialog) => dialog.matches(":modal"))?.querySelector("button")?.focus());
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
}

async function checkOne(browser, base, width, height, theme, failures) {
  const where = `${width} ${theme} live bout under a sheet`;
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, isMobile: width < 600, hasTouch: width < 600, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript((entries) => { for (const { key, value } of entries) localStorage.setItem(key, value); }, [...saveEntries(veteranSave()), playingInPopup()]);
  const page = await context.newPage();
  try {
    await page.goto(`${base}#home`);
    await page.waitForSelector(".live-dock", { timeout: 20_000 });
    await closeArrivalNotices(page);
    if ((await page.evaluate(popupState)).small) await page.locator(".live-chip").click();
    const before = await page.evaluate(popupState);
    await page.locator(".agent-badge:visible").first().click();
    await page.waitForSelector("#agent-card[open]");
    const over = await page.evaluate(popupState);
    if (over.host !== "agent-card") failures.push(`${where}: the pop-up is drawn in "${over.host}", not in the open ID card`);
    if (over.box !== before.box) failures.push(`${where}: the pop-up moved (${before.box} → ${over.box})`);
    let tabs = 0;
    while (tabs < MAX_TABS && !(await page.evaluate(popupState)).inPopup) { await page.keyboard.press("Tab"); tabs += 1; }
    if (tabs >= MAX_TABS) failures.push(`${where}: ${MAX_TABS} Tabs from the ID card never reached the pop-up`);
    // Tab from the pop-up's last control wraps inside the card, never out of it.
    await page.evaluate(() => [...document.querySelectorAll(".live-bout button")].filter((button) => button.offsetParent).at(-1)?.focus());
    await page.keyboard.press("Tab");
    const wrapped = await page.evaluate(() => Boolean(document.activeElement?.closest("#agent-card")));
    if (!wrapped) failures.push(`${where}: Tab from the pop-up's last control left the ID card`);
    await page.evaluate(() => document.querySelector(".live-bout button")?.focus());
    await page.keyboard.press("Escape");
    const escaped = await page.evaluate(popupState);
    if (!escaped.small || escaped.modal !== "agent-card") failures.push(`${where}: Escape in the pop-up left ${JSON.stringify(escaped)}`);
    await page.locator(".live-chip").click({ timeout: 5_000 });
    const takeOver = page.locator(".live-bout").getByRole("button", { name: /take over/i });
    if (!await takeOver.evaluate((button) => { button.focus(); return document.activeElement === button; })) failures.push(`${where}: Take over cannot take focus`);
    await takeOver.click({ timeout: 5_000 });
    await page.waitForFunction(() => location.hash.startsWith("#play"), null, { timeout: 10_000 });
  } catch (error) {
    failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
}

export async function checkLiveBoutOverModal(browser, base, failures) {
  for (const [width, height] of LIVE_SIZES) for (const theme of ["light", "dark"]) await checkOne(browser, base, width, height, theme, failures);
  return LIVE_SIZES.length * 2;
}
