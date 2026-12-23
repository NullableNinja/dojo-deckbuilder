// The Job Board's Auto floor (docs/decisions/job-board-floor.md): how often your agent, set to Balanced, wins each
// contract, against the tier's floor in content/job-board.json (`autoFloors`). Each contract is played as the board posts it
// (app/today/job-bout.ts contractSetup: its opponent, the tier's difficulty, its twist and house rules) on the board's
// own table (tempo, no Locations, a balanced Market, the policy's printing). Base fighters are used, with no upgrades,
// no Forge Five and no card pool: the expected fighter, not one a long career built. Each contract is played by a
// fixed set of four fighters on 64 fixed days, so the same data gives the same rates. A contract fails only when its
// day-clustered 95% interval is wholly under the floor; one whose rate is under but whose interval reaches it is
// reported as near the floor. Failures known today are listed in data that may only shrink (the ratchet). The pool
// that spreads the bouts over workers is check-job-floor.mjs.
import { readFileSync } from "node:fs";

/** The fighters who take each contract, spread over the roster: the first four who aren't its opponent (the fifth stands in). */
export const FLOOR_FIGHTERS = Object.freeze(["DDB-CHR-CORE-001", "DDB-CHR-CORE-014", "DDB-CHR-CORE-023", "DDB-CHR-CORE-038", "DDB-CHR-CORE-008"]);
export const FIGHTERS_PER_CONTRACT = 4;
/** The days each fighter takes it on, 64 in a row from Dec 14, 2026. A day deals every fighter the contract's same seed, so days carry the information, not fighters. */
export const FLOOR_DAYS = Object.freeze(Array.from({ length: 64 }, (_, at) => new Date(Date.UTC(2026, 11, 14 + at)).toISOString().slice(0, 10)));
/** The 95% interval's half-width in standard errors of the day means (Student's t at 63 degrees of freedom is 2.00). */
const T95 = 2;
export const KNOWN_FILE = "content/job-board-floor-known.json";

const fightersFor = (contract, fighters) => fighters.filter((fighterId) => fighterId !== contract.opponent).slice(0, FIGHTERS_PER_CONTRACT);

/** Every bout to play: each contract, by its four fighters, on each day. */
export function floorJobs(contracts, fighters = FLOOR_FIGHTERS, days = FLOOR_DAYS) {
  return contracts.flatMap((contract) => fightersFor(contract, fighters).flatMap((fighterId) => days.map((day) => ({ contractId: contract.id, fighterId, day }))));
}

/** Shard `index` of `count` (1-based): every count-th contract, so each shard gets a spread of tiers. */
export const shardOf = (contracts, { index, count } = { index: 1, count: 1 }) => contracts.filter((_, at) => at % count === index - 1);

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The 95% interval of a contract's rate, clustered by day: the spread of the day means, not of the bouts. */
function dayInterval(bouts) {
  const byDay = Map.groupBy(bouts, (bout) => bout.day);
  const dayMeans = [...byDay.values()].map((day) => mean(day.map((bout) => (bout.won ? 1 : 0))));
  if (dayMeans.length < 2) return { low: 0, high: 1 };
  const middle = mean(dayMeans);
  const halfWidth = T95 * Math.sqrt(dayMeans.reduce((sum, value) => sum + (value - middle) ** 2, 0) / (dayMeans.length - 1) / dayMeans.length);
  return { low: Math.max(0, middle - halfWidth), high: Math.min(1, middle + halfWidth) };
}

/** Each contract's win rate, with its tier, how many bouts it took, and the day-clustered 95% interval. */
export function contractRates(results, contracts) {
  return contracts.map((contract) => {
    const mine = results.filter((result) => result.contractId === contract.id);
    const wins = mine.filter((result) => result.won).length;
    return { contractId: contract.id, tier: contract.tier, wins, bouts: mine.length, win: mine.length ? wins / mine.length : 0, ...dayInterval(mine) };
  });
}

const withFloor = (rates, floors) => rates.filter((rate) => floors[rate.tier] !== undefined).map((rate) => ({ ...rate, floor: floors[rate.tier] }));

/**
 * The contracts clearly under their tier's floor (`autoFloors.<tier>`): the whole 95% interval is below it, or the
 * contract played no bouts at all, so nothing shows it meets the floor. A tier with no floor is not checked.
 */
export const floorFailures = (rates, floors) => withFloor(rates, floors).filter((rate) => rate.bouts === 0 || rate.high < rate.floor);

/** Contracts whose rate is under the floor but whose interval still reaches it: reported, never failed (the days can't tell). */
export const nearFloor = (rates, floors) => withFloor(rates, floors).filter((rate) => rate.win < rate.floor && rate.high >= rate.floor);

/** The known list on disk: the contract ids allowed to be under their floor today. */
export const readKnown = (root = ".") => JSON.parse(readFileSync(`${root}/${KNOWN_FILE}`, "utf8")).contracts;

/**
 * The ratchet: failures not on the list (a new contract, or one that got harder), and listed contracts that now pass.
 * With `checked` (a shard's contract ids), only the listed contracts that shard played can be cleared.
 */
export function compareKnown(failures, known, checked = null) {
  const failing = new Set(failures.map((failure) => failure.contractId));
  const inScope = checked ? known.filter((id) => checked.includes(id)) : known;
  return { fresh: failures.filter((failure) => !known.includes(failure.contractId)), cleared: inScope.filter((id) => !failing.has(id)) };
}
