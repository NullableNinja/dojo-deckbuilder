// A saved Ladder run standing on a Floor 5 elite (Floors 5-7 are master), for the top-level line's screenshots.
import "/home/user/dojo-deckbuilder/tests/equivalence/base-roster-pin.mjs";
const L = await import(process.cwd() + "/engine/ladder/run.mjs");
for (let seed = 1; seed < 200; seed += 1) {
  const run = L.newRun("DDB-CHR-CORE-004", seed, "2026-12-14T08:00:00Z");
  const index = L.stopsFor(run).findIndex((stop) => stop.kind === "elite" && stop.floor === 4);
  if (index < 0) continue;
  const here = { ...run, stop: index };
  if (!L.boutSetup(here).topLevel) continue;
  process.stdout.write(JSON.stringify(here));
  break;
}
