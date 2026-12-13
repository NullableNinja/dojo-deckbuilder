#!/usr/bin/env node
// Boss rules revision 2: a seeded win-rate report for every roster encounter (docs/boss-encounter-v2.md), each played
// as a one-stage Boss fight, and the pilot ladder end to end, by two judgements of the player's seat:
//   hand proxy  the engine's default play (what a new player's hand does), aiming at an armor part while it holds
//   Auto        the Certified computer judgement (engine/bots/difficulty.mjs), as Auto plays a seat
// and, for reference, the same stage and Profile under the original rules (revision 1). Deterministic: seeds 1..N.
//
//   node scripts/measure/boss-v2-sim.mjs [seeds=20]
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { BOSS_ENCOUNTERS, BOSS_LADDERS } from "../../engine/bosses/boss-v2-content.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";
import { policyFor } from "../../engine/bout/policy.mjs";

const SEEDS = Number(process.argv[2] ?? 20);
const STAGES = ["rival", "mini-boss", "final-boss"];
const data = await loadSecondPrintingGameData();
const pilot = BOSS_LADDERS.find((ladder) => ladder.id === "v2-pilot");

/** The hand proxy: the default action, but an Attack is aimed at an intact armor part when the memo shows one. */
const handProxy = {
  chooseAction(game, legal) {
    const chosen = game.defaultAction(legal);
    const aimed = chosen?.type === "play-attack" && legal.find((action) => action.type === "play-attack" && action.cardId === chosen.cardId && action.part);
    return aimed || chosen;
  },
  chooseChoice: (game, pending) => baselinePolicy.chooseChoice(game, pending),
};
const auto = policyFor({ level: "certified" });

function play(stages, profiles, revision, policy, seed) {
  const game = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", stagePlan: stages, bossProfiles: profiles, ...(revision === 2 ? { bossRevision: 2 } : {}) });
  game.run({ policy, maxSteps: 60000 });
  const kos = game.events.filter((event) => event.type === "knockout").length;
  return { won: game.winner !== game.boss.id, rounds: game.round, cleared: game.result().boss.stagesCleared, kos, broke: game.events.some((event) => event.type === "boss-part-broken") };
}
const JUDGEMENTS = [["hand proxy", 2, handProxy], ["Auto", 2, auto], ["hand proxy (rev 1)", 1, handProxy], ["Auto (rev 1)", 1, auto]];
/** Every judgement over seeds 1..N on one fight. */
function measure(stage, stages, profiles) {
  return JUDGEMENTS.map(([label, revision, policy]) => {
    const runs = Array.from({ length: SEEDS }, (_, at) => play(stages, profiles, revision, policy, at + 1));
    const wins = runs.filter((run) => run.won).length;
    const mean = (key) => (runs.reduce((total, run) => total + run[key], 0) / SEEDS).toFixed(1);
    return { stage, profile: profiles.join(" → "), label, wins, winRate: Math.round((100 * wins) / SEEDS), rounds: mean("rounds"), cleared: mean("cleared"), kos: mean("kos"), broke: runs.filter((run) => run.broke).length };
  });
}

const rows = [
  ...BOSS_ENCOUNTERS.flatMap((encounter) => measure(encounter.id, [encounter.stage], [encounter.profile])),
  ...measure("pilot ladder", STAGES, pilot.profiles),
];

console.log(`Boss rules revision 2 pilot sim, seeds 1..${SEEDS}, solo (one player seat, a three-fighter team)\n`);
console.log("| Fight | Profiles | Player seat | Wins | Win rate | Avg rounds | Avg fighters K.O.'d | Part broken |");
console.log("|---|---|---|---|---|---|---|---|");
for (const row of rows) console.log(`| ${row.stage} | ${row.profile} | ${row.label} | ${row.wins}/${SEEDS} | ${row.winRate}% | ${row.rounds} | ${row.kos} | ${row.broke}/${SEEDS} |`);
