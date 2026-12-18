// Ticket Stubs exchange for Booster Tickets once, however many devices merge (engine/economy/career-schema.mjs settle;
// bug hunt, Dec 2026, from the lead's review of #123). Two devices holding the same stubs each earned one more and
// each exchanged three for a ticket under its own ledger source, so a merge counted both exchanges: 3 tickets and
// no stubs from 4 stubs, where one exchange leaves 2 tickets (with the starter) and 1 stub.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";

const STUB = "ticket-stub";
const TICKET = "booster-ticket";
const fresh = () => economy.newCareer({ profileId: "stubs", createdAt: "2026-12-11T09:00:00Z", rngSeed: 5 });
let receipts = 0;
const earnStubs = (state, source, count) => economy.grantRewards({ ...state, ledgerSource: source }, { receiptId: `stubs-${(receipts += 1)}`, mode: "event", rewards: [{ kind: STUB, count }] }).state;
const held = (state) => ({ tickets: state.wallet[TICKET] ?? 0, stubs: state.wallet[STUB] ?? 0 });

test("two devices that each exchange the same stubs, each merging the other's copy, exchange them once", () => {
  const shared = earnStubs(fresh(), "phone", 2);
  const phone = earnStubs(shared, "phone", 1);
  const laptop = earnStubs({ ...shared, ledgerSource: "laptop" }, "laptop", 1);
  assert.deepEqual(held(phone), { tickets: 2, stubs: 0 }, "each device exchanged three stubs for a ticket");
  assert.deepEqual(held(laptop), { tickets: 2, stubs: 0 });
  // Four stubs were earned in all: one exchange, one stub left, plus the starter ticket.
  const expected = { tickets: 2, stubs: 1 };
  const onPhone = economy.mergeCareers(phone, laptop, { source: "phone" });
  const onLaptop = economy.mergeCareers(laptop, phone, { source: "laptop" });
  assert.deepEqual(held(onPhone), expected);
  assert.deepEqual(held(onLaptop), expected);
  assert.deepEqual(held(economy.mergeCareers(onPhone, onLaptop, { source: "phone" })), expected, "merging the merges changes nothing");
});

test("stubs each device earned on its own still exchange in full after a merge", () => {
  const base = fresh();
  const phone = earnStubs(base, "phone", 3);
  const laptop = earnStubs({ ...base, ledgerSource: "laptop" }, "laptop", 3);
  // Six stubs in all: two exchanges, nothing left, plus the starter ticket.
  assert.deepEqual(held(economy.mergeCareers(phone, laptop, { source: "phone" })), { tickets: 3, stubs: 0 });
});

test("one device's exchanges are each counted: the exchange never takes more stubs than were earned", () => {
  const state = earnStubs(fresh(), "phone", 7);
  assert.deepEqual(held(state), { tickets: 3, stubs: 1 }, "seven stubs: two exchanges and one left");
  assert.deepEqual(held(economy.mergeCareers(state, state)), { tickets: 3, stubs: 1 }, "a copy merged with itself adds nothing");
});
