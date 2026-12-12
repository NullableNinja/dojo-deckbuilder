// Where a term slip goes (app/ui/term.tsx, rule T6): below the word when it fits between the top bar and the bottom bar,
// else above it, and always inside the screen's sides. Pure, so it is tested without a browser.
const GAP = 8;
export type SlipPlace = { left: number; top: number; above: boolean; width: number };

/** Where the slip goes: below the word when it fits between the bars, else above; kept inside the screen's sides. */
export function placeSlip(word: { left: number; top: number; bottom: number }, slip: { width: number; height: number }, view: { width: number; height: number; top: number; bottom: number }): SlipPlace {
  const width = Math.min(slip.width, view.width - 2 * 12);
  const left = Math.min(Math.max(12, word.left), view.width - 12 - width);
  const fitsBelow = word.bottom + GAP + slip.height <= view.height - view.bottom;
  const fitsAbove = word.top - GAP - slip.height >= view.top;
  const above = !fitsBelow && fitsAbove;
  const top = above ? word.top - GAP - slip.height : Math.min(word.bottom + GAP, Math.max(view.top, view.height - view.bottom - slip.height));
  return { left, top, above, width };
}

