// Which Boss rules a new Boss Blitz setup deals (app/play/boss-rules.ts): one data switch, content/bosses/v3/roster.json
// `live`, ships off until the whole Bosses V3 stack is reviewed. Off, "Your ladder" and the Cases deal the original
// rules (no stamp); on, they deal revision 3 encounters (a seeded random ladder; a Case's fixed three). The Preview tab
// always deals revision 3, so V3 can be played before it is live.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { caseBossRules, caseLineup, ladderBossRules, previewBossRules, V3_LIVE } from "../../app/play/boss-rules.ts";
import { matSetup } from "../../app/mat/mat-session.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { caseEncountersV3 } from "../../engine/bosses/v3/content.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const roster = JSON.parse(readFileSync(new URL("../../content/bosses/v3/roster.json", import.meta.url), "utf8"));
const team = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId).slice(0, 3);
const defaults = { rulesVersion: "test", table: { tempo: true }, difficulty: "certified" };
const launch = (rules) => ({ mode: "dojo-drama", fighterId: team[0], opponentId: team[0], team, ...rules });

test("the switch ships off: Your ladder and the Cases deal the original Boss rules", () => {
  assert.equal(roster.live, false);
  assert.equal(V3_LIVE, false);
  assert.deepEqual(ladderBossRules(), {});
  assert.deepEqual(caseBossRules("the-cabinet"), {});
  assert.equal("bossRevision" in matSetup(launch(ladderBossRules()), defaults), false);
});

test("switched on, Your ladder deals a seeded revision 3 ladder: a Rival, a Mini-Boss, a Final Boss", () => {
  const first = ladderBossRules(true, 41);
  assert.equal(first.bossRevision, 3);
  assert.equal(first.seed, 41, "the draw and the bout share the seed, so a replay deals the same ladder");
  assert.deepEqual(first.bossEncounters.map((encounter) => encounter.stage), ["rival", "mini-boss", "final-boss"]);
  assert.deepEqual(ladderBossRules(true, 41), first, "same seed, same ladder");
  const drawn = new Set(Array.from({ length: 30 }, (_, seed) => ladderBossRules(true, seed + 1).bossEncounters.map((encounter) => encounter.id).join("|")));
  assert.ok(drawn.size >= 4, "the ladder varies by seed");
  const session = new EngineSession(matSetup(launch(first), defaults));
  assert.equal(session.game.constructor.name, "SecondPrintingBossV3Game");
});

test("switched on, a Case deals its own three encounters with its HP scale; an unknown Case falls back to the original rules", () => {
  const rules = caseBossRules("the-cabinet", true);
  assert.equal(rules.bossRevision, 3);
  assert.deepEqual(rules.bossEncounters, caseEncountersV3("the-cabinet"));
  assert.deepEqual(caseBossRules("no-such-case", true), {});
  assert.equal(new EngineSession(matSetup(launch(rules), defaults)).game.constructor.name, "SecondPrintingBossV3Game");
});

test("the Preview tab always deals revision 3, at the tier asked for", () => {
  const standard = previewBossRules(7);
  assert.equal(standard.bossRevision, 3);
  assert.equal("bossTier" in standard, false);
  const master = previewBossRules(7, "master");
  assert.equal(master.bossTier, "master");
  assert.deepEqual(master.bossEncounters, standard.bossEncounters);
  assert.equal(new EngineSession(matSetup(launch(master), defaults)).game.bossTier, "master");
});

test("a Case's briefing shows the Bosses it will deal", () => {
  const file = { id: "the-cabinet", bosses: ["old-1", "old-2", "old-3"] };
  assert.deepEqual(caseLineup(file), file.bosses, "off: the original lineup");
  assert.deepEqual(caseLineup(file, true), caseEncountersV3("the-cabinet").map((encounter) => encounter.profile));
});
