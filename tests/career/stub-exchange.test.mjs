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

/**
 * A seeded two-device sync replay: each device earns stubs under its own receipts and the copies merge at random. The
 * stubs a career holds plus those its tickets cost never exceed the stubs earned across both devices (no mint), and
 * once each copy has merged the other they equal it (nothing lost).
 */
test("a seeded two-device sync replay never creates a ticket from nothing and never loses a stub", () => {
  const rate = economy.packs.earnRules.currencies.find((currency) => currency.id === STUB).exchangeRate;
  const starter = held(fresh()).tickets;
  const stubWorth = (state) => (held(state).tickets - starter) * rate + held(state).stubs;
  for (let seed = 1; seed <= 40; seed += 1) {
    let random = seed;
    const next = (limit) => { random = (random * 1103515245 + 12345) % 2147483648; return Math.floor((random / 2147483648) * limit); }; // high bits: an LCG's low bits cycle
    const devices = [{ state: { ...fresh(), ledgerSource: "phone" }, earned: new Map() }, { state: { ...fresh(), ledgerSource: "laptop" }, earned: new Map() }];
    for (let step = 0; step < 30; step += 1) {
      const at = next(2);
      const device = devices[at];
      if (next(3)) {
        const count = 1 + next(4);
        receipts += 1;
        device.state = earnStubs(device.state, device.state.ledgerSource, count);
        device.earned.set(`stubs-${receipts}`, count);
      } else {
        const other = devices[1 - at];
        device.state = economy.mergeCareers(device.state, other.state, { source: device.state.ledgerSource });
        for (const [id, count] of other.earned) device.earned.set(id, count);
      }
      const earned = [...device.earned.values()].reduce((sum, count) => sum + count, 0);
      assert.ok(stubWorth(device.state) <= earned, `seed ${seed} step ${step}: ${stubWorth(device.state)} stubs' worth from ${earned} earned`);
    }
    const [phone, laptop] = devices;
    const onPhone = economy.mergeCareers(phone.state, laptop.state, { source: "phone" });
    const onLaptop = economy.mergeCareers(laptop.state, onPhone, { source: "laptop" });
    const earned = [...new Map([...phone.earned, ...laptop.earned]).values()].reduce((sum, count) => sum + count, 0);
    assert.equal(stubWorth(onLaptop), earned, `seed ${seed}: every stub earned is held or exchanged once`);
    assert.ok(held(onLaptop).stubs < rate, `seed ${seed}: every full set is exchanged`);
  }
});

test("every exchange books exactly one set of stubs for one ticket to the one exchange source, which never grows", () => {
  const rate = economy.packs.earnRules.currencies.find((currency) => currency.id === STUB).exchangeRate;
  const state = earnStubs(fresh(), "phone", rate * 3 + 1);
  const exchanges = Object.keys(state.ledger).filter((source) => source.startsWith("stub-exchange"));
  assert.deepEqual(exchanges, ["stub-exchange"]);
  assert.deepEqual(state.ledger["stub-exchange"], { earned: { [TICKET]: 3 }, spent: { [STUB]: rate * 3 } });
  const more = earnStubs(state, "phone", rate * 2);
  assert.deepEqual(Object.keys(more.ledger).filter((source) => source.startsWith("stub-exchange")), ["stub-exchange"], "still one source");
  assert.deepEqual(more.ledger["stub-exchange"], { earned: { [TICKET]: 5 }, spent: { [STUB]: rate * 5 } });
});
