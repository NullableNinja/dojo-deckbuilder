// The card inspector's dialog behaviour (app/cards/card-inspector.tsx): it holds the shell while open, locks the page's
// scroll, focuses the first control, closes on Escape, pages with the arrow keys and keeps Tab inside, then gives focus
// back to whatever opened it. Escape is an escape layer (app/shell/escape-layers.ts): opened over another dialog (a
// Market card's inspector over the Acquisition Desk), it closes alone.
import { useEffect, useRef } from "react";
import { useShellHold } from "../shell/shell-busy-hooks";
import { openEscapeLayer } from "../shell/escape-layers.ts";

type InspectorPaging = { onPrevious?: () => void; onNext?: () => void; previousDisabled?: boolean; nextDisabled?: boolean };

const FIRST_CONTROL = "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
const TAB_STOPS = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

/** Stop the page behind the dialog scrolling, keeping its width (the scrollbar's gap is padded); returns the undo. */
function lockBodyScroll(): () => void {
  const bodyOverflow = document.body.style.overflow;
  const bodyPaddingRight = document.body.style.paddingRight;
  const scrollbarGap = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
  document.body.style.overflow = "hidden";
  if (scrollbarGap) {
    const currentPadding = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
    document.body.style.paddingRight = `${currentPadding + scrollbarGap}px`;
  }
  return () => {
    document.body.style.overflow = bodyOverflow;
    document.body.style.paddingRight = bodyPaddingRight;
  };
}

/** Left and Right arrows page to the previous or next card, unless a field or the section tabs took the key. */
function pageWithArrows(event: KeyboardEvent, paging: InspectorPaging): void {
  if (event.defaultPrevented) return; // the section tabs already moved between sections
  const target = event.target as HTMLElement | null;
  if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
  const { onPrevious, onNext, previousDisabled, nextDisabled } = paging;
  const step = event.key === "ArrowLeft" ? (!previousDisabled ? onPrevious : undefined) : (!nextDisabled ? onNext : undefined);
  if (step) {
    event.preventDefault();
    step();
  }
}

/** Keep Tab inside the dialog, wrapping from the last control to the first and back. */
function trapTab(event: KeyboardEvent, dialog: HTMLElement | null): void {
  const controls = Array.from(dialog?.querySelectorAll<HTMLElement>(TAB_STOPS) ?? [])
    .filter((element) => element.getAttribute("aria-hidden") !== "true" && element.tabIndex >= 0); // not the unchosen section tabs
  if (!controls.length) { event.preventDefault(); dialog?.focus(); return; }
  const first = controls[0];
  const last = controls[controls.length - 1];
  // Wrap when no control lies further on in the direction of travel. Focus can rest on something outside the Tab
  // order (the section page after a turn), so "is it the first or the last control" is not enough.
  const active = document.activeElement;
  const follows = (from: Node, to: Node) => Boolean(from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING);
  const wraps = !active || !dialog?.contains(active) || (event.shiftKey ? !follows(first, active) : !follows(active, last));
  if (wraps) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
}

export function useInspectorDialog(onClose: () => void, paging: InspectorPaging = {}) {
  // A modal hold covers the page, so toasts queue until the inspector closes (app/shell/shell-busy.ts).
  useShellHold("modal");
  const dialogRef = useRef<HTMLElement>(null);
  // The latest callbacks are read through refs so the effect runs once per opening: re-running it on every page
  // turn would re-lock the scroll and pull focus back to the first control.
  const onCloseRef = useRef(onClose);
  const pagingRef = useRef(paging);
  pagingRef.current = paging;
  onCloseRef.current = onClose;

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const unlockBodyScroll = lockBodyScroll();
    const firstControl = dialogRef.current?.querySelector<HTMLElement>(FIRST_CONTROL);
    (firstControl ?? dialogRef.current)?.focus({ preventScroll: true });

    const releaseEscape = openEscapeLayer(() => onCloseRef.current());
    const handleKeyDown = (event: KeyboardEvent) => {
      // Modified arrows stay with the browser and the system (Alt+Left is Back, Ctrl or Cmd+Arrow jumps by word).
      if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && !event.altKey && !event.ctrlKey && !event.metaKey) {
        pageWithArrows(event, pagingRef.current);
        return;
      }
      if (event.key === "Tab") trapTab(event, dialogRef.current);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      releaseEscape();
      unlockBodyScroll();
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);

  return dialogRef;
}
