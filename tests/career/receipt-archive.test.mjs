// The receipt archive (engine/economy/receipt-ledger.mjs; RS-1, the lead's review of #407): the newest receipt sources
// stay live, older ones fold into one archive that remembers the last day it holds. Folding keeps the balance, a merge
// never counts a receipt twice (it can under-count after a long unsynced gap, never mint), and a heavy year stays far
// under the cloud save's limit with filing no costlier (in ledger reads) than just past the cap.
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
  for (const source of liveReceipts(phone)) assert.ok(phone.ledger[source].day > archive.through, `${source} is after the archive's day`);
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
  assert.equal(liveReceipts(late).includes(receiptSource("late-filing")), false, "no live source for an archived day");
  assert.equal(tickets(file(late, "late-filing", 0)), tickets(late), "filed again, it pays nothing");
});

/** A career holding `count` receipts already on its ledger (as an older build left them), plus a heavy year's milestones; one filing settles it. */
function careerWith(count) {
  const base = fresh("phone");
  const ledger = { ...base.ledger };
  for (let index = 0; index < count; index += 1) ledger[receiptSource(`match:quick-duel:${index}:DDB-CHR-CORE-014+DDB-CHR-CORE-031`)] = { earned: { [TICKET]: 1 }, spent: {}, day: filingDay(atDay(thirtyADay(index))) };
  for (let level = 2; level <= 30; level += 1) for (const quarter of [25, 50, 75, 100]) ledger[`milestone:${level}:${quarter}`] = { earned: { [TICKET]: 1 }, spent: {} };
  const held = tickets(base) + count + 29 * 4;
  return { base, held, settled: file({ ...base, ledger, wallet: { ...base.wallet, [TICKET]: held } }, "settle", 400) };
}

/**
 * What 21 filings in a row read of the career's ledger: every key looked up, listed or copied, counted by a Proxy.
 * A filing's cost is its ledger work, and counting it is exact on any machine, where its milliseconds were not (13.9 ms
 * against a 7.4 ms limit on one CI run, the same build passing the next: the test-integrity lane, Dec 23).
 */
function filingReads(state) {
  let reads = 0;
  const counted = (ledger) => new Proxy(ledger, {
    get: (target, key, receiver) => { reads += 1; return Reflect.get(target, key, receiver); },
    ownKeys: (target) => { const keys = Reflect.ownKeys(target); reads += keys.length; return keys; },
    getOwnPropertyDescriptor: (target, key) => { reads += 1; return Reflect.getOwnPropertyDescriptor(target, key); },
  });
  let next = state;
  for (let index = 0; index < 21; index += 1) next = file({ ...next, ledger: counted(next.ledger) }, `filed-${index}`, 401);
  return reads;
}

test("a heavy year (11,000 receipts) stays far under the cloud save's limit, and filing costs no more than just past the cap", () => {
  const heavy = careerWith(11_000);
  assert.ok(liveReceipts(heavy.settled).length <= RECEIPT_SOURCE_CAP);
  assert.equal(tickets(heavy.settled), heavy.held + 1, "folding keeps every ticket");
  const bytes = JSON.stringify(heavy.settled).length;
  assert.ok(bytes < CLOUD_SAVE_MAX_BYTES / 4, `the career is ${bytes} bytes`);
  // Flat: what a filing reads is bounded by the cap, not by how long the career has played. (A ledger that never
  // folded reads about seven times as much after 11,000 receipts: 88,009 reads against 13,171.)
  const justPast = filingReads(careerWith(RECEIPT_SOURCE_CAP + 50).settled);
  const heavyReads = filingReads(heavy.settled);
  assert.ok(justPast > 0, "the filings read the ledger, so the count measured something");
  assert.ok(heavyReads <= justPast * 1.05, `21 filings read the ledger ${heavyReads} times after 11,000 receipts against ${justPast} just past the cap`);
});

test("one receipt filed on two devices on different days by their own clocks merges once: across midnight and a day of skew", () => {
  for (const [phoneDay, laptopDay] of [[10, 11], [11, 10], [10, 10]]) {
    const base = fresh("phone");
    const phone = file(base, "contract:2026-01-11:job-10", phoneDay);
    const laptop = file({ ...base, ledgerSource: "laptop" }, "contract:2026-01-11:job-10", laptopDay);
    for (const merged of [economy.mergeCareers(phone, laptop, { source: "phone" }), economy.mergeCareers(laptop, phone, { source: "laptop" })]) {
      assert.equal(tickets(merged), tickets(base) + 1, `phone day ${phoneDay}, laptop day ${laptopDay}`);
      assert.equal(liveReceipts(merged).length, 1);
      assert.equal(merged.ledger[liveReceipts(merged)[0]].day, filingDay(atDay(Math.min(phoneDay, laptopDay))), "the earlier day stays");
    }
  }
});

test("a Quarterly Review week's milestones filed across seven days on two devices merge once each", () => {
  const base = fresh("phone");
  const week = (state, startDay) => [40, 80, 120, 160].reduce((next, damage, index) => economy.applyWeeklyBoss(next, { week: "2026-W03", damage, at: atDay(startDay + index * 2) }).state, state);
  const phone = week(base, 14);
  const laptop = week({ ...base, ledgerSource: "laptop" }, 15);
  const merged = economy.mergeCareers(phone, laptop, { source: "phone" });
  assert.equal(tickets(merged), tickets(phone), "the laptop's copy of the week adds nothing");
  assert.equal(tickets(economy.mergeCareers(laptop, phone, { source: "laptop" })), tickets(phone));
});

test("an archive with no day (an older build dropped it) drops nothing live and is merged as the earlier archive", () => {
  const phone = fileMany(fresh("phone"), ids("r", RECEIPT_SOURCE_CAP + 76), thirtyADay);
  const { through, ...dayless } = phone.ledger[RECEIPT_ARCHIVE];
  const damaged = { ...phone, ledger: { ...phone.ledger, [RECEIPT_ARCHIVE]: dayless } };
  const merged = economy.mergeCareers(phone, damaged, { source: "phone" });
  assert.equal(merged.ledger[RECEIPT_ARCHIVE].through, through, "the archive that kept its day wins");
  assert.equal(tickets(merged), tickets(phone));
});
