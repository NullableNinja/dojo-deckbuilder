// Where focus goes when the control that had it leaves the mat (A11Y-D36): a decision sheet answered, a card played,
// a dock button swapped for the next step. The browser drops focus to <body>, where a screen reader says nothing and
// the next Tab starts at the top of the page. A sheet hands focus back to the control it opened over; anything else,
// or a sheet whose opener left too (a card played from the hand), hands it to the mat's turn heading. A focus the
// player still has, or one they moved off the mat themselves (a tap on blank paper), is never moved.

import { useEffect, useRef, type RefObject } from "react";
import { focusDropped } from "../ui/focus-landing.ts";

type Returnable = { isConnected?: boolean; getClientRects?: () => ArrayLike<unknown> };

/** The mat's own sheets: not native dialogs, so the browser hands nothing back when they close. */
const SHEET = '[role="dialog"][aria-modal="true"]';

const onPage = (element: Returnable | null): boolean => Boolean(element?.isConnected && element.getClientRects?.().length);

/** The element to give focus to once its control has gone, or null to leave focus where it is. */
export function sheetReturnTarget<T extends Returnable>({ opener, heading, active, body }: { opener: T | null; heading: T | null; active: unknown; body: unknown }): T | null {
  if (!focusDropped(active as Element | null, body as Element | null)) return null;
  return opener !== body && onPage(opener) ? opener : heading;
}

/** Keeps the mat's focus on the mat; returns `heading`, the mat's turn heading, for chaining. */
export function useMatFocusKeeper<T extends HTMLElement>(heading: RefObject<T | null>): RefObject<T | null> {
  const last = useRef<HTMLElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const from = event.relatedTarget as HTMLElement | null;
      const sheet = target.closest?.(SHEET);
      opener.current = !sheet ? null : from && sheet.contains(from) ? opener.current : from;
      last.current = target;
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);
  // After every render of the mat: the step that removed the focused control has just been drawn.
  useEffect(() => {
    if (!last.current || last.current.isConnected) return;
    last.current = null;
    sheetReturnTarget({ opener: opener.current, heading: heading.current, active: document.activeElement, body: document.body })?.focus({ preventScroll: true });
  });
  return heading;
}
