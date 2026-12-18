// The Quarterly Review on Bosses V3 (docs/bosses-v3.md §5, "The Regional Manager"), behind the same switch as Boss
// Blitz (app/play/boss-rules-switch.ts). Off, or outside the Second Printing, the review is today's Quick Duel
// (app/today/quarterly-review.ts reviewSetup). On, your team of three meets the week's Regional Manager raid: its
// agenda drawn by the week's seed (engine/bosses/v3/content.mjs agendaEncounter) and the week's Equipment, the same for
// everyone that week. The reel still shows the week's fighter as the Manager. Kept apart from quarterly-review.ts so
// the V3 encounters load with the review page only, never with Today or Home. Pure: no React, no storage.
import { agendaEncounter } from "../../engine/bosses/v3/content.mjs";
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import type { SessionSetup } from "../mat/engine-session.ts";
import { V3_LIVE } from "../play/boss-rules-switch.ts";
import type { Edition } from "../play/editions.ts";
import { reviewBossRevision, reviewFor, reviewSetup } from "./quarterly-review.ts";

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

/** The launch fields that reopen a saved attempt on the mat (Take over): a raid as a Boss fight with its team; a Quick
 * Duel against its Manager. The saved setup decides the bout; these name it for the mat and its guard. */
export function handoffFighters(setup: Pick<SessionSetup, "mode" | "fighters" | "rosters">) {
  const [fighterId, opponentId = fighterId] = setup.fighters;
  const team = setup.rosters?.[0];
  return { mode: setup.mode ?? "quick-duel", fighterId, opponentId, ...(team ? { team } : {}) };
}
