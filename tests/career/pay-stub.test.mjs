// The Pay stub (case study proposal 10; content/pay-stub.json): one line per currency, named and explained by its Field
// Manual term so a rename is one content edit, with the amount the career holds. Ships hidden until the owner approves
// the names.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import stub from "../../content/pay-stub.json" with { type: "json" };
import { PAY_STUB_WORDS, payStubOn } from "../../app/career/pay-stub.ts";
import { amountWords, payStubLines } from "../../app/career/pay-stub-lines.ts";
import { fillFacts, manualEntry } from "../../app/learn/field-manual.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the stub ships hidden, with its words in content", () => {
  assert.equal(payStubOn(), false);
  assert.deepEqual(PAY_STUB_WORDS, { title: stub.title, lede: stub.lede });
});

test("every line is a Field Manual term, its stored name and gist equal to the Manual's, one line each", () => {
  const lines = payStubLines(null, { pettyCash: () => 0 });
  assert.equal(lines.length, stub.lines.length);
  for (const [index, line] of lines.entries()) {
    const stored = stub.lines[index];
    const entry = manualEntry(stored.term);
    assert.ok(entry, `${stored.term} is a Field Manual term`);
    assert.equal(stored.name, entry.term, `${stored.term}: the name is the Manual's (rename the Manual, then this copy)`);
    assert.equal(stored.gist, fillFacts(entry.gist), `${stored.term}: the gist is the Manual's`);
    assert.equal(line.name, stored.label ?? entry.term);
    assert.doesNotMatch(line.gist, /\{\{|\n/, `${line.id}: one filled line`);
    assert.equal(line.amount, null, "no career, no amounts");
  }
  assert.equal(lines.find((line) => line.id === "merit").name, "Counted Merit", "the Merit line holds only the Merit that counted, and says so");
  for (const word of ["Petty Cash", "Merit only", "Booster Ticket", "Foil Sheet", "Gold Star"]) {
    assert.doesNotMatch(read("app/career/pay-stub-lines.ts"), new RegExp(`"${word}"`), `no code names ${word}`);
  }
});

test("opening the stub loads no rules: the lines read content only", () => {
  assert.doesNotMatch(read("app/career/pay-stub-lines.ts"), /field-manual|rules\.json|game-definition/);
  assert.doesNotMatch(read("app/platform/pay-stub-panel.tsx"), /field-manual/);
});

test("Petty Cash spent twice on two devices reads as owed, as the Supply Cabinet says it", () => {
  assert.equal(amountWords(1540), (1540).toLocaleString());
  assert.equal(amountWords(-40), "You owe 40");
  assert.match(read("app/platform/pay-stub-panel.tsx"), /balance\.owed \? -balance\.owed : balance\.left/);
});

test("amounts come from the career: counted Merit, Merit only, the Supply Cabinet balance and the wallet", () => {
  const state = { merit: 1200, meritOnly: 340, wallet: { "booster-ticket": 3, "ticket-stub": 2, "foil-sheet": 1 } };
  const amounts = Object.fromEntries(payStubLines(state, { pettyCash: () => 1540 }).map((line) => [line.id, line.amount]));
  assert.deepEqual(amounts, { merit: 1200, "merit-only": 340, "petty-cash": 1540, "booster-ticket": 3, "ticket-stub": 2, "foil-sheet": 1, "gold-star": null });
});

test("Home's first paint reads only the switch: the lines and the Manual load when the stub opens", () => {
  const card = read("app/platform/agent-card.tsx");
  assert.doesNotMatch(card, /pay-stub-lines|field-manual|pay-stub-panel/);
  assert.match(read("app/platform/pay-stub-fold.tsx"), /lazyWithRetry\(\(\) => import\("\.\/pay-stub-panel"\)\)/);
  assert.match(read("app/platform/pay-stub-fold.tsx"), /<details className="agent-card-rename pay-stub"/, "a fold in the card, never a sheet over its sheet");
});
