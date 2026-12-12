// Engine regression fingerprint: the Second Printing fingerprint (engine/fingerprint.mjs: Quick Duel,
// Tag Team, Free-for-All and Boss Blitz, one digest each) over a fixed seed set. Use it before and after engine
// refactors to prove the game is unchanged; tests/engine/fingerprint.test.mjs pins the 8-game digests.
//   node scripts/measure/engine-regression-fingerprint.mjs [games=8] [out.json] [--table='{"balancedMarket":true}']
// --table plays every game at that table (engine table options); left out, the default table.
import { writeFile } from "node:fs/promises";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { secondPrintingFingerprint } from "../../engine/fingerprint.mjs";

const TABLE_FLAG = "--table=";
// The one printing there is (an older command line may still name it).
const EDITION_FLAG = "--edition=second-printing";
const args = process.argv.slice(2);
const unknown = args.filter((arg) => arg.startsWith("--") && !arg.startsWith(TABLE_FLAG) && arg !== EDITION_FLAG);
if (unknown.length) throw new Error(`Unknown option ${unknown.join(", ")} (the First Printing is retired: only the Second Printing has a fingerprint)`);
const positional = args.filter((arg) => !arg.startsWith("--"));
const table = JSON.parse(args.find((arg) => arg.startsWith(TABLE_FLAG))?.slice(TABLE_FLAG.length) ?? "null");
const games = Number(positional[0] ?? 8);
const out = positional[1] ?? null;
const summary = { edition: "second-printing", ...secondPrintingFingerprint(await loadSecondPrintingGameData(), { games, table }) };
if (out) await writeFile(out, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary));
