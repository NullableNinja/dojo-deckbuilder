// The table mat's hand, tucked low until it is wanted (design study W2-18): a Defense or Reaction window raises it only
// when a card in it can answer, so a window with nothing playable keeps the table in view. Resting a mouse over the hand
// raises it like "Show hand"; leaving tucks it back, after a beat so the gaps between cards do not flicker.
import { useEffect, useRef, useState } from "react";

const TUCK_AFTER_MS = 260;

/** `answerInHand`: a Defense or Reaction window is open and a card in the hand can answer it. */
export function useHandRaise(answerInHand: boolean) {
  const [handOpen, setHandOpen] = useState(false);
  useEffect(() => setHandOpen(answerInHand), [answerInHand]);
  const hoverTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  const hoverHand = (inside: boolean) => {
    window.clearTimeout(hoverTimer.current);
    if (inside) setHandOpen(true);
    else hoverTimer.current = window.setTimeout(() => setHandOpen(answerInHand), TUCK_AFTER_MS);
  };
  return { handOpen, setHandOpen, hoverHand };
}
