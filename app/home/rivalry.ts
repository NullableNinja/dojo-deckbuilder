// Department Rivalry (docs/cleanup/pages-combo-ideas.md idea 10; plan.md §2.7 idea 9): a two-week season meter on the
// Department Bulletin. You pick one of the season's two departments; your contribution is the K.O.s you file, counted
// by the shared scoring rule "knockout-filed" (content/scoring.json, read through engine/scoring.mjs) with its daily cap,
// so farming is bounded. The other department is the floor's seeded staff: its total follows a pace curve the season's
// seed decides (the same for every agent) and named coworkers post its filings in the feed. The side ahead when the
// season closes earns an ID-card stamp: cosmetic only, it pays no Merit.
// Pure and framework-free: no engine run, no storage, no clock. The record lives in app/home/rivalry-store.ts.
//
// The stored shape (`paper-fu-rivalry-v1`), kept simple so the cloud lane can sync it later as
// `rivalry_contributions (user_id, season, side, kos)`: the season, the side you picked, your capped K.O.s by UTC day,
// the result ids already counted (so a match is filed once) and the stamps of seasons won. A day's K.O.s may hold a
// half (a K.O. from a match Auto played counts at AUTO_WEIGHT); a cloud sync (not wired yet) must round to whole K.O.s.
import { Rng } from "../../engine/rng.mjs";
import { scoreRule } from "../../engine/scoring.mjs";
import scoringJson from "../../content/scoring.json" with { type: "json" };
import { seedFromText } from "../ladder/run-seeds.ts";
import { agentNameFor, formatHandle } from "../platform/agent-name.ts";
import { weekOf, weekStartDay } from "./bulletin.ts";

const SEASON_WEEKS = 2;
export const SEASON_DAYS = SEASON_WEEKS * 7;
/** The scoring rule a contribution is counted by: one point a K.O., capped per day (content/scoring.json). */
const KO_RULE_ID = "knockout-filed";
type ScoringRule = { id: string; on: string; add: { perEvent?: number }; cap?: { perDay?: number }; autoWeight?: number };
const KO_RULE = (scoringJson.rules as ScoringRule[]).find((rule) => rule.id === KO_RULE_ID)!;
export const DAILY_CAP = KO_RULE.cap?.perDay ?? 5;
/**
 * What one K.O. from a match Auto played counts for (the rule's `autoWeight`; half: owner, Dec 13, kept by the lead Dec 18). A match counts
 * as Auto's when its player played fewer than half of their turns by hand.
 */
export const AUTO_WEIGHT = Math.min(1, Math.max(0, KO_RULE.autoWeight ?? 1));
/** How many coworkers file for the rival department. */
const STAFF_COUNT = 3;
/** How many result ids the record keeps to file each match once (a season rarely has more uncapped matches). */
const FILED_KEEP = 60;

/** The departments a season may pair. Presentation copy: no rule reads these names. */
const DEPARTMENTS = ["Accounts Payable", "Legal", "Facilities", "Human Resources", "Shipping & Receiving", "Internal Audit"] as const;

const seasonOfWeek = (week: number) => Math.floor(week / SEASON_WEEKS);
export const seasonOfDay = (day: number) => seasonOfWeek(weekOf(day));
export const seasonStartDay = (season: number) => weekStartDay(season * SEASON_WEEKS);
/** Which day of its season `day` is: 0 to SEASON_DAYS - 1. */
export const seasonDayIndex = (season: number, day: number) => Math.min(SEASON_DAYS - 1, Math.max(0, day - seasonStartDay(season)));

type RivalSeason = { season: number; sides: [string, string]; pace: number[]; staff: string[]; filers: number[] };

/**
 * The season as the seed decides it: its two departments, the rival's K.O.s for each of its fourteen days (one to the
 * daily cap, so a player who files most days can win and one who files every day's cap always does), and which
 * coworker filed each day's K.O.s.
 */
export function rivalSeason(season: number): RivalSeason {
  const rng = new Rng(seedFromText(`rivalry:${season}`));
  const order = rng.shuffle([...DEPARTMENTS]);
  const sides: [string, string] = [order[0], order[1]];
  const pace = Array.from({ length: SEASON_DAYS }, () => 1 + Math.floor(rng.next() * (DAILY_CAP - 1)));
  const staff = Array.from({ length: STAFF_COUNT }, (_, index) => formatHandle(agentNameFor(seedFromText(`rivalry:${season}:staff:${index}`))));
  const filers = pace.map(() => Math.floor(rng.next() * STAFF_COUNT));
  return { season, sides, pace, staff, filers };
}

/** The rival department's total through `dayIndex` (inclusive): its pace curve so far. */
export const rivalTotal = (rival: RivalSeason, dayIndex: number) => rival.pace.slice(0, dayIndex + 1).reduce((sum, kos) => sum + kos, 0);

/** The rival's newest posts in the feed, newest first: who filed how many on which season day. */
export function rivalPosts(rival: RivalSeason, dayIndex: number, count = 3) {
  return Array.from({ length: Math.min(count, dayIndex + 1) }, (_, back) => {
    const at = dayIndex - back;
    return { dayIndex: at, handle: rival.staff[rival.filers[at]], kos: rival.pace[at] };
  });
}

// ---------- Your record ----------

export type RivalryStamp = { season: number; side: string; score?: number; rivalScore?: number };
export type RivalryEntry = { season: number; side: string | null; kos: Record<string, number>; filed: string[]; stamps: RivalryStamp[] };

export const freshRivalry = (season: number, stamps: RivalryStamp[] = []): RivalryEntry => ({ season, side: null, kos: {}, filed: [], stamps });

/** Your season total: every day's capped K.O.s. */
export const yourTotal = (entry: RivalryEntry) => Object.values(entry.kos).reduce((sum, kos) => sum + kos, 0);

/** The other department of the season: the one you race. */
export const rivalSide = (rival: RivalSeason, side: string) => (rival.sides[0] === side ? rival.sides[1] : rival.sides[0]);

/** Pick a side. Only once a season, and only one of the season's two departments. */
export function pickSide(entry: RivalryEntry, side: string): RivalryEntry {
  if (entry.side || !rivalSeason(entry.season).sides.includes(side)) return entry;
  return { ...entry, side };
}

/**
 * File a finished match's K.O.s for your side: the "knockout-filed" rule over its event log, for your seat, within
 * what that rule already paid today. A match Auto played (`auto`) counts each K.O. at the rule's AUTO_WEIGHT, so a
 * day's total may hold halves. Nothing before you pick a side, nothing twice for one result id, nothing from another season's day.
 */
export function fileKnockouts(entry: RivalryEntry, { events, seat, resultId, day, auto = false }: { events: readonly object[]; seat: number; resultId: string; day: number; auto?: boolean }): RivalryEntry {
  if (!entry.side || entry.filed.includes(resultId) || seasonOfDay(day) !== entry.season) return entry;
  const today = entry.kos[day] ?? 0;
  const { points } = scoreRule(KO_RULE, events as object[], { seat, earnedToday: today, auto });
  const kos = points > 0 ? { ...entry.kos, [day]: today + points } : entry.kos;
  return { ...entry, kos, filed: [...entry.filed, resultId].slice(-FILED_KEEP) };
}

/** Whether your side finished `entry`'s season ahead of the rival's full pace (a tie goes to the staff). */
export function wonSeason(entry: RivalryEntry): boolean {
  return Boolean(entry.side) && yourTotal(entry) > rivalTotal(rivalSeason(entry.season), SEASON_DAYS - 1);
}

/**
 * The record for `season`: the stored one if it is this season's; otherwise a fresh season that carries the old
 * stamps, plus a stamp for the stored season if your side won it.
 */
export function rivalryFor(stored: RivalryEntry | null, season: number): RivalryEntry {
  if (stored?.season === season) return stored;
  if (!stored) return freshRivalry(season);
  const stamps = wonSeason(stored) && !stored.stamps.some((stamp) => stamp.season === stored.season)
    ? [...stored.stamps, { season: stored.season, side: stored.side!, score: yourTotal(stored), rivalScore: rivalTotal(rivalSeason(stored.season), SEASON_DAYS - 1) }] : stored.stamps;
  return freshRivalry(season, stamps);
}

const isStamp = (value: unknown): value is RivalryStamp => typeof (value as RivalryStamp)?.season === "number" && typeof (value as RivalryStamp)?.side === "string";

/** A stored record as the current shape, or null when it is unusable. */
export function parseRivalry(value: unknown): RivalryEntry | null {
  const entry = value as Partial<RivalryEntry> | null;
  if (!entry || typeof entry.season !== "number" || !(entry.side === null || typeof entry.side === "string")) return null;
  const kos = entry.kos && typeof entry.kos === "object" ? Object.fromEntries(Object.entries(entry.kos).filter(([day, kos]) => /^\d+$/.test(day) && Number.isFinite(kos) && kos >= 0).map(([day, kos]) => [day, Math.min(DAILY_CAP, kos)])) : {};
  const filed = Array.isArray(entry.filed) ? entry.filed.filter((id): id is string => typeof id === "string") : [];
  const stamps = Array.isArray(entry.stamps) ? entry.stamps.filter(isStamp) : [];
  return { season: entry.season, side: entry.side, kos, filed, stamps };
}
