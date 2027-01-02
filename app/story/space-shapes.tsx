// The outline each kind of Story board space is cut to (lead, Jan 2): one silhouette per kind, so a space reads by its
// shape before its colour or its glyph, at the smallest board size and in both themes. Colour stays a second cue (and
// green only ever means guard). The one definition both the board and anything that draws a space read; presentation only.
// Each outline is a paper cut-out in a 40 x 40 box, drawn behind the kind's ink glyph (story-board.tsx SpaceGlyph) and
// inside the space's 44px button, over a plain round plate the size of the disc the board's art paints under every space
// (so the art's disc never shows round the edge of a shape). Kinds not named here keep the plain round space.

/** The outlines by space kind: fight, elite, boss, event, shop, rest, treasure, story and fork (a crossroads). */
const OUTLINES: Readonly<Record<string, string>> = Object.freeze({
  // A fight: the plain round space.
  bout: "M20 2a18 18 0 1 1 0 36a18 18 0 1 1 0-36z",
  // An elite: a shield, flat across the top and pointed at the foot.
  elite: "M20 2 36 7v12c0 9.5-6.8 16-16 19C10.8 35 4 28.5 4 19V7z",
  // The boss gate: a square with its corners clipped, the house's tag shape.
  "boss-gate": "M12 2h16l10 10v16L28 38H12L2 28V12z",
  // An event: a speech slip with its tail at the foot.
  event: "M3 4h34v25H19l-8 8v-8H3z",
  // The Bake Sale: a stall, square with a pitched roof.
  shop: "M20 2 38 15v23H2V15z",
  // A rest: a bowl, flat across the rim and round beneath.
  rest: "M2 6h36v8c0 13.3-8 24-18 24S2 27.3 2 14z",
  // Treasure: a wide chest with its lid corners clipped.
  treasure: "M8 6h24l6 7v21H2V13z",
  // A story stop: a diamond.
  story: "M20 1 39 20 20 39 1 20z",
  // A fork: a crossroads cut as a cross.
  crossroads: "M13 2h14v11h11v14H27v11H13V27H2V13h11z",
});

/** The round space every other kind keeps (start, training, hazard, witness and the rest). */
const ROUND = "M20 2a18 18 0 1 1 0 36a18 18 0 1 1 0-36z";

/** The kinds that have a silhouette of their own, in the order above. */
export const SHAPED_KINDS: readonly string[] = Object.freeze(Object.keys(OUTLINES));

/** A space kind's outline (an SVG path in a 40 x 40 box); a kind with none keeps the round space. */
export const spaceOutline = (kind: string): string => OUTLINES[kind] ?? ROUND;

/** The cut-out a space stands on: the plate, then its kind's outline, filled with paper and drawn in the kind's ink (story.css). */
export function SpaceShape({ kind }: { kind: string }) {
  return <svg className="saga-space-shape" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <circle className="saga-space-plate" cx="20" cy="20" r="18" /><path d={spaceOutline(kind)} />
  </svg>;
}
