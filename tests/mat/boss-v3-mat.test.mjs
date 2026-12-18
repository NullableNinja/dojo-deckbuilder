// Bosses V3 on the mat (app/mat/boss-v3-header.ts): the header and memo read from a real session's stored plan, short
// enough for a phone, with an answer on every answerable line; Composure, Flustered, wind-ups and parts; and a stamped
// session that saves and replays exactly.
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { bossV3Header, memoAnnouncement } from "../../app/mat/boss-v3-header.ts";
import { V3_ENCOUNTERS, caseEncountersV3 } from "../../engine/bosses/v3/content.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const team = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId).slice(0, 3);
const byId = (id) => V3_ENCOUNTERS.find((encounter) => encounter.id === id);
const setup = (seed, encounters, extra = {}) => ({ mode: "dojo-drama", seed, fighters: [team[0]], rosters: [team], humanSeats: [0], rulesVersion: "test", difficulty: "certified", bossRevision: 3, bossEncounters: encounters, ...extra });
/** One decision by the engine's defaults. */
function step(game) {
  game.advanceAutomaticEvents();
  if (game.pendingChoice) return game.resolveChoice(game.defaultChoice());
  return game.applyAction(game.defaultAction(game.getLegalActions()));
}

test("the header shows the Boss, its HP, Composure and phase, and the memo is the stored plan with an answer per line", () => {
  const session = new EngineSession(setup(3, [byId("custodian-rival")]));
  const header = bossV3Header(session.game);
  const view = session.game.bossV3View();
  assert.equal(header.name, "The Stamp Custodian");
  assert.deepEqual([header.hp, header.maxHp], [view.hp, view.maxHp]);
  assert.deepEqual(header.composure, view.composure);
  assert.equal(header.memo.length, view.plan.steps.length);
  for (const line of header.memo) {
    assert.ok(line.rule.length <= 40, `a phone-length rule: ${line.rule}`);
    if (line.kind === "strike" || line.kind === "guard") assert.ok(line.answer && line.answer.length <= 26, `an answer: ${line.answer}`);
  }
  const guard = header.memo.find((line) => line.kind === "guard");
  assert.match(guard.answer, /^Attack (High|Mid|Low) to break it$/);
  assert.match(memoAnnouncement(header), /^The Stamp Custodian, next turn: .+ Composure 2 of 2\.$/);
});

test("answered lines are marked, a Flustered Boss reads 'Flustered: no turn', and a wind-up shows its interrupt meter", () => {
  const session = new EngineSession(setup(5, [byId("snack-fu-rival")]));
  const game = session.game;
  game.v3.composure.left = 1;
  game.answer("test");
  const flustered = bossV3Header(game);
  assert.equal(flustered.composure.flustered, true);
  assert.deepEqual(flustered.memo.map((line) => line.rule), ["Flustered: no turn"]);
  // Play on until Snack-Fu winds up its Jumbo Can (its second phase), then read the meter.
  game.boss.hp = Math.floor(game.boss.maxHp / 2);
  for (let at = 0; at < 3000 && game.winner === null && !game.v3.windup; at += 1) step(game);
  if (game.v3.windup) {
    const header = bossV3Header(game);
    assert.equal(header.windup.interrupt, game.v3.windup.entry.interrupt);
    assert.equal(header.windup.dealt, game.v3.windup.dealt);
  }
});

test("parts and deadlines stand on the memo with their answers", () => {
  const plated = bossV3Header(new EngineSession(setup(2, [byId("warranty-void-final-boss")])).game);
  const part = plated.standing.find((line) => line.kind === "part");
  assert.equal(part.answer, "Aim at it to break it");
  assert.equal(plated.parts[0].name, "Warranty Plating");
  const clock = bossV3Header(new EngineSession(setup(2, [byId("clipwell-mini-boss")])).game).standing.find((line) => line.kind === "deadline");
  assert.match(clock.answer, /^Deal \d+ to delay$/);
});

test("a V3 session (a Case, at Master) saves and resumes exactly", () => {
  const session = new EngineSession(setup(8, caseEncountersV3("the-cabinet"), { bossTier: "master" }));
  // Through the session, so each decision is recorded in the save.
  for (let at = 0; at < 40 && !session.over; at += 1) {
    if (!session.personToAct()) { session.stepBots({ maxSteps: 1 }); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  const saved = session.save();
  const resumed = EngineSession.restore(saved);
  assert.equal(resumed.game.constructor.name, "SecondPrintingBossV3Game");
  assert.equal(resumed.game.bossTier, "master");
  assert.deepEqual(bossV3Header(resumed.game), bossV3Header(session.game));
});

test("any other match shows no V3 header", () => {
  const v2 = new EngineSession({ ...setup(3, undefined), bossRevision: 2, bossEncounters: undefined, bossProfiles: ["DDB-BPR-CORE-002", "DDB-BPR-CORE-005", "DDB-BPR-CORE-010"] });
  assert.equal(bossV3Header(v2.game), null);
});
