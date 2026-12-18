// The launch fields a saved bout names (its setup): what a result reopened after a reload, a redo and a Quarterly
// Review hand-off start from, so their rematch deals the same rules. One place carries every field a rebuild needs,
// the Boss rules above all (Boss Blitz's Bosses, stages and encounters, the Boss rules revision, Bosses V3's
// encounters and setting, a mid-fight start); a field left out would rebuild the bout on other rules under the same
// event id. Framework-free, so Node tests the round trip.
import type { SavedSession, SessionSetup } from "../mat/engine-session.ts";
import type { LaunchRequest } from "./launch-queue.ts";

/** What a launch takes from a save: everything but the event, the save to restore and how the mat opens. */
export type SavedLaunch = Omit<LaunchRequest, "event" | "restore" | "resultOnly" | "auto" | "friends" | "viewSeat" | "hotseatExpectedId">;

/** The setup fields a rebuild copies as they are, when the save has them. */
const CARRIED = ["bossProfiles", "bossStages", "encounters", "bossRevision", "bossEncounters", "bossTier", "position", "characterCards"] as const satisfies readonly (keyof SessionSetup & keyof LaunchRequest)[];

/**
 * The launch that deals `saved`'s bout again, seen from `seat` (the player's seat; its roster is the player's team).
 * Every other seat's fighter is the opponent, as the mat names it.
 */
export function launchFromSave(saved: SavedSession, seat = saved.setup.humanSeats?.[0] ?? 0): SavedLaunch {
  const { setup } = saved;
  const fighterId = setup.fighters[seat] ?? setup.fighters[0];
  const opponentId = setup.fighters.find((_, index) => index !== seat) ?? fighterId;
  const team = setup.rosters?.[seat] ?? setup.rosters?.[0];
  const opponentTeam = setup.rosters?.find((_, index) => index !== seat);
  const carried = Object.fromEntries(CARRIED.filter((field) => setup[field] !== undefined).map((field) => [field, setup[field]])) as Pick<SessionSetup, typeof CARRIED[number]>;
  return {
    mode: setup.mode, fighterId, opponentId,
    ...(team ? { team } : {}), ...(opponentTeam ? { opponentTeam } : {}),
    seed: setup.seed, table: setup.table ?? {}, difficulty: setup.difficulty ?? "certified",
    ...carried,
  };
}
