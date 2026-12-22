// The Story board keeps a keyboard or screen-reader player's place while Auto plays it (A11Y-D26, the watched-Auto pass).
// Sheets that close by themselves (a perk taken, the auto-rolled die's Keep, "Take nothing", a sheet Auto takes) took
// the focused control with them, and focus fell to <body> for up to a second between chained bouts: a Tab then started
// again at the top of the page. When that happens on the board, with no modal open, focus goes to the dock's next move
// (as story-dice.tsx does for its own buttons), else to Stop autopilot, else to the dock's first control. Never to the
// Autopilot control itself: keyboard focus there holds Auto on purpose (story-autopilot.tsx). A player's own tap on an
// empty part of the board also leaves focus on <body>; that one is theirs, and is left alone.
import { useEffect, type RefObject } from "react";
import { focusDropped, landFocus } from "../ui/focus-landing";

const NEXT_MOVE = ".saga-dock :is(.saga-roll, .saga-keep-main, .saga-faces button):enabled";
const STOP = ".saga-stopbar-button:not([aria-disabled='true'])";
const DOCK_CONTROL = ".saga-dock :is(button, a[href]):not(:disabled):not(.saga-autopilot *)";
const OWN_TAP_MS = 400;

/** Where dropped focus goes on the board: the dock's next move, else Stop autopilot, else the dock's first control. */
const boardTarget = (root: HTMLElement) => root.querySelector<HTMLElement>(NEXT_MOVE) ?? root.querySelector<HTMLElement>(STOP) ?? root.querySelector<HTMLElement>(DOCK_CONTROL);

/** Guards focus on the screen around `inside` (the board frame) while `active`. */
export function useBoardFocusGuard(inside: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const root = inside.current?.closest<HTMLElement>("main") ?? inside.current;
    if (!active || !root) return undefined;
    let frame = 0, tapped = 0;
    const check = () => {
      frame = 0;
      const active = document.activeElement;
      const lost = focusDropped(active, document.body) || !active?.isConnected;
      if (!lost || Date.now() - tapped < OWN_TAP_MS || document.querySelector("dialog:modal")) return;
      landFocus(boardTarget(root));
    };
    const soon = () => { if (!frame) frame = window.requestAnimationFrame(check); };
    const tap = () => { tapped = Date.now(); };
    const observer = new MutationObserver(soon);
    // Sheets are portalled to <body>, so the whole body is watched; the check runs at most once a frame.
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("focusout", soon, true);
    document.addEventListener("pointerdown", tap, true);
    return () => { observer.disconnect(); document.removeEventListener("focusout", soon, true); document.removeEventListener("pointerdown", tap, true); window.cancelAnimationFrame(frame); };
  }, [inside, active]);
}
