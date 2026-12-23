// Boss card trials (tests/helpers/boss-card-trials.mjs): every Second Printing Boss Defense, Profile, Stage and Technique
// acts in real seeded Boss fights and every fight finishes legally. The per-card trials seat no Boss, so without this a
// Boss card "passed" there only as a card seat 0 discarded.
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { BOSS_CARD_TYPES, trialBossCard } from "../helpers/boss-card-trials.mjs";

const data = await loadSecondPrintingGameData();
const bossCards = data.cards.filter((card) => card.edition === "second-printing" && BOSS_CARD_TYPES.includes(card.designType));
// The Quarterly Review's Boss fights on its own table (Stage Fit: Quarterly Review), not on the Boss Blitz ladder.
const OWN_TABLE = new Set(bossCards.filter((card) => /Stage Fit: Quarterly Review/.test(card.rulesText ?? "")).map((card) => card.catalogId));

test("the Boss cards under trial: every Boss Defense, Profile, Stage and Technique of the edition", () => {
  assert.equal(bossCards.length, 30);
  assert.deepEqual([...OWN_TABLE], ["DDB-BPR-BBZ-001"]);
});

for (const card of bossCards.filter((entry) => !OWN_TABLE.has(entry.catalogId))) {
  test(`${card.catalogId} ${card.name}: acts in a seeded Boss fight, and every fight finishes legally`, () => {
    const result = trialBossCard(data, card);
    assert.equal(result.verdict, "pass", `${result.verdict}: ${result.reason}`);
  });
}
