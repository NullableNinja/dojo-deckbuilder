// "Your cards were reprinted": a light, one-time note. Some cards a player already owned now carry new names (same
// catalog number, same copies, stamps and foils). The note lists them once, the first time Home is quiet after the
// collection migration, and the Collection keeps a quiet "Reprinted cards (N)" link to the same list. The bookkeeping
// is app/cards/reprinted-cards-data.ts; names come only from its reprints file, never from the card data.
//
//   When: on Home, in view, with nothing holding the shell (a match, a tour, a pack opening, any dialog), and only
//   after the unlock reveal (app/play/mode-reveal-stage.tsx) has nothing left to show: the reveal wins, this waits.
//   Who: a career this device moved to one collection that owns renamed cards. A new recruit's standard cards are
//   the current ones too, but the old names never meant anything to them, so they never see it.
//   Closing it any way (Got it, the ✕, Escape, the scrim), leaving Home or leaving the page marks it read, on every
//   device the save travels to, so it is shown once.
//   The sheet is the shared file sheet (app/ui/file-sheet.tsx): a labelled modal dialog with the focus trap, Escape and
//   focus returned to its opener. It fades in calmly, and simply appears under reduced motion.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FileSheet } from "../ui/file-sheet";
import { useRevealsOwed } from "../play/mode-reveal-stage";
import {
  listOffered, migratedHere, noteMayStart, noteOwed, reprintedOwned, REPRINTS_SEEN_RECORD, reprintsSeenRecord, SEEN,
  type ReprintedCard, type ReprintRecord,
} from "./reprinted-cards-data";
import { onSaveChange, saveStorage } from "../platform/save-store";
import { shellBusyReason, subscribeShellBusy } from "../shell/shell-busy";
import type { SiteRoute } from "../shell/routing";
import { useCareer } from "../career/use-career";
import "./reprinted-cards.css";

// The record as this device holds it, shared by the Home note and the Collection link (read on first use).
const readRecord = () => reprintsSeenRecord.peek();
let current: ReprintRecord | null | undefined;
const listeners = new Set<() => void>();
const setRecord = (next: ReprintRecord | null) => { current = next; for (const listener of [...listeners]) listener(); };
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  // Another copy's record (a save file, the cloud) replaces this one when it arrives.
  const stop = onSaveChange((change) => { if (change.name === REPRINTS_SEEN_RECORD) setRecord(readRecord()); });
  return () => { listeners.delete(listener); stop(); };
};
const getRecord = () => (current === undefined ? (current = readRecord()) : current);
const useReprintRecord = () => useSyncExternalStore(subscribe, getRecord, getRecord);
/** The note has been read: here, and wherever the save travels. */
const markSeen = () => {
  if (getRecord()?.seen) return;
  setRecord(SEEN);
  reprintsSeenRecord.write(SEEN); // false when storage is blocked: kept for this visit
};

/** The renamed cards this career owns (none without a career: "everything", or no storage), and whether the note is
 *  for this player at all. */
function useReprinted(): { cards: ReprintedCard[]; migrated: boolean } | null {
  const career = useCareer();
  const state = career.status === "career" || career.status === "read-only" ? career.state : null;
  return useMemo(() => (state ? { cards: reprintedOwned(state), migrated: migratedHere(saveStorage) } : null), [state]);
}

/** How long Home must stay quiet before the note opens: a little longer than the reveal's beat, so it never races it. */
const QUIET_BEAT = 900;

/** The one-time note on Home. Mounted once in the shell, beside the unlock reveal. */
export function ReprintedCardsMount({ route }: { route: SiteRoute }) {
  const career = useCareer();
  const reprinted = useReprinted();
  const record = useReprintRecord();
  const revealsOwed = useRevealsOwed();
  const [open, setOpen] = useState(false);
  const owed = career.status === "career" && reprinted !== null && noteOwed(record, reprinted.cards.length, reprinted.migrated);
  const onHome = route.page === "home";
  const revealsOwedRef = useRef(revealsOwed);
  revealsOwedRef.current = revealsOwed;

  // Open when Home has been quiet for a beat, in view, and the unlock reveal has nothing left to show.
  useEffect(() => {
    if (open || !owed || !onHome) return;
    let quietSince: number | null = null;
    const check = () => {
      const quiet = noteMayStart({ onHome: true, visible: document.visibilityState === "visible", busy: shellBusyReason(document), revealsOwed: revealsOwedRef.current });
      if (!quiet) { quietSince = null; return; }
      quietSince ??= performance.now();
      if (performance.now() - quietSince >= QUIET_BEAT) setOpen(true);
    };
    check();
    const poll = window.setInterval(check, 250);
    const stop = subscribeShellBusy(check);
    return () => { window.clearInterval(poll); stop(); };
  }, [open, owed, onHome]);

  // Shown once: leaving Home closes the note and counts it read rather than carrying it over the next page, and so
  // does leaving the page while it is open (a reload never brings it back; the Collection keeps the list). It is
  // marked read on the way out, not on opening, because the shell unmounts this note once it has been read.
  const close = () => { setOpen(false); markSeen(); };
  useEffect(() => { if (open && !onHome) close(); }, [open, onHome]);
  useEffect(() => {
    if (!open) return;
    window.addEventListener("pagehide", markSeen);
    return () => window.removeEventListener("pagehide", markSeen);
  }, [open]);

  if (!reprinted?.cards.length) return null;
  // It opens by itself on a quiet Home, with no tap: an entry pushed then is one Chrome on Android may skip on Back.
  return <ReprintedCardsSheet open={open} cards={reprinted.cards} onClose={close} backCloses={false} />;
}

/** The Collection's quiet way back to the list: "Reprinted cards (N)", only when there are some. */
export function ReprintedCardsLink({ className = "" }: { className?: string }) {
  const reprinted = useReprinted();
  const record = useReprintRecord();
  const [open, setOpen] = useState(false);
  if (!reprinted || !listOffered(record, reprinted.cards.length, reprinted.migrated)) return null;
  return <>
    <button type="button" className={`text-link reprint-link${className ? ` ${className}` : ""}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>Your renamed cards ({reprinted.cards.length})</button>
    <ReprintedCardsSheet open={open} cards={reprinted.cards} onClose={() => { setOpen(false); markSeen(); }} />
  </>;
}

/** The sheet: what changed, then every renamed card as "Old name → New name". */
function ReprintedCardsSheet({ open, cards, onClose, backCloses = true }: { open: boolean; cards: readonly ReprintedCard[]; onClose: () => void; backCloses?: boolean }) {
  return <FileSheet open={open} onClose={onClose} className="reprint-sheet" backCloses={backCloses} eyebrow={`${cards.length} ${cards.length === 1 ? "card" : "cards"} renamed`} title="Your cards were reprinted" doneLabel="Got it" donePrimary>
    <p className="reprint-intro">Some of your cards have new names. Same catalog number, same copies, stamps and foils.</p>
    <ul className="reprint-list" aria-label="Renamed cards">
      {cards.map((card) => <li key={card.catalogId} className="reprint-row">
        <span className="reprint-from">{card.from}</span>
        <span className="reprint-arrow" aria-hidden="true">→</span>
        <span className="sr-only">, now </span>
        <span className="reprint-to">{card.to}</span>
      </li>)}
    </ul>
  </FileSheet>;
}
