// The mat's decision sheet for the human seat, with the order questions put together: when a card asks for the bottom
// of the deck "in your choice of order" with three or more cards left, the player orders them on one sheet instead of
// answering one question per card. Presentation only: the engine still asks one card at a time, and Done answers
// those questions in the player's order. Auto never sees this sheet; it answers the engine's questions itself.

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { artistUrl } from "../cards/card-art";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { type EngineGame, type EnginePending } from "./engine-session.ts";
import { findInstance, type PreviewLine } from "./mat-view.ts";
import { CardPicture, type MatCard } from "./mat-parts";
import { ChoiceDialog } from "./mat-choice-dialog";
import { decisionSourceId, orderAnswers, orderQuestionCards } from "./order-question.ts";
import { useSheetTabTrap } from "./sheet-tab-trap";
import "./mat-order-sheet.css";

/** Fewer cards than this left to order and the plain sheet asks (with two, one answer settles both). */
const ORDER_SHEET_FROM = 3;
type SheetProps = { game: EngineGame; pending: EnginePending; zones: PreviewLine["zones"] | null; onChoose: (optionId: string) => void; onAuto?: () => void };

/**
 * The decision sheet the mat shows. It stays mounted while the engine asks an order's questions one by one, answering
 * each from the order the player set (the sheet is hidden meanwhile), and falls back to the plain sheet for anything else.
 */
export function DecisionSheet(props: SheetProps) {
  const { pending, onChoose } = props;
  const queued = useRef<string[]>([]);
  // The question last answered from the queue: an effect that runs twice for one question (React's strict mode) answers once.
  const answered = useRef<EnginePending | null>(null);
  const left = orderQuestionCards(pending);
  const next = left && queued.current.find((id) => left.includes(id));
  useEffect(() => {
    if (answered.current === pending) return;
    if (!next) { queued.current = []; return; }
    answered.current = pending;
    queued.current = queued.current.slice(queued.current.indexOf(next) + 1);
    onChoose(next);
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps
  if (next) return null;
  if (left && left.length >= ORDER_SHEET_FROM) {
    return <OrderSheet {...props} left={left} onDone={(order) => { const [first, ...rest] = orderAnswers(order, left); queued.current = rest; onChoose(first); }} />;
  }
  return <ChoiceDialog {...props} />;
}

/**
 * "Put these in order": the player taps the cards from the very bottom up (each wears its place), Undo takes the last
 * tap back, and Done is ready once only one card is left (it goes on top of the others). Arrow keys move between the
 * cards and Enter or Space picks one; Tab stays inside, as on every mat sheet.
 */
function OrderSheet({ game, pending, left, onDone, onAuto }: SheetProps & { left: string[]; onDone: (order: string[]) => void }) {
  const sheetRef = useRef<HTMLElement>(null);
  const [order, setOrder] = useState<string[]>([]);
  useSheetTabTrap(sheetRef);
  useEffect(() => { sheetRef.current?.querySelector<HTMLButtonElement>(".qd-order__card")?.focus(); }, []);
  const sourceId = decisionSourceId(pending);
  const source = sourceId ? findInstance(game, sourceId) : null;
  const labelOf = (id: string) => pending.options.find((option) => option.id === id)?.label ?? findInstance(game, id)?.name ?? "Card";
  const ready = order.length >= left.length - 1;
  const pick = (id: string) => setOrder((current) => current.includes(id) ? current : [...current, id]);
  // Undo disables itself as the order empties; focus moves to the first card first, so it never drops to the page.
  const undo = () => {
    if (order.length <= 1) sheetRef.current?.querySelector<HTMLButtonElement>(".qd-order__card")?.focus();
    setOrder((current) => current.slice(0, -1));
  };
  const moveFocus = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const cards = [...(sheetRef.current?.querySelectorAll<HTMLButtonElement>(".qd-order__card") ?? [])];
    cards[(cards.indexOf(event.currentTarget) + step + cards.length) % cards.length]?.focus();
  };
  const place = (index: number) => index === 0 ? "very bottom" : index === left.length - 1 ? "top of them" : `${ordinal(index + 1)} from the bottom`;
  return <div className="qd-choice" role="presentation">
    <section ref={sheetRef} className="qd-choice__sheet tone-ink qd-order" role="dialog" aria-modal="true" aria-labelledby="qd-order-title" aria-describedby="qd-order-prompt">
      <header className="qd-choice__head">
        {source && <span className="qd-choice__source"><img src={artistUrl(source as MatCard) ?? cardPlaceholderUrl} alt="" /></span>}
        <div>{source && <span className="qd-order__eyebrow">{source.name}</span>}<h2 id="qd-order-title">Put these in order</h2>
          <p id="qd-order-prompt">{source ? `${source.name}: tap` : "Tap"} the cards from the very bottom of your deck up. The last one left goes on top of them.</p></div>
      </header>
      <ol className="qd-order__cards" aria-label="Cards to order">{left.map((id) => {
        const card = findInstance(game, id);
        const at = order.indexOf(id);
        return <li key={id}><button type="button" className="qd-order__card" aria-pressed={at >= 0} onClick={() => pick(id)} onKeyDown={moveFocus}
          aria-label={`${labelOf(id)}${at >= 0 ? `: ${place(at)}` : ""}`}>
          {card && <span className="qd-order__art"><CardPicture card={card} /></span>}
          <b>{labelOf(id)}</b>
          {at >= 0 && <em className="qd-order__badge" aria-hidden="true"><b>{at + 1}</b>{at === 0 && <small>Bottom</small>}</em>}
        </button></li>;
      })}</ol>
      <p className="qd-order__status" role="status">{ready ? `Ready: ${[...order, ...left.filter((id) => !order.includes(id))].map(labelOf).join(", then ")}, bottom to top.` : `${order.length} of ${left.length - 1} placed.`}</p>
      <footer className="qd-choice__secondary">
        {onAuto && <button type="button" className="qd-choice__auto" onClick={onAuto}>Let Auto play<small>Auto decides this and plays on</small></button>}
        <button type="button" onClick={undo} disabled={!order.length}>Undo</button>
        <button type="button" className="qd-order__done" onClick={() => onDone(order)} disabled={!ready}>Done</button>
      </footer>
    </section>
  </div>;
}

const ordinal = (n: number) => `${n}${n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : n % 10 === 1 && n % 100 !== 11 ? "st" : "th"}`;
