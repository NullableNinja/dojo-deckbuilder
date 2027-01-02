// Native <dialog> modals with a fallback. Where showModal is missing (older mobile browsers), the dialog is opened
// with its `open` attribute and marked data-fallback, so app/ui/globals.css can lay it over the page with a scrim.
// Without this, a menu on such a phone would never open, and its player could not leave the mat.
import { useEffect, useLayoutEffect, type RefObject } from "react";
import { holdShell } from "../shell/shell-busy";
import { softFailure } from "../platform/soft-failure.ts";

// Each open dialog holds the shell (app/shell/shell-busy.ts) until it closes, however it closes (Escape, a button, a form).
const releases = new WeakMap<HTMLDialogElement, () => void>();
function holdWhileOpen(dialog: HTMLDialogElement) {
  if (releases.has(dialog)) return;
  const release = holdShell("modal");
  releases.set(dialog, release);
  dialog.addEventListener("close", () => { releases.delete(dialog); release(); }, { once: true });
}

// Who opened each dialog, so focus can go back there if the dialog is unmounted while open (see leaveModal).
const openers = new WeakMap<HTMLDialogElement, HTMLElement>();
function rememberOpener(dialog: HTMLDialogElement) {
  const active = document.activeElement as HTMLElement | null;
  if (active && active !== document.body && !dialog.contains(active) && typeof active.focus === "function") openers.set(dialog, active);
  else openers.delete(dialog);
}

export function openModal(dialog: HTMLDialogElement | null) {
  if (!dialog || dialog.open) return;
  holdWhileOpen(dialog);
  rememberOpener(dialog);
  if (typeof dialog.showModal === "function") { try { dialog.showModal(); return; } catch (error) { softFailure("modal-show-modal", error); /* fall through */ } }
  dialog.setAttribute("open", "");
  dialog.dataset.fallback = "";
}

export function closeModal(dialog: HTMLDialogElement | null) {
  if (!dialog || !dialog.open) return;
  if (typeof dialog.close === "function" && !("fallback" in dialog.dataset)) { dialog.close(); return; }
  dialog.removeAttribute("open");
  delete dialog.dataset.fallback;
  // A real close fires "close"; the fallback says the same so onClose handlers still run.
  dialog.dispatchEvent(new Event("close"));
}

/** The opener to return to; one inside a dialog that has closed since (a menu item) hands over to that dialog's opener. */
function returnTarget(dialog: HTMLDialogElement) {
  let target = openers.get(dialog);
  const seen = new Set<HTMLDialogElement>([dialog]);
  for (let host = target?.closest("dialog"); target && host && !host.open && !seen.has(host); host = target?.closest("dialog")) {
    seen.add(host);
    target = openers.get(host);
  }
  return target?.isConnected ? target : null;
}

/**
 * A dialog unmounted while open leaves without a "close" event, so let go of its hold here. The browser's close
 * algorithm never ran either, so focus fell to <body>: give it back to the control that opened the dialog.
 */
export function leaveModal(dialog: HTMLDialogElement) {
  const release = releases.get(dialog);
  if (!release) return;
  releases.delete(dialog);
  release();
  const target = returnTarget(dialog);
  openers.delete(dialog);
  const active = document.activeElement as HTMLElement | null;
  const lost = !active || active === document.body || !active.isConnected;
  if (target && lost) target.focus({ preventScroll: true });
}

/**
 * Keep a <dialog> open while `open` is true. It opens in the commit that renders it open, before the browser paints
 * (a layout effect, as TopLayer opens its layer), so no frame ever shows its content laid out in a closed dialog or the
 * page without it. A passive effect only managed that when React flushed it before paint.
 */
export function useModalDialog(ref: RefObject<HTMLDialogElement | null>, open: boolean) {
  useLayoutEffect(() => {
    if (open) openModal(ref.current); else closeModal(ref.current);
  }, [open, ref]);
  useEffect(() => {
    const dialog = ref.current;
    return () => { if (dialog) leaveModal(dialog); };
  }, [ref]);
}
