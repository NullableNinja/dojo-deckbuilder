// Bosses V3 content (docs/bosses-v3.md §5, §16.1; content/bosses/v3/): the nine-Boss roster, the four Cases, the Regional
// Manager's agenda, the 24 signature Boss Attacks in the printing, and the Master setting. Balance is not checked here
// (the V3 sim tunes it, build step 3); these tests check the content holds together and plays as announced.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { Rng } from "../../engine/rng.mjs";
import { agendaEncounter, caseEncountersV3, drawLadderV3, LADDER_STAGES, rosterSummaryV3, V3_AGENDA, V3_CASES, V3_ENCOUNTERS, V3_ROSTER, v3ContentProblems } from "../../engine/bosses/v3/content.mjs";
import { arsenalErrors, encounterAtTier, validateEncounterV3 } from "../../engine/bosses/v3/encounter.mjs";
import { encounterWorstCasesV3, fairnessProblemsV3, fairnessTable, strikeRiders } from "../../engine/bosses/v3/fairness.mjs";
import { replayGame, replayMatches } from "../../engine/replay.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";

const data = await loadSecondPrintingGameData();
const SIGNATURE = data.cards.filter((card) => /^DDB-BAT-BBZ-\d{3}$/.test(card.catalogId));
const fight = (encounters, seed = 1, extra = {}) => createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 3, bossEncounters: encounters, ...extra });
const statusRules = fight([V3_ENCOUNTERS[0]]).statusRules;
const WEEKS = Array.from({ length: 52 }, (_, at) => at + 1);

test("the V3 content holds together: every encounter and 52 weeks of agenda validate, deal their Arsenal and are fair", () => {
  assert.deepEqual(v3ContentProblems(data), []);
  const table = fairnessTable(data);
  for (const encounter of [...V3_ENCOUNTERS, ...WEEKS.map(agendaEncounter)]) {
    assert.deepEqual(validateEncounterV3(encounter, { statusRules }), [], encounter.id);
    assert.deepEqual(arsenalErrors(encounter, data.byId), [], encounter.id);
    assert.deepEqual(fairnessProblemsV3(table, encounter), [], encounter.id);
  }
});

test("the roster: nine Bosses, three per stage, one stage each, every one with a summary; the five retired Profiles are out", () => {
  assert.equal(V3_ROSTER.length, 9);
  assert.equal(new Set(V3_ROSTER.map((entry) => entry.profile)).size, 9, "one stage per Boss");
  for (const stage of LADDER_STAGES) assert.equal(V3_ROSTER.filter((entry) => entry.stage === stage).length, 3, stage);
  for (const retired of ["DDB-BPR-CORE-006", "DDB-BPR-CORE-007", "DDB-BPR-CORE-012", "DDB-BPR-CORE-013", "DDB-BPR-CORE-014"]) assert.ok(!V3_ROSTER.some((entry) => entry.profile === retired), retired);
  for (const entry of V3_ROSTER) assert.ok(rosterSummaryV3(entry.profile)?.startsWith("Composure"), entry.profile);
});

test("each Boss owns its signature cards: 24 revision 3 Boss Attacks, each in exactly one Arsenal", () => {
  assert.equal(SIGNATURE.length, 24);
  for (const card of SIGNATURE) assert.equal(card.bossRevision, 3, card.catalogId);
  const owners = new Map();
  for (const encounter of [...V3_ENCOUNTERS, agendaEncounter(1)]) for (const id of encounter.arsenal.filter((entry) => entry.includes("-BBZ-"))) owners.set(id, [...(owners.get(id) ?? []), encounter.profile]);
  assert.deepEqual([...owners.keys()].sort(), SIGNATURE.map((card) => card.catalogId).sort());
  for (const [id, profiles] of owners) assert.equal(new Set(profiles).size, 1, `${id} belongs to one Boss`);
});

test("the original Boss Blitz never deals a revision 3 card: its shared Arsenal is still the 32, and its random ladders skip the Regional Manager", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const legacy = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama" });
    assert.equal(legacy.boss.arsenal.length, 32);
    assert.ok(!legacy.boss.arsenal.some((card) => card.bossRevision), "no signature card in the shared Arsenal");
    assert.ok(!legacy.bossProfiles.some((card) => card.bossRevision === 3), "no revision 3 Profile on a random ladder");
  }
});

test("the Cases: four Rival-to-Final ladders that together meet all nine Bosses", () => {
  assert.equal(V3_CASES.length, 4);
  const met = new Set();
  for (const entry of V3_CASES) {
    const encounters = caseEncountersV3(entry.id);
    assert.deepEqual(encounters.map((encounter) => encounter.stage), LADDER_STAGES, entry.id);
    for (const encounter of encounters) met.add(encounter.profile);
  }
  assert.deepEqual([...met].sort(), V3_ROSTER.map((entry) => entry.profile).sort());
  assert.equal(caseEncountersV3("no-such-case"), null);
});

test("the agenda: the opener first, then four distinct pool items in a seeded order at 80/60/40/20%", () => {
  const ids = (encounter) => encounter.phases.map((phase) => phase.id);
  for (const week of WEEKS) {
    const agenda = agendaEncounter(week);
    assert.deepEqual(agenda, agendaEncounter(week), "the same week gives the same agenda");
    assert.equal(agenda.phases[0].id, V3_AGENDA.opener.id);
    assert.equal(new Set(ids(agenda)).size, 5);
    assert.deepEqual(agenda.phases.slice(1).map((phase) => phase.trigger.hpFractionAtMost), [0.8, 0.6, 0.4, 0.2]);
    assert.equal(agenda.hp, 250);
  }
  assert.ok(new Set(WEEKS.map((week) => ids(agendaEncounter(week)).join())).size > 10, "weeks vary");
});

test("a random ladder draws one rotation encounter per stage from the seeded RNG", () => {
  const ladder = drawLadderV3(new Rng(42));
  assert.deepEqual(ladder.map((encounter) => encounter.stage), LADDER_STAGES);
  assert.deepEqual(drawLadderV3(new Rng(42)), ladder);
  const game = fight(ladder, 3);
  assert.deepEqual(game.setup.bossProfiles, ladder.map((encounter) => encounter.profile));
});

test("every roster encounter plays its announced plan, in order (two seeds each)", () => {
  for (const encounter of V3_ENCOUNTERS) for (const seed of [1, 2]) {
    const { events } = fight([encounter], seed).run({ policy: baselinePolicy, maxSteps: 60000 });
    let plan = null; let at = 0;
    for (const event of events) {
      if (event.type === "boss-plan") { plan = event; at = 0; continue; }
      if (event.type !== "boss-step") continue;
      const announced = plan.steps[at]; at += 1;
      assert.equal(event.card, announced.cardId ?? null, `${encounter.id} seed ${seed}`);
    }
  }
});

test("Master: +1 Composure and a quarter more HP, recorded in the setup and the result, and it replays", () => {
  const [cone] = V3_ENCOUNTERS;
  assert.deepEqual(encounterAtTier(cone, "standard"), cone);
  const master = encounterAtTier(cone, "master");
  assert.equal(master.composure, cone.composure + 1);
  assert.equal(master.hp, Math.round(cone.hp * 1.25));
  assert.equal(encounterAtTier({ ...cone, composure: 5 }, "master").composure, 5, "five at most");
  assert.throws(() => encounterAtTier(cone, "legendary"), /not one of standard, master/);
  const game = fight([cone], 4, { bossTier: "master" });
  assert.equal(game.boss.maxHp, master.hp);
  assert.equal(game.v3.composure.max, master.composure);
  assert.equal(game.setup.bossTier, "master");
  assert.deepEqual(game.setup.bossEncounters, [cone], "the setup keeps the encounter as written");
  const result = game.run({ policy: baselinePolicy, maxSteps: 60000 });
  assert.equal(result.boss.tier, "master");
  assert.ok(replayMatches(result, replayGame(data, result)));
  assert.equal(fight([cone], 4).result().boss.tier, "standard");
  assert.equal(fight([cone], 4).setup.bossTier, undefined);
});

/** Step a game by the engine's own defaults until `done` holds. */
function stepUntil(game, done, limit = 4000) {
  for (let at = 0; at < limit && game.winner === null && !done(); at += 1) {
    game.advanceAutomaticEvents();
    if (game.pendingChoice) game.resolveChoice(game.defaultChoice()); else game.applyAction(game.defaultAction(game.getLegalActions()));
  }
}
const byId = (id) => V3_ENCOUNTERS.find((encounter) => encounter.id === id);

test("Director Clipwell's Triplicate starts when the Filing Deadline fires, even above half HP (Codex #108)", () => {
  const game = fight([byId("clipwell-mini-boss")], 3);
  Object.assign(game.v3.clocks[0], { left: 1, postponesLeft: 0 });
  stepUntil(game, () => game.events.some((event) => event.type === "boss-deadline-fired"));
  assert.ok(game.boss.hp > game.boss.maxHp / 2, "the deadline fired above half HP");
  assert.equal(game.v3Phase().id, "triplicate");
});

test("Chief Inspector Buffer's Buffing Cycle starts at half HP even with the sign standing (design §5: sign broken or 50%)", () => {
  const game = fight([byId("buffer-mini-boss")], 3);
  game.boss.hp = Math.floor(game.boss.maxHp / 2);
  game.announce();
  assert.equal(game.v3.parts[0].broken, false);
  assert.equal(game.v3Phase().id, "buffing-cycle");
});

test("weeks 1-5 of the Regional Manager's agenda: a seeded run follows the agenda's order, and every item starts at its threshold", () => {
  for (const week of [1, 2, 3, 4, 5]) {
    const agenda = agendaEncounter(week);
    const ids = agenda.phases.map((phase) => phase.id);
    const result = fight([agenda], week).run({ policy: baselinePolicy, maxSteps: 100000 });
    const seen = result.events.filter((event) => event.type === "boss-phase").map((event) => event.phase);
    assert.deepEqual(seen, ids.slice(0, seen.length), `week ${week} plays its items in order`);
    assert.notEqual(result.winner, null, `week ${week} finishes`);
    assert.deepEqual(result.invariantFailures ?? [], [], `week ${week}`);
    // Each item starts when the Manager's HP reaches its threshold (80/60/40/20%).
    const game = fight([agenda], week);
    agenda.phases.slice(1).forEach((phase, at) => {
      game.boss.hp = Math.floor(game.boss.maxHp * phase.trigger.hpFractionAtMost);
      game.announce();
      assert.equal(game.v3Phase().id, ids[at + 1], `week ${week} item ${at + 2}`);
    });
  }
});

test("every agenda item plays, and the Regional Manager strikes with each of its three signature cards", () => {
  const played = new Set();
  for (const item of V3_AGENDA.pool) for (const seed of [1, 2]) {
    const encounter = { ...agendaEncounter(1), id: `agenda-${item.id}`, hp: 60, phases: [structuredClone(V3_AGENDA.opener), { ...structuredClone(item), trigger: { round: 2 } }] };
    const result = fight([encounter], seed).run({ policy: baselinePolicy, maxSteps: 100000 });
    assert.ok(result.events.some((event) => event.type === "boss-phase" && event.phase === item.id), `${item.id} seed ${seed} starts`);
    for (const event of result.events) if (event.type === "boss-step" && event.card) played.add(event.card);
  }
  for (const id of V3_AGENDA.arsenal.filter((entry) => entry.includes("-BBZ-"))) assert.ok(played.has(id), `${id} is played`);
});

test("each Case plays end to end: its Bosses in ladder order, a clean finish, and a replay that matches", () => {
  for (const entry of V3_CASES) {
    const encounters = caseEncountersV3(entry.id);
    const result = fight(encounters, 11).run({ policy: baselinePolicy, maxSteps: 150000 });
    const met = result.events.filter((event) => event.type === "boss-stage").map((event) => event.profile);
    assert.ok(met.length >= 1, `${entry.id} seats its Rival`);
    assert.deepEqual(met, encounters.slice(0, met.length).map((encounter) => encounter.profile), `${entry.id} in ladder order`);
    assert.notEqual(result.winner, null, `${entry.id} finishes`);
    assert.deepEqual(result.invariantFailures ?? [], [], entry.id);
    assert.ok(replayMatches(result, replayGame(data, result)), `${entry.id} replays`);
  }
});

// ---------- Stack review P5: wind-up turns, riders, what the Arsenal can reserve ----------
const turnsOf = (encounter, turns) => ({ ...structuredClone(encounter), phases: [{ ...structuredClone(encounter.phases[0]), trigger: undefined, start: [], turns }] });
const strike = (card, extra = {}) => ({ verb: "strike", card, power: 0, ...extra });

test("P5: the turn after a wind-up posts at most one strike, and never with the card the wind-up holds", () => {
  const archive = V3_ENCOUNTERS.find((encounter) => encounter.id === "archive-final-boss");
  const windup = strike("DDB-BAT-BBZ-021", { notice: 2, interrupt: 8 });
  const crowded = turnsOf(archive, [[strike("DDB-BAT-BBZ-019"), strike("DDB-BAT-BBZ-020")], [windup]]);
  assert.ok(validateEncounterV3(crowded, { statusRules }).some((error) => /after a wind-up/.test(error)), "the wind-up would land beside two strikes");
  const held = turnsOf(archive, [[windup], [strike("DDB-BAT-BBZ-021")]]);
  assert.ok(validateEncounterV3(held, { statusRules }).some((error) => /wind-up holds/.test(error)), "a step naming the held card is silently dropped at runtime");
  assert.deepEqual(validateEncounterV3(turnsOf(archive, [[strike("DDB-BAT-BBZ-019"), strike("DDB-BAT-BBZ-020")], [windup], [strike("DDB-BAT-BBZ-019")]]), { statusRules }), []);
});

test("P5: fairness reads each strike's riders from its program and counts only the strikes the Arsenal can reserve", () => {
  const table = fairnessTable(data);
  assert.deepEqual(strikeRiders(table, "DDB-BAT-BBZ-002"), { power: 1, crumpled: 0, wetFloor: false }, "+1 when no Defense is played");
  assert.deepEqual(strikeRiders(table, "DDB-BAT-BBZ-013"), { power: 1, crumpled: 0, wetFloor: false }, "Piercing 1");
  assert.deepEqual(strikeRiders(table, "DDB-BAT-BBZ-004"), { power: 0, crumpled: 1, wetFloor: false });
  assert.deepEqual(strikeRiders(table, "DDB-BAT-BBZ-011"), { power: 0, crumpled: 0, wetFloor: true });
  const cone = V3_ENCOUNTERS.find((encounter) => encounter.id === "cone-rival");
  const worst = (turns, arsenal) => encounterWorstCasesV3(table, { ...turnsOf(cone, turns), arsenal })[0].damage;
  const solo = worst([[strike("DDB-BAT-BBZ-004")]], ["DDB-BAT-BBZ-004"]);
  assert.equal(worst([[strike("DDB-BAT-BBZ-004"), strike("DDB-BAT-BBZ-004")]], ["DDB-BAT-BBZ-004"]), solo, "one card in the Arsenal: the second strike cannot be reserved");
  const other = worst([[strike("DDB-BAT-BBZ-003")]], ["DDB-BAT-BBZ-003"]);
  assert.equal(worst([[strike("DDB-BAT-BBZ-004"), strike("DDB-BAT-BBZ-003")]], ["DDB-BAT-BBZ-004", "DDB-BAT-BBZ-003"]), solo + other + 1, "the first strike's Crumpled adds 1 to the second");
});

// ---------- Stack review P7: what the player reads matches what the encounter deals ----------
test("P7: every roster summary states its encounter phase by phase: Composure, each trigger in its own clause and in order, parts (name, HP, zone, reduction), deadlines (name, Power, delay, repeat pace), wind-ups (name, pace), Guard cadence, two strikes", () => {
  const read = { parts: 0, deadlines: 0, windups: 0 };
  assert.ok(V3_ROSTER.length > 0, "a roster to read");
  for (const entry of V3_ROSTER) {
    const encounter = V3_ENCOUNTERS.find((candidate) => candidate.id === entry.encounter);
    const said = entry.summary;
    const standing = encounter.phases.flatMap((phase) => phase.start ?? []);
    const steps = encounter.phases.flatMap((phase) => phase.turns.flat());
    assert.match(said, new RegExp(`^Composure ${encounter.composure}\\.`), `${entry.encounter}: Composure ${encounter.composure}`);
    for (const part of standing.filter((step) => step.verb === "armorPart")) { read.parts += 1; assert.ok(said.includes(`(${part.hp} HP)`), `${entry.encounter}: ${part.id} has ${part.hp} HP`); }
    for (const clock of standing.filter((step) => step.verb === "deadline")) {
      read.deadlines += 1;
      assert.ok(said.includes(`+${clock.due.nextStrikePower} Power`), `${entry.encounter}: ${clock.id} adds +${clock.due.nextStrikePower}`);
      assert.ok(said.includes(`${clock.postpone.damage} damage delays it`), `${entry.encounter}: ${clock.id} is delayed by ${clock.postpone.damage}`);
    }
    for (const windup of steps.filter((step) => step.verb === "strike" && step.notice)) { read.windups += 1; assert.ok(said.includes(data.byId.get(windup.card).name), `${entry.encounter}: names its wind-up ${data.byId.get(windup.card).name}`); }
    const twoStrikes = encounter.phases.some((phase) => phase.turns.some((turn) => turn.filter((step) => step.verb === "strike").length === 2));
    if (twoStrikes) assert.match(said, /[Tt]wo strikes/, `${entry.encounter}: posts two strikes a turn`);
    assert.doesNotMatch(said, /one strike a turn|strikes twice/, `${entry.encounter}: stale strike count`);
    phaseClauses(encounter, said).forEach((clause, index) => assert.deepEqual(clauseProblems(encounter, index, clause), [], `${entry.encounter} ${encounter.phases[index].id}: "${clause}"`));
  }
  assert.ok(read.parts > 0 && read.deadlines > 0 && read.windups > 0, `the roster has parts, deadlines and wind-ups to check (${JSON.stringify(read)})`);
});

const PACE = { 1: "", 2: "other", 3: "third", 4: "fourth" };
/** How a summary says a phase trigger: "half HP" or "N%", "Once it breaks"/"Then" for a part, "fires" for a deadline. */
const TRIGGER_WORDS = {
  hpFractionAtMost: (fraction) => (fraction === 0.5 ? /half HP/ : new RegExp(`${Math.round(fraction * 100)}%`)),
  partBroken: () => /Once it breaks|Then /,
  deadlineFired: () => /Once it fires/,
};
const titled = (id) => id.split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
const guardsOf = (phase) => phase.turns.map((turn) => turn.some((step) => step.verb === "guardUp"));

/** The summary cut into one clause per phase: phase 0 up to the first trigger, then from each phase's trigger to the
 * next (or "Answer:"). A phase whose trigger is missing, or found out of phase order, fails here. */
function phaseClauses(encounter, said) {
  const end = said.indexOf("Answer:") < 0 ? said.length : said.indexOf("Answer:");
  const starts = encounter.phases.slice(1).map((phase) => Math.min(...(phase.trigger.anyOf ?? [phase.trigger]).map((branch) => {
    const [key] = Object.keys(branch);
    const at = said.slice(0, end).search(TRIGGER_WORDS[key](branch[key]));
    assert.ok(at >= 0, `${encounter.id} ${phase.id}: says when it starts (${JSON.stringify(branch)})`);
    return at;
  })));
  starts.forEach((at, index) => assert.ok(index === 0 || at > starts[index - 1], `${encounter.id}: ${encounter.phases[index + 1].id}'s trigger comes after the phase before it`));
  const bounds = [0, ...starts, end];
  return encounter.phases.map((_, index) => said.slice(bounds[index], bounds[index + 1]));
}

/** What a phase's own clause must say: every trigger branch, a wind-up's name and pace, a new part's name, HP and
 * what it takes off, a new deadline's name or a repeating one's pace, and how its Guards change. */
function clauseProblems(encounter, index, clause) {
  const phase = encounter.phases[index]; const before = encounter.phases[index - 1];
  const problems = [];
  const need = (pattern, what) => { if (!(typeof pattern === "string" ? clause.includes(pattern) : pattern.test(clause))) problems.push(what); };
  for (const branch of phase.trigger?.anyOf ?? (phase.trigger ? [phase.trigger] : [])) { const [key] = Object.keys(branch); need(TRIGGER_WORDS[key](branch[key]), `trigger ${key}`); }
  if (phase.trigger?.anyOf) need(", or ", "either trigger");
  for (const windup of phase.turns.flat().filter((step) => step.notice)) { need(data.byId.get(windup.card).name, `wind-up ${windup.card}`); need(`every ${PACE[phase.turns.length]} turn`, "wind-up pace"); }
  for (const part of (phase.start ?? []).filter((step) => step.verb === "armorPart")) {
    need(titled(part.id), `part ${part.id}`); need(`(${part.hp} HP)`, "part HP");
    need(`takes ${part.reduction} off ${part.zone ? `your ${part.zone} strikes` : "every strike"}`, "what the part takes off");
  }
  for (const clock of (phase.start ?? []).filter((step) => step.verb === "deadline")) {
    const again = before?.start?.some((step) => step.verb === "deadline" && step.id === clock.id);
    if (!again) need(titled(clock.id).replace(/ Deadline$/, ""), `deadline ${clock.id}`);
    if (clock.repeat) need(`repeats every ${clock.turns} turns`, "deadline repeat pace");
  }
  const guards = guardsOf(phase); const had = before ? guardsOf(before).some(Boolean) : false;
  if (guards.every(Boolean) && !had) need(/a Guard/, "a Guard every turn");
  else if (guards.some(Boolean) && !guards.every(Boolean) && phase.turns.length === 2) need("every other turn", "a Guard every other turn");
  else if (!guards.some(Boolean) && had) need(/drops (its|her|his) Guards/, "drops its Guards");
  return problems;
}

test("P5/P7: a status step's Crumpled counts toward the turn's worst case, and Mandatory Fun plays differently from Restructuring", () => {
  const table = fairnessTable(data);
  const cone = V3_ENCOUNTERS.find((encounter) => encounter.id === "cone-rival");
  const worst = (turns) => encounterWorstCasesV3(table, { ...turnsOf(cone, turns), arsenal: ["DDB-BAT-BBZ-003"] })[0].damage;
  const plain = worst([[strike("DDB-BAT-BBZ-003")]]);
  assert.equal(worst([[{ verb: "status", status: "Crumpled", stacks: 1, target: "player" }, strike("DDB-BAT-BBZ-003")]]), plain + 1);
  const verbs = (id) => V3_AGENDA.pool.find((item) => item.id === id).turns.flat().map((step) => step.verb).sort().join(",");
  assert.notEqual(verbs("mandatory-fun"), verbs("restructuring"));
});

test("F1: no Boss Turn of the roster or any agenda week posts more than two live strikes (a new phase calls off a pending wind-up)", () => {
  const live = (event) => event.steps.filter((entry) => entry.verb === "strike" && !entry.cancelled).length;
  const fights = [...V3_ENCOUNTERS.flatMap((encounter) => [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => [[encounter], seed])), ...WEEKS.map((week) => [[agendaEncounter(week)], week])];
  for (const [encounters, seed] of fights) {
    const { events } = fight(encounters, seed).run({ policy: baselinePolicy, maxSteps: 60000 });
    const crowded = events.filter((event) => event.type === "boss-plan" && live(event) > 2);
    assert.deepEqual(crowded.map((event) => `${event.encounter} phase ${event.phase} turn ${event.turn}`), [], `${encounters[0].id} seed ${seed}`);
  }
});

test("F3: fairness spends Crumpled on the first strike past DEF, adds it only to a strike that gets through, and counts Wet Floor's DEF -1", () => {
  const table = fairnessTable(data);
  const cone = V3_ENCOUNTERS.find((encounter) => encounter.id === "cone-rival");
  const worst = (turns, arsenal) => encounterWorstCasesV3(table, { ...turnsOf(cone, turns), arsenal })[0].damage;
  const crumpled = { verb: "status", status: "Crumpled", stacks: 1, target: "player" };
  const one = worst([[strike("DDB-BAT-BBZ-003")]], ["DDB-BAT-BBZ-003"]);
  const two = worst([[strike("DDB-BAT-BBZ-003"), strike("DDB-BAT-BBZ-001")]], ["DDB-BAT-BBZ-003", "DDB-BAT-BBZ-001"]);
  assert.equal(worst([[crumpled, strike("DDB-BAT-BBZ-003"), strike("DDB-BAT-BBZ-001")]], ["DDB-BAT-BBZ-003", "DDB-BAT-BBZ-001"]), two + 1, "status then two strikes: +1 once, spent by the first Hit");
  const weak = strike("DDB-BAT-BBZ-003", { power: -20 });
  assert.equal(worst([[crumpled, weak, strike("DDB-BAT-BBZ-001")]], ["DDB-BAT-BBZ-003", "DDB-BAT-BBZ-001"]), two - one + 1, "a strike stopped by DEF neither gains nor spends it");
  const wet = { verb: "status", status: "Wet Floor", stacks: 1, target: "player" };
  assert.equal(worst([[wet, strike("DDB-BAT-BBZ-003"), strike("DDB-BAT-BBZ-001")]], ["DDB-BAT-BBZ-003", "DDB-BAT-BBZ-001"]), two + 2, "Wet Floor: DEF -1 on each strike");
});

test("R5: fairness caps Crumpled at its registered cap (2)", () => {
  const table = fairnessTable(data);
  assert.equal(table.crumpledCap, 2);
  const cone = V3_ENCOUNTERS.find((encounter) => encounter.id === "cone-rival");
  const worst = (stacks) => encounterWorstCasesV3(table, { ...turnsOf(cone, [[{ verb: "status", status: "Crumpled", stacks, target: "player" }, strike("DDB-BAT-BBZ-003")]]), arsenal: ["DDB-BAT-BBZ-003"] })[0].damage;
  assert.equal(worst(3), worst(2), "a third stack adds nothing");
  assert.equal(worst(2), worst(1) + 1);
});

test("F4: played solo, every agenda item posts plans unlike every other item's and unlike the opener's (re-review R2)", () => {
  // What a solo player meets in an item's first four Boss Turns: its standing pieces and each step's verb, card,
  // answer, wind-up and status. Power is left out, so a bonus alone never makes two items "different".
  const shape = (phase) => {
    const encounter = { ...agendaEncounter(0), id: `shape-${phase.id}`, phases: [{ ...structuredClone(phase), trigger: undefined }] };
    const { events } = fight([encounter], 1).run({ policy: baselinePolicy, maxSteps: 60000 });
    const standing = events.filter((event) => event.type === "boss-part" || event.type === "boss-deadline").map((event) => `standing:${event.type}`);
    const plans = events.filter((event) => event.type === "boss-plan").slice(0, 4).map((event) => event.steps.map((entry) => [entry.verb, entry.cardId, entry.answerable, Boolean(entry.windup), entry.status ?? ""].join(":")).join(" + "));
    return new Set([...standing, ...plans]);
  };
  const shapes = new Map([V3_AGENDA.opener, ...V3_AGENDA.pool].map((item) => [item.id, shape(item)]));
  // An item plays like another when everything it does, the other does too (old Restructuring was one of the opener's turns).
  for (const [id, plays] of shapes) for (const [other, theirs] of shapes) if (id !== other) assert.ok([...plays].some((turn) => !theirs.has(turn)), `${id} only does what ${other} does: ${[...plays].join(" | ")}`);
});

test("F6: the held-card check covers the rest of the wind-up's turn, and a one-turn script wrapping onto its wind-up is fine", () => {
  const archive = V3_ENCOUNTERS.find((encounter) => encounter.id === "archive-final-boss");
  const windup = strike("DDB-BAT-BBZ-021", { notice: 2, interrupt: 8 });
  assert.ok(validateEncounterV3(turnsOf(archive, [[windup, strike("DDB-BAT-BBZ-021")], [strike("DDB-BAT-BBZ-019")]]), { statusRules }).some((error) => /turns\[0\].*wind-up holds/.test(error)));
  assert.deepEqual(validateEncounterV3(turnsOf(archive, [[windup, strike("DDB-BAT-BBZ-019")]]), { statusRules }), []);
});
