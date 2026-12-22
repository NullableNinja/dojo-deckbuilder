// The calibration of the simulator's stand-in bout (engine/story/sim.mjs simBout) to the real engine
// (docs/decisions/story-auto-floor.md SAF-5): fitted from the Story Auto floor check's bouts, so the designers' checks
// (npm run story:check) see what Auto meets. Each bout kind gets a base, there is one slope for level and one for the
// HP margin over the opponent (least squares), and a matchup table holds each pairing's offset from that fit: the mean
// of its residuals, shrunk toward 0 by SHRINK so a pairing seen twice moves the odds less than one seen fourteen times.
// The result is canonical JSON (content/story/auto-odds.json), and the floor check fails when it drifts from the engine.
import { readFileSync } from "node:fs";

export const ODDS_FILE = "content/story/auto-odds.json";
const KINDS = ["fight", "carbon", "elite", "boss"];
/** Pseudo-bouts at offset 0 that each matchup's mean is shrunk with (2 fitted best on a held-out half of the bouts). */
const SHRINK = 2;
const round = (value) => Math.round(value * 1000) / 1000;
const features = (bout) => [...KINDS.map((kind) => (bout.kind === kind ? 1 : 0)), bout.level, bout.margin];

/** Least squares by the normal equations (6 unknowns), solved by Gauss–Jordan elimination with partial pivoting. */
function leastSquares(rows, targets) {
  const size = rows[0].length;
  const system = Array.from({ length: size }, (_, i) => [...Array.from({ length: size }, (_, j) => rows.reduce((sum, row) => sum + row[i] * row[j], 0)), rows.reduce((sum, row, at) => sum + row[i] * targets[at], 0)]);
  for (let col = 0; col < size; col += 1) {
    const pivot = system.slice(col).reduce((best, row, at) => (Math.abs(row[col]) > Math.abs(system[best][col]) ? col + at : best), col);
    [system[col], system[pivot]] = [system[pivot], system[col]];
    for (let row = 0; row < size; row += 1) {
      if (row === col) continue;
      const factor = system[row][col] / system[col][col];
      for (let k = col; k <= size; k += 1) system[row][k] -= factor * system[col][k];
    }
  }
  return system.map((row, at) => row[size] / row[at]);
}

export const matchupKey = (protagonistId, opponentId, kind) => `${protagonistId}|${opponentId}|${kind}`;

/** The calibration from the floor check's bouts: bases, slopes and the shrunk matchup offsets, rounded to 3 places. */
export function fitAutoOdds(bouts) {
  const kinds = KINDS.filter((kind) => bouts.some((bout) => bout.kind === kind));
  if (kinds.length < KINDS.length) throw new Error(`auto odds: no bouts of ${KINDS.filter((kind) => !kinds.includes(kind)).join(", ")}`);
  const coefficients = leastSquares(bouts.map(features), bouts.map((bout) => bout.win));
  const fitted = (bout) => features(bout).reduce((sum, value, at) => sum + value * coefficients[at], 0);
  const residuals = new Map();
  for (const bout of bouts) {
    const key = matchupKey(bout.protagonistId, bout.opponentId, bout.kind);
    residuals.set(key, [...(residuals.get(key) ?? []), bout.win - fitted(bout)]);
  }
  const matchups = Object.fromEntries([...residuals].sort(([a], [b]) => a.localeCompare(b)).map(([key, values]) => [key, round(values.reduce((sum, value) => sum + value, 0) / (values.length + SHRINK))]));
  return {
    bases: Object.fromEntries(KINDS.map((kind, at) => [kind, round(coefficients[at])])),
    perLevel: round(coefficients[4]), perHp: round(coefficients[5]), bouts: bouts.length, matchups,
  };
}

/** The calibration on disk, or null when there is none (the simulator then keeps its first-guess formula). */
export function readAutoOdds(root = ".") {
  try { return JSON.parse(readFileSync(`${root}/${ODDS_FILE}`, "utf8")).odds; } catch (error) { if (error.code === "ENOENT") return null; throw error; }
}
