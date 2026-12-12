// Keeps Tab inside a mat decision sheet (role="dialog" aria-modal="true"). The sheet is not a native <dialog>, so the
// mat behind it stays focusable: Tab from anywhere outside the sheet comes back to it, and Tab at its edges wraps.
import { useEffect, type RefObject } from "react";

type Focusable = { focus?: (options?: FocusOptions) => void };
type Box = { contains: (node: never) => boolean };
type Active = { closest?: (selector: string) => Box | null } | null;

/** Surfaces above the mat that keep their own Tab order: an open dialog (the fight log, the reveal) or a tour note. */
const OWN_TAB_ORDER = "dialog[open], .tour-layer";

/** The button Tab should move to, or null to let the browser move focus as usual. */
export function sheetTabTarget<T extends Focusable>(sheet: Box, buttons: readonly T[], active: Active | undefined, backwards: boolean): T | null {
  if (!buttons.length) return null;
  const first = buttons[0];
  const last = buttons[buttons.length - 1];
  const layer = active?.closest?.(OWN_TAB_ORDER);
  if (layer && !layer.contains(sheet as never)) return null;
  if (!active || !sheet.contains(active as never)) return backwards ? last : first;
  if (backwards && active === first) return last;
  if (!backwards && active === last) return first;
  return null;
}

/** While `on`, Tab cannot leave the sheet in `ref` (nor stay behind it). */
export function useSheetTabTrap(ref: RefObject<HTMLElement | null>, on = true) {
  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      const sheet = ref.current;
      if (event.key !== "Tab" || !sheet) return;
      const target = sheetTabTarget(sheet, [...sheet.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")], document.activeElement as Active, event.shiftKey);
      if (!target) return;
      event.preventDefault();
      target.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ref, on]);
}
