# Decisions: shape-coded Story board spaces

The lead's spec (Jan 2):
- every Story board space kind reads by its outline before any colour or glyph: fight, elite, boss, event, shop, rest, treasure, story and fork;
- each has one distinct shape, readable at the smallest board size, in light and dark;
- colour stays a second cue, and green is kept for guard semantics only;
- the shapes come from one shared definition with no per-space IDs;
- they use the house's paper style and draw nothing from any other game;
- the legend and the screen-reader names are unchanged.

| Decision | Reason | Who | Status |
| --- | --- | --- | --- |
| **SS-1.** One module, app/story/space-shapes.tsx, holds an outline per kind (an SVG path in a 40 x 40 box) and `SpaceShape`, the cut-out the board draws under each space's glyph. Any kind it doesn't name keeps the plain round space. | One shared definition, keyed by kind: no space, tile or chapter id. The glyphs (SpaceGlyph) are unchanged. | Lead; Story lane | Built |
| **SS-2.** The nine silhouettes: a fight is round; an elite is a shield; the boss gate is a square with clipped corners (the house's tag shape); an event is a speech slip with its tail at the foot; the Bake Sale is a stall with a pitched roof; a rest is a bowl; treasure is a wide chest with clipped lid corners; a story stop is a diamond; a fork (crossroads) is a cross. | Each differs from the others in outline alone, and each still holds its 20px glyph. They are paper cut-outs with the offset paper shadow, drawn in the house's style. | Story lane | Built |
| **SS-3.** Colour stays a second cue. Each kind keeps its ink (`--space-ink`: ember for fights, violet for events, brass for shop, treasure and story), and none is green. The boss line is heavier and a carbon's is dashed, as before. | "Colour stays a second cue only." | Story lane | Built |
| **SS-4.** Each space sits on a plain plate the size of the old dot, with no line, under its outline. The outline box is 4px wider than the old dot (40px at the default size, 38px on a 360px phone), inside the same 44px button. | The illustrated boards paint a round slot under every space, which the old dot covered. Without the plate that slot showed round the edge of the new outlines. The plate is the same under every kind, so the outline is still what differs. | Story lane | Built |
| **SS-5.** The landing light, its focus glow, "ahead", "passed", "landed", the goal rings and the "New" tab all carry over onto the outline: fill and stroke tokens, and `drop-shadow` in place of the box shadows. | Nothing a space says about its state is lost. | Story lane | Built |
| **SS-6.** The Map legend's words and every space's `aria-label` are unchanged, and the shape is `aria-hidden`. | "The legend and the screen-reader names are unchanged." | Lead | Built |
