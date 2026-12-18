// Every place the engine and the career store write the wallet, its ledger or `claimedGrants`, pinned by count
// (docs/design/wallet-ledger.md section 2, the same-commit list). Under schema 5 the wallet is derived and never
// booked, so the build changes these sites deliberately: a new writer, or one that disappears, fails here until the
// list below is updated in the same commit, with the design's reason.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const WRITERS = /\b(bookWallet|addWallet|withGrants)\(/g;
const FILES = [
  "engine/economy/wallet.mjs", "engine/economy/career-schema.mjs", "engine/economy/packs.mjs", "engine/economy/migrations.mjs",
  "engine/economy/payroll.mjs", "engine/economy/collection.mjs", "app/career/career.ts",
];

/** Calls by file and writer, as main has them (the definitions themselves count too). */
const EXPECTED = {
  "engine/economy/wallet.mjs": { addWallet: 5, bookWallet: 1, withGrants: 3 },
  "engine/economy/career-schema.mjs": { addWallet: 4, bookWallet: 5 },
  "engine/economy/packs.mjs": { addWallet: 3, bookWallet: 2, withGrants: 1 },
  "engine/economy/migrations.mjs": { addWallet: 1, bookWallet: 2 },
  "engine/economy/payroll.mjs": { addWallet: 4 },
  "engine/economy/collection.mjs": {},
  "app/career/career.ts": { bookWallet: 2 },
};

const countsIn = (path) => {
  const counts = {};
  for (const [, name] of readFileSync(new URL(`../../${path}`, import.meta.url), "utf8").matchAll(WRITERS)) counts[name] = (counts[name] ?? 0) + 1;
  return Object.fromEntries(Object.entries(counts).sort(([left], [right]) => left.localeCompare(right)));
};

test("every wallet, ledger and claimedGrants writer is on the design's list", () => {
  assert.deepEqual(Object.fromEntries(FILES.map((path) => [path, countsIn(path)])), EXPECTED);
});
