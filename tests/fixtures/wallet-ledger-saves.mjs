// The saves the wallet ledger's migration must carry unchanged (docs/design/wallet-ledger.md section 9, "Migration and
// rollout"): each builder returns a career state as an older build left it. Built from today's economy so they move with
// the content; the migration test compares each one's wallet before and after the migration.
import { readFileSync } from "node:fs";
import { economy } from "../../app/career/career.ts";

const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
const revisionOne = packs.levelTrack.previousRevisions.find((entry) => entry.revision === 1);
const STUB = "ticket-stub";
export const TICKET = "booster-ticket";
export const SHEET = economy.foilCurrency;
const STUB_RATE = packs.earnRules.currencies.find((currency) => currency.id === STUB).exchangeRate;

const fresh = (seed) => economy.newCareer({ profileId: `ledger-${seed}`, createdAt: "2026-12-01T00:00:00Z", rngSeed: seed });
const meritFor = (level) => economy.levels.find((entry) => entry.level === level).meritTotal;
/** The career as a build before the wallet ledger stored it: the balance only, no ledger and no milestone flag. */
const withoutLedger = ({ ledger, milestoneLedger, ledgerSource, ...state }) => state;

/** A career saved on the first track (revision 1) with `merit`, the levels it held there and no curve revision move yet. */
export function revisionOneCareer(merit = 8000) {
  const { claimedQuarters, levelFloor, keptRoster, modesUsed, ...old } = fresh(21);
  const claimedLevels = revisionOne.meritTotals.map((total, index) => (merit >= total ? index + 1 : null)).filter(Boolean);
  return { ...old, curveRevision: 1, merit, claimedLevels };
}

/** A pre-ledger career at Level 10 that spent its whole wallet. */
export function preLedgerSpentToZero() {
  const reached = economy.settle({ ...fresh(22), merit: meritFor(10) }).state;
  return { ...withoutLedger(reached), wallet: Object.fromEntries(Object.keys(reached.wallet).map((currency) => [currency, 0])) };
}

/** A pre-ledger career holding 5 tickets, its starter grant among them (the starter must not be paid again). */
export function preLedgerWalletOfFive() {
  const started = economy.settle(fresh(23)).state;
  return { ...withoutLedger(started), wallet: { ...started.wallet, [TICKET]: 5 } };
}

/** A schema-4 career whose ledger holds past stub exchanges and leftover stubs. */
export function pastStubExchanges() {
  const started = economy.settle(fresh(24)).state;
  const stubs = 2 * STUB_RATE + 1;
  return economy.grantRewards(started, { receiptId: "fixture:stubs", mode: "story-mode", rewards: [{ kind: STUB, count: stubs }], at: "2026-12-02T10:00:00Z" }).state;
}

/** A schema-4 career that still holds curve back pay under per-revision sources (`curve:<revision>:<profile>`). */
export function curveRevisionSources() {
  const started = economy.settle(fresh(25)).state;
  const profile = started.profileId;
  const backPay = { earned: { [TICKET]: 2 }, spent: {} };
  return { ...started, ledger: { ...started.ledger, [`curve:1:${profile}`]: backPay, [`curve:2:${profile}`]: backPay } };
}

/** Every migration fixture, by the name its test reports. */
export const MIGRATION_SAVES = {
  "a revision-1 career at 8,000 Merit": revisionOneCareer,
  "a pre-ledger Level 10 save spent to 0": preLedgerSpentToZero,
  "a pre-ledger wallet of 5": preLedgerWalletOfFive,
  "past stub exchanges": pastStubExchanges,
  "curve revision sources": curveRevisionSources,
};
