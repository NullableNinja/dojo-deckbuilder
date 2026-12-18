// The Play setup's "My upgrades" row (Step 3, Table), beside the Forge Five: whether the upgrades the player's
// Gold Stars bought (Personnel Track levels, refined cards) play in this match, as a 44 px switch, with what this
// fighter carries and a link to the Forge's Upgrade a fighter screen. The switch lives in the Workshop record, never in Settings.
import { Switch } from "../play/play-setup-parts";
import { navigate } from "../shell/routing";
import { paidUpgrades, setUpgradesOn, UPGRADE_RULES } from "./workshop";
import { useCareer } from "../career/use-career";
import { commitWorkshop, useWorkshop } from "./workshop-store";
import { trackHeadline, upgradesSitOut } from "./workshop-table";
import type { Edition } from "../play/editions";

export function UpgradesRow({ fighterId, edition }: { fighterId: string; edition: Edition }) {
  const workshop = useWorkshop();
  // What a match carries: only the upgrades this career's Gold Stars paid for (app/forge/workshop.ts paidUpgrades).
  const paid = paidUpgrades(workshop, useCareer().state);
  const track = trackHeadline(workshop, fighterId, paid.tracks[fighterId]?.level ?? 0);
  const refined = paid.refinements.length;
  const reason = upgradesSitOut("play", { ...paid, upgradesOn: true });
  const carried = [track ? `${UPGRADE_RULES.fighterTrack.name}: ${track}` : `No ${UPGRADE_RULES.fighterTrack.name} levels for this fighter`, refined ? `${refined} improved ${refined === 1 ? "card" : "cards"}${edition !== UPGRADE_RULES.cardRefinement.printing ? " (not used in these matches)" : ` (${UPGRADE_RULES.cardRefinement.maxPerMatch} placed in your opening Market)`}` : null].filter(Boolean).join(" · ");
  const description = reason === "none" ? "Spend Gold Stars in the Card Forge: improve a card or upgrade a fighter." : `${carried}. Off: a printed-stat match.`;
  return <div className="play-forge-five">
    <Switch label="My upgrades" description={description} checked={workshop.upgradesOn && !reason} disabled={Boolean(reason)} onChange={(on) => commitWorkshop(setUpgradesOn(workshop, on))} />
    <button type="button" className="text-link play-forge-five__edit" onClick={() => navigate({ page: "forge", screen: "fighter", fighterId })}>Upgrade a fighter →</button>
  </div>;
}
