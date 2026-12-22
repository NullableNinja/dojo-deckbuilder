// The match result on a phone held sideways (915x412): the wide centred sheet once spilled above the scroll origin there,
// so the mode line and "You lost." could not be scrolled to and the dock sat below the fold. A phone sideways keeps the
// phone layout (sheet and pinned dock) as at 844x390, and the wide sheet centres only while it fits. The geometry
// (headline at or below the scroll origin, dock buttons on screen) is scripts/probes/measure-result.mjs, at 844x390,
// 915x412, 1024x600 and 1180x820 among its sizes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/result/match-result.css", import.meta.url), "utf8");
const PHONE_SIDEWAYS = "(max-width: 1099px) and (max-height: 500px) and (orientation: landscape)";
const mediaOf = (marker) => css.slice(css.indexOf(marker)).match(/@media ([^{]+) \{/)[1];

test("a phone held sideways gets the phone layout: the short-phone rules and the Incident Report chip", () => {
  assert.equal(mediaOf("Short phones"), `(max-height: 800px) and (max-width: 899px), ${PHONE_SIDEWAYS}`);
  assert.equal(mediaOf("W2-15: on a phone"), `(max-width: 899px), ${PHONE_SIDEWAYS}`);
});

test("the wide sheet is for wide windows taller than a phone held sideways, and centres only while it fits", () => {
  const wide = mediaOf("Tablet and desktop: one clipped-corner paper sheet");
  assert.equal(wide, "(min-width: 1100px), (min-width: 900px) and (min-height: 501px)");
  const block = css.slice(css.indexOf(`@media ${wide} {`));
  assert.match(block, /^@media [^{]+\{\s*\.mr \{ display: grid; place-items: safe center;/, "never a plain centre, which spills upward");
  assert.doesNotMatch(css, /place-items: center/);
});

test("the drawer's slide-in follows the wide sheet's query, motion allowed", () => {
  assert.match(css, /@media \(min-width: 1100px\) and \(prefers-reduced-motion: no-preference\), \(min-width: 900px\) and \(min-height: 501px\) and \(prefers-reduced-motion: no-preference\) \{\s*:root:not\(\[data-motion="reduced"\]\) \.mr-sheet \{ animation-name: mr-slide; \}/);
});
