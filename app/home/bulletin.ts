// The Department Bulletin: what is pinned to the board this week (UTC weeks starting Monday), the same for
// everyone. A weekly Incident (a real table variant: a house rule, an experiment, or a stripped-down table),
// a featured Kata Problem, a fighter of the week and a rivalry on file. Pure: the week decides everything.
import { DAY_MS, daySeed } from "../today/daily-bout.ts";

export type Incident = { id: string; title: string; notice: string; table: { tempo: boolean; locations: boolean; balancedMarket: boolean; houseRules: string[]; cardPool: null; experiments?: { modules: string[] } } };

// The weekly Incident is shared by everyone: one table, in the printing the edition policy names (app/play/edition-policy.ts).
const BASE = { tempo: true, locations: true, balancedMarket: true, houseRules: [] as string[], cardPool: null };
export const INCIDENTS: Incident[] = [
  { id: "market-scramble", title: "Market Scramble Week", notice: "A clerical error has the Market replaced every round. Buy what you see; it will not be there tomorrow.", table: { ...BASE, houseRules: ["market-scramble"] } },
  { id: "fast-belts", title: "Fast Belts Week", notice: "The exam board is short-staffed. Every promotion from Orange Belt up needs three XP less (two for Orange). Belt up early, belt up often.", table: { ...BASE, houseRules: ["fast-belts"] } },
  { id: "no-tempo", title: "Slow Motion Week", notice: "Tempo has been suspended pending review. The faster fighter still goes first, but nobody gets the bonus for it, so every exchange comes down to the cards.", table: { ...BASE, tempo: false } },
  { id: "power-outage", title: "Power Outage", notice: "The lights are out. No Locations, no scene changes and no Tempo bonus for going first: just two fighters and their decks.", table: { ...BASE, tempo: false, locations: false } },
  { id: "open-market", title: "Open Market Week", notice: "The Market opens straight off the top of the deck: no balanced opening row. Whatever shows up is what you get.", table: { ...BASE, balancedMarket: false } },
];

/** Weeks counted from the Monday of the Daily Bout's first week (Monday, Nov 23, 2026). */
const FIRST_MONDAY = Math.floor(Date.UTC(2026, 10, 23) / DAY_MS);
export const weekOf = (day: number) => Math.floor((day - FIRST_MONDAY) / 7);
export const weekStartDay = (week: number) => FIRST_MONDAY + week * 7;

export type Bulletin = { week: number; startDay: number; incident: Incident; seed: number; fighterIndex: number; opponentIndex: number; problemIndex: number; rivalryIndex: number };

/** This week's board, given how many fighters, problems and rivalries there are to pick from. */
export function bulletinFor(day: number, counts: { fighters: number; problems: number; rivalries: number }): Bulletin {
  const week = weekOf(day);
  const seed = daySeed(100_000 + week);
  const pick = (count: number, salt: number) => count > 0 ? (daySeed(seed + salt) % count) : 0;
  const fighterIndex = pick(counts.fighters, 1);
  let opponentIndex = pick(counts.fighters, 2);
  if (counts.fighters > 1 && opponentIndex === fighterIndex) opponentIndex = (opponentIndex + 1) % counts.fighters;
  return { week, startDay: weekStartDay(week), incident: INCIDENTS[((week % INCIDENTS.length) + INCIDENTS.length) % INCIDENTS.length], seed, fighterIndex, opponentIndex, problemIndex: pick(counts.problems, 3), rivalryIndex: pick(counts.rivalries, 4) };
}
