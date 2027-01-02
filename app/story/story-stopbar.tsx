// Stop autopilot (owner, Dec 12: no big red button to get out of auto-roll). One ember control, in the same place for
// as long as Autopilot is on: a bar under the header on tablets and desktops; on a phone (upright or on its side) a 44px
// control in the board's dock, the last item of an open sheet or the first of a bout reel's trailing row, so it never
// takes room from the board or the reel or covers a sheet's head or options (lead, Dec 22 and #630). Turning Autopilot off takes effect at the next safe point: a hop already moving
// finishes, then nothing more is rolled. The run is saved after every step, so nothing is lost. Pressed, the control
// stays where it is as a status (same element, still focusable) until the stop has landed.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { topModalDialog } from "../learn/tour/page-inert";
import { useShellHold } from "../shell/shell-busy-hooks";
import { useMediaQuery } from "../ui/use-media-query";
import { portalSlot } from "../ui/portal-slot";

type Stopping = "after-roll" | "stopped" | null;

/** Phones, upright and on their side (the mat's own phone test, app/mat/phone-mat.tsx). */
const PHONE_QUERY = "(max-width: 720px), (max-height: 520px) and (pointer: coarse)";
const stopSlot = portalSlot();

/** Where Stop sits in the board's dock on a phone. */
export function StopSlot() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => stopSlot.offer(ref.current), []);
  return <div ref={ref} className="saga-stop-slot" />;
}

/**
 * `why`: Auto-continue's one line of why it stopped ("Stopped: an elite ahead"). A sheet covers the dock, whose Autopilot
 * cue says it, so while one is open the line also heads the sheet (placed first by CSS order); the bar keeps its height.
 */
export function StopAutopilot({ on, busy, onStop, why = null }: { on: boolean; busy: boolean; onStop: () => void; why?: string | null }) {
  const [stopping, setStopping] = useState<Stopping>(null);
  const stop = () => { onStop(); setStopping(busy ? "after-roll" : "stopped"); };
  useEffect(() => { if (stopping === "after-roll" && !busy) setStopping("stopped"); }, [stopping, busy]);
  useEffect(() => { if (stopping !== "stopped") return; const timer = window.setTimeout(() => setStopping(null), 4000); return () => window.clearTimeout(timer); }, [stopping]);
  useEscapeWhile(on, stop);
  // Autopilot running holds the shell: notes that can wait (a sync's "progress arrived") wait for it to end.
  useShellHold("autopilot", on);
  const place = useStopPlace(on || stopping !== null);
  if (!on && !stopping) return null;
  // A bar: the hidden marker stays in the screen (the bar may portal into a dialog) so the screen reserves its height.
  return <>{on && why && place.sheet && createPortal(<p className="saga-sheet-why">{why}</p>, place.sheet)}{place.kind === "bar" && <span className="saga-stopbar-space" hidden />}{hostInto(place.into, <div className={`saga-stopbar is-${place.kind}`}>
    <button type="button" className="saga-stopbar-button" aria-disabled={on ? undefined : "true"} onClick={on ? stop : undefined}>
      {on ? <><span className="saga-stopbar-mark" aria-hidden="true">■</span>Stop autopilot</> : stopping === "after-roll" ? "Stopping after this roll…" : "Autopilot stopped. Your move."}
    </button>
    <span className="sr-only" aria-live="polite">{stopping === "after-roll" ? "Stopping after this roll" : stopping === "stopped" ? "Autopilot stopped" : ""}</span>
  </div>)}</>;
}

/**
 * Where Stop goes while `watching`: an open modal makes the rest of the page inert, so it goes into the modal (on a
 * phone at a Story sheet's foot, or first in a bout reel's trailing row; else as the bar); otherwise into the dock on a
 * phone, else the bar under the header.
 */
function useStopPlace(watching: boolean): { kind: "bar" | "dock" | "sheet" | "reel"; into: HTMLElement | null; sheet?: HTMLElement | null } {
  const phone = useMediaQuery(PHONE_QUERY);
  const dock = stopSlot.useSlot();
  const host = useModalHost(watching);
  if (host?.isConnected) {
    // An open Story sheet's paper, on any screen: where the one line of why Auto-continue stopped goes.
    const sheet = host.matches(".saga-sheet") ? host.querySelector<HTMLElement>(".saga-sheet-paper") : null;
    if (phone && sheet) return { kind: "sheet", into: sheet, sheet };
    // A bout reel on a phone: the slot first in its trailing row, before Stay (app/mat/bout-reel-dialog.tsx; #630: a
    // bar above the reel took its room).
    const reelRow = phone ? host.querySelector<HTMLElement>(":scope > .bout-reel__after > .bout-reel__slot") : null;
    return reelRow ? { kind: "reel", into: reelRow } : { kind: "bar", into: host, sheet };
  }
  return phone && dock ? { kind: "dock", into: dock } : { kind: "bar", into: null };
}

/** Escape stops it too, unless a dialog of its own is open (a scene or a sheet closes first). */
function useEscapeWhile(on: boolean, stop: () => void) {
  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector("dialog[open]")) { event.preventDefault(); stop(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
}

/**
 * The top modal <dialog>, watched while `watching`: a modal makes the rest of the page inert, so the bar renders inside
 * it, at the same fixed spot. A dialog that opens takes the bar in before its first paint: the observer runs before the
 * frame is drawn, and the move is committed there and then (flushSync), not in a later task (a bout reel once drew its
 * first frame without the bar, then shifted down 60px to make room for it).
 */
function useModalHost(watching: boolean): HTMLDialogElement | null {
  const [host, setHost] = useState<HTMLDialogElement | null>(null);
  useEffect(() => {
    if (!watching) { setHost(null); return; }
    let current = topModalDialog();
    setHost(current);
    // Only a change of top dialog renders (the page below changes often while a bout plays).
    const observer = new MutationObserver(() => { const top = topModalDialog(); if (top !== current) { current = top; flushSync(() => setHost(top)); } });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
    return () => observer.disconnect();
  }, [watching]);
  return host;
}

function hostInto(host: HTMLElement | null, node: ReactNode): ReactNode {
  return host && host.isConnected ? createPortal(node, host) : node;
}
