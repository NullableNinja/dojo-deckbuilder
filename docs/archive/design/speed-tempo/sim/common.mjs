// Shared setup for the Speed / Tempo study. Study-only: reads the exported origin/main engine, changes nothing there.
// Fighters are taken from the printed roster by seeded index; nothing names a card or a fighter.
import { readFileSync } from "node:fs";
// The engine measured: the study exported origin/main to ../src/; SPEED_SRC=<repo root> measures a working tree instead.
const SRC = process.env.SPEED_SRC ? new URL(`file://${process.env.SPEED_SRC.replace(/\/?$/, "/")}`) : new URL("../src/", import.meta.url);
const { loadGameData } = await import(new URL("engine/rules-loader.mjs", SRC));
const { createModeGame } = await import(new URL("engine/game-factory.mjs", SRC));
const { createSecondPrintingData, SecondPrintingGame } = await import(new URL("engine/game.mjs", SRC));
const { difficultyPolicy } = await import(new URL("engine/bots/difficulty.mjs", SRC));
const readJson = (path) => JSON.parse(readFileSync(new URL(path, SRC), "utf8"));

export async function printingTable(printing) {
  const base = await loadGameData();
  if (printing === "first") return { data: base, GameClass: createModeGame(base, { mode: "quick-duel" }).constructor };
  const pack = { cards: readJson("content/editions/second-printing/cards.json").cards, programs: readJson("content/editions/second-printing/effects.json").programs, statuses: readJson("content/editions/second-printing/statuses.json") };
  return { data: createSecondPrintingData(base, pack), GameClass: SecondPrintingGame };
}
export const policyFor = (level = "certified") => difficultyPolicy(level);

/** A copy of a printed fighter with some printed stats changed (same catalogId, so its abilities still resolve). */
export function withStats(fighter, changes) {
  const stats = { ...(fighter.stats ?? {}) };
  for (const [key, delta] of Object.entries(changes)) stats[key] = String(Number(stats[key] ?? 0) + delta);
  return { ...fighter, stats };
}
export function setStat(fighter, key, value) { return { ...fighter, stats: { ...(fighter.stats ?? {}), [key]: String(value) } }; }

/**
 * Game-class variants that isolate one channel of Speed for one seat:
 *  initiative: the seat counts +1 Speed only when Honor orders turns.
 *  tempo:      the seat counts +1 Speed only when the engine checks Tempo Advantage.
 *  hp:         the seat starts with +1 max HP.
 */
export function variantClass(Base, seat, kind) {
  if (kind === "initiative") return class extends Base {
    trainingSpeed(player) { const base = super.trainingSpeed ? super.trainingSpeed(player) : this.currentSpeed(player); return base + (player.id === seat ? 1 : 0); }
  };
  if (kind === "tempo") return class extends Base {
    hasTempoAdvantage(fighter, opposing) {
      const speed = (side) => (side.isBoss ? side.speed : this.currentSpeed(side)) + (!side.isBoss && side.id === seat ? 1 : 0);
      return Boolean(fighter.tempo) && speed(fighter) > speed(opposing);
    }
  };
  if (kind === "hp") return class extends Base {
    seatStartingHp(id, character) { return super.seatStartingHp(id, character) + (id === seat ? 1 : 0); }
  };
  return Base;
}

/** Plays one match. Returns { winner, rounds, tempo: {spends, swingsHit, bySeat}, firstMover } or null on an engine error. */
export function play(GameClass, data, config, policy, maxSteps = 60000) {
  try {
    const game = new GameClass(data, config);
    const result = game.run({ policy, maxSteps });
    const tempo = { spends: 0, attackSpends: 0, guardSpends: 0, crossedLine: 0, bySeat: [0, 0] };
    for (const event of result.events ?? game.events ?? []) {
      if (event.type !== "attack" || !event.breakdown) continue;
      const a = event.breakdown.attackParts?.find((part) => part.label === "Tempo")?.value ?? 0;
      const g = event.breakdown.blockParts?.find((part) => part.label === "Tempo")?.value ?? 0;
      if (a) { tempo.spends += 1; tempo.attackSpends += 1; tempo.bySeat[event.attacker] += 1; if (event.attack > event.block && event.attack - a <= event.block) tempo.crossedLine += 1; }
      if (g) { tempo.spends += 1; tempo.guardSpends += 1; tempo.bySeat[event.defender] += 1; if (event.block >= event.attack && event.block - g < event.attack) tempo.crossedLine += 1; }
    }
    const winner = result.winner === 0 || result.winner === 1 ? result.winner : null;
    return { winner, rounds: result.state?.round ?? game.round, tempo };
  } catch (error) {
    return null;
  }
}

export function pairedSummary(rows) {
  const both = rows.filter(({ base, variant }) => base && variant && base.winner !== null && variant.winner !== null);
  const deltas = both.map(({ base, variant, seat }) => (variant.winner === seat ? 1 : 0) - (base.winner === seat ? 1 : 0));
  const n = deltas.length; const mean = deltas.reduce((s, v) => s + v, 0) / n;
  const variance = deltas.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, n - 1);
  return { n, base: both.filter((r) => r.base.winner === r.seat).length / n, variant: both.filter((r) => r.variant.winner === r.seat).length / n, change: mean, margin95: 1.96 * Math.sqrt(variance / n), flippedToWin: deltas.filter((d) => d > 0).length, flippedToLoss: deltas.filter((d) => d < 0).length };
}
export const pct = (x) => (x * 100).toFixed(1);
