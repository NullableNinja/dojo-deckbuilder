// The phone mat's hand as a plain list sheet: every card, whether it can be played now (with a preview of what it
// would do) or why not, for players who would rather read than fan the cards.
import { useId, useRef } from "react";
import { useModalDialog } from "../ui/modal-dialog";
import { hpText } from "./mat-parts";
import { liftedWhy } from "./phone-hand-card";
import type { PhoneHand } from "./phone-mat";
import type { HandWhy } from "./why-chip";

export function PhoneHandList({ hand, why, open, onClose, readOnly }: {
  hand: PhoneHand;
  why: HandWhy;
  open: boolean;
  onClose: () => void;
  readOnly: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  useModalDialog(dialog, open);
  return <dialog ref={dialog} className="pm-hand-list" aria-labelledby={title} onClose={onClose}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    {open && <div className="pm-hand-list__body">
      <header><div><h2 id={title}>Your hand</h2><p>{hand.cards.length} cards · {readOnly ? "Auto has the seat" : hand.heading}</p></div>
        <button type="button" className="button ghost" onClick={onClose} autoFocus>Done</button></header>
      {hand.cards.length ? <ul>
        {hand.cards.map((card) => {
          const playable = !readOnly && hand.enabled(card);
          const preview = playable ? hand.preview(card) : null;
          const action = hand.hint(card) ?? "Play";
          return <li key={card.instanceId} className={playable ? "is-playable" : undefined}>
            <div><b>{card.name}</b><small>{[card.subtype || card.cardType, card.zone && card.zone !== "—" ? card.zone : null].filter(Boolean).join(" · ")}</small>
              <p>{readOnly ? "Read-only while Auto plays." : playable ? preview ? `Available · ${hpText(preview) ?? preview.headline}` : "Available" : liftedWhy(card, why(card.instanceId))}</p></div>
            {playable && <button type="button" className="button ghost" onClick={() => { hand.select(card.instanceId!); onClose(); }} aria-label={`Select ${card.name} to ${action.toLowerCase()}`}>Select</button>}
          </li>;
        })}
      </ul> : <p className="pm-hand-list__empty">No cards in hand.</p>}
    </div>}
  </dialog>;
}
