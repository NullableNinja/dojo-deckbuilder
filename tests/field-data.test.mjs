// Field Data: the generated file only names real Market cards and fighters, and every rate is a rate.
import test from "node:test";
import assert from "node:assert/strict";
import fieldData from "../app/data/field-data.json" with { type: "json" };
import cards from "../content/cards.json" with { type: "json" };

const all = cards.cards ?? cards;
const byId = new Map(all.map((card) => [card.catalogId, card]));

test("field data covers Market cards with sane numbers", () => {
  const entries = Object.entries(fieldData.cards);
  assert.ok(fieldData.generated.games >= 1000, "built from a real sample");
  assert.ok(entries.length > 200);
  for (const [id, entry] of entries) {
    const card = byId.get(id);
    assert.ok(card && ["Technique Deck", "Item Deck"].includes(card.deck), id);
    for (const rate of [entry.winRate, entry.buyRate]) assert.ok(rate >= 0 && rate <= 1, id);
    if (entry.bestWith) assert.equal(byId.get(entry.bestWith.fighter)?.cardType, "Character");
    if (entry.pairedWith) assert.ok(byId.has(entry.pairedWith));
  }
});
