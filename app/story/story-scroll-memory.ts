// Story's phone screens keep their place (mobile app-feel #1): the scroller's position is kept in the page's own history
// entry under an "entry:" key (app/shell/routing.ts), which a new page never inherits, so Back or Forward finds the list
// where it was and a new visit starts at the top. Used by the case picker (story-arc.tsx); the scroller is the element
// `scroller` returns (on a phone, the picker's page).
import { useEffect, type RefObject } from "react";

/**
 * Keeps `key`'s scroll in the history entry. On mount the saved position is put back and held for a few frames while
 * the screen settles (images, a notice mounting above), then saved again a moment after each scroll.
 */
export function useStoryScrollMemory(anchor: RefObject<HTMLElement | null>, scroller: (element: HTMLElement) => HTMLElement | null, key: string) {
  useEffect(() => {
    const element = anchor.current, frame = element ? scroller(element) : null;
    if (!frame) return;
    const saved = window.history.state?.[key];
    let request = 0, frames = 0, timer = 0;
    const restore = () => {
      if (typeof saved !== "number" || saved <= 0) return;
      frame.scrollTop = saved;
      if (Math.abs(frame.scrollTop - saved) >= 1 && ++frames < 30) request = requestAnimationFrame(restore);
    };
    restore();
    const remember = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => window.history.replaceState({ ...(window.history.state ?? {}), [key]: Math.round(frame.scrollTop) }, "", window.location.href), 150);
    };
    frame.addEventListener("scroll", remember, { passive: true });
    // Leaving drops a save still waiting: the address may already be the next page's.
    return () => { cancelAnimationFrame(request); window.clearTimeout(timer); frame.removeEventListener("scroll", remember); };
  }, [anchor, scroller, key]);
}
