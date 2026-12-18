// Fighter track probe (docs/design/gold-stars-fighter-track.md): how much does each candidate perk of a fighter's Gold
// Star track move the win rate? Same paired-seed method as scripts/probes/forge-upgrade-probe.mjs: each seed is one
// Second Printing Quick Duel between two fighters from the whole roster, the upgraded seat alternates by seed so the seat
// advantage cancels, every seed is played once without the perk and once with it, Certified bot in both seats, and the
// change is the paired difference with a 95% interval.
//   node scripts/probes/fighter-track-probe.mjs [matches=1200] [only=id,id] [difficulty=certified]
// Rows marked "track" are dealt as the game deals them, through the `seatUpgrades` table option checked against
// content/fighter-upgrades.json; rows marked "comparison" are what-ifs played with a game subclass, to show why the
// track looks the way it does (a printed +1 ATK, for instance). Nothing here names a card or a fighter.
import { readFileSync } from "node:fs";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingData, SecondPrintingGame } from "../../engine/game.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";

const matches = Math.max(1, Number.parseInt(process.argv[2] ?? "1200", 10) || 1200);
const only = process.argv[3] ? new Set(process.argv[3].split(",")) : null;
const policy = difficultyPolicy(process.argv[4] ?? "certified");
const MAX_STEPS = 60000;
const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

/** A what-if a subclass plays: printed stats raised for the seat, extra HP, or Speed in round 1 only. */
function comparisonGame(Base, seat, change) {
  return class extends Base {
    makePlayer(id, character, strategy) {
      const player = super.makePlayer(id, character, strategy);
      if (id !== seat) return player;
      player.atk += change.atk ?? 0; player.def += change.def ?? 0; player.speed += change.speed ?? 0;
      player.hp += change.hp ?? 0; player.maxHp += change.hp ?? 0;
      return player;
    }
  };
}

/** The table option for a list of track perk effects carried by the seat's fighter. */
const trackTable = (seat, character, effects) => ({ seatUpgrades: [{ seat, track: [{ character: character.catalogId, effects }] }] });

/** Every perk a level of the track prints, by id (a level with choices lists each pick under its own id). */
function trackPerks(rules) {
  return new Map((rules.fighterTrack?.levels ?? []).flatMap((level) => (level.choices ?? [level]).filter((entry) => entry.effect).map((entry) => [entry.id, entry.effect])));
}

/**
 * The perks a fighter at the top of the track carries with each Specialty, as app/forge/workshop.ts trackPerks deals
 * them: every level's effect, a level with choices by the Specialty's pick, a level a later one `upgrades` dropped.
 */
function trackCeilings(rules) {
  const levels = rules.fighterTrack?.levels ?? [];
  const replaced = new Set(levels.flatMap((level) => (level.upgrades ? [level.upgrades] : [])));
  const stats = levels.find((level) => level.choices?.length)?.choices.map((choice) => choice.stat) ?? [];
  return stats.map((stat) => ({ id: `ceiling-${stat.toLowerCase()}`, label: `The whole track, ${stat} Specialty (track)`, effects: levels.filter((level) => !replaced.has(level.id)).flatMap((level) => {
    const effect = level.choices ? level.choices.find((choice) => choice.stat === stat)?.effect : level.effect;
    return effect ? [effect] : [];
  }) }));
}

const ROWS = [
  { id: "hp1", label: "+1 max HP (comparison)", change: { hp: 1 } },
  { id: "hp3", label: "+3 max HP (comparison)", change: { hp: 3 } },
  { id: "hp5", label: "+5 max HP (comparison: the owner's L1 example)", change: { hp: 5 } },
  { id: "atk1", label: "+1 printed ATK (comparison: the owner's L2 example)", change: { atk: 1 } },
  { id: "def1", label: "+1 printed DEF (comparison: the owner's L3 example)", change: { def: 1 } },
  { id: "spd1", label: "+1 printed Speed (comparison: the owner's L4 example)", change: { speed: 1 } },
];

function play(GameClass, data, config) {
  try {
    const result = new GameClass(data, config).run({ policy, maxSteps: MAX_STEPS });
    return result.winner === 0 || result.winner === 1 ? result.winner : null;
  } catch (error) {
    if (process.env.PROBE_DEBUG) console.error(error);
    return null;
  }
}

export function summarise(label, outcomes) {
  const both = outcomes.filter(({ base, variant }) => base !== null && variant !== null);
  const rate = (key) => both.filter((outcome) => outcome[key] === outcome.seat).length / both.length;
  const deltas = both.map(({ base, variant, seat }) => (variant === seat ? 1 : 0) - (base === seat ? 1 : 0));
  const mean = deltas.reduce((sum, value) => sum + value, 0) / deltas.length;
  const variance = deltas.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, deltas.length - 1);
  return { label, matches: both.length, baseline: rate("base"), upgraded: rate("variant"), change: mean, margin: 1.96 * Math.sqrt(variance / deltas.length) };
}

async function main() {
  const base = await loadGameData();
  const pack = { cards: readJson("../../content/editions/second-printing/cards.json").cards, programs: readJson("../../content/editions/second-printing/effects.json").programs, statuses: readJson("../../content/editions/second-printing/statuses.json") };
  const data = createSecondPrintingData(base, pack);
  const perks = trackPerks(data.upgrades);
  // Track rows: each perk on its own, and every perk a fighter at the top of the track carries at once (its ceiling).
  const levels = data.upgrades.fighterTrack?.levels ?? [];
  const ceilings = trackCeilings(data.upgrades);
  const rows = [...ROWS, ...[...perks].map(([id, effect]) => ({ id, label: `${id} (track)`, effects: [effect] })), ...ceilings].filter((row) => !only || only.has(row.id));
  const fighters = data.cards.filter((card) => card.cardType === "Character");
  const outcomes = Object.fromEntries(rows.map((row) => [row.id, []]));
  for (let seed = 1; seed <= matches; seed += 1) {
    const characters = [fighters[seed % fighters.length], fighters[(seed * 7 + 3) % fighters.length]];
    const config = { seed, mode: "quick-duel", characters };
    const seat = seed % 2;
    const baseline = play(SecondPrintingGame, data, config);
    for (const row of rows) {
      const variant = row.change ? play(comparisonGame(SecondPrintingGame, seat, row.change), data, config) : play(SecondPrintingGame, data, { ...config, table: trackTable(seat, characters[seat], row.effects) });
      outcomes[row.id].push({ seat, base: baseline, variant });
    }
  }
  console.log(`Second Printing, ${matches} seeds, ${levels.length} track levels`);
  console.log("| Perk | Matches | Baseline | With it | Change (points) | ±95% |");
  console.log("|---|---|---|---|---|---|");
  for (const row of rows) {
    const s = summarise(row.label, outcomes[row.id]);
    console.log(`| ${s.label} | ${s.matches} | ${(s.baseline * 100).toFixed(1)}% | ${(s.upgraded * 100).toFixed(1)}% | ${s.change >= 0 ? "+" : "−"}${Math.abs(s.change * 100).toFixed(1)} | ${(s.margin * 100).toFixed(1)} |`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
