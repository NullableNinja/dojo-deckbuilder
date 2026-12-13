// Glossary hovercards in the Rules reader: the first use of a defined term per section opens its meaning, with a way
// to the Field Manual. One open at a time (HovercardContext); Escape closes it and returns focus to the word.
import { createContext, Fragment, useCallback, useContext, useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { navigate } from "../shell/routing";
import { ALL_GLOSSARY_ENTRIES } from "../shell/search";
import { slugOf } from "../platform/slug.ts";
import { escapeRegExp } from "./rule-chapters";

/** Defined terms so common in rules prose that underlining them would be noise. */
const HOVERCARD_SKIP = new Set(["Attack", "Defense", "Damage", "Draw", "Discard", "Round", "Hit", "Printed", "Ready", "Slot", "Tag", "Combo", "Equip", "Equipment", "Destroy"]);
const GLOSSARY_MEANINGS = new Map(ALL_GLOSSARY_ENTRIES.map((entry) => [entry.term, entry.meaning]));
const HOVERCARD_TERMS = ALL_GLOSSARY_ENTRIES.map((entry) => entry.term).filter((term) => !HOVERCARD_SKIP.has(term)).sort((a, b) => b.length - a.length);
const HOVERCARD_PATTERN = new RegExp(`\\b(${HOVERCARD_TERMS.map(escapeRegExp).join("|")})\\b`, "g");

export const HovercardContext = createContext<{ openKey: string; setOpenKey: (key: string) => void }>({ openKey: "", setOpenKey: () => undefined });

/** Escape closes the open card (focus back to its word); a press outside it closes it too. */
function useHovercardDismiss(open: boolean, popoverId: string, close: () => void, buttonRef: RefObject<HTMLButtonElement | null>) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      buttonRef.current?.focus({ preventScroll: true });
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest(`[data-hovercard="${popoverId}"]`)) close();
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => { document.removeEventListener("keydown", onKeyDown); document.removeEventListener("pointerdown", onPointerDown); };
  }, [open, popoverId, close, buttonRef]);
}

function GlossaryTerm({ term, entryKey, children }: { term: string; entryKey: string; children: ReactNode }) {
  const { openKey, setOpenKey } = useContext(HovercardContext);
  const open = openKey === entryKey;
  const popoverId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const openedByHover = useRef(false);
  const close = useCallback(() => setOpenKey(""), [setOpenKey]);
  useHovercardDismiss(open, popoverId, close, buttonRef);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const onPointerEnter = () => {
    if (!canHover() || open) return;
    hoverTimer.current = window.setTimeout(() => { openedByHover.current = true; setOpenKey(entryKey); }, 320);
  };
  const onPointerLeave = () => {
    window.clearTimeout(hoverTimer.current);
    if (open && openedByHover.current) setOpenKey("");
  };
  const toggle = () => {
    window.clearTimeout(hoverTimer.current);
    openedByHover.current = false;
    setOpenKey(open ? "" : entryKey);
  };
  return <span className="gloss" data-hovercard={popoverId} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
    <button ref={buttonRef} type="button" className="gloss-term" aria-expanded={open} aria-controls={open ? popoverId : undefined} onClick={toggle}>{children}</button>
    {open && <span className="gloss-card" id={popoverId} role="note" aria-label={`${term} definition`}>
      <span className="gloss-card-label">Defined term</span>
      <b>{term}</b>
      <span className="gloss-card-meaning">{GLOSSARY_MEANINGS.get(term)}</span>
      <button type="button" className="gloss-card-link" onClick={() => navigate({ page: "manual", tab: "terms", entry: slugOf(term) })}>Open in the Field Manual <span aria-hidden="true">→</span></button>
    </span>}
  </span>;
}

export function highlight(text: string, term: string): ReactNode {
  if (!term) return text;
  const parts = text.split(new RegExp(`(${escapeRegExp(term)})`, "gi"));
  return parts.map((part, index) => index % 2 ? <mark key={index}>{part}</mark> : part);
}

/**
 * Rules prose with the first use of each defined term per section turned into a hovercard.
 * A plain function, not a component: it must run in order while the section renders so that
 * "first use" is decided once per render (a component would render later, and twice in StrictMode).
 */
export function inlineRuleText(text: string, scope: string, usedTerms: Set<string>, mark: string): ReactNode {
  const pieces = text.split(HOVERCARD_PATTERN);
  return <>{pieces.map((piece, index) => {
    const isTerm = index % 2 === 1;
    if (isTerm && !usedTerms.has(piece)) {
      usedTerms.add(piece);
      return <GlossaryTerm key={index} term={piece} entryKey={`${scope}:${piece}`}>{highlight(piece, mark)}</GlossaryTerm>;
    }
    return <Fragment key={index}>{highlight(piece, mark)}</Fragment>;
  })}</>;
}
