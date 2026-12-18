// The Job Board's ceiling (scripts/measure/job-board-measure.mjs JOB_BOARD_PREMIUM): the shipped board pays at most
// 110% of the Ladder's Merit an hour, for a new career and for one with a complete collection (where every Booster
// Ticket, the full-board prize included, pays Merit). Raising fees or prizes past it fails CI here, not only in the
// measure's console line (lead review of #126, items 4 and 5). Slow tier: the clause pass rates play seeded bouts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { clausePassRates, JOB_BOARD_PREMIUM, shippedPremium } from "../../scripts/measure/job-board-measure.mjs";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));

test("the shipped Job Board pays at most 110% of the Ladder an hour, new career or complete collection", async () => {
  const economy = loadEconomy({ packs, stamps: null });
  assert.equal(JOB_BOARD_PREMIUM, 1.1);
  const premium = shippedPremium(economy, { passRates: await clausePassRates() });
  for (const [collection, { board, ladder, ratio }] of Object.entries(premium)) {
    assert.ok(ratio <= JOB_BOARD_PREMIUM, `${collection} collection: the board pays ${board} Merit an hour against the Ladder's ${ladder} (${Math.round(ratio * 100)}%)`);
  }
});
