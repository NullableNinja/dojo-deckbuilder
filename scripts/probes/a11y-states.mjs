// The screens no address opens, for the accessibility probe (scripts/probes/a11y-axe.mjs): a player reaches them only
// by playing. Each starts from a save made here with the engine's own seeded players, so the page opens straight onto
// it: a Story chapter mid-board, a case's receipt (won and lost), the arc-complete screen after a won arc, a Corporate
// Ladder run's report (passed and out), a finished match's result, today's Daily Bout result, the Quarterly Review's
// coaching call, the pack ceremony's summary and a watched bout's reel playing in Story Mode. A route-only probe missed
// a light-mode regression on the Story receipt (#236, fixed in #257), and the reel's status strip lost its list
// semantics with CI green (#624).
import { loadCatalog, loadPackage } from "../lib/story-package-fs.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, simBout } from "../../engine/story/sim.mjs";
import { SAGA_KEY, carryFor, emptySaga } from "../../engine/story/saga.mjs";
import { newRun, opponentFor } from "../../engine/ladder/run.mjs";
import { applyStep, decide, defaultOrders } from "../../engine/ladder/orders.mjs";
import { newMatSession } from "../../app/mat/mat-session.ts";
import { handToAuto, skipToResult } from "../../app/mat/auto-battle-controls.ts";
import { challengeStart, challengeTable, dailyChallenge } from "../../app/today/daily-challenge.ts";
import { DAILY_DIFFICULTY } from "../../app/today/daily-bout.ts";
import { autoStyles } from "../../app/mat/auto-styles.ts";
import packs from "../../content/packs.json" with { type: "json" };
import { keepingDayState, localDayNumber } from "../../app/today/local-day.ts";
import gameDefinition from "../../app/data/game-definition.json" with { type: "json" };
import { storyAutoStorage } from "../check/story-auto-fixture.mjs";

/** Where #play takes a queued launch from (app/play/launch-queue.ts). */
const LAUNCH_KEY = "paper-fu:paper-fu-launch-v1";
/** Where the Corporate Ladder keeps its run (app/ladder/ladder-status.ts FIELD_TEST_KEY). */
const LADDER_KEY = "paper-fu:paper-fu-field-test-v1";
/** The share of a played chapter's actions a mid-board save keeps. */
const MID_BOARD_SHARE = 0.5;
/** A one-chapter arc: winning its chapter completes the arc, so its receipt leads to the arc-complete screen. */
const ONE_CHAPTER_ARC = { packageId: "act-one-invoices", arcId: "arc-006", chapterId: "ch-006-1" };
const MAX_SEED = 200;
const MAX_ACTIONS = 2000;

/** A Story save whose run replays to a chapter that ended `outcome` ("won" or "lost"), not yet filed: the Story page
 *  files it when it opens and shows the case's receipt. `share` below 1 keeps only that part of the run: the chapter is
 *  still on the board. */
function storySaveEndingIn(outcome, share = 1) {
  const { packageId, arcId, chapterId } = ONE_CHAPTER_ARC;
  const env = { pkg: indexPackage(loadPackage(packageId)), catalog: loadCatalog() };
  const saga = emptySaga(env.pkg);
  const carry = { ...carryFor(env.pkg, saga, arcId, undefined, chapterId), outcomeScenes: true };
  for (let seed = 1; seed < MAX_SEED; seed += 1) {
    let state = createChapterRun(env, { arcId, chapterId, seed, carry });
    const actions = [];
    while (state.status === "active" && actions.length < MAX_ACTIONS) {
      const action = state.queue[0]?.kind === "bout" ? simBout(env, state) : autoAction(env, state);
      actions.push(action);
      state = step(env, state, action).state;
    }
    if (state.status !== outcome) continue;
    const kept = actions.slice(0, Math.ceil(actions.length * share));
    return { [SAGA_KEY]: JSON.stringify({ ...saga, run: { arcId, chapterId, seed, actions: kept, carry, bout: null } }) };
  }
  throw new Error(`no seed under ${MAX_SEED} ends ${chapterId} ${outcome}`);
}

/** A Quick Duel the engine's bot played to a win for the player's seat, queued to open on its result. */
function finishedMatchLaunch() {
  for (let seed = 11; seed < MAX_SEED; seed += 1) {
    const launch = finishedLaunch({ mode: "quick-duel", fighterId: "DDB-CHR-CORE-014", opponentId: "DDB-CHR-CORE-031", seed, table: {}, difficulty: "certified" });
    if (launch) return launch;
  }
  throw new Error(`no seed under ${MAX_SEED} wins the probe's Quick Duel`);
}

/** The fewest completed rounds a bout must reach to be paid (content/packs.json): a shorter one files no payroll. */
const PAID_ROUNDS = packs.earnRules.eligibility.minimumCompletedRounds;

/** How many days on from today the probe looks for a Daily Bout that runs to a paid end (about 1 day in 7 has none). */
const PAID_DAILY_WITHIN = 30;
const DAY_MS = 86_400_000;
/** Noon on a day count, on this machine's clock: the day's Daily is current all that day. */
const noonOf = (day) => { const date = new Date(day * DAY_MS); return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12).getTime(); };

/**
 * Runs `build` with this process's clock reading `time`, as the launch guard keeps a Daily only on its own day. The
 * game's day state (app/today/local-day.ts) is put back after, so the pinned day never becomes this process's today.
 */
function atTime(time, build) {
  const RealDate = globalThis.Date;
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [time])); }
    static now() { return time; }
  };
  try { return keepingDayState(build); } finally { globalThis.Date = RealDate; }
}

/**
 * The first day from `from` on whose Daily Bout runs to a paid end, played and queued to open on its result, with the
 * clock (noon that day) a page must read for the bout to be that day's official one. Forward only: the game's clock
 * never goes back before the latest day already filed.
 */
export function paidDailyFrom(from) {
  for (let day = from; day < from + PAID_DAILY_WITHIN; day += 1) {
    const clock = noonOf(day);
    const session = atTime(clock, () => dailyResultLaunch(day));
    if (session) return { day, clock, session };
  }
  throw new Error(`no Daily Bout from day ${from} runs to the paid minimum of ${PAID_ROUNDS} rounds within ${PAID_DAILY_WITHIN} days`);
}
let paidDaily = null;
/** The Daily Bout result the probe opens: the first paid one from today, built once per run. */
const dailyResult = () => (paidDaily ??= paidDailyFrom(localDayNumber()));

/**
 * A day's Daily Bout played to a paid end: on the first Auto style (content/auto-styles.json order) whose bout runs to
 * the paid minimum of rounds; null when none does. The check reads the result's pay terms, and some days' bout ends
 * sooner (Dec 23 on the default style, in round 2; Dec 25 on every style) with no payroll to read.
 */
export function dailyResultLaunch(day) {
  const bout = dailyChallenge(day);
  const start = { mode: "quick-duel", fighterId: bout.fighterId, opponentId: bout.opponentId, seed: bout.seed, table: challengeTable(bout), position: challengeStart(bout), difficulty: DAILY_DIFFICULTY, event: { kind: "daily", day: bout.day, from: "#today/daily" } };
  for (const style of autoStyles()) {
    const launch = finishedLaunch(start, { wonOnly: false, style: style.id, minRounds: PAID_ROUNDS });
    if (launch) return launch;
  }
  return null;
}

/** `start` played to its end by the engine's bot (Auto `style`) for the player's seat, as a queued launch that opens on
 *  the result; null when it does not finish, ends before `minRounds`, or (with `wonOnly`) when the player's seat lost. */
function finishedLaunch(start, { wonOnly = true, style = "balanced", minRounds = 0 } = {}) {
  const session = newMatSession(start, { rulesVersion: gameDefinition.rulesRevision, table: {}, difficulty: start.difficulty, player: "" });
  handToAuto(session, 0, style);
  skipToResult(session);
  // Handed back once over, so the result reads as the player's own match.
  session.setController(0, { kind: "person" });
  if (!session.over || session.game.round < minRounds || (wonOnly && session.game.winner !== 0)) return null;
  return { [LAUNCH_KEY]: JSON.stringify({ ...start, restore: session.save() }) };
}

/** A Corporate Ladder run played on the default standing orders to its end: every bout won, or the first one lost
 *  until no Spare Uniform is left. Stops that ask are acknowledged, as a person pressing Auto-continue would. */
function ladderSaveEndingIn(outcome) {
  const orders = defaultOrders();
  let run = newRun("DDB-CHR-CORE-014", 7, "2026-12-14T15:00:00Z");
  let ack = null;
  for (let steps = 0; run.status === "active" && steps < MAX_ACTIONS; steps += 1) {
    const step = decide(run, orders, { handFloor: Infinity, ack });
    const bout = { won: outcome === "won", hpAfter: outcome === "won" ? run.hp : 0, opponentId: opponentFor(run) };
    const next = step.kind === "stop" ? run : applyStep(run, step, step.kind === "fight" ? bout : undefined);
    if (next === run && ack === run.stop) throw new Error(`the probe's Ladder run stalls at stop ${run.stop} (${step.reason ?? step.kind})`);
    ack = next === run ? run.stop : null;
    run = next;
  }
  if (run.status !== outcome) throw new Error(`the probe's Ladder run ended ${run.status}, not ${outcome}`);
  return { [LADDER_KEY]: JSON.stringify({ run, best: null }) };
}

const button = (page, name) => page.getByRole("button", { name }).filter({ visible: true }).first();

/** The receipt's "See the arc" opens the arc's celebration. */
async function openArcComplete(page) {
  await button(page, "See the arc").click({ timeout: 10_000 });
  await button(page, "Back to the Saga").waitFor({ timeout: 15_000 });
}

/** Starts this week's Quarterly Review and waits for its first coaching call (keep the plan, change it, or take over). */
async function openCoachingCall(page) {
  await button(page, /^(Start the review|Resume your review)/).click({ timeout: 10_000 });
  await page.locator(".qr-call").waitFor({ timeout: 60_000 });
}

/** Opens a pack at the Pack Counter and reveals it, stopping on the summary. */
async function openPackToSummary(page) {
  await button(page, /^Open for 1 ticket/).click({ timeout: 10_000 });
  await button(page, "Tear it open").click({ timeout: 10_000 });
  await button(page, "Reveal all").click({ timeout: 10_000 });
  await button(page, "Done").waitFor({ timeout: 15_000 });
}

/** Story's Auto-continue plays the next fight in Ringside (watched at 1x, so it stays up); waits for its status strip. */
async function watchReel(page) {
  await page.locator("dialog.bout-reel[open] .reel-status").waitFor({ state: "visible", timeout: 60_000 });
}

/**
 * Each state: where it opens, what shows once it is ready, the storage it starts from (made when the state is audited;
 * `local` beside the career, `session` for a queued launch) and what to do on the page to reach it.
 */
export const PLAYED_STATES = [
  { key: "story-board", hash: "#campaigns/story/board", ready: ".saga-screen:not(.is-receipt)", local: () => storySaveEndingIn("won", MID_BOARD_SHARE) },
  { key: "story-receipt", hash: "#campaigns/story/board", ready: ".saga-screen.is-receipt", local: () => storySaveEndingIn("won") },
  { key: "story-receipt-lost", hash: "#campaigns/story/board", ready: ".saga-screen.is-receipt", local: () => storySaveEndingIn("lost") },
  { key: "story-arc-complete", hash: "#campaigns/story/board", ready: ".saga-screen.is-receipt", local: () => storySaveEndingIn("won"), act: openArcComplete },
  { key: "ladder-run-passed", hash: "#ladder", ready: ".field-end.is-won", local: () => ladderSaveEndingIn("won") },
  { key: "ladder-run-out", hash: "#ladder", ready: ".field-end.is-lost", local: () => ladderSaveEndingIn("lost") },
  { key: "match-result", hash: "#play", ready: ".mr", session: finishedMatchLaunch },
  { key: "daily-result", hash: "#play", ready: ".mr", session: () => dailyResult().session, clock: () => dailyResult().clock },
  { key: "review-coaching-call", hash: "#review", ready: ".qr-start", act: openCoachingCall },
  { key: "pack-summary", hash: "#collection/packs", ready: ".pack-counter-open", act: openPackToSummary },
  { key: "story-reel", hash: "#campaigns/story/board", ready: ".saga-screen", local: () => storyAutoStorage(1), act: watchReel },
];
