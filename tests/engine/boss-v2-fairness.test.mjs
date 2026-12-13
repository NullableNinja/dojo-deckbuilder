// Boss fairness, rules revision 2 (engine/bosses/boss-v2-fairness.mjs): no Boss Turn K.O.s a fighter from full HP in
// the unblocked worst case, and every high-pressure turn can be answered by a starter Defense it was announced for.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { BOSS_ENCOUNTERS } from "../../engine/bosses/boss-v2-content.mjs";
import { encounterWorstCases, fairnessProblems, fairnessTable } from "../../engine/bosses/boss-v2-fairness.mjs";

const data = await loadSecondPrintingGameData();
const table = fairnessTable(data);

test("every V2 encounter is fair: no turn K.O.s from full HP, and every high-pressure turn has a timely counter", () => {
  assert.equal(table.fighterHp, 25);
  for (const encounter of BOSS_ENCOUNTERS) assert.deepEqual(fairnessProblems(table, encounter), [], encounter.id);
  // The hardest turn on the ladder is the Final Boss's two-strike phase, and it is high pressure with a counter.
  const worst = encounterWorstCases(table, BOSS_ENCOUNTERS.find((encounter) => encounter.id === "warranty-void-final"))[0];
  assert.equal(worst.phase, "wear-and-tear");
  assert.ok(worst.highPressure && worst.counter && worst.damage < table.fighterHp, JSON.stringify(worst));
});

test("the fairness check catches a turn that would K.O. from full HP", () => {
  const brutal = structuredClone(BOSS_ENCOUNTERS.find((encounter) => encounter.id === "warranty-void-final"));
  brutal.phases[2].turns[0] = [{ verb: "strike", zone: "High", power: 5 }, { verb: "strike", zone: "Low", power: 5 }, { verb: "strike", zone: "Mid", power: 5 }];
  assert.match(fairnessProblems(table, brutal).join(" "), /can K\.O\. a fighter from full HP/);
});
