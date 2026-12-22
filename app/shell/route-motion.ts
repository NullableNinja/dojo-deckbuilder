// Screen transitions (mobile app-feel #4): a page deeper in a place slides in from the right (push), going back up slides
// it away to the right (pop), and a move between Thumb Tabs is instant, as tab bars are. Built on the View Transitions
// API around the route swap, with the Accessibility lane's rules (session notes, Dec 22):
// - never under reduced motion (the media query or :root[data-motion=reduced]): no transition at all, so timing and
//   focus are exactly as before; never while a dialog is open; never when the move comes from a form field;
// - 250ms or less, since a transition holds taps for its length;
// - the swap is flushed inside the update callback, so the new snapshot is the new page; focus still lands from the
//   shell's own effect (app/shell/route-focus.ts), not from the transition's end.
import { flushSync } from "react-dom";
import type { RouteMove } from "./route-move";
import "./route-motion.css";

export { routeMove, type RouteMove } from "./route-move";

/** Motion is welcome: the player has not asked for less, in the system or in Settings. */
export function motionWelcome(): boolean {
  return !document.documentElement.matches('[data-motion="reduced"]') && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function mayAnimate(move: RouteMove): boolean {
  if (move === "none" || typeof document.startViewTransition !== "function" || !motionWelcome()) return false;
  if (document.querySelector("dialog[open]")) return false;
  const active = document.activeElement;
  return !(active instanceof HTMLElement && active.matches("input, select, textarea, [contenteditable]:not([contenteditable=\"false\"])"));
}

/** Show the next route: inside a view transition when one fits, else at once (exactly as before transitions). */
export function showRoute(move: RouteMove, swap: () => void) {
  if (!mayAnimate(move)) { swap(); return; }
  const root = document.documentElement;
  root.dataset.routeMove = move;
  const transition = document.startViewTransition(() => flushSync(swap));
  transition.finished.finally(() => { if (root.dataset.routeMove === move) delete root.dataset.routeMove; });
}
