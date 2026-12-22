// Personnel Track, level by level (docs/decisions/gold-stars/personnel-track-v2.md): how much stronger is a fighter at
// each level of the track, how long do their matches run, and how often do the track's powers fire? Same paired-seed
// method as scripts/probes/fighter-track-probe.mjs: each seed is one Second Printing Quick Duel between two fighters
// from the whole roster, the upgraded seat alternates by seed so the seat advantage cancels, the Certified bot plays
// both seats, and every seed is played once with no level filed and once at each level, so a level's change is the
// paired difference with a 95% interval. The Specialty pick rotates by seed (Attack, Defense, Speed), as players pick.
// From the Cross-Training level up, each level is played twice: with its first choice (more max HP, what a player who
// never picks plays) and with a second stat, the next one along from the Specialty (GS-26).
// A level's perks come from app/forge/workshop.ts trackPerks itself, so the probe plays what the app deals. Nothing here
// names a card or a fighter.
//   node scripts/probes/fighter-track-levels.mjs [matches=600] [difficulty=certified]
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { summarise } from "./fighter-track-probe.mjs";
// The perks a fighter at a level carries with a Specialty, exactly as the app deals them to the table.
import { choiceLevels, specialtyStats, trackPerks } from "../../app/forge/track-ladder.ts";

const matches = Math.max(1, Number.parseInt(process.argv[2] ?? "600", 10) || 600);
const policy = difficultyPolicy(process.argv[3] ?? "certified");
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
  for (let seed = 1; seed <= matches; seed += 1) {
    const characters = [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]];
    const seat = seed % 2;
    const stat = stats[seed % stats.length];
    const crossStat = stats[(seed + 1) % stats.length];
    const config = { seed, mode: "quick-duel", characters, upgradedSeat: seat };
    const baseline = play(data, config);
    baseRounds.push(baseline.rounds);
    for (const row of rows) {
      const effects = trackPerks(row.level.level, stat, row.cross ? crossStat : null);
      const variant = play(data, { ...config, table: { seatUpgrades: [{ seat, track: [{ character: characters[seat].catalogId, effects }] }] } });
      row.outcomes.push({ seat, base: baseline.winner, variant: variant.winner });
      row.rounds.push(variant.rounds);
      for (const power of POWERS) row.fires[power] += variant[power] ? 1 : 0;
    }
  }
  console.log(`Second Printing, ${matches} paired seeds, Certified bot both seats, Specialty rotating ${stats.join("/")}`);
  console.log(`No level filed: 50% by construction; average match ${mean(baseRounds).toFixed(1)} rounds`);
  console.log("| Level | What it adds | Win rate | Change vs no levels (points) | ±95% | Change vs the level before | Avg rounds | Signature Move landed | Second Wind fired | Field Prep used | Last Stand saved | Read the Room shown |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|---|");
  const previousBy = { false: 0, true: 0 };
  for (const row of rows) {
    if (row.cross && row.level.level === crossLevel) previousBy.true = rows.find((other) => !other.cross && other.level.level === crossLevel - 1)?.change ?? 0;
    const previous = previousBy[row.cross];
    const s = summarise(row.level.label, row.outcomes);
    const plays = Boolean(row.level.effect || row.level.choices);
    row.change = s.change;
    console.log(`| ${row.level.level}${row.cross ? " (stat)" : ""} | ${row.level.label}${row.cross ? ": second stat" : ""}${plays ? "" : " (looks only)"} | ${percent(s.upgraded)} | ${points(s.change)} | ${(s.margin * 100).toFixed(1)} | ${points(s.change - previous)} | ${mean(row.rounds).toFixed(1)} | ${POWERS.map((power) => percent(row.fires[power] / matches)).join(" | ")} |`);
    previousBy[row.cross] = s.change;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
