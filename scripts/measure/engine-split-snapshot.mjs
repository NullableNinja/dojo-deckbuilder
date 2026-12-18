// The engine-split snapshot (docs/engine-split-plan.md): one digest of everything the rules runtime does, so a PR that
// moves code out of engine/game-base.mjs or engine/game.mjs can prove it changed nothing. Run it on main and on the
// branch, from either checkout, and compare the two outputs byte for byte:
//
//   node scripts/measure/engine-split-snapshot.mjs --root <checkout> --out <file.json> [--quick]
//
// Sections (each a map of case -> digest):
//   surface      every own property of Game, SecondPrintingGame and SecondPrintingBossGame's prototypes: name,
//                descriptor flags and arity, and the exports of the two engine modules
//   cards        which Second Printing cards run and why not, and a trial of each (engine/card-trials.mjs) with
//                every trial match's events hashed, not just its verdict
//   matches      seeded games under seven bot policies (classic, and Second Printing in all four formats): the
//                state and invariants after every decision, chained, plus the winner, round and events
//   combos       a seeded game with each Learned Combo slotted, every event hashed
//   tables       the house rules and table options, one table at a time
//   bosses       Boss Blitz, solo and co-op
//   fingerprint  the engine's own regression fingerprint (engine/fingerprint.mjs)
// --quick plays a few cases of each, for the test that keeps this script working; a real comparison is the full run.
// --only <section> runs one section (to look into a difference the full run found).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const option = (name) => { const at = process.argv.indexOf(name); return at >= 0 ? process.argv[at + 1] : null; };
const root = resolve(option("--root") ?? ".");
const out = option("--out");
const quick = process.argv.includes("--quick");
const only = option("--only");
const engine = (path) => import(pathToFileURL(resolve(root, path)).href);
const readContent = (path) => JSON.parse(readFileSync(resolve(root, path), "utf8"));
const digest = (value) => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex").slice(0, 16);
/** A case's digest, or its error: an engine that throws where it used to play must show up as a difference. */
const settle = (play) => { try { return digest(play()); } catch (error) { return `ERROR ${String(error?.message ?? error).slice(0, 120)}`; } };
const first = (list, count) => quick ? list.slice(0, count) : list;

const gameBase = await engine("engine/game-base.mjs");
const { Game } = gameBase;
const gameModule = await engine("engine/game.mjs");
const { createSecondPrintingData, SecondPrintingGame } = gameModule;
const { SecondPrintingBossGame } = await engine("engine/bosses/boss-game.mjs");
const { createSecondPrintingModeGame } = await engine("engine/game-factory.mjs");
const { loadGameData } = await engine("engine/rules-loader.mjs");
const { difficultyPolicy, coachedPolicy } = await engine("engine/bots/difficulty.mjs");
const { baselinePolicy } = await engine("engine/bots/policies.mjs");
const { trialCard, TRIAL_SEEDS } = await engine("engine/card-trials.mjs");
const { plainProgram } = await engine("engine/effects/effect-compositions.mjs");
const { secondPrintingFingerprint } = await engine("engine/fingerprint.mjs");

const base = await loadGameData();
const runtime = readContent("content/editions/second-printing/runtime.json");
const statuses = readContent("content/editions/second-printing/statuses.json");
const data = createSecondPrintingData(base, { cards: runtime.cards, programs: runtime.programs, statuses, learnedCombos: runtime.learnedCombos });
const fighters = base.cards.filter((card) => card.cardType === "Character");
const pairFor = (seed) => [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]];

function surface() {
  const describe = (prototype) => Object.getOwnPropertyNames(prototype).sort().map((name) => {
    const { enumerable, writable, configurable, value, get, set } = Object.getOwnPropertyDescriptor(prototype, name);
    return [name, enumerable, writable, configurable, typeof value === "function" ? value.length : typeof value, Boolean(get), Boolean(set)];
  });
  return {
    Game: digest(describe(Game.prototype)),
    SecondPrintingGame: digest(describe(SecondPrintingGame.prototype)),
    SecondPrintingBossGame: digest(describe(SecondPrintingBossGame.prototype)),
    "game-base exports": digest(Object.keys(gameBase).sort()),
    "game exports": digest(Object.keys(gameModule).sort()),
  };
}

function cards() {
  const result = { support: digest(data.secondPrinting.support) };
  const support = first(data.secondPrinting.support.filter((entry) => entry.runs), 6);
  for (const entry of support) {
    const games = [];
    const createGame = (seed) => { const game = new SecondPrintingGame(data, { seed, characters: pairFor(seed) }); games.push(game); return game; };
    result[entry.catalogId] = settle(() => {
      const report = trialCard(createGame, data.byId.get(entry.catalogId), quick ? TRIAL_SEEDS.slice(0, 1) : TRIAL_SEEDS, plainProgram(data.secondPrinting.programs.get(entry.catalogId)));
      return { report, events: games.map((game) => digest(game.events)) };
    });
  }
  return result;
}

const POLICIES = [
  () => difficultyPolicy("student"), () => difficultyPolicy("certified"), () => difficultyPolicy("master"),
  () => coachedPolicy("certified", { market: "weighted", marketWeights: { attack: 3, guard: -1 }, spendFocus: "planned" }),
  () => coachedPolicy("student", { defenseStyle: "efficient", skipDefenseChance: 0.2, practice: "eager" }),
  () => coachedPolicy("master", { evaluation: { ownHp: 2, foeHp: 0.5 }, learnCombo: "never", useCombos: "always" }, { peeksAtHand: false }),
  () => coachedPolicy("certified", { defendFrom: 3, reactionFrom: 2, spendFocus: "save-for-combo", learnCombo: "leftover" }),
];

/** Each seat's policy, with the game's state and invariants folded into one running digest before every decision. */
function chained(seats) {
  const chain = { value: "" };
  const fold = (game) => { chain.value = digest(chain.value + JSON.stringify(game.getState()) + JSON.stringify(game.checkInvariants())); };
  const policy = {
    chooseAction: (game, legal) => { fold(game); return seats[game.activePlayer % seats.length].chooseAction(game, legal); },
    chooseChoice: (game, pending) => { fold(game); return seats[pending.playerId % seats.length].chooseChoice(game, pending); },
  };
  return { policy, chain };
}
const playChained = (game, seats, maxSteps = 400000) => {
  const { policy, chain } = chained(seats);
  const result = game.run({ policy, maxSteps });
  return { chain: chain.value, winner: result.winner, round: result.round, decisions: digest(result.decisions ?? []), events: digest(game.events) };
};

function matches() {
  const result = {};
  for (const seed of first([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 1)) for (let index = 0; index < first(POLICIES, 2).length; index++) {
    const seats = () => [POLICIES[index](), POLICIES[(index + seed) % POLICIES.length]()];
    result[`classic/${seed}/${index}`] = settle(() => playChained(new Game(base, { seed }), seats()));
    for (const mode of ["quick-duel", "tag-team", "standard-clash", "dojo-drama"]) {
      const clash = mode === "standard-clash";
      const players = clash ? [...seats(), POLICIES[(index + 2) % POLICIES.length](), POLICIES[(index + 3) % POLICIES.length]()] : seats();
      result[`${mode}/${seed}/${index}`] = settle(() => playChained(createSecondPrintingModeGame(data, { seed, mode, ...(clash ? { players: 3 } : {}) }), players));
    }
  }
  return result;
}

function combos() {
  const result = {};
  const learned = data.cards.filter((card) => card.designType === "Learned Combo");
  for (let index = 0; index < first(learned, 2).length; index++) {
    const seed = index + 1;
    result[learned[index].catalogId] = settle(() => {
      const game = new SecondPrintingGame(data, { seed, characters: pairFor(seed) });
      game.slotLearnedCombo(0, learned[index]);
      game.slotLearnedCombo(1, learned[(index + 1) % learned.length]);
      return playChained(game, [difficultyPolicy("master"), difficultyPolicy("certified")], 6000);
    });
  }
  return result;
}

/** A Seat-upgrade table the upgrade rules accept: seat 0 refines the first Second Printing card they offer a refinement for. */
function refinedTable() {
  const options = base.upgrades.cardRefinement.options;
  const refusals = [];
  for (const card of data.cards.filter((entry) => entry.edition === "second-printing")) {
    const option = options.find((entry) => entry.subtype === card.subtype && card.stats?.[entry.stat] !== undefined);
    if (!option) continue;
    const table = { seatUpgrades: [{ seat: 0, track: [], refinements: [{ catalogId: card.catalogId, stat: option.stat, amount: option.amount }] }] };
    try {
      new SecondPrintingGame(data, { seed: 1, characters: pairFor(1), table });
      return table;
    } catch (refusal) {
      refusals.push(refusal.message); // not a refinement the rules offer this card: try the next one
    }
  }
  throw new Error(`no card the upgrade rules offer a refinement for (${refusals.length} refused, last: ${refusals.at(-1)})`);
}

/** House rules play on the Second Printing (the edition every variant serves); the plain table options on both engines. */
function tables() {
  const houseRules = base.definition.tableOptions.find((entry) => entry.id === "houseRules").variants.map((variant) => ({ houseRules: [variant.id] }));
  const optionTables = [{ tempo: false }, { locations: false }, { balancedMarket: true }, { balancedMarket: true, balancedMarketCaps: "fixed" }, { learnedCombos: "v1" }, { learnedCombos: "off" }];
  const cases = [...houseRules.map((table) => ["second-printing", table]), ...optionTables.flatMap((table) => [["classic", table], ["second-printing", table]]), ["second-printing", refinedTable()]];
  const result = {};
  for (const [engineName, table] of first(cases, 3)) for (const seed of first([1, 2, 3], 1)) {
    const seats = [difficultyPolicy("master"), difficultyPolicy("certified")];
    const game = () => engineName === "classic" ? new Game(base, { seed, table }) : new SecondPrintingGame(data, { seed, characters: pairFor(seed), table });
    result[`${engineName} ${JSON.stringify(table)} ${seed}`] = settle(() => playChained(game(), seats));
  }
  return result;
}

function bosses() {
  const result = {};
  for (const players of [1, 2]) for (const seed of first([1, 2, 3, 4], 1)) {
    result[`${players}p/${seed}`] = settle(() => {
      const game = new SecondPrintingBossGame(data, { seed, mode: "dojo-drama", players });
      const run = game.run({ policy: baselinePolicy, maxSteps: 100000 });
      return { winner: run.winner, events: digest(run.events), invariants: run.invariantFailures ?? [] };
    });
  }
  return result;
}

const sections = { surface, cards, matches, combos, tables, bosses, fingerprint: () => ({ secondPrinting: settle(() => secondPrintingFingerprint(data, { games: quick ? 1 : 8 })) }) };
const snapshot = {};
for (const [name, build] of Object.entries(sections).filter(([name]) => !only || name === only)) {
  const started = Date.now();
  snapshot[name] = build();
  const cases = Object.values(snapshot[name]);
  console.log(`${name}: ${cases.length} cases, ${cases.filter((value) => value.startsWith("ERROR")).length} errors, ${digest(snapshot[name])} (${Math.round((Date.now() - started) / 1000)}s)`);
}
if (out) writeFileSync(out, `${JSON.stringify(snapshot, null, 1)}\n`);
console.log(`snapshot ${digest(snapshot)}${quick ? " (quick)" : ""}`);
