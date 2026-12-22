// Writes a launch request (app/play/launch-queue.ts) for a finished, won match carrying `event`, so the shots harness
// (--routes play --launch FILE) opens #play straight on its result. Played as scripts/probes/measure-result.mjs plays
// it: the engine's bot on both seats, then the player's seat handed back so the result reads as played by hand.
//   node finished-launch.mjs <repo> <out.json> '<event json>'
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
const [repo, out, eventJson] = process.argv.slice(2);
await import(pathToFileURL(join(repo, "tests/helpers/tsx-hooks.mjs")).href);
const load = (path) => import(pathToFileURL(join(repo, path)).href);
const [{ newMatSession }, controls, def] = await Promise.all([load("app/mat/mat-session.ts"), load("app/mat/auto-battle-controls.ts"), load("app/data/game-definition.json")]);
const rulesVersion = (def.default ?? def).rulesRevision;
const event = JSON.parse(eventJson);
for (let seed = 11; seed < 400; seed += 1) {
  const start = { mode: "quick-duel", fighterId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-031", seed, table: {}, difficulty: "certified", event };
  const session = newMatSession(start, { rulesVersion, table: {}, difficulty: "certified", player: "" });
  controls.handToAuto(session, 0, "balanced");
  controls.skipToResult(session);
  session.setController?.(0, { kind: "person" });
  if (!session.over || session.game.winner !== 0) continue;
  writeFileSync(out, JSON.stringify({ ...start, restore: session.save() }));
  console.log(`seed ${seed}, ${session.game.round} rounds`);
  process.exit(0);
}
throw new Error("no winning seed");
