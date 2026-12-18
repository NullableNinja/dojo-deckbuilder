// Focus at the corridor (app/ladder/corridor-focus.ts): keeping a 3 or 4 removes the focused Keep button without moving
// the run to a new stop, so the gamble's heading must take focus. Autopilot and arriving on a gamble never steal it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { focusGambleHeading } from "../../app/ladder/corridor-focus.ts";

test("drawing a gamble by hand moves focus to its heading; nothing else does", () => {
  assert.equal(focusGambleHeading("keep", "gamble", false), true, "kept a 3 or 4 by hand");
  assert.equal(focusGambleHeading("keep", "gamble", true), false, "Autopilot never has focus stolen");
  assert.equal(focusGambleHeading("gamble", "gamble", false), false, "a re-render on the gamble");
  assert.equal(focusGambleHeading(null, "gamble", false), false, "arriving on a gamble (a reload) is the stage's call");
  assert.equal(focusGambleHeading("keep", null, false), false, "kept a heal or Petty Cash: the run moved on");
  assert.equal(focusGambleHeading("gamble", null, false), false, "rolled or walked away");
});

test("the panel wires it: a focusable heading, read with the gamble's story and cost, and a visible focus ring", () => {
  const source = readFileSync(new URL("../../app/ladder/ladder-corridor.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../../app/ladder/ladder-corridor.css", import.meta.url), "utf8");
  assert.match(source, /focusGambleHeading\(shownPhase\.current, phase, autopilot\)\) headingRef\.current\?\.focus\(\)/);
  assert.match(source, /<h2 id=\{titleId\} ref=\{headingRef\} tabIndex=\{-1\} aria-describedby=\{gamble \? `\$\{titleId\}-body \$\{titleId\}-cost` : undefined\}>/);
  assert.match(source, /id=\{`\$\{titleId\}-body`\}/);
  assert.match(source, /className="lcorridor-cost" id=\{costId\}/);
  assert.match(css, /h2\[tabindex\]\):focus-visible/);
});
