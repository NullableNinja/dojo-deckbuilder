// Offer cards and Office Incident choices, shared by the Corporate Ladder (app/ladder/ladder-page.tsx) and Story Mode
// (app/story-space.tsx). Presentation only: the offers and choices are dealt by the run modules.
import { artistUrl } from "../cards/card-art";
import { SECOND_PRINTING_RUNTIME_CARDS } from "../cards/runtime-card-index.ts";
import type { Offer } from "./run-kit";
import "./run-kit.css";

/** The cards a run deals, for their pictures (an offer names a card by catalog ID). */
const BY_ID = new Map(SECOND_PRINTING_RUNTIME_CARDS.map((card) => [card.catalogId, { ...card, edition: "second-printing" }]));

type OfferProps = { offer: Offer; disabled?: boolean; disabledText?: string; selected?: boolean; onTake: () => void };

/** One offer as a card-shaped button: its cost (or why it cannot be taken), its art, its name and what it does. */
export function OfferButton({ offer, disabled = false, disabledText, selected, onTake }: OfferProps) {
  const art = offer.catalogId ? BY_ID.get(offer.catalogId) ?? null : null;
  const url = art ? artistUrl(art) : undefined;
  return <button type="button" className={`field-offer is-${offer.boon}`} onClick={onTake} disabled={disabled} aria-pressed={selected}>
    {offer.cost ? <span className="field-offer-cost">{disabled ? `Needs more than ${offer.cost} HP` : `Costs ${offer.cost} HP`}</span> : disabled && disabledText ? <span className="field-offer-cost">{disabledText}</span> : null}
    {url ? <img src={url} alt="" loading="lazy" /> : <span className="field-offer-mark" aria-hidden="true">✦</span>}
    <b>{offer.label}</b><span>{offer.text}</span>
  </button>;
}

/** An offer as an item of a list of offers. */
export const OfferCard = (props: OfferProps) => <li><OfferButton {...props} /></li>;

/** `disabled`: the run cannot take it now (on the Ladder, it costs more Petty Cash than the run holds). */
type IncidentChoice = { label: string; summary: string; disabled?: boolean };

/** An Office Incident's choices: each a button with what it does in words; one that cannot be taken says why. */
export function IncidentChoices({ choices, onChoose, disabledText }: { choices: IncidentChoice[]; onChoose: (index: number) => void; disabledText?: string }) {
  return <ul className="field-choices">{choices.map((choice, index) => <li key={`${choice.label}-${index}`}>
    <button type="button" className="field-choice" disabled={choice.disabled} onClick={() => onChoose(index)}>
      <b>{choice.label}</b><span>{choice.summary}</span>
      {choice.disabled && disabledText && <small className="field-choice-note">{disabledText}</small>}
    </button>
  </li>)}</ul>;
}
