// Focus at the two hand-offs of a watched Auto bout (A11Y-D29), run by scripts/check/shell-check.mjs, on a 390 phone
// under reduced motion:
//   - Take over on a watched Story reel: from the press until the mat (or its opening scene) takes focus, focus is never
//     on <body> for more than a moment; the mat's loading status holds it (app/shell/route-loading.tsx).
//   - A Ladder chain's "Finish it?" pause takes focus onto Finish it, even from the spot the chain parked it on (the
//     Auto-continue controls bar), and leaves a control the player chose alone (app/ladder/ladder-finish-it.tsx).
//   - The Quarterly Review's "Pause and save review" lands focus on its Resume button (today/quarterly-review-panel.tsx).
//   - A Job Board bout's face-off "Fight!" (no scene card follows) lands focus on what needs the player on the mat.
import { newRun } from "../../engine/ladder/run.mjs";
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { SEEDED_RANDOM } from "../probes/shots.mjs";
import { openStoryAuto, touchPage } from "./story-auto-fixture.mjs";

const BODY_GRACE_MS = 150;
// A fresh Ladder run that meets a knockout chance early at 4× (seeded): the fighter is data, chosen for the seed.
const LADDER_RUN = { fighter: "DDB-CHR-CORE-014", seed: 7, startedAt: "2026-12-22T15:00:00Z" };

const phone = (browser) => browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });

/** Longest stretch, in ms, that focus sat on <body> (or a removed node) before `arrived` (a selector) matched. */
async function longestOnBody(page, arrived, timeout) {
  return page.evaluate(async ({ arrived: selector, timeout: limit }) => {
    const done = () => Boolean(document.querySelector(selector));
    let longest = 0, since = 0;
    for (const start = performance.now(); !done() && performance.now() - start < limit;) {
      const active = document.activeElement, lost = !active || active === document.body || !active.isConnected;
      if (lost) { since ||= performance.now(); longest = Math.max(longest, performance.now() - since); } else since = 0;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return done() ? Math.round(longest) : -1;
  }, { arrived, timeout });
}

async function checkTakeOver(browser, base, failures) {
  const context = await phone(browser);
  const where = "390x844 Story Auto, Take over";
  try {
    await openStoryAuto(context, 1);
    const page = await context.newPage();
    await page.goto(`${base}#campaigns/story/board`);
    const takeOver = page.locator("dialog.bout-reel[open] .bout-reel__takeover");
    await takeOver.waitFor({ timeout: 30000 });
    await touchPage(page);
    await page.waitForTimeout(1200);
    await takeOver.tap();
    const longest = await longestOnBody(page, ".scene-reveal, .mat-shell, main h1:focus", 15000);
    if (longest < 0) failures.push(`${where}: the mat never opened`);
    else if (longest > BODY_GRACE_MS) failures.push(`${where}: focus sat on <body> for ${longest}ms while the mat loaded`);
  } catch (error) {
    failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
}

async function checkFinishIt(browser, base, failures) {
  const context = await phone(browser);
  const where = "390x844 Ladder chain, Finish it?";
  try {
    const run = newRun(LADDER_RUN.fighter, LADDER_RUN.seed, LADDER_RUN.startedAt);
    const entries = [...saveEntries(veteranSave()), { key: "paper-fu:paper-fu-field-test-v1", value: JSON.stringify({ run, best: null }) }, { key: "paper-fu:paper-fu-reprints-seen-v1", value: JSON.stringify({ seen: true }) }];
    await context.addInitScript(SEEDED_RANDOM, 20261218);
    await context.addInitScript((list) => { if (sessionStorage.getItem("finish-it")) return; sessionStorage.setItem("finish-it", "1"); for (const { key, value } of list) localStorage.setItem(key, value); }, entries);
    const page = await context.newPage();
    await page.goto(`${base}#ladder`);
    const start = page.locator(".field-chain-start");
    await start.waitFor({ timeout: 30000 });
    await start.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    const confirm = page.locator("dialog[open] button.primary").first();
    if (await confirm.count()) { await confirm.focus(); await page.keyboard.press("Enter"); }
    await page.locator(".chain-split__pane [role=radio]", { hasText: "4×" }).first().tap();
    await page.locator(".finish-it__choice").first().waitFor({ timeout: 90000 });
    await page.waitForTimeout(300);
    const focused = await page.evaluate(() => document.activeElement?.textContent.trim() ?? "");
    if (focused !== "Finish it") failures.push(`${where}: the prompt left focus on "${focused.slice(0, 40)}", not Finish it`);
  } catch (error) {
    failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
}

async function checkReviewPause(browser, base, failures) {
  const context = await phone(browser);
  const where = "390x844 Quarterly Review, Pause and save review";
  try {
    await context.addInitScript(SEEDED_RANDOM, 20261218);
    await context.addInitScript((list) => { if (sessionStorage.getItem("review-pause")) return; sessionStorage.setItem("review-pause", "1"); for (const { key, value } of list) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    await page.goto(`${base}#review`);
    const start = page.locator(".qr-start");
    await start.waitFor({ timeout: 20000 });
    await start.focus();
    await page.keyboard.press("Enter");
    const pause = page.locator("dialog.bout-reel[open] .bout-reel__close");
    await pause.waitFor({ timeout: 20000 });
    await page.waitForTimeout(1000);
    await pause.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    const focused = await page.evaluate(() => document.activeElement?.closest(".qr-start") ? "Resume" : document.activeElement === document.body ? "<body>" : document.activeElement?.tagName ?? "nothing");
    if (focused !== "Resume") failures.push(`${where}: focus is on ${focused}, not the review's Resume`);
  } catch (error) {
    failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
}

async function checkJobFaceOff(browser, base, failures) {
  const context = await phone(browser);
  const where = "390x844 Job Board, face-off Fight!";
  try {
    await context.addInitScript(SEEDED_RANDOM, 20261218);
    await context.addInitScript((list) => { if (sessionStorage.getItem("job-face-off")) return; sessionStorage.setItem("job-face-off", "1"); for (const { key, value } of list) localStorage.setItem(key, value); }, saveEntries(veteranSave()));
    const page = await context.newPage();
    await page.goto(`${base}#jobs`);
    const take = page.locator("main button", { hasText: /^Fight$/ }).first();
    await take.waitFor({ timeout: 20000 });
    await take.focus();
    await page.keyboard.press("Enter");
    const fight = page.locator("button", { hasText: /^Fight!/ }).first();
    await fight.waitFor({ timeout: 20000 });
    await fight.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(600);
    const focused = await page.evaluate(() => { const active = document.activeElement; return !active || active === document.body || !active.isConnected ? "<body>" : active.tagName; });
    if (focused === "<body>") failures.push(`${where}: focus was left on <body> after the face-off closed`);
  } catch (error) {
    failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
}

export async function checkWatchedFocus(browser, base, failures) {
  await checkTakeOver(browser, base, failures);
  await checkFinishIt(browser, base, failures);
  await checkReviewPause(browser, base, failures);
  await checkJobFaceOff(browser, base, failures);
  return 4;
}
