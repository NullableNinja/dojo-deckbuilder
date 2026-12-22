// Term slips (docs/design/pages/design.md §4, T1-T6): a defined word anywhere in the game, with a dotted underline.
// Tap it (or hover a moment on a desktop) and a small taped slip opens beside the word: the term, its one-line gist,
// the Manual tab it lives in, and Open for the full entry. The Full Rules hovercard, generalised to every Field Manual
// entry, the economy and the mat included.
//
//   T1  Only the first use in a <TermScope> (a panel, a card) is underlined; later uses are plain words.
//   T2  The slip shows the gist only; Open goes to the whole entry (#manual/<tab>/<id>).
//   T3  Not modal: the page keeps running behind it; a tap elsewhere closes it; Escape closes it and returns focus.
//   T4  The word is a real <button> (Enter opens it) with aria-expanded / aria-controls; the underline is dotted, so
//       colour is never the only cue; an invisible pad makes the tap target 44px without moving the line.
//   T6  The slip places itself below the word, or above it, and never under the top bar or the bottom bar.
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { manualEntry, MANUAL_TABS } from "../learn/field-manual";
import { navigate } from "../shell/routing";
import { placeSlip, type SlipPlace as Place } from "./term-place.ts";
import "./term.css";

/** Which entries a scope has already underlined: the first word to claim an id keeps it while it is mounted. */
const ScopeContext = createContext<Map<string, string> | null>(null);

/** A panel (a page tab, a card, a sheet) inside which each term is underlined once. */
export function TermScope({ children }: { children: ReactNode }) {
  const claims = useRef(new Map<string, string>());
  return <ScopeContext.Provider value={claims.current}>{children}</ScopeContext.Provider>;
}

/** True for the first use of `id` in its scope (always true outside a scope). */
function useFirstUse(id: string) {
  const claims = useContext(ScopeContext);
  const key = useId();
  if (claims && !claims.has(id)) claims.set(id, key);
  useEffect(() => () => { if (claims?.get(id) === key) claims.delete(id); }, [claims, id, key]);
  return !claims || claims.get(id) === key;
}

const HOVER_DELAY = 320;
const cssPixels = (name: string) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;

/** While the slip is open: Escape closes it and returns focus to the word, a press outside closes it, and scrolling or
 * resizing re-places it. */
function useOpenSlip(open: boolean, refs: { button: RefObject<HTMLButtonElement | null>; slip: RefObject<HTMLDivElement | null> }, close: (returnFocus: boolean) => void, measure: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); } };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!refs.slip.current?.contains(target) && !refs.button.current?.contains(target)) close(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", measure, { capture: true, passive: true }); // capture: a screen body's scroll counts (app/ui/page-scroll.ts)
    window.addEventListener("resize", measure);
    return () => { document.removeEventListener("keydown", onKey, true); document.removeEventListener("pointerdown", onDown); window.removeEventListener("scroll", measure, { capture: true }); window.removeEventListener("resize", measure); };
  }, [open, close, measure, refs.button, refs.slip]);
}

/** A defined word. `id` is a Field Manual entry id; an unknown id is plain text. */
export function Term({ id, children }: { id: string; children: ReactNode }) {
  const entry = manualEntry(id);
  const first = useFirstUse(entry?.id ?? id);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const slip = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const openedByHover = useRef(false);
  const slipId = useId();
  // The slip lives in the page's top layer: the open dialog the word sits in (the ID card, a sheet), else the body.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) button.current?.focus({ preventScroll: true });
  }, []);
  const measure = useCallback(() => {
    const word = button.current?.getBoundingClientRect();
    const node = slip.current;
    const box = node?.getBoundingClientRect();
    if (!word || !node || !box) return;
    // Inside a dialog that sets its own containing block (a transform), "fixed" counts from the dialog: find where the
    // slip's 0,0 really is from where it sits now, and place it from there.
    const origin = { x: box.left - (parseFloat(node.style.left) || 0), y: box.top - (parseFloat(node.style.top) || 0) };
    const inDialog = Boolean(host?.closest("dialog"));
    const next = placeSlip(word, { width: 320, height: box.height }, { width: window.innerWidth, height: window.innerHeight, top: inDialog ? 8 : cssPixels("--pf-mobile-header-space") || 64, bottom: inDialog ? 8 : cssPixels("--pf-thumb-bar-space") || 0 });
    setPlace({ ...next, left: next.left - origin.x, top: next.top - origin.y });
  }, [host]);
  useLayoutEffect(() => { if (open) measure(); }, [open, measure]);
  useOpenSlip(open, { button, slip }, close, measure);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  if (!entry || !first) return <>{children}</>;
  const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const tab = MANUAL_TABS.find((candidate) => candidate.id === entry.tab)?.label ?? "";
  return <span className="term" onPointerEnter={() => {
    if (!canHover() || open) return;
    hoverTimer.current = window.setTimeout(() => { openedByHover.current = true; setHost(button.current?.closest<HTMLElement>("dialog[open]") ?? document.body); setOpen(true); }, HOVER_DELAY);
  }} onPointerLeave={() => {
    window.clearTimeout(hoverTimer.current);
    if (open && openedByHover.current) setOpen(false);
  }}>
    <button ref={button} type="button" className="term-word" aria-expanded={open} aria-controls={open ? slipId : undefined} onClick={() => { window.clearTimeout(hoverTimer.current); openedByHover.current = false; setHost(button.current?.closest<HTMLElement>("dialog[open]") ?? document.body); setOpen(!open); }}>{children}</button>
    {open && host && createPortal(<div ref={slip} id={slipId} className={`term-slip${place?.above ? " is-above" : ""}`} role="dialog" aria-modal="false" aria-label={`${entry.term}: Field Manual`}
      style={place ? { left: place.left, top: place.top, width: place.width } : { visibility: "hidden", left: 0, top: 0 }}
      onPointerEnter={() => window.clearTimeout(hoverTimer.current)}>
      <span className="term-slip-where">Field Manual · {tab}</span>
      <b>{entry.term}</b>
      <span className="term-slip-gist">{entry.gist}</span>
      <button type="button" className="term-slip-open" onClick={() => { setOpen(false); navigate({ page: "manual", tab: entry.tab, entry: entry.id }); }}>Open <span aria-hidden="true">›</span></button>
    </div>, host)}
  </span>;
}
