// The Job Board's Auto floor (docs/decisions/job-board-floor.md): how often your agent, set to Balanced, wins each
// contract, against the tier's floor in content/job-board.json (`autoFloors`). Each contract is played as the board posts it
// (app/today/job-bout.ts contractSetup: its opponent, the tier's difficulty, its twist and house rules) on the board's
// own table (tempo, no Locations, a balanced Market, the policy's printing). Base fighters are used, with no upgrades,
// no Forge Five and no card pool: the expected fighter, not one a long career built. Each contract is played by a
// fixed set of fighters on fixed days, so the same data gives the same rates. Failures known today are listed in data
// that may only shrink (the ratchet). The pool that spreads the bouts over workers is check-job-floor.mjs.
import { readFileSync } from "node:fs";

/** The fighters who take each contract (spread over the roster; one is skipped where it is the contract's opponent). */
export const FLOOR_FIGHTERS = Object.freeze(["DDB-CHR-CORE-001", "DDB-CHR-CORE-006", "DDB-CHR-CORE-008", "DDB-CHR-CORE-014", "DDB-CHR-CORE-022", "DDB-CHR-CORE-023", "DDB-CHR-CORE-031", "DDB-CHR-CORE-038"]);
/** The days each fighter takes it on (each day deals the contract its own seed). */
export const FLOOR_DAYS = Object.freeze(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"]);
export const KNOWN_FILE = "content/job-board-floor-known.json";

/** Every bout to play: each contract, by each fighter who isn't its opponent, on each day. */
export function floorJobs(contracts, fighters = FLOOR_FIGHTERS, days = FLOOR_DAYS) {
  return contracts.flatMap((contract) => fighters.filter((fighterId) => fighterId !== contract.opponent).flatMap((fighterId) => days.map((day) => ({ contractId: contract.id, fighterId, day }))));
}

/** Each contract's win rate, from the bouts' results, with its tier and how many bouts it took. */
export function contractRates(results, contracts) {
  return contracts.map((contract) => {
    const mine = results.filter((result) => result.contractId === contract.id);
    return { contractId: contract.id, tier: contract.tier, wins: mine.filter((result) => result.won).length, bouts: mine.length, win: mine.length ? mine.filter((result) => result.won).length / mine.length : 0 };
  });
}

/** The contracts under their tier's floor (`autoFloors.<tier>`). A tier with no floor is not checked. */
export function floorFailures(rates, floors) {
  return rates.filter((rate) => floors[rate.tier] !== undefined && rate.win < floors[rate.tier]).map((rate) => ({ ...rate, floor: floors[rate.tier] }));
}

/** The known list on disk: the contract ids allowed to be under their floor today. */
export const readKnown = (root = ".") => JSON.parse(readFileSync(`${root}/${KNOWN_FILE}`, "utf8")).contracts;

/** The ratchet: failures not on the list (a new contract, or one that got harder), and listed contracts that now pass. */
export function compareKnown(failures, known) {
  const failing = new Set(failures.map((failure) => failure.contractId));
  return { fresh: failures.filter((failure) => !known.includes(failure.contractId)), cleared: known.filter((id) => !failing.has(id)) };
}
