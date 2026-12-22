// The spotlight overlay (docs/spotlight-tutorial-plan.md, Part 4): the page dims and blurs except around the lit
// controls, a brass ring stands around each, and the guide's paper note (portrait and name), or on the mat the coach strip
// (app/learn/tour/tour-notes.tsx), says what to do. Only the lit controls and the note can be reached (the rest of the page is made inert), focus moves to the lit control, and each step is
// announced. Presentation only: it reads a TourView (app/learn/tour/tour-runner.ts) and never touches the game.
import { focusDropped } from "../../ui/focus-landing";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { StepView, TourView } from "./tour-runner.ts";
import { focusableIn, inertAround, markLit, markUnavailable, shortcutOffLimits, topModalDialog } from "./page-inert.ts";
import { holePath, type Box } from "./spotlight-geometry.ts";
import { useSpotlightMeasure } from "./spotlight-measure.ts";
import { CoachStrip, GuideNote } from "./tour-notes.tsx";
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
   * while it plays, taps and keys on the page wait, so nothing (Done · Upgrade) skips the next step (mobile audit mat-8).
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
  /**
   * The coach strip instead of the guide's note (the mat's guided match): a slim strip that stands on this control (the
   * dock's main button), or at the top when it would cover a lit control. Absent, the note is placed beside its target.
   */
  coach?: () => Element | null;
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

/** A clipped-corner brass outline around one lit control (the Paper-Fu clipped-corner primitive). */
function Ring({ box }: { box: Box }) {
  const w = Math.max(24, box.width), h = Math.max(24, box.height), cut = Math.min(12, w / 4, h / 4), edge = 1.5;
  const points = `${cut},${edge} ${w - edge},${edge} ${w - edge},${h - cut} ${w - cut},${h - edge} ${edge},${h - edge} ${edge},${cut}`;
  return <svg className="tour-ring" style={{ left: box.left, top: box.top, width: w, height: h }} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><polygon points={points} /></svg>;
}

/** Whether focus is on something the tour keeps reachable: a lit control or the note. */
function focusIsHeld(live: readonly Element[], note: Element | null) {
  const active = document.activeElement;
  if (!active || active === document.body) return false;
  return Boolean(note?.contains(active)) || live.some((element) => element.contains(active));
}

function SpotlightStep({ step, outro, title, guide, still, coach, onNext, onPause, onSkip, onFinish }: SpotlightProps & { step: StepView | null; outro: string | null }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const id = step?.id ?? "outro";
  const cue = step?.cue;
  const textId = `tour-text-${id}`;
  const titleId = `tour-title-${id}`;
  // The view is rebuilt on every render of the surface; the effects follow the step and its current cue.
  const latest = useRef({ step, onPause });
  latest.current = { step, onPause };
  const { geometry, live, lit, noted } = useSpotlightMeasure({ step: () => latest.current.step, layerRef, noteRef, coach, keys: [id, cue, expanded, step?.lead] });

  // A do step with nothing to light yet (the control is still on its way) leaves the page alone: the tour never traps.
  const blocking = !step || step.kind === "explain" || live.length > 0;
  // Only the lit controls and the note can be reached; the lit controls are described by the note's words.
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || !blocking) return;
    const undoInert = inertAround([...live, layer]);
    const undoLit = markLit(live, textId);
    // The choices a step shows as unavailable say so, and their number keys do nothing while it lasts.
    const undoUnavailable = markUnavailable(noted.map((entry) => entry.element));
    const onKey = (event: KeyboardEvent) => { if (shortcutOffLimits(event.key, live)) { event.preventDefault(); event.stopImmediatePropagation(); } };
    window.addEventListener("keydown", onKey, true);
    return () => { undoInert(); undoLit(); undoUnavailable(); window.removeEventListener("keydown", onKey, true); };
  }, [live, noted, blocking, textId]);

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
    const words = current ? `${intro}Step ${current.number} of ${current.total}. ${current.title}. ${current.lead ? `${current.lead} ` : ""}${current.text}` : outro ?? "";
    const timer = window.setTimeout(() => setAnnouncement(words), 60);
    return () => window.clearTimeout(timer);
  }, [id, cue, step?.lead]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const scrim: CSSProperties | undefined = geometry && blocking ? { clipPath: `path(evenodd, "${holePath(geometry.layer, geometry.boxes)}")` } : undefined;
  const note = { noteRef, headingRef, place: geometry?.place ?? null, step, outro, title, guide, ids: { id, titleId, textId }, expanded, onExpand: setExpanded, onNext, onPause, onSkip, onFinish };
  return <div ref={layerRef} className={`tour-layer${still ? " is-still" : ""}`}>
    {blocking && <div className="tour-scrim" style={scrim} aria-hidden="true" />}
    {geometry?.boxes.map((box, index) => <Ring key={index} box={box} />)}
    {geometry?.notes.map(({ box, note }, index) => <span key={`note-${index}`} className="tour-tag" style={{ left: box.left + box.width / 2, top: box.top + box.height }} aria-hidden="true">{note}</span>)}
    {coach ? <CoachStrip {...note} /> : <GuideNote {...note} ready={live.length > 0} />}
    <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
  </div>;
}
