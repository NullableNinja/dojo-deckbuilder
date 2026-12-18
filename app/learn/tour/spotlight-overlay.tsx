// The spotlight overlay (docs/spotlight-tutorial-plan.md, Part 4): the page dims and blurs except around the lit
// controls, a brass ring stands around each, and the guide's paper note (portrait and name) says what to do. Only the lit controls and
// the note can be reached (the rest of the page is made inert), focus moves to the lit control, and each step is
// announced. Presentation only: it reads a TourView (app/learn/tour/tour-runner.ts) and never touches the game.
import { focusDropped } from "../../ui/focus-landing";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { StepView, TourView } from "./tour-runner.ts";
import { focusableIn, inertAround, markLit, topModalDialog, withoutTourInert } from "./page-inert.ts";
import { clampBox, holePath, padBox, placeNote, RING_PAD, targetSelector, type Box, type NotePlace, type Size } from "./spotlight-geometry.ts";
import "./spotlight.css";
import { useShellHold } from "../../shell/shell-busy-hooks";

type SpotlightProps = {
  view: TourView;
  /** The tour's title (the note's eyebrow) and this run's guide (`art`: the portrait's URL). */
  title: string;
  guide: { name: string; art?: string };
  /** The surface is busy with a moment of its own (a face-off, a hit): the overlay waits until it has played out. */
  hold: boolean;
  /**
   * The moment held for is the match playing out between two steps (a hit landing), not something the player answers:
   * while it plays, taps and keys on the page wait, so nothing (Proceed to Ascend) skips the next step (mobile audit mat-8).
   */
  shield?: boolean;
  /** Reduced motion: no glide, no breathing ring, no fade. */
  still: boolean;
  onNext: () => void;
  onPause: () => void;
  onResume: () => void;
  onSkip: () => void;
  onFinish: () => void;
  /**
   * Where the paused and waiting chip sits: "top" (the mat's corner) or "bottom" (fixed above the surface's bottom bars,
   * which set --pf-tour-chip-lift), for a surface whose top corner holds a control the paused player needs.
   */
  chipPlace?: "top" | "bottom";
  /** Where focus goes when the tour lets go and the control focused before is gone (the mat's main button). */
  returnFocus?: () => HTMLElement | null;
};

/** Where the overlay lives: inside the open modal dialog when there is one (everything outside it is inert), else <body>. */
function usePortalHost(): Element | null {
  const [host, setHost] = useState<Element | null>(() => (typeof document === "undefined" ? null : topModalDialog() ?? document.body));
  useEffect(() => {
    const update = () => setHost(topModalDialog() ?? document.body);
    const observer = new MutationObserver(update);
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"], childList: true });
    update();
    return () => observer.disconnect();
  }, []);
  return host;
}

/** Hands focus back when the tour lets go (pause, skip, end): to where it was, or to the surface's main control. */
function useFocusReturn(active: boolean, fallback?: () => HTMLElement | null) {
  const before = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!active) return;
    before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      // <body> is no place to return to (the control that had focus was removed): the page's own heading is.
      const target = before.current?.isConnected && !focusDropped(before.current, document.body) && !before.current.closest("[inert]") ? before.current : fallback?.() ?? null;
      window.requestAnimationFrame(() => target?.focus({ preventScroll: true }));
    };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function SpotlightTour(props: SpotlightProps) {
  const { view, hold } = props;
  // Any tour on the spotlight (the first match on either printing, the Forge's how-to) holds the shell while it runs or
  // waits paused; a page that mounts the overlay with no tour under way (the Forge) leaves the shell quiet.
  useShellHold("tour", view.status !== "ended");
  const host = usePortalHost();
  const showing = view.status !== "ended" && !hold;
  // Focus goes back only when the tour lets go (pause, skip, the end), not while it waits out a moment of the match.
  useFocusReturn(view.status === "running" || view.status === "outro", props.returnFocus);
  if (host && view.status === "running" && hold && props.shield) return createPortal(<TourShield />, host);
  if (!host || !showing) return null;
  const place = props.chipPlace ?? "top";
  if (view.status === "paused") return createPortal(<TourChip label="Tour paused" action="Resume tour" onAction={props.onResume} place={place} />, host);
  if (view.status === "outro") return createPortal(<SpotlightStep {...props} step={null} outro={view.text} />, host);
  if (view.status !== "running") return null;
  if (view.step.waiting) return createPortal(<TourChip label={view.step.waiting} action="Skip tour" onAction={props.onSkip} live place={place} />, host);
  return createPortal(<SpotlightStep key={view.step.id} {...props} step={view.step} outro={null} />, host);
}

/** A clear layer over the page while the match plays out between steps: nothing under it takes a tap or a key. */
function TourShield() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? inertAround([ref.current]) : undefined), []);
  return <div ref={ref} className="tour-shield" aria-hidden="true" />;
}

/** The small chip while the tour waits for the match, or while it is paused. 44px tall; the page stays live. */
function TourChip({ label, action, onAction, live = false, place }: { label: string; action: string; onAction: () => void; live?: boolean; place: "top" | "bottom" }) {
  return <div className={`tour-chip${live ? " is-waiting" : ""}${place === "bottom" ? " is-bottom" : ""}`} role={live ? "status" : undefined}>
    <span className="tour-chip-label">{label}</span>
    <button type="button" className="tour-chip-action" onClick={onAction}>{action}</button>
  </div>;
}

type Found = { element: Element; live: boolean };
type Geometry = { layer: Size; boxes: Box[]; place: NotePlace };

/** A clipped-corner brass outline around one lit control (the Paper-Fu clipped-corner primitive). */
function Ring({ box }: { box: Box }) {
  const w = Math.max(24, box.width), h = Math.max(24, box.height), cut = Math.min(12, w / 4, h / 4), edge = 1.5;
  const points = `${cut},${edge} ${w - edge},${edge} ${w - edge},${h - cut} ${w - cut},${h - edge} ${edge},${h - edge} ${edge},${cut}`;
  return <svg className="tour-ring" style={{ left: box.left, top: box.top, width: w, height: h }} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><polygon points={points} /></svg>;
}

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
 * own layer aside) is the element itself. A control covered by a sheet (the mat's dock under the Ascend desk) is not
 * lit, because the player could not press it. Points off screen count as reachable: the control is scrolled to.
 */
function reachable(element: Element) {
  const box = element.getBoundingClientRect();
  const points = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25]].map(([x, y]) => [box.left + box.width * x, box.top + box.height * y]);
  return points.some(([x, y]) => {
    if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return true;
    const hit = document.elementsFromPoint(x, y).find((node) => !node.closest(".tour-layer"));
    return Boolean(hit && element.contains(hit));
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

/** Whether focus is on something the tour keeps reachable: a lit control or the note. */
function focusIsHeld(live: readonly Element[], note: Element | null) {
  const active = document.activeElement;
  if (!active || active === document.body) return false;
  return Boolean(note?.contains(active)) || live.some((element) => element.contains(active));
}

const sameGeometry = (a: Geometry | null, b: Geometry) => JSON.stringify(a) === JSON.stringify(b);
const sameElements = (a: readonly Element[], b: readonly Element[]) => a.length === b.length && a.every((element, index) => element === b[index]);

function SpotlightStep({ step, outro, title, guide, still, onNext, onPause, onSkip, onFinish }: SpotlightProps & { step: StepView | null; outro: string | null }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const fullSize = useRef<Size | null>(null);
  const [geometry, setGeometry] = useState<Geometry | null>(null);
  const [live, setLive] = useState<Element[]>([]);
  /** Every element the step lights, live or to read, as last measured. */
  const lit = useRef<Element[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const strip = geometry?.place.side === "strip-top" || geometry?.place.side === "strip-bottom";
  const folded = strip && !expanded;
  const id = step?.id ?? "outro";
  const cue = step?.cue;
  const textId = `tour-text-${id}`;
  const titleId = `tour-title-${id}`;
  // The view is rebuilt on every render of the surface; the effects follow the step and its current cue.
  const latest = useRef({ step, onPause });
  latest.current = { step, onPause };

  // Measure: the lit controls, the layer and the note, again on every resize, scroll, zoom or change on the page.
  useLayoutEffect(() => {
    fullSize.current = null;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const layer = layerRef.current;
      const note = noteRef.current;
      if (!layer || !note) return;
      const origin = layer.getBoundingClientRect();
      const current = latest.current.step;
      const found = current ? findTargets(current) : [];
      lit.current = found.map((entry) => entry.element);
      const boxes = found.map(({ element }) => { const box = element.getBoundingClientRect(); return clampBox(padBox({ left: box.left - origin.left, top: box.top - origin.top, width: box.width, height: box.height }, RING_PAD), { width: origin.width, height: origin.height }); });
      const size = note.getBoundingClientRect();
      // The note's full size is read only while it is shown whole: not folded to a strip, not narrowed beside a target.
      const fullWidth = Math.min(440, origin.width - 32);
      if (!note.classList.contains("is-folded") && size.width >= fullWidth - 1) fullSize.current = { width: fullWidth, height: size.height };
      const layerSize = { width: origin.width, height: origin.height };
      const next = { layer: layerSize, boxes, place: placeNote(layerSize, boxes, fullSize.current ?? { width: 440, height: size.height }) };
      setGeometry((current) => (sameGeometry(current, next) ? current : next));
      const liveNow = found.filter((entry) => entry.live).map((entry) => entry.element);
      setLive((current) => (sameElements(current, liveNow) ? current : liveNow));
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(measure); };
    measure();
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "data-tour", "open", "aria-pressed", "hidden"] });
    const resize = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    resize?.observe(document.documentElement);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    // A control that slides into place (the hand rising) is measured again once its move has finished.
    document.addEventListener("transitionend", schedule, true);
    document.addEventListener("animationend", schedule, true);
    window.addEventListener("orientationchange", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    // A control can also move with no event the page reports (a fanned card settling once its :has() lift applies), so a
    // slow heartbeat keeps the ring on it. Measuring is a handful of rectangles; an unchanged result renders nothing.
    const heartbeat = window.setInterval(schedule, 250);
    return () => {
      window.clearInterval(heartbeat);
      window.cancelAnimationFrame(frame);
      mutations.disconnect();
      resize?.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      document.removeEventListener("transitionend", schedule, true);
      document.removeEventListener("animationend", schedule, true);
      window.removeEventListener("orientationchange", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
    };
  }, [id, cue, expanded]);

  // A do step with nothing to light yet (the control is still on its way) leaves the page alone: the tour never traps.
  const blocking = !step || step.kind === "explain" || live.length > 0;
  // Only the lit controls and the note can be reached; the lit controls are described by the note's words.
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || !blocking) return;
    const undoInert = inertAround([...live, layer]);
    const undoLit = markLit(live, textId);
    return () => { undoInert(); undoLit(); };
  }, [live, blocking, textId]);

  // Focus: the lit control on a do step, the note's heading on an explain step (Tab then reaches Next). A control off
  // screen is brought into view first, at once under reduced motion. Within a step, focus follows the lit controls when
  // the one it was on goes away (Proceed pressed, the hand card now lit), and is otherwise left where the player put it.
  const focused = useRef(false);
  useEffect(() => {
    if (!geometry) return;
    if (focused.current && focusIsHeld(live, noteRef.current)) return;
    const control = live.map(focusableIn).find(Boolean);
    if (latest.current.step?.kind === "do" && !control) return;
    focused.current = true;
    if (control) {
      control.scrollIntoView({ block: "nearest", inline: "nearest", behavior: still ? "auto" : "smooth" });
      control.focus({ preventScroll: true });
    } else {
      // Something lit only to read (the Forge's Play button on its Done screen) may start below the fold: it is brought
      // to the middle of the screen, clear of fixed bars, so the ring and the note both fit.
      const [first] = lit.current;
      const box = first?.getBoundingClientRect();
      if (first && box && (box.top < 0 || box.bottom > window.innerHeight)) first.scrollIntoView({ block: "center", inline: "nearest", behavior: still ? "auto" : "smooth" });
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [geometry, live, still]);

  // Announce each step and each change of instruction within a step.
  useEffect(() => {
    const current = latest.current.step;
    const intro = current?.number === 1 ? `${guide.name} is your guide. ` : "";
    const words = current ? `${intro}Step ${current.number} of ${current.total}. ${current.title}. ${current.text}` : outro ?? "";
    const timer = window.setTimeout(() => setAnnouncement(words), 60);
    return () => window.clearTimeout(timer);
  }, [id, cue]); // eslint-disable-line react-hooks/exhaustive-deps

  // Escape pauses (it never throws the tour away); the page's own Escape handlers do not see it.
  useEffect(() => {
    if (!latest.current.step) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      latest.current.onPause();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [id]);

  const place = geometry?.place;
  const noteStyle: CSSProperties = place ? (place.side === "strip-bottom" ? { left: place.left, bottom: 16, width: place.width } : { left: place.left, top: place.top, width: place.width }) : { visibility: "hidden" };
  const scrim: CSSProperties | undefined = geometry && blocking ? { clipPath: `path(evenodd, "${holePath(geometry.layer, geometry.boxes)}")` } : undefined;
  return <div ref={layerRef} className={`tour-layer${still ? " is-still" : ""}`}>
    {blocking && <div className="tour-scrim" style={scrim} aria-hidden="true" />}
    {geometry?.boxes.map((box, index) => <Ring key={index} box={box} />)}
    <section ref={noteRef} className={`tour-note is-${place?.side ?? "centre"}${folded ? " is-folded" : ""}`} data-tour-step={id} style={noteStyle} aria-labelledby={titleId}>
      <span className="tour-note-tape" aria-hidden="true" />
      <span className="tour-guide-wrap" aria-hidden="true">
        <span className="tour-guide">{guide.art ? <img src={guide.art} alt="" /> : <b>{guide.name.slice(0, 1)}</b>}</span>
        <b className="tour-guide-name">{guide.name}</b>
      </span>
      <div className="tour-note-copy">
        <span className="tour-eyebrow">{title}{step && <> · <span className="tour-count">Step {step.number} of {step.total}</span></>}</span>
        <h2 id={titleId} ref={headingRef} tabIndex={-1}>{step?.title ?? "All yours"}</h2>
        <p id={textId} className={folded ? "sr-only" : undefined}>{step?.text ?? outro}</p>
        {folded && step?.brief && <p className="tour-brief" aria-hidden="true">{step.brief}</p>}
        {step && <ol className="tour-dots" aria-hidden="true">{Array.from({ length: step.total }, (_, index) => <li key={index} className={index + 1 < step.number ? "is-done" : index + 1 === step.number ? "is-current" : undefined} />)}</ol>}
        <div className="tour-actions">
          {!step && <button type="button" className="tour-next" onClick={onFinish}>Finish tour</button>}
          {step?.kind === "explain" && <button type="button" className="tour-next" onClick={onNext}>{step.nextLabel}</button>}
          {step?.kind === "do" && !(folded && step.brief) && <span className="tour-do-hint">{live.length ? "Use the lit control" : "Getting it ready…"}</span>}
          {strip && <button type="button" className="tour-quiet" aria-expanded={expanded} aria-controls={textId} onClick={() => setExpanded((open) => !open)}>{expanded ? "Hide instructions" : "Instructions"}</button>}
          {step && <button type="button" className="tour-quiet" onClick={onPause} aria-keyshortcuts="Escape">Pause</button>}
          {step && <button type="button" className="tour-quiet tour-quit" onClick={onSkip}>Skip tour</button>}
        </div>
      </div>
      {place?.pointer != null && <span className={`tour-pointer tour-pointer--${place.side}`} style={{ left: place.pointer }} aria-hidden="true" />}
    </section>
    <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
  </div>;
}
