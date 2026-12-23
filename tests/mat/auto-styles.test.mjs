// The Auto styles (content/auto-styles.json, docs/auto-battle-plan.md §3.3-§3.4): the data validates, every new habit's
// default is today's bot to the decision, and on the same seeds the styles play measurably differently. The full
// measurement, with the win-rate band, is `npm run auto:styles`.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { AUTO_STYLES, autoStyleById, ladderHabitsOf } from "../../app/mat/auto-styles.ts";
import { coachedPolicy, difficultyPolicy, validateGamePlan } from "../../engine/bots/difficulty.mjs";
import { validateAutoStyles } from "../../engine/seat-control.mjs";
import { measureStyles, signatureChecks } from "../../scripts/measure/auto-styles-report.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

test("the styles file validates: five styles, a default, gauges and habits a game plan accepts", () => {
  assert.deepEqual(validateAutoStyles(AUTO_STYLES), []);
  assert.deepEqual(AUTO_STYLES.styles.map((style) => style.id), ["balanced", "offensive", "defensive", "tempo", "combo-hunter"]);
  assert.equal(AUTO_STYLES.default, "balanced");
  assert.equal(AUTO_STYLES.peeksAtHand, false, "Auto sees only what its player sees");
  assert.equal(autoStyleById("gone").id, "balanced", "an unknown style falls back to the default");
  const text = JSON.stringify(AUTO_STYLES.styles.map((style) => style.habits));
  assert.doesNotMatch(text, /DDB-|catalogId|instanceId/, "styles never name a card or fighter");
  assert.ok(validateAutoStyles({ ...AUTO_STYLES, default: "nope" }).length > 0);
});

test("Ladder habits are laid over a style's own on the Corporate Ladder only, and validate like habits", () => {
  // Every style's Ladder bout is played whole before its reel, on screen: its blind look-ahead weighs one deal there.
  assert.deepEqual(AUTO_STYLES.ladderHabits, { redeals: 1 });
  for (const style of AUTO_STYLES.styles) {
    assert.deepEqual(ladderHabitsOf(style), { ...style.habits, ...AUTO_STYLES.ladderHabits, ...style.ladderHabits }, style.id);
    assert.deepEqual(validateGamePlan(ladderHabitsOf(style)), [], style.id);
  }
  // Defensive keeps its own Market off the Ladder (npm run auto:styles); on the Ladder it buys armour first, guard light.
  const defensive = autoStyleById("defensive");
  assert.ok(defensive.habits.marketWeights.guard > ladderHabitsOf(defensive).marketWeights.guard);
  assert.ok(ladderHabitsOf(defensive).marketWeights.equipment >= 1);
  const bad = { ...AUTO_STYLES, styles: AUTO_STYLES.styles.map((style) => (style.id === "defensive" ? { ...style, ladderHabits: { defendFrom: 9 } } : style)) };
  assert.ok(validateAutoStyles(bad).some((error) => /ladderHabits/.test(error)));
});

test("the new habits refuse values outside their ranges", () => {
  assert.deepEqual(validateGamePlan({ market: "weighted", marketWeights: { attack: 5, guard: -5 }, defendFrom: 0, reactionFrom: 6, practice: "spare", spendFocus: "save-for-combo", learnCombo: "never", useCombos: "always", evaluation: { ownHp: 3, momentum: 0 } }), []);
  for (const bad of [{ marketWeights: { power: 1 } }, { marketWeights: { attack: 6 } }, { defendFrom: 7 }, { defendFrom: 1.5 }, { reactionFrom: -1 }, { practice: "always" }, { spendFocus: "none" }, { learnCombo: "sometimes" }, { useCombos: true }, { evaluation: { ownHp: 4 } }, { evaluation: { luck: 1 } }]) {
    assert.ok(validateGamePlan(bad).length > 0, JSON.stringify(bad));
  }
});

/** A digest of seeded games with `mine` in seat 0 against Certified and Master, on both printings. */
function digest(mine) {
  const hash = createHash("sha1");
  for (const printing of ["first", "second"]) for (let seed = 1; seed <= 3; seed += 1) {
    const theirs = difficultyPolicy(seed % 2 ? "certified" : "master");
    const seatOf = (game) => (game.pendingChoice ? game.pendingChoice.playerId : game.activePlayer);
    const policy = { chooseAction: (game, legal) => (seatOf(game) === 0 ? mine : theirs).chooseAction(game, legal), chooseChoice: (game, pending) => (pending.playerId === 0 ? mine : theirs).chooseChoice(game, pending) };
    const table = { tempo: true, locations: true, balancedMarket: true, ...(printing === "second" ? { printing: "combat-v3" } : {}) };
    const session = new EngineSession({ mode: "quick-duel", seed: seed * 7919, fighters: [fighters[seed], fighters[seed * 5 + 3]], humanSeats: [], rulesVersion: "digest", table }, policy);
    for (let guard = 0; guard < 3000 && !session.over; guard += 1) session.stepBots(200);
    hash.update(JSON.stringify(session.decisions));
  }
  return hash.digest("hex");
}

test("every habit's default is the level's own judgement, decision for decision", () => {
  const master = digest(difficultyPolicy("master"));
  assert.equal(digest(coachedPolicy("master", { practice: "eager", spendFocus: "planned", learnCombo: "leftover", useCombos: "judged", evaluation: { ownHp: 1, foeHp: 1, xp: 1, focus: 1, speed: 0, momentum: 0 } })), master);
  assert.equal(digest(coachedPolicy("master", {}, { peeksAtHand: true })), master, "Master peeks unless told not to");
  assert.notEqual(digest(coachedPolicy("master", {}, { peeksAtHand: false })), master, "Balanced Auto plays blind to the hidden hand");
});

test("on the same seeds the styles play measurably differently from Balanced", () => {
  const rows = measureStyles({ seeds: 12, levels: ["certified"] });
  // A small sample asks only for the direction of each signature; the margins and win rates are the report's job.
  const checks = signatureChecks(rows, { winBand: false, margins: false });
  for (const check of checks) assert.ok(check.pass, `${check.check} (${check.detail})`);
  const pooled = (style) => rows.filter((row) => row.style === style).reduce((total, row) => total + row.attacksPerTurn, 0);
  assert.ok(pooled("offensive") > pooled("balanced"), "Offensive attacks more often than Balanced");
  assert.ok(rows.every((row) => row.win > 0), "every style wins some bouts against Certified");
});
