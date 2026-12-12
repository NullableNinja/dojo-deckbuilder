// Field Data (scripts/measure/field-data.mjs): the generated file only names real Market cards and fighters, and every rate is
// a rate. It measures the Second Printing, the cards matches deal; the First Printing's file went with that printing
// (cut-over M12), and the Dossier and the Forge's sparring read this one.
import test from "node:test";
import assert from "node:assert/strict";
import cards from "../../content/cards.json" with { type: "json" };
import secondField from "../../app/data/field-data-second-printing.json" with { type: "json" };
import runtime from "../../content/editions/second-printing/runtime.json" with { type: "json" };

const all = cards.cards ?? cards;
/** The roster (content/cards.json): a `bestWith` names one of its fighters, whom the Second Printing deals as they are. */
const byId = new Map(all.map((card) => [card.catalogId, card]));

test("Second Printing field data covers its own Market cards with sane numbers", () => {
  const spById = new Map(runtime.cards.map((card) => [card.catalogId, card]));
  const entries = Object.entries(secondField.cards);
  assert.equal(secondField.generated.printing, "second-printing");
  assert.ok(secondField.generated.games >= 1000, "built from a real sample");
  assert.ok(entries.length > 150);
  for (const [id, entry] of entries) {
    assert.ok(spById.has(id), `${id} is a Second Printing card`);
    for (const rate of [entry.winRate, entry.buyRate]) assert.ok(rate >= 0 && rate <= 1, id);
    if (entry.bestWith) assert.equal(byId.get(entry.bestWith.fighter)?.cardType, "Character");
    if (entry.pairedWith) assert.ok(spById.has(entry.pairedWith), entry.pairedWith);
  }
});

test("the generator measures the Second Printing from the seed alone: a short run repeats exactly", async () => {
  const { measureFieldData } = await import("../../scripts/measure/field-data.mjs");
  const run = () => measureFieldData({ games: 4, minBuyers: 1 });
  const once = await run();
  assert.equal(once.generated.games, 4);
  assert.equal(once.generated.printing, "second-printing", "the Second Printing by default");
  assert.ok(Object.keys(once.cards).length > 0);
  assert.deepEqual(await run(), once);
  await assert.rejects(measureFieldData({ games: 1, printing: "first-printing" }), "the retired printing is not measured");
  await assert.rejects(measureFieldData({ games: 1, printing: "third-printing" }));
});

test("the Dossier and sparring read the Second Printing file", async () => {
  const { FIELD_DATA, fieldEntry } = await import("../../app/cards/field-data-files.ts");
  const [id] = Object.keys(secondField.cards);
  assert.equal(FIELD_DATA, secondField);
  assert.equal(fieldEntry(id), secondField.cards[id]);
  assert.equal(fieldEntry(`SP:${id}`), secondField.cards[id], "a collection key reads the same entry");
});
