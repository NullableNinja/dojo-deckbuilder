// The receipt archive (engine/economy/receipt-ledger.mjs; RS-1, the lead's review of #407): the newest receipt sources
// stay live, older ones fold into one archive that remembers the last day it holds. Folding keeps the balance, a merge
// never counts a receipt twice (it can under-count after a long unsynced gap, never mint), and a heavy year stays far
// under the cloud save's limit with filing as fast as on a fresh career.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { CLOUD_SAVE_MAX_BYTES } from "../../app/platform/cloud-save-rules.ts";
import { RECEIPT_ARCHIVE, RECEIPT_SOURCE_CAP, filingDay, receiptSource } from "../../engine/economy/receipt-ledger.mjs";

const TICKET = "booster-ticket";
const DAY_MS = 86_400_000;
const START = Date.UTC(2026, 0, 1);
const atDay = (day) => new Date(START + day * DAY_MS).toISOString();
const fresh = (source) => ({ ...economy.newCareer({ profileId: "archive", createdAt: "2026-01-01T00:00:00Z", rngSeed: 9 }), ledgerSource: source });
const tickets = (state) => state.wallet[TICKET] ?? 0;
const liveReceipts = (state) => Object.keys(state.ledger).filter((source) => source.startsWith("receipt:"));
/** File receipt `id` on `day`, paying one ticket. */
const file = (state, id, day) => economy.grantRewards(state, { receiptId: id, mode: "story-mode", at: atDay(day), rewards: [{ kind: TICKET, count: 1 }] }).state;
const fileMany = (state, ids, dayOf) => ids.reduce((next, id, index) => file(next, id, dayOf(index)), state);
const ids = (prefix, count) => Array.from({ length: count }, (_, index) => `${prefix}-${index}`);
const thirtyADay = (index) => Math.floor(index / 30);

test("past the cap the oldest days fold into the archive, and the balance is unchanged", () => {
  const start = tickets(fresh("phone"));
  const phone = fileMany(fresh("phone"), ids("r", RECEIPT_SOURCE_CAP + 76), thirtyADay);
  assert.ok(liveReceipts(phone).length <= RECEIPT_SOURCE_CAP, `${liveReceipts(phone).length} live receipt sources`);
  const archive = phone.ledger[RECEIPT_ARCHIVE];
  assert.ok(archive && archive.through >= filingDay(atDay(0)), "the archive holds the oldest days");
  assert.equal(tickets(phone), start + RECEIPT_SOURCE_CAP + 76, "every receipt still pays");
  for (const source of liveReceipts(phone)) assert.ok(parseInt(source.split(":")[1], 36) > archive.through, `${source} is after the archive's day`);
});

test("a folded copy merged with one that still holds those receipts live counts each once, both ways and again", () => {
  const base = fresh("phone");
  const start = tickets(base);
  const phone = fileMany(base, ids("r", RECEIPT_SOURCE_CAP + 76), thirtyADay);
  const laterDay = thirtyADay(RECEIPT_SOURCE_CAP + 76) + 5;
  let laptop = fileMany({ ...base, ledgerSource: "laptop" }, ids("r", 600), thirtyADay);
  laptop = fileMany(laptop, ids("l", 50), () => laterDay);
  const expected = start + RECEIPT_SOURCE_CAP + 76 + 50;
  const onPhone = economy.mergeCareers(phone, laptop, { source: "phone" });
  const onLaptop = economy.mergeCareers(laptop, phone, { source: "laptop" });
  assert.equal(tickets(onPhone), expected);
  assert.equal(tickets(onLaptop), expected);
  assert.equal(tickets(economy.mergeCareers(onPhone, onLaptop, { source: "phone" })), expected, "merging the merges changes nothing");
  assert.ok(liveReceipts(onPhone).length <= RECEIPT_SOURCE_CAP);
});

test("a receipt the archive never saw, on a day it already holds, can be lost in a merge but never counted twice", () => {
  const base = fresh("phone");
  const start = tickets(base);
  const phone = fileMany(base, ids("r", RECEIPT_SOURCE_CAP + 76), thirtyADay);
  const laptop = file({ ...base, ledgerSource: "laptop" }, "laptop-only", 0); // day 0 is inside the phone's archive
  for (const merged of [economy.mergeCareers(phone, laptop, { source: "phone" }), economy.mergeCareers(laptop, phone, { source: "laptop" })]) {
    const held = tickets(merged) - start;
    assert.ok(held <= RECEIPT_SOURCE_CAP + 77 && held >= RECEIPT_SOURCE_CAP + 76, `${held} tickets: at most one receipt under, never over`);
  }
});

test("a filing dated on a day the archive already holds books into the archive, so it still pays once", () => {
  const phone = fileMany(fresh("phone"), ids("r", RECEIPT_SOURCE_CAP + 76), thirtyADay);
  const late = file(phone, "late-filing", 0);
  assert.equal(tickets(late), tickets(phone) + 1);
  assert.equal(liveReceipts(late).includes(receiptSource("late-filing", filingDay(atDay(0)))), false, "no live source for an archived day");
  assert.equal(tickets(file(late, "late-filing", 0)), tickets(late), "filed again, it pays nothing");
});

test("a heavy year (11,000 receipts) stays far under the cloud save's limit, and filing stays as fast as on a fresh career", () => {
  // A year of receipts already on the ledger, as an older build would have left them: one filing settles them.
  const heavy = fresh("phone");
  const ledger = { ...heavy.ledger };
  for (let index = 0; index < 11_000; index += 1) ledger[receiptSource(`match:quick-duel:${index}:DDB-CHR-CORE-014+DDB-CHR-CORE-031`, filingDay(atDay(thirtyADay(index))))] = { earned: { [TICKET]: 1 }, spent: {} };
  const settled = file({ ...heavy, ledger, wallet: { ...heavy.wallet, [TICKET]: tickets(heavy) + 11_000 } }, "settle", 400);
  assert.ok(liveReceipts(settled).length <= RECEIPT_SOURCE_CAP);
  assert.equal(tickets(settled), tickets(heavy) + 11_001, "folding keeps every ticket");
  const bytes = JSON.stringify(settled).length;
  assert.ok(bytes < CLOUD_SAVE_MAX_BYTES / 4, `the career is ${bytes} bytes`);
  const median = (state) => {
    const times = [];
    let next = state;
    for (let index = 0; index < 21; index += 1) {
      const begun = performance.now();
      next = file(next, `timed-${index}`, 401);
      times.push(performance.now() - begun);
    }
    return times.sort((left, right) => left - right)[10];
  };
  const freshTime = median(fileMany(fresh("phone"), ids("warm", 5), () => 1));
  const heavyTime = median(settled);
  assert.ok(heavyTime <= freshTime * 8 + 5, `a filing takes ${heavyTime.toFixed(2)} ms on the heavy career against ${freshTime.toFixed(2)} ms fresh`);
});
