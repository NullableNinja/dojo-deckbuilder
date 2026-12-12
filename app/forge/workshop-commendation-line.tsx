// The Personnel File's Field Commendation line (docs/field-commendations-proposal.md, "How it looks"): the brass stamp
// and the upgrade once one is filed, a muted line before, and the way to the fighter's Upgrades in the Forge's Workshop.
import { navigate } from "../shell/routing";
import { fighterCommendation } from "./workshop";
import { useWorkshop } from "./workshop-store";
import { BrassStamp } from "./workshop-stamp";
import "./workshop.css";

export function CommendationLine({ fighterId }: { fighterId: string }) {
  const commendation = fighterCommendation(useWorkshop(), fighterId);
  return <div className="workshop-commendation-line" data-filed={commendation ? true : undefined}>
    {commendation ? <BrassStamp label={`Field Commendation: ${commendation.label}`}>Commended</BrassStamp> : null}
    <p><b>Field Commendation{commendation ? ` · ${commendation.label}` : ""}</b><br /><span>{commendation ? commendation.line : "Not filed yet: spend a Gold Star in the Card Forge's Workshop."}</span></p>
    <button type="button" className="button ghost" onClick={() => navigate({ page: "forge", screen: "fighter", fighterId })}>Fighter Upgrades <span aria-hidden="true">→</span></button>
  </div>;
}
