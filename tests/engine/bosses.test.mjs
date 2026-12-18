// Boss fights on the Second Printing engine (docs/second-printing-bosses-plan.md, step 1): the shared Boss seat with
// Stage cards, Boss Guard, Techniques and the Profile read from Second Printing programs. Real engine, real Second
// Printing player cards and Stage cards; the Profiles and most of the Arsenal are a test fixture
// (tests/fixtures/second-printing-boss-fixture.mjs), not a shipped Boss.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData as createRewrittenData, CANONICAL_STARTERS } from "../../engine/game.mjs";
// These cards' tests are built on the canonical starter deck (a Power 2 Jab with no effect, plain starter Defenses) as
// scaffolding: they keep it, so only the card under test acts. The rewritten starters have their own tests.
const createSecondPrintingData = (base, pack) => createRewrittenData(base, pack, { starters: CANONICAL_STARTERS });
import { bossReadiness, SecondPrintingBossGame } from "../../engine/bosses/boss-game.mjs";
import { stageFits } from "../../engine/bosses/boss-seat.mjs";
import { inspectCardProgram } from "../../engine/effects/effect-program.mjs";
import { validateEncounter } from "../../engine/bosses/boss-encounter.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";
import { replayMatches, replayPolicy } from "../../engine/replay.mjs";
import { withFixtureBoss } from "../fixtures/second-printing-boss-fixture.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const pack = { cards: read("cards.json").cards, programs: read("effects.json").programs, statuses: read("statuses.json"), learnedCombos: read("learned-combos.json") };
const story = JSON.parse(readFileSync(new URL("../../content/story/story-mode.json", import.meta.url), "utf8"));
const base = await loadGameData();
const ladderOf = (definition) => definition.modes.find((mode) => mode.id === "dojo-drama").boss;
const LADDER = ladderOf(base.definition);
const ARSENAL = new Set(LADDER.arsenal.subtypes);

const real = createSecondPrintingData(base, pack);
/** The shared Arsenal's dealt cards: a later Boss rules revision's signature cards (`bossRevision`) are never shared. */
const running = real.cards.filter((card) => ARSENAL.has(card.subtype) && !card.bossRevision).length;
/** The one real Boss Attack the fixture keeps: "a Defense card played against this strike gets -1 Guard". */
const FAN = real.cards.find((card) => card.subtype === "Boss Attack" && pack.programs[card.catalogId].some((op) => op.trigger === "onDefenseDeclared")).catalogId;
const fixture = withFixtureBoss(pack, { size: LADDER.arsenal.size, keep: [FAN] });
const data = createSecondPrintingData(base, fixture.pack);

const newGame = (config = {}) => new SecondPrintingBossGame(data, { seed: 3, mode: "dojo-drama", ...config });
/** A table with no scene in play, so a Location's answer never changes the numbers a test reads. */
function withoutScenes(game) { game.locationDeck = []; game.locationDiscard = []; game.currentLocation = null; return game; }
const play = (config) => newGame(config).run({ policy: baselinePolicy, maxSteps: 100000 });
const instance = (game, catalogId) => game.cardInstance(data.byId.get(catalogId));
/** A player Attack from the starter deck, in the player's hand. */
function starterAttack(game, player) {
  const card = game.cardInstance(data.cards.find((entry) => entry.subtype === "Starter" && Number(entry.stats?.["Attack Power"]) > 0));
  player.hand.push(card);
  return card;
}

test("the three Stage cards and the Boss host's procedures run; a Stage card in another shape does not", () => {
  const coverage = read("coverage.json").cards;
  for (const stage of LADDER.stages) assert.equal(coverage.find((card) => card.catalogId === stage.stageCard).status, "runs", stage.title);
  const stageCard = pack.cards.find((card) => card.catalogId === LADDER.stages[0].stageCard);
  const altered = structuredClone(pack.programs[stageCard.catalogId]);
  altered[0].options.targetPolicy.coopFirst = "highestCurrentHP";
  assert.deepEqual(inspectCardProgram(stageCard, altered), ["procedure retainedCoreBossStage"]);
  for (const id of [...fixture.defenses, ...fixture.techniques, ...fixture.profiles]) assert.ok(data.byId.has(id), `${id} is dealt`);
});

test("a Boss piece with an operation the host never reaches is not dealt, and says why", () => {
  const programs = structuredClone(fixture.pack.programs);
  const [defense] = fixture.defenses; const [technique] = fixture.techniques; const [profile] = fixture.profiles;
  programs[defense].push({ trigger: "onHide", action: "heal", target: "self", amount: 1 });
  programs[technique].push({ trigger: "onHit", action: "heal", target: "self", amount: 1 });
  programs[profile].push({ trigger: "onHide", action: "heal", target: "self", amount: 1 });
  const dealt = createSecondPrintingData(base, { ...fixture.pack, programs });
  const why = (id) => dealt.secondPrinting.support.find((entry) => entry.catalogId === id).reasons;
  assert.deepEqual(why(defense), ["Boss Defense onHide: the Boss host does not run it yet"]);
  assert.deepEqual(why(technique), ["Boss Technique onHit: the Boss host does not run it yet"]);
  assert.deepEqual(why(profile), ["Boss Profile onHide: the Boss host does not run it yet"]);
  for (const id of [defense, technique, profile]) assert.ok(!dealt.byId.has(id), id);
});

test("readiness: the real Second Printing reports what a Boss fight still lacks (nothing, now the whole Arsenal runs); so does the fixture", () => {
  const reasons = bossReadiness(real);
  assert.deepEqual(reasons, [], "every Stage card, a Profile for every stage and the whole Arsenal run");
  const profiles = real.cards.filter((card) => card.subtype === "Boss Profile");
  for (const stage of LADDER.stages) assert.equal(reasons.includes(`${stage.title}: no Boss Profile that runs fits this stage`), !profiles.some((card) => stageFits(card, stage)), stage.title);
  assert.equal(reasons.some((reason) => reason.startsWith(`Boss Arsenal cards that run: ${running},`)), running !== LADDER.arsenal.size);
  assert.ok(!reasons.some((reason) => reason.includes("Stage card")), "every Stage card runs");
  assert.deepEqual(bossReadiness(data), []);
  assert.deepEqual(bossReadiness(data, ["rival"]), []);
});

test("Boss pieces are dealt to the Boss pools, never to the Market, and keep the values the host reads", () => {
  const game = newGame();
  assert.ok(!game.market.some((card) => card.cardType === "Boss"));
  assert.ok(game.boss.arsenal.every((card) => card.deck === "Boss Arsenal Deck"));
  const profile = data.byId.get(fixture.profiles[0]);
  assert.equal(profile.deck, "Boss Profile Deck");
  assert.deepEqual(profile.stats, { ATK: "3", DEF: "2", Speed: "2" });
  assert.equal(data.byId.get(fixture.defenses[0]).stats["Reduce damage"], "2");
  assert.equal(data.byId.get(LADDER.stages[0].stageCard).deck, "Boss Materials");
});

test("solo and co-op ladders play to a finish from fixed seeds, the same on every run, with invariants clean after every action", () => {
  const checked = { ...baselinePolicy, chooseAction(game, legal) { assert.deepEqual(game.checkInvariants(), []); return baselinePolicy.chooseAction(game, legal); } };
  for (const players of [1, 2]) for (const seed of [1, 2]) {
    const run = () => newGame({ seed, players }).run({ policy: checked, maxSteps: 100000 });
    const result = run();
    assert.notEqual(result.winner, null, `${players} player(s), seed ${seed} finishes`);
    assert.deepEqual(result.invariantFailures ?? [], []);
    assert.ok(result.events.some((event) => event.type === "boss-stage"));
    const again = run();
    assert.equal(again.winner, result.winner);
    assert.equal(again.rounds, result.rounds);
    assert.equal(JSON.stringify(again.events), JSON.stringify(result.events));
  }
});

test("setup + decisions replays move for move", () => {
  for (const players of [1, 2]) {
    const original = play({ seed: 4, players });
    const replayed = newGame({ seed: 4, players }).run({ policy: replayPolicy(original.decisions), maxSteps: 100000 });
    assert.ok(replayMatches(original, replayed), `${players} player(s)`);
  }
});

// ---- Stage hook ----
/** Data whose Stage cards print `stats` (per stage id), with a ladder that states only order, Stage Fit and Stage card. */
function dataWithStageCards(stats, { keepLadderNumbers = false } = {}) {
  const programs = structuredClone(fixture.pack.programs);
  for (const stage of LADDER.stages) Object.assign(programs[stage.stageCard][0].options.stageStats, stats[stage.id] ?? {});
  const definition = structuredClone(base.definition);
  if (!keepLadderNumbers) ladderOf(definition).stages = LADDER.stages.map(({ id, title, stageCard, stageFit }) => ({ id, title, stageCard, stageFit }));
  return createSecondPrintingData({ ...base, definition }, { ...fixture.pack, programs });
}

test("stage numbers come from the Stage card: HP, Attack bonus, co-op Attacks and the Final Boss's Enrage", () => {
  const game = newGame();
  LADDER.stages.forEach((stage, index) => {
    game.loadStage(index);
    assert.equal(game.boss.maxHp, stage.hp, `${stage.title} prints the ladder's HP`);
    assert.equal(game.boss.atk, Number(game.bossProfiles[index].stats.ATK) + stage.attackBonus);
  });
  const changed = dataWithStageCards({ rival: { hp: 33, coopHp: 50, attackBonus: 2, coopAttacksPerRound: 3 }, "final-boss": { enrageThreshold: 40, enragedAttacksPerTurn: 3 } });
  const solo = new SecondPrintingBossGame(changed, { seed: 3, mode: "dojo-drama" });
  assert.equal(solo.boss.maxHp, 33);
  assert.equal(solo.boss.atk, Number(solo.bossProfiles[0].stats.ATK) + 2);
  const coop = new SecondPrintingBossGame(changed, { seed: 3, mode: "dojo-drama", players: 2 });
  assert.equal(coop.boss.maxHp, 50);
  assert.equal(coop.bossAttacksAllowed(), 3);
  solo.loadStage(2); solo.boss.hp = 41;
  assert.equal(solo.bossAttacksAllowed(), 1);
  solo.boss.hp = 40;
  assert.equal(solo.bossAttacksAllowed(), 3, "Enraged at the Stage card's threshold, with its Attacks");
  const ko = play({ seed: 1 });
  assert.notEqual(ko.winner, null);
});

test("a Stage card that disagrees with the ladder's numbers stops the game before it starts", () => {
  const changed = dataWithStageCards({ "mini-boss": { hp: 44 } }, { keepLadderNumbers: true });
  assert.throws(() => new SecondPrintingBossGame(changed, { seed: 3, mode: "dojo-drama" }), /Mini-Boss: the ladder says hp 45, its Stage card .* prints 44/);
});

test("stage victory pays the Stage card's KO XP and heals by its victory heal", () => {
  const changed = dataWithStageCards({});
  const programs = changed.secondPrinting.programs;
  const rivalCard = programs.get(LADDER.stages[0].stageCard)[0].options;
  const game = withoutScenes(new SecondPrintingBossGame(changed, { seed: 6, mode: "dojo-drama" }));
  const [player] = game.humans();
  player.hp = 5; const xp = player.xp;
  game.activePlayer = player.id; game.phase = "Yell";
  game.boss.hp = 0; game.boss.lastDamagedBy = player.id;
  game.checkWinner();
  assert.equal(player.xp, xp + rivalCard.koXpAward);
  assert.equal(player.hp, 5 + rivalCard.activeFighterVictoryHeal);
  assert.equal(game.pendingStage, 1);
});

// ---- Encounters ----
const finale = story.finale.boss.encounter;

test("the story finale's encounter runs on the Second Printing: phases at their thresholds, never back, telegraphs that come", () => {
  assert.deepEqual(validateEncounter(finale, data.byId), []);
  const game = newGame({ seed: 8, encounters: [finale, finale, finale] });
  assert.equal(game.encounterState.phase, 0);
  const intent = game.events.findLast((event) => event.type === "boss-intent");
  assert.ok(intent?.card, "the first Attack is telegraphed");
  game.boss.hp = Math.floor(game.boss.maxHp * 0.6);
  game.checkEncounterPhase();
  assert.equal(game.encounterState.phase, 1);
  game.boss.hp = game.boss.maxHp;
  game.checkEncounterPhase();
  assert.equal(game.encounterState.phase, 1, "healing does not go back a phase");
  const result = newGame({ seed: 8, encounters: [finale, finale, finale] }).run({ policy: baselinePolicy, maxSteps: 100000 });
  assert.notEqual(result.winner, null);
  const bossAttacks = result.events.filter((event) => event.type === "attack" && event.attacker === game.boss.id);
  const told = result.events.find((event) => event.type === "boss-intent");
  assert.equal(bossAttacks[0].card, told.card, "the telegraphed Attack is the one that comes");
});

test("countering a telegraphed Attack damages or exposes the Boss", () => {
  const encounter = structuredClone(finale);
  encounter.phases[0].intents[0].counter = { selfDamage: 2, exposeDefense: 1 };
  const game = newGame({ seed: 9, encounters: [encounter, encounter, encounter] });
  const telegraphed = game.encounterState.telegraphed;
  game.encounterState.active = telegraphed; game.encounterState.telegraphed = null;
  const hp = game.boss.hp;
  game.onBossAttackBlocked(game.humans()[0], { damage: 0 }, telegraphed.card);
  assert.equal(game.boss.hp, hp - 2);
  assert.ok(game.boss.statuses.some((status) => status.action === "modifyDefense" && status.amount === -1));
  assert.equal(game.events.findLast((event) => event.type === "boss-countered").selfDamage, 2);
});

test("an encounter naming a Boss card that is not dealt in this data is refused", () => {
  // A real Boss Attack the fixture leaves out is not dealt here, as a card that does not run would not be.
  const blocked = pack.cards.find((card) => card.subtype === "Boss Attack" && !data.byId.has(card.catalogId)).catalogId;
  const encounter = { ...structuredClone(finale), arsenal: { universal: [blocked] } };
  assert.ok(validateEncounter(encounter, data.byId).some((error) => error.includes(blocked)));
  assert.throws(() => newGame({ encounters: [encounter] }), /Boss encounter/);
});

// ---- Boss Guard ----
const guardIn = (zone, reduction) => fixture.defenses.find((id) => data.byId.get(id).zone === zone && data.byId.get(id).stats["Reduce damage"] === String(reduction));

test("Boss Guard reduces a matching Attack after the comparison and before Barrier, then is discarded", () => {
  const game = withoutScenes(newGame({ seed: 10 }));
  const boss = game.boss; const [player] = game.humans();
  const guard = instance(game, guardIn("Mid", 3));
  boss.guardCard = guard;
  game.giveStatus(boss, "Barrier", 2);
  const attack = starterAttack(game, player);
  player.nextAttackPower = 12;
  const hp = boss.hp;
  const result = game.resolveAttack(player, boss, attack, { zone: "Mid" });
  const raw = result.attack - result.block;
  assert.ok(raw > 5, "the strike is big enough to pass the Guard and the Barrier");
  assert.equal(game.events.findLast((event) => event.type === "damage-reduced").amount, 3);
  assert.equal(game.statusStacks(boss, "Barrier"), 0, "Barrier absorbs what the Guard left");
  assert.equal(hp - boss.hp, raw - 3 - 2);
  assert.equal(boss.guardCard, null);
  assert.ok(boss.discard.includes(guard));
});

test("an Attack in another zone leaves Boss Guard in place, untouched", () => {
  const game = withoutScenes(newGame({ seed: 11 }));
  const boss = game.boss; const [player] = game.humans();
  const guard = instance(game, guardIn("High", 2));
  boss.guardCard = guard;
  game.resolveAttack(player, boss, starterAttack(game, player), { zone: "Low" });
  assert.equal(boss.guardCard, guard);
  assert.ok(!game.events.some((event) => event.type === "damage-reduced"));
});

test("one Attack's strikes share its Boss Guard budget", () => {
  const game = withoutScenes(newGame({ seed: 12 }));
  const boss = game.boss; const [player] = game.humans();
  boss.guardCard = instance(game, guardIn("Low", 3));
  const attack = starterAttack(game, player);
  assert.equal(game.armBossGuard(attack, "Low"), boss.guardCard);
  assert.equal(game.trainingDamage(player, boss, attack, 2), 0, "the first strike spends 2 of 3");
  assert.equal(game.trainingDamage(player, boss, attack, 2), 1, "the next strike of that Attack has 1 left");
  assert.equal(game.trainingDamage(player, boss, starterAttack(game, player), 2), 2, "another Attack is not reduced");
});

test("a revealed Boss Defense replaces the old Guard, and the Profile hears the placement", () => {
  const game = withoutScenes(newGame({ seed: 13 }));
  const boss = game.boss;
  const heard = [];
  const hears = game.sourceHears.bind(game);
  game.sourceHears = (source, trigger, ctx) => { heard.push(ctx.bossEvent); return hears(source, trigger, ctx); };
  const [first, second] = [guardIn("High", 2), guardIn("Mid", 2)].map((id) => instance(game, id));
  const attack = instance(game, fixture.attacks[0]);
  boss.guardCard = first; boss.deck = [attack, second];
  assert.equal(game.revealUntilAttack(game.humans()[0]), attack);
  assert.equal(boss.guardCard, second);
  assert.ok(boss.discard.includes(first));
  assert.ok(heard.includes("bossGuardPlaced"));
});

// ---- Techniques, Boss Attacks and the Profile ----
test("a revealed Technique runs its program with the Boss as actor and the planned target as opponent, then is discarded", () => {
  const game = withoutScenes(newGame({ seed: 14 }));
  const boss = game.boss; const [player] = game.humans();
  const [heal, cut] = fixture.techniques.map((id) => instance(game, id));
  const attack = instance(game, fixture.attacks[0]);
  boss.hp = boss.maxHp - 5;
  boss.deck = [attack, cut, heal];
  assert.equal(game.revealUntilAttack(player), attack);
  assert.equal(boss.hp, boss.maxHp - 3, "the Boss heals itself");
  assert.equal(game.statusStacks(player, "Paper Cut"), 1, "the target gets the status");
  assert.ok(boss.discard.includes(heal) && boss.discard.includes(cut));
  assert.equal(game.events.filter((event) => event.type === "boss-technique").length, 2);
});

test("a Boss Attack goes through the Second Printing strike pipeline and runs its own program", () => {
  const fan = real.byId.get(FAN);
  const guarded = data.cards.find((card) => card.subtype === "Starter" && Number(card.stats?.Guard) > 0 && !data.secondPrinting.programs.get(card.catalogId));
  const strike = (catalogId, { defend = false } = {}) => {
    const game = withoutScenes(newGame({ seed: 15, bossProfiles: [fixture.profiles[1]] }));
    const [player] = game.humans();
    const attack = instance(game, catalogId); game.boss.hand.push(attack);
    const defenseCard = defend ? instance(game, guarded.catalogId) : undefined;
    if (defenseCard) player.hand.push(defenseCard);
    return game.resolveAttack(game.boss, player, attack, { zone: "High", defenseCard });
  };
  const plain = fixture.attacks.find((id) => data.byId.get(id).stats["Attack Power"] === fan.stats["Attack Power"]);
  // The running Boss Attack prints "If a Defense card is played against this strike, it gets -1 Guard (floor 0);
  // otherwise this strike gets -1 Power".
  assert.equal(strike(fan.catalogId).attack, strike(plain).attack - 1);
  assert.equal(strike(fan.catalogId, { defend: true }).attack, strike(plain, { defend: true }).attack, "a played Defense keeps the Power");
  assert.equal(strike(fan.catalogId, { defend: true }).block, strike(plain, { defend: true }).block - 1, "and its Guard drops by 1");
});

test("the Profile's Boss Rule joins the Boss's own strikes and hears the table's strikes", () => {
  const [foreman, auditor] = fixture.profiles;
  const strike = (profile) => {
    const game = withoutScenes(newGame({ seed: 16, bossProfiles: [profile] }));
    const attack = instance(game, fixture.attacks[0]); game.boss.hand.push(attack);
    return game.resolveAttack(game.boss, game.humans()[0], attack, { zone: "High" }).attack - game.boss.atk;
  };
  assert.equal(strike(foreman), strike(auditor) + 1, "a passive +1 Power on the Boss's Attacks (beyond its ATK)");
  const game = withoutScenes(newGame({ seed: 16, bossProfiles: [auditor] }));
  const [player] = game.humans();
  game.boss.hp -= 4; game.boss.def = 20;
  const hp = game.boss.hp;
  const result = game.resolveAttack(player, game.boss, starterAttack(game, player), { zone: "Mid" });
  assert.equal(result.damage, 0, "the Boss's DEF stops the Attack");
  assert.equal(game.boss.hp, hp + 1, "onBlock: the Profile heals the Boss after a strike deals no HP");
});

// ---- Seat plumbing ----
test("statuses can land on the Boss; the Boss gains no Momentum, no Combo draft, no Breakthrough and no XP", () => {
  const game = newGame({ seed: 17 });
  const boss = game.boss;
  for (const [status, amount] of [["Ink Blot", 1], ["Crumpled", 1], ["Rush Order", 1], ["Barrier", 1]]) assert.ok(game.giveStatus(boss, status, amount), status);
  assert.equal(game.gainMomentum(boss, 3, "test"), 0);
  const result = game.run({ policy: baselinePolicy, maxSteps: 100000 });
  assert.notEqual(result.winner, null);
  assert.deepEqual(result.invariantFailures ?? [], []);
  assert.equal(boss.xp, 0);
  assert.equal(boss.hand.length, 0, "the Boss never draws");
  for (const type of ["momentum", "combo-draft", "combo-breakthrough", "combo-learned"]) assert.ok(!result.events.some((event) => event.type === type && event.player === boss.id), type);
  assert.ok(result.events.some((event) => event.type === "status" && event.player === boss.id), "the Boss's statuses are reported");
});

test("statuses on the Boss follow decision 241: its Boss Turn ends like a Hide, Paper Cut costs HP per Boss Attack, Stapled costs a mismatched Attack 1 Power", () => {
  const strike = (game, zone) => {
    const attack = instance(game, fixture.attacks[0]);
    game.boss.hand.push(attack);
    return game.resolveAttack(game.boss, game.humans()[0], attack, { zone });
  };
  // A Barrier given between Boss Turns lasts through the Boss's next Boss Turn and expires at its end.
  const timed = withoutScenes(newGame({ seed: 18 }));
  timed.giveStatus(timed.boss, "Barrier", 2);
  timed.bossTurn = { attacks: 0, firstTargetId: null }; timed.beginBossTurn();
  assert.equal(timed.statusStacks(timed.boss, "Barrier"), 2, "it lasts through that Boss Turn");
  timed.endBossTurn();
  assert.equal(timed.statusStacks(timed.boss, "Barrier"), 0, "and expires at its end");
  // Paper Cut: each Boss Attack declared costs the Boss HP.
  const cut = withoutScenes(newGame({ seed: 18 }));
  cut.giveStatus(cut.boss, "Paper Cut", 2);
  strike(cut, "High");
  const lost = cut.events.filter((event) => event.type === "direct-hp-loss" && event.player === cut.boss.id && event.source === "Paper Cut");
  assert.deepEqual(lost.map((event) => event.amount), [2], "1 HP per stack, once for the Attack");
  assert.equal(cut.statusStacks(cut.boss, "Paper Cut"), 1, "and it fades by 1");
  // Stapled: the next Boss Attack takes the staple; -1 Power unless it is declared in the recorded zone.
  const power = (zone, stapled) => {
    const game = withoutScenes(newGame({ seed: 18 }));
    if (stapled) game.giveStatus(game.boss, "Stapled", 1, { zone: "Low" });
    const attack = instance(game, fixture.attacks[0]);
    game.boss.hand.push(attack);
    game.beginAttack(game.boss.id, attack, { targetId: game.humans()[0].id, zone });
    while (game.pendingChoice && game.pendingChoice.playerId !== game.boss.id) game.resolveChoice(game.defaultChoice());
    const struck = game.events.findLast((event) => event.type === "attack");
    return { attack: struck?.attack, stapled: game.statusStacks(game.boss, "Stapled"), asked: game.events.some((event) => event.type === "choice" && event.kind === "sp-stapled") };
  };
  const plain = power("High", false);
  assert.deepEqual(power("High", true), { attack: plain.attack - 1, stapled: 0, asked: false }, "another zone: -1, staple spent, no question");
  assert.deepEqual(power("Low", true), { ...power("Low", false), stapled: 0 }, "the recorded zone: no penalty, staple spent");
});

// ---- A different Boss is a data change ----
/**
 * A Boss the code has never seen, described only by data: a two-stage ladder with its own stage ids, titles and Stage
 * Fit words, its own Stage cards (copies of the printed Stage card program with other numbers), a smaller shared
 * Arsenal and Profiles that fit only the new stages.
 */
function otherBossData() {
  const size = 20;
  const other = withFixtureBoss(pack, { size, keep: [FAN] });
  const template = pack.cards.find((card) => card.catalogId === LADDER.stages[0].stageCard);
  const stageCard = (catalogId, name, stageStats) => {
    const program = structuredClone(pack.programs[template.catalogId]);
    Object.assign(program[0].options.stageStats, stageStats);
    return { card: { ...structuredClone(template), catalogId, id: catalogId.toLowerCase(), name }, program };
  };
  const stages = [
    stageCard("FIX-BST-1", "Intern Review", { hp: 18, coopHp: 26, attackBonus: 1, attacksPerTurn: 1, coopAttacksPerRound: 1, enrageThreshold: null, enragedAttacksPerTurn: null }),
    stageCard("FIX-BST-2", "Manager Review", { hp: 27, coopHp: 39, attackBonus: 3, attacksPerTurn: 1, coopAttacksPerRound: 2, enrageThreshold: 9, enragedAttacksPerTurn: 2 }),
  ];
  const cards = other.pack.cards.map((card) => other.profiles.includes(card.catalogId) ? { ...card, rulesText: "Stage Fit: Intern or Manager. A fixture Boss Rule." } : card);
  const programs = { ...other.pack.programs };
  for (const { card, program } of stages) { cards.push(card); programs[card.catalogId] = program; }
  const definition = structuredClone(base.definition);
  const ladder = ladderOf(definition);
  ladder.stages = [{ id: "intern", title: "Intern", stageCard: "FIX-BST-1", stageFit: "Intern" }, { id: "manager", title: "Manager", stageCard: "FIX-BST-2", stageFit: "Manager" }];
  ladder.arsenal.size = size;
  return createSecondPrintingData({ ...base, definition }, { ...other.pack, cards, programs });
}

test("a different Boss described only by data (its own ladder, Stage cards, Arsenal size and Profiles) plays with no code change", () => {
  const other = otherBossData();
  assert.deepEqual(bossReadiness(other), []);
  const start = (config = {}) => new SecondPrintingBossGame(other, { seed: 21, mode: "dojo-drama", ...config });
  const solo = start();
  assert.deepEqual(solo.stages.map((stage) => stage.id), ["intern", "manager"]);
  assert.equal(solo.boss.arsenal.length, 20);
  assert.equal(solo.boss.maxHp, 18);
  assert.equal(solo.boss.atk, Number(solo.bossProfiles[0].stats.ATK) + 1);
  solo.loadStage(1); solo.boss.hp = 10;
  assert.equal(solo.bossAttacksAllowed(), 1);
  solo.boss.hp = 9;
  assert.equal(solo.bossAttacksAllowed(), 2, "Enraged at the new Stage card's threshold");
  assert.equal(start({ players: 2 }).boss.maxHp, 26);
  assert.deepEqual(start({ stagePlan: ["manager"] }).stages.map((stage) => stage.id), ["manager"]);
  for (const players of [1, 2]) {
    const run = () => start({ players }).run({ policy: baselinePolicy, maxSteps: 100000 });
    const result = run();
    assert.notEqual(result.winner, null, `${players} player(s) finishes`);
    assert.deepEqual(result.invariantFailures ?? [], []);
    assert.ok(result.events.filter((event) => event.type === "boss-stage").every((event) => ["intern", "manager"].includes(event.stage)));
    assert.equal(JSON.stringify(run().events), JSON.stringify(result.events), "the same on every run");
  }
  // A ladder stage no Profile fits is refused by Stage Fit alone, whatever the stage is called.
  const unfitted = otherBossData(); ladderOf(unfitted.definition).stages[1].stageFit = "Director";
  assert.ok(bossReadiness(unfitted).includes("Manager: no Boss Profile that runs fits this stage"));
});
