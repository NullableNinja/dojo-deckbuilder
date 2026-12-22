// Term chips (docs/design/pages/design.md §4, T1-T6; app-feel term-info decision A11Y-D24): a defined word anywhere in
// the game reads as plain text, and an ⓘ chip beside it opens the word's Field Manual note: the term, its one-line gist,
// the Manual tab it lives in, and Open for the full entry. A dotted word read as a web link on a phone; a chip reads as
// a control, and a screen reader no longer hears "button" halfway through a sentence.
//
//   T1  Only the first use in a <TermScope> (a panel, a card) gets a chip; later uses are plain words.
//   T2  The note shows the gist only; Open goes to the whole entry (#manual/<tab>/<id>).
//   T3  Not modal: the page keeps running behind it; a tap elsewhere closes it; Escape closes it and returns focus.
//   T4  The chip is a real <button> named "About <term>" with aria-expanded / aria-controls; its hit area is 44px.
//   T6  On a desktop the note is a slip beside the chip, never under the top bar or the bottom bar; on a touch phone
//       it is a sheet above the thumb bar (at the foot of a dialog the chip sits in), and focus moves into it.
//
// Placement: <Term> puts its chip after its words, so it goes where a line ends (a receipt row, a stats row, a label).
// Running text names a term plainly and puts <TermChips> under the paragraph: a chip never sits mid-line, where its
// hit area would cover a link on the line above or below.
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { manualEntry, MANUAL_TABS } from "../learn/field-manual";
import { navigate } from "../shell/routing";
import { placeSlip, type SlipPlace as Place } from "./term-place.ts";
import { claimTerm, releaseTerm, type TermClaims } from "./term-claims.ts";
import "./term.css";

type Entry = NonNullable<ReturnType<typeof manualEntry>>;

/** Which entries a scope has already given a chip: the first use to claim an id keeps it while it is mounted. */
const ScopeContext = createContext<TermClaims | null>(null);

/** A panel (a page tab, a card, a sheet) inside which each term gets one chip. */
export function TermScope({ children }: { children: ReactNode }) {
  const claims = useRef<TermClaims>(new Map());
  return <ScopeContext.Provider value={claims.current}>{children}</ScopeContext.Provider>;
}

/** What a scope underlines once: an entry, or one part of it ("merit/timesheet"), so two parts of one entry each keep their own. */
const termKey = (entry: ReturnType<typeof manualEntry>, id: string) => (entry ? (entry.part ? `${entry.id}/${entry.part}` : entry.id) : id);

/** True for the first use of `id` in its scope (always true outside a scope), decided at commit (app/ui/term-claims.ts):
 * a claim made while rendering would outlive a render that was thrown away. */
function useFirstUse(id: string) {
  const claims = useContext(ScopeContext);
  const key = useId();
  const [first, setFirst] = useState(!claims);
  useLayoutEffect(() => {
    if (!claims) return undefined;
    setFirst(claimTerm(claims, id, key));
    return () => releaseTerm(claims, id, key);
  }, [claims, id, key]);
  return first;
}

/** A defined term's words, then its chip. Put it where the line ends; an unknown id, or a repeat in its scope, is plain. */
export function Term({ id, children }: { id: string; children: ReactNode }) {
  const entry = manualEntry(id);
  const first = useFirstUse(termKey(entry, id));
  if (!entry || !first) return <>{children}</>;
  return <>{children}<TermInfo entry={entry} variant="icon" /></>;
}

/** The terms a paragraph names, as a row of chips under it (each a term the scope has not given a chip yet). */
export function TermChips({ ids }: { ids: readonly string[] }) {
  return <div className="term-chips">{ids.map((id) => <TermChip key={id} id={id} />)}</div>;
}

function TermChip({ id }: { id: string }) {
  const entry = manualEntry(id);
  const first = useFirstUse(termKey(entry, id));
  return entry && first ? <TermInfo entry={entry} variant="chip" /> : null;
}

const HOVER_DELAY = 320;
const cssPixels = (name: string) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
/** A touch phone gets the note as a sheet above the thumb bar; a mouse gets the slip beside the chip. */
const wantsSheet = () => window.matchMedia("(pointer: coarse)").matches;

/** The nearest box that scrolls `element` (a dialog's body, a screen's body), else the page. */
function scrollerOf(element: HTMLElement): Element {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return document.scrollingElement ?? document.documentElement;
}

/** Scrolls the ⓘ's line up clear of the sheet it opened, so the note never covers the words it explains. The sheet's
 * top is read without its entrance slide (a translateY). A line at the very end of its scroller (the Stats sheet's last
 * words) gets room first: the scroller's foot grows while the note is open. Returns the undo. */
function liftAboveSheet(chip: HTMLElement, sheet: HTMLElement): () => void {
  const transform = getComputedStyle(sheet).transform;
  const slide = new DOMMatrixReadOnly(transform === "none" ? undefined : transform).m42;
  const overlap = chip.getBoundingClientRect().bottom + 12 - (sheet.getBoundingClientRect().top - slide);
  if (overlap <= 0) return () => undefined;
  const scroller = scrollerOf(chip) as HTMLElement;
  const room = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
  const padding = scroller.style.paddingBottom;
  if (room < overlap) scroller.style.paddingBottom = `${parseFloat(getComputedStyle(scroller).paddingBottom) + overlap - room}px`;
  scroller.scrollBy({ top: overlap, behavior: "instant" });
  return () => { scroller.style.paddingBottom = padding; };
}

/** While the note is open: Escape closes it and returns focus to the chip, a press outside closes it (focus back on the
 * chip when it was in the note), and scrolling or
 * resizing re-places it. */
function useOpenNote(open: boolean, refs: { button: RefObject<HTMLButtonElement | null>; note: RefObject<HTMLDivElement | null> }, close: (returnFocus: boolean) => void, measure: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); } };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      // Focus that was in the note (a phone sheet takes it) goes back to the ⓘ rather than dropping to the page.
      if (!refs.note.current?.contains(target) && !refs.button.current?.contains(target)) close(Boolean(refs.note.current?.contains(document.activeElement)));
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", measure, { capture: true, passive: true }); // capture: a screen body's scroll counts (app/ui/page-scroll.ts)
    window.addEventListener("resize", measure);
    return () => { document.removeEventListener("keydown", onKey, true); document.removeEventListener("pointerdown", onDown); window.removeEventListener("scroll", measure, { capture: true }); window.removeEventListener("resize", measure); };
  }, [open, close, measure, refs.button, refs.note]);
}

/** Where a slip goes beside its chip (T6). Inside a dialog that sets its own containing block (a transform), "fixed"
 * counts from the dialog, so the slip's real 0,0 is found from where it sits now. */
function slipPlace(button: HTMLElement, node: HTMLElement, inDialog: boolean): Place {
  const word = button.getBoundingClientRect(), box = node.getBoundingClientRect();
  const origin = { x: box.left - (parseFloat(node.style.left) || 0), y: box.top - (parseFloat(node.style.top) || 0) };
  const next = placeSlip(word, { width: 320, height: box.height }, { width: window.innerWidth, height: window.innerHeight, top: inDialog ? 8 : cssPixels("--pf-mobile-header-space") || 64, bottom: inDialog ? 8 : cssPixels("--pf-thumb-bar-space") || 0 });
  return { ...next, left: next.left - origin.x, top: next.top - origin.y };
}

/** The chip and the note it opens. */
function TermInfo({ entry, variant }: { entry: Entry; variant: "icon" | "chip" }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [sheet, setSheet] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const openedByHover = useRef(false);
  const noteId = useId();
  // The note lives in the page's top layer: the open dialog the chip sits in (the ID card, a sheet), else the body.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) button.current?.focus({ preventScroll: true });
  }, []);
  const measure = useCallback(() => {
    if (sheet || !button.current || !note.current) return;
    setPlace(slipPlace(button.current, note.current, Boolean(host?.closest("dialog"))));
  }, [host, sheet]);
  useLayoutEffect(() => { if (open) measure(); }, [open, measure]);
  // A sheet clears the line it explains and takes focus, so a screen reader reads it and Tab starts inside it; a slip
  // leaves focus on the chip.
  useLayoutEffect(() => (open && sheet && button.current && note.current ? liftAboveSheet(button.current, note.current) : undefined), [open, sheet]);
  useEffect(() => { if (open && sheet && !openedByHover.current) note.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }); }, [open, sheet]);
  useOpenNote(open, { button, note }, close, measure);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  const show = (byHover: boolean) => {
    openedByHover.current = byHover;
    const dialog = button.current?.closest<HTMLElement>("dialog[open]") ?? null;
    setHost(dialog ?? document.body);
    setSheet(!byHover && wantsSheet());
    setOpen(true);
  };
  const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const tab = MANUAL_TABS.find((candidate) => candidate.id === entry.tab)?.label ?? "";
  const openManual = () => { setOpen(false); navigate({ page: "manual", tab: entry.tab, entry: entry.id, ...(entry.part ? { part: entry.part } : {}) }); };
  return <span className={`term term--${variant}`} onPointerEnter={() => {
    if (!canHover() || open) return;
    hoverTimer.current = window.setTimeout(() => show(true), HOVER_DELAY);
  }} onPointerLeave={() => {
    window.clearTimeout(hoverTimer.current);
    if (open && openedByHover.current) setOpen(false);
  }}>
    <button ref={button} type="button" className={variant === "chip" ? "term-chip" : "term-info"} aria-label={`About ${entry.term}`} aria-expanded={open} aria-controls={open ? noteId : undefined}
      onClick={() => { window.clearTimeout(hoverTimer.current); if (open) setOpen(false); else show(false); }}>
      <i className="term-info-mark" aria-hidden="true">i</i>{variant === "chip" && entry.term}
    </button>
    {open && host && createPortal(<div ref={note} id={noteId} className={sheet ? `term-sheet${host === document.body ? "" : " is-in-dialog"}` : `term-slip${place?.above ? " is-above" : ""}`} role="dialog" aria-modal="false" aria-label={`${entry.term}: Field Manual`}
      style={sheet ? undefined : place ? { left: place.left, top: place.top, width: place.width } : { visibility: "hidden", left: 0, top: 0 }}
      onPointerEnter={() => window.clearTimeout(hoverTimer.current)}>
      <span className="term-slip-where">Field Manual · {tab}</span>
      <b>{entry.term}</b>
      <span className="term-slip-gist">{entry.gist}</span>
      {sheet
        ? <div className="term-sheet-actions"><button type="button" className="button ghost" onClick={() => close(true)}>Close</button><button type="button" className="button primary" onClick={openManual}>Open in the Manual <span aria-hidden="true">›</span></button></div>
        : <button type="button" className="term-slip-open" onClick={openManual}>Open <span aria-hidden="true">›</span></button>}
    </div>, host)}
  </span>;
}
