// The Quarterly Review on Bosses V3 (docs/bosses-v3.md §5, "The Regional Manager"), behind the same switch as Boss
// Blitz (app/play/boss-rules-switch.ts). Off, or outside the Second Printing, the review is today's Quick Duel
// (app/today/quarterly-review.ts reviewSetup). On, your team of three meets the week's Regional Manager raid: its
// agenda drawn by the week's seed (engine/bosses/v3/content.mjs agendaEncounter) and the week's Equipment, the same for
// everyone that week. The reel still shows the week's fighter as the Manager. Kept apart from quarterly-review.ts so
// the V3 encounters load with the review page only, never with Today or Home. Pure: no React, no storage.
import { agendaEncounter } from "../../engine/bosses/v3/content.mjs";
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import type { SavedSession, SessionSetup } from "../mat/engine-session.ts";
import { V3_LIVE } from "../play/boss-rules-switch.ts";
import { launchFromSave } from "../play/launch-from-save.ts";
import { NEEDS_THE_PLAYER, type LaunchRequest } from "../play/launch-queue.ts";
import type { Edition } from "../play/editions.ts";
import { reviewBossRevision, reviewFor, reviewMilestones, reviewSetup } from "./quarterly-review.ts";

const TEAM_SIZE = 3;

/** The two fighters who back your lead: the first you own after it in catalog order, topped up from the catalog. */
export function raidBench(lead: string, owned: string[]): string[] {
  const owns = new Set(owned);
  const order = FIGHTER_CARDS.map((card) => card.catalogId).filter((id) => id !== lead);
  return [...order.filter((id) => owns.has(id)), ...order.filter((id) => !owns.has(id))].slice(0, TEAM_SIZE - 1);
}

type WeeklySetup = Pick<SessionSetup, "mode" | "seed" | "fighters" | "rosters" | "difficulty" | "event" | "position" | "bossRevision" | "bossEncounters"> & { fighterId: string; opponentId: string; edition: Edition };

/** An attempt's setup: the V3 raid when the switch is on in the Second Printing, else today's Quick Duel. */
/** `team`: a resumed attempt's saved team (else the lead and its bench from `owned`). */
export function weeklySetup(week: string, lead: string, owned: string[], edition: Edition = "second-printing", live = V3_LIVE, team?: string[]): WeeklySetup {
  const quick = reviewSetup(week, lead, edition);
  if (reviewBossRevision(edition, live) === null) return { ...quick, mode: "quick-duel", fighters: [quick.fighterId, quick.opponentId] };
  const review = reviewFor(week, edition);
  return {
    edition, fighterId: lead, opponentId: review.bossId, mode: "dojo-drama", seed: review.seed, difficulty: quick.difficulty,
    fighters: [lead], rosters: [team ?? [lead, ...raidBench(lead, owned)]], bossRevision: 3, bossEncounters: [agendaEncounter(review.seed)],
    position: { seats: [{}, { equipment: [review.equipment] }] }, event: quick.event,
  };
}

/**
 * Whether an attempt deals the V3 raid: a saved attempt by the revision it was dealt, so turning the switch on or off
 * never changes the rules of an attempt in progress; a new attempt by the switch.
 */
export const attemptLive = (active: { bossRevision?: number } | undefined, live = V3_LIVE) => (active ? active.bossRevision === 3 : live);

/**
 * The milestone table an attempt is paid on: a paused attempt's by the Boss rules it was dealt, a new one's by the switch,
 * so "Next milestone" never shows thresholds the attempt won't be paid on.
 */
export const attemptMilestones = (edition: Edition, active: { bossRevision?: number } | undefined, live = V3_LIVE) => reviewMilestones(reviewBossRevision(edition, attemptLive(active, live)));

/**
 * An attempt's setup: a saved attempt (`saved`) on the rules, printing and team it was dealt, a new one on the switch
 * (`live`) and today's collection. The Quarterly Review panel deals both its preview and its bout from this.
 */
export function attemptSetup(week: string, lead: string, owned: string[], edition: Edition, saved?: { bossRevision?: number; edition?: Edition; team?: string[] }, live = V3_LIVE) {
  return weeklySetup(week, lead, owned, saved?.edition ?? edition, attemptLive(saved, live), saved?.team);
}

/**
 * The launch that opens a saved attempt on the mat (Take over): the attempt's own save, so the bout and its rematch keep
 * its rules (app/play/launch-from-save.ts), played by hand.
 */
export function handoffLaunch(saved: SavedSession, event: LaunchRequest["event"] & object, difficulty: string): LaunchRequest & { event: object } {
  return { ...launchFromSave(saved), difficulty: saved.setup.difficulty ?? difficulty, event, restore: saved, auto: NEEDS_THE_PLAYER };
}
