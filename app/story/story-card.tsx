// Cards in Story Mode v2 offers and on the bout card (SM2-163, SM2-164, SM2-165): the whole card, one per page, with
// its rules text printed as text (never clipped by a thumbnail), a tap that only inspects, and Take as its own button.
// The card's facts come from the Second Printing game data Story Mode deals, through app/story/story-assets.ts; nothing here decides rules.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useModalDialog } from "../ui/modal-dialog";
import { sagaCardArt, sagaCardFacts, useSagaCardText, type SagaCardFacts } from "./story-assets";

/** The card as a picture: its printed art when the catalog has it, else a paper card with its name and type. */
export function SagaCardPicture({ id, facts = sagaCardFacts(id) }: { id: string; facts?: SagaCardFacts }) {
  const art = sagaCardArt(id);
  return <span className="saga-card-picture">
    {art ? <img src={art} alt="" loading="lazy" decoding="async" draggable={false} />
      : <span className="saga-card-blank" aria-hidden="true"><b>{facts.name}</b><small>{facts.typeLine}</small></span>}
  </span>;
}

/** The card's facts as text: type, cost, Focus, zone and timing, then the rules text in full and the flavour. */
export function SagaCardText({ facts }: { facts: SagaCardFacts }) {
  return <div className="saga-card-text">
    <span className="saga-eyebrow">{facts.typeLine}</span>
    <h3>{facts.name}</h3>
    {facts.stats.length > 0 && <ul className="saga-card-stats">{facts.stats.map((stat) => <li key={stat.label}><small>{stat.label}</small><b>{stat.value}</b></li>)}</ul>}
    {facts.rules && <p className="saga-card-rules">{facts.rules}</p>}
    {facts.flavor && <p className="saga-card-flavor">{facts.flavor}</p>}
  </div>;
}

/** A card blown up over everything, for reading: the picture and the text side by side (stacked on a phone). */
export function SagaCardInspect({ id, onClose, children }: { id: string; onClose: () => void; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useSagaCardText();
  const facts = sagaCardFacts(id);
  useModalDialog(ref, true);
  useEffect(() => { ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(); }, []);
  return <dialog ref={ref} className="saga-sheet saga-card-inspect tone-paper" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="saga-sheet-paper">
      <span id={titleId} className="sr-only">{`${facts.name}: the whole card`}</span>
      <div className="saga-card-inspect-body"><SagaCardPicture id={id} facts={facts} /><SagaCardText facts={facts} /></div>
      <div className="saga-sheet-actions">{children}<button type="button" className="saga-ghost" data-autofocus="" onClick={onClose}>Close</button></div>
    </div>
  </dialog>;
}

type CardOffer = { key: string | number; cardId: string; take?: { label: string; terms?: string[]; disabled?: string | null; onTake: () => void } };

/**
 * Cards offered one per page (a snap-scrolled row: swipe, or the page buttons), each with its whole face and text.
 * A tap on the card inspects it; Take is a separate button, so one stray tap never takes a card.
 */
export function SagaCardPages({ offers, label, autoFocus = false }: { offers: CardOffer[]; label: string; autoFocus?: boolean }) {
  const [page, setPage] = useState(0);
  const [inspect, setInspect] = useState<string | null>(null);
  const row = useRef<HTMLDivElement>(null);
  useSagaCardText();
  const go = (to: number) => {
    const next = Math.max(0, Math.min(offers.length - 1, to));
    setPage(next);
    const target = row.current?.children[next] as HTMLElement | undefined;
    row.current?.scrollTo({ left: target ? target.offsetLeft - row.current.offsetLeft : 0, behavior: "auto" });
  };
  const inspected = offers.find((offer) => offer.cardId === inspect);
  // First focus goes to the first card the player can take: a choice, never Inspect (A11Y-D27). Inspect only when no
  // card offers a Take.
  const firstTake = offers.findIndex((offer) => offer.take && !offer.take.disabled);
  return <section className="saga-card-pages" aria-label={label}>
    <div className="saga-card-row" ref={row} onScroll={(event) => {
      const box = event.currentTarget;
      const at = Math.round(box.scrollLeft / Math.max(1, box.clientWidth));
      if (at !== page) setPage(Math.max(0, Math.min(offers.length - 1, at)));
    }}>
      {offers.map((offer, at) => {
        const facts = sagaCardFacts(offer.cardId);
        return <article key={offer.key} className="saga-card-page" aria-label={`${facts.name}, card ${at + 1} of ${offers.length}`}>
          <button type="button" className="saga-card-look" onClick={() => setInspect(offer.cardId)} aria-label={`Inspect ${facts.name}`} data-autofocus={autoFocus && firstTake < 0 && at === 0 ? "" : undefined}>
            <SagaCardPicture id={offer.cardId} facts={facts} />
          </button>
          <SagaCardText facts={facts} />
          {offer.take && <button type="button" className="saga-primary saga-card-take" disabled={Boolean(offer.take.disabled)} onClick={offer.take.onTake} data-autofocus={autoFocus && at === firstTake ? "" : undefined}>
            <span>{offer.take.label}</span>
            {(offer.take.terms?.length || offer.take.disabled) && <small>{offer.take.disabled ?? offer.take.terms!.join(" · ")}</small>}
          </button>}
        </article>;
      })}
    </div>
    {offers.length > 1 && <nav className="saga-card-nav" aria-label="Cards">
      <button type="button" className="saga-ghost" onClick={() => go(page - 1)} disabled={page === 0} aria-label="Previous card">‹</button>
      <span aria-live="polite"><span className="sr-only">Card </span>{page + 1} of {offers.length}</span>
      <button type="button" className="saga-ghost" onClick={() => go(page + 1)} disabled={page === offers.length - 1} aria-label="Next card">›</button>
    </nav>}
    {inspected && <SagaCardInspect id={inspected.cardId} onClose={() => setInspect(null)}>
      {inspected.take && !inspected.take.disabled && <button type="button" className="saga-primary" onClick={() => { setInspect(null); inspected.take!.onTake(); }}>{inspected.take.label}</button>}
    </SagaCardInspect>}
  </section>;
}
