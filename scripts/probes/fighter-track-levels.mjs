// Personnel Track, level by level (docs/decisions/gold-stars/personnel-track-v2.md): how much stronger is a fighter at
// each level of the track, how long do their matches run, and how often do the track's powers fire? Each seed is one
// Second Printing Quick Duel between two fighters from the whole roster, Certified bot in both seats, played once with
// no level filed and then at each level with the upgrades on seat 0 and, separately, on seat 1. Running every pairing
// both ways balances the seats exactly: with no level filed the upgraded seat wins half the decided matches, so a win
// rate here is measured from a true 50% (choosing the upgraded seat from the seed tied it to the pairing; 45.8% on
// seeds 1-600). A level's change is the paired difference with a 95% interval. The Specialty pick rotates by seed
// (Attack, Defense, Speed). From the Cross-Training level up, each level is also played with Cross-Training as a second
// stat, the next one along from the Specialty, besides its first choice (more max HP, what a player who never picks
// plays) (GS-26). A level's perks come from app/forge/workshop.ts trackPerks itself, so the probe plays what
// the app deals. Nothing here names a card or a fighter. Report at least two seed ranges (`from`).
//   node scripts/probes/fighter-track-levels.mjs [matches=600] [from=1] [difficulty=certified]
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { summarise } from "./fighter-track-probe.mjs";
// The perks a fighter at a level carries with a Specialty, exactly as the app deals them to the table.
import { choiceLevels, specialtyStats, trackPerks } from "../../app/forge/track-ladder.ts";

const matches = Math.max(1, Number.parseInt(process.argv[2] ?? "600", 10) || 600);
const from = Math.max(1, Number.parseInt(process.argv[3] ?? "1", 10) || 1);
const policy = difficultyPolicy(process.argv[4] ?? "certified");
const MAX_STEPS = 60000;
const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

/** One match: who won, how many rounds it ran, and how often the upgraded seat's track powers fired. */
function play(data, config) {
  try {
    const game = new SecondPrintingGame(data, config);
    const result = game.run({ policy, maxSteps: MAX_STEPS });
    const seat = config.upgradedSeat;
    const fired = (type, action) => game.events.some((event) => event.type === type && event.player === seat && (action === null || event.action === action));
    return { winner: result.winner === 0 || result.winner === 1 ? result.winner : null, rounds: game.round, signature: fired("perk-landed", "signatureMove"), secondWind: fired("perk", "heal"), fieldPrep: fired("field-prep", null), lastStand: fired("perk", "surviveAtOne"), readTheRoom: fired("perk-read", null) };
  } catch (error) {
    if (process.env.PROBE_DEBUG) console.error(error);
    return { winner: null, rounds: 0, signature: false, secondWind: false, fieldPrep: false, lastStand: false, readTheRoom: false };
  }
}

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
const percent = (value) => `${(value * 100).toFixed(1)}%`;
const points = (value) => `${value >= 0 ? "+" : "−"}${Math.abs(value * 100).toFixed(1)}`;

async function main() {
  const base = await loadGameData();
  const pack = { cards: readJson("../../content/editions/second-printing/cards.json").cards, programs: readJson("../../content/editions/second-printing/effects.json").programs, statuses: readJson("../../content/editions/second-printing/statuses.json") };
  const data = createSecondPrintingData(base, pack);
  const rules = data.upgrades;
  const levels = rules.fighterTrack.levels;
  const stats = specialtyStats();
  const fighters = data.cards.filter((card) => card.cardType === "Character");
  const POWERS = ["signature", "secondWind", "fieldPrep", "lastStand", "readTheRoom"];
  const row = (level, cross) => ({ level, cross, outcomes: [], rounds: [], fires: Object.fromEntries(POWERS.map((power) => [power, 0])) });
  const crossLevel = choiceLevels()[1]?.level ?? Infinity;
  const rows = [...levels.map((level) => row(level, false)), ...levels.filter((level) => level.level >= crossLevel).map((level) => row(level, true))];
  const baseRounds = [];
  const baseOutcomes = [];
  for (let seed = from; seed < from + matches; seed += 1) {
    const characters = [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]];
    const stat = stats[seed % stats.length];
    const crossStat = stats[(seed + 1) % stats.length];
    const config = { seed, mode: "quick-duel", characters };
    // No level filed, the match is the same whichever seat would carry them: played once, read from both seats.
    const baseline = play(data, { ...config, upgradedSeat: 0 });
    baseRounds.push(baseline.rounds);
    for (const seat of [0, 1]) {
      baseOutcomes.push({ seat, base: baseline.winner, variant: baseline.winner });
      for (const row of rows) {
        const effects = trackPerks(row.level.level, stat, row.cross ? crossStat : null);
        const variant = play(data, { ...config, upgradedSeat: seat, table: { seatUpgrades: [{ seat, track: [{ character: characters[seat].catalogId, effects }] }] } });
        row.outcomes.push({ seat, base: baseline.winner, variant: variant.winner });
        row.rounds.push(variant.rounds);
        for (const power of POWERS) row.fires[power] += variant[power] ? 1 : 0;
      }
    }
  }
  const played = matches * 2;
  console.log(`Second Printing, seeds ${from}-${from + matches - 1}, each pairing both ways (${played} paired matches a level), Certified bot both seats, Specialty rotating ${stats.join("/")}`);
  console.log(`No level filed: the upgraded seat wins ${percent(summarise("base", baseOutcomes).baseline)} of decided matches (50% when the seats balance); average match ${mean(baseRounds).toFixed(1)} rounds`);
  console.log("| Level | What it adds | Win rate | Change vs no levels (points) | ±95% | Change vs the level before | Avg rounds | Signature Move landed | Second Wind fired | Field Prep used | Last Stand saved | Read the Room shown |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|---|");
  // Each chain (Cross-Training as more max HP, and as a second stat) counts "the level before" along itself; the second
  // starts from the level below Cross-Training.
  const previousBy = { false: 0, true: 0 };
  for (const row of rows) {
    if (row.cross && row.level.level === crossLevel) previousBy.true = rows.find((other) => !other.cross && other.level.level === crossLevel - 1)?.change ?? 0;
    const previous = previousBy[row.cross];
    const s = summarise(row.level.label, row.outcomes);
    const plays = Boolean(row.level.effect || row.level.choices);
    row.change = s.change;
    console.log(`| ${row.level.level}${row.cross ? " (stat)" : ""} | ${row.level.label}${row.cross ? ": second stat" : ""}${plays ? "" : " (looks only)"} | ${percent(s.upgraded)} | ${points(s.change)} | ${(s.margin * 100).toFixed(1)} | ${points(s.change - previous)} | ${mean(row.rounds).toFixed(1)} | ${POWERS.map((power) => percent(row.fires[power] / played)).join(" | ")} |`);
    previousBy[row.cross] = s.change;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
