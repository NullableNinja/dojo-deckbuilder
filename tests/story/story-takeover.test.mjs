// Take over and Hand back (framework §7, SM2-133, SM2-134, SM2-138, SM2-139): a watched Story bout stopped at a beat
// becomes a save the mat resumes at exactly that beat, the player in the protagonist's seat. The turns played before it
// are Auto's (watched at their speed), the rest the player's, so the payroll pays in proportion; handing back is the
// mat's own Auto, which plays the bout to its end from there.
import assert from "node:assert/strict";
import test from "node:test";
import { playToEnd, sagaBoutSession, takeOverSave } from "../../app/story/story-bout-play.ts";
import { withEdition } from "../../app/play/editions.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { economy } from "../../app/career/career.ts";
import { matchReceipt } from "../../app/career/career-match.ts";

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const BOUT = { protagonistId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed: 9, seats: [{ hp: 25, maxHp: 25 }, { hp: 14, maxHp: 14 }], kind: "fight", chapterId: "parry-1" };
const EVENT = { kind: "saga", id: "parry-1:9:3", chapter: "parry-1" };

/** The watched bout, stopped at a strike `share` of the way through (the middle one by default). */
function watched(share = 0.5) {
  const { session, game } = sagaBoutSession(BOUT, TABLE, EVENT);
  playToEnd(session, game);
  const strikes = game.events.map((event, index) => ({ event, index })).filter(({ event }) => event.type === "attack");
  return { session, game, mid: strikes[Math.floor(strikes.length * share)].index };
}

test("the save resumes at exactly the beat on screen: the fewest decisions after which that beat has happened", () => {
  const { session, game, mid } = watched();
  const save = takeOverSave(session, mid, { speed: 2 });
  const resumed = EngineSession.restore(save);
  assert.ok(resumed.game.events.length > mid);
  assert.equal(resumed.game.winner, null);
  assert.ok(EngineSession.restore({ ...save, decisions: save.decisions.slice(0, -1) }).game.events.length <= mid);
  // The state is the watched bout's own at that point: the same events in the same order.
  assert.deepEqual(resumed.game.events.map((event) => event.type), game.events.slice(0, resumed.game.events.length).map((event) => event.type));
  assert.deepEqual(resumed.setup.humanSeats, [0], "the player has the protagonist's seat");
  assert.deepEqual(save.control.map((entry) => [entry.at, entry.controller.kind]), [[0, "auto"], [save.decisions.length, "person"]]);
  const split = resumed.turnSplit(0);
  assert.equal(split.autoTurns, split.turns, "every turn so far was Auto's");
  assert.ok(split.watchedSpeeds?.["2"] > 0, "watched at 2x");
  assert.equal(takeOverSave(session, -1).decisions.length, 0, "before the first beat: the whole bout is the player's");
  assert.equal(takeOverSave(session, game.events.length + 5), null, "nothing to take over once the bout is over");
});

test("handing back plays it to the end on Auto, and the payroll pays in proportion to the turns played by hand", () => {
  const { session, mid } = watched();
  const save = takeOverSave(session, mid);
  // A bout taken over at the first beat and handed straight back is all Auto; one played by hand from mid-bout is part.
  const handedBack = EngineSession.restore(save);
  assert.ok(handedBack.setController(0, { kind: "auto", style: "balanced" }), "Hand back is the mat's Auto");
  for (let guard = 0; guard < 3000 && handedBack.game.winner === null; guard += 1) handedBack.stepBots(200);
  assert.notEqual(handedBack.game.winner, null);
  const receipt = matchReceipt(handedBack);
  assert.equal(receipt.event, "saga");
  assert.equal(receipt.chapter, "parry-1");
  assert.equal(receipt.control.autoTurns, receipt.control.turns, "handed back at once: every turn Auto's");
  const fresh = () => economy.newCareer({ profileId: "take-over", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });
  const day = { day: "2027-03-02", at: "2027-03-02T10:00:00Z" };
  const auto = economy.applyMatchResult(fresh(), { ...receipt, ...day }).payroll;
  const byHand = economy.applyMatchResult(fresh(), { ...receipt, matchId: `${receipt.matchId}:hand`, control: { turns: receipt.control.turns, autoTurns: Math.floor(receipt.control.turns / 2) }, ...day }).payroll;
  assert.ok(byHand.merit > auto.merit, `playing half by hand pays more: ${byHand.merit} > ${auto.merit}`);
});

test("handed straight back, a taken-over bout ends exactly as watching it would have", async () => {
  const { handBackSession } = await import("../../app/story/story-bout-play.ts");
  for (const seed of [9, 10, 11]) {
    const { session, game } = sagaBoutSession({ ...BOUT, seed }, TABLE, EVENT);
    playToEnd(session, game);
    const mid = game.events.findIndex((event, index) => event.type === "attack" && index > game.events.length / 2);
    const back = handBackSession(takeOverSave(session, mid));
    assert.equal(back.handTurns, 0);
    assert.ok(back.fromEvent > mid);
    playToEnd(back.session, back.game);
    assert.equal(back.game.winner, game.winner, `seed ${seed}`);
    assert.deepEqual(back.game.players.map((player) => player.hp), game.players.map((player) => player.hp));
    assert.equal(back.game.events.length, game.events.length);
  }
});

test("a hand-back keeps the turns played by hand as the player's on the receipt", async () => {
  const { handBackReceipt, handBackSession } = await import("../../app/story/story-bout-play.ts");
  // Taken over a quarter of the way in: on the Second Printing table the middle strike leaves too few turns for two
  // played by hand before the knockout.
  const { session, mid } = watched(0.25);
  const save = takeOverSave(session, mid);
  // The player plays on by hand on the mat until a few turns are theirs, then hands back.
  const onMat = EngineSession.restore(save);
  for (let guard = 0; guard < 400 && onMat.game.winner === null && onMat.turnSplit(0).turns - onMat.turnSplit(0).autoTurns < 2; guard += 1) {
    if (onMat.humanToAct()) {
      const pending = onMat.game.pendingChoice;
      if (pending && pending.playerId === 0) onMat.choose(onMat.game.defaultChoice().optionId);
      else onMat.act(onMat.game.defaultAction(onMat.legalFor(0)));
    } else onMat.stepBots(1);
  }
  const hand = onMat.turnSplit(0);
  const back = handBackSession(onMat.save());
  assert.ok(back, "the bout is still on");
  assert.ok(hand.turns - hand.autoTurns >= 2, "two turns played by hand");
  assert.equal(back.handTurns, hand.turns - hand.autoTurns);
  playToEnd(back.session, back.game);
  const receipt = handBackReceipt(back.session, back.game, back.handTurns);
  assert.equal(receipt.control.turns - receipt.control.autoTurns, back.handTurns);
  assert.equal(handBackSession({ ...save, decisions: [...save.decisions, { kind: "action", action: { type: "nonsense" } }] }), null, "a save that no longer replays hands nothing back");
});

test("taken over again after a hand-back, the turns played by hand the first time stay the player's", async () => {
  const { handBackSession } = await import("../../app/story/story-bout-play.ts");
  const { session, mid } = watched(0.25);
  const onMat = EngineSession.restore(takeOverSave(session, mid));
  for (let guard = 0; guard < 400 && onMat.game.winner === null && onMat.turnSplit(0).turns - onMat.turnSplit(0).autoTurns < 2; guard += 1) {
    if (onMat.humanToAct()) {
      const pending = onMat.game.pendingChoice;
      if (pending && pending.playerId === 0) onMat.choose(onMat.game.defaultChoice().optionId);
      else onMat.act(onMat.game.defaultAction(onMat.legalFor(0)));
    } else onMat.stepBots(1);
  }
  const byHand = onMat.turnSplit(0).turns - onMat.turnSplit(0).autoTurns;
  const back = handBackSession(onMat.save());
  playToEnd(back.session, back.game);
  // Ringside plays on; the player takes over again a little later.
  const later = back.game.events.findIndex((event, index) => index > back.fromEvent + 2 && event.type === "attack");
  assert.ok(later > 0, "a later strike to take over at");
  const again = takeOverSave(back.session, later, { before: back.before });
  const second = EngineSession.restore(again);
  const split = second.turnSplit(0);
  // The turns finished by hand before the hand-back stay the player's; a turn Auto finished after it counts as Auto's,
  // as any turn Auto made a decision in does (engine-session turnSplit).
  const finishedByHand = byHand - (onMat.game.activePlayer === 0 && !onMat.game.pendingChoice ? 1 : 0);
  assert.ok(split.turns - split.autoTurns >= Math.max(1, finishedByHand), `kept ${split.turns - split.autoTurns} of ${byHand} turns played by hand`);
  // The handed-back session carries the mat's control log itself (gameplay-notes (a)), so a take-over that is not
  // handed the hand-back's record still keeps the turns played by hand.
  const kept = EngineSession.restore(takeOverSave(back.session, later)).turnSplit(0);
  assert.deepEqual(kept, split);
});
