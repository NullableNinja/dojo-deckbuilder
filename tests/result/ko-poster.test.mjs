// The K.O. poster (decision 305): its words as data, and its shared picture never cuts text with "…" (mobile audit mat-16).
import test from "node:test";
import assert from "node:assert/strict";
import { fitText, wrapLines } from "../../app/replay/ko-poster-image.ts";

// A monospace stand-in: every character is 0.5 × the font size wide.
const measureAt = (px) => (text) => text.length * px * 0.5;

test("text shrinks to fit its lines before it wraps further, and is never cut", () => {
  const short = fitText(measureAt, "Basic Jab", 240, 1, 48, 34);
  assert.deepEqual(short, { size: 48, lines: ["Basic Jab"] });
  const shrunk = fitText(measureAt, "Courtesy-Counter Knee", 200, 1, 48, 18);
  assert.equal(shrunk.lines.length, 1);
  assert.ok(shrunk.size < 48 && shrunk.size >= 18);
  const long = "Department Lobby During a Fire Drill After the Quarterly Review";
  const wrapped = fitText(measureAt, long, 200, 1, 30, 20);
  assert.equal(wrapped.size, 20);
  assert.ok(wrapped.lines.length > 1, "at the smallest size it takes the lines it needs");
  assert.equal(wrapped.lines.join(" "), long, "every word is kept");
  assert.ok(wrapped.lines.every((line) => !line.endsWith("…")));
});

test("wrapLines only adds an ellipsis when asked to stop at a line count", () => {
  const lines = wrapLines(measureAt(10), "one two three four five six", 40, Number.MAX_SAFE_INTEGER);
  assert.equal(lines.join(" "), "one two three four five six");
});

import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { buildReel } from "../../app/replay/replay-reel.ts";
import { koStory } from "../../app/replay/ko-story.ts";
import { matchHighlights } from "../../app/replay/match-highlights.ts";
import { koOnlySource, posterModel, posterSeats } from "../../app/replay/ko-poster-model.ts";

const TABLE = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing");
const IDS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-016", "DDB-CHR-CORE-027", "DDB-CHR-CORE-019", "DDB-CHR-CORE-014", "DDB-CHR-CORE-030"];
function played(setup) {
  const session = new EngineSession({ humanSeats: [], rulesVersion: "test", table: TABLE, difficulty: "certified", ...setup });
  for (let guard = 0; guard < 5000 && session.game.winner === null; guard += 1) session.stepBots(200);
  return session;
}
/** The poster for a finished match, built the way app/replay/ko-comic.tsx builds it. */
function posterFor(session, human) {
  const { game } = session;
  const story = koStory(game);
  const { seats, you, whole } = posterSeats(game.players.length, story, human);
  const fighters = seats.map((seat) => ({ name: game.players[seat].character.name, short: game.players[seat].character.name.split(",")[0], maxHp: game.players[seat].maxHp }));
  const reel = whole ? buildReel(session.save()) : null;
  const cardName = reel?.cardName ?? ((id) => id);
  const hl = (reel && matchHighlights(reel, you)) ?? matchHighlights(koOnlySource(story, seats, [game.players[seats[0]].hp, game.players[seats[1]].hp], fighters, cardName), you);
  return { story, seats, you, whole, hl, model: posterModel({ hl, fighters, you, mode: "Test", place: null, cardName, quote: null, partial: !reel }) };
}

test("the poster seats: the knockout's two fighters, the player on the left when they are one of them", () => {
  assert.deepEqual(posterSeats(2, { attacker: 1, defender: 0 }, 0), { seats: [0, 1], you: 0, whole: true });
  assert.deepEqual(posterSeats(4, { attacker: 2, defender: 3 }, 0), { seats: [2, 3], you: null, whole: false });
  assert.deepEqual(posterSeats(4, { attacker: 3, defender: 0 }, 0), { seats: [0, 3], you: 0, whole: false });
  assert.deepEqual(posterSeats(5, { attacker: 0, defender: 4 }, 0), { seats: [0, 4], you: 0, whole: false });
  assert.deepEqual(posterSeats(4, { attacker: 3, defender: 1 }, null), { seats: [1, 3], you: null, whole: false });
});

test("a Free-for-All that ends on seats 2 and up gets a poster of that knockout (it once crashed)", () => {
  let checked = 0;
  for (const seed of [3, 4, 5]) {
    const session = played({ mode: "standard-clash", seed, fighters: IDS.slice(0, 4) });
    const { story, seats, hl, model, whole } = posterFor(session, 0);
    assert.equal(whole, false);
    assert.ok(seats.includes(story.attacker) && seats.includes(story.defender));
    const winner = session.game.players[seats[hl.winner]].character.name.split(",")[0];
    assert.equal(winner, session.game.players[story.attacker].character.name.split(",")[0], "the winner on the poster is the fighter who landed the knockout");
    assert.equal(model.hp[hl.loser].hp, 0);
    assert.ok(model.headline.length > 0 && !model.headline.includes("undefined"));
    assert.doesNotMatch(model.deck, /out-hit|damage each|hits harder/, "no whole-match totals from the knockout alone");
    assert.match(model.deck, /knocks out/);
    if (story.attacker >= 2 || story.defender >= 2) checked += 1;
  }
  assert.ok(checked > 0, "at least one match ended on seat 2 or later");
});

test("a Tag Team match shows the fighters active at the knockout, with the whole replay read", () => {
  const session = played({ mode: "tag-team", seed: 3, fighters: [IDS[0], IDS[3]], rosters: [IDS.slice(0, 3), IDS.slice(3)] });
  const { model, whole, hl } = posterFor(session, 0);
  assert.equal(whole, true);
  assert.ok(hl);
  assert.deepEqual(model.hp.map((side) => side.name), session.game.players.map((seat) => seat.character.name.split(",")[0]));
  assert.ok(!model.headline.includes("undefined"));
});
