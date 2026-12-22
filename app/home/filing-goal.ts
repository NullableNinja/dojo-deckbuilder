// Home's goal when Gold Stars are waiting to be spent (Gold Stars' owner-path pass, lead, Dec 22): a far series at 0%
// is no goal when a fighter can file a level today. Reads only what the workshop (app/forge/workshop.ts) already
// decides: the next level's price, the seal it asks for, and the Gold Stars a fighter can draw on. Pure, for tests; the
// goal line loads it after Home has painted (app/home/home-goal-filing.tsx), so Home's own bundle carries no workshop.
import { availableFor, nextTrackLevel, type StampWallet, type Workshop } from "../forge/workshop.ts";
import type { HomeGoal } from "./next-goal.ts";

/** A fighter the player has on file, with the Mastery seals they have earned (app/career/personnel.ts sealsFor). */
export type FilingFighter = { id: string; name: string; seals: ReadonlySet<string> };

/** "1 Gold Star" or "11 Gold Stars". */
export const goldStarCount = (count: number) => `${count.toLocaleString("en-US")} Gold ${count === 1 ? "Star" : "Stars"}`;

/** The first fighter, in the order given, whose next track level is ready to file: the seal it asks for, and the stars. */
export function fileableLevel(workshop: Workshop, wallet: StampWallet, fighters: readonly FilingFighter[]) {
  for (const fighter of fighters) {
    const next = nextTrackLevel(workshop, fighter.id);
    if (next && (!next.needs || fighter.seals.has(next.needs)) && availableFor(wallet, fighter.id) >= next.price) return { fighter, level: next.level };
  }
  return null;
}

/**
 * The goal line for a level ready to file ("11 Gold Stars to spend · File Auntie Parry's level 3"), or null. It opens
 * the Forge's fighter-upgrade screen with that fighter picked, where File level is the screen's own action (#453): one
 * tap from the promise to the filing.
 * `spendable` is the Gold Stars there are to spend. A ready fighter's own earmarked stars (a Story chapter's) count:
 * they are what made the level ready (availableFor), so "0 Gold Stars to spend" never sits over a full bar.
 */
export function goldStarGoals(workshop: Workshop, wallet: StampWallet, fighters: readonly FilingFighter[]): { filing: HomeGoal | null; spendable: number } {
  const ready = fileableLevel(workshop, wallet, fighters);
  if (!ready) return { filing: null, spendable: wallet.balance };
  const spendable = availableFor(wallet, ready.fighter.id);
  return { spendable, filing: {
    id: `file:${ready.fighter.id}`,
    label: `${goldStarCount(spendable)} to spend`,
    detail: `File ${ready.fighter.name}'s level ${ready.level}`,
    fraction: 1,
    route: { page: "forge", screen: "fighter", fighterId: ready.fighter.id },
  } };
}
