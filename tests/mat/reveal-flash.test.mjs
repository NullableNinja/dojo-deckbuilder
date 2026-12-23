// "Revealed by <card>" (app/mat/reveal-flash.tsx, app/mat/reveal-flash-state.ts): the mat flashes the engine's newest
// `cards-revealed` event since it last looked, shows one a resumed match was saved on, and announces the Fight Log's own
// line. The stylesheet keeps the flash off the mat's grid, out of reduced motion and inside the tokens.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstLook, revealLabel, revealSince } from "../../app/mat/reveal-flash-state.ts";
import { fightLogLine } from "../../app/mat/fight-log.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const revealed = { type: "cards-revealed", player: 0, cards: ["DDB-STA-CORE-008"], source: "DDB-LOC-CORE-038" };

test("the newest reveal since the mat last looked, and none without one", () => {
  const events = [{ type: "draw" }, { ...revealed, cards: ["A"] }, { type: "attack" }, { ...revealed, cards: ["B", "C"], player: 1 }];
  assert.deepEqual(revealSince(events, 0), { at: 3, player: 1, cards: ["B", "C"], source: "DDB-LOC-CORE-038" });
  assert.equal(revealSince(events, 4), null, "nothing new since the last look");
  assert.equal(revealSince([{ ...revealed, cards: [] }], 0), null, "revealing nothing shows nothing");
  assert.equal(revealSince([{ type: "cards-revealed", cards: ["A"] }], 0), null, "a reveal with no seat is not shown");
});

test("a match resumed right after a reveal shows it; an older reveal is history", () => {
  assert.equal(firstLook([{ type: "draw" }, revealed]), 1, "the last event is a reveal: looked at from there");
  assert.equal(firstLook([revealed, { type: "draw" }]), 2, "a reveal before other events is not replayed");
  assert.equal(firstLook([]), 0);
});

test("the announced line is the Fight Log's own line for the event", () => {
  const game = { events: [revealed], players: [{ id: 0, character: { name: "Late Bell Lee" } }, { id: 1, character: { name: "The Nerfhammer" } }], data: { byId: new Map([["DDB-STA-CORE-008", { catalogId: "DDB-STA-CORE-008", name: "Footwork Drill" }], ["DDB-LOC-CORE-038", { catalogId: "DDB-LOC-CORE-038", name: "Permit Office Rooftop Garden" }]]) } };
  assert.equal(fightLogLine(game, 0, revealed), "Permit Office Rooftop Garden: You reveal Footwork Drill.");
  assert.equal(fightLogLine(game, 1, revealed), "Permit Office Rooftop Garden: Late Bell Lee reveals Footwork Drill.");
  assert.equal(fightLogLine(game, 0, { type: "no-such-event" }), null);
});

test("the label names the cards in words: the asker, up to three cards, then how many more", () => {
  assert.equal(revealLabel("Permit Office Rooftop Garden", ["Footwork Drill"]), "Revealed by Permit Office Rooftop Garden: Footwork Drill");
  assert.equal(revealLabel("Snoop", ["A", "B", "C", "D", "E"]), "Revealed by Snoop: A, B, C +2");
});

test("the flash is drawn in document.body, waits while a sheet holds the screen, and stands still with reduced motion", () => {
  const flash = read("app/mat/reveal-flash.tsx");
  const css = read("app/mat/reveal-flash.css");
  assert.match(flash, /createPortal\(<aside/, "outside the mat's grid shell, which would give it a row");
  assert.match(flash, /role="status" aria-live="polite"/);
  assert.match(flash, /shown && !hold && point !== undefined/, "drawn whatever the motion setting");
  assert.match(css, /\.reveal-flash\.is-still \{ animation: none; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.reveal-flash \{ animation: none; \} \}/);
  assert.match(css, /:root\[data-motion="reduced"\] \.reveal-flash \{ animation: none; \}/);
  assert.doesNotMatch(css, /display: none/, "never hidden: a reduced-motion player still sees the reveal");
  assert.match(css, /\.reveal-flash__label \{[^}]*-webkit-line-clamp: 2;/, "two lines at most");
  assert.match(css, /pointer-events: none/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b|rgba?\(/i, "tokens only");
  assert.doesNotMatch(css, /font: \d+ (?:[0-9]|1[01])px/, "no text under 12px");
  assert.match(read("app/mat/match-table.tsx"), /<RevealFlash game=\{game\} viewer=\{HUMAN\} still=\{reducedMotion\} hold=\{facingOff \|\| packOpen \|\| Boolean\(sceneReveal\) \|\| modalOpen\} \/>/);
});
