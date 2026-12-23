// Boss card trials (tests/helpers/boss-card-trials.mjs): every Second Printing Boss Defense, Profile, Stage and Technique
// acts in real seeded Boss fights and every fight finishes legally. The per-card trials seat no Boss, so without this a
// Boss card "passed" there only as a card seat 0 discarded.
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { BOSS_CARD_TYPES, fightFor, trialBossCard } from "../helpers/boss-card-trials.mjs";

const data = await loadSecondPrintingGameData();
const bossCards = data.cards.filter((card) => card.edition === "second-printing" && BOSS_CARD_TYPES.includes(card.designType));
// A Boss whose Stage Fit names no Boss Blitz stage (the Quarterly Review's) fights on its own table, not on this ladder.
const ladderCards = bossCards.filter((card) => fightFor(data, card));

test("the Boss cards under trial: every Boss Defense, Profile, Stage and Technique of the edition that a Boss Blitz stage seats", () => {
  assert.equal(bossCards.length, 30);
  for (const card of bossCards.filter((entry) => !ladderCards.includes(entry))) {
    assert.equal(card.designType, "Boss Profile", `${card.catalogId}: only a Profile can fit no stage`);
  }
  assert.ok(ladderCards.length >= 29);
});

for (const card of ladderCards) {
  test(`${card.catalogId} ${card.name}: acts in a seeded Boss fight, and every fight finishes legally`, () => {
    const result = trialBossCard(data, card);
    assert.equal(result.verdict, "pass", `${result.verdict}: ${result.reason}`);
  });
}
