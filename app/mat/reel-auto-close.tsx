// An Auto-continue reel closes itself a moment after its finish is stamped, so a chain of bouts plays on (WCAG 2.2.1,
// A11Y-D26 as revised by the lead, Dec 22). Only two things keep it open: the reel's own Stay toggle (a 44px button a
// touch or screen-reader player can press), or keyboard focus the player moved inside the reel with Tab. A tap, a
// scroll, a backdrop tap or the reel's own Skip, speed, Let it play and Stop-after controls never hold it. Held, the
// reel says "Paused" once and brings its Carry on into view. The "Next fight" notice has its own live region and is
// written once, after the payoff sentence has had its moment, and not at all once the player has chosen to stay.
import { useEffect, useRef, useState, type RefObject } from "react";

/** Controls that run the reel or the chain: keyboard focus on them never holds the close. */
const PLAYS_ON = ".bout-reel__ticker, .bout-reel__speeds, .bout-reel__skip, .finish-it__choice";
const NOTICE_AFTER_MS = 300;

/** What the close waits on: the reel, its heading (focused at open, not by the player) and its finish button. */
type AutoCloseParts = { reel: RefObject<HTMLElement | null>; heading: RefObject<HTMLElement | null>; finish: RefObject<HTMLElement | null> };

/** Focus still on the control the player moved to with Tab inside the reel, when it does not run the reel or the chain.
 *  Focus the reel moves itself (its heading at open, Carry on at the finish) never counts. */
function keyboardHolds(reel: HTMLElement | null, heading: HTMLElement | null, tabbedTo: Element | null) {
  const active = document.activeElement;
  return Boolean(reel && active && active === tabbedTo && reel.contains(active)) && active !== heading && !active!.closest(PLAYS_ON);
}

/**
 * `armed`: the finish is stamped and the reel closes itself (`closeAfterMs` set). Returns the Stay toggle's state, the
 * paused flag and the one-time notice.
 */
export function useAutoClose({ reel, heading, finish }: AutoCloseParts, armed: boolean, closeAfterMs: number | undefined, onClose: () => void) {
  const [stay, setStay] = useState(false);
  const [paused, setPaused] = useState(false);
  const [notice, setNotice] = useState("");
  const tabbedTo = useRef<Element | null>(null);
  const stayRef = useRef(stay);
  stayRef.current = stay;
  useEffect(() => {
    const element = reel.current;
    if (!element) return undefined;
    let tabbing = false, pointing = false;
    const onKey = (event: KeyboardEvent) => { tabbing = event.key === "Tab"; };
    const onPointer = () => { pointing = true; };
    // Focus the reel hands on from the control the player tabbed to (More, opened from the keyboard, focuses what it
    // shows) keeps the hold; a pointer press never starts or carries it (Codex, PR 700).
    const onFocus = (event: FocusEvent) => {
      const handedOn = !pointing && event.relatedTarget !== null && event.relatedTarget === tabbedTo.current;
      if (tabbing || handedOn) tabbedTo.current = event.target as Element;
      tabbing = false;
      pointing = false;
    };
    element.addEventListener("keydown", onKey);
    element.addEventListener("pointerdown", onPointer);
    element.addEventListener("focusin", onFocus);
    return () => { element.removeEventListener("keydown", onKey); element.removeEventListener("pointerdown", onPointer); element.removeEventListener("focusin", onFocus); };
  }, [reel]);
  useEffect(() => {
    if (!armed || closeAfterMs === undefined) return undefined;
    const words = window.setTimeout(() => { if (!stayRef.current) setNotice(nextFightWords(closeAfterMs - NOTICE_AFTER_MS)); }, NOTICE_AFTER_MS);
    const close = window.setTimeout(() => {
      if (!stayRef.current && !keyboardHolds(reel.current, heading.current, tabbedTo.current)) { onClose(); return; }
      setPaused(true);
    }, closeAfterMs);
    return () => { window.clearTimeout(words); window.clearTimeout(close); };
  }, [armed, closeAfterMs, stay]); // eslint-disable-line react-hooks/exhaustive-deps
  // Once the "Paused" line is drawn (it pushes Carry on down), Carry on comes into view.
  useEffect(() => { if (paused) finish.current?.scrollIntoView({ block: "nearest" }); }, [paused, finish]);
  return { stay, toggleStay: () => setStay((now) => !now), paused, notice };
}

/** The Stay toggle and, once held, the visible "Paused" line; the notice in its own region, written once. */
export function AutoCloseBar({ stay, toggleStay, paused, notice, finishLabel }: ReturnType<typeof useAutoClose> & { finishLabel: string }) {
  return <div className="bout-reel__stay">
    <button type="button" className="button ghost" aria-pressed={stay} onClick={toggleStay}>Stay</button>
    <p className="bout-reel__paused" role="status">{paused ? `Paused · ${finishLabel} when you're ready.` : ""}</p>
    <p className="sr-only" aria-live="polite">{notice}</p>
  </div>;
}

/** When the next fight starts, and how to stay (the lead's wording, Dec 22). */
export const nextFightWords = (ms: number) => { const seconds = Math.max(1, Math.round(ms / 1000)); return `Next fight in ${seconds} ${seconds === 1 ? "second" : "seconds"}. Press Stay to stay.`; };
