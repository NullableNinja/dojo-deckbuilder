// Keeps keyboard focus inside an open aria-modal dialog. The controls are read on every Tab (a dialog's buttons come,
// go and get disabled as it pages), disabled and hidden ones are skipped, and focus wraps from the last to the first
// and back. Focus that has escaped the dialog (or sits on the dialog itself) is brought back in.

const FOCUSABLE = [
  "button:not([disabled])", "a[href]", "input:not([disabled])", "select:not([disabled])", "textarea:not([disabled])",
  "summary", "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function focusableIn(container: HTMLElement): HTMLElement[] {
  // tabindex="-1" (a roving radio group's unchecked radios, a listbox's options) is never a Tab stop.
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0);
}

/** Call from a dialog's keydown handler; does nothing for keys other than Tab. */
export function trapTab(event: Pick<KeyboardEvent, "key" | "shiftKey" | "preventDefault">, container: HTMLElement | null): void {
  if (event.key !== "Tab" || !container) return;
  const focusable = focusableIn(container);
  if (!focusable.length) { event.preventDefault(); container.focus({ preventScroll: true }); return; }
  const first = focusable[0], last = focusable[focusable.length - 1];
  const active = document.activeElement;
  const inside = active instanceof HTMLElement && active !== container && container.contains(active);
  if (event.shiftKey && (!inside || active === first)) { event.preventDefault(); last.focus({ preventScroll: true }); }
  else if (!event.shiftKey && (!inside || active === last)) { event.preventDefault(); first.focus({ preventScroll: true }); }
}
