// A tap's feedback first, its work after: the pressed button paints in the tap's own frame, and the move it asks for
// (an engine step, a phase change, a sheet opening) runs once that frame is on screen (docs/decisions/speed-battle.md, B23).
// A phase change costs more than a frame to draw; without this the press itself waited behind it.

const PRESSING = "data-pressing";
/** The press whose move is waiting for the paint: one at a time on the whole page, so a second button's tap in that
 * window cannot run a move against the state the first one is about to change (two answers to one question). */
let waiting = false;

/** Runs `work` just after the browser paints its next frame (a task queued from that frame's animation callback). */
export function afterNextPaint(work: () => void): void {
  if (typeof requestAnimationFrame !== "function") { work(); return; }
  requestAnimationFrame(() => { window.setTimeout(work, 0); });
}

/**
 * The click (or key) handler for a control whose move is heavy: marks it pressed now and runs `run` after the paint.
 * Any other press while one waits is ignored, so one press is one move. `button` may be null (a key with no control on
 * screen): the move still waits its turn.
 */
export function pressThenRun(button: HTMLElement | null, run: () => void): void {
  if (waiting) return;
  waiting = true;
  button?.setAttribute(PRESSING, "");
  afterNextPaint(() => {
    waiting = false;
    button?.removeAttribute(PRESSING);
    run();
  });
}
