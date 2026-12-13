// Gameplay fix (a) (docs/cleanup/gameplay-notes.md): a Story bout taken over, played by hand, handed back to Ringside
// and taken over again keeps every decision played by hand as the player's. The handed-back session carries the
// mat's control log and watch record itself, and a second Take over never cuts before the hand-back (not even from
// the resumed reel's opening face-off, which used to restart the bout and file it all as Auto).
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import assert from "node:assert/strict";
import test from "node:test";
import { handBackToRingside, playOnTape, sagaBoutSession, takeOverAtBeat } from "../../app/story/story-bout-play.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const EVENT = { kind: "saga", id: "hand-back:test", chapter: "parry-1" };
const boutFor = (seed) => ({ protagonistId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed, seats: [{ hp: 25, maxHp: 25 }, { hp: 14, maxHp: 14 }], kind: "fight", chapterId: "parry-1" });

/** Watched, taken over a third of the way in, two turns played by hand: the mat's session. */
function playedOnMat(seed) {
  const { session, game } = sagaBoutSession(boutFor(seed), TABLE, EVENT);
  const tape = playOnTape(session, game);
  const at = game.events.findIndex((event, index) => event.type === "attack" && index > game.events.length / 3);
  const onMat = EngineSession.restore(takeOverAtBeat(session, tape, at, { speed: 2, event: EVENT }));
  for (let guard = 0; guard < 400 && !onMat.over && onMat.turnSplit(0).turns - onMat.turnSplit(0).autoTurns < 2; guard += 1) {
    if (!onMat.humanToAct()) { onMat.stepBots(1); continue; }
    const pending = onMat.game.pendingChoice;
    if (pending && pending.playerId === 0) onMat.choose(onMat.game.defaultChoice().optionId);
    else onMat.act(onMat.game.defaultAction(onMat.legalFor(0)));
  }
  return onMat;
}

const byHand = (session) => session.marks.map((mark, index) => (mark.seat === 0 && !mark.auto && session.controllerOf && session.control.some((entry) => entry.seat === 0 && entry.controller.kind === "person" && entry.at <= index) ? index : -1)).filter((index) => index >= 0);

test("hand back keeps the mat's control and watch log, and a second Take over keeps the hand-played decisions", () => {
  for (const seed of [1, 2, 3, 5, 8, 13]) {
    const onMat = playedOnMat(seed);
    if (onMat.over) continue;
    const matSave = onMat.save();
    const back = handBackToRingside(matSave);
    assert.ok(back, `seed ${seed}: handed back`);
    // The handed-back session still says who played what before the hand-back.
    assert.deepEqual(back.session.control.slice(0, matSave.control.length), matSave.control, `seed ${seed}: control log kept`);
    assert.deepEqual(back.session.marks.slice(0, matSave.decisions.length), onMat.marks, `seed ${seed}: marks kept`);
    const backTape = playOnTape(back.session, back.game);
    const handPlayed = byHand(onMat).filter((index) => index < matSave.decisions.length);
    assert.ok(handPlayed.length > 0, `seed ${seed}: something was played by hand`);
    // Take over again: on the resumed opening (-1), and a few beats later, without threading the hand-back record.
    for (const eventIndex of [-1, back.fromEvent + 2]) {
      const again = takeOverAtBeat(back.session, backTape, eventIndex, { speed: 1 });
      assert.ok(again, `seed ${seed} at ${eventIndex}: a save to resume`);
      assert.ok(again.decisions.length >= matSave.decisions.length, `seed ${seed} at ${eventIndex}: nothing played on the mat is undone`);
      const second = EngineSession.restore(again);
      for (const index of handPlayed) assert.equal(second.marks[index].auto, false, `seed ${seed} at ${eventIndex}: decision ${index} stays the player's`);
    }
  }
});
