// Swipe back from the left edge (mobile app-feel #12), only where the system has no back gesture of its own: the
// installed app on iOS. Safari in the browser and Android with gesture navigation already turn a left-edge swipe into
// Back, and a second handler would go back twice. The swipe runs the same back action as the header's back arrow, so
// focus and the pop transition follow that path. It never cancels a scroll (no preventDefault), decides its direction
// in the first 10px, gives up on pointercancel, and never starts inside a sideways scroller, a pager, an open dialog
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

/** Calls `back` after a swipe from the left edge, while `back` is given (null on a Thumb Tab's own page). */
export function useEdgeSwipeBack(back: (() => void) | null) {
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => {
    if (!edgeSwipeWanted()) return;
    let start: { x: number; y: number; id: number } | null = null, sideways = false;
    const down = (event: PointerEvent) => {
      start = null; sideways = false;
      if (!latest.current || event.pointerType !== "touch" || event.clientX > EDGE) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(NEVER_FROM) || document.querySelector("dialog[open]") || insideSidewaysScroller(target)) return;
      start = { x: event.clientX, y: event.clientY, id: event.pointerId };
    };
    const move = (event: PointerEvent) => {
      if (!start || event.pointerId !== start.id || sideways) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      if (Math.hypot(dx, dy) < DECIDE) return;
      if (dx > Math.abs(dy)) sideways = true; else start = null; // a scroll or a leftward drag: not ours
    };
    const up = (event: PointerEvent) => {
      if (start && event.pointerId === start.id && sideways && event.clientX - start.x >= COMMIT) latest.current?.();
      start = null; sideways = false;
    };
    const cancel = () => { start = null; sideways = false; };
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up, { passive: true });
    window.addEventListener("pointercancel", cancel, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  }, []);
}
