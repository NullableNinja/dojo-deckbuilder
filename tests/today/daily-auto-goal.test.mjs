// Auto plays to the Daily Bout's challenge (lead, Dec 22; docs/decisions/daily-auto-goal.md): a setup that names a goal
// for a seat (`autoGoal`) has that seat's Auto wrap its style in the challenge's own policy (engine/daily/challenge.mjs
// challengePolicy, the rotation proof's), so handing the Daily to Auto does not quietly give up the day's card.
import test from "node:test";
import assert from "node:assert/strict";
import rotation from "../../content/daily-bout-rotation.json" with { type: "json" };
import { EngineSession } from "../../app/mat/engine-session.ts";
import { challengeVerdict } from "../../engine/daily/challenge.mjs";
import { challengeAt } from "../../app/today/daily-challenge.ts";
import { dailyLaunchRequest } from "../../app/today/daily-launch-request.ts";
import { matSetup } from "../../app/mat/mat-session.ts";
import { challengeSetup } from "../../scripts/lib/daily-proof.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

// A Closer day (cycle 0, entry 116): Balanced Auto wins it but spends the card early, unless it plays to the goal. (Entry
// 24 was the example until Auto weighed two deals: Balanced then met that one by itself; docs/decisions/auto-rewards/auto-lookahead.md.
// Entry 100, Emergency Exit Elbow, was the example until that card stopped taking its own "next Attack" +1:
// docs/decisions/cards-printed-text-wins.md CARDS-W1.)
const [catalogId, typeId, attempt] = rotation.cycles[0][116];
const challenge = challengeAt(0, 24, catalogId, typeId, attempt);
const goal = { seat: 0, goal: challenge.type.goal, card: challenge.card.catalogId };

function autoMeets(autoGoal) {
  const session = new EngineSession({ ...challengeSetup(challenge), controllers: [{ kind: "auto", style: "balanced" }, { kind: "computer" }], ...(autoGoal ? { autoGoal } : {}) });
  session.runToEnd(6000);
  return challengeVerdict(session.game, 0, challenge.type, challenge.card).met;
}

test("an Auto seat with the day's goal meets a challenge its style alone misses", () => {
  assert.equal(typeId, "closer");
  assert.equal(autoMeets(null), false, "Balanced alone plays to win, not to the goal");
  assert.equal(autoMeets(goal), true, "with the goal it saves the card for the finishing blow");
});

test("the goal binds only its seat, and only while Auto has it: the computer seat plays as before", () => {
  const other = new EngineSession({ ...challengeSetup(challenge), controllers: [{ kind: "auto", style: "balanced" }, { kind: "computer" }], autoGoal: { ...goal, seat: 1 } });
  const plain = new EngineSession({ ...challengeSetup(challenge), controllers: [{ kind: "auto", style: "balanced" }, { kind: "computer" }] });
  other.runToEnd(6000); plain.runToEnd(6000);
  assert.deepEqual(other.game.events.map((event) => event.type), plain.game.events.map((event) => event.type), "a goal for a computer seat changes nothing");
});

test("the Daily's launch carries its goal onto the mat's setup, so a resumed save plays to it too", () => {
  const request = dailyLaunchRequest(challenge, false, "#today/daily", (_activity, table) => table);
  assert.deepEqual(request.autoGoal, goal);
  const setup = matSetup(request, { rulesVersion: "test", table: request.table, difficulty: "certified" });
  assert.deepEqual(setup.autoGoal, goal);
});
