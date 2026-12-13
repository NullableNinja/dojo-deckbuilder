import { softFailure } from "../platform/soft-failure.ts";
// The shell busy registry (docs/design/nav-shell/plan.md, M1): one shared signal for "something has the player's
// attention right now". Anything that must not be interrupted holds the shell while it is up and releases it after;
// the sign-in reminder waits for a quiet shell, and the toast lane waits while an overlay is open.
//
// Two kinds of hold:
// - overlays (a modal, sheet or dialog, the Desk, the ID card, search, a pack opening, a reveal) cover the page, so
//   toasts queue behind them as well;
// - activities (a live match, Story Mode's autopilot, a tour, the Card Forge's builder) fill the page but leave room
//   for toasts.
//
// Framework-free: React hooks live in app/shell-busy-hooks.ts. Nothing here touches the DOM unless asked to, so the
// registry is testable in node.

export type ShellHoldReason =
  | "modal" | "desk" | "agent-card" | "search" | "sealed" | "pack" | "reveal"
  | "match" | "autopilot" | "tour" | "builder";

const ACTIVITY_REASONS: ReadonlySet<ShellHoldReason> = new Set(["match", "autopilot", "tour", "builder"]);

/** Whether a hold of this reason covers the page (and so also holds back toasts). */
export const isOverlayReason = (reason: ShellHoldReason) => !ACTIVITY_REASONS.has(reason);

type Listener = () => void;
const holds = new Map<number, ShellHoldReason>();
const listeners = new Set<Listener>();
let holdSequence = 0;
let version = 0;

const announce = () => {
  version += 1;
  for (const listener of [...listeners]) {
    try { listener(); } catch (error) { softFailure("shell-busy-listener", error); /* one broken listener never stops the others */ }
  }
};

/** Hold the shell until the returned release is called. Releasing twice is harmless. */
export function holdShell(reason: ShellHoldReason): () => void {
  holdSequence += 1;
  const id = holdSequence;
  holds.set(id, reason);
  announce();
  return () => {
    if (!holds.delete(id)) return;
    announce();
  };
}

/** Every reason held right now, oldest first; the same reason appears once per hold. */
export const shellHolds = (): ShellHoldReason[] => [...holds.values()];

/** True while any overlay hold is up (toasts wait for these). */
export const shellOverlayHeld = (): boolean => [...holds.values()].some(isOverlayReason);

/** A number that changes on every hold and release (for useSyncExternalStore snapshots). */
export const shellBusyVersion = () => version;

export function subscribeShellBusy(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The safety net for a dialog that forgot to hold the shell: an open <dialog> or an aria-modal element. */
export function domModalOpen(root: Pick<ParentNode, "querySelector"> | null | undefined): boolean {
  if (!root) return false;
  try { return Boolean(root.querySelector("dialog[open], [aria-modal='true']")); } catch (error) { softFailure("shell-busy-modal-query", error); return false; }
}

/**
 * The first reason the shell is busy, or null when it is quiet. Registry holds come first; then, when a document is
 * given, the DOM safety net reports "modal".
 */
export function shellBusyReason(root?: Pick<ParentNode, "querySelector"> | null): ShellHoldReason | null {
  const first = holds.values().next();
  if (!first.done) return first.value;
  return domModalOpen(root) ? "modal" : null;
}

export const shellQuiet = (root?: Pick<ParentNode, "querySelector"> | null) => shellBusyReason(root) === null;

/** Tests only: forget every hold and listener. */
export function resetShellBusyForTests() {
  holds.clear();
  listeners.clear();
  version = 0;
}
