// Where a receipt's reward came from, in the words the reward history (app/career/reward-history.tsx) titles it with.
import { eventLabel, matchLabel } from "../result/match-events.ts";

const TITLES: Record<string, string> = {
  "weekly-boss": "Quarterly Review milestone",
  "job-board": "Job Board fee or bonus",
  "field-test": "Corporate Ladder",
  "sparring": "While you were out",
  "idea:directed-ladder-floor": "Corporate Ladder first directed floor",
  "idea:directed-ladder-pass": "Corporate Ladder first directed pass",
  "idea:directed-ladder-repeat": "Corporate Ladder repeat objective",
  "idea:office-pool": "Office Pool",
  "idea:office-pool-one-wrong": "Office Pool, one wrong pick",
  "idea:hiring-round": "Hiring Round hire",
  "idea:pay-grades": "Pay grade",
  "idea:daily-bout": "Daily bout",
};
/** An idea rule (packs.json earnRules.ideas) with no title of its own still reads as a bonus, never as a match. */
const IDEA_FALLBACK = "Office bonus";

/** The title of a receipt: its mode's own words, else its event's or match mode's label. */
export function rewardTitle(receipt: { mode: string; event?: string | null }): string {
  return TITLES[receipt.mode] ?? (receipt.mode.startsWith("idea:") ? IDEA_FALLBACK : eventLabel(receipt.event ?? receipt.mode) ?? matchLabel(receipt.mode));
}
