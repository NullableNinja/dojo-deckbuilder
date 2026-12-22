// A pinned action (.pf-pinned-cta) rides above the Thumb Tabs bar on phones. On a page that opens with a hero (Case
// Files' Boss art, the Pack Counter's bag) the pinned button would sit on the hero (mobile re-score #3). This hook
// watches the band the button pins into and reports when a hero is inside it, so the button can stay in the page's flow
// until the hero has scrolled past, then pin.
import { useEffect, useState, type RefObject } from "react";

/** The band, in px from the viewport's top and bottom, that a pinned button covers: its height above its `bottom`. */
export function pinnedBand(viewportHeight: number, pinnedBottom: number, buttonHeight: number) {
  const bottom = Math.max(0, pinnedBottom);
  const top = Math.max(0, viewportHeight - bottom - buttonHeight);
  return { top, bottom, rootMargin: `-${Math.round(top)}px 0px -${Math.round(bottom)}px 0px` };
}

/**
 * True while any element matching `heroSelector` (inside the button's parent) lies in the band the button pins into.
 * Without IntersectionObserver the button keeps pinning, as it did before.
 */
export function usePinClearOfHero(buttonRef: RefObject<HTMLElement | null>, heroSelector: string): boolean {
  const [overHero, setOverHero] = useState(false);
  useEffect(() => {
    const button = buttonRef.current;
    const heroes = button?.parentElement ? Array.from(button.parentElement.querySelectorAll(heroSelector)) : [];
    if (!button || !heroes.length || typeof IntersectionObserver === "undefined") return;
    let observer: IntersectionObserver | undefined;
    const inBand = new Set<Element>();
    const watch = () => {
      observer?.disconnect();
      inBand.clear();
      // The button's computed `bottom` is the shell's --pf-pinned-bottom resolved to px, pinned or not.
      const band = pinnedBand(window.innerHeight, parseFloat(getComputedStyle(button).bottom) || 0, button.offsetHeight);
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) entry.isIntersecting ? inBand.add(entry.target) : inBand.delete(entry.target);
        setOverHero(inBand.size > 0);
      }, { rootMargin: band.rootMargin });
      heroes.forEach((hero) => observer?.observe(hero));
    };
    watch();
    window.addEventListener("resize", watch);
    return () => { window.removeEventListener("resize", watch); observer?.disconnect(); };
  }, [buttonRef, heroSelector]);
  return overHero;
}
