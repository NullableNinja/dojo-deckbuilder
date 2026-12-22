// The brief face-off's bell (Orientation Day, docs/decisions/first-five-minutes.md F5-D11): it rings by itself a beat
// after the last speech bubble is fully shown, but never while another modal sheet is over the page (a menu, a save
// notice). It waits for that sheet to close, then starts its beat again. Escape belongs to the face-off only while no
// other modal is open. DOM queries and timers only; no React.

/** Both sides' bubbles pop together this soon, for this long (no pop under reduced motion: they are simply there). */
export const BRIEF_BUBBLE_AT_MS = 200;
export const BRIEF_BUBBLE_POP_MS = 100;
/** The readable hold after the last bubble is fully shown. */
export const BRIEF_HOLD_MS = 1600;
/** When the brief face-off rings its own bell. */
export const BRIEF_BELL_MS = BRIEF_BUBBLE_AT_MS + BRIEF_BUBBLE_POP_MS + BRIEF_HOLD_MS;

const MODALS = 'dialog[open], [aria-modal="true"]';

/** Whether a modal other than `self` is open: an open <dialog>, or anything marked aria-modal, wherever it sits. */
export function otherModalOpen(self: Element | null, root: ParentNode = document): boolean {
  return Array.from(root.querySelectorAll(MODALS)).some((element) => element !== self && !self?.contains(element));
}

type Clock = { set: (run: () => void, ms: number) => number; clear: (id: number) => void };
const windowClock: Clock = { set: (run, ms) => window.setTimeout(run, ms), clear: (id) => window.clearTimeout(id) };

/** A one-shot timer that waits while held and, once let go, runs its whole delay again. */
export function heldTimer(delay: number, ring: () => void, clock: Clock = windowClock) {
  let pending: number | null = null;
  let held = false;
  let rung = false;
  const start = () => {
    if (held || rung || pending !== null) return;
    pending = clock.set(() => { pending = null; rung = true; ring(); }, delay);
  };
  const cancel = () => { if (pending !== null) clock.clear(pending); pending = null; };
  return {
    hold(next: boolean) { held = next; if (held) cancel(); else start(); },
    stop: cancel,
  };
}
