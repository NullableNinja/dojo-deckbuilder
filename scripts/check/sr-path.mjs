// What a screen reader hears on the Story Auto path (A11Y-D27), run by scripts/check/shell-check.mjs. The Story Auto
// fixture (story-auto-fixture.mjs) plays two chained bouts at 4× on a 390 phone under reduced motion, with a keyboard
// player answering the sheets. At each stop (a reel opens or finishes, a sheet opens, the board waits) it takes the
// focused node's accessibility snapshot (Playwright ariaSnapshot) and every live-region write since the last stop.
// Since #496 Auto takes the perk and card sheets itself, so this path seldom opens them; their rules (first focus on a
// choice, a perk's short name) are pinned by tests/story/sr-path.test.mjs and still checked here when a sheet opens.
// It fails when:
//   - focus is on <body> at a stop;
//   - a card pick opens on Inspect, not a choice;
//   - a perk radio's name runs past twelve words;
//   - the Autopilot status re-announces more than who is in control;
//   - a closed sheet's status is in the page (the away lane's "Before you go");
//   - a bout's lines are not unique or not in order: the winner, then what it paid, then the next-fight notice, last.
import { answerSheet, openStoryAuto, touchPage } from "./story-auto-fixture.mjs";

const MAX_NAME_WORDS = 12;
const MAX_STATUS_WORDS = 5;

/** Before the app runs: every non-empty live-region write, with where it sits and whether a modal hides it. */
function recordLive() {
  window.__said = [];
  const last = new WeakMap();
  const LIVE = "[aria-live]:not([aria-live='off']),[role=status],[role=alert],[role=log]";
  new MutationObserver(() => {
    for (const region of document.querySelectorAll(LIVE)) {
      if (region.parentElement?.closest(LIVE)) continue;
      const text = region.textContent.replace(/\s+/g, " ").trim();
      if (last.get(region) === text) continue;
      last.set(region, text);
      if (!text) continue;
      const modal = document.querySelector("dialog:modal");
      window.__said.push({
        text,
        muted: Boolean(region.closest("[inert],[aria-hidden='true']")) || Boolean(modal && !modal.contains(region)),
        reel: region.closest("dialog.bout-reel")?.querySelector("h2")?.textContent.trim() ?? null,
        status: Boolean(region.closest(".saga-autopilot-cue")),
        away: Boolean(region.closest(".away-sheet")),
      });
    }
  }).observe(document, { subtree: true, childList: true, characterData: true });
}

/** The stop the path is at: the reel and whether it finished, the open sheet, the Autopilot status. */
const stopOf = (page) => page.evaluate(() => {
  const reel = document.querySelector("dialog.bout-reel[open]");
  return JSON.stringify({
    reel: reel?.querySelector("h2")?.textContent.trim() ?? null,
    finished: Boolean(reel?.querySelector(".bout-reel__finish")),
    sheet: [...document.querySelectorAll("dialog[open]:not(.bout-reel)")].map((dialog) => dialog.getAttribute("aria-label") ?? dialog.querySelector("h2,h1")?.textContent.trim()).join("|"),
    status: document.querySelector(".saga-autopilot-cue")?.textContent.trim() ?? "",
  });
});

/** The focused node as a screen reader names it: its snapshot's first line ("- radio "Spare Gi: …" [checked]"). */
async function focusName(page) {
  const lost = await page.evaluate(() => !document.activeElement || document.activeElement === document.body);
  if (lost) return null;
  // Focus can move between the check and the snapshot: say so, rather than fail the whole path.
  return (await page.locator(":focus").ariaSnapshot().catch((error) => `(focus moved: ${error.message.split("\n")[0]})`)).split("\n")[0];
}

/** Checks one stop's focus. */
function checkStop(stop, where, failures) {
  const at = `${where}, ${stop.sheet ? `sheet "${stop.sheet}"` : stop.reel ? `reel "${stop.reel}"${stop.finished ? " finished" : ""}` : "board"}`;
  if (stop.focus === null) { failures.push(`${at}: focus is on <body>`); return; }
  if (/Pick a card/i.test(stop.sheet) && /"Inspect /.test(stop.focus)) failures.push(`${at}: opens on ${stop.focus}, not a choice`);
  const radio = stop.focus.match(/^- radio "([^"]*)"/);
  if (radio && radio[1].split(/\s+/).length > MAX_NAME_WORDS) failures.push(`${at}: the radio's name runs ${radio[1].split(/\s+/).length} words (${radio[1]})`);
}

/** Checks every live write: the status says who is in control only, no closed sheet speaks, and each bout's lines. */
function checkSaid(said, where, failures) {
  for (const line of said.filter((entry) => entry.status && !entry.muted)) {
    if (line.text.split(/\s+/).length > MAX_STATUS_WORDS) failures.push(`${where}: the Autopilot status re-announced "${line.text}"`);
  }
  for (const line of said.filter((entry) => entry.away)) failures.push(`${where}: the away lane's closed sheet is in the page ("${line.text}")`);
  const reels = new Set(said.filter((entry) => entry.reel).map((entry) => entry.reel));
  // A run that said no reel's lines would skip the order and repeat checks below and pass on nothing.
  if (!reels.size) failures.push(`${where}: no bout's reel said anything, so its order was not checked`);
  for (const reel of reels) {
    const lines = said.filter((entry) => entry.reel === reel && !entry.muted).map((entry) => entry.text);
    const won = lines.findIndex((text) => /wins|is over/.test(text));
    const paid = lines.findIndex((text) => /Merit filed/.test(text));
    const notice = lines.findIndex((text) => /^Next fight in/.test(text));
    if (new Set(lines).size !== lines.length) failures.push(`${where}, ${reel}: a line was said twice (${lines.join(" | ")})`);
    if (!(won >= 0 && won < paid && paid < notice && notice === lines.length - 1)) failures.push(`${where}, ${reel}: out of order (${lines.join(" | ")})`);
  }
}

export async function checkSrPath(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  const where = "390x844 Story Auto at 4×, screen reader";
  let stops = 0;
  try {
    await openStoryAuto(context, 4);
    await context.addInitScript(recordLive);
    const page = await context.newPage();
    page.on("pageerror", (error) => failures.push(`${where}: page error ${error.message}`));
    await page.goto(`${base}#campaigns/story/board`);
    await page.waitForSelector("dialog.bout-reel[open]", { timeout: 30000 });
    await touchPage(page);
    const deadline = Date.now() + 90000;
    let previous = "", reelsClosed = 0, inReel = true;
    while (Date.now() < deadline && reelsClosed < 2) {
      const now = await stopOf(page);
      if (now !== previous) {
        await page.waitForTimeout(350);
        const stop = { ...JSON.parse(now), focus: await focusName(page) };
        checkStop(stop, where, failures);
        stops += 1;
        if (inReel && !stop.reel) reelsClosed += 1;
        inReel = Boolean(stop.reel);
        previous = now;
      }
      if (!(await page.locator("dialog.bout-reel[open]").count())) await answerSheet(page);
      await page.waitForTimeout(100);
    }
    if (reelsClosed < 2) throw new Error(`the path stopped after ${stops} stops`);
    checkSaid(await page.evaluate(() => window.__said), where, failures);
  } catch (error) {
    failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
  return stops;
}
