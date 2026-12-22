// A phone screen (mobile app-feel #1, docs in the lane's design note): one task per screen. A head row, a body that is
// the only thing that scrolls, and the screen's one action in a row of its own, so nothing pins over the content and
// the page itself never scrolls. Phones held upright only; wider screens and short landscape lay the same children out
// as before (the wrapper is display: contents there), so a route opts in without changing its desktop look.
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useMediaQuery } from "./use-media-query";
import "./pf-screen.css";

/** Where a route is a fixed screen: phones held upright. Short landscape keeps the page flow (and its two-column heroes). */
export const PF_SCREEN_QUERY = "(max-width: 760px) and (min-height: 501px)";

/** True where routes that opt in render as fixed screens. For DOM order only; styling belongs in pf-screen.css. */
export function usePfScreen(): boolean {
  return useMediaQuery(PF_SCREEN_QUERY);
}

/**
 * Sizes the screen to the room left between what sits above it and the page's foot (the thumb bar, PLAY and any
 * dock), so the document never scrolls. Measured, not guessed: the page heads above a screen differ by route.
 */
function useFitToViewport(screen: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const element = screen.current;
    if (!element) return;
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = document.scrollingElement ?? document.documentElement;
        const top = element.getBoundingClientRect().top + root.scrollTop;
        // What each box the screen sits in lays out below it (padding, border, a later sibling, the frame's foot room
        // for the thumb bar and PLAY) stays where it is; the screen takes the rest of the window. Summed box by box, so
        // it holds whether the page is longer or shorter than the window.
        let trailing = 0;
        for (let box: HTMLElement = element; box.parentElement && box.parentElement !== document.body; box = box.parentElement) {
          trailing += Math.max(0, box.parentElement.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom);
        }
        const height = Math.max(280, Math.floor(window.innerHeight - top - trailing));
        element.style.setProperty("--pf-screen-height", `${height}px`);
      });
    };
    fit();
    // Anything above or below the screen can change size (fonts, images, a wrapped tab row): watch the page and every
    // box the screen sits in. Setting the height again with the same value fires nothing, so this settles at once.
    const observer = new ResizeObserver(fit);
    observer.observe(document.body);
    for (let box = element.parentElement; box && box !== document.body; box = box.parentElement) observer.observe(box);
    window.addEventListener("resize", fit);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener("resize", fit); };
  }, [screen]);
}

/** One phone screen: `head` (optional), the scrolling `children`, and the screen's `action` (optional). */
export function PfScreen({ head, action, children, className = "" }: { head?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  const screen = useRef<HTMLDivElement>(null);
  useFitToViewport(screen);
  return <div ref={screen} className={`pf-screen ${className}`.trim()}>
    {head && <div className="pf-screen-head">{head}</div>}
    <div className="pf-screen-body">{children}</div>
    {action && <div className="pf-screen-action">{action}</div>}
  </div>;
}
