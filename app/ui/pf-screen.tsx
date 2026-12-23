// A phone screen (mobile app-feel #1, docs in the lane's design note): one task per screen. A head row, a body that is
// the only thing that scrolls, and the screen's one action in a row of its own, so nothing pins over the content and
// the page itself never scrolls. Phones, held upright or on their side; tablets and desktops lay the same children out
// as before (the wrapper is display: contents there), so a route opts in without changing its wide look.
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useMediaQuery } from "./use-media-query";
import "./pf-screen.css";

/**
 * Where a route is a fixed screen: a phone held upright, or the same phone on its side (short and wide). The one place
 * this is decided: the screen marks itself `data-screen` while it is one, and every screen rule keys on that mark (or
 * on a route's own `is-screen`, set from usePfScreen), never on a copy of this query.
 */
export const PF_SCREEN_QUERY = "(max-width: 760px) and (min-height: 501px), (max-width: 1099px) and (max-height: 500px) and (orientation: landscape)";

/** A phone on its side (short and wide): the half of PF_SCREEN_QUERY that a route whose screen cannot fit sideways leaves out. */
export const SIDEWAYS_PHONE_QUERY = "(max-width: 1099px) and (max-height: 500px) and (orientation: landscape)";

/**
 * A phone's layout, upright (any height, short ones included) or on its side: every screen is inside it. One query,
 * evaluated once, for controls that switch to their phone form wherever a screen can be (a pair of hooks flips one
 * after the other on a turn, and the render between them unmounts what the turn should keep).
 */
export const PHONE_LAYOUT_QUERY = "(max-width: 760px), (max-width: 1099px) and (max-height: 500px) and (orientation: landscape)";

/** True where routes that opt in render as fixed screens. For DOM order only; styling belongs in pf-screen.css. */
export function usePfScreen(): boolean {
  return useMediaQuery(PF_SCREEN_QUERY);
}

/**
 * The least room a screen's body needs to be worth scrolling; below it the screen falls back to the page flow. A phone
 * on its side has about 300px between its bars, so its body may be smaller and still scroll usefully.
 */
const MIN_BODY = 140, MIN_BODY_SIDEWAYS = 96;
const minBody = () => (window.innerWidth > window.innerHeight ? MIN_BODY_SIDEWAYS : MIN_BODY);

/**
 * Sizes the screen to the room left between what sits above it and the page's foot (the thumb bar, PLAY and any
 * dock), so the document never scrolls. Measured, not guessed: the page heads above a screen differ by route. Where
 * even a small body cannot fit beside the head and the action (a short phone with its browser bars showing), the
 * screen falls back to the page flow with its action pinned above the bar, so the action is always on screen.
 */
function useFitToViewport(screen: RefObject<HTMLDivElement | null>, active: boolean) {
  useLayoutEffect(() => {
    const element = screen.current;
    if (!element) return;
    // Not a phone screen right now (a tablet, a wider window): the wrappers pass through, nothing to fit.
    if (!active) { element.style.removeProperty("--pf-screen-height"); delete element.dataset.fit; return; }
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Measure at the content's own height: a frame's min-height gap under a short page is not room below the
        // screen, and the room above and below then reads the same whether the window grew or shrank.
        const body = element.querySelector<HTMLElement>(":scope > .pf-screen-body"), scrolled = body?.scrollTop ?? 0;
        element.style.removeProperty("--pf-screen-height");
        delete element.dataset.fit;
        element.dataset.measuring = "";
        const root = document.scrollingElement ?? document.documentElement;
        const top = element.getBoundingClientRect().top + root.scrollTop;
        // A box that lays its children out in its parent's grid (display: contents, a sideways one-line head) has no
        // box of its own: the room below is measured from the last box that has one.
        let trailing = 0, inner: HTMLElement = element;
        for (let box = element.parentElement; box && box !== document.body; box = box.parentElement) {
          if (getComputedStyle(box).display === "contents") continue;
          trailing += Math.max(0, box.getBoundingClientRect().bottom - inner.getBoundingClientRect().bottom);
          inner = box;
        }
        const height = Math.floor(window.innerHeight - top - trailing);
        delete element.dataset.measuring;
        const fixed = (element.querySelector<HTMLElement>(":scope > .pf-screen-head")?.offsetHeight ?? 0) + (element.querySelector<HTMLElement>(":scope > .pf-screen-action")?.offsetHeight ?? 0) + 20;
        if (height - fixed < minBody()) element.dataset.fit = "flow";
        else element.style.setProperty("--pf-screen-height", `${height}px`);
        if (body) body.scrollTop = scrolled; // measuring let the body grow to its content, which reset its scroll
      });
    };
    fit();
    // Anything above or below the screen can change size (fonts, images, a wrapped tab row): watch the page and every
    // box the screen sits in. A fit that lands on the same height fires nothing, so this settles at once.
    const observer = new ResizeObserver(fit);
    observer.observe(document.body);
    for (let box = element.parentElement; box && box !== document.body; box = box.parentElement) observer.observe(box);
    // The head and action rows too: an action whose buttons arrive after the first fit (a portal) changes the room left.
    element.querySelectorAll<HTMLElement>(":scope > :is(.pf-screen-head, .pf-screen-action)").forEach((row) => observer.observe(row));
    window.addEventListener("resize", fit);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener("resize", fit); };
  }, [screen, active]);
}

/** Entry-local (the "entry:" prefix, app/shell/routing.ts): a new page never inherits another screen's scroll. */
const SCROLL_STATE = "entry:pfScreenScroll";

/** The scroll this history entry saved for its screen's body: 0 on a fresh visit (a page deciding where focus lands). */
export const savedScreenScroll = (): number => Number(window.history.state?.[SCROLL_STATE] ?? 0) || 0;

/** The body's scroll belongs to its history entry: Back to a screen finds it where it was; a new visit starts at the top. */
function useScrollMemory(body: RefObject<HTMLDivElement | null>, active: boolean) {
  useLayoutEffect(() => {
    const element = body.current;
    if (!element || !active) return;
    const saved = window.history.state?.[SCROLL_STATE];
    // The body can scroll only once the screen has measured itself, a frame or two after mounting: keep trying until
    // it lands (or a half-second passes), and save nothing meanwhile, so an early 0 never overwrites the entry.
    let restoring = typeof saved === "number" && saved > 0, tries = 0, frame = 0;
    const restore = () => {
      element.scrollTop = saved;
      if (Math.abs(element.scrollTop - saved) < 2 || ++tries > 30) restoring = false;
      else frame = requestAnimationFrame(restore);
    };
    if (restoring) frame = requestAnimationFrame(restore);
    let timer = 0;
    const remember = () => {
      if (restoring) return;
      clearTimeout(timer);
      timer = window.setTimeout(() => window.history.replaceState({ ...(window.history.state ?? {}), [SCROLL_STATE]: element.scrollTop }, "", window.location.href), 150);
    };
    element.addEventListener("scroll", remember, { passive: true });
    // Leaving drops a save still waiting: the address may already be the next page's.
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); element.removeEventListener("scroll", remember); };
  }, [body, active]);
}

/**
 * One phone screen: `head` (optional), the scrolling `children`, and the screen's `action` (optional). It may stay
 * mounted when the page is not a screen (a tablet, a wider window): its wrappers then pass through (display: contents)
 * and it measures nothing, so a page that renders it in both modes keeps one tree and its state across a turn.
 */
export function PfScreen({ head, action, children, className = "" }: { head?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  const screen = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const active = usePfScreen();
  useFitToViewport(screen, active);
  useScrollMemory(body, active);
  return <div ref={screen} className={`pf-screen ${className}`.trim()} data-screen={active ? "" : undefined}>
    {head && <div className="pf-screen-head">{head}</div>}
    <div ref={body} className="pf-screen-body">{children}</div>
    {action && <div className="pf-screen-action">{action}</div>}
  </div>;
}
