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

/** The move in flight, so a quick second move is never cleared by the first one's end. */
let current: ViewTransition | null = null;

/** Wait until the stage shows the page, not its loading note (a lazy page resolving), at most `limit` ms. */
function pageShown(limit: number): Promise<void> {
  const until = performance.now() + limit;
  return new Promise((resolve) => {
    const look = () => (!document.querySelector(".view-stage .mat-loading") || performance.now() > until ? resolve() : requestAnimationFrame(look));
    look();
  });
}

/**
 * Show the next route: inside a view transition when one fits, else at once (exactly as before transitions). The next
 * page's file is fetched first (`preload`, at most 300ms, while taps still work), and the new snapshot waits for the
 * page itself (at most 120ms), so the slide shows the page rather than its loading note.
 */
let latest = 0;
export async function showRoute(move: RouteMove, swap: () => void, preload?: () => Promise<unknown>) {
  const mine = ++latest;
  if (!mayAnimate(move)) { swap(); return; }
  if (preload) await Promise.race([preload(), new Promise((resolve) => setTimeout(resolve, 300))]);
  if (mine !== latest) return; // a newer move came while this page loaded: it shows the route that is current now
  if (!mayAnimate(move)) { swap(); return; } // a dialog opened, or focus went to a field, while the page loaded
  const root = document.documentElement;
  root.dataset.routeMove = move;
  const transition = document.startViewTransition(async () => { flushSync(swap); await pageShown(120); });
  current = transition;
  // A newer move skips this one: its `ready` (and a failed update's promise) reject then; that is expected, not an error.
  transition.ready.catch(() => {});
  transition.updateCallbackDone.catch(() => {});
  transition.finished.catch(() => {}).finally(() => {
    if (current !== transition) return;
    current = null;
    delete root.dataset.routeMove;
  });
}
