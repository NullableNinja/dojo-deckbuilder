// The board tokens' drawings (content/cosmetics.json `boardTokens`): small paper cut-outs of office things, drawn on a
// 40 x 40 grid. Each has an `outline` (cut out with a paper edge and an ink line, like the fighters) and the `parts`
// painted on it. A token is a printed object, so its inks are the same in both themes (app/story/board-token.css).
// Presentation only.

/**
 * The inks a part is painted in (each is a `.bt-<tone>` rule in app/story/board-token.css). `fold` is a soft crease shadow,
 * `line` an ink stroke, `stitch` a pale running stitch that shows on ink, `wire` a bent steel wire.
 */
export const TONES = ["paper", "ink", "ember", "brass", "manila", "steel", "fold", "line", "stitch", "wire"] as const;
export type Tone = (typeof TONES)[number];
type TokenPart = { d: string; tone: Tone };
/** `wire`: the outline is a stroke this wide (a paper clip), not a filled shape. */
export type TokenArt = { outline: string; wire?: number; parts: TokenPart[] };

// Side on, facing right: the tail and the neck rise from a keeled body, the wing stands between them, the head hooks down.
const CRANE_OUTLINE = "M10 26 L3 12 L15 22 L22 3 L23 22 L32 9 L37 12 L33 12 L30 26 L20 31 Z";
// One drawing, two inks: the Gilt Crane (level 24) is the starting crane "folded again in brass leaf" (cosmetics.json).
const crane = (tone: Tone): TokenArt => ({
  outline: CRANE_OUTLINE,
  parts: [
    { d: CRANE_OUTLINE, tone },
    { d: "M22 3 L18 22 L23 22 Z", tone: "fold" },
    { d: "M10 26 L20 31 L30 26 L20 27 Z", tone: "fold" },
    { d: "M15 22 L20 27 L23 22", tone: "line" },
  ],
});

const STAMP_OUTLINE = "M15 9a5 5 0 1 0 10 0a5 5 0 1 0 -10 0Z M17 12h6v9h-6Z M10 20h20l2 9H8Z M8 29h24v4H8Z";
const STAPLER_OUTLINE = "M5 26h30v6H5Z M6 26 L8 16 Q9 14 12 14 L33 18 Q36 19 35 22 L34 26Z";
const MUG_OUTLINE = "M9 11h18v18a4 4 0 0 1 -4 4H13a4 4 0 0 1 -4 -4Z M26 15h4a6 6 0 0 1 0 12h-4v-3h4a3 3 0 0 0 0 -6h-4Z";
const KNOT_OUTLINE = "M3 14h34v7H3Z M15 10h10v13H15Z M16 22 L10 35 L15 36 L20 24Z M24 22 L30 35 L25 36 L20 24Z";
const CLIP_WIRE = "M17 14 V27 A3 3 0 0 0 23 27 V10 A5 5 0 0 0 13 10 V28 A7 7 0 0 0 27 28 V13";
const PIN_HEAD = "M13 5h14v4h-3v8l5 4v3H11v-3l5-4V9h-3Z";
const PIN_NEEDLE = "M19 24h2l-1 12Z";
const NIB_OUTLINE = "M20 3 L29 16 Q29 25 24 29 H16 Q11 25 11 16 Z M15 29h10v7H15Z";
const PUNCH_OUTLINE = "M4 28h32v5H4Z M9 19h18v9H9Z M7 19 L10 12 H34 L35 15 L28 19Z";

/** Every token's drawing, by the key after "board-token:" in its id. */
export const BOARD_TOKEN_ART: Record<string, TokenArt> = {
  "paper-crane": crane("ember"),
  "rubber-stamp": {
    outline: STAMP_OUTLINE,
    parts: [
      { d: "M15 9a5 5 0 1 0 10 0a5 5 0 1 0 -10 0Z", tone: "ember" },
      { d: "M17 13h6v8h-6Z", tone: "manila" },
      { d: "M10 20h20l2 9H8Z", tone: "manila" },
      { d: "M8 29h24v4H8Z", tone: "ink" },
      { d: "M12 24h16", tone: "line" },
    ],
  },
  stapler: {
    outline: STAPLER_OUTLINE,
    parts: [
      { d: "M5 26h30v6H5Z", tone: "steel" },
      { d: "M6 26 L8 16 Q9 14 12 14 L33 18 Q36 19 35 22 L34 26Z", tone: "ember" },
      { d: "M9 21 L33 23", tone: "line" },
      { d: "M8 29a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z", tone: "ink" },
    ],
  },
  // Parts paint in order, later on top: the handle goes first so the cup's side covers the join.
  "coffee-mug": {
    outline: MUG_OUTLINE,
    parts: [
      { d: "M26 15h4a6 6 0 0 1 0 12h-4v-3h4a3 3 0 0 0 0 -6h-4Z", tone: "paper" },
      { d: "M9 11h18v18a4 4 0 0 1 -4 4H13a4 4 0 0 1 -4 -4Z", tone: "paper" },
      { d: "M9 17h18v6H9Z", tone: "ember" },
      { d: "M10 11h16v2.5H10Z", tone: "ink" },
    ],
  },
  "belt-knot": {
    outline: KNOT_OUTLINE,
    parts: [
      { d: "M3 14h34v7H3Z", tone: "ink" },
      { d: "M16 22 L10 35 L15 36 L20 24Z M24 22 L30 35 L25 36 L20 24Z", tone: "ink" },
      { d: "M11.3 32 L15.8 33.2 L15 36 L10 35Z M28.7 32 L24.2 33.2 L25 36 L30 35Z", tone: "brass" },
      { d: "M15 10h10v13H15Z", tone: "ink" },
      { d: "M5 16h9M26 16h9M5 19h9M26 19h9M17.6 24.6 L14.4 31.2M22.4 24.6 L25.6 31.2M17 12h6v9h-6Z", tone: "stitch" },
    ],
  },
  "paper-clip": { outline: CLIP_WIRE, wire: 3, parts: [{ d: CLIP_WIRE, tone: "wire" }] },
  "push-pin": {
    outline: `${PIN_HEAD} ${PIN_NEEDLE}`,
    parts: [
      { d: PIN_NEEDLE, tone: "steel" },
      { d: PIN_HEAD, tone: "ember" },
      { d: "M16 9h8", tone: "line" },
      { d: "M14 21h12", tone: "line" },
    ],
  },
  "fountain-pen": {
    outline: NIB_OUTLINE,
    parts: [
      { d: "M20 3 L29 16 Q29 25 24 29 H16 Q11 25 11 16 Z", tone: "brass" },
      { d: "M20 3 V18", tone: "line" },
      { d: "M18.5 19.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z", tone: "ink" },
      { d: "M15 29h10v7H15Z", tone: "ink" },
    ],
  },
  "hole-punch": {
    outline: PUNCH_OUTLINE,
    parts: [
      { d: "M4 28h32v5H4Z", tone: "steel" },
      { d: "M9 19h18v9H9Z", tone: "ink" },
      { d: "M7 19 L10 12 H34 L35 15 L28 19Z", tone: "ember" },
      { d: "M12 30.5h4M24 30.5h4", tone: "line" },
    ],
  },
  "gilt-crane": crane("brass"),
};
