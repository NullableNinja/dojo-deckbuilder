// A tap's feedback first, its work after: the pressed button paints in the tap's own frame, and the move it asks for
// (an engine step, a phase change, a sheet opening) runs once that frame is on screen (docs/decisions/speed-battle.md, B23).
// A phase change costs more than a frame to draw; without this the press itself waited behind it.

const PRESSING = "data-pressing";

/** Runs `work` just after the browser paints its next frame (a task queued from that frame's animation callback). */
export function afterNextPaint(work: () => void): void {
  if (typeof requestAnimationFrame !== "function") { work(); return; }
  requestAnimationFrame(() => { window.setTimeout(work, 0); });
}

/**
 * The click handler for a button whose move is heavy: marks the button pressed now and runs `run` after the paint.
 * A second tap on the same button while the first waits is ignored, so one press is one move.
 */
export function pressThenRun(button: HTMLElement, run: () => void): void {
  if (button.hasAttribute(PRESSING)) return;
  button.setAttribute(PRESSING, "");
  afterNextPaint(() => { button.removeAttribute(PRESSING); run(); });
}
