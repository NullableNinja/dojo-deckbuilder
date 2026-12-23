// Where keyboard and screen-reader focus lands when one screen replaces another. Tapping "Start my first card", Save,
// a recipe or Improve removes the control that had focus, so the browser drops focus to <body> and a screen reader
// says nothing about the new screen. The new screen's heading (tabindex -1) takes the focus back, without scrolling.
// A focus the player still has (a field, a sheet, the how-to's note) is never moved, and a page the player has not
// touched yet (a fresh load or a link) keeps the browser's own start, so the first Tab still reaches the site header.

import { useEffect, useRef, type RefObject } from "react";

// "Used" means a real key, pointer or click: NVDA in browse mode and other screen readers activate a control with a
// click event alone, with no key or pointer event before it (A11Y-D28). Clicks the app makes itself are not counted.
const USED_BY = ["pointerdown", "keydown", "click"] as const;
let touched = false;
if (typeof window !== "undefined") {
  const used = (event: Event) => {
    if (!event.isTrusted) return;
    touched = true;
    for (const type of USED_BY) window.removeEventListener(type, used, true);
  };
  for (const type of USED_BY) window.addEventListener(type, used, true);
}

/** Whether the page has lost its focus: nothing has it, or it fell back to <body>. */
export const focusDropped = (active: Element | null, body: Element | null) => !active || active === body;

/** Give `heading` the focus if the player has used the page and the page lost its focus; true when it moved. */
export function landFocus(heading: HTMLElement | null, doc: Pick<Document, "activeElement" | "body"> = document, used = touched) {
  if (!heading || !used || !focusDropped(doc.activeElement, doc.body)) return false;
  heading.focus({ preventScroll: true });
  return true;
}

/** Land a lost focus on `heading` when the screen opens and whenever one of `keys` changes (a new view in place). */
export function useLandFocus(heading: RefObject<HTMLElement | null>, keys: readonly unknown[] = []) {
  useEffect(() => { landFocus(heading.current); }, keys); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * The control that opened something (a file, a sheet) gets focus back when it closes, however it closed: its ✕,
 * Escape, or the phone's Back moving the address away (A11Y-D31). Set the returned ref to the opener; only a focus that
 * dropped is moved.
 */
export function useFocusBackOnClose(open: unknown) {
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (open || !opener.current) return undefined;
    const frame = window.requestAnimationFrame(() => landFocus(opener.current));
    return () => window.cancelAnimationFrame(frame);
  }, [open]);
  return opener;
}
