// The simulator's stand-in bout, calibrated to the real engine (docs/decisions/story-auto-floor.md SAF-5): the fit
// (bases per kind, a level and an HP slope, shrunk matchup offsets), the win chance simBout plays from it, the first
// guess it keeps without one, and the designers' check (npm run story:check) reading the calibration. That the file
// matches the engine is the slow floor check's drift test.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fitAutoOdds, matchupKey, readAutoOdds } from "../../scripts/story/auto-odds-fit.mjs";
import { simWinChance } from "../../engine/story/sim.mjs";

const KINDS = ["fight", "carbon", "elite", "boss"];
const BASES = { fight: 0.7, carbon: 0.65, elite: 0.6, boss: 0.55 };

/** Bouts made from a known model: the base, 1 point per level, 2 per HP of margin, and pairing P|weak (a Carbon) 10 points down. */
function madeUp() {
  const bouts = [];
  for (const kind of KINDS) for (let level = 0; level < 4; level += 1) for (const margin of [-2, 0, 3, 6]) {
    bouts.push({ kind, level, margin, protagonistId: "P", opponentId: "even", win: BASES[kind] + 0.01 * level + 0.02 * margin });
  }
  for (let at = 0; at < 6; at += 1) bouts.push({ kind: "carbon", level: 1, margin: 0, protagonistId: "P", opponentId: "weak", win: BASES.carbon + 0.01 - 0.1 });
  return bouts;
}

test("the fit recovers each kind's base and the slopes, and shrinks a pairing's offset by how often it was seen", () => {
  const odds = fitAutoOdds(madeUp());
  assert.equal(odds.bouts, 70);
  // The weak pairing's bouts pull the fit a little: its offset is what is left over after the slopes.
  assert.ok(Math.abs(odds.perLevel - 0.01) < 0.005, `level slope ${odds.perLevel}`);
  assert.ok(Math.abs(odds.perHp - 0.02) < 0.005, `HP slope ${odds.perHp}`);
  for (const kind of KINDS) assert.ok(Math.abs(odds.bases[kind] - BASES[kind]) < (kind === "carbon" ? 0.05 : 0.02), `${kind}: ${odds.bases[kind]}`);
  const weak = odds.matchups[matchupKey("P", "weak", "carbon")];
  assert.ok(weak < -0.05 && weak > -0.1, `six bouts 10 points down, shrunk by 2 pseudo-bouts: ${weak}`);
  assert.throws(() => fitAutoOdds(madeUp().filter((bout) => bout.kind !== "boss")), /no bouts of boss/);
});

test("simBout's chance: the calibration's base, the pairing's offset and the slopes; the first guess without one", () => {
  const setup = { kind: "fight", protagonistId: "P", opponentId: "weak", opponentHp: 20 };
  const state = { level: 4, hp: 30 };
  assert.equal(simWinChance(null, setup, state), Math.min(0.95, 0.72 + 0.03 * 4 + 0.01 * 10), "no calibration: the first guess, unchanged");
  const odds = { bases: { fight: 0.7 }, perLevel: 0.01, perHp: 0.01, matchups: { "P|weak|fight": -0.2 } };
  assert.ok(Math.abs(simWinChance(odds, setup, state) - (0.7 - 0.2 + 0.04 + 0.1)) < 1e-9);
  assert.ok(Math.abs(simWinChance(odds, { ...setup, opponentId: "new" }, state) - (0.7 + 0.04 + 0.1)) < 1e-9, "an unmeasured pairing: no offset");
  assert.equal(simWinChance(odds, setup, { level: 0, hp: -60 }), 0.05, "kept within 5% to 95%");
});

test("the designers' check plays the calibrated bout, and the calibration on disk is whole", () => {
  assert.match(readFileSync("scripts/story/check-story-mode.mjs", "utf8"), /const env = \{ pkg: indexPackage\(raw\), catalog: loadCatalog\("\."\), autoOdds: readAutoOdds\("\."\) \};/);
  const odds = readAutoOdds(".");
  assert.deepEqual(Object.keys(odds.bases), KINDS);
  assert.ok(odds.bouts > 400, `fitted on ${odds.bouts} real-engine bouts`);
  for (const key of Object.keys(odds.matchups)) assert.match(key, /^DDB-[A-Z]+-CORE-\d+\|DDB-[A-Z]+-CORE-\d+\|(fight|carbon|elite|boss)$/, key);
});
