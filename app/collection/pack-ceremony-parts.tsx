// The pack opening's parts (app/collection/pack-ceremony.tsx owns the beats and the state): the cards in reveal order,
// the eyebrow line, the modal behaviour (scroll lock, Escape, focus trap and focus return), the row of cards and the
// footer with its actions. Presentation only.
import { useEffect, type MutableRefObject, type ReactNode, type RefObject } from "react";
import type { RevealPlan, Teaser } from "../career/career";
import type { CardEntry } from "../shell/search";
import { returnFocusTarget } from "../ui/focus-return";
import { ceremonyKey } from "./pack-reading";

export type Slot = { card: CardEntry; teaser: Teaser | null; foil: boolean };
export type Phase = "sealed" | "dealt" | "summary";

const FOCUSABLE = "button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])";

/** The cards in reveal order, each with its teaser (if the plan teases it) and whether it is foil. */
export function slotsFor(cards: CardEntry[], plan: RevealPlan | undefined, foils: string[]): Slot[] {
  const byKey = new Map(cards.map((card) => [card.catalogId, card]));
  const ordered = plan ? plan.order.flatMap((entry) => byKey.has(entry.key) ? [{ card: byKey.get(entry.key)!, teaser: entry.teaser }] : []) : cards.map((card) => ({ card, teaser: null }));
  return ordered.map((slot) => ({ ...slot, foil: foils.includes(slot.card.catalogId) }));
}

/**
 * The line over the pack's name. A real pack names its series and where it stands (`Iron Wall · 18/62`), never the
 * filing: that the cards are already safe is said to screen readers and on the close button, not into the suspense
 * (design study W1-20).
 */
export function eyebrowFor({ mode, daily, packNumber, series }: { mode: "career" | "preview" | "loan"; daily: boolean; packNumber: number; series?: { name: string; owned: number; total: number } }) {
  if (daily) return "Card of the day · yours to keep";
  if (mode === "loan") return "For this bout only";
  if (mode !== "career") return `Preview only · pack ${packNumber}`;
  return series ? `${series.name} · ${series.owned}/${series.total}` : `Pack ${packNumber}`;
}

/** The close button's words: what leaving now does, by the kind of pack. */
export function closeLabel(mode: "career" | "preview" | "loan", daily: boolean) {
  if (mode === "loan") return "Skip, play without these cards";
  return mode === "career" || daily ? "Close, your cards are already in your collection" : "Close";
}

type ModalRefs = {
  dialogRef: RefObject<HTMLDivElement | null>;
  readingRef: MutableRefObject<number | null>;
  dossierShown: MutableRefObject<boolean>;
  stopReadingRef: MutableRefObject<() => void>;
  onDoneRef: MutableRefObject<() => void>;
  returnFocusRef: MutableRefObject<(() => HTMLElement | null) | undefined>;
  timers: MutableRefObject<number[]>;
};

/** Modal behaviour: scroll lock, Escape, focus trap, and focus back where the ceremony was started. Bound once. */
export function useCeremonyModal({ dialogRef, readingRef, dossierShown, stopReadingRef, onDoneRef, returnFocusRef, timers }: ModalRefs) {
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      // The Dossier on screen owns Escape and its own trap; while its card data loads, Escape cancels the read.
      const owner = ceremonyKey(event.key, readingRef.current, dossierShown.current);
      if (owner === "dossier" || owner === "none") return;
      if (owner === "cancel-read") { event.preventDefault(); stopReadingRef.current(); return; }
      if (owner === "close") { event.preventDefault(); onDoneRef.current(); return; }
      const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKeyDown);
    const pending = timers.current;
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      pending.forEach((timer) => window.clearTimeout(timer));
      returnFocusTarget(opener, () => returnFocusRef.current?.() ?? null)?.focus({ preventScroll: true });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

type RowProps = {
  slots: Slot[];
  flipped: ReadonlySet<number>;
  turning: ReadonlySet<number>;
  spotlight: number | null;
  /** A real pack's new cards wear "New" (not a loan, not the Card of the Day). */
  showNew: boolean;
  face: (card: CardEntry) => ReactNode;
  /** The card's art alone, for the phone's square reveal strip. */
  art?: (card: CardEntry) => string | null;
  cardLabel: (slot: Slot, index: number) => string;
  tapCard: (index: number) => void;
};

/** The dealt cards: each one a button that flips it face down, or reads it face up. */
export function PackCardRow({ slots, flipped, turning, spotlight, showNew, face, art, cardLabel, tapCard }: RowProps) {
  return <ol className={`pack-row${art ? " has-art" : ""}`} style={{ ["--count" as string]: slots.length }}>
    {slots.map((slot, index) => {
      const up = flipped.has(index);
      const artUrl = art?.(slot.card);
      const classes = ["pack-card", up ? "is-up" : "is-down", turning.has(index) ? "is-turning" : "", slot.teaser && !up ? `is-teased glow-${slot.teaser.glow}` : "", slot.foil && up ? "is-foil" : "", spotlight === index ? "is-spotlit" : ""].filter(Boolean).join(" ");
      return <li key={slot.card.catalogId} className={classes} style={{ ["--i" as string]: index }}>
        <button type="button" className="pack-card-button" data-index={index} aria-label={cardLabel(slot, index)} onClick={() => tapCard(index)}>
          <span className="pack-card-inner">
            <span className="pack-card-back" aria-hidden="true"><b>Paper-Fu</b><small>Department issue</small></span>
            {up && face(slot.card)}
            {up && artUrl && <img className="pack-card-front pack-card-art" src={artUrl} alt="" loading="lazy" decoding="async" />}
            {up && slot.foil && <span className="foil-sheen pack-card-foil" aria-hidden="true" />}
          </span>
        </button>
        {slot.teaser && !up && <span className="pack-card-tag" aria-hidden="true">Something good</span>}
        {up && showNew && <span className="pack-card-new" aria-hidden="true">New</span>}
        {up && slot.foil && <span className="foil-badge pack-card-foil-badge" aria-hidden="true">Foil</span>}
      </li>;
    })}
  </ol>;
}

type FooterProps = {
  phase: Phase;
  /** Tears the sealed pack: the footer's primary while it is sealed, under the thumb. */
  onTear: () => void;
  footNote: string;
  /** Tickets left, shown on a real pack's summary; null hides the count. */
  ticketsLeft: number | null;
  faceDown: number;
  canKeepGoing: boolean;
  loan: boolean;
  onRevealAll: () => void;
  onKeepGoing?: () => void;
  onDone: () => void;
};

/** The footer: where the reveal stands, then Tear it open, Reveal all, Open another pack, and Done. Leaving early is the
 *  head's close button, so the thumb zone never holds a full-width Close (design study W1-20). */
export function PackCeremonyFooter({ phase, footNote, ticketsLeft, faceDown, canKeepGoing, loan, onTear, onRevealAll, onKeepGoing, onDone }: FooterProps) {
  return <footer className="pack-ceremony-actions">
    <span>{footNote}{ticketsLeft !== null && phase === "summary" && <> · <b className="pack-ceremony-tickets">{ticketsLeft} {ticketsLeft === 1 ? "ticket" : "tickets"} {onKeepGoing ? "left" : "saved for the Pack Counter"}</b></>}</span>
    <div>
      {phase === "sealed" && <button type="button" className="button primary pack-tear" onClick={onTear}>Tear it open</button>}
      {phase === "dealt" && faceDown > 0 && <button type="button" className="button ghost" onClick={onRevealAll}>Reveal all</button>}
      {phase === "summary" && canKeepGoing && <button type="button" className="button primary" onClick={onKeepGoing}>Open another for 1 ticket <span aria-hidden="true">→</span></button>}
      {phase === "summary" && <button type="button" className={`button ${canKeepGoing ? "ghost" : "primary"}`} onClick={onDone}>{loan ? "To the mat" : "Done"}</button>}
    </div>
  </footer>;
}
