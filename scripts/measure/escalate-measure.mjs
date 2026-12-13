// The seeded simulation behind Escalate to HR's pay (content/packs.json earnRules.ideas "escalate"; engine/table-rules/
// stakes.mjs). Real engine bouts are played at a stakes table: the player's seat escalates by a stated habit and the
// computer answers from its seeded rollouts; every finished bout is filed through the real payroll with the rule on, and
// its minutes come from progression-measure's session assumptions. The result is Merit per hour of Quick Duel with
// Escalate, set beside plain Quick Duel, the Corporate Ladder and Story, so the rule never makes a mode out-earn them.
//
//   node scripts/measure/escalate-measure.mjs [bouts]
//
// Pure and deterministic: the same bouts give the same numbers.
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData } from "../../engine/game.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { canEscalate } from "../../engine/table-rules/stakes.mjs";
import { playOut } from "../../engine/bout/play-out.mjs";
import { SESSION, modeRate } from "./progression-measure.mjs";
import { loadEconomy, loadEconomyInputs } from "../lib/economy-inputs.mjs";

const readEdition = (file) => JSON.parse(readFileSync(new URL(`../../content/editions/second-printing/${file}`, import.meta.url), "utf8"));
const ROUND_MINUTES = (SESSION.matchMinutes - 1.5) / 6.5;
const SETUP_MINUTES = 1.5;

/**
 * How the player's seat escalates: `never` (plain Quick Duel), `ahead` (from round 3, when its HP leads by at least a
 * quarter of its own), `always` (every chance it gets: the farming habit the cap must survive).
 */
export const HABITS = {
  never: () => false,
  ahead: (game, seat) => game.round >= 3 && game.players[seat].hp - game.players[1 - seat].hp >= Math.max(4, game.players[seat].hp / 4),
  always: (game) => game.round >= 2,
};

async function gameData() {
  const base = await loadGameData();
  const runtime = readEdition("runtime.json");
  return createSecondPrintingData(base, { cards: runtime.cards, programs: runtime.programs, statuses: readEdition("statuses.json"), learnedCombos: runtime.learnedCombos });
}

/** The engine's own moves for every seat, except that seat 0 escalates whenever it may and its habit says so. */
const escalatingPolicy = (habit) => ({
  chooseAction: (game, legal) => (canEscalate(game, 0) && habit(game, 0) ? { type: "escalate", playerId: 0 } : game.defaultAction(legal)),
  chooseChoice: (game) => game.defaultChoice(),
});

/** One seeded bout at a stakes table: seat 0 plays with `habit`, both seats' moves are the engine's own. */
export function playBout(data, seed, habit) {
  const fighters = data.cards.filter((card) => card.cardType === "Character");
  const characters = [fighters[(seed * 5) % fighters.length], fighters[(seed * 5 + 7) % fighters.length]];
  const createGame = () => createSecondPrintingModeGame(data, { seed, mode: "quick-duel", players: 2, characters, strategies: ["balanced", "balanced"], table: { stakes: { doubling: true } } });
  // Played through the one headless runner (docs/auto-play.md §7): the engine's own moves, with seat 0 escalating by habit.
  const { game } = playOut({ setup: { seed, humanSeats: [] }, createGame, computer: escalatingPolicy(habit), limit: 6000 });
  return { won: game.winner === 0, rounds: game.round, stake: game.stakes?.stake ?? 1, settled: game.reason === "settled", escalations: game.events.filter((event) => event.type === "escalate" && event.player === 0).length };
}

/** The economy with the Escalate rule switched on (as shipped once this lane lands). */
function economyWithEscalate() {
  const { packs } = loadEconomyInputs();
  const rules = packs.earnRules.ideas.rules.map((rule) => (rule.id === "escalate" ? { ...rule, enabled: true } : rule));
  return loadEconomy({ packs: { ...packs, earnRules: { ...packs.earnRules, ideas: { ...packs.earnRules.ideas, rules } } } });
}

/** Merit one bout files (counted toward the level), through the real payroll on a fresh career. */
function filedMerit(economy, bout, index) {
  const state = economy.newCareer({ profileId: `escalate-${index}`, createdAt: "2027-03-01T09:00:00Z", rngSeed: index + 1 });
  const receipt = { matchId: `escalate-${index}`, mode: "quick-duel", table: "vs-bots", result: bout.won ? "win" : "loss", rounds: bout.rounds, difficulty: "certified", promotions: SESSION.promotions, opponents: 1, day: "2027-03-02", ...(bout.stake > 1 ? { stake: bout.stake } : {}) };
  const { payroll } = economy.applyMatchResult(state, receipt);
  return payroll.lines.reduce((sum, line) => sum + (line.counted ?? line.merit), 0) - qualifyingFirstDay(payroll);
}

/** First-match-of-the-day bonuses are the same with or without stakes; leave them out so the comparison is per bout. */
const qualifyingFirstDay = (payroll) => payroll.lines.filter((line) => !["win", "loss", "stake", "effort"].includes(line.id)).reduce((sum, line) => sum + (line.counted ?? line.merit), 0);

/** Merit per hour, wins, stake and settles per habit over `bouts` seeded bouts, beside the Ladder's and Story's rates. */
export async function measureEscalate({ bouts = 40, firstSeed = 1 } = {}) {
  const data = await gameData();
  const economy = economyWithEscalate();
  const result = { bouts, habits: {}, rates: { quickDuel: modeRate(economy, "quick-duel"), ladder: modeRate(economy, "ladder"), story: modeRate(economy, "story") } };
  for (const [name, habit] of Object.entries(HABITS)) {
    let merit = 0, minutes = 0, wins = 0, raised = 0, settled = 0, escalations = 0;
    for (let index = 0; index < bouts; index += 1) {
      const bout = playBout(data, firstSeed + index * 3, habit);
      merit += filedMerit(economy, bout, index);
      minutes += SETUP_MINUTES + bout.rounds * ROUND_MINUTES;
      wins += bout.won ? 1 : 0; raised += bout.stake > 1 ? 1 : 0; settled += bout.settled ? 1 : 0; escalations += bout.escalations;
    }
    result.habits[name] = { meritPerHour: Math.round(merit / (minutes / 60)), meritPerBout: Math.round(merit / bouts), winRate: wins / bouts, raisedShare: raised / bouts, settledShare: settled / bouts, escalations };
  }
  return result;
}

async function main() {
  const bouts = Number(process.argv[2]) || 40;
  const result = await measureEscalate({ bouts });
  console.log(`Merit per hour toward the level (progression-measure): Quick Duel ${result.rates.quickDuel}, Corporate Ladder ${result.rates.ladder}, Story ${result.rates.story}`);
  console.log(`Seeded stakes bouts (${bouts} per habit), result + stake lines only, per hour of play:`);
  for (const [name, habit] of Object.entries(result.habits)) {
    console.log(`  ${name.padEnd(7)} ${String(habit.meritPerHour).padStart(4)} Merit/h · ${habit.meritPerBout} a bout · won ${(habit.winRate * 100).toFixed(0)}% · raised ${(habit.raisedShare * 100).toFixed(0)}% · settled ${(habit.settledShare * 100).toFixed(0)}% · ${habit.escalations} escalations`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
