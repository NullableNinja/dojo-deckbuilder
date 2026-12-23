// One worker of the Bosses V3 balance measurement (scripts/measure/boss-v3-bands.mjs): it loads the game data once,
// then plays each job it is sent and posts back what the bands read (won, Boss damage). A job is either a Boss Blitz
// fight (encounters, the player's team, a seed, a judgement) or a Quarterly Review raid week, dealt exactly as the
// review deals it (app/today/quarterly-raid.ts weeklySetup: the week's seed, agenda, Equipment and the raid team).
import { parentPort } from "node:worker_threads";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { policyFor } from "../../engine/bout/policy.mjs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { weeklySetup } from "../../app/today/quarterly-raid.ts";
import { autoStyleById, watcherSpec } from "../../app/mat/auto-styles.ts";

// The measurement reads no player's collection or career: every team plays the printing's own cards.
EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

const data = await loadSecondPrintingGameData();
/** The judgements of the player's seat the bands are written for (docs/bosses-v3.md §8, stack review P6): `auto` is the
 * agent the mat hands a Boss Blitz bout to in the default Balanced style (app/mat/auto-styles.ts watcherSpec: the styles'
 * base level, never a peek), the one the owner plays on; `memoOff` is that agent not reading the memo; `student` the floor. */
const BALANCED = autoStyleById("balanced").habits;
const JUDGEMENTS = {
  auto: watcherSpec("dojo-drama", BALANCED),
  memoOff: watcherSpec("dojo-drama", { ...BALANCED, answerMemo: 0 }),
  student: { level: "student" },
};
/** A job's judgement; a `rollKey` deals its rolls anew (the recorder's noise runs), none plays it as it always has. */
const judgementOf = ({ judgement, rollKey }) => policyFor({ ...JUDGEMENTS[judgement], ...(rollKey ? { rollKey } : {}) });
const MAX_STEPS = 150000;

function fight(job) {
  const { encounters, team, seed } = job;
  const game = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 3, bossEncounters: encounters, rosters: [team] });
  const result = game.run({ policy: judgementOf(job), maxSteps: MAX_STEPS });
  return { won: Boolean(result.boss.playersWon), damage: game.boss.maxHp - game.boss.hp };
}

function raid(job) {
  const { week, team } = job;
  const { fighterId: _lead, opponentId: _manager, edition: _edition, ...dealt } = weeklySetup(week, team[0], [], "second-printing", true, team);
  const { game } = new EngineSession(dealt);
  const result = game.run({ policy: judgementOf(job), maxSteps: MAX_STEPS });
  return { won: Boolean(result.boss?.playersWon), damage: game.boss.maxHp - game.boss.hp, maxHp: game.boss.maxHp };
}

parentPort.on("message", ({ id, job }) => {
  parentPort.postMessage({ id, result: job.kind === "raid" ? raid(job) : fight(job) });
});
