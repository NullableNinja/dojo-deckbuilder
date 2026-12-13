// Boss rules revision 2 on the mat (app/mat/boss-telegraph-state.ts): the Boss header and Intent memo read from a real
// session's stored plan (rule first, joke after), the aim picker's action, and a stamped session that saves and replays
// exactly, while an unstamped Boss Blitz session is the original game.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { aimedAction, bossTelegraph, bossV2Header, ruleThenJoke, setBossAim } from "../../app/mat/boss-telegraph-state.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const PILOT = ["DDB-BPR-CORE-002", "DDB-BPR-CORE-005", "DDB-BPR-CORE-010"];
const team = fighters.slice(0, 3);
const setup = (seed, extra = {}) => ({ mode: "dojo-drama", seed, fighters: [team[0]], rosters: [team], humanSeats: [], rulesVersion: "test", difficulty: "certified", bossProfiles: PILOT, bossRevision: 2, ...extra });
const snapshot = (session) => JSON.stringify({ round: session.game.round, winner: session.game.winner, stage: session.game.stageIndex, boss: session.game.boss.hp, events: session.game.events.filter((event) => event.type.startsWith("boss-")).length });

test("the copy's templates read rule first, joke after", () => {
  assert.deepEqual(ruleThenJoke("High strike, 5 Power, at Ink. Block High. The lane is now officially in use."), { rule: "High strike, 5 Power, at Ink. Block High.", joke: "The lane is now officially in use." });
  assert.deepEqual(ruleThenJoke("Just a rule."), { rule: "Just a rule.", joke: null });
});

test("the Boss header and Intent memo show exactly the stored plan, in the owner's copy", () => {
  const session = new EngineSession(setup(3, { humanSeats: [0] }));
  const header = bossV2Header(session.game);
  const plan = session.game.bossV2View().plan;
  assert.equal(header.name, "Captain Cone");
  const encounterHp = JSON.parse(readFileSync(new URL("../../content/bosses/encounters.json", import.meta.url), "utf8")).encounters.find((entry) => entry.id === "captain-cone-rival").hp;
  assert.deepEqual([header.hp, header.maxHp, header.phase.index, header.phase.count], [encounterHp, encounterHp, 0, 2], "the encounter's own HP");
  assert.equal(header.memo.length, plan.steps.length, "the whole plan, even mid-turn");
  // Captain Cone is faster: its Guard is placed and its strike waits on the player's answer, so the Guard is done.
  assert.deepEqual(header.memo.map((entry) => [entry.verb, Boolean(entry.done)]), plan.steps.map((step, index) => [step.verb, index < plan.cursor - 1]));
  const strike = plan.steps.find((step) => step.verb === "strike");
  const line = header.memo.find((entry) => entry.verb === "strike");
  assert.ok(line.rule.startsWith(`${strike.zone} strike, ${strike.power} Power, at `), line.rule);
  assert.equal(line.joke, "The lane is now officially in use.");
  // The reserved card is named with its printed rules, so its riders can be read before the Boss turn.
  const card = session.game.data.byId.get(strike.cardId);
  assert.deepEqual(line.card, { id: strike.cardId, name: card.name, rules: card.rulesText ?? null });
  assert.equal(bossTelegraph(session.game), null, "no revision 1 strip on a revision 2 fight");
});

test("a part and a clock show on the header, and the aim picker sends the aimed legal action", () => {
  const session = new EngineSession(setup(5, { bossStages: ["final-boss"], bossProfiles: [PILOT[2]] }));
  const header = bossV2Header(session.game);
  assert.deepEqual(header.parts.map((part) => [part.name, part.hp, part.state]), [["Warranty plating", 8, "intact"]]);
  assert.ok(header.standing.some((line) => line.verb === "armorPart" && line.rule.includes("up to 2 damage")));
  const clockSession = new EngineSession(setup(5, { bossStages: ["mini-boss"], bossProfiles: [PILOT[1]] }));
  const clock = bossV2Header(clockSession.game).clocks[0];
  assert.deepEqual([clock.name, clock.left, clock.duePower, clock.toPostpone], ["Filing deadline", 2, 2, "deal 3 more damage"]);
  // A zones clock (the Backlog Registrar) and a part that guards one zone (the Acting Lock), each read from their data.
  const queue = bossV2Header(new EngineSession(setup(5, { bossStages: ["mini-boss"], bossProfiles: ["DDB-BPR-CORE-012"] })).game).clocks[0];
  assert.deepEqual([queue.name, queue.toPostpone], ["Queue deadline", "land hits in 2 more zones"]);
  const lock = bossV2Header(new EngineSession(setup(5, { bossStages: ["final-boss"], bossProfiles: ["DDB-BPR-CORE-014"] })).game);
  assert.deepEqual(lock.parts.map((part) => [part.name, part.hp, part.zone]), [["Acting lock", 8, "Mid"]]);
  assert.match(lock.standing.find((line) => line.verb === "armorPart").rule, /It protects the core in Mid against up to 3 damage per strike/);
  // Aiming: a play-attack becomes the engine's legal action aimed at the part, when there is one.
  const game = session.game;
  const plain = { type: "play-attack", playerId: 0, cardId: "x" };
  assert.equal(aimedAction(game, plain), plain, "no aim: the core");
  setBossAim(game, "plating");
  const legal = { getLegalActions: () => [plain, { ...plain, part: "plating" }] };
  setBossAim(legal, "plating");
  assert.deepEqual(aimedAction(legal, plain), { ...plain, part: "plating" });
});

test("a stamped session saves and replays exactly; an unstamped one is the original Boss Blitz", () => {
  const session = new EngineSession(setup(13));
  for (let beat = 0; beat < 20000 && !session.over; beat += 1) session.stepBots();
  assert.notEqual(session.game.winner, null);
  assert.equal(session.save().setup.bossRevision, 2);
  const restored = EngineSession.restore(JSON.parse(JSON.stringify(session.save())));
  assert.ok(restored);
  assert.equal(snapshot(restored), snapshot(session));
  const original = new EngineSession(setup(13, { bossRevision: undefined }));
  assert.equal(bossV2Header(original.game), null);
  assert.ok(!original.game.events.some((event) => event.type === "boss-plan"));
});

test("a status the Boss gives itself names the Boss on the memo (the Archive's Barrier)", () => {
  const session = new EngineSession(setup(2, { humanSeats: [0], bossStages: ["mini-boss"], bossProfiles: ["DDB-BPR-CORE-001"] }));
  const line = bossV2Header(session.game).memo.find((entry) => entry.verb === "status");
  assert.ok(line, "the Archive's first turn announces Barrier");
  assert.match(line.rule, /^Archive of Practical Fighting Wisdom gives itself 1 Barrier on its turn/);
});

test("every encounter's planned status reads as unconditional: no advice to avoid what lands anyway", async () => {
  const { BOSS_ENCOUNTERS } = await import("../../engine/bosses/boss-v2-content.mjs");
  const { VERBS } = await import("../../engine/bosses/boss-v2-verbs.mjs");
  let checked = 0;
  for (const encounter of BOSS_ENCOUNTERS) {
    const steps = encounter.phases.flatMap((phase) => phase.turns.flat()).filter((step) => step.verb === "status");
    if (!steps.length) continue;
    const session = new EngineSession(setup(1, { humanSeats: [0], bossStages: [encounter.stage], bossProfiles: [encounter.profile] }));
    const game = session.game;
    for (const step of steps) {
      const entry = VERBS.status.plan(game, step, []);
      assert.equal(entry.conditional, false, `${encounter.id}: a planned status always lands`);
      const { card: _card, ...shown } = entry;
      const view = { ...game.bossV2View(), plan: { turn: 0, cursor: 0, steps: [shown] } };
      const line = bossV2Header({ bossV2View: () => view, players: game.players, coop: game.coop }).memo[0];
      assert.match(line.rule, /lands whatever you do/, `${encounter.id}: ${line.rule}`);
      assert.doesNotMatch(`${line.rule} ${line.joke ?? ""} ${line.hint ?? ""}`, /avoid|skip the Block|without Flow|before playing/i, `${encounter.id}: ${line.rule}`);
      checked += 1;
    }
  }
  assert.ok(checked >= 4, "the Archive, Buffer and Cinder encounters announce statuses");
});
