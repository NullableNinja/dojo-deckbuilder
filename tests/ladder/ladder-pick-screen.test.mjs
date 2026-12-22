// The Corporate Ladder's fighter pick on a phone held upright is a screen (mobile app-feel #1): the heading heads it,
// the first-visit card, the notice, the roster and its finders scroll in the body, and Clock in is the action row, so
// it is on screen before a fighter is chosen too. Elsewhere it pins only once a fighter is chosen (ladder-8).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(path, "utf8");

test("the pick is a screen on an upright phone, with Clock in as its action row", () => {
  const pick = read("app/ladder/ladder-fighter-pick.tsx");
  assert.match(pick, /if \(screen\) return <section className="field-pick is-screen" aria-labelledby="field-pick-title"><PfScreen head=\{heading\} action=\{clockInRow\}>\{pick\}<\/PfScreen><\/section>;/);
  assert.match(pick, /className=\{`field-clock-in\$\{chosen && !screen \? " pf-pinned-cta" : ""\}`\}/, "pinned elsewhere only once a fighter is chosen");
  assert.match(pick, /\{!screen && heading\}/, "the heading heads the screen, and keeps its place elsewhere");
  assert.match(read("app/ladder/ladder.css"), /\.field-pick\.is-screen h2 \{ margin: 0; \}/);
});
