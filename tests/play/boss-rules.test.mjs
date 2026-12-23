// Which Boss rules a new Boss Blitz setup deals (app/play/boss-rules.ts): one data switch, content/bosses/v3/roster.json
// `live`, is on now the Bosses V3 stack is reviewed (docs/decisions/bosses-v3-flip.md). On, "Your ladder" and the Cases
// deal revision 3 encounters (a seeded random ladder; a Case's fixed three); off, they deal the original rules (no
// stamp). The Preview tab always deals revision 3.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { caseBossRule, caseBossRules, caseBriefing, caseLineup, ladderBossRules, previewBossRules, redrawPreviewSeed, V3_LIVE } from "../../app/play/boss-rules.ts";
import { matSetup } from "../../app/mat/mat-session.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { caseEncountersV3, rosterSummaryV3 } from "../../engine/bosses/v3/content.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const roster = JSON.parse(readFileSync(new URL("../../content/bosses/v3/roster.json", import.meta.url), "utf8"));
const team = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId).slice(0, 3);
const defaults = { rulesVersion: "test", table: { tempo: true }, difficulty: "certified" };
const launch = (rules) => ({ mode: "dojo-drama", fighterId: team[0], opponentId: team[0], team, ...rules });

test("the switch is on: Your ladder and the Cases deal revision 3; switched off they deal the original Boss rules", () => {
  assert.equal(roster.live, true);
  assert.equal(V3_LIVE, true);
  assert.equal(ladderBossRules().bossRevision, 3);
  assert.equal(caseBossRules("the-cabinet").bossRevision, 3);
  assert.deepEqual(ladderBossRules(false), {});
  assert.deepEqual(caseBossRules("the-cabinet", false), {});
  assert.equal("bossRevision" in matSetup(launch(ladderBossRules(false)), defaults), false);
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
  assert.deepEqual(caseLineup(file, false), file.bosses, "off: the original lineup");
  assert.deepEqual(caseLineup(file, true), caseEncountersV3("the-cabinet").map((encounter) => encounter.profile));
});

test("a Case's briefing describes each Boss by the rules it will deal (lead review of #224)", () => {
  const printed = "Stage Fit: Rival. Once per round, its printed trick.";
  assert.equal(caseBossRule("the-cabinet", "DDB-BPR-CORE-009", printed, false), "Once per round, its printed trick.", "off: the printed rule, without its Stage Fit");
  for (const profile of caseLineup({ id: "the-cabinet", bosses: [] }, true)) {
    const summary = rosterSummaryV3(profile);
    assert.ok(summary, `${profile} has a V3 summary`);
    assert.equal(caseBossRule("the-cabinet", profile, printed, true), summary, "on: the revision 3 summary, as the Preview shows it");
  }
});

test("Draw another ladder never deals the same three Bosses again (lead review of #224)", () => {
  const ladder = (seed) => previewBossRules(seed).bossEncounters.map((encounter) => encounter.id).join("|");
  const same = Array.from({ length: 200 }, (_, index) => index + 2).find((seed) => ladder(seed) === ladder(1));
  assert.ok(same, "two seeds that deal the same ladder exist");
  const offered = [same, same, 999, 1000];
  const next = redrawPreviewSeed(1, () => offered.shift());
  assert.notEqual(ladder(next), ladder(1));
  assert.equal(next, 999, "the first seed with a different ladder");
});

test("a Case's briefing tells the story of the Bosses it deals: the real 11-A to 11-C briefings name no retired Boss once V3 is on (stack review P7, re-review T2)", async () => {
  const { loadSecondPrintingGameData } = await import("../../engine/rules-loader.mjs");
  const data = await loadSecondPrintingGameData();
  const files = JSON.parse(readFileSync(new URL("../../content/case-files.json", import.meta.url), "utf8")).cases;
  // The words that identify a retired Profile: its name's own words, less any a V3 Boss still uses (the Acting Lock is
  // the Archive's part now).
  const inV3 = roster.roster.map((entry) => entry.summary).join(" ").toLowerCase();
  const RETIRED = ["DDB-BPR-CORE-006", "DDB-BPR-CORE-007", "DDB-BPR-CORE-012", "DDB-BPR-CORE-013", "DDB-BPR-CORE-014"];
  const words = RETIRED.flatMap((id) => data.byId.get(id).name.replace(/'s\b/g, "").split(/[^A-Za-z-]+/)).map((word) => word.toLowerCase()).filter((word) => word.length >= 5 && !inV3.includes(word));
  const named = (text) => words.filter((word) => new RegExp(`\\b${word}\\b`, "i").test(text));
  for (const id of ["refund-denial", "traffic-court", "seating-chart"]) {
    const file = files.find((entry) => entry.id === id);
    assert.equal(caseBriefing(file, false), file.briefing, `${id}, switch off: the original`);
    assert.deepEqual(named(caseBriefing(file, true)), [], `${id}, switch on: no retired Boss`);
  }
  // The check can fail: the original 11-B and 11-C stories are the retired Bosses'.
  for (const id of ["traffic-court", "seating-chart"]) assert.ok(named(files.find((entry) => entry.id === id).briefing).length, `${id}'s original names a retired Boss`);
  // The Cabinet (00-0) keeps its briefing: its filing cabinet is the Archive, a V3 Boss.
  const cabinet = files.find((entry) => entry.id === "the-cabinet");
  assert.equal(caseBriefing(cabinet, true), cabinet.briefing);
});
