// Boss fights as a Second Printing mode (docs/second-printing-bosses-plan.md, step 3a to 3c): the engine's own list of
// modes, one factory, the generated readiness the edition policy reads, the session plumbing (rosters, planned Profiles,
// stages and encounters, SP: card stamps, replays), and every Story Mode act elite, the finale and every Case File
// built on the Second Printing engine. Most fights here deal the real Boss cards plus the test fixture's Profiles
// (tests/fixtures/second-printing-boss-fixture.mjs); the "real cards only" tests deal exactly the browser's runtime pack.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { bossReadiness, plannedFightReasons, SecondPrintingBossGame } from "../../engine/bosses/boss-game.mjs";
import { createSecondPrintingModeGame, secondPrintingReadiness } from "../../engine/game-factory.mjs";
import { stageFits } from "../../engine/bosses/boss-seat.mjs";
import { SECOND_PRINTING_ENGINE_MODES } from "../../engine/table-modes.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";
import { withFixtureBoss } from "../fixtures/second-printing-boss-fixture.mjs";
import { EDITION_POLICY, editionFor, editionForMode, secondPrintingRuns, secondPrintingWaitsFor, withSwitch } from "../../app/play/edition-policy.ts";
import { editionOf, playsSecondPrintingPack, withEdition } from "../../app/play/editions.ts";
import { EngineSession, playsSecondPrinting } from "../../app/mat/engine-session.ts";
import { cardsPlayed } from "../../app/career/career-match.ts";
import { plannedBossFights, readPlannedBossFights } from "../../scripts/lib/planned-boss-fights.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const runtime = read("content/editions/second-printing/runtime.json");
const statuses = read("content/editions/second-printing/statuses.json");
const coverage = read("content/editions/second-printing/coverage.json").cards;
const story = read("content/story/story-mode.json");
const caseFiles = read("content/case-files.json").cases;
const base = await loadGameData();
const LADDER = base.definition.modes.find((mode) => mode.id === "dojo-drama").boss;
const BOSS_TYPES = new Set(["Boss Profile", "Boss Stage", ...LADDER.arsenal.subtypes]);

/** The pack the browser deals (content/editions/second-printing/runtime.json), as the engine's input. */
const runtimePack = { cards: runtime.cards, programs: runtime.programs, statuses, learnedCombos: runtime.learnedCombos };
const runtimeData = createSecondPrintingData(base, runtimePack);
/** Every real Boss Profile and Arsenal card that runs, with the shared Arsenal filled up by fixture Attacks. */
const realBoss = runtimeData.cards.filter((card) => card.subtype === "Boss Profile" || LADDER.arsenal.subtypes.includes(card.subtype)).map((card) => card.catalogId);
const completed = createSecondPrintingData(base, withFixtureBoss(runtimePack, { size: LADDER.arsenal.size, keep: realBoss, attacksOnly: true }).pack);
/** The Boss fights Story Mode and the Case Files plan by catalog ID (scripts/lib/planned-boss-fights.mjs). */
const bossFights = readPlannedBossFights();

const OFF = withSwitch(false);
const ON = withSwitch(true);
/** The policy once every Boss piece runs: nothing waits. */
const ready = (policy) => ({ ...policy, secondPrintingWaits: { ...policy.secondPrintingWaits, "dojo-drama": [] } });
const newcomer = { pick: null, firstPrintingCleared: false };
const picksSecond = { pick: "second-printing", firstPrintingCleared: false };

const TEAM = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-002", "DDB-CHR-CORE-003"];
const SP_TABLE = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing");
const bossSetup = (fields = {}) => ({ mode: "dojo-drama", seed: 11, fighters: [TEAM[0]], rosters: [TEAM], humanSeats: [], rulesVersion: "test", difficulty: "certified", table: SP_TABLE, ...fields });

/** Run `body` with EngineSession dealing the given Second Printing data, then put the runtime pack back. */
function withSessionData(data, body) {
  const original = EngineSession.secondPrintingData;
  EngineSession.secondPrintingData = () => data;
  try { return body(); } finally { EngineSession.secondPrintingData = original; }
}
function playOut(session) {
  for (let step = 0; step < 400 && !session.over; step += 1) session.stepBots(200);
  return session;
}

// ---- 3a: the engine's modes, one factory, the generated readiness ------------------------------

test("the Second Printing engine plays Quick Duel, Boss fights, Tag Team and Free-for-All, one factory builds each, and any other mode is refused", () => {
  assert.deepEqual([...SECOND_PRINTING_ENGINE_MODES], ["quick-duel", "dojo-drama", "tag-team", "standard-clash"]);
  assert.equal(createSecondPrintingModeGame(completed, { seed: 3 }).constructor, SecondPrintingGame);
  assert.equal(createSecondPrintingModeGame(completed, { seed: 3, mode: "quick-duel" }).constructor, SecondPrintingGame);
  assert.ok(createSecondPrintingModeGame(completed, { seed: 3, mode: "dojo-drama", players: 1 }) instanceof SecondPrintingBossGame);
  for (const mode of ["tag-team", "standard-clash"]) assert.equal(createSecondPrintingModeGame(completed, { seed: 3, mode, players: 3 }).constructor, SecondPrintingGame, mode);
  for (const mode of ["boss-blitz", "dojo-war"]) assert.throws(() => createSecondPrintingModeGame(completed, { seed: 3, mode }), /does not play/);
});

test("the runtime pack carries the Boss pieces that run, and modes.json is the readiness of exactly that pack", () => {
  const dealt = new Set(runtime.cards.map((card) => card.catalogId));
  const runningBoss = coverage.filter((card) => BOSS_TYPES.has(card.type) && card.status === "runs").map((card) => card.catalogId);
  assert.ok(runningBoss.length > 0);
  for (const id of runningBoss) assert.ok(dealt.has(id), `${id} runs, so the browser deals it`);
  for (const card of coverage.filter((entry) => BOSS_TYPES.has(entry.type) && entry.status !== "runs")) assert.equal(dealt.has(card.catalogId), false, card.catalogId);
  const modes = read("content/editions/second-printing/modes.json");
  assert.deepEqual(modes.waitsFor, secondPrintingReadiness(runtimeData, { bossFights }), "regenerate with node scripts/build/build-cards.mjs");
  assert.deepEqual(modes.waitsFor["quick-duel"], []);
  assert.deepEqual(EDITION_POLICY.secondPrintingWaits, modes.waitsFor, "the policy reads the generated readiness");
});

// ---- Boss Blitz on real cards only: the whole Arsenal runs, so the gate is open -------------------

/** The shared Arsenal: a later Boss rules revision's signature cards (`bossRevision`) are never shared. */
const realArsenal = runtimeData.cards.filter((card) => LADDER.arsenal.subtypes.includes(card.subtype) && !card.bossRevision).map((card) => card.catalogId);

test("the real Second Printing deals a whole Boss ladder: the full Arsenal, a Profile for every stage, every planned fight; the gate reports ready", () => {
  assert.equal(realArsenal.length, LADDER.arsenal.size, "the whole shared Arsenal runs");
  assert.deepEqual(bossReadiness(runtimeData), []);
  assert.deepEqual(secondPrintingReadiness(runtimeData, { bossFights })["dojo-drama"], [], "every fight Story Mode and the Case Files plan can be dealt");
  assert.deepEqual(read("content/editions/second-printing/modes.json").waitsFor["dojo-drama"], []);
  assert.deepEqual(secondPrintingWaitsFor("dojo-drama"), [], "the policy waits for nothing");
});

test("seeded Boss Blitz games on real cards only (no fixture) play to a finish, solo and co-op, the same on every run, revealing every Arsenal card", () => {
  const revealed = new Set();
  for (const players of [1, 2]) for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const play = () => new SecondPrintingBossGame(runtimeData, { seed, mode: "dojo-drama", players }).run({ policy: baselinePolicy, maxSteps: 100000 });
    const result = play();
    assert.notEqual(result.winner, null, `${players} player(s), seed ${seed}`);
    assert.deepEqual(result.invariantFailures ?? [], []);
    for (const event of result.events) if (event.type === "boss-reveal") revealed.add(event.card);
    if (seed === 1) assert.equal(JSON.stringify(play().events), JSON.stringify(result.events), "the same game on every run");
  }
  assert.deepEqual([...revealed].filter((id) => !realArsenal.includes(id)), [], "only real cards");
  assert.deepEqual(realArsenal.filter((id) => !revealed.has(id)), [], "every real Arsenal card was played");
});

test("every Story Mode elite, the finale and every Case File plays on the real Second Printing pack the browser deals", () => {
  for (const fight of [...storyFights, ...caseFights]) {
    const session = playOut(new EngineSession(bossSetup({ seed: 21, ...fight.fields })));
    assert.ok(session.game instanceof SecondPrintingBossGame, fight.name);
    assert.deepEqual(session.game.bossProfiles.map((card) => card.catalogId), fight.profiles, fight.name);
    assert.ok(session.over, `${fight.name} finishes`);
    assert.equal(session.game.invariantFailure ?? null, null);
  }
});

test("Boss pieces in the runtime pack never reach a Quick Duel's Market", () => {
  const game = createSecondPrintingModeGame(runtimeData, { seed: 5 });
  const seen = [...game.market, ...game.marketDeck, ...game.players.flatMap((player) => [...player.deck, ...player.hand])];
  assert.equal(seen.some((card) => BOSS_TYPES.has(card.subtype)), false);
});

test("a saved setup replays on the engine that played it: the engine's modes decide, not the policy", () => {
  for (const mode of SECOND_PRINTING_ENGINE_MODES) assert.equal(playsSecondPrintingPack({ mode, table: SP_TABLE }), true, mode);
  assert.equal(playsSecondPrintingPack({ mode: "boss-blitz", table: SP_TABLE }), false, "a mode the engine does not list");
  assert.equal(playsSecondPrintingPack({ mode: "quick-duel", variant: "arena", table: SP_TABLE }), false, "the Test Arena");
  assert.equal(playsSecondPrintingPack({ mode: "dojo-drama", table: withEdition(SP_TABLE, "first-printing") }), false);
  assert.equal(editionOf({ mode: "dojo-drama", table: SP_TABLE }), "second-printing");
});

// ---- 3b: the policy and its gate -----------------------------------------------------------

test("dojo-drama is listed, but a Boss fight deals the First Printing while its ladder still waits, and says why", () => {
  assert.ok(EDITION_POLICY.secondPrintingModes.includes("dojo-drama"));
  assert.equal(EDITION_POLICY.secondPrintingPlayable, true, "the switch is on (cut-over M11)");
  const waits = secondPrintingWaitsFor("dojo-drama");
  assert.deepEqual(waits, secondPrintingReadiness(runtimeData, { bossFights })["dojo-drama"]);
  if (waits.length) {
    assert.equal(secondPrintingRuns("dojo-drama", ON), false);
    for (const activity of ["play", "story-mode", "case"]) assert.equal(editionFor(activity, newcomer, ON, "dojo-drama"), "first-printing", activity);
  }
  assert.equal(editionFor("play", newcomer, ON, "quick-duel"), "second-printing", "Quick Duel never waits on Bosses");
});

test("once the ladder runs, Boss Blitz, Story Mode and the Case Files follow the switch", () => {
  for (const activity of ["play", "story-mode", "case"]) {
    assert.equal(editionFor(activity, newcomer, ready(ON), "dojo-drama"), "second-printing", `${activity}, switch on`);
    assert.equal(editionFor(activity, newcomer, ready(OFF), "dojo-drama"), "first-printing", `${activity}, switch off`);
    assert.equal(editionFor(activity, picksSecond, ready(OFF), "dojo-drama"), "first-printing", `${activity}: no preview pick any more`);
  }
  assert.equal(editionForMode("second-printing", "dojo-drama", ready(ON)), "second-printing");
  assert.equal(editionForMode("second-printing", "dojo-war", ready(ON)), "first-printing", "a mode the engine does not play still falls back");
  const unlisted = { ...ready(ON), secondPrintingModes: ["quick-duel"] };
  assert.equal(editionFor("case", newcomer, unlisted, "dojo-drama"), "first-printing", "the policy still decides what new matches deal");
});

// ---- 3a: the session -----------------------------------------------------------------------

test("a Second Printing Boss session seats rosters, plans stages and encounters, plays to a finish and replays exactly", () => withSessionData(completed, () => {
  const [elite] = story.acts[0].elites;
  const session = playOut(new EngineSession(bossSetup({ bossProfiles: [elite.bossProfileId], bossStages: [elite.stage], encounters: [elite.encounter] })));
  assert.ok(playsSecondPrinting(session.setup));
  assert.equal(session.setup.edition, "second-printing");
  const game = session.game;
  assert.ok(game instanceof SecondPrintingBossGame);
  assert.equal(game.players[0].roster.length, TEAM.length, "the corner of three is seated");
  assert.deepEqual(game.stages.map((stage) => stage.id), [elite.stage]);
  assert.equal(game.bossProfiles[0].catalogId, elite.bossProfileId);
  assert.ok(game.events.some((event) => event.type === "boss-intent"), "the encounter runs");
  assert.ok(session.over);
  const replayed = EngineSession.restore(session.save());
  assert.ok(replayed, "the save replays");
  assert.equal(JSON.stringify(replayed.game.events), JSON.stringify(game.events));
}));

test("co-op Second Printing Boss sessions seat every player roster", () => withSessionData(completed, () => {
  const rosters = [TEAM, ["DDB-CHR-CORE-004", "DDB-CHR-CORE-005", "DDB-CHR-CORE-006"]];
  const session = playOut(new EngineSession(bossSetup({ fighters: rosters.map((roster) => roster[0]), rosters })));
  assert.equal(session.game.players.filter((seat) => !seat.isBoss).length, 2);
  assert.ok(session.over);
}));

test("a Second Printing Boss session stamps SP: card keys for the cards the player played", () => withSessionData(completed, () => {
  const session = playOut(new EngineSession(bossSetup({ humanSeats: [] })));
  const played = cardsPlayed(session, 0);
  assert.ok(Object.keys(played).length > 0, "the player played cards");
  for (const key of Object.keys(played)) assert.match(key, /^SP:/);
}));

// The First Printing Boss session is retired with its printing (cut-over M12): a saved one is refused
// (tests/engine/retired-matches.test.mjs), and a new Boss table naming no printing is dealt the Second Printing.

// ---- 3c: Story Mode and the Case Files on the Second Printing --------------------------------

const notRunning = new Set(coverage.filter((card) => card.type === "Boss Profile" && card.status !== "runs").map((card) => card.catalogId));
const storyFights = [
  ...story.acts.flatMap((act) => act.elites.map((elite) => ({ name: `act ${act.id ?? ""} elite ${elite.bossProfileId}`, profiles: [elite.bossProfileId], fields: { bossProfiles: [elite.bossProfileId], bossStages: [elite.stage], encounters: [elite.encounter] } }))),
  { name: "the finale", profiles: [story.finale.boss.bossProfileId], fields: { bossProfiles: [story.finale.boss.bossProfileId], bossStages: [story.finale.boss.stage], encounters: [story.finale.boss.encounter] } },
];
const caseFights = caseFiles.map((file) => ({ name: `Case File ${file.id}`, profiles: file.bosses, fields: { rosters: [file.team], fighters: [file.team[0]], table: withEdition({ ...file.table }, "second-printing"), bossProfiles: file.bosses } }));

for (const fight of [...storyFights, ...caseFights]) {
  test(`${fight.name} builds on the Second Printing and plays to a finish from a fixed seed (or names the Profile that does not run)`, () => withSessionData(completed, () => {
    const missing = fight.profiles.filter((id) => notRunning.has(id));
    const build = () => new EngineSession(bossSetup({ seed: 21, ...fight.fields }));
    if (missing.length) {
      assert.throws(build, new RegExp(`Boss Profile ${missing[0]} is not dealt in this printing \\(planned for `), "it waits for the Profile, and says which stage");
      return;
    }
    const session = playOut(build());
    assert.ok(session.game instanceof SecondPrintingBossGame);
    assert.deepEqual(session.game.bossProfiles.map((card) => card.catalogId), fight.profiles);
    assert.ok(session.over, "the fight finishes");
    assert.equal(session.game.invariantFailure ?? null, null);
  }));
}


// ---- Review: the gate covers every fight content plans, and a different Boss is a data change ---------

test("a complete ladder still waits while a fight Story Mode or a Case File plans names a Profile that is not dealt", () => {
  assert.deepEqual(bossReadiness(completed), [], "the fixture completes the shared ladder");
  assert.deepEqual(secondPrintingReadiness(completed, { bossFights })["dojo-drama"], [], "today every planned Profile runs");
  // Leave out one Profile that content plans (as a Profile that stopped running would be): its fights wait.
  const planned = bossFights.flatMap((fight) => fight.bossProfiles)[0];
  const withoutPlanned = { ...runtimePack, programs: Object.fromEntries(Object.entries(runtimePack.programs).filter(([id]) => id !== planned)) };
  const lacking = createSecondPrintingData(base, withFixtureBoss(withoutPlanned, { size: LADDER.arsenal.size, keep: realBoss.filter((id) => id !== planned), attacksOnly: true }).pack);
  const waits = secondPrintingReadiness(lacking, { bossFights })["dojo-drama"];
  const blocked = bossFights.filter((fight) => fight.bossProfiles.includes(planned));
  assert.ok(blocked.length > 0);
  assert.equal(waits.length, blocked.length);
  for (const fight of blocked) assert.ok(waits.some((reason) => reason.startsWith(`${fight.name}: Boss Profile ${planned}`) && reason.includes("is not dealt (planned for ")), fight.name);
  const withoutThem = bossFights.filter((fight) => !blocked.includes(fight));
  assert.deepEqual(secondPrintingReadiness(lacking, { bossFights: withoutThem })["dojo-drama"], [], "nothing else waits");
  assert.equal(secondPrintingRuns("dojo-drama", { ...ON, secondPrintingWaits: { "dojo-drama": waits } }), false, "the policy keeps those fights on the First Printing");
});

test("a planned fight is refused, with its name, for an unknown stage, a misfit Profile or an encounter naming a card that is not dealt", () => {
  const fixtureProfile = completed.cards.find((card) => card.catalogId.startsWith("FIX-BPR-")).catalogId;
  assert.deepEqual(plannedFightReasons(completed, { name: "Fine", bossProfiles: [fixtureProfile], stages: ["rival"] }), []);
  assert.deepEqual(plannedFightReasons(completed, { name: "Lost", bossProfiles: [fixtureProfile], stages: ["penthouse"] }), ["Lost: stage penthouse is not on the Boss ladder"]);
  const [rival] = LADDER.stages;
  const misfit = { ...completed, byId: new Map([...completed.byId].map(([id, card]) => [id, id === fixtureProfile ? { ...card, rulesText: "Stage Fit: nowhere." } : card])) };
  assert.deepEqual(plannedFightReasons(misfit, { name: "Misfit", bossProfiles: [fixtureProfile], stages: [rival.id] }), [`Misfit: Boss Profile ${fixtureProfile} does not fit ${rival.title}`]);
  const encounter = { ...story.acts[0].elites[0].encounter, id: "ghost", arsenal: { universal: ["NOT-A-CARD"] } };
  const [reason] = plannedFightReasons(completed, { name: "Ghost", bossProfiles: [fixtureProfile], stages: ["rival"], encounters: [encounter] });
  assert.match(reason, /^Ghost: encounter ghost: .*NOT-A-CARD/);
});

test("a different Boss in data (renamed Profiles, a new Case File and Story elite naming them) needs no code: the gate clears and the fights play", () => {
  const realProfiles = new Set(runtime.cards.filter((card) => card.subtype === "Boss Profile").map((card) => card.catalogId));
  const renamedId = (id) => realProfiles.has(id) ? `${id}-REDESIGN` : id;
  const renamedPack = {
    ...runtimePack,
    cards: runtimePack.cards.map((card) => realProfiles.has(card.catalogId) ? { ...card, catalogId: renamedId(card.catalogId), id: `${card.id}-redesign`, name: `${card.name} (Redesign)` } : card),
    programs: Object.fromEntries(Object.entries(runtimePack.programs).map(([id, program]) => [renamedId(id), program])),
  };
  const keep = realBoss.map(renamedId);
  const data = createSecondPrintingData(base, withFixtureBoss(renamedPack, { size: LADDER.arsenal.size, keep, attacksOnly: true }).pack);
  const [rivalProfile, miniProfile, finalProfile] = LADDER.stages.map((stage) => data.cards.find((card) => card.catalogId.endsWith("-REDESIGN") && stageFits(card, stage))?.catalogId);
  assert.ok(rivalProfile && miniProfile && finalProfile, "a renamed Profile fits every stage");
  const elite = { ...story.acts[0].elites[0], bossProfileId: miniProfile, stage: LADDER.stages[1].id };
  const storyCopy = { ...story, acts: [{ ...story.acts[0], id: "R", elites: [elite] }], finale: null };
  const caseCopy = { cases: [{ ...caseFiles[0], id: "redesigned", bosses: [rivalProfile, miniProfile, finalProfile] }] };
  const fights = plannedBossFights(storyCopy, caseCopy);
  assert.deepEqual(fights.map((fight) => fight.name), ["Story Mode act R elite 1", "Case File redesigned"]);
  assert.deepEqual(secondPrintingReadiness(data, { bossFights: fights })["dojo-drama"], [], "nothing waits");
  withSessionData(data, () => {
    for (const fight of fights) {
      const fields = fight.stages ? { bossProfiles: fight.bossProfiles, bossStages: fight.stages, encounters: fight.encounters } : { bossProfiles: fight.bossProfiles, rosters: [caseCopy.cases[0].team], fighters: [caseCopy.cases[0].team[0]] };
      const session = playOut(new EngineSession(bossSetup({ seed: 21, ...fields })));
      assert.deepEqual(session.game.bossProfiles.map((card) => card.catalogId), fight.bossProfiles, fight.name);
      assert.ok(session.over, `${fight.name} finishes`);
      assert.equal(session.game.invariantFailure ?? null, null);
    }
  });
});
