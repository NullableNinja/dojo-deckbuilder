// Builds launch requests that open #play straight onto a finished Quick Duel's result (a hand loss, an Auto finish).
import { writeFileSync } from "node:fs";
const WT = process.argv[2] ?? "/tmp/claude-0/s/323206770752/scratchpad/wt-result";
const { newMatSession } = await import(`${WT}/app/mat/mat-session.ts`);
const controls = await import(`${WT}/app/mat/auto-battle-controls.ts`);
const def = (await import(`${WT}/app/data/game-definition.json`, { with: { type: "json" } })).default;
function finished(want, auto) {
  for (let seed = 11; seed < 400; seed += 1) {
    const start = { mode: "quick-duel", fighterId: "DDB-CHR-CORE-014", opponentId: "DDB-CHR-CORE-031", seed, table: {}, difficulty: "certified" };
    const session = newMatSession(start, { rulesVersion: def.rulesRevision, table: {}, difficulty: "certified", player: "" });
    controls.handToAuto(session, 0, "balanced"); controls.skipToResult(session);
    if (!auto) session.setController?.(0, { kind: "person" });
    if (!session.over || session.game.round < 3) continue;
    const won = session.game.winner === 0;
    if (want === "loss" && won) continue;
    if (want === "win" && !won) continue;
    return { ...start, restore: session.save(), _seed: seed };
  }
}
for (const [name, want, auto] of [["loss", "loss", false], ["auto", "any", true], ["win", "win", false]]) {
  const launch = finished(want, auto); console.log(name, launch._seed); delete launch._seed;
  writeFileSync(`${name}.json`, JSON.stringify(launch));
}
