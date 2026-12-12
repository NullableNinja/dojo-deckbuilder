// What the pack opening needs to know about a pack that was just filed: the reveal plan (engine/economy/collection.mjs
// revealPlan, from packs.json boosterRules.reveal) and, when the pack finished its series, that series' rewards.
import { economy, type CareerState, type RevealPlan, type Reward } from "../career/career.ts";
import { seriesName } from "./series-progress.ts";

/** The series rewards paid into the wallet when a series is claimed (engine/economy/collection.mjs WALLET_REWARDS); the others follow from completion itself. */
const WALLET_REWARDS = new Set(["booster-ticket", "ticket-stub", "foil-sheet"]);

export type SeriesCompletion = { seriesId: string; seriesName: string; rewards: Reward[] };
export type PackReveal = { plan: RevealPlan; completion: SeriesCompletion | null };

/**
 * The plan and completion for cards filed from `seriesId` into `state` (the career after the pack was filed).
 * `claimedBefore` is the career's claimedSeries before the pack: a series already claimed then (a Second Printing series
 * pre-claimed by the collection migration) pays no wallet reward now, so its certificates leave those out.
 */
export function packReveal(state: CareerState, seriesId: string | null, cards: string[], foils: string[] = [], claimedBefore: string[] = []): PackReveal {
  const plan = economy.revealPlan(state, { series: seriesId ?? undefined, cards, foils });
  const series = seriesId ? economy.seriesStatus(state).find((entry) => entry.id === seriesId) : undefined;
  if (!plan.completesSeries || !series) return { plan, completion: null };
  const paid = claimedBefore.includes(series.id) ? series.rewards.filter((reward) => !WALLET_REWARDS.has(reward.kind)) : series.rewards;
  return { plan, completion: completionOf(series.id, paid) };
}

export const completionOf = (seriesId: string, rewards: Reward[]): SeriesCompletion => ({ seriesId, seriesName: seriesName(seriesId), rewards });
