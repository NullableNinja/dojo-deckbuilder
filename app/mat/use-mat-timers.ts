// The mat's clock for moments: the combat moment on screen (a hit, a block, a promotion) and how long it holds, and
// the hold on the match's last strike before the result takes over. The computer waits for `beatUntil` before moving.
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import type { Vfx } from "./mat-parts";

/** How long the mat holds the match's last strike before the result's K.O. beat: long enough to see it land. */
export const FINAL_HIT_MS = 900;
export const FINAL_HIT_STILL_MS = 400;

/** While the match's last strike lands (after the K.O., before the result), the mat takes no input: a stray tap must not
 *  open a card, a sheet or Leave over the knockout. The inline Auto "finished" card stays usable. */
export const matHeldAfterKnockout = ({ over, lastBeatDone, awayCard }: { over: boolean; lastBeatDone: boolean; awayCard: boolean }) =>
  over && !lastBeatDone && !awayCard;

/** A new moment to show and how long it holds (ms), or null when the latest move brought none. */
export type NextMoment = () => { moment: Omit<Vfx, "id" | "ms">; ms: number } | null;

type MatTimers = {
  /** Changes after every move: the mat asks `next` for a new moment then. */
  tick: number;
  over: boolean;
  still: boolean;
  /** When the moment on screen has played out (performance.now() time); shared with the computer seat's pacing. */
  beatUntil: MutableRefObject<number>;
  next: NextMoment;
};

/** The moment on screen (`vfx`) and whether the match's last strike has been seen to land (`lastBeatDone`). */
export function useMatTimers({ tick, over, still, beatUntil, next }: MatTimers) {
  const [vfx, setVfx] = useState<Vfx | null>(null);
  const [lastBeatDone, setLastBeatDone] = useState(false);
  const serial = useRef(0);
  const clearTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const shown = next();
    if (!shown) return;
    const id = ++serial.current;
    const { ms } = shown;
    beatUntil.current = performance.now() + ms;
    setVfx({ id, ms, ...shown.moment });
    // The clear-up timer outlives later ticks: a move that brings no new effect must not leave this one up for good.
    window.clearTimeout(clearTimer.current);
    clearTimer.current = window.setTimeout(() => setVfx((current) => current?.id === id ? null : current), ms);
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(clearTimer.current), []);
  useEffect(() => {
    if (!over) { setLastBeatDone(false); return; }
    // The last strike is seen to land (wind-up, then impact), not played out in full: the K.O. beat retells the
    // knockout next, so anything longer is dead mat (mobile audit modes-12).
    const left = Math.max(0, beatUntil.current - performance.now());
    const timer = window.setTimeout(() => setLastBeatDone(true), Math.min(left, still ? FINAL_HIT_STILL_MS : FINAL_HIT_MS));
    return () => window.clearTimeout(timer);
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  return { vfx, lastBeatDone };
}
