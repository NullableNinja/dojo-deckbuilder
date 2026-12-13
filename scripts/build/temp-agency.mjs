// The Temp Agency's staff roster (content/temp-agency.json; Former Employees, engine/ladder/ghost-staffing.mjs):
// seeded bot runs of the real Corporate Ladder, each filed as a ghost the way a player's own run is (its fighter, the
// cards it added, the floor it reached). Handles are dealt by the agent-name generator (content/agent-names.json).
// The runs play on Standing Orders through the same app model npm run ladder:measure uses, so the file is the same
// on every machine. The rules block is authored here and kept as is.
//
// Usage: node --experimental-strip-types --no-warnings scripts/build/temp-agency.mjs [--check]
//          [--measure=N]   also play N seeded runs with and without staff and print the pass rate and bout win rate
import { readFileSync, writeFileSync } from "node:fs";
import { seedFor } from "../measure/ladder-measure.mjs";

const FILE = new URL("../../content/temp-agency.json", import.meta.url);
const RULES = { firstFloor: 2, floorsPerRun: 2 };
/** Runs per fighter slot; base seed for the roster (never the measure's seeds). */
const ROSTER_RUNS = 28;
const ROSTER_BASE = 2900;
const DAY0 = Date.UTC(2026, 11, 1, 8);

const ft = await import("../../app/ladder/ladder-run.ts");
const lo = await import("../../app/ladder/ladder-orders.ts");
const chain = await import("../../app/mat/auto-continue.ts");
const bout = await import("../../app/ladder/ladder-bout.ts");
const kit = await import("../../app/ladder/run-kit.ts");
const { withEdition } = await import("../../app/play/editions.ts");
const { agentNameFor } = await import("../../app/platform/agent-name.ts");
const staffing = await import("../../engine/ladder/ghost-staffing.mjs");
const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");

/** Play one whole run on balanced Standing Orders; `staff` (optional) is laid on the run first. */
function playRun({ seed, fighterId, index, staff = null }) {
  const orders = lo.defaultOrders("balanced");
  orders.stops = Object.fromEntries(Object.keys(orders.stops).map((id) => [id, false]));
  for (const row of lo.AUTO_CONTINUE.orders) if (orders.choices[row.id] === "ask") orders.choices[row.id] = row.options.find((option) => option.id !== "ask").id;
  const fresh = ft.newRun(fighterId, seed, new Date(DAY0 + (index % 31) * 86_400_000).toISOString());
  let run = chain.startChain(staff ? { ...fresh, staff: staff(fresh) } : fresh, orders);
  const context = { handFloor: ft.FLOORS.length, unpaid: false, ack: null };
  const fights = [];
  const deps = {
    timesheetFull: () => false,
    fight(current, { style }) {
      const played = bout.autoBattle(current, { table: TABLE, style, names: String });
      fights.push({ stop: current.stop, won: played.won, staffed: Boolean(played.setup.staffedBy) });
      return { won: played.won, hpAfter: played.hpAfter, opponentHpAfter: played.opponentHpAfter, opponentId: played.setup.opponentId, merit: null, unpaid: false, text: "" };
    },
  };
  for (let guard = 0; guard < 3000 && run.status === "active"; guard += 1) {
    const result = chain.chainStep(run, context, deps);
    run = result.run;
    if ((result.stop && result.stop !== "spare-used") || result.step.kind === "stop") break;
  }
  return { run, fights };
}

function roster() {
  const staff = [];
  for (let index = 0; index < ROSTER_RUNS; index += 1) {
    const seed = seedFor(ROSTER_BASE, index);
    const fighterId = kit.FIGHTERS[(index * 7) % kit.FIGHTERS.length];
    const { run } = playRun({ seed, fighterId, index });
    if (run.status === "active") continue;
    const floor = ft.floorReached(run);
    if (floor < RULES.firstFloor) continue;
    staff.push({ handle: agentNameFor(seed).name, fighter: fighterId, deck: run.added.slice(0, 40), floor, seed });
  }
  return staffing.legalGhosts(staff).sort((a, b) => a.floor - b.floor || a.seed - b.seed);
}

function measure(runs) {
  const rows = { off: { passed: 0, bouts: 0, wins: 0 }, on: { passed: 0, bouts: 0, wins: 0, staffed: 0, staffedWins: 0 } };
  for (let index = 0; index < runs; index += 1) {
    const seed = seedFor(1, index);
    const fighterId = kit.FIGHTERS[(index + 1) % kit.FIGHTERS.length];
    for (const mode of ["off", "on"]) {
      const staff = mode === "on" ? (fresh) => staffing.staffRun({ seed, fighterId, stops: ft.stopsFor(fresh) }) : null;
      const { run, fights } = playRun({ seed, fighterId, index, staff });
      const row = rows[mode];
      if (run.status === "won") row.passed += 1;
      row.bouts += fights.length; row.wins += fights.filter((fight) => fight.won).length;
      if (mode === "on") { row.staffed += fights.filter((fight) => fight.staffed).length; row.staffedWins += fights.filter((fight) => fight.staffed && fight.won).length; }
    }
  }
  const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : "-");
  console.log(`runs ${runs} (balanced orders, seeds as ladder:measure --seed=1)`);
  console.log(`no staff:   pass ${pct(rows.off.passed, runs)}, bouts won ${pct(rows.off.wins, rows.off.bouts)} of ${rows.off.bouts}`);
  console.log(`with staff: pass ${pct(rows.on.passed, runs)}, bouts won ${pct(rows.on.wins, rows.on.bouts)} of ${rows.on.bouts}; staffed bouts won ${pct(rows.on.staffedWins, rows.on.staffed)} of ${rows.on.staffed}`);
}

const args = process.argv.slice(2);
const measureArg = args.find((arg) => arg.startsWith("--measure="));
if (measureArg) measure(Number(measureArg.split("=")[1]));
else {
  const comment = "The Temp Agency (Former Employees, engine/ladder/ghost-staffing.mjs): seeded staff ghosts on Corporate Ladder floors. Generated by scripts/build/temp-agency.mjs from seeded bot runs of the real Ladder; do not edit `staff` by hand. `rules`: a run staffs at most floorsPerRun floors (your own former employees first), never below firstFloor; only a floor's first plain bout is staffed.";
  const text = `${JSON.stringify({ $comment: comment, version: 1, rules: RULES, staff: roster() }, null, 2)}\n`;
  if (args.includes("--check")) {
    const same = readFileSync(FILE, "utf8") === text;
    console.log(same ? "content/temp-agency.json is current" : "content/temp-agency.json is stale: run npm run temp-agency:build");
    process.exitCode = same ? 0 : 1;
  } else { writeFileSync(FILE, text); console.log("wrote content/temp-agency.json"); }
}
