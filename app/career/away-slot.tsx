// Where a page with its own dock takes the "While you were out" slip (app/career/away-lane.tsx), instead of the lane
// under the header: Story's board (lead, Dec 22, owner priority B). There the slip never pins above the board. It shows
// whole above the board until the first move on it, then folds into a chip in the dock (from the start on a short phone
// on its side, where the whole slip would push the dock off the screen). A page that offers no slot (the
// picker, a receipt) shows no slip at all, and a full-screen scene covers the board's slot. Filing is unchanged: the
// lane files the sheet whatever it shows.
import { useEffect, useRef, useState } from "react";
import { portalSlot } from "../ui/portal-slot";
import { useMediaQuery } from "../ui/use-media-query";

const SHORT_LANDSCAPE = "(max-height: 560px) and (orientation: landscape)";

const awaySlot = portalSlot();

/** The slot open now for the slip, or null. */
export const useAwaySlot = awaySlot.useSlot;

/**
 * One place the slip can show: `board` (whole, above the board) until the run's first move after the board opened,
 * `dock` (folded) after it. `step` is the run's action count; both places read the same first step, so one owns the slip.
 */
export function AwaySlot({ at, step }: { at: "board" | "dock"; step: number }) {
  const [first] = useState(step);
  const folded = useMediaQuery(SHORT_LANDSCAPE) || step > first;
  const owns = (at === "dock") === folded;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (owns ? awaySlot.offer(ref.current) : undefined), [owns]);
  return owns ? <div ref={ref} className={`away-slot is-${at}`} data-folded={folded ? "" : undefined} /> : null;
}
