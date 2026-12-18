import assert from "node:assert/strict";
import test from "node:test";
import { createChapterRun, step } from "../../engine/story/chapter-run.mjs";
import { emptySaga } from "../../engine/story/saga.mjs";
import { atRunStep, boutKey, finishRun, runState, startRun, withActions, withSceneCheckpoint } from "../../app/story/story-store.ts";
import { decisionOf, receiptView, stageScene } from "../../app/story/story-view.ts";
import { readTime, scenePosition } from "../../app/story/scene-playback.ts";
import { demoEnv } from "../helpers/story-fixtures.mjs";

const ARC = "arc-parry";
const CHAPTER = "parry-1";
// On the board: a try that has already seen the case's cold open (it plays before the first roll on a first try).
const SETUP = { arcId: ARC, chapterId: CHAPTER, seed: 55, carry: { seenScenes: [`${CHAPTER}.open`] } };
const names = { fighter: (id) => id, card: (id) => id };

function atBoss(env, carry, spareUniform = 0) {
  const chapter = env.pkg.chapters.get(CHAPTER);
  const state = createChapterRun(env, { ...SETUP, carry });
  state.tokens.spareUniform = spareUniform;
  state.queue = [{ kind: "bout", boutKind: "boss", tile: chapter.board.bossGate, opponentId: chapter.bouts.boss.opponentId, attempt: 0 }];
  return state;
}

test("a won boss files its Merit once and waits for the authored win scene before the chapter receipt", () => {
  const env = demoEnv();
  const state = atBoss(env, { outcomeScenes: true });
  const pay = { merit: 53, reason: null, timesheetExempt: true };
  const after = step(env, state, { type: "boutResult", won: true, hpAfter: 13, how: "watched", pay }).state;
  const decision = decisionOf(env, after);
  assert.equal(after.status, "active");
  assert.equal(decision.kind, "scene");
  assert.equal(decision.scene, env.pkg.chapters.get(CHAPTER).bouts.boss.onWin);
  assert.equal(decision.outcome, "won");
  const finished = step(env, after, { type: "sceneDone", picks: [] }).state;
  assert.equal(finished.status, "won");
  assert.ok(finished.seenScenes.includes(decision.scene));
  assert.equal(receiptView(env, finished, names).meritTotal, 53);
  assert.throws(() => step(env, finished, { type: "sceneDone", picks: [] }));
  const replacement = startRun(env, emptySaga(), ARC, CHAPTER, SETUP.seed + 1);
  assert.equal(finishRun(env, replacement, finished).saga, replacement, "an old aftermath cannot close a replacement run");
});

test("the boss's loss scene precedes the Spare Uniform choice without changing the injured opponent", () => {
  const env = demoEnv();
  const after = step(env, atBoss(env, { outcomeScenes: true }, 1), { type: "boutResult", won: false, hpAfter: 0, opponentHpAfter: 6 }).state;
  assert.equal(decisionOf(env, after).scene, env.pkg.chapters.get(CHAPTER).bouts.boss.onLoss);
  const choose = step(env, after, { type: "sceneDone", picks: [] }).state;
  assert.equal(decisionOf(env, choose).kind, "choice");
  const retry = step(env, choose, { type: "choose", option: 0 }).state;
  assert.equal(retry.tokens.spareUniform, 0);
  assert.equal(decisionOf(env, retry).bout.opponentHp, 6);
  assert.equal(step(env, choose, { type: "choose", option: 1 }).state.status, "lost");
  const terminalLoss = step(env, atBoss(env, { outcomeScenes: true }), { type: "boutResult", won: false, hpAfter: 0 }).state;
  assert.equal(terminalLoss.status, "active");
  assert.equal(step(env, terminalLoss, { type: "sceneDone", picks: [] }).state.status, "lost");
});

test("old action logs keep the immediate outcome rules and new replays unlock their event deck", () => {
  const env = demoEnv();
  const legacy = atBoss(env, {});
  assert.equal(step(env, legacy, { type: "boutResult", won: true, hpAfter: 13 }).state.status, "won");
  const blank = emptySaga();
  const first = startRun(env, blank, ARC, CHAPTER, SETUP.seed);
  assert.equal(runState(env, first.run).replay, false);
  const cleared = { ...blank, arcs: { [ARC]: { chapters: { [CHAPTER]: { won: true } } } } };
  const replay = startRun(env, cleared, ARC, CHAPTER, SETUP.seed);
  assert.equal(runState(env, replay.run).replay, true);
  const legacyReplay = { ...replay.run, carry: { ...replay.run.carry, eventReplay: undefined } };
  assert.equal(runState(env, legacyReplay).replay, false);
});

test("scene checkpoints preserve a beat on the right board step and clear with the completed action", () => {
  const env = demoEnv();
  const saga = startRun(env, emptySaga(), ARC, CHAPTER, SETUP.seed);
  const state = runState(env, saga.run);
  const scene = env.pkg.chapters.get(CHAPTER).storyStops[0].scene;
  const script = stageScene(env, state, scene);
  const nextBeat = script.beatsOf(script.first)[1];
  const checkpoint = { root: scene, scene: script.first, beat: nextBeat.beat.id, picks: [] };
  assert.equal(scenePosition(script, scene, checkpoint).index, 1);
  assert.equal(scenePosition(script, scene, { ...checkpoint, beat: "retired-frame" }).index, 0);
  assert.ok(readTime("A longer sentence gets longer.") > readTime("No."));
  const key = boutKey(saga.run);
  assert.ok(atRunStep(saga, key));
  assert.equal(withSceneCheckpoint(saga, "stale", checkpoint), saga);
  const saved = withSceneCheckpoint(saga, key, checkpoint);
  assert.deepEqual(saved.run.scene, checkpoint);
  assert.equal(withActions(saved, saved.run.actions, state).run.scene, undefined);
});

test("dice options expose only legal pocket partners and preview the actual nudge route", () => {
  const env = demoEnv();
  const state = createChapterRun(env, SETUP);
  state.tokens.pocket = 1;
  state.tokens.nudge = 1;
  state.thrown = { pair: [0, 1], results: [{ die: "d6", steps: 2 }, { die: "d6", to: { nearest: "witness" } }] };
  const choices = decisionOf(env, state);
  assert.equal(choices.kind, "keep");
  assert.equal(choices.keeps[0].canPocket, false, "keeping the number cannot pocket a move-to-space result");
  assert.equal(choices.keeps[1].canPocket, true, "keeping the special result can pocket the number");
  const nudges = choices.keeps[0].nudged;
  assert.deepEqual(nudges.map((entry) => entry.amount), [-1, 1]);
  assert.notDeepEqual(nudges[0].landing.path, nudges[1].landing.path);
  assert.deepEqual(choices.keeps[1].nudged, []);
});
