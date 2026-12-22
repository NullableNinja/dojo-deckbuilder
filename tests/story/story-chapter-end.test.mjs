// The chapter's last bout, watched on the board, ends the run while the chapter screen stays on screen; that render
// must call the same hooks as the one before it, or React stops with error #300 and blanks the whole app (mobile audit
// story-1, a blocker: the receipt used to return before the auto-play effect).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hooksOf } from "../helpers/tsx-hooks.mjs";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, simBout } from "../../engine/story/sim.mjs";

const { SagaChapterPlay } = await import("../../app/story/story-play.tsx");
const ENV = demoEnv();
/** Two seeded runs of the demo package whose last action is the final bout's result: one won, one lost. */
const RUNS = [{ arcId: "arc-bento", chapterId: "bento-1", seed: 1, ends: "won" }, { arcId: "arc-006", chapterId: "ch-006-1", seed: 15, ends: "lost" }];

/** The chapter played to its end, with its last action (the final bout's result) kept apart. */
function playedToTheEnd(run) {
  let state = createChapterRun(ENV, run);
  const actions = [];
  for (let guard = 0; guard < 1500 && state.status === "active"; guard += 1) {
    const action = state.queue[0]?.kind === "bout" ? simBout(ENV, state) : autoAction(ENV, state);
    actions.push(action);
    state = step(ENV, state, action).state;
  }
  return { before: actions.slice(0, -1), last: actions.at(-1), status: state.status };
}

const render = ({ arcId, chapterId, seed }, actions) => hooksOf("SagaChapterPlay", () =>
  SagaChapterPlay({ env: ENV, arcId, chapterId, seed, actions, still: true, onBout: () => {}, onExit: () => {} }));
/** Every element a render returned, flattened, for finding the receipt or the board. */
const flatten = (node) => (node && typeof node === "object" ? [node, ...[node.props?.children].flat().flatMap(flatten)] : []);

for (const run of RUNS) {
  test(`a chapter ${run.ends} on a Watched final bout renders its receipt with the same hooks as the board before it`, () => {
    const { before, last, status } = playedToTheEnd(run);
    assert.equal(last.type, "boutResult", "this run ends on its final bout");
    assert.equal(status, run.ends);
    const board = render(run, before);
    const receipt = render(run, [...before, { ...last, how: "watched" }]);
    assert.ok(!flatten(board.result).some((node) => node.type?.name === "SagaReceipt"), "before the result, the board is up");
    assert.ok(flatten(receipt.result).some((node) => node.type?.name === "SagaReceipt"), "after it, the receipt is");
    assert.ok(board.hooks.length > 0);
    assert.deepEqual(receipt.hooks, board.hooks);
  });
}

// #433 review: a watched loss that ends the run mounts its receipt behind the open reel, where the heading can't take
// focus; after "See the report" focus was left on the page body. The receipt now waits until nothing covers it.
test("a run-ending watched loss keeps its receipt covered while Ringside is open, then hands it focus", () => {
  const run = RUNS.find((candidate) => candidate.ends === "lost");
  const { before, last } = playedToTheEnd(run);
  const ended = [...before, { ...last, how: "watched" }];
  const receiptOf = (popUpHold) => flatten(hooksOf("SagaChapterPlay", () => SagaChapterPlay({ env: ENV, ...run, actions: ended, still: true, onBout: () => {}, onExit: () => {}, popUpHold })).result)
    .find((node) => node.type?.name === "SagaReceipt");
  assert.equal(receiptOf("ringside").props.covered, true, "behind the reel, the receipt waits");
  assert.equal(receiptOf(null).props.covered, false, "once the reel closes, it takes the page");
  const source = readFileSync(new URL("../../app/story/story-receipt.tsx", import.meta.url), "utf8");
  assert.match(source, /useEffect\(\(\) => \{\s*if \(covered\) return;\s*scrollPageTo\(0\);\s*headingRef\.current\?\.focus\(\{ preventScroll: true \}\);\s*\}, \[covered\]\);/,
    "the heading takes focus when the cover lifts, not only on mount");
});
