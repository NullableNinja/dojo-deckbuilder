// The Saga save in the browser (app/story/story-store.ts, framework §8.3) and the M1.5 wiring around it: a run is seed + action
// log and replays to the same state after a reload; a bout sent to the mat is filed once when its result is noted; a
// finished chapter pays its Gold Stars once (credited for the Forge as "gold-star"); a stale write cannot overwrite a
// newer save; the save stays small; and the board never reads the player's collection, so a save that owns no
// fighters can play (the Story loan).
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { step } from "../../engine/story/chapter-run.mjs";
import { SAGA_KEY, forgeMaterialTotals } from "../../engine/story/saga.mjs";
import { autoAction, simBout } from "../../engine/story/sim.mjs";
import {
  boutKey, commitSaga, fileBoutResult, finishRun, forgeMaterialIn, readSaga, runState, sagaProgress, startRun, withActions, withBoutOut,
} from "../../app/story/story-store.ts";
import { decisionOf } from "../../app/story/story-view.ts";

function memoryStorage() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), data };
}

/** Plays the stored run with the sim's choices until `stop` says so or a bout waits; every step is saved. */
function playStored(env, store, stop = () => false) {
  for (let guard = 0; guard < 600; guard += 1) {
    const saga = readSaga(store);
    const state = runState(env, saga.run);
    if (state.status !== "active" || stop(state) || decisionOf(env, state).kind === "bout") return state;
    const { state: next } = step(env, state, autoAction(env, state));
    commitSaga((stored) => withActions(stored, [...stored.run.actions, autoAction(env, state)], next), store);
  }
  throw new Error("the chapter did not reach a bout or its end");
}

test("a run is saved as seed + actions and replays to the same state after a reload", () => {
  const env = demoEnv();
  const store = memoryStorage();
  commitSaga((saga) => startRun(env, saga, "arc-parry", "parry-1", 4242), store);
  const midway = playStored(env, store, (state) => state.rolls >= 3);
  const reloaded = runState(env, readSaga(store).run);
  assert.deepEqual(reloaded, midway);
  assert.equal(readSaga(store).run.snapshot.peg, midway.peg);
  assert.deepEqual(sagaProgress(readSaga(store)), { won: [], current: "parry-1" });
});

test("every write bumps the revision, so a write based on an older save cannot slip in", () => {
  const store = memoryStorage();
  const first = commitSaga((saga) => saga, store);
  const second = commitSaga((saga) => saga, store);
  assert.equal(second.revision, first.revision + 1);
  assert.equal(readSaga(store).revision, second.revision);
});

test("a bout sent to the mat is filed into the run once, from the mat's noted result", () => {
  const env = demoEnv();
  const store = memoryStorage();
  commitSaga((saga) => startRun(env, saga, "arc-parry", "parry-1", 9), store);
  const waiting = playStored(env, store);
  assert.equal(decisionOf(env, waiting).kind, "bout");
  const out = commitSaga((saga) => withBoutOut(saga, "hand"), store);
  assert.equal(out.run.bout.key, boutKey(out.run));
  assert.equal(fileBoutResult(env, out, () => null), out, "nothing is filed before the mat has a result");
  const result = simBout(env, waiting);
  const lookups = [];
  const filed = fileBoutResult(env, out, (key) => { lookups.push(key); return { won: result.won, hpAfter: result.hpAfter }; });
  assert.deepEqual(lookups, [out.run.bout.key]);
  assert.equal(filed.run.actions.length, out.run.actions.length + 1);
  assert.deepEqual(filed.run.actions.at(-1), { type: "boutResult", won: result.won, hpAfter: result.hpAfter, how: "hand" });
  assert.equal(filed.run.bout, null);
  assert.equal(fileBoutResult(env, filed, () => ({ won: true, hpAfter: 1 })), filed, "a second visit files nothing");
  assert.notEqual(decisionOf(env, runState(env, filed.run)).kind, "bout");
});

test("a finished chapter pays its Gold Stars once, credited to the protagonist for the Forge", () => {
  const env = demoEnv();
  let paid = [];
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const store = memoryStorage();
    let saga = startRun(env, readSaga(store), "arc-parry", "parry-1", seed);
    let state = runState(env, saga.run);
    for (let guard = 0; guard < 600 && state.status === "active"; guard += 1) {
      const action = decisionOf(env, state).kind === "bout" ? simBout(env, state) : autoAction(env, state);
      state = step(env, state, action).state;
      saga = withActions(saga, [...saga.run.actions, action], state);
    }
    if (state.status !== "won") continue;
    const first = finishRun(env, saga, state);
    assert.equal(first.saga.run, null);
    assert.ok(forgeMaterialIn(first.grants) > 0);
    assert.ok(first.grants.every((grant) => grant.rewards.every((reward) => reward.kind !== "forgeMaterial" || reward.id === "gold-star")));
    const again = finishRun(env, { ...first.saga, run: saga.run }, state);
    assert.equal(forgeMaterialIn(again.grants), 0, "a replay of a cleared chapter pays nothing");
    assert.deepEqual(sagaProgress(again.saga).won, ["parry-1"]);
    const totals = forgeMaterialTotals(again.saga);
    assert.equal(totals[state.protagonistId]["gold-star"], forgeMaterialIn(first.grants));
    paid = first.grants;
    break;
  }
  assert.ok(paid.length, "one of the seeds won the chapter");
});

test("the Saga save stays under 8 KB with a whole chapter's action log", () => {
  const env = demoEnv();
  let saga = startRun(env, readSaga(memoryStorage()), "arc-parry", "parry-1", 77);
  let state = runState(env, saga.run);
  for (let guard = 0; guard < 600 && state.status === "active" && decisionOf(env, state).kind !== "over"; guard += 1) {
    const action = decisionOf(env, state).kind === "bout" ? simBout(env, state) : autoAction(env, state);
    const next = step(env, state, action).state;
    if (next.status !== "active") break;
    state = next;
    saga = withActions(saga, [...saga.run.actions, action], state);
  }
  const bytes = Buffer.byteLength(JSON.stringify(saga));
  assert.ok(bytes <= 8 * 1024, `mid-chapter save ${bytes} bytes`);
  assert.equal(typeof SAGA_KEY, "string");
});

test("the Story Mode v2 screens never read the player's collection (a save with no fighters plays on a Story loan)", () => {
  const files = readdirSync("app/story").filter((name) => name.startsWith("story-") && /\.(ts|tsx)$/.test(name));
  for (const name of files) {
    const text = readFileSync(`app/story/${name}`, "utf8");
    assert.doesNotMatch(text, /from "\.\/(collection|fighter-roster|personnel)[^"]*"|ownedFighters|readCollection/, `${name} reads the collection`);
    // A bout the board played (Watch, Quick-file) files its receipt in the career (owner, Dec 12: Story always pays its
    // Merit): a write through the reward door (fileResult), never a read of what the player owns.
    for (const [, names] of text.matchAll(/import (?:type )?\{([^}]*)\} from "\.\/career[^"]*"/g)) {
      for (const imported of names.split(",").map((part) => part.trim().replace(/^type /, "")).filter(Boolean)) assert.ok(["careerStore", "CareerStore", "Payroll", "MatchReceipt"].includes(imported), `${name} imports ${imported} from the career`);
    }
    assert.doesNotMatch(text, /import [^{]*from "\.\/career/, `${name} imports the whole career`);
    for (const [call] of text.matchAll(/\b(?:store|careerStore)\.\w+\([^)]*\)(?:\.\w+)?/g)) assert.ok(/\.fileResult\(|\.get\(\)\.status$/.test(call), `${name} uses the career for more than filing a receipt: ${call}`);
    // A won chapter files its Living Dojo chapter (SM2-146): a write, never a read of what the player owns.
    for (const [, names] of text.matchAll(/import \{([^}]*)\} from "\.\/living-dojo"/g)) assert.deepEqual(names.split(",").map((part) => part.trim()).filter(Boolean), ["recordChapterWin"], `${name} reads the Living Dojo`);
  }
});

test("a Story Mode v2 bout leads back to the board", async () => {
  const { eventReturn, MATCH_EVENTS } = await import("../../app/result/match-events.ts");
  assert.equal(MATCH_EVENTS.saga.banter, "campaign");
  assert.equal(eventReturn("saga").hash, "#campaigns/story/board");
});
