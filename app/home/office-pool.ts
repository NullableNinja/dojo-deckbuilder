// The Office Pool (docs/cleanup/pages-combo-ideas.md idea 9; plan.md §2.7 idea 4): a weekly eight-fighter bracket pinned
// to the Department Bulletin. The week picks the field and every bout's seed, the same for every agent; you pick who
// wins each bout before the engine plays it; the floor's other entries are seeded staff picks until the cloud has rows.
// Pure and framework-free: no engine, no storage, no clock. The bouts themselves are played in app/home/office-pool-bouts.ts.
import { Rng } from "../../engine/rng.mjs";
import { ideaPay } from "../../engine/economy/earn-rules.mjs";
import { seedFromText } from "../ladder/run-seeds.ts";
import { agentNameFor, formatHandle } from "../platform/agent-name.ts";

const POOL_SIZE = 8;
export const ROUND_NAMES = ["Quarterfinals", "Semifinals", "Final"] as const;
/** Points for each right pick, by round: a perfect bracket is 4 × 1 + 2 × 2 + 1 × 4 = 12. */
export const ROUND_POINTS = [1, 2, 4] as const;
export const MAX_POINTS = ROUND_POINTS.reduce((sum, points, round) => sum + points * (POOL_SIZE >> (round + 1)), 0);
/** How many coworkers file a bracket on the floor's pool (seeded staff, until the cloud has real entries). */
const STAFF_COUNT = 3;

/** A pick or a result for one bout: a fighter's Catalog ID, or null while it is still open. */
export type Slot = string | null;
/** One list per round: 4 bouts, then 2, then the Final. */
export type Bracket = Slot[][];
export type PoolWeek = { week: number; seed: number; field: string[] };

/** The bracket with nothing in it. */
export const emptyBracket = (): Bracket => ROUND_NAMES.map((_, round) => Array<Slot>(POOL_SIZE >> (round + 1)).fill(null));

/** This week's field: eight fighters drawn by the week, in bracket order. `roster` is every fighter's Catalog ID. */
export function poolFor(week: number, roster: readonly string[]): PoolWeek {
  const seed = seedFromText(`office-pool:${week}`);
  const rng = new Rng(seed);
  const field = rng.shuffle([...roster].sort()).slice(0, POOL_SIZE);
  return { week, seed, field };
}

/** The seed of one bout: the week's, the round and the bout's place in it. */
export const boutSeed = (pool: PoolWeek, round: number, match: number) => seedFromText(`office-pool:${pool.week}:${round}:${match}`);

/** Who meets in `round`: the field for the first round, else the winners (picked or played) of the round before. */
export function entrantsFor(round: number, field: readonly string[], bracket: Bracket): Slot[] {
  return round === 0 ? [...field] : bracket[round - 1];
}

/** The bouts of a round as pairs. */
export function pairsOf(entrants: readonly Slot[]): [Slot, Slot][] {
  const pairs: [Slot, Slot][] = [];
  for (let index = 0; index < entrants.length; index += 2) pairs.push([entrants[index] ?? null, entrants[index + 1] ?? null]);
  return pairs;
}

/** Pick `fighter` to win a bout. A changed pick clears that fighter's old opponent from later rounds' picks. */
export function pickWinner(picks: Bracket, round: number, match: number, fighter: string): Bracket {
  const next = picks.map((list) => [...list]);
  const previous = next[round][match];
  next[round][match] = fighter;
  if (previous && previous !== fighter) {
    for (let later = round + 1; later < next.length; later += 1) next[later] = next[later].map((slot) => (slot === previous ? null : slot));
  }
  return next;
}

export const bracketComplete = (bracket: Bracket) => bracket.every((round) => round.every(Boolean));
/** How many rounds have been settled. */
export const roundsPlayed = (results: Bracket) => results.findIndex((round) => !round.every(Boolean)) === -1 ? results.length : results.findIndex((round) => !round.every(Boolean));

/** Points for the picks that match the results so far. */
export function poolScore(picks: Bracket, results: Bracket): number {
  return results.reduce((sum, winners, round) => sum + winners.filter((winner, match) => winner && picks[round]?.[match] === winner).length * ROUND_POINTS[round], 0);
}

/** Whether `fighter` has lost a settled bout (so a later pick on them can no longer come true). */
export function isOut(field: readonly string[], results: Bracket, fighter: string): boolean {
  return results.some((winners, round) => pairsOf(entrantsFor(round, field, results)).some(([a, b], match) => winners[match] !== null && (a === fighter || b === fighter) && winners[match] !== fighter));
}

export const isPerfect = (picks: Bracket, results: Bracket) => bracketComplete(results) && poolScore(picks, results) === MAX_POINTS;

/** A seeded coworker's bracket: a handle and a pick for every bout, made from their own picks round by round. */
type StaffEntry = { handle: string; picks: Bracket };
export function staffEntries(pool: PoolWeek): StaffEntry[] {
  return Array.from({ length: STAFF_COUNT }, (_, index) => {
    const seed = seedFromText(`office-pool:${pool.week}:staff:${index}`);
    const rng = new Rng(seed);
    let picks = emptyBracket();
    ROUND_NAMES.forEach((_, round) => pairsOf(entrantsFor(round, pool.field, picks)).forEach(([a, b], match) => {
      picks = pickWinner(picks, round, match, (rng.next() < 0.5 ? a : b)!);
    }));
    return { handle: formatHandle(agentNameFor(seed)), picks };
  });
}

/** The floor's pool, best first: the staff and you, scored on the results so far. Ties keep you first. */
export function standings(pool: PoolWeek, picks: Bracket, results: Bracket) {
  const you = { handle: "You", you: true, points: poolScore(picks, results) };
  const staff = staffEntries(pool).map((entry) => ({ handle: entry.handle, you: false, points: poolScore(entry.picks, results) }));
  return [you, ...staff].sort((a, b) => b.points - a.points || Number(b.you) - Number(a.you));
}

/** How many settled bouts your picks got wrong (a bout not yet settled counts as neither). */
export function wrongPicks(picks: Bracket, results: Bracket): number {
  return results.reduce((sum, winners, round) => sum + winners.filter((winner, match) => winner && picks[round]?.[match] !== winner).length, 0);
}

/**
 * The prize rules (content/packs.json earnRules.ideas, lane 21, F5) by wrong picks: a perfect bracket, then one wrong pick
 * (owner, Dec 17: "a small prize for a bracket with one wrong pick"). Amounts are the rules'; read only through
 * engine/economy/earn-rules.mjs.
 */
const PRIZE_RULES_BY_WRONG_PICKS = ["office-pool", "office-pool-one-wrong"] as const;
export const poolReceiptId = (pool: PoolWeek) => `office-pool:${pool.week}`;

/** The prize rule a finished week's bracket earns, or null (the Final not settled, or too many wrong picks). */
export function poolPrizeRule(picks: Bracket, results: Bracket): string | null {
  if (!bracketComplete(results)) return null;
  return PRIZE_RULES_BY_WRONG_PICKS[wrongPicks(picks, results)] ?? null;
}

/** What the bracket's prize pays: the rule's grants; nothing while it is off or earned no prize. */
export function poolPayout(earnRules: unknown, picks: Bracket, results: Bracket): { kind: string; count: number }[] {
  const rule = poolPrizeRule(picks, results);
  if (!rule) return [];
  return Object.entries(ideaPay(earnRules, rule) as Record<string, number>).map(([kind, count]) => ({ kind, count }));
}

/**
 * Files the week's prize through the reward door for idea pay once the Final is settled: the door works out the amount
 * from the rule the bracket earned. One receipt a week (the week's id), so a week never pays two prizes. Null when the
 * week is not over or the bracket earned no prize.
 */
export function filePoolPrize<Payroll>(door: { fileIdeaPay(ruleId: string, receiptId: string): Payroll }, pool: PoolWeek, entry: { picks: Bracket; results: Bracket }): Payroll | null {
  const rule = roundsPlayed(entry.results) === ROUND_NAMES.length ? poolPrizeRule(entry.picks, entry.results) : null;
  return rule ? door.fileIdeaPay(rule, poolReceiptId(pool)) : null;
}

// ---------- The saved week ----------

/** Your entry for one week: your picks and the results the engine has settled (stored as `paper-fu-office-pool-v1`). */
export type PoolEntry = { week: number; picks: Bracket; results: Bracket; view?: number };
export const freshEntry = (week: number): PoolEntry => ({ week, picks: emptyBracket(), results: emptyBracket() });

const isBracket = (value: unknown): value is Bracket => Array.isArray(value) && value.length === ROUND_NAMES.length
  && value.every((round, index) => Array.isArray(round) && round.length === POOL_SIZE >> (index + 1) && round.every((slot) => slot === null || typeof slot === "string"));

/** A stored entry as the current shape, or null when it is unusable. */
export function parseEntry(value: unknown): PoolEntry | null {
  const entry = value as Partial<PoolEntry> | null;
  if (!entry || typeof entry.week !== "number" || !isBracket(entry.picks) || !isBracket(entry.results)) return null;
  const view = entry.view;
  return { week: entry.week, picks: entry.picks, results: entry.results, ...(typeof view === "number" && Number.isInteger(view) && view >= 0 && view < ROUND_NAMES.length ? { view } : {}) };
}

/** The entry for `week`: a stored entry from another week starts fresh. */
export const entryFor = (stored: PoolEntry | null, week: number) => (stored?.week === week ? stored : freshEntry(week));
