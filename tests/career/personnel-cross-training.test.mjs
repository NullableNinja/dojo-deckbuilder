// Cross-Training, the Personnel Track's second level with choices (GS-26, docs/decisions/gold-stars/personnel-track-v2.md):
// more max HP, or a second opening edge in a stat the Specialty does not cover. Kept in its own record, played as more
// max HP until the player picks, changed for free between matches, and never the same edge as the Specialty.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { chooseSpecialty, cleanWorkshop, crossTrainingOf, emptyWorkshop, fileTrackLevel, filedLabel, openChoices, paidUpgrades, returnSpend, specialtyOf, stampWallet, trackLevel, trackLevels, trackPerks } from "../../app/forge/workshop.ts";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const data = createSecondPrintingData(await loadGameData(), { cards: read("../../content/editions/second-printing/cards.json").cards, programs: read("../../content/editions/second-printing/effects.json").programs, statuses: read("../../content/editions/second-printing/statuses.json") });
const FIGHTERS = data.cards.filter((card) => card.cardType === "Character");
const FIGHTER = FIGHTERS[0].catalogId;
const CHOICE_LEVELS = trackLevels().filter((level) => level.choices?.length);
const [SPECIALTY, CROSS] = CHOICE_LEVELS;
const choice = (level, stat) => level.choices.find((entry) => entry.stat === stat);
const ALL_SEALS = new Set(["bronze", "silver", "gold"]);
const AT = "2026-12-22T00:00:00.000Z";

/** A workshop with `level` levels filed for FIGHTER, the Specialty picked as `specialty` and Cross-Training as `cross` (when filed). */
function filedTo(level, specialty, cross = null) {
  let workshop = { ...emptyWorkshop(), grants: [{ source: "test", count: 20, at: AT }] };
  for (const entry of trackLevels().filter((candidate) => candidate.level <= level)) {
    const stat = entry.id === SPECIALTY.id ? specialty : entry.id === CROSS.id ? cross : null;
    const result = fileTrackLevel(workshop, stampWallet(workshop, null), FIGHTER, { seals: ALL_SEALS, stat, at: AT, visit: "visit" });
    assert.equal(result.error, null, `level ${entry.level} files`);
    workshop = result.workshop;
  }
  return workshop;
}

test("the track has two levels with choices: the Specialty, then Cross-Training, whose first choice is more max HP", () => {
  assert.equal(CHOICE_LEVELS.length, 2);
  assert.ok(CROSS.level > SPECIALTY.level);
  assert.equal(CROSS.choices[0].effect.kind, "maxHp", "a player who never picks plays more max HP");
  for (const pick of SPECIALTY.choices) {
    const { limit, rounds, ...edge } = choice(CROSS, pick.stat)?.effect ?? {};
    const { limit: specialtyLimit, rounds: specialtyRounds, ...specialtyEdge } = pick.effect;
    assert.deepEqual(edge, specialtyEdge, `${pick.stat} Cross-Training is the Specialty's own opening edge`);
    assert.ok((limit?.count ?? rounds) >= (specialtyLimit?.count ?? specialtyRounds), "at least as long (Attack and Defense two turns, Speed the first round: GS-33)");
  }
});

test("a fighter at Cross-Training who never picked plays more max HP", () => {
  const workshop = filedTo(CROSS.level, "Attack");
  assert.equal(crossTrainingOf(workshop, FIGHTER), CROSS.choices[0].stat);
  assert.deepEqual(trackPerks(CROSS.level, "Attack").at(-1), CROSS.choices[0].effect);
  assert.equal(filedLabel(workshop, FIGHTER, CROSS), `${CROSS.label}: ${CROSS.choices[0].label}`);
  const record = cleanWorkshop({ spends: workshop.spends, specialties: workshop.specialties });
  assert.equal(crossTrainingOf(record, FIGHTER), CROSS.choices[0].stat, "a save from before Cross-Training reads the same");
});

test("Cross-Training never offers or plays the stat the Specialty plays", () => {
  const before = filedTo(CROSS.level - 1, "Defense");
  assert.ok(!openChoices(before, FIGHTER, CROSS).some((entry) => entry.stat === "Defense"));
  const refused = fileTrackLevel(before, stampWallet(before, null), FIGHTER, { seals: ALL_SEALS, stat: "Defense", at: AT, visit: "visit" });
  assert.equal(refused.error, "That pick is not on offer.");
  const workshop = filedTo(CROSS.level, "Defense", "Speed");
  assert.equal(chooseSpecialty(workshop, FIGHTER, "Defense", CROSS.id).error, "That pick is not on offer.");
  assert.deepEqual(trackPerks(CROSS.level, "Attack", "Attack").at(-1), CROSS.choices[0].effect, "a matching pick plays more max HP instead");
});

test("Cross-Training is kept in its own record, changes for free, and plays a second opening edge", () => {
  const workshop = filedTo(CROSS.level, "Attack", "Defense");
  assert.deepEqual([specialtyOf(workshop, FIGHTER), crossTrainingOf(workshop, FIGHTER)], ["Attack", "Defense"]);
  assert.deepEqual(paidUpgrades(workshop, null).tracks[FIGHTER], { level: CROSS.level, specialty: "Attack", crossTraining: "Defense" });
  const perks = trackPerks(CROSS.level, "Attack", "Defense");
  assert.ok(perks.includes(choice(SPECIALTY, "Attack").effect) && perks.includes(choice(CROSS, "Defense").effect));
  const changed = chooseSpecialty(workshop, FIGHTER, "Speed", CROSS.id);
  assert.equal(changed.error, null);
  assert.deepEqual([specialtyOf(changed.workshop, FIGHTER), crossTrainingOf(changed.workshop, FIGHTER)], ["Attack", "Speed"], "the Specialty stays");
  assert.match(chooseSpecialty(filedTo(CROSS.level - 1, "Attack"), FIGHTER, "Speed", CROSS.id).error, /File this fighter's Cross-Training first/);
});

test("moving the Specialty onto the Cross-Training stat makes Cross-Training play more max HP", () => {
  const workshop = chooseSpecialty(filedTo(CROSS.level, "Attack", "Defense"), FIGHTER, "Defense").workshop;
  assert.deepEqual([specialtyOf(workshop, FIGHTER), crossTrainingOf(workshop, FIGHTER)], ["Defense", CROSS.choices[0].stat]);
});

test("returning the Cross-Training level drops its pick and keeps the Specialty", () => {
  const back = returnSpend(filedTo(CROSS.level, "Attack", "Speed"), "track", FIGHTER, "visit").workshop;
  assert.equal(trackLevel(back, FIGHTER), CROSS.level - 1);
  assert.deepEqual([back.crossTraining[FIGHTER], back.specialties[FIGHTER]], [undefined, "Attack"]);
});

test("a Cross-Training pick stands only while its own level is paid", () => {
  const paidTo = (level) => trackLevels().filter((entry) => entry.level <= level).map((entry) => ({ kind: "track", target: FIGHTER, option: entry.id, at: AT }));
  assert.deepEqual(cleanWorkshop({ crossTraining: { [FIGHTER]: "Speed" } }).crossTraining, {});
  assert.deepEqual(cleanWorkshop({ crossTraining: { [FIGHTER]: "Speed" }, spends: paidTo(CROSS.level - 1) }).crossTraining, {}, "a paid track below its level holds no pick (a merge removed a returned level)");
  assert.equal(cleanWorkshop({ crossTraining: { [FIGHTER]: "Speed" }, spends: paidTo(CROSS.level) }).crossTraining[FIGHTER], "Speed");
});

test("at the table a Specialty and a different Cross-Training both play their opening edge", () => {
  const effects = [choice(SPECIALTY, "Attack").effect, choice(CROSS, "Defense").effect];
  const game = new SecondPrintingGame(data, { seed: 7, characters: [FIGHTERS[0], FIGHTERS[1]], table: { seatUpgrades: [{ seat: 0, track: [{ character: FIGHTER, effects }], refinements: [] }] } });
  const player = game.players[0];
  game.activePlayer = 1; game.startTurn(game.players[1]);
  assert.ok(player.statuses.some((status) => status.sourceId === "perk" && status.action === "modifyGuard"), "the Defense edge, on the opponent's first turn");
  game.activePlayer = 0; game.startTurn(player);
  assert.equal(player.nextAttackPower, 1, "and the Attack edge, on their own");
});

test("the engine refuses two picks of one stat, as the rules say (distinctChoiceStats), even from a table built by hand", () => {
  assert.equal(data.upgrades.fighterTrack.distinctChoiceStats, true);
  const table = (effects) => ({ seatUpgrades: [{ seat: 0, track: [{ character: FIGHTER, effects }], refinements: [] }] });
  const build = (effects) => new SecondPrintingGame(data, { seed: 7, characters: [FIGHTERS[0], FIGHTERS[1]], table: table(effects) });
  for (const stat of ["Attack", "Defense", "Speed"]) {
    assert.throws(() => build([choice(SPECIALTY, stat).effect, choice(CROSS, stat).effect]), /second pick of one stat/, `${stat} twice`);
  }
  assert.doesNotThrow(() => build([choice(SPECIALTY, "Attack").effect, choice(CROSS, "Speed").effect]), "two stats");
  assert.doesNotThrow(() => build(trackPerks(trackLevels().at(-1).level, "Defense", "Attack")), "the whole track as the app deals it");
});
