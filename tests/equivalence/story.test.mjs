// Equivalence digests: Story Mode. A Story bout watched to the end, quick-filed, taken over mid-bout (the save the mat
// gets) and handed back (played out on Auto, receipt keeping the hand-played turns), each filed for Merit; and a whole
// chapter board run on the auto policy (engine/story/sim.mjs).
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import { handBackToRingside, playOnTape, quickFileSagaBout, sagaBoutSession, storyReceipt, takeOverAtBeat } from "../../app/story/story-bout-play.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { simulateChapter } from "../../engine/story/sim.mjs";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { SEEDS, TABLE_SETTINGS, digestRunner, freshCareer, payMatch, receiptDigest, sessionDigest, stableHash } from "./harness.mjs";

const TABLE = withEdition(TABLE_SETTINGS, "second-printing");
const EVENT = { kind: "saga", id: "parry-1:equivalence", chapter: "parry-1" };
const boutFor = (seed) => ({ protagonistId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed, seats: [{ hp: 25, maxHp: 25 }, { hp: 14, maxHp: 14 }], kind: "fight", chapterId: "parry-1" });
const paid = (seed, receipt) => receiptDigest(receipt, receipt ? payMatch(freshCareer(seed), receipt).payroll : null);
const cases = (play, seeds = SEEDS) => Object.fromEntries(seeds.map((seed) => [`seed-${seed}`, () => play(seed)]));
/** The hand-back runner's seeds: the shared ones, but 6 for 5, whose bout ends by knockout inside the two hand-played
 *  turns and so never reaches the hand-back (it recorded `handBack: null` and checked nothing about it). */
const HAND_BACK_SEEDS = SEEDS.map((seed) => (seed === 5 ? 6 : seed));

function watchedBout(seed) {
  const { session, game } = sagaBoutSession(boutFor(seed), TABLE, EVENT);
  const tape = playOnTape(session, game);
  return { session, game, tape };
}

/** The strike halfway through a watched bout: where the digests take over. */
const midStrike = (game) => game.events.findIndex((event, index) => event.type === "attack" && index > game.events.length / 2);

function takeOverAt(seed) {
  const { session, game, tape } = watchedBout(seed);
  const save = takeOverAtBeat(session, tape, midStrike(game), { speed: 2, event: EVENT });
  return { save, session };
}

/** The player plays on by hand (the engine's default moves) for two turns, as the mat would, then hands back. */
function playTwoTurnsByHand(save) {
  const onMat = EngineSession.restore(save);
  const handTurns = () => onMat.turnSplit(0).turns - onMat.turnSplit(0).autoTurns;
  for (let guard = 0; guard < 400 && onMat.game.winner === null && handTurns() < 2; guard += 1) {
    if (!onMat.humanToAct()) { onMat.stepBots(1); continue; }
    const pending = onMat.game.pendingChoice;
    if (pending && pending.playerId === 0) onMat.choose(onMat.game.defaultChoice().optionId);
    else onMat.act(onMat.game.defaultAction(onMat.legalFor(0)));
  }
  return onMat;
}

digestRunner("story-watch", "a Story bout watched to the end at 2x, filed for Merit", cases((seed) => {
  const { session } = watchedBout(seed);
  return { ...sessionDigest(session), ...paid(seed, storyReceipt(session, { speed: 2 })) };
}));

digestRunner("story-quick-file", "a Story bout quick-filed (unwatched), filed for Merit", cases((seed) => {
  const quick = quickFileSagaBout(boutFor(seed), TABLE);
  return { won: quick.won, hpAfter: quick.hpAfter, opponentHpAfter: quick.opponentHpAfter, ...paid(seed, quick.receipt) };
}));

digestRunner("story-take-over", "a watched Story bout taken over at its middle strike: the save the mat resumes", cases((seed) => {
  const { save } = takeOverAt(seed);
  if (!save) return { save: null };
  const onMat = EngineSession.restore(save);
  return { decisions: save.decisions.length, saveHash: stableHash(save), round: onMat.game.round, hp: onMat.game.players.map((player) => player.hp) };
}));

digestRunner("story-hand-back", "taken over, two turns played by hand, handed back and played out on Auto, filed for Merit", cases((seed) => {
  const { save } = takeOverAt(seed);
  if (!save) return { save: null };
  const onMat = playTwoTurnsByHand(save);
  const handTurns = onMat.turnSplit(0).turns - onMat.turnSplit(0).autoTurns;
  const back = handBackToRingside(onMat.save());
  if (!back) return { handBack: null, ...sessionDigest(onMat) };
  playOnTape(back.session, back.game);
  return { handTurns, fromEvent: back.fromEvent, ...sessionDigest(back.session), ...paid(seed, storyReceipt(back.session, { speed: 2 })) };
}, HAND_BACK_SEEDS));

const ENV = demoEnv();
digestRunner("story-chapter", "a whole Story chapter board run (parry-1) on the auto policy", cases((seed) => {
  const { state, actions, stats } = simulateChapter(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: seed * 7919 });
  return { status: state.status, hp: state.hp, bouts: state.bouts.length, actions: actions.length, actionHash: stableHash(actions), stateHash: stableHash(state), statsHash: stableHash(stats) };
}));

// The hand-back runner above must really exercise the hand-back in every case: one whose bout ends inside the two
// hand-played turns records `handBack: null` and checks nothing about it (seed 5 did, so the runner uses 6 instead).
test("the hand-back is exercised in every seeded case", () => {
  const reached = HAND_BACK_SEEDS.filter((seed) => {
    const { save } = takeOverAt(seed);
    return save && handBackToRingside(playTwoTurnsByHand(save).save()) !== null;
  });
  assert.deepEqual(reached, HAND_BACK_SEEDS, `the hand-back is reached for seeds ${reached.join(", ") || "none"} of ${HAND_BACK_SEEDS.join(", ")}`);
});
