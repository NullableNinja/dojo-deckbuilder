// The edition policy in the browser (app/play/edition-policy.ts): every page that starts a match asks here which printing to
// deal; none decides itself.
// The same call adds the player's Forge Five to the Market where the activity takes them (app/forge/forge-five.ts), and the
// upgrades their Gold Stars bought for their own seat (app/forge/workshop-table.ts).
import type { Activity } from "../play/edition-policy.ts";
import { withEdition, type Edition } from "../play/editions.ts";
import { matchEdition } from "./match-printing";
import { currentForgeFive, withForgeFive, type ForgeFiveHand } from "../forge/forge-five";
import { withUpgrades, type UpgradeProfile } from "../forge/workshop-table";
import { currentUpgrades } from "../forge/workshop-store";

export { matchEdition, useMatchEdition } from "./match-printing";

type Table = Parameters<typeof withEdition>[0];

/**
 * A table for a new match of this activity, in the printing the policy decides, with the Forge Five in its Market and
 * the player's upgrades on their seat when the activity takes them. `five` defaults to this device's Forge Five; a
 * Corporate Ladder run passes the copy it took when it started, so editing the binder mid-run changes nothing.
 * `upgrades` defaults to this device's Workshop record. `edition`: a printing the activity recorded earlier (a Corporate
 * Ladder run keeps the printing it started in); left out, the policy decides now.
 */
export const matchTable = <T extends Table>(activity: Activity, table: T, mode = "quick-duel", five: ForgeFiveHand = currentForgeFive(), upgrades: UpgradeProfile = currentUpgrades(), edition: Edition = matchEdition(activity, mode)): T =>
  withUpgrades(activity, withForgeFive(activity, withEdition(table, edition), five, mode), upgrades, mode);
