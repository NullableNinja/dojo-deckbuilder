// Every Learned Combo the cards print is either dealt by the browser (content/editions/second-printing/runtime.json) or
// held back on purpose: coverage.json marks it not running and names what blocks it. A Combo dropped any other way
// (a generation slip) would be a card no player can ever slot, with nothing saying why.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const LEARNED_COMBO = "Learned Combo";
const printed = read("cards.json").cards.filter((card) => card.designType === LEARNED_COMBO);
const dealt = new Set(read("runtime.json").cards.filter((card) => card.designType === LEARNED_COMBO).map((card) => card.catalogId));
const coverage = new Map(read("coverage.json").cards.map((entry) => [entry.catalogId, entry]));

test("every printed Learned Combo is dealt, or marked not running with the reasons that block it", () => {
  assert.ok(printed.length > 0);
  for (const card of printed) {
    const entry = coverage.get(card.catalogId);
    assert.ok(entry, `${card.catalogId} has a coverage entry`);
    if (dealt.has(card.catalogId)) {
      assert.equal(entry.status, "runs", `${card.catalogId} is dealt, so it runs`);
      continue;
    }
    assert.notEqual(entry.status, "runs", `${card.catalogId} runs but is not dealt`);
    assert.ok((entry.blockers ?? []).length > 0 || entry.status === "unprogrammed", `${card.catalogId} (${entry.status}) names what keeps it out`);
  }
});
