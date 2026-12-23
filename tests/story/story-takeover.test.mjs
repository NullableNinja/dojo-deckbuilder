// Take over and Hand back (framework §7, SM2-133, SM2-134, SM2-138, SM2-139): a watched Story bout stopped at a beat
// becomes a save the mat resumes at exactly that beat, the player in the protagonist's seat. The turns played before it
// are Auto's (watched at their speed), the rest the player's, so the payroll pays in proportion. The cut is a lookup on
// the bout's tape, the control log names the real watcher (the judgement the computer played with), and Hand back is
// the one contract (docs/auto-play.md §4): the seat goes back to that watcher.
import assert from "node:assert/strict";
import test from "node:test";
import { handBackToRingside, playOnTape, sagaBoutSession, storyReceipt, takeOverAtBeat } from "../../app/story/story-bout-play.ts";
import { withEdition } from "../../app/play/editions.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { economy } from "../../app/career/career.ts";
import { autoBoutReceipt } from "../../app/mat/auto-bout-filing.ts";
import { matchReceipt } from "../../app/career/career-match.ts";
import { beforeHandsOn } from "../helpers/full-pay.mjs";

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const BOUT = { protagonistId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed: 9, seats: [{ hp: 25, maxHp: 25 }, { hp: 14, maxHp: 14 }], kind: "fight", chapterId: "parry-1" };
const EVENT = { kind: "saga", id: "parry-1:9:3", chapter: "parry-1" };

/** The watched bout, stopped at a strike `share` of the way through (the middle one by default). */
function watched(share = 0.5) {
  const { session, game } = sagaBoutSession(BOUT, TABLE, EVENT);
  const tape = playOnTape(session, game);
  const strikes = game.events.map((event, index) => ({ event, index })).filter(({ event }) => event.type === "attack");
  return { session, game, tape, mid: strikes[Math.floor(strikes.length * share)].index };
}

/** The player plays on by hand (the engine's default moves) on the mat until `turns` turns are theirs. */
function playByHand(save, turns = 2) {
  const onMat = EngineSession.restore(save);
  const byHand = () => onMat.turnSplit(0).turns - onMat.turnSplit(0).autoTurns;
  for (let guard = 0; guard < 400 && onMat.game.winner === null && byHand() < turns; guard += 1) {
    if (!onMat.humanToAct()) { onMat.stepBots(1); continue; }
    const pending = onMat.game.pendingChoice;
    if (pending && pending.playerId === 0) onMat.choose(onMat.game.defaultChoice().optionId);
    else onMat.act(onMat.game.defaultAction(onMat.legalFor(0)));
  }
  return onMat;
}

test("the save resumes at exactly the beat on screen: the fewest decisions after which that beat has happened", () => {
  const { session, game, tape, mid } = watched();
  const save = takeOverAtBeat(session, tape, mid, { speed: 2 });
  const resumed = EngineSession.restore(save);
  assert.ok(resumed.game.events.length > mid);
  assert.equal(resumed.game.winner, null);
  assert.ok(EngineSession.restore({ ...save, decisions: save.decisions.slice(0, -1) }).game.events.length <= mid);
  // The state is the watched bout's own at that point: the same events in the same order.
  assert.deepEqual(resumed.game.events.map((event) => event.type), game.events.slice(0, resumed.game.events.length).map((event) => event.type));
  assert.deepEqual(resumed.setup.humanSeats, [0], "the player has the protagonist's seat");
  // The ledger names the real watcher: the computer at its best played the seat until the cut, the player from there.
  assert.deepEqual(resumed.setup.controllers[0], { kind: "computer", spec: { level: "master" } });
  assert.deepEqual(save.control.map((entry) => [entry.at, entry.controller.kind]), [[save.decisions.length, "person"]]);
  const split = resumed.turnSplit(0);
  assert.equal(split.autoTurns, split.turns, "every turn so far was Auto's");
  assert.ok(split.watchedSpeeds?.["2"] > 0, "watched at 2x");
  assert.equal(takeOverAtBeat(session, tape, -1).decisions.length, 0, "before the first beat: the whole bout is the player's");
  assert.equal(takeOverAtBeat(session, tape, game.events.length + 5), null, "nothing to take over once the bout is over");
});

test("the cut is a lookup on the tape: the same cut the old search over replays found", () => {
  const { session, game, tape } = watched();
  const saved = session.save();
  const searched = (eventIndex) => {
    for (let count = 0; count <= saved.decisions.length; count += 1) {
      const probe = EngineSession.restore({ ...saved, decisions: saved.decisions.slice(0, count) });
      if (probe.game.events.length > eventIndex || probe.game.winner !== null) return count;
    }
    return saved.decisions.length;
  };
  for (let eventIndex = 0; eventIndex < game.events.length; eventIndex += Math.max(1, Math.floor(game.events.length / 12))) {
    const save = takeOverAtBeat(session, tape, eventIndex);
    if (save) assert.equal(save.decisions.length, searched(eventIndex), `event ${eventIndex}`);
  }
});

test("handing back plays it to the end under the watcher, and the payroll pays the same as playing it by hand", () => {
  const { session, tape, mid } = watched();
  const save = takeOverAtBeat(session, tape, mid);
  const back = handBackToRingside(save);
  assert.deepEqual(back.session.controllerOf(0), { kind: "computer", spec: { level: "master" } }, "back to the judgement it was watched with");
  playOnTape(back.session, back.game);
  assert.notEqual(back.game.winner, null);
  const receipt = storyReceipt(back.session);
  assert.equal(receipt.event, "saga");
  assert.equal(receipt.chapter, "parry-1");
  assert.equal(receipt.control.autoTurns, receipt.control.turns, "handed back at once: every turn Auto's");
  const fresh = () => economy.newCareer({ profileId: "take-over", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
  const day = { day: "2027-03-02", at: "2027-03-02T10:00:00Z" };
  const auto = economy.applyMatchResult(fresh(), { ...receipt, ...day }).payroll;
  const byHand = beforeHandsOn(economy.applyMatchResult(fresh(), { ...receipt, matchId: `${receipt.matchId}:hand`, control: { turns: receipt.control.turns, autoTurns: Math.floor(receipt.control.turns / 2) }, ...day }).payroll);
  // Owner, Dec 22 (earnRules.autoPlay.handRateEvents): Story's Auto, watched, pays exactly what playing it pays, before
  // the Hands-on bonus the hand-played turns add on top (earnRules.handsOn).
  assert.equal(auto.merit, byHand.merit, `watched Auto pays as by hand: ${auto.merit} = ${byHand.merit}`);
  assert.equal(auto.counted, byHand.counted, "and counts toward the level the same");
});

test("handed straight back, a taken-over bout ends exactly as watching it would have", () => {
  for (const seed of [9, 10, 11]) {
    const { session, game } = sagaBoutSession({ ...BOUT, seed }, TABLE, EVENT);
    const tape = playOnTape(session, game);
    const mid = game.events.findIndex((event, index) => event.type === "attack" && index > game.events.length / 2);
    const back = handBackToRingside(takeOverAtBeat(session, tape, mid));
    assert.ok(back.fromEvent > mid);
    playOnTape(back.session, back.game);
    assert.equal(back.game.winner, game.winner, `seed ${seed}`);
    assert.deepEqual(back.game.players.map((player) => player.hp), game.players.map((player) => player.hp));
    assert.equal(back.game.events.length, game.events.length);
    assert.deepEqual(back.session.decisions, session.decisions);
  }
});

test("a hand-back keeps the turns played by hand as the player's on the receipt", () => {
  // Taken over a quarter of the way in: on the Second Printing table the middle strike leaves too few turns for two
  // played by hand before the knockout.
  const { session, tape, mid } = watched(0.25);
  const save = takeOverAtBeat(session, tape, mid);
  const onMat = playByHand(save);
  const hand = onMat.turnSplit(0);
  const back = handBackToRingside(onMat.save());
  assert.ok(back, "the bout is still on");
  assert.ok(hand.turns - hand.autoTurns >= 2, "two turns played by hand");
  playOnTape(back.session, back.game);
  const receipt = storyReceipt(back.session);
  assert.equal(receipt.control.turns - receipt.control.autoTurns, hand.turns - hand.autoTurns);
  assert.equal(handBackToRingside({ ...save, decisions: [...save.decisions, { kind: "action", action: { type: "nonsense" } }] }), null, "a save that no longer replays hands nothing back");
});

test("a hand-back in the middle of the player's own turn keeps that turn as theirs on the receipt (owner, Dec 13: keep today's pay)", () => {
  for (const share of [0.1, 0.25, 0.4]) {
    const { session, tape, mid } = watched(share);
    const onMat = playByHand(takeOverAtBeat(session, tape, mid));
    assert.ok(onMat.game.winner === null && onMat.game.activePlayer === 0 && onMat.humanToAct(), `mid-turn at the hand-back (${share})`);
    const hand = onMat.turnSplit(0);
    const back = handBackToRingside(onMat.save());
    playOnTape(back.session, back.game);
    const receipt = storyReceipt(back.session);
    const ledger = autoBoutReceipt(back.session, { source: "story", seat: 0 });
    assert.equal(receipt.control.turns - receipt.control.autoTurns, hand.turns - hand.autoTurns, `the turn handed back in is the player's (${share})`);
    assert.equal(ledger.control.autoTurns - receipt.control.autoTurns, 1, "the ledger alone would have given that turn to Auto");
  }
});

test("taken over again after a hand-back, the turns played by hand the first time stay the player's", () => {
  const { session, tape, mid } = watched(0.25);
  const onMat = playByHand(takeOverAtBeat(session, tape, mid));
  const byHand = onMat.turnSplit(0).turns - onMat.turnSplit(0).autoTurns;
  const back = handBackToRingside(onMat.save());
  const backTape = playOnTape(back.session, back.game);
  // Ringside plays on; the player takes over again a little later.
  const later = back.game.events.findIndex((event, index) => index > back.fromEvent + 2 && event.type === "attack");
  assert.ok(later > 0, "a later strike to take over at");
  const again = takeOverAtBeat(back.session, backTape, later);
  assert.ok(again.decisions.length >= onMat.decisions.length, "never cut before the hand-back");
  const split = EngineSession.restore(again).turnSplit(0);
  // The turns finished by hand before the hand-back stay the player's; a turn Auto finished after it counts as Auto's,
  // as any turn Auto made a decision in does (engine-session turnSplit).
  const finishedByHand = byHand - (onMat.game.activePlayer === 0 && !onMat.game.pendingChoice ? 1 : 0);
  assert.ok(split.turns - split.autoTurns >= Math.max(1, finishedByHand), `kept ${split.turns - split.autoTurns} of ${byHand} turns played by hand`);
  // A take-over before the hand-back's own beats still never cuts into what was played by hand.
  assert.equal(takeOverAtBeat(back.session, backTape, -1).decisions.length, onMat.decisions.length);
});
