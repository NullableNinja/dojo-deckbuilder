// The watched Auto path keeps screen-reader and keyboard players with the bout (A11Y-D26), run by
// scripts/check/shell-check.mjs. On a 390 phone under reduced motion, a Story chapter on Auto with Ringside watched at
// 4×. The reel speaks a few lines per bout, never every hit: no more than its rounds plus three (a line per round but
// the last, the winner, what it paid, the payoff, the next fight). Left alone, or after a tap on its own speed and
// Skip, it closes by itself within 2 seconds of saying when the next fight starts. From the first reel's heading to
// the next reel's, through the sheets a keyboard player answers between them, focus is never left on <body> or on a
// node a closed sheet took with it.
import { loadCatalog, loadPackage } from "../lib/story-package-fs.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, simBout } from "../../engine/story/sim.mjs";
import { SAGA_KEY, carryFor, emptySaga } from "../../engine/story/saga.mjs";
import { saveEntries, veteranSave } from "../measure/perf-audit.mjs";
import { SEEDED_RANDOM } from "../probes/shots.mjs";

const STORY = { packageId: "act-one-invoices", arcId: "arc-006", chapterId: "ch-006-1" };
export const PREFS = { key: "paper-fu:paper-fu-story-play-v1", value: JSON.stringify({ autoRoll: true, autoSteer: true, autoFight: true, fightView: "watch", fast: false, speeds: { fight: 4, elite: 4, boss: 4, carbon: 4 }, version: 2 }) };
const BODY_GRACE_MS = 150;
// The notice is written 300ms after the stamp and the reel closes 1400ms after it: a held-open reel misses this.
const CLOSES_WITHIN_MS = 2000;

/** A Story save stopped just before the chapter's second fight, so the check watches one bout chain into the next. */
export function storySave() {
  const env = { pkg: indexPackage(loadPackage(STORY.packageId)), catalog: loadCatalog() };
  const saga = emptySaga(env.pkg);
  const carry = { ...carryFor(env.pkg, saga, STORY.arcId, undefined, STORY.chapterId), outcomeScenes: true };
  for (let seed = 1; seed < 200; seed += 1) {
    let state = createChapterRun(env, { arcId: STORY.arcId, chapterId: STORY.chapterId, seed, carry });
    const actions = [], fights = [];
    while (state.status === "active" && actions.length < 2000) {
      const bout = state.queue[0]?.kind === "bout" ? state.queue[0] : null;
      if (bout && (bout.boutKind === "fight" || bout.boutKind === "carbon")) fights.push(actions.length);
      const action = bout ? simBout(env, state) : autoAction(env, state);
      actions.push(action);
      state = step(env, state, action).state;
    }
    if (state.status === "won" && fights.length >= 3) return { key: SAGA_KEY, value: JSON.stringify({ ...saga, run: { arcId: STORY.arcId, chapterId: STORY.chapterId, seed, actions: actions.slice(0, fights[1]), carry, bout: null } }) };
  }
  throw new Error("no seed wins the chapter with three fights");
}

/** Before the app runs: every non-empty thing a live reel region says while the reel is open, and how long focus sat on <body>. */
function watchReel(graceMs) {
  window.__reels = [];
  window.__dropped = [];
  const last = new WeakMap();
  const reel = () => document.querySelector("dialog.bout-reel[open]");
  new MutationObserver(() => {
    const open = reel();
    const current = window.__reels.at(-1);
    if (!open) { if (current && !current.closedAt) current.closedAt = performance.now(); return; }
    if (open !== current?.node) window.__reels.push({ node: open, said: [], rounds: 0, noticeAt: 0, closedAt: 0 });
    const reelNow = window.__reels.at(-1);
    if (!reelNow.noticeAt && open.querySelector(".bout-reel__stay [aria-live]")?.textContent) reelNow.noticeAt = performance.now();
    reelNow.rounds = Math.max(reelNow.rounds, Number(open.querySelector(".bout-reel__round")?.textContent.replace(/\D/g, "") || 0));
    for (const region of open.querySelectorAll("[aria-live]:not([aria-live='off'])")) {
      const text = region.textContent.trim();
      if (text && last.get(region) !== text) reelNow.said.push(text);
      last.set(region, text);
    }
  }).observe(document, { subtree: true, childList: true, characterData: true });
  let since = 0;
  setInterval(() => {
    const active = document.activeElement, lost = !active || active === document.body || !active.isConnected;
    if (!lost) { since = 0; return; }
    since ||= performance.now();
    if (performance.now() - since > graceMs && !window.__dropped.includes(since)) window.__dropped.push(since);
  }, 30);
}

/** A touch player taps the reel's own speed and Skip: neither holds it (the lead's rule, Dec 22). The reel must close
 *  by itself soon after its notice, or else show a way on in view. */
async function tapThenWait(page, where, failures) {
  const reel = page.locator("dialog.bout-reel[open]");
  await reel.locator("[role=radio]", { hasText: "2×" }).tap().catch(() => undefined);
  await reel.locator(".bout-reel__skip").tap().catch(() => undefined);
  await page.waitForFunction(() => window.__reels[1]?.closedAt || document.querySelector(".bout-reel__paused")?.textContent, null, { timeout: 15000 }).catch(() => undefined);
  const after = await page.evaluate(() => ({ waited: window.__reels[1].closedAt - window.__reels[1].noticeAt, paused: (() => { const line = document.querySelector(".bout-reel__paused"); const box = line?.getBoundingClientRect(); return Boolean(line?.textContent && box && box.top >= 0 && box.bottom <= innerHeight); })() }));
  if (after.paused) return;
  if (!(after.waited > 0 && after.waited <= CLOSES_WITHIN_MS)) failures.push(`${where}: after a tap on 2× and Skip, the reel closed ${Math.round(after.waited)}ms after its notice, with no way on in view`);
}

/** A keyboard player answers whatever sheet Auto stops on: Enter on the focused choice, then on the sheet's main button. */
async function answerSheet(page) {
  const focused = await page.evaluate(() => Boolean(document.activeElement?.closest("dialog[open]:not(.bout-reel)")));
  if (!focused) return;
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const take = page.locator("dialog[open]:not(.bout-reel) .saga-primary:visible").first();
  if (await take.count()) { await take.focus(); await page.keyboard.press("Enter"); }
  await page.waitForTimeout(300);
}

export async function checkReelWatch(browser, base, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
  const where = "390x844 Story Auto, Ringside at 4×";
  try {
    const entries = [...saveEntries(veteranSave()), storySave(), PREFS, { key: "paper-fu:paper-fu-reprints-seen-v1", value: JSON.stringify({ seen: true }) }];
    await context.addInitScript(SEEDED_RANDOM, 20261218);
    await context.addInitScript((list) => { if (sessionStorage.getItem("reel-watch")) return; sessionStorage.setItem("reel-watch", "1"); for (const { key, value } of list) localStorage.setItem(key, value); }, entries);
    await context.addInitScript(watchReel, BODY_GRACE_MS);
    const page = await context.newPage();
    page.on("pageerror", (error) => failures.push(`${where}: page error ${error.message}`));
    await page.goto(`${base}#campaigns/story/board`);
    await page.waitForSelector("dialog.bout-reel[open]", { timeout: 30000 });
    // The player has used the page: focus landing leaves a page nobody has touched alone, by design, so its first Tab
    // still reaches the site header (app/ui/focus-landing.ts). Since #496 Auto takes the sheets this check used to
    // answer by key, so nothing else on this path presses a key.
    await page.keyboard.press("Shift");
    // Count from the first reel's open: what came before is the board loading, not the watched path.
    await page.evaluate(() => { window.__dropped = []; });
    const deadline = Date.now() + 90000;
    let reels = 0;
    while (Date.now() < deadline && reels < 2) {
      reels = await page.evaluate(() => window.__reels.length);
      if (!(await page.locator("dialog.bout-reel[open]").count())) await answerSheet(page);
      await page.waitForTimeout(150);
    }
    if (reels < 2) throw new Error("the second reel never opened");
    await page.waitForTimeout(400);
    const seen = await page.evaluate(() => ({ first: { said: window.__reels[0].said, rounds: window.__reels[0].rounds, waited: window.__reels[0].closedAt - window.__reels[0].noticeAt }, heading: document.activeElement?.matches("dialog.bout-reel h2"), dropped: window.__dropped.length }));
    await tapThenWait(page, where, failures);
    if (!(seen.first.waited > 0 && seen.first.waited <= CLOSES_WITHIN_MS)) failures.push(`${where}: left alone, the reel closed ${Math.round(seen.first.waited)}ms after its next-fight notice (expected within ${CLOSES_WITHIN_MS}ms)`);
    if (seen.first.said.length > seen.first.rounds + 3) failures.push(`${where}: the reel spoke ${seen.first.said.length} times over ${seen.first.rounds} rounds (${seen.first.said.join(" | ")})`);
    if (!seen.first.said.some((line) => /wins|is over/.test(line))) failures.push(`${where}: the reel never said who won (${seen.first.said.join(" | ")})`);
    if (seen.dropped) failures.push(`${where}: focus was left on <body> ${seen.dropped} times between one reel and the next`);
    if (!seen.heading) failures.push(`${where}: the next reel did not open on its heading`);
  } catch (error) {
    failures.push(`${where}: ${String(error.message ?? error).split("\n")[0]}`);
  } finally {
    await context.close();
  }
  return 1;
}
