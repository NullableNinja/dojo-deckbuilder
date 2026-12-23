// The shell busy registry (docs/design/nav-shell/plan.md, M1): one shared signal for "something has the player's
// attention right now". Anything that must not be interrupted holds the shell while it is up and releases it after;
// the sign-in reminder waits for a quiet shell, and the toast lane waits while an overlay is open.
//
// Two kinds of hold:
// - overlays (a modal, sheet or dialog, the Desk, the ID card, search, a pack opening, a reveal) cover the page, so
//   toasts queue behind them as well;
// - activities (a live match, a bout reel playing in or over the page, Story Mode's autopilot, a tour, the Card Forge's
//   builder, a first-visit introduction) fill the page but leave room for toasts. Cosmetic news (a new look, never a
//   result) waits for these as well. Only a live match folds the shell's top bar (useShellMatch).
//
// Framework-free: React hooks live in app/shell-busy-hooks.ts. Nothing here touches the DOM unless asked to, so the
// registry is testable in node.
import { softFailure } from "../platform/soft-failure.ts";

export type ShellHoldReason =
  | "modal" | "desk" | "agent-card" | "search" | "sealed" | "pack" | "reveal"
  | "match" | "reel" | "autopilot" | "tour" | "builder" | "intro";

const ACTIVITY_REASONS: ReadonlySet<ShellHoldReason> = new Set(["match", "reel", "autopilot", "tour", "builder", "intro"]);
/** Activities that cosmetic news waits out: the player is reading or playing at the top of the page. */
const COSMETIC_WAITS: ReadonlySet<ShellHoldReason> = new Set(["match", "reel", "autopilot", "tour", "intro"]);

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

/** True while a match, autopilot, tour or first-visit introduction holds the shell (cosmetic news waits for these). */
export const shellCosmeticHeld = (): boolean => [...holds.values()].some((reason) => COSMETIC_WAITS.has(reason));

/**
 * Whether a toast waits its turn. Nothing covers an overlay but a warning. Cosmetic news (a new look, never a result)
 * is told on Home, the dashboard, and only once Home is quiet: never over a page the player opened for something else
 * (it covered the head of the Ladder, Forge, Story and the Manual), a live match, a tour or a first-visit introduction.
 * It then shows with its full time.
 */
export function toastWaits(toast: { kind?: string; cosmetic?: boolean; waitsOutMatch?: boolean }, now: { overlay: boolean; match: boolean; cosmeticHeld: boolean; home: boolean }): boolean {
  if (toast.kind === "warning" || toast.kind === "critical") return false;
  return now.overlay || (Boolean(toast.waitsOutMatch) && now.match) || (Boolean(toast.cosmetic) && (!now.home || now.match || now.cosmeticHeld));
}

/** The kept-aside note (app/platform/unreadable-notice.tsx): a note that waits out a live match as well as an overlay. */
export const KEPT_ASIDE_NOTE = { kind: "note", waitsOutMatch: true } as const;

/** The toasts to keep: the newest four that are not cosmetic, plus every cosmetic one. Cosmetic news can wait a long
 *  time for a quiet Home and is told only once, so newer results never push it out of the queue. Order is kept. */
export function keepNewestToasts<T extends { cosmetic?: boolean }>(toasts: T[], limit = 4): T[] {
  const others = toasts.filter((toast) => !toast.cosmetic);
  const dropped = new Set(others.slice(0, Math.max(0, others.length - limit)));
  return toasts.filter((toast) => !dropped.has(toast));
}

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
