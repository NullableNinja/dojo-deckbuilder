// The Corporate Ladder's offer stops in the stage (a boon, the Supply Closet, a vending machine): the three offers, the
// run's reroll and Leave it. When Standing Orders hand a boon back to the player on a phone ("Ask me on boons", x-factor
// proposal 8; docs/decisions/ladder-ask-on-boons.md), the offers fan up as cards and a tap takes one, so auto-continue
// picks up again from a single thumb. Every take, fanned or not, is `takeByHand`. Presentation only: the offers are dealt
// and taken by app/ladder/ladder-run.ts.
import { useState } from "react";
import { CardFan } from "../mat/card-fan";
import { canAfford, offersFor, passStop, rerollOffers, rerollsLeft, takeByHand, type FieldRun, type Offer } from "./ladder-run";
import { OfferButton, OfferCard } from "./run-offers";

export type OfferKind = "boon" | "supply" | "vending";

const HEADINGS: Record<OfferKind, string> = { supply: "Take one card for your deck", vending: "Buy one card with HP", boon: "Pick one reward" };

/**
 * `compact`: a phone, where a tap selects and the pinned button takes. `fanned`: the offers fan up as cards and a tap
 * takes at once (a "Your call" stop handed back on a phone).
 */
export function FieldOffers({ run, kind, compact, fanned = false, onSave }: { run: FieldRun; kind: OfferKind; compact: boolean; fanned?: boolean; onSave: (next: FieldRun) => void }) {
  const [selection, setSelection] = useState<number | null>(null);
  const offers = offersFor(run);
  const selects = compact && !fanned;
  const selected = selection === null ? undefined : offers[selection];
  const selectedCost = selected?.cost ?? 0;
  const take = (offer: Offer) => onSave(takeByHand(run, offer));
  const takeSelected = () => { if (selected && canAfford(run, selected)) take(selected); };
  const reroll = () => { setSelection(null); onSave(rerollOffers(run)); };
  const rerolls = rerollsLeft(run);
  return <>
    <h2>{HEADINGS[kind]}</h2>
    {fanned
      ? <CardFan items={offers} label={`${HEADINGS[kind]}: tap one to take it`} className="field-offers-fan" renderCard={(offer) => <OfferButton offer={offer} disabled={!canAfford(run, offer)} onTake={() => take(offer)} />} />
      : <ul className="field-offers">{offers.map((offer, index) => <OfferCard key={`${offer.boon}-${index}`} offer={offer} disabled={!canAfford(run, offer)} selected={selects ? selection === index : undefined} onTake={() => selects ? setSelection(index) : take(offer)} />)}</ul>}
    <div className="field-actions">
      <button type="button" className="button ghost field-reroll" onClick={reroll} disabled={rerolls < 1} aria-describedby="field-reroll-how"><span aria-hidden="true">↻</span> {rerolls ? `Reroll all three (${rerolls} left)` : "No rerolls left"}</button>
      <button type="button" className="button ghost field-skip" onClick={() => onSave(passStop(run))}>Leave it</button>
    </div>
    <p className="field-briefing-preview" id="field-reroll-how">One reroll per run replaces all three offers. Save it for any offer stop.</p>
    {/* The audit's phone overlap: the button pins to the thumb only once an offer is picked, so before that it sits under
        the three offers instead of over the third one's text. */}
    {selects && <button type="button" className={`button primary field-reward-accept${selected ? " pf-pinned-cta" : ""}`} onClick={takeSelected} disabled={!selected || !canAfford(run, selected)}>{selected
      ? `${kind === "vending" ? "Buy" : "Take"} ${selected.label}${selectedCost ? ` · ${run.hp - selectedCost} HP left` : ""}`
      : kind === "vending" ? "Pick a card" : "Pick a reward"} <span aria-hidden="true">→</span></button>}
  </>;
}
