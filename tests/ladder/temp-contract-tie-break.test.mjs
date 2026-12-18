// Mutation sweep 2 (docs/decisions/test-integrity-mutation-sweep-2.md): a Master opponent in a Temp contract
// (engine/ladder/temp-contract.mjs opponentDraft) always takes the strongest card on offer by printed data, the dearest
// Fighting Points cost and then the rarer card. When two cards tie on both, it keeps the first one offered.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { draftPool, offerFor } from "../../engine/run/draft.mjs";
import { stepRng } from "../../engine/run/seeds.mjs";
import { contractFighters, contractStatus, draftPick, newTempContract, opponentDraft } from "../../engine/ladder/temp-contract.mjs";

const data = await loadSecondPrintingGameData();
const fighters = contractFighters(data.cards);
const RARITY = { Common: 0, Uncommon: 1, Rare: 2, Epic: 3, Legendary: 4 };
const byId = new Map(data.cards.map((card) => [card.catalogId, card]));
const score = (id) => { const card = byId.get(id) ?? {}; return (Number.isFinite(card.fpCost) ? card.fpCost : 0) * 10 + (RARITY[card.rarity] ?? 0); };
// The opponent's offers, rebuilt the way temp-contract.mjs draws them: its own salted stream (0x7e02) seeds the offers.
const OPPONENT_DRAFT_SALT = 0x7e02;
const offersFor = (contract, at) => {
  const seed = ((stepRng(contract.seed, at, OPPONENT_DRAFT_SALT).next() * 2 ** 31) >>> 0) || 1;
  const pool = draftPool(data.cards, contract.draft.filter);
  return Array.from({ length: contract.draft.rules.picks }, (_, step) => offerFor(pool, seed, step, contract.draft.rules.offerSize));
};

test("a Master takes the strongest card on offer, and the first of a tie", () => {
  let ties = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    let contract = newTempContract(data, { id: `tie-${seed}`, fighterId: fighters[seed % fighters.length], seed });
    while (contractStatus(contract) === "drafting") contract = draftPick(contract, data, contract.draft.offer[0]);
    const picks = opponentDraft(contract, data, 0, "master");
    offersFor(contract, 0).forEach((offer, step) => {
      assert.ok(offer.includes(picks[step]), `seed ${seed} step ${step}: the rebuilt offer holds the pick`);
      const best = Math.max(...offer.map(score));
      const top = offer.filter((id) => score(id) === best);
      if (top.length > 1) ties += 1;
      assert.equal(picks[step], top[0], `seed ${seed} step ${step}: ${offer.join(", ")}`);
    });
  }
  assert.ok(ties > 0, "the seeds include offers with a tie at the top, so the tie rule is exercised");
});
