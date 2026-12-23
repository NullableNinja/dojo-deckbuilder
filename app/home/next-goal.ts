// The one goal always in view on Home (x-factor case study, proposal 5): the nearest real reward and how far there is
// to go, read only from what the career already tracks (the Gold Stars the level track pays in content/packs.json, and
// each open card series' completion). Never invented: no reward here that the economy would
// not pay. "Nearest" is the goal closest to done. Pure, for tests; app/home/home-goal.tsx draws it.
import { economy, GOLD_STAR_REWARD, type CareerState, type Milestone } from "../career/career.ts";
import type { SiteRoute } from "../shell/routing.ts";
import { formatAmount } from "../ui/amount.ts";

export type HomeGoal = {
  id: string;
  /** "Gold Star · 2,800 Merit" or "Gold Star · Iron Wall 37/62": the reward first, so a phone's ellipsis never hides it. */
  label: string;
  /** "about 2 wins", or "25 cards to go". */
  detail: string;
  /** 0..1, for the bar. */
  fraction: number;
  route: SiteRoute;
};

const COLLECTION: SiteRoute = { page: "collection", tab: "packs" };
/** The Gold Stars some rewards pay, named: "Gold Star", "2 Gold Stars", or "" when they pay none. */
function goldStars(rewards: readonly { kind: string; count?: number }[]) {
  const stars = rewards.filter((reward) => reward.kind === GOLD_STAR_REWARD).reduce((sum, reward) => sum + (reward.count ?? 1), 0);
  return stars === 0 ? "" : stars === 1 ? "Gold Star" : `${stars} Gold Stars`;
}
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const WIN_MERIT = Number((economy.packs.earnRules.matchResults.win as Record<string, number>).merit) || 0;

/** "about 2 wins" for this much Merit, at a won match's base pay (difficulty can pay more, hence "about"). */
export const winsFor = (merit: number) => (WIN_MERIT > 0 ? `about ${formatAmount(Math.max(1, Math.ceil(merit / WIN_MERIT)))} ${Math.ceil(merit / WIN_MERIT) > 1 ? "wins" : "win"}` : "");

/** Every milestone of the level track in order (a career at 0 Merit has them all ahead). */
const TRACK = economy.upcomingMilestones({ merit: 0, claimedQuarters: [] } as unknown as CareerState, 10_000);
const paysStar = (milestone: Milestone) => goldStars(milestone.rewards) !== "";

/**
 * The next Gold Star the level track pays, as a goal: Merit to go, and the bar from the Gold Star before it (or the
 * start). Only Gold Stars: Today's Work already names the next Clearance unlock, so Home never says it twice.
 */
function goldStarGoals(state: CareerState, limit: number): HomeGoal[] {
  const ahead = economy.upcomingMilestones(state, 10_000).filter((milestone) => paysStar(milestone) && milestone.merit > state.merit).slice(0, limit);
  return ahead.map((milestone, index) => {
    const before = index > 0 ? ahead[index - 1].merit : Math.max(0, ...TRACK.filter((entry) => paysStar(entry) && entry.merit <= state.merit).map((entry) => entry.merit));
    const remaining = milestone.merit - state.merit;
    return { id: `track:${milestone.key}`, label: `${goldStars(milestone.rewards)} · ${formatAmount(remaining)} Merit`, detail: winsFor(remaining), fraction: clamp((state.merit - before) / Math.max(1, milestone.merit - before)), route: { page: "collection", tab: "record" } };
  });
}

/** Each open, unfinished series that pays a Gold Star as a goal: cards owned of the series, and the cards to go. */
function seriesGoals(state: CareerState): HomeGoal[] {
  return economy.seriesStatus(state).filter((series) => series.unlocked && !series.complete && !series.retired && series.total > 0 && goldStars(series.rewards)).map((series) => ({
    id: `series:${series.id}`,
    label: `${goldStars(series.rewards)} · ${series.name} ${formatAmount(series.owned)}/${formatAmount(series.total)}`,
    detail: `${formatAmount(series.total - series.owned)} ${series.total - series.owned === 1 ? "card" : "cards"} to go`,
    fraction: clamp(series.owned / series.total),
    route: { ...COLLECTION, seriesId: series.id },
  }));
}

/**
 * The goals ahead, nearest first: the next Gold Stars the level track pays and the open series, sorted by how close to
 * done each is, only those whose page `opens` (a locked page is never a goal's link). A list of more than one keeps the
 * next level-track Gold Star even when series are nearer, so the level track is never pushed out. Empty when there is
 * no career or nothing left to earn.
 */
export function goalsAhead(state: CareerState | null, limit = 4, opens: (route: SiteRoute) => boolean = () => true): HomeGoal[] {
  if (!state) return [];
  const byNearest = (left: HomeGoal, right: HomeGoal) => right.fraction - left.fraction;
  const track = goldStarGoals(state, limit).filter((goal) => opens(goal.route));
  const nearest = [...track, ...seriesGoals(state).filter((goal) => opens(goal.route))].sort(byNearest).slice(0, limit);
  const keepsTrack = limit < 2 || !track.length || nearest.some((goal) => goal.id.startsWith("track:"));
  return keepsTrack ? nearest : [...nearest.slice(0, limit - 1), track[0]].sort(byNearest);
}

/** The one goal Home shows: the nearest of the goals ahead, or null. */
export const nearestGoal = (state: CareerState | null, opens?: (route: SiteRoute) => boolean) => goalsAhead(state, 1, opens)[0] ?? null;
