// Measuring a spotlight step (docs/spotlight-tutorial-plan.md, Part 4): which lit controls the player can see and reach,
// the rings' boxes, and where the guide's note or the coach strip goes, measured again whenever the page moves. DOM
// only; the overlay (app/learn/tour/spotlight-overlay.tsx) draws what this measures.
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { StepView } from "./tour-runner.ts";
import { topModalDialog, withoutTourInert } from "./page-inert.ts";
import { clampBox, padBox, placeCoach, placeNote, RING_PAD, targetSelector, type Box, type NotePlace, type Size } from "./spotlight-geometry.ts";

type Found = { element: Element; live: boolean };
/** A choice the step shows as unavailable (a target's othersNote), with its note. */
export type Noted = { element: Element; note: string };
export type Geometry = { layer: Size; boxes: Box[]; place: NotePlace; notes: { box: Box; note: string }[] };

/**
 * Whether the player can see the element. A see-through one counts as hidden: on the phone mat a card that stands up
 * leaves its hand slot at opacity 0, and a ring (or focus) on that empty slot would point at nothing.
 */
function visible(element: Element) {
  if (element.getClientRects().length === 0 || element.closest("[hidden]")) return false;
  if (typeof element.checkVisibility === "function") return element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  for (let node: Element | null = element; node; node = node.parentElement) {
    const style = window.getComputedStyle(node);
    if (style.opacity === "0" || style.visibility === "hidden") return false;
  }
  return true;
}

/**
 * Whether a tap could reach the element: at a few points across it, the topmost thing under the finger (the tour's
 * own layer aside) is the element itself. A control covered by a sheet (the mat's dock under the Upgrade desk) is not
 * lit, because the player could not press it. Points off screen count as reachable: the control is scrolled to.
 */
function reachable(element: Element) {
  const box = element.getBoundingClientRect();
  // A label that lets taps through (pointer-events: none, the initiative tag) is never hit itself: its nearest holder
  // that takes taps is.
  let owner = element;
  while (owner.parentElement && window.getComputedStyle(owner).pointerEvents === "none") owner = owner.parentElement;
  const points = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25]].map(([x, y]) => [box.left + box.width * x, box.top + box.height * y]);
  return points.some(([x, y]) => {
    if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return true;
    const hit = document.elementsFromPoint(x, y).find((node) => !node.closest(".tour-layer"));
    return Boolean(hit && owner.contains(hit));
  });
}

/** Reachability as the player would have it: a control the tour made inert (lit to read) is tested without the tour. */
const reachableUnderTour = (element: Element) => (element.closest("[data-tour-inert]") ? withoutTourInert(() => reachable(element)) : reachable(element));

/**
 * The lit elements for a step, each once; look-only targets (and every target of an explain step) stay inert. While a
 * modal dialog is open only what is inside it can be reached, so only that is lit.
 */
function findTargets(step: StepView): Found[] {
  const found = new Map<Element, boolean>();
  const within = topModalDialog() ?? document;
  for (const target of step.targets) {
    for (const element of Array.from(within.querySelectorAll(targetSelector(target)))) {
      if (!visible(element) || !reachableUnderTour(element)) continue;
      const live = step.kind === "do" && !target.look;
      found.set(element, (found.get(element) ?? false) || live);
    }
  }
  return [...found].map(([element, live]) => ({ element, live }));
}

/** The other choices of a target that names one value and carries an othersNote: shown as unavailable, with the note. */
function findNoted(step: StepView, lit: ReadonlySet<Element>): Noted[] {
  const within = topModalDialog() ?? document;
  return step.targets.flatMap((target) => (target.othersNote && step.kind === "do"
    ? Array.from(within.querySelectorAll(targetSelector({ tour: target.tour }))).filter((element) => !lit.has(element) && visible(element)).map((element) => ({ element, note: target.othersNote! }))
    : []));
}

/**
 * Where the coach strip may stand on: the top of the surface's main control while the player could tap it (no sheet
 * over it), so the strip covers the dock's prompt line and never its button. Null when there is none to stand on.
 */
function coachFloor(element: Element | null, origin: DOMRect): number | null {
  if (!element || !visible(element) || !reachableUnderTour(element)) return null;
  const top = element.getBoundingClientRect().top - origin.top;
  return top > origin.height / 2 ? top : null;
}

const sameGeometry = (a: Geometry | null, b: Geometry) => JSON.stringify(a) === JSON.stringify(b);
const sameElements = (a: readonly Element[], b: readonly Element[]) => a.length === b.length && a.every((element, index) => element === b[index]);

type MeasureInput = {
  step: () => StepView | null;
  layerRef: RefObject<HTMLDivElement | null>;
  noteRef: RefObject<HTMLElement | null>;
  /** The coach strip's floor (the surface's main control); absent, the guide's note is placed beside its target. */
  coach?: () => Element | null;
  /** Measure again from scratch when any of these change (the step, its cue, the note opened or folded). */
  keys: readonly unknown[];
};

/** The lit controls, the layer and the note, measured again on every resize, scroll, zoom or change on the page. */
export function useSpotlightMeasure({ step, layerRef, noteRef, coach, keys }: MeasureInput) {
  const fullSize = useRef<Size | null>(null);
  const [geometry, setGeometry] = useState<Geometry | null>(null);
  const [live, setLive] = useState<Element[]>([]);
  const [noted, setNoted] = useState<Noted[]>([]);
  /** Every element the step lights, live or to read, as last measured. */
  const lit = useRef<Element[]>([]);
  useLayoutEffect(() => {
    fullSize.current = null;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const layer = layerRef.current;
      const note = noteRef.current;
      if (!layer || !note) return;
      const origin = layer.getBoundingClientRect();
      const current = step();
      const found = current ? findTargets(current) : [];
      lit.current = found.map((entry) => entry.element);
      const notedNow = current ? findNoted(current, new Set(lit.current)) : [];
      const boxes = found.map(({ element }) => { const box = element.getBoundingClientRect(); return clampBox(padBox({ left: box.left - origin.left, top: box.top - origin.top, width: box.width, height: box.height }, RING_PAD), { width: origin.width, height: origin.height }); });
      const size = note.getBoundingClientRect();
      const layerSize = { width: origin.width, height: origin.height };
      let place: NotePlace;
      if (coach) place = placeCoach(layerSize, boxes, size.height, coachFloor(coach(), origin));
      else {
        // The note's full size is read only while it is shown whole: not folded to a strip, not narrowed beside a target.
        const fullWidth = Math.min(440, origin.width - 32);
        if (!note.classList.contains("is-folded") && size.width >= fullWidth - 1) fullSize.current = { width: fullWidth, height: size.height };
        place = placeNote(layerSize, boxes, fullSize.current ?? { width: 440, height: size.height });
      }
      const notes = notedNow.map(({ element, note }) => { const box = element.getBoundingClientRect(); return { box: { left: box.left - origin.left, top: box.top - origin.top, width: box.width, height: box.height }, note }; });
      const next = { layer: layerSize, boxes, place, notes };
      setGeometry((previous) => (sameGeometry(previous, next) ? previous : next));
      const liveNow = found.filter((entry) => entry.live).map((entry) => entry.element);
      setLive((previous) => (sameElements(previous, liveNow) ? previous : liveNow));
      setNoted((previous) => (sameElements(previous.map((entry) => entry.element), notedNow.map((entry) => entry.element)) ? previous : notedNow));
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(measure); };
    measure();
    return watchPage(schedule, () => window.cancelAnimationFrame(frame));
  }, keys); // eslint-disable-line react-hooks/exhaustive-deps
  return { geometry, live, lit, noted };
}

/** Calls `schedule` on every change that can move a lit control; returns the undo (which also runs `stop`). */
function watchPage(schedule: () => void, stop: () => void) {
  const mutations = new MutationObserver(schedule);
  mutations.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "data-tour", "open", "aria-pressed", "hidden"] });
  const resize = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
  resize?.observe(document.documentElement);
  // A control that slides into place (the hand rising) is measured again once its move has finished.
  const windowEvents = ["resize", "orientationchange"] as const;
  const documentEvents = ["transitionend", "animationend"] as const;
  for (const name of windowEvents) window.addEventListener(name, schedule);
  window.addEventListener("scroll", schedule, true);
  for (const name of documentEvents) document.addEventListener(name, schedule, true);
  window.visualViewport?.addEventListener("resize", schedule);
  window.visualViewport?.addEventListener("scroll", schedule);
  // A control can also move with no event the page reports (a fanned card settling once its :has() lift applies), so a
  // slow heartbeat keeps the ring on it. Measuring is a handful of rectangles; an unchanged result renders nothing.
  const heartbeat = window.setInterval(schedule, 250);
  return () => {
    window.clearInterval(heartbeat);
    stop();
    mutations.disconnect();
    resize?.disconnect();
    for (const name of windowEvents) window.removeEventListener(name, schedule);
    window.removeEventListener("scroll", schedule, true);
    for (const name of documentEvents) document.removeEventListener(name, schedule, true);
    window.visualViewport?.removeEventListener("resize", schedule);
    window.visualViewport?.removeEventListener("scroll", schedule);
  };
}
