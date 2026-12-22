// Stop autopilot (owner, Dec 12: no big red button to get out of auto-roll). One ember bar, pinned in the same place
// for as long as Autopilot is on. Turning Autopilot off takes effect at the next safe point: a hop already moving
// finishes, then nothing more is rolled. The run is saved after every step, so nothing is lost.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { topModalDialog } from "../learn/tour/page-inert";
import { useShellHold } from "../shell/shell-busy-hooks";

type Stopping = "after-roll" | "stopped" | null;

export function StopAutopilot({ on, busy, onStop }: { on: boolean; busy: boolean; onStop: () => void }) {
  const [stopping, setStopping] = useState<Stopping>(null);
  const bar = useRef<HTMLDivElement>(null), note = useRef<HTMLParagraphElement>(null);
  const host = useModalHost(on || stopping !== null);
  // The button gives way to a note: focus that was on it goes to the reel's heading when the bar sits in a reel, else
  // to the note, never to <body> (A11Y-D26; the board's own guard takes it on when the note goes).
  const stop = () => {
    const hadFocus = Boolean(bar.current?.contains(document.activeElement));
    onStop();
    setStopping(busy ? "after-roll" : "stopped");
    if (hadFocus) window.requestAnimationFrame(() => (host?.querySelector<HTMLElement>("h2[tabindex='-1']") ?? note.current)?.focus({ preventScroll: true }));
  };
  useEffect(() => { if (stopping === "after-roll" && !busy) setStopping("stopped"); }, [stopping, busy]);
  useEffect(() => { if (stopping !== "stopped") return; const timer = window.setTimeout(() => setStopping(null), 4000); return () => window.clearTimeout(timer); }, [stopping]);
  useEscapeWhile(on, stop);
  // Autopilot running holds the shell: notes that can wait (a sync's "progress arrived") wait for it to end.
  useShellHold("autopilot", on);
  if (!on && !stopping) return null;
  // The hidden marker stays in the screen (the bar may portal into a dialog) so the screen reserves the bar's height.
  return <><span className="saga-stopbar-space" hidden />{hostInto(host, <div className="saga-stopbar" ref={bar}>
    {on
      ? <button type="button" className="saga-stopbar-button" onClick={stop}><span className="saga-stopbar-mark" aria-hidden="true">■</span>Stop autopilot</button>
      : <p className="saga-stopbar-note" ref={note} tabIndex={-1}>{stopping === "after-roll" ? "Stopping after this roll…" : "Autopilot stopped. Your move."}</p>}
    <span className="sr-only" aria-live="polite">{stopping === "after-roll" ? "Stopping after this roll" : stopping === "stopped" ? "Autopilot stopped" : ""}</span>
  </div>)}</>;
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

/** The top modal <dialog>, watched while `watching`: a modal makes the rest of the page inert, so the bar renders inside it, at the same fixed spot. */
function useModalHost(watching: boolean): HTMLDialogElement | null {
  const [host, setHost] = useState<HTMLDialogElement | null>(null);
  useEffect(() => {
    if (!watching) { setHost(null); return; }
    const find = () => setHost(topModalDialog());
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
    return () => observer.disconnect();
  }, [watching]);
  return host;
}

function hostInto(host: HTMLElement | null, node: ReactNode): ReactNode {
  return host && host.isConnected ? createPortal(node, host) : node;
}
