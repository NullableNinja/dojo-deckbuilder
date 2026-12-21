// React hooks over the shell busy registry (app/shell/shell-busy.ts).
import { useEffect, useSyncExternalStore } from "react";
import { domModalOpen, holdShell, shellBusyVersion, shellCosmeticHeld, shellHolds, shellOverlayHeld, subscribeShellBusy, type ShellHoldReason } from "./shell-busy";
// The toast queue's pure rules, beside the hooks that feed them (the shell imports both from here).
export { KEPT_ASIDE_NOTE, keepNewestToasts, toastWaits } from "./shell-busy";

/** Hold the shell with `reason` while `active` is true (and the component is mounted). */
export function useShellHold(reason: ShellHoldReason, active = true) {
  useEffect(() => (active ? holdShell(reason) : undefined), [reason, active]);
}

const useShellVersion = () => useSyncExternalStore(subscribeShellBusy, shellBusyVersion, shellBusyVersion);

/** True while an overlay (not a match or a tour) holds the shell. */
export function useShellOverlay(): boolean {
  useShellVersion();
  const domModal = useSyncExternalStore(subscribeDomModal, readDomModal, () => false);
  return shellOverlayHeld() || domModal;
}

// The DOM safety net, live: a dialog that never held the shell (the mat's "Your decision" sheet is an aria-modal
// element) still holds the toasts back while it is open (mobile audit follow-up: a note covered the decision sheet).
// Mutations are coalesced to one check per frame.
const readDomModal = () => typeof document !== "undefined" && domModalOpen(document);
function subscribeDomModal(listener: () => void): () => void {
  if (typeof MutationObserver === "undefined" || typeof document === "undefined" || !document.body) return () => {};
  let frame = 0;
  const observer = new MutationObserver(() => {
    if (frame) return;
    frame = window.requestAnimationFrame(() => { frame = 0; listener(); });
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-modal", "open"] });
  return () => { observer.disconnect(); if (frame) window.cancelAnimationFrame(frame); };
}

/** The same hold as an element, for markup that renders conditionally (a live mat, an inline sheet). */
export function ShellHold({ reason }: { reason: ShellHoldReason }) {
  useShellHold(reason);
  return null;
}

/** True while a live mat holds the shell: the top bar folds to its pull tab and the bar steps away. */
export function useShellMatch(): boolean {
  useShellVersion();
  return shellHolds().includes("match");
}

/** True while a match, autopilot, tour or first-visit introduction holds the shell: cosmetic news waits. */
export function useShellCosmeticHeld(): boolean {
  useShellVersion();
  return shellCosmeticHeld();
}
