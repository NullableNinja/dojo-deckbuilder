// The table-rule hook registry (engine/table-rules/): a rule enabled at a table reaches the engine's round end, each
// resolved strike, its own pendingChoice kinds and its own extra actions, without any edit inside engine/game.mjs.
// With no rule enabled nothing changes (tests/equivalence holds the seeded digests).
import test from "node:test";
import assert from "node:assert/strict";
import { TABLE_RULES } from "../../engine/table-rules/index.mjs";
import { applyTableRuleAction, enabledTableRules, tableRuleActions, tableRuleChoiceKind } from "../../engine/table-rules/hooks.mjs";
import { boutSummary, playOut, quickDuel } from "../fixtures/game.mjs";

/** A rule that only records what reached it; on only where the test switches it on. */
function recordingRule() {
  const seen = { roundsEnded: [], strikes: 0, answers: [] };
  const rule = {
    id: "test-recorder",
    enabled: (game) => game.testRecorder === true,
    onRoundEnd: (game, round) => { seen.roundsEnded.push(round); },
    onAttackResolved: () => { seen.strikes += 1; },
    extraActions: (game, playerId) => (game.pendingChoice || playerId !== game.activePlayer ? [] : [{ type: "test-ask", playerId }]),
    applyAction: (game, action) => {
      if (action?.type !== "test-ask") return undefined;
      game.pendingChoice = { kind: "test-perk", playerId: action.playerId, prompt: "Pick one", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] };
      return true;
    },
    choiceKinds: { "test-perk": { resolve: (game, pending, selected) => { seen.answers.push(selected); return true; }, defaultOption: () => "b" } },
  };
  return { rule, seen };
}

function withRule(rule, body) {
  TABLE_RULES.push(rule);
  try { return body(); } finally { TABLE_RULES.splice(TABLE_RULES.indexOf(rule), 1); }
}

test("the registry ships empty of enabled rules: a plain table has none on", () => {
  const game = quickDuel({ seed: 3 });
  assert.deepEqual(enabledTableRules(game), []);
  assert.deepEqual(tableRuleActions(game, 0), []);
  assert.equal(tableRuleChoiceKind(game, "perk"), null);
  assert.equal(applyTableRuleAction(game, { type: "pass" }), undefined);
});

test("a registered rule that is off at this table changes nothing in a seeded bout", () => {
  const plain = boutSummary(playOut(quickDuel({ seed: 5 })));
  const { rule, seen } = recordingRule();
  const withOff = withRule(rule, () => boutSummary(playOut(quickDuel({ seed: 5 }))));
  assert.deepEqual(withOff, plain);
  assert.equal(seen.strikes, 0);
});

test("an enabled rule hears every round end and every resolved strike", () => {
  const { rule, seen } = recordingRule();
  const game = withRule(rule, () => {
    const duel = quickDuel({ seed: 5 });
    duel.testRecorder = true;
    // The recorder offers an extra action; the bots never take an unknown one, so the bout plays as usual.
    return playOut(duel);
  });
  assert.equal(seen.strikes, game.events.filter((event) => event.type === "attack").length);
  assert.ok(seen.strikes > 0);
  assert.ok(seen.roundsEnded.length > 0);
  assert.deepEqual(seen.roundsEnded, seen.roundsEnded.map((_, index) => index + 1));
});

test("an enabled rule offers its own action and answers its own pendingChoice kind", () => {
  const { rule, seen } = recordingRule();
  withRule(rule, () => {
    const game = quickDuel({ seed: 8 });
    game.testRecorder = true;
    const player = game.activePlayer;
    assert.ok(game.getLegalActions(player).some((action) => action.type === "test-ask"));
    assert.equal(game.applyAction({ type: "test-ask", playerId: player }), true);
    assert.equal(game.pendingChoice?.kind, "test-perk");
    assert.deepEqual(game.defaultChoice(), { optionId: "b" });
    game.resolveChoice({ optionId: "b" });
    assert.deepEqual(seen.answers, ["b"]);
    assert.equal(game.pendingChoice, null);
  });
});
