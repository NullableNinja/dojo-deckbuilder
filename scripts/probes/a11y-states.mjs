// The screens no address opens, for the accessibility probe (scripts/probes/a11y-axe.mjs): a player reaches them only
// by playing. Each starts from a save made here with the engine's own seeded players, so the page opens straight onto
// it: a Story case's receipt, won and lost, the arc-complete screen after a won arc, a finished match's result and the
// pack ceremony's summary. A route-only probe missed a light-mode regression on the Story receipt (#236, fixed in #257).
import { loadCatalog, loadPackage } from "../lib/story-package-fs.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, simBout } from "../../engine/story/sim.mjs";
import { SAGA_KEY, carryFor, emptySaga } from "../../engine/story/saga.mjs";
import { newMatSession } from "../../app/mat/mat-session.ts";
import { handToAuto, skipToResult } from "../../app/mat/auto-battle-controls.ts";
import gameDefinition from "../../app/data/game-definition.json" with { type: "json" };

/** Where #play takes a queued launch from (app/play/launch-queue.ts). */
const LAUNCH_KEY = "paper-fu:paper-fu-launch-v1";
/** A one-chapter arc: winning its chapter completes the arc, so its receipt leads to the arc-complete screen. */
const ONE_CHAPTER_ARC = { packageId: "act-one-invoices", arcId: "arc-006", chapterId: "ch-006-1" };
const MAX_SEED = 200;
const MAX_ACTIONS = 2000;

/** A Story save whose run replays to a chapter that ended `outcome` ("won" or "lost"), not yet filed: the Story page
 *  files it when it opens and shows the case's receipt. */
function storySaveEndingIn(outcome) {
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
    if (state.status === outcome) return { [SAGA_KEY]: JSON.stringify({ ...saga, run: { arcId, chapterId, seed, actions, carry, bout: null } }) };
  }
  throw new Error(`no seed under ${MAX_SEED} ends ${chapterId} ${outcome}`);
}

/** A Quick Duel the engine's bot played to a win for the player's seat, queued to open on its result. */
function finishedMatchLaunch() {
  for (let seed = 11; seed < MAX_SEED; seed += 1) {
    const start = { mode: "quick-duel", fighterId: "DDB-CHR-CORE-014", opponentId: "DDB-CHR-CORE-031", seed, table: {}, difficulty: "certified" };
    const session = newMatSession(start, { rulesVersion: gameDefinition.rulesRevision, table: {}, difficulty: "certified", player: "" });
    handToAuto(session, 0, "balanced");
    skipToResult(session);
    // Handed back once over, so the result reads as the player's own match.
    session.setController(0, { kind: "person" });
    if (session.over && session.game.winner === 0) return { [LAUNCH_KEY]: JSON.stringify({ ...start, restore: session.save() }) };
  }
  throw new Error(`no seed under ${MAX_SEED} wins the probe's Quick Duel`);
}

const button = (page, name) => page.getByRole("button", { name }).filter({ visible: true }).first();

/** The receipt's "Arc complete" opens the arc's celebration. */
async function openArcComplete(page) {
  await button(page, "Arc complete").click({ timeout: 10_000 });
  await button(page, "Back to the Saga").waitFor({ timeout: 15_000 });
}

/** Opens a pack at the Pack Counter and reveals it, stopping on the summary. */
async function openPackToSummary(page) {
  await button(page, /^Open for 1 ticket/).click({ timeout: 10_000 });
  await button(page, "Tear it open").click({ timeout: 10_000 });
  await button(page, "Reveal all").click({ timeout: 10_000 });
  await button(page, "Done").waitFor({ timeout: 15_000 });
}

/**
 * Each state: where it opens, what shows once it is ready, the storage it starts from (made when the state is audited;
 * `local` beside the career, `session` for a queued launch) and what to do on the page to reach it.
 */
export const PLAYED_STATES = [
  { key: "story-receipt", hash: "#campaigns/story/board", ready: ".saga-screen.is-receipt", local: () => storySaveEndingIn("won") },
  { key: "story-receipt-lost", hash: "#campaigns/story/board", ready: ".saga-screen.is-receipt", local: () => storySaveEndingIn("lost") },
  { key: "story-arc-complete", hash: "#campaigns/story/board", ready: ".saga-screen.is-receipt", local: () => storySaveEndingIn("won"), act: openArcComplete },
  { key: "match-result", hash: "#play", ready: ".mr", session: finishedMatchLaunch },
  { key: "pack-summary", hash: "#collection/packs", ready: ".pack-counter-open", act: openPackToSummary },
];
