#!/usr/bin/env node
// Bosses V3 tuning report (docs/bosses-v3.md §8): every roster encounter, a seeded random ladder, each Case and the
// Regional Manager's weekly agenda, played solo by three judgements of the player's seat:
//   answering  the engine's default play, answering the memo (engine/bots/boss-memo.mjs)
//   Auto       Certified Auto (engine/bout/policy.mjs), which answers the memo too
//   blind      the engine's default play, ignoring the memo
//   autoBlind  Certified Auto with the memo habit off: the counterplay control (the same player, not reading the memo)
// Deterministic: seeds 1..N. Usage: node scripts/measure/boss-v3-sim.mjs [seeds=40] [--json]
// --bands: the stack review P6 bands instead (scripts/measure/boss-v3-bands.mjs: four teams, Student, the raid), with
// [seeds] per team (default 96), and every band missed. --bands --record also writes the misses as the slow gate's
// ratchet baseline (tests/engine/boss-v3-balance.baseline.json); record only after tuning lowers them. --runs <dir>
// keeps each of the recorder's runs there as it finishes and reuses it on the next try, so a restart loses one run,
// not all nine. Use a fresh folder for each state of the code: a kept run is reused only when its seeds match.
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { Rng } from "../../engine/rng.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";
import { withAnswerMemo } from "../../engine/bots/boss-memo.mjs";
import { policyFor } from "../../engine/bout/policy.mjs";
import { agendaEncounter, caseEncountersV3, drawLadderV3, V3_CASES, V3_ENCOUNTERS } from "../../engine/bosses/v3/content.mjs";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { bandBaseline, bandProblems, CELL_SEEDS, measureBands, ROLL_KEYS } from "./boss-v3-bands.mjs";

const args = process.argv.slice(2);
const SEEDS = Number(args.find((arg) => /^\d+$/.test(arg)) ?? 40);
const JSON_OUT = args.includes("--json");
const data = await loadSecondPrintingGameData();

const defaultPlay = { chooseAction: (game, legal) => game.defaultAction(legal), chooseChoice: (game, pending) => baselinePolicy.chooseChoice(game, pending) };
export const JUDGEMENTS = { answering: withAnswerMemo(defaultPlay, 1), auto: policyFor({ level: "certified" }), blind: defaultPlay, autoBlind: policyFor({ level: "certified", habits: { answerMemo: 0 } }) };

function play(encounters, policy, seed, extra = {}) {
  const game = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 3, bossEncounters: encounters, ...extra });
  const result = game.run({ policy, maxSteps: 150000 });
  return { won: Boolean(result.boss.playersWon), rounds: game.round, flustered: result.boss.flustered, answers: result.boss.answers, cleared: result.boss.stagesCleared, damage: game.boss.maxHp - game.boss.hp };
}

/** One fight, every judgement, seeds 1..N: { answering: {...}, auto: {...}, blind: {...} }. */
function measure(encountersFor, extra = {}) {
  return Object.fromEntries(Object.entries(JUDGEMENTS).map(([name, policy]) => {
    const runs = Array.from({ length: SEEDS }, (_, at) => play(encountersFor(at + 1), policy, at + 1, extra));
    const wins = runs.filter((run) => run.won);
    const mean = (list, key) => (list.length ? list.reduce((total, run) => total + run[key], 0) / list.length : 0);
    return [name, { clear: Math.round((100 * wins.length) / SEEDS), rounds: +mean(runs, "rounds").toFixed(1), answers: +mean(runs, "answers").toFixed(1), flusteredWins: wins.length ? Math.round((100 * wins.filter((run) => run.flustered > 0).length) / wins.length) : 0, cleared: +mean(runs, "cleared").toFixed(2) }];
  }));
}

/** The Regional Manager over N seeded weeks, by Certified Auto: the damage it deals. */
function agendaDamage(weeks = SEEDS) {
  const damage = Array.from({ length: weeks }, (_, at) => play([agendaEncounter(at + 1)], JUDGEMENTS.auto, at + 1).damage).sort((left, right) => left - right);
  return { median: damage[Math.floor(damage.length / 2)], over120: Math.round((100 * damage.filter((value) => value >= 120).length) / weeks), min: damage[0], max: damage.at(-1) };
}

export function report() {
  const rows = [];
  for (const encounter of V3_ENCOUNTERS) rows.push({ fight: encounter.id, stage: encounter.stage, ...measure(() => [encounter]) });
  rows.push({ fight: "random ladder", stage: "ladder", ...measure((seed) => drawLadderV3(new Rng(seed))) });
  for (const entry of V3_CASES) rows.push({ fight: `case ${entry.id}`, stage: "case", ...measure(() => caseEncountersV3(entry.id)) });
  return { seeds: SEEDS, rows, regionalManager: agendaDamage() };
}

const RUNS_DIR = args.includes("--runs") ? args[args.indexOf("--runs") + 1] : null;
/** One band measurement, kept in RUNS_DIR as it finishes and reused from there when its seeds match. */
async function measured(name, options) {
  const file = RUNS_DIR && `${RUNS_DIR}/${name}.json`;
  const seeding = { seeds: options.seeds, cellSeeds: CELL_SEEDS };
  if (file && existsSync(file)) {
    const kept = JSON.parse(readFileSync(file, "utf8"));
    if (JSON.stringify(kept.seeding) === JSON.stringify(seeding)) { console.log(`Reusing ${file}.`); return kept.report; }
  }
  const report = await measureBands(options);
  if (file) { mkdirSync(RUNS_DIR, { recursive: true }); writeFileSync(file, JSON.stringify({ seeding, report })); }
  return report;
}

/** The P6 bands as a table: one row per fight, then every band it misses. */
async function printBands() {
  const out = await measured("plain", { seeds: Number(args.find((arg) => /^\d+$/.test(arg)) ?? 96) });
  if (JSON_OUT) { console.log(JSON.stringify(out, null, 2)); return; }
  console.log(`Bosses V3 bands, ${out.seeds} seeds per team (Student ${out.studentSeeds} in all), teams ${out.teams.map((team) => team.join("+")).join(" | ")}\n`);
  console.log("| Fight | Auto (median) | Auto by team | Memo off | Student |\n|---|---|---|---|---|");
  for (const row of out.roster) console.log(`| ${row.id} | ${row.auto}% | ${row.byTeam.join(" / ")} | ${row.memoOff}% | ${row.student}% |`);
  const { ladder, cases, raid } = out;
  console.log(`| random ladder | ${ladder.auto}% | ${ladder.byTeam.join(" / ")} | player teams p10 ${ladder.playerTeams.p10}%, median ${ladder.playerTeams.median}%, p90 ${ladder.playerTeams.p90}% | ${ladder.student}% |`);
  for (const entry of cases) console.log(`| case ${entry.id} | ${entry.auto}% | | | |`);
  console.log(`\nRegional Manager (${raid.samples} weeks x teams): median damage ${raid.median}, 120+ in ${raid.over120}%, full kill ${raid.fullKill}%, max ${raid.max}`);
  const problems = bandProblems(out);
  console.log(problems.length ? `\nOut of band:\n- ${problems.join("\n- ")}` : "\nEvery band holds.");
  if (args.includes("--record")) {
    const file = new URL("../../tests/engine/boss-v3-balance.baseline.json", import.meta.url);
    const kept = JSON.parse(readFileSync(file, "utf8"));
    // Each check's noise: the whole measurement again with every judgement's rolls dealt anew, once per key.
    const redealt = [];
    for (const rollKey of ROLL_KEYS) { console.log(`Re-dealing the rolls (${rollKey})...`); redealt.push(await measured(rollKey, { seeds: out.seeds, rollKey })); }
    const { misses, noise } = bandBaseline(out, redealt);
    writeFileSync(file, `${JSON.stringify({ ...kept, seeds: out.seeds, studentSeeds: out.studentSeeds, rollKeys: ROLL_KEYS, misses, noise }, null, 2)}\n`);
    console.log(`\nRecorded ${Object.keys(misses).length} misses (${Object.keys(noise).length} with noise) in tests/engine/boss-v3-balance.baseline.json.`);
  }
}

if (import.meta.url === `file://${process.argv[1]}` && args.includes("--bands")) await printBands();
else if (import.meta.url === `file://${process.argv[1]}`) {
  const out = report();
  if (JSON_OUT) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }
  console.log(`Bosses V3 sim, seeds 1..${SEEDS}, solo three-fighter team\n`);
  console.log("| Fight | Auto | Auto, memo off | Default play, answering | Default play, blind | Auto rounds | Auto answers | Flustered in Auto wins |");
  console.log("|---|---|---|---|---|---|---|---|");
  for (const row of out.rows) console.log(`| ${row.fight} | ${row.auto.clear}% | ${row.autoBlind.clear}% | ${row.answering.clear}% | ${row.blind.clear}% | ${row.auto.rounds} | ${row.auto.answers} | ${row.auto.flusteredWins}% |`);
  const rm = out.regionalManager;
  console.log(`\nRegional Manager (Auto, ${SEEDS} weeks): median damage ${rm.median}, 120+ in ${rm.over120}% of weeks (min ${rm.min}, max ${rm.max})`);
}
