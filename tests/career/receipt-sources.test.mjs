// A receipt's wallet items book to the receipt's own ledger source (engine/economy/wallet.mjs bookReceipt; RS-1, bug
// hunt Dec 2026). Two devices that file the same receipt book the same entry, so a merge counts it once. Two guards:
// a seeded two-device sync replay that never creates currency (stubs included, now that SP-2 exchanges them once), and the size of the source each filing adds (the
// sources grow until wallet ledger v5's eviction bounds them).
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";

const TICKET = "booster-ticket";
const FOIL = "foil-sheet";
const STUB = "ticket-stub";
const AT = "2026-12-14T15:00:00Z";
const fresh = (source) => ({ ...economy.newCareer({ profileId: "receipts", createdAt: "2026-12-01T00:00:00Z", rngSeed: 7 }), ledgerSource: source });
const held = (state) => ({ tickets: state.wallet[TICKET] ?? 0, foils: state.wallet[FOIL] ?? 0, stubs: state.wallet[STUB] ?? 0 });

/** Ten receipts the devices can file, each with its own tickets, Foil Sheets and Ticket Stubs. */
const RECEIPTS = Array.from({ length: 10 }, (_, index) => ({ id: `story:receipts-${index}`, tickets: 1 + (index % 3), foils: index % 2, stubs: index % 3 }));
const file = (state, receipt) => economy.grantRewards(state, { receiptId: receipt.id, mode: "story-mode", at: AT, rewards: [{ kind: TICKET, count: receipt.tickets }, ...(receipt.foils ? [{ kind: FOIL, count: receipt.foils }] : []), ...(receipt.stubs ? [{ kind: STUB, count: receipt.stubs }] : [])] }).state;
const owed = (filed) => [...filed].map((id) => RECEIPTS.find((receipt) => receipt.id === id)).reduce((sum, receipt) => ({ tickets: sum.tickets + receipt.tickets, foils: sum.foils + receipt.foils, stubs: sum.stubs + receipt.stubs }), { tickets: 0, foils: 0, stubs: 0 });

test("one receipt filed on two devices merges to one payment, both ways and merged again", () => {
  const receipt = RECEIPTS[2];
  const phone = file(fresh("phone"), receipt);
  const laptop = file(fresh("laptop"), receipt);
  const onPhone = economy.mergeCareers(phone, laptop, { source: "phone" });
  assert.deepEqual(held(onPhone), held(phone));
  assert.deepEqual(held(economy.mergeCareers(laptop, phone, { source: "laptop" })), held(phone));
  assert.deepEqual(held(economy.mergeCareers(onPhone, laptop, { source: "phone" })), held(phone), "merging again adds nothing");
});

test("a seeded two-device sync replay never creates a ticket, a stub or a Foil Sheet, and never loses one", () => {
  const start = held(fresh("phone"));
  const rate = economy.packs.earnRules.currencies.find((currency) => currency.id === STUB).exchangeRate;
  // Stubs exchange for tickets at the rate, so a ticket bought with stubs is counted in stubs (worth = tickets x rate + stubs).
  const worth = (tickets, stubs) => tickets * rate + stubs;
  for (let seed = 1; seed <= 40; seed += 1) {
    let random = seed;
    const next = (limit) => { random = (random * 1103515245 + 12345) % 2147483648; return Math.floor((random / 2147483648) * limit); }; // high bits: an LCG's low bits cycle
    const devices = [{ state: fresh("phone"), filed: new Set() }, { state: fresh("laptop"), filed: new Set() }];
    for (let step = 0; step < 30; step += 1) {
      const at = next(2);
      const device = devices[at];
      if (next(3)) {
        const receipt = RECEIPTS[next(RECEIPTS.length)];
        device.state = file(device.state, receipt);
        device.filed.add(receipt.id);
      } else {
        const other = devices[1 - at];
        device.state = economy.mergeCareers(device.state, other.state, { source: device.state.ledgerSource });
        for (const id of other.filed) device.filed.add(id);
      }
      const due = owed(device.filed);
      const now = held(device.state);
      assert.ok(worth(now.tickets - start.tickets, now.stubs) <= worth(due.tickets, due.stubs) && now.foils - start.foils <= due.foils, `seed ${seed} step ${step}: holds ${JSON.stringify(now)} for ${JSON.stringify(due)} filed`);
    }
    const [phone, laptop] = devices;
    const merged = economy.mergeCareers(laptop.state, economy.mergeCareers(phone.state, laptop.state, { source: "phone" }), { source: "laptop" });
    const due = owed(new Set([...phone.filed, ...laptop.filed]));
    const final = held(merged);
    assert.equal(worth(final.tickets - start.tickets, final.stubs), worth(due.tickets, due.stubs), `seed ${seed}: every ticket and stub paid exactly once`);
    assert.equal(final.foils - start.foils, due.foils, `seed ${seed}: every Foil Sheet paid exactly once`);
    assert.ok(final.stubs < rate, `seed ${seed}: every full set of stubs is exchanged`);
  }
});

test("a filing adds one receipt source to the career's ledger, of about 100 bytes at most", () => {
  const base = economy.applyMatchResult(fresh("phone"), { matchId: "size-0", mode: "quick-duel", table: "vs-bots", result: "win", rounds: 5, difficulty: "certified", promotions: 0, opponents: 1, day: "2026-12-14", at: AT }).state;
  const filings = {
    // A real id names every fighter (app/career/career.ts matchIdFor): a four-way free-for-all is the longest.
    "a free-for-all": (state) => economy.applyMatchResult(state, { matchId: "standard-clash:2147483647:DDB-CHR-CORE-014+DDB-CHR-CORE-031+DDB-CHR-CORE-007+DDB-CHR-CORE-002", mode: "quick-duel", table: "vs-bots", result: "win", rounds: 5, difficulty: "certified", promotions: 0, opponents: 1, day: "2026-12-14", at: AT }).state,
    "a Story grant": (state) => economy.grantRewards(state, { receiptId: "story:arc-3-chapter-12", mode: "story-mode", at: AT, rewards: [{ kind: TICKET, count: 2 }, { kind: FOIL, count: 1 }] }).state,
    "a contract": (state) => economy.applyJobBoard(state, { day: "2026-12-14", contractId: "job-10", tier: "hazardous", at: AT }).state,
  };
  for (const [name, filing] of Object.entries(filings)) {
    const after = filing(base);
    const added = Object.keys(after.ledger).filter((source) => source.startsWith("receipt:") && !(source in base.ledger));
    assert.equal(added.length, 1, `${name} adds one receipt source`);
    const bytes = JSON.stringify({ [added[0]]: after.ledger[added[0]] }).length;
    assert.ok(bytes <= 100, `${name}'s receipt source is ${bytes} bytes`);
  }
});
