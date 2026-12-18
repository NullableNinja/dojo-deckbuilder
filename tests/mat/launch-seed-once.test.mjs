// A launch with no seed is dealt one seed, once (app/mat/mat-session.ts newMatSession). The mat opens its session while
// it renders (app/mat/use-match-session.ts), and React may run that render again when it sets one aside (a lazy chunk
// still loading, a development double render). The same launch must deal the same bout every time, or a seeded run
// (the screenshot harness, a probe) deals a different bout depending on timing. A new launch is dealt a new seed.
import assert from "node:assert/strict";
import test from "node:test";
import { clashData } from "../../app/mat/clash-engine.ts";
import { newMatSession } from "../../app/mat/mat-session.ts";

const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const DEFAULTS = { rulesVersion: "test", table: {}, difficulty: "certified", player: "" };
const launch = (extra = {}) => ({ mode: "quick-duel", fighterId: fighters[3], opponentId: fighters[8], ...extra });

/** Math.random as a counter, so every draw is a new, known value. */
function countingRandom(run) {
  const real = Math.random;
  let draws = 0;
  Math.random = () => { draws += 1; return (draws * 0.137) % 1; };
  try { return run(); } finally { Math.random = real; }
}

test("the same launch opened twice deals the same seed, drawn once", () => {
  countingRandom(() => {
    const start = launch();
    const first = newMatSession(start, DEFAULTS).setup.seed;
    const again = newMatSession(start, DEFAULTS).setup.seed;
    assert.equal(again, first, "a render run again deals the same bout");
  });
});

test("a new launch is dealt a new seed, and a launch's own seed is kept", () => {
  countingRandom(() => {
    const first = newMatSession(launch(), DEFAULTS).setup.seed;
    const second = newMatSession(launch(), DEFAULTS).setup.seed;
    assert.notEqual(second, first, "a rematch is a fresh shuffle");
    const fixed = launch({ seed: 61 });
    assert.equal(newMatSession(fixed, DEFAULTS).setup.seed, 61);
    assert.equal(newMatSession(fixed, DEFAULTS).setup.seed, 61);
  });
});
