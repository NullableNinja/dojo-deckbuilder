// The Card Forge's My cards screen (#forge/binder): every design kept on this device, without a limit. The Forge Five slots sit on top
// (filled, empty, or waiting for a Clearance Level), then the designs, sorted and filtered, 48 at a time. A design is
// opened by tapping its card, starred into the Forge Five with its ★ toggle, and removed with an Undo that waits in
// the card's place in the grid; focus moves to the next card, and back to the card when it is undone. Under each card its record strip (app/forge/forge-ledger.ts) opens its Performance Review. Binder tools export
// and import the binder as a file. While the binder is empty it offers the page's ways to start (`empty`).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CardFace } from "../cards/card-face";
import { DetailModal } from "../ui/detail-modal";
import { BINDER_MATCH, costOf, faceFor } from "./card-forge";
import { activeFive, arrangeBinder, BINDER_FILTERS, BINDER_SORTS, fiveEntries, GRID_CHUNK, serialLabel, type Binder, type BinderEntry, type BinderFilter, type BinderMeasures, type BinderSort, type Removal } from "./forge-binder";
import { allEditions, earnedStamps, fieldStrip, type ForgeLedger } from "./forge-ledger";
import { ForgePerformanceReview } from "./forge-review";
import "./forge-stamps.css";
import "./forge-record.css";
import { nextSlotLine, slotsLine, type ForgeSlots } from "./forge-five";
import { forgeReadiness } from "./forge-readiness";
import { FiveMatches } from "./forge-words";

type FiveSlotsProps = {
  binder: Binder;
  slots: ForgeSlots;
  onMove: (uid: string, step: -1 | 1) => void;
  onUnstar: (entry: BinderEntry) => void;
};

/** The Forge Five slots: filled ones in order (← → reorder them), empty ones, and the ones a level still has to open. */
function ForgeFiveSlots({ binder, slots, onMove, onUnstar }: FiveSlotsProps) {
  const five = fiveEntries(binder, slots.open);
  const next = nextSlotLine(slots);
  return <section className="forge-five" aria-labelledby="forge-five-title">
    <h3 id="forge-five-title"><span aria-hidden="true">★ </span>Your Forge Five <small>{slotsLine(five.length, slots)}{next ? ` · ${next}` : ""}</small></h3>
    <FiveMatches />
    <ol className="forge-five-slots">
      {slots.levels.map((level, index) => {
        const entry = five[index];
        if (index >= slots.open) return <li key={`slot-${index}`} className="forge-five-slot is-locked"><b>Slot {index + 1}</b><span>Opens at Clearance Level {level}</span></li>;
        if (!entry) return <li key={`slot-${index}`} className="forge-five-slot is-empty"><b>Slot {index + 1}</b><span>Empty: star a design</span></li>;
        return <li key={entry.uid} className="forge-five-slot is-filled">
          <b>Slot {index + 1}</b><span className="forge-five-name">{entry.design.name}</span>
          <span className="forge-five-tools">
            <button type="button" onClick={() => onMove(entry.uid, -1)} disabled={index === 0} aria-label={`Move ${entry.design.name} to slot ${index}`}>←</button>
            <button type="button" onClick={() => onMove(entry.uid, 1)} disabled={index === five.length - 1} aria-label={`Move ${entry.design.name} to slot ${index + 2}`}>→</button>
            <button type="button" onClick={() => onUnstar(entry)} aria-label={`Take ${entry.design.name} out of the Forge Five`}>☆</button>
          </span>
        </li>;
      })}
    </ol>
  </section>;
}

/** A focus request: `at` tells two requests for the same card apart. */
export type BinderFocus = { uid: string | null; at: number };

type BinderPanelProps = {
  binder: Binder;
  slots: ForgeSlots;
  openUid: string | null;
  pictures: Record<string, string>;
  ledger: ForgeLedger;
  removal: Removal | null;
  /** Where keyboard focus goes after a Remove or an Undo: a design's card, or the binder's heading (uid null). */
  focus: BinderFocus | null;
  onFocused: () => void;
  storedBytes: number;
  onOpen: (entry: BinderEntry) => void;
  /** `next`: the design shown after it (or before it, for the last), which takes focus. */
  onRemove: (entry: BinderEntry, next: string | null) => void;
  onUndo: () => void;
  onToggleFive: (entry: BinderEntry) => void;
  onMoveFive: (uid: string, step: -1 | 1) => void;
  onPlay: () => void;
  /** What an empty binder offers instead of the grid: the ways to make a first card. */
  empty: ReactNode;
  onExport: () => void;
  onImport: (file: File) => void;
};

/** Above this much binder text the tools show how much storage the binder uses. */
const METER_FROM_BYTES = 1_000_000;

/** Export and import, and the storage meter once the binder is large. */
function BinderTools({ empty, storedBytes, onExport, onImport }: { empty: boolean; storedBytes: number; onExport: () => void; onImport: (file: File) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  return <details className="forge-binder-tools-panel">
    <summary>Binder tools</summary>
    <p className="forge-hint">Export saves every design and your Forge Five as a file; pictures you uploaded stay on this device. Import adds a file's designs to this binder and skips any you already have.</p>
    {storedBytes >= METER_FROM_BYTES && <p className="forge-hint">Your binder uses {(storedBytes / 1_000_000).toFixed(1)} MB of this browser's storage. Export it to keep a copy.</p>}
    <div className="forge-binder-files">
      <button type="button" className="button ghost" onClick={onExport} disabled={empty}>Export binder</button>
      <button type="button" className="button ghost" onClick={() => fileRef.current?.click()}>Import a binder file</button>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) onImport(file); event.target.value = ""; }} />
    </div>
  </details>;
}

/**
 * What the player should know about a design before it plays: what a menu update changed on it (until it is opened),
 * and, when it cannot be dealt, why it sits out of the Market (app/forge/forge-readiness.ts).
 */
function BinderCardNotes({ entry, inFive }: { entry: BinderEntry; inFive: boolean }) {
  const readiness = forgeReadiness(entry.design, entry.uid);
  if (!entry.notice?.length && readiness.ready) return null;
  return <>
    {entry.notice?.length ? <p className="forge-binder-note" data-tone="ink"><b>Updated by the Forge:</b> {entry.notice.join(", ")}</p> : null}
    {!readiness.ready && <p className="forge-binder-note" data-tone="fix"><b>{inFive ? "Sits out of your Market:" : "Not ready to play:"}</b> {readiness.reasons.join(". ")}</p>}
  </>;
}

/** One design in the grid: open it, star it, remove it, and its record strip, which opens its Performance Review. */
function BinderCard({ entry, open, inFive, pictures, ledger, onOpen, onToggleFive, onRemove, onReview }: { entry: BinderEntry; open: boolean; inFive: boolean; pictures: Record<string, string>; ledger: ForgeLedger; onReview: (entry: BinderEntry) => void; onRemove: (entry: BinderEntry) => void } & Pick<BinderPanelProps, "onOpen" | "onToggleFive">) {
  const name = entry.design.name;
  const field = allEditions(ledger, entry.uid);
  const stamps = earnedStamps(field);
  return <li className={open ? "is-open" : ""}>
    <button type="button" className="forge-binder-card" data-uid={entry.uid} onClick={() => onOpen(entry)} aria-label={`${name}, ${serialLabel(entry.serial)}: open`}><CardFace card={faceFor(entry.design, pictures)} finish={entry.design.foil ? "foil" : "plain"} size="sm" /></button>
    <span className="forge-serial" aria-hidden="true">{serialLabel(entry.serial)}</span>
    <BinderCardNotes entry={entry} inFive={inFive} />
    {stamps.length > 0 && <span className="forge-binder-stamps">{stamps.slice(-2).map((stamp) => <span key={stamp.id} className="forge-pride-stamp" data-ink={stamp.ink}>{stamp.label}</span>)}</span>}
    <button type="button" className={`forge-field-strip${field ? " has-record" : ""}`} onClick={() => onReview(entry)} aria-label={`Performance review of ${name}: ${fieldStrip(field)}`}>{fieldStrip(field)}</button>
    <span className="forge-binder-tools">
      <button type="button" className={`forge-star${inFive ? " is-on" : ""}`} aria-pressed={inFive} onClick={() => onToggleFive(entry)} aria-label={`${name} in the Forge Five`}><span aria-hidden="true">{inFive ? "★" : "☆"}</span> Five</button>
      <button type="button" className="button ghost forge-binder-remove" onClick={() => onRemove(entry)} aria-label={`Remove ${name} from the binder`}>Remove</button>
    </span>
  </li>;
}

type BinderFocusInput = Pick<BinderPanelProps, "removal" | "focus" | "onFocused" | "onRemove"> & { designs: BinderEntry[]; count: number; shown: number };

/**
 * Where focus goes in My cards: to the card asked for, and after a removal to the card now in its place. A removed
 * design's Undo waits where it stood in the grid as shown, in view, where it was tapped.
 */
function useBinderFocus({ designs, count, shown, removal, focus, onFocused, onRemove }: BinderFocusInput) {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Where a removed design stood in the grid as shown: its Undo waits there, in view, where it was tapped.
  const [gone, setGone] = useState<{ uid: string; at: number } | null>(null);
  const undoHere = removal && gone?.uid === removal.entry.uid && count > 0 ? Math.min(gone.at, shown, designs.length) : -1;
  const undoHadFocus = useRef(false);
  const remove = (entry: BinderEntry) => {
    const at = designs.indexOf(entry);
    setGone({ uid: entry.uid, at });
    onRemove(entry, (designs[at + 1] ?? designs[at - 1])?.uid ?? null);
  };
  const focusCard = (uid: string | null) => {
    const card = uid ? sectionRef.current?.querySelector<HTMLElement>(`.forge-binder-card[data-uid="${uid}"]`) : null;
    const target = card ?? headingRef.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  };
  useEffect(() => {
    if (!focus) return;
    focusCard(focus.uid);
    onFocused();
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  // The Undo's time ran out while it had focus: focus goes to the card now in its place.
  useEffect(() => {
    if (removal || !undoHadFocus.current) return;
    undoHadFocus.current = false;
    focusCard(designs[Math.min(gone?.at ?? 0, designs.length - 1)]?.uid ?? null);
  }, [removal]); // eslint-disable-line react-hooks/exhaustive-deps
  return { sectionRef, headingRef, undoHere, undoHadFocus, remove };
}

export function ForgeBinderPanel(props: BinderPanelProps) {
  const { binder, slots, openUid, pictures, ledger, removal, focus, onFocused, storedBytes, onOpen, onRemove, onUndo, onToggleFive, onMoveFive, onPlay, empty, onExport, onImport } = props;
  const [sort, setSort] = useState<BinderSort>("newest");
  const [filter, setFilter] = useState<BinderFilter>("all");
  const [shown, setShown] = useState(GRID_CHUNK);
  const [reviewing, setReviewing] = useState<BinderEntry | null>(null);
  const measures: BinderMeasures = {
    cost: (entry) => costOf(entry.design),
    played: (entry) => { const field = allEditions(ledger, entry.uid); return field ? field.plays.you + field.plays.them : 0; },
    wins: (entry) => allEditions(ledger, entry.uid)?.playedWins ?? 0,
  };
  const designs = arrangeBinder(binder, filter, sort, measures, slots.open);
  // A card is starred when it is in an open slot: the cards that play, as the slots above show them.
  const starred = new Set(activeFive(binder, slots.open));
  const count = binder.designs.length;
  const { sectionRef, headingRef, undoHere, undoHadFocus, remove } = useBinderFocus({ designs, count, shown, removal, focus, onFocused, onRemove });
  const undoStrip = (Tag: "p" | "li") => removal && <Tag className="forge-undo" key={`undo-${removal.entry.uid}`} onFocus={() => { undoHadFocus.current = true; }} onBlur={() => { undoHadFocus.current = false; }}>
    <span>Removed {removal.entry.design.name}.</span> <button type="button" className="button ghost" onClick={onUndo} aria-label={`Undo: put ${removal.entry.design.name} back`}>Undo</button>
  </Tag>;
  const cards: ReactNode[] = designs.slice(0, shown).map((entry) => <BinderCard key={entry.uid} entry={entry} open={entry.uid === openUid} inFive={starred.has(entry.uid)} pictures={pictures} ledger={ledger} onOpen={onOpen} onToggleFive={onToggleFive} onRemove={remove} onReview={setReviewing} />);
  if (undoHere >= 0) cards.splice(undoHere, 0, undoStrip("li"));
  return <section ref={sectionRef} className="forge-binder" aria-labelledby="forge-binder-title">
    <h1 id="forge-binder-title" ref={headingRef} tabIndex={-1}>My cards <small>{count === 1 ? "1 card" : `${count} cards`}</small></h1>
    {undoHere < 0 && undoStrip("p")}
    <ForgeFiveSlots binder={binder} slots={slots} onMove={onMoveFive} onUnstar={onToggleFive} />
    {count === 0 ? <div className="forge-binder-empty">{empty}</div> : <>
      <div className="forge-binder-bar">
        <div className="forge-chips" role="group" aria-label="Show">
          {BINDER_FILTERS.map((option) => <button type="button" key={option.id} aria-pressed={filter === option.id} onClick={() => { setFilter(option.id); setShown(GRID_CHUNK); }}>{option.label}</button>)}
        </div>
        <label className="forge-binder-sort"><span>Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value as BinderSort)}>{BINDER_SORTS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      </div>
      {designs.length === 0 ? <p className="forge-hint">Nothing here yet. {filter === "five" ? "Star a design to add it to your Forge Five." : "Try another filter."}</p>
        : <ul className="forge-binder-grid">{cards}</ul>}
      {designs.length > shown && <button type="button" className="button ghost forge-binder-more" onClick={() => setShown((value) => value + GRID_CHUNK)}>Show more ({designs.length - shown} left)</button>}
      <button type="button" className="button ghost forge-binder-play" onClick={onPlay}>Test the binder on the mat ({Math.min(count, BINDER_MATCH.designs) === 1 ? "1 card" : `${Math.min(count, BINDER_MATCH.designs)} cards`}, {BINDER_MATCH.copies} copies each) <span aria-hidden="true">→</span></button>
    </>}
    <BinderTools empty={count === 0} storedBytes={storedBytes} onExport={onExport} onImport={onImport} />
    {reviewing && <ForgePerformanceReview entry={reviewing} ledger={ledger} onClose={() => setReviewing(null)} />}
  </section>;
}

/** Every open slot is filled: pick the card that makes room. One tap swaps; Escape or × keeps the five as they are. */
export function ForgeFiveSwapSheet({ binder, slots, incoming, onSwap, onClose }: { binder: Binder; slots: ForgeSlots; incoming: BinderEntry; onSwap: (out: BinderEntry) => void; onClose: () => void }) {
  const five = fiveEntries(binder, slots.open);
  const next = nextSlotLine(slots);
  return <DetailModal eyebrow={`Forge Five · ${slotsLine(five.length, slots)}`} title="Swap one out" accent="gold" onClose={onClose}>
    <p className="forge-hint">Every open slot is filled. Pick the card that makes room for {incoming.design.name}.{next ? ` ${next} opens another.` : ""}</p>
    <ul className="forge-swap-list">{five.map((entry, index) => <li key={entry.uid}><button type="button" className="button ghost" onClick={() => onSwap(entry)}><span>Slot {index + 1}</span> Swap out {entry.design.name}</button></li>)}</ul>
  </DetailModal>;
}
