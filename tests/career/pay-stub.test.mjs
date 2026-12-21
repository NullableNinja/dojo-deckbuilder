// The Pay stub (case study proposal 10; content/pay-stub.json): one line per currency, named and explained by its Field
// Manual term so a rename is one content edit, with the amount the career holds. Ships hidden until the owner approves
// the names.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import stub from "../../content/pay-stub.json" with { type: "json" };
import { PAY_STUB_WORDS, payStubOn } from "../../app/career/pay-stub.ts";
import { payStubLines } from "../../app/career/pay-stub-lines.ts";
import { manualEntry } from "../../app/learn/field-manual.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the stub ships hidden, with its words in content", () => {
  assert.equal(payStubOn(), false);
  assert.deepEqual(PAY_STUB_WORDS, { title: stub.title, lede: stub.lede });
});

test("every line is a Field Manual term, named and explained by the Manual, one line each", () => {
  const lines = payStubLines(null, { pettyCash: () => 0 });
  assert.equal(lines.length, stub.lines.length);
  for (const [index, line] of lines.entries()) {
    const entry = manualEntry(stub.lines[index].term);
    assert.ok(entry, `${stub.lines[index].term} is a Field Manual term`);
    assert.equal(line.name, entry.term, "the name comes from the Manual");
    assert.doesNotMatch(line.gist, /\{\{|\n/, `${line.id}: one filled line`);
    assert.equal(line.amount, null, "no career, no amounts");
  }
  for (const word of ["Petty Cash", "Merit only", "Booster Ticket", "Foil Sheet", "Gold Star"]) {
    assert.doesNotMatch(read("app/career/pay-stub-lines.ts"), new RegExp(`"${word}"`), `no code names ${word}`);
  }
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
