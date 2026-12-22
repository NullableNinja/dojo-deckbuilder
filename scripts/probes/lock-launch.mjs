// Writes a lock position (tests/fixtures/mat-lock-positions.mjs, mat-clunky PR 3) as a launch request for the shots
// harness: `node scripts/probes/lock-launch.mjs staple out.json`, then `npm run shots -- --launch out.json ...`.
import { writeFileSync } from "node:fs";
import { LOCK_POSITIONS, lockLaunch } from "../../tests/fixtures/mat-lock-positions.mjs";

const [name, out] = process.argv.slice(2);
if (!LOCK_POSITIONS[name] || !out) throw new Error(`usage: node scripts/probes/lock-launch.mjs ${Object.keys(LOCK_POSITIONS).join("|")} FILE`);
writeFileSync(out, `${JSON.stringify(lockLaunch(name), null, 2)}\n`);
