// Page tabs: index-divider tabs over one panel, for pages that would otherwise stack many sections in one long scroll
// (Settings, Collection, the Card Library, the Personnel File, the match result, Case Files, the card inspector). It is
// also a pager, the app's left/right movement between sections: swipe the panel sideways on a touch screen, swipe two
// fingers sideways on a trackpad (app/ui/pager-swipe.ts decides both), or use the ‹ › buttons beside the "2 of 5" counter
// (shown only when the tab row is too wide to fit).
// Arrow keys, Home and End move between tabs. A turn by swipe or button moves focus to the new panel and is announced
// politely; reduced motion turns pages without the slide. Inactive pages are never rendered, so the screen reader and
// the Tab key only meet the current one. The chosen tab can be remembered. A page can also turn itself (`advance`: The
// Fundamentals moving on to the next exam after a pass).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { replaceRoute, type SiteRoute } from "../shell/routing";
import { keyedTab, NO_WHEEL_GESTURE, showsSteps, startsGesture, swipeDirection, turnPage, wheelPixels, wheelTurn } from "./pager-swipe";
import { prefersReducedMotion } from "./paper-toast-context";
import { useMediaQuery } from "./use-media-query";
import { SAVE_PREFIX, tryWrite, visitStorage } from "../platform/save-store.ts";

import { TaskDot } from "./task-dot";
import type { OpenTask } from "../today/open-tasks.ts";

/** `tasks`: open work behind the tab, shown as a notification dot (app/today/open-tasks.ts). */
export type PageTab<T extends string> = { id: T; label: string; hint?: string; tasks?: readonly OpenTask[] };

/**
 * The tab the page shows, remembered in sessionStorage under `storageKey` (when given) for the rest of the visit.
 * `initial` is the tab the address names (#settings/look): it wins over the remembered one, on arrival and whenever
 * the address changes while the page is open (Back, a link to another tab).
 */
export function usePageTab<T extends string>(tabs: PageTab<T>[], storageName?: string, initial?: T) {
  // Every visit record lives under the site's prefix (app/platform/save-manifest.ts lists them).
  const storageKey = storageName && (storageName.startsWith(SAVE_PREFIX) ? storageName : `${SAVE_PREFIX}${storageName}`);
  const [tab, setTab] = useState<T>(() => {
    if (initial) return initial;
    const saved = storageKey ? visitStorage.getItem(storageKey) : null;
    if (tabs.some((entry) => entry.id === saved)) return saved as T;
    return tabs[0].id;
  });
  const choose = (next: T) => { setTab(next); if (storageKey) tryWrite(visitStorage, storageKey, next); };
  useEffect(() => { if (initial && tabs.some((entry) => entry.id === initial)) choose(initial); }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  return [tab, choose] as const;
}

type Start = { x: number; y: number; at: number; ignored: boolean; pointer: number };

/** Places that own their own drags or text: a swipe or a trackpad gesture that starts there never turns the page. */
const OWNS_DRAGS = "[data-pager-ignore], input, textarea, select, [contenteditable=true]";
/** Marks every pager's panel, so a gesture is only ever handled by the innermost pager it starts in. */
const PANEL_MARK = "data-pager-panel";

/**
 * True when a gesture starting at `target` is not this pager's to take: it starts in a pager nested inside this one,
 * in a dialog portalled out of the panel (React still bubbles its pointer events here), or somewhere inside the panel
 * that owns its own drags or text.
 */
function belongsElsewhere(target: Element, panel: Element) {
  if (target.closest(`[${PANEL_MARK}]`) !== panel) return true;
  const owner = target.closest(OWNS_DRAGS);
  return Boolean(owner && panel.contains(owner));
}

/** True when something between `target` and the panel scrolls sideways itself (a tab strip, a table, a carousel). */
function scrollsSideways(target: Element, panel: Element) {
  for (let node: Element | null = target; node && node !== panel; node = node.parentElement) {
    const { overflowX } = getComputedStyle(node);
    if ((overflowX === "auto" || overflowX === "scroll") && node.scrollWidth > node.clientWidth + 1) return true;
  }
  return false;
}

/** The top edge of the nearest box that scrolls `element` vertically (the viewport's, 0, when the page scrolls). */
function scrollerTop(element: Element) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return Math.max(0, node.getBoundingClientRect().top);
  }
  return 0;
}

/**
 * Two-finger trackpad swipes over the panel: a ref callback that listens for wheel events on it (not passive, so the
 * pager can keep a sideways swipe from also being the browser's back/forward gesture) and calls `onTurn` with +1 or -1
 * once per swipe. The gesture survives the panel being replaced by the next page.
 */
function useTrackpadSwipe(onTurn: (direction: -1 | 1) => void, enabled: boolean) {
  const gesture = useRef(NO_WHEEL_GESTURE);
  const latest = useRef({ onTurn, enabled });
  latest.current = { onTurn, enabled };
  return useCallback((panel: HTMLDivElement) => {
    const onWheel = (event: WheelEvent) => {
      if (!latest.current.enabled) return;
      const target = event.target as Element;
      const ignored = startsGesture(gesture.current, event.timeStamp) && (event.ctrlKey || belongsElsewhere(target, panel) || scrollsSideways(target, panel));
      const step = wheelTurn(gesture.current, { deltaX: wheelPixels(event.deltaX, event.deltaMode, window.innerWidth), deltaY: wheelPixels(event.deltaY, event.deltaMode, window.innerHeight), at: event.timeStamp, ignored });
      gesture.current = step.gesture;
      if (step.claimed) event.preventDefault();
      if (step.direction) latest.current.onTurn(step.direction);
    };
    panel.addEventListener("wheel", onWheel, { passive: false });
    return () => panel.removeEventListener("wheel", onWheel);
  }, []);
}

/**
 * The pager behaviour on its own, for tab rows that keep their own look (the Personnel File, the Backstory): touch and
 * trackpad swipes on the panel, the slide class, the live announcement and `turnTo`. `labels` are the page names, in
 * order.
 */
export function usePager({ labels, at, onTurn, enabled = true }: { labels: string[]; at: number; onTurn: (index: number) => void; enabled?: boolean }) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const start = useRef<Start | null>(null);
  const [slide, setSlide] = useState<"" | "from-left" | "from-right">("");
  const [announce, setAnnounce] = useState("");
  const focusOnArrival = useRef(false);
  /** Turns to `index`; `announcement` replaces the plain "Page 2 of 5, Alice" when the page has more to say. */
  const turnTo = (index: number, focusPanel: boolean, announcement?: string) => {
    if (index === at || index < 0 || index >= labels.length) return;
    setSlide(prefersReducedMotion() ? "" : index > at ? "from-right" : "from-left");
    focusOnArrival.current = focusPanel;
    onTurn(index);
    setAnnounce(announcement ?? `Page ${index + 1} of ${labels.length}, ${labels[index]}`);
  };
  // A turn by swipe or button starts the new page at its top (when the reader had scrolled past it) and focuses it,
  // once the new page is on screen: a turn from a native event (the trackpad's wheel) or from an effect can render
  // after the next frame, and focusing the outgoing page would drop focus to the document body when it is removed.
  useEffect(() => {
    const panel = panelRef.current;
    if (!focusOnArrival.current || !panel) return;
    focusOnArrival.current = false;
    const covered = parseFloat(getComputedStyle(panel).scrollMarginTop) || 0; // room taken by sticky headers above it
    if (panel.getBoundingClientRect().top < scrollerTop(panel) + covered) panel.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    panel.focus({ preventScroll: true });
  }, [at]);
  const listenForTrackpad = useTrackpadSwipe((direction) => turnTo(turnPage(at, direction, labels.length), true), enabled);
  const panelProps = {
    [PANEL_MARK]: "",
    ref: useCallback((panel: HTMLDivElement) => {
      panelRef.current = panel;
      const stopListening = listenForTrackpad(panel);
      return () => { stopListening(); if (panelRef.current === panel) panelRef.current = null; };
    }, [listenForTrackpad]),
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (!enabled || event.pointerType === "mouse" || !event.isPrimary) return;
      start.current = { x: event.clientX, y: event.clientY, at: event.timeStamp, pointer: event.pointerId, ignored: belongsElsewhere(event.target as Element, event.currentTarget) };
    },
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
      const begun = start.current;
      start.current = null;
      if (!begun || begun.pointer !== event.pointerId) return;
      const direction = swipeDirection({ dx: event.clientX - begun.x, dy: event.clientY - begun.y, ms: event.timeStamp - begun.at, startX: begun.x, viewportWidth: window.innerWidth, ignored: begun.ignored });
      if (direction) turnTo(turnPage(at, direction, labels.length), true);
    },
    onPointerCancel: () => { start.current = null; },
    onAnimationEnd: () => setSlide(""),
  };
  return { turnTo, panelProps, slideClass: slide ? ` is-${slide}` : "", announcement: <span className="sr-only" aria-live="polite">{announce}</span> };
}

/**
 * The ‹ 2 of 5 › buttons, at every width (beside the tabs on wide screens, a row of their own on narrow ones), from
 * `minPages` pages: with fewer, every tab fits on one row and already says where you are (swipes still work).
 */
export function PagerSteps({ labels, at, onStep, minPages = 5, nameCurrent }: { labels: string[]; at: number; onStep: (index: number) => void; minPages?: number; nameCurrent?: boolean }) {
  if (labels.length < Math.max(2, minPages)) return null;
  return <div className="page-tabs-pager">
    <button type="button" className="page-tabs-step" onClick={() => onStep(at - 1)} disabled={at === 0} aria-label={at > 0 ? `Previous: ${labels[at - 1]}` : "Previous"}><span aria-hidden="true">‹</span></button>
    <span className="page-tabs-count" aria-hidden="true">{nameCurrent && `${labels[at]} · `}{at + 1} of {labels.length}</span>
    <button type="button" className="page-tabs-step" onClick={() => onStep(at + 1)} disabled={at === labels.length - 1} aria-label={at < labels.length - 1 ? `Next: ${labels[at + 1]}` : "Next"}><span aria-hidden="true">›</span></button>
  </div>;
}

/** A turn the page asks for by itself: to the tab `to`, saying `announce`. A new object turns again. */
export type PageAdvance<T extends string> = { to: T; announce: string };

/**
 * `pager` (default on) adds swipe and the ‹ › counter; turn it off for tab rows that sit inside something that owns
 * horizontal drags. `className` styles a variant (for example a compact strip inside a sheet). `advance` turns the
 * page like the › button does (slide, focus on the new panel), with the page's own announcement.
 *
 * The phone folder variant (docs/design/pages/pages-plan.md, M2): `route` gives every tab its own address
 * (#settings/look). A turn *replaces* the history entry, so Back leaves the page in one press however many tabs were
 * turned; the page reads the tab back from the address, which wins over the remembered one. `sticky` keeps the strip
 * under the top bar on phones, with the ‹ n of N › steps at its ends from five tabs (or whenever it overflows); the
 * row snaps whole tabs to its start, so a label is never cut mid-word there.
 */
export function PageTabs<T extends string>({ id, label, tabs, value, onChange, children, pager = true, className = "", advance = null, route, sticky = false, nameCurrent }: { id: string; label: string; tabs: PageTab<T>[]; value: T; onChange: (tab: T) => void; children: ReactNode; pager?: boolean; className?: string; advance?: PageAdvance<T> | null; route?: (tab: T) => SiteRoute; sticky?: boolean; nameCurrent?: boolean }) {
  const at = Math.max(0, tabs.findIndex((entry) => entry.id === value));
  const labels = tabs.map((entry) => entry.label);
  const change = (tab: T) => { onChange(tab); if (route) replaceRoute(route(tab)); };
  const { turnTo, panelProps, slideClass, announcement } = usePager({ labels, at, onTurn: (index) => change(tabs[index].id), enabled: pager });
  // The ‹ › steps show only when the tab row does not fit on one line (docs/design/nav-shell/plan.md, M8). Measured
  // before the first paint, so the row of steps never arrives late and shifts the page under a restored scroll.
  const rowRef = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const measure = () => setOverflowing(row.scrollWidth > row.clientWidth + 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [tabs.length]);
  // When the tab row scrolls sideways (phones), keep the chosen tab in it without moving the page.
  const activeTabId = `${id}-tab-${tabs[at]?.id ?? value}`;
  useEffect(() => {
    const tab = document.getElementById(activeTabId);
    const row = tab?.parentElement;
    if (!tab || !row || row.scrollWidth <= row.clientWidth) return;
    const tabBounds = tab.getBoundingClientRect();
    const rowBounds = row.getBoundingClientRect();
    // A row that fades its trailing edge (the phone folder strip) keeps the open tab clear of the fade, so its label
    // is never read cut short.
    const fade = getComputedStyle(row).maskImage?.startsWith("linear-gradient") || getComputedStyle(row).getPropertyValue("-webkit-mask-image").startsWith("linear-gradient") ? 26 : 0;
    // A snapping row (the folder strip) brings a hidden tab to its start, where the snap keeps it; others nudge it in.
    const snaps = getComputedStyle(row).scrollSnapType.startsWith("x");
    if (tabBounds.left < rowBounds.left) row.scrollLeft += tabBounds.left - rowBounds.left - (snaps ? 0 : 8);
    else if (tabBounds.right > rowBounds.right - fade) row.scrollLeft += snaps ? tabBounds.left - rowBounds.left : tabBounds.right - rowBounds.right + fade + 8;
  }, [activeTabId, overflowing]);
  // Turns once per request (a new `advance` object), whatever else re-renders.
  useEffect(() => { if (advance) turnTo(tabs.findIndex((entry) => entry.id === advance.to), true, advance.announce); }, [advance]);
  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next = keyedTab(event.key, at, tabs.length);
    if (next < 0) return;
    event.preventDefault();
    turnTo(next, false);
    document.getElementById(`${id}-tab-${tabs[next].id}`)?.focus();
  };

  // The folder strip counts its tabs from five on phones only; wide screens show every tab in full.
  const phoneStrip = useMediaQuery("(max-width: 860px)");
  const steps = pager && showsSteps(tabs.length, overflowing, (sticky || Boolean(nameCurrent)) && phoneStrip);
  return <div className={`page-tabs-shell${pager ? " is-pager" : ""}${sticky ? " is-sticky" : ""}${className ? ` ${className}` : ""}`}>
    <div className="page-tabs-bar">
      <div ref={rowRef} className="page-tabs" role="tablist" aria-label={label} style={{ ["--tab-count" as string]: tabs.length }}>{tabs.map((entry, index) => <button key={entry.id} type="button" role="tab" id={`${id}-tab-${entry.id}`} aria-selected={value === entry.id} aria-controls={`${id}-panel`} tabIndex={value === entry.id ? 0 : -1} className={value === entry.id ? "is-on" : ""} onClick={() => turnTo(index, false)} onKeyDown={move}>
        <b>{entry.label}{entry.tasks && <TaskDot tasks={entry.tasks} className="task-dot--inline" />}</b>{entry.hint && <small>{entry.hint}</small>}
      </button>)}</div>
      {steps && <PagerSteps labels={labels} at={at} onStep={(index) => turnTo(index, true)} minPages={2} nameCurrent={nameCurrent} />}
    </div>
    <div {...panelProps} key={value} className={`page-tabpanel${slideClass}`} role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${value}`} tabIndex={-1}>{children}</div>
    {pager && announcement}
  </div>;
}
