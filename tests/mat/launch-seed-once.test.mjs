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

// The lead's review of #274: a seed kept per launch object must never replay a bout the player asked to play again.
// Every new match reaches the mat as a new launch object: "Play again" on an event match copies the launch
// (rematchLaunch), every other start builds a new one, and a queued launch is read fresh from storage.
test("Play again deals a new bout: the real rematch path hands the mat a new launch", async () => {
  const { rematchLaunch } = await import("../../app/mat/rematch-launch.ts");
  countingRandom(() => {
    const first = launch({ event: { kind: "story", id: "chapter-1" } });
    const dealt = newMatSession(first, DEFAULTS).setup.seed;
    const again = rematchLaunch(first);
    assert.notEqual(again, first, "a new launch object");
    const rematched = newMatSession(again, DEFAULTS).setup.seed;
    assert.notEqual(rematched, dealt, "Play again is a fresh shuffle");
    assert.notEqual(newMatSession(rematchLaunch(again), DEFAULTS).setup.seed, rematched, "and again");
    assert.equal(newMatSession(first, DEFAULTS).setup.seed, dealt, "the first launch, rendered again, still deals its own bout");
    const seeded = launch({ seed: 9, event: { kind: "story", id: "chapter-2" } });
    assert.equal(newMatSession(rematchLaunch(seeded), DEFAULTS).setup.seed, 9, "an event with its own seed replays it, as before");
  });
});

test("every start Play hands the mat is built fresh, never a kept launch object", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../../app/play/play-setup.tsx", import.meta.url), "utf8");
  const starts = [...source.matchAll(/setEngineDuel\(\{ start(?::\s*([^,]+?))?\s*,\s*key/g)].map((match) => (match[1] ?? "start (shorthand)").trim());
  const fresh = [
    /^"resume"$/, // no new deal: the saved bout resumes
    /^launch$/, // takeLaunch(): parsed from storage, a new object each time
    /^\{ mode:/, // begin(): a new literal for every match
    /^start \(shorthand\)$/, // withBossRules(literal, (start) => ...): begin's literal, or a copy of it with the Boss rules
    /^rematchLaunch\(start\)$/, // Play again on an event match: a copy
    /^rematchLaunch\(next\.launch\)$/, // Rematch after a bout resumed from its save: a copy of a launch rebuilt from that save (app/play/rematch-start.ts)
  ];
  assert.ok(starts.length >= 5, `found ${starts.length} starts`);
  for (const start of starts) assert.ok(fresh.some((pattern) => pattern.test(start)), `a start kept elsewhere could replay a bout: ${start}`);
  assert.match(source, /withBossRules\(\{ mode: engineMode,/, "the Boss ladder start is a new literal too");
  assert.match(source, /const launch = takeLaunch\(\); if \(launch\) setEngineDuel/, "a queued launch is taken fresh");
});
