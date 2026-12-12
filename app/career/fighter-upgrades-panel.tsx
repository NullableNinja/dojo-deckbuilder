// The Fighter Upgrades screen for one fighter (docs/card-forge-v5-plan.md B1): their Field Commendation, opened with
// one Gold Star, and the option it carries as a radio group (Conditioning, and Fast-tracked or Second Wind,
// whichever the fighter's printed data allows). Changing the option later is free; a Gold Star spent in this visit can be
// returned. Shown on the Forge's Upgrade a fighter screen and linked from the fighter's Personnel File.
import { useId, useState } from "react";
import { chooseCommendation, commendationOpen, commendationOptions, fighterCommendation, openCommendation, returnable, returnSpend, UPGRADE_RULES, type StampWallet, type Workshop, type WorkshopResult } from "../forge/workshop";
import { WORKSHOP_VISIT } from "../forge/workshop-store";
import { BrassStamp } from "../forge/workshop-stamp";

type Props = {
  fighter: { catalogId: string; name: string };
  workshop: Workshop;
  wallet: StampWallet;
  /** Keep a change; `message` is what the page announces when it is kept. */
  onChange: (result: WorkshopResult, message: string) => void;
};

const stamps = (count: number) => `${count} Gold ${count === 1 ? "Star" : "Stars"}`;

export function FighterUpgrades({ fighter, workshop, wallet, onChange }: Props) {
  const id = useId();
  const options = commendationOptions(fighter.catalogId);
  const open = commendationOpen(workshop, fighter.catalogId);
  const current = fighterCommendation(workshop, fighter.catalogId);
  const [picked, setPicked] = useState(current?.id ?? options[0].id);
  const choice = options.some((option) => option.id === picked) ? picked : options[0].id;
  const price = UPGRADE_RULES.fighterCommendation.price;
  const short = !open && wallet.balance < price;
  const unchanged = open && current?.id === choice;
  const chosen = options.find((option) => option.id === choice);

  const file = () => {
    // With no Gold Star, openCommendation's refusal is announced; an unchanged pick has nothing to file.
    if (unchanged) return;
    const at = new Date().toISOString();
    const result = open ? chooseCommendation(workshop, fighter.catalogId, choice) : openCommendation(workshop, wallet, fighter.catalogId, choice, at, WORKSHOP_VISIT);
    onChange(result, open ? `${fighter.name}'s Field Commendation is now ${chosen?.label}.` : `Field Commendation filed: ${fighter.name}, ${chosen?.label}. One Gold Star spent.`);
  };
  const giveBack = () => onChange(returnSpend(workshop, "commendation", fighter.catalogId, WORKSHOP_VISIT), `Gold Star returned. ${fighter.name}'s Field Commendation is closed again.`);
  const status = open ? `Filed: ${current?.label ?? "choose an option"}. You can change it for free between matches.` : `Spend ${price} Gold Star to open it (you have ${wallet.balance}).`;

  return <section className="workshop-fighter" aria-labelledby={`${id}-title`} data-open={open || undefined}>
    <header className="workshop-fighter__head">
      <div>
        <p className="workshop-eyebrow">Field Commendation</p>
        <h3 id={`${id}-title`}>{fighter.name}</h3>
      </div>
      {open && <BrassStamp label={`Field Commendation: ${current?.label ?? ""}`}>Commended</BrassStamp>}
    </header>
    <p className="workshop-line" id={`${id}-status`}>{status}</p>
    <fieldset className="workshop-options">
      <legend className="workshop-legend">Choose one upgrade</legend>
      {options.map((option) => <label key={option.id} className="workshop-option" data-current={current?.id === option.id || undefined}>
        <input type="radio" name={`${id}-option`} value={option.id} checked={choice === option.id} onChange={() => setPicked(option.id)} />
        <span><strong>{option.label}</strong>{current?.id === option.id ? <small> · filed</small> : null}<br /><span className="workshop-option__line">{option.line}</span></span>
      </label>)}
    </fieldset>
    <div className="workshop-actions">
      <button type="button" className="button primary" aria-disabled={short || unchanged || undefined} aria-describedby={`${id}-status ${id}-why`} onClick={file}>
        {open ? (unchanged ? "Filed" : `Change to ${chosen?.label}`) : `File the commendation · ${stamps(price)}`}
      </button>
      {returnable(workshop, "commendation", fighter.catalogId, WORKSHOP_VISIT) && <button type="button" className="button ghost" onClick={giveBack}>Return the Gold Star</button>}
    </div>
    <p className="workshop-note" id={`${id}-why`}>{short ? "You have no Gold Star yet: Clearance Levels and Story Mode chapters grant them." : "Counts in your own matches against the computer: Quick Duel, Personnel sparring, Story Mode chapters, the Corporate Ladder and the Job Board. A match in progress keeps the upgrade it started with."}</p>
  </section>;
}
