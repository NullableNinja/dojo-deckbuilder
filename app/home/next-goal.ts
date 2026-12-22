// The one goal always in view on Home (x-factor case study, proposal 5): the nearest real reward and how far there is
// to go, read only from what the career already tracks (the Gold Stars the level track pays in content/packs.json, and
// each open card series' completion). Never invented: no reward here that the economy would
// not pay. "Nearest" is the goal closest to done. Pure, for tests; app/home/home-goal.tsx draws it.
import { economy, type CareerState, type Milestone } from "../career/career.ts";
import type { SiteRoute } from "../shell/routing.ts";

export type HomeGoal = {
  id: string;
  /** "120 Merit to your next Gold Star" or "21 cards to finish Iron Wall": the number first. */
  label: string;
  /** "about 2 wins", or what completing it pays. */
  detail: string;
  /** 0..1, for the bar. */
  fraction: number;
  route: SiteRoute;
};

const COLLECTION: SiteRoute = { page: "collection", tab: "packs" };
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const WIN_MERIT = Number((economy.packs.earnRules.matchResults.win as Record<string, number>).merit) || 0;

/** "about 2 wins" for this much Merit, at a won match's base pay (difficulty can pay more, hence "about"). */
export const winsFor = (merit: number) => (WIN_MERIT > 0 ? `about ${Math.max(1, Math.ceil(merit / WIN_MERIT))} ${Math.ceil(merit / WIN_MERIT) > 1 ? "wins" : "win"}` : "");

/** Every milestone of the level track in order (a career at 0 Merit has them all ahead). */
const TRACK = economy.upcomingMilestones({ merit: 0, claimedQuarters: [] } as unknown as CareerState, 10_000);
const paysStar = (milestone: Milestone) => milestone.rewards.some((reward) => reward.kind === "gold-star");

/**
 * The next Gold Star the level track pays, as a goal: Merit to go, and the bar from the Gold Star before it (or the
 * start). Only Gold Stars: Today's Work already names the next Clearance unlock, so Home never says it twice.
 */
function goldStarGoals(state: CareerState, count: number): HomeGoal[] {
  const ahead = economy.upcomingMilestones(state, 10_000).filter((milestone) => paysStar(milestone) && milestone.merit > state.merit).slice(0, count);
  return ahead.map((milestone, index) => {
    const before = index > 0 ? ahead[index - 1].merit : Math.max(0, ...TRACK.filter((entry) => paysStar(entry) && entry.merit <= state.merit).map((entry) => entry.merit));
    const remaining = milestone.merit - state.merit;
    return { id: `track:${milestone.key}`, label: `${remaining} Merit to ${index === 0 ? "your next" : "a"} Gold Star`, detail: winsFor(remaining), fraction: clamp((state.merit - before) / Math.max(1, milestone.merit - before)), route: { page: "collection", tab: "record" } };
  });
}

/** Each open, unfinished series as a goal: cards owned of the series, and what finishing it pays. */
function seriesGoals(state: CareerState): HomeGoal[] {
  return economy.seriesStatus(state).filter((series) => series.unlocked && !series.complete && !series.retired && series.total > 0).map((series) => ({
    id: `series:${series.id}`,
    // The number first, so a narrow screen's ellipsis cuts the series name, not the count.
    label: `${series.total - series.owned} ${series.total - series.owned === 1 ? "card" : "cards"} to finish ${series.name}`,
    detail: `${series.owned} of ${series.total} collected`,
    fraction: clamp(series.owned / series.total),
    route: { ...COLLECTION, seriesId: series.id },
  }));
}

/**
 * The goals ahead, nearest first: the next Gold Stars the level track pays and the open series, sorted by how close to
 * done each is. Empty when there is no career or nothing left to earn.
 */
export function goalsAhead(state: CareerState | null, count = 4): HomeGoal[] {
  if (!state) return [];
  return [...goldStarGoals(state, count), ...seriesGoals(state)].sort((left, right) => right.fraction - left.fraction).slice(0, count);
}

/** The one goal Home shows: the nearest of the goals ahead, or null. */
export const nearestGoal = (state: CareerState | null) => goalsAhead(state, 1)[0] ?? null;
