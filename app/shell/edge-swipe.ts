// Swipe back from the left edge (mobile app-feel #12), only where the system has no back gesture of its own: the
// installed app on iOS. Safari in the browser and Android with gesture navigation already turn a left-edge swipe into
// Back, and a second handler would go back twice. The swipe runs the same back action as the header's back arrow, so
// focus and the pop transition follow that path. It never cancels a scroll (passive listeners), decides its direction
// in the first 10px, gives up on touchcancel, and never starts inside a sideways scroller, a pager, an open dialog
// or the mat.
import { useEffect, useRef } from "react";

const EDGE = 20, DECIDE = 10, COMMIT = 60;
const NEVER_FROM = ".phone-mat, .playtest-shell:not(.playtest-shell--setup), [data-pager-ignore], dialog[open]";

/** The installed app on iOS, where nothing else answers a swipe from the left edge. */
export function edgeSwipeWanted(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** A sideways scroller under the finger would take the swipe as its own. */
function insideSidewaysScroller(target: Element | null): boolean {
  for (let node = target; node && node !== document.body; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowX;
    if ((overflow === "auto" || overflow === "scroll") && node.scrollWidth > node.clientWidth + 1) return true;
  }
  return false;
}

/**
 * Calls `back` (the shell passes where the header's back arrow goes) after a swipe from the left edge, while `back` is given (null on a Thumb Tab's own page). Touch events,
 * not pointer events: a real finger's drag becomes the browser's pan, which cancels the pointer stream
 * (pointercancel), while touch events keep coming. Listeners are passive, so a vertical scroll from the edge still
 * scrolls; a cancelled touch (touchcancel) gives up.
 */
export function useEdgeSwipeBack(back: (() => void) | null) {
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => {
    if (!edgeSwipeWanted()) return;
    let start: { x: number; y: number; id: number } | null = null, sideways = false;
    const finger = (event: TouchEvent, id: number) => Array.from(event.changedTouches).find((touch) => touch.identifier === id);
    const down = (event: TouchEvent) => {
      start = null; sideways = false;
      const touch = event.touches.length === 1 ? event.touches[0] : null;
      if (!touch || !latest.current || touch.clientX > EDGE) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(NEVER_FROM) || document.querySelector("dialog[open]") || insideSidewaysScroller(target)) return;
      start = { x: touch.clientX, y: touch.clientY, id: touch.identifier };
    };
    const move = (event: TouchEvent) => {
      const touch = start && !sideways ? finger(event, start.id) : undefined;
      if (!start || !touch) return;
      const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
      if (Math.hypot(dx, dy) < DECIDE) return;
      if (dx > Math.abs(dy)) sideways = true; else start = null; // a scroll or a leftward drag: not ours
    };
    const up = (event: TouchEvent) => {
      const touch = start ? finger(event, start.id) : undefined;
      if (start && touch && sideways && touch.clientX - start.x >= COMMIT) latest.current?.();
      start = null; sideways = false;
    };
    const cancel = () => { start = null; sideways = false; };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up, { passive: true });
    window.addEventListener("touchcancel", cancel, { passive: true });
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", cancel);
    };
  }, []);
}
