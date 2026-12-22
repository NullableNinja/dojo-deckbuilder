// "Ask me on boons" measure (x-factor proposal 8; docs/decisions/ladder-ask-on-boons.md). Two numbers, no new tracking:
// the share of runs with at least one hand pick, and the run completion rate.
//
// 1. Seeded simulation (the default): whole runs on Standing Orders with real engine bouts (app/ladder/ladder-bout.ts
//    autoBattle, as app/mat/use-auto-continue.ts plays them), once with the switch off and once on. With it on, every
//    boon is handed back and the player picks what the orders would have taken (today's orders: the switch off), through
//    the page's own take (takeByHand). Same picks, same run: completion must not move.
// 2. --save FILE: the records a device already keeps, as a JSON map of localStorage keys to values. Completion comes from
//    the Ladder record's `best` (runsFinished, runsWon) and the career's `field-run:` receipts; hand picks from the saved
//    run's `directedStops` (fileDirectedChoice writes one per stop chosen by hand). Only the latest run is saved, so the
//    hand-pick share a device can show covers that run alone.
//
// Usage: node --experimental-strip-types --no-warnings scripts/measure/ladder-ask-on-boons.mjs [--runs=40] [--seed=1]
//          [--save=localStorage.json]
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { currentStop, FLOORS, newRun, offersFor, passStop, rerollOffers, stopsFor, takeByHand } from "../../app/ladder/ladder-run.ts";
import { AUTO_CONTINUE, decide, defaultOrders } from "../../app/ladder/ladder-orders.ts";
import { chainStep, startChain } from "../../app/mat/auto-continue.ts";
import { FIELD_TEST_KEY } from "../../app/ladder/ladder-status.ts";
import { CAREER_KEY } from "../../app/career/career.ts";
import { seedFor } from "./ladder-measure.mjs";

/** The switch: the stops row that asks at every boon (content/field-test.json autoContinue.stops, `askAt`). */
export const ASK_ON_BOONS = AUTO_CONTINUE.stops.find((row) => row.askAt === "boon").id;
const CONTEXT = { handFloor: FLOORS.length, unpaid: false };
const DAY0 = "2026-12-01T08:00:00Z";

/** Today's default orders with the switch on or off. */
export const ordersWith = (on) => { const orders = defaultOrders(); return { ...orders, stops: { ...orders.stops, [ASK_ON_BOONS]: on } }; };

/**
 * Steps the chain until the run ends or the switch hands a boon back. Any other handoff (HP below the line, a Spare
 * Uniform) is pressed on through, as the stop card's Auto-continue does. `boons`: every boon stop the chain stood on.
 */
export function playOn(run, fight) {
  const deps = { timesheetFull: () => false, fight };
  let reason = null;
  let ack = null;
  const boons = new Set();
  for (let step = 0; step < 3000; step += 1) {
    if (run.status === "active" && currentStop(run)?.kind === "boon") boons.add(run.stop);
    ({ run, stop: reason } = chainStep(run, { ...CONTEXT, ack }, deps));
    if (reason === "run-over" || reason === ASK_ON_BOONS) return { run, reason, boons: [...boons] };
    ack = reason ? run.stop : null;
  }
  throw new Error(`run ${run.id} never ended`);
}

/** At a boon handed back: the player picks what the orders would have taken, through the page's own calls. */
export function pickAsTheOrdersWould(run) {
  const orders = ordersWith(false);
  for (let tries = 0; tries < 4; tries += 1) {
    const step = decide(run, orders, { ...CONTEXT, timesheetFull: false, ack: run.stop });
    if (step.kind === "take") return takeByHand(run, offersFor(run)[step.index]);
    if (step.kind === "pass") return passStop(run);
    if (step.kind !== "reroll") throw new Error(`at a boon the orders chose "${step.kind}"`);
    run = rerollOffers(run);
  }
  throw new Error("the orders never settled on a boon");
}

/** A whole run with the switch on, every boon answered by hand: the run, and the stops it halted at. */
export function askingRun(fresh, fight) {
  const orders = ordersWith(true);
  let run = startChain(fresh, orders);
  const halts = [];
  for (;;) {
    const handed = playOn(run, fight);
    if (handed.reason !== ASK_ON_BOONS) return { run: handed.run, halts };
    halts.push(handed.run.stop);
    run = startChain(pickAsTheOrdersWould(handed.run), orders);
  }
}

/** The run as play left it, without what only orders and hand picks write (their log, their copy, the choices filed). */
export const played = ({ orders, orderLog, autoContinue, directedStops, directedChoiceTimes, ...rest }) => rest;

/** One seeded run both ways. `fight` plays a bout (the measure's: the real engine). */
export function measurePair(fresh, fight) {
  const auto = playOn(startChain(fresh, ordersWith(false)), fight);
  const asked = askingRun(fresh, fight);
  return {
    auto: auto.run.status, asked: asked.run.status, boons: auto.boons.length, halts: asked.halts.length,
    handPicks: (asked.run.directedStops ?? []).length, same: JSON.stringify(played(asked.run)) === JSON.stringify(played(auto.run)),
  };
}

/** The real engine's bout, as auto-continue plays it in the browser. */
async function engineFight() {
  const { autoBattle } = await import("../../app/ladder/ladder-bout.ts");
  const { withEdition } = await import("../../app/play/editions.ts");
  const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
  return (run, { style }) => {
    const bout = autoBattle(run, { table, style, names: String });
    return { won: bout.won, hpAfter: bout.hpAfter, opponentHpAfter: bout.opponentHpAfter, opponentId: bout.setup.opponentId, merit: null, unpaid: false, text: bout.won ? "won" : "lost" };
  };
}

const share = (count, of) => (of ? `${count}/${of} (${Math.round((count / of) * 1000) / 10}%)` : "n/a");

async function simulate({ runs, base }) {
  const { FIGHTERS } = await import("../../app/ladder/run-kit.ts");
  const fight = await engineFight();
  const rows = Array.from({ length: runs }, (_, index) => measurePair(newRun(FIGHTERS[(index + base) % FIGHTERS.length], seedFor(base, index), DAY0), fight));
  const won = (key) => rows.filter((row) => row[key] === "won").length;
  console.log(`Seeded simulation: ${runs} runs (base seed ${base}), default orders, real engine bouts.`);
  console.log(`  completion, switch off:          ${share(won("auto"), runs)}`);
  console.log(`  completion, switch on (same pick): ${share(won("asked"), runs)}`);
  console.log(`  runs identical both ways:        ${share(rows.filter((row) => row.same).length, runs)}`);
  console.log(`  runs with at least one hand pick: off 0/${runs} (0%), on ${share(rows.filter((row) => row.halts > 0).length, runs)}`);
  console.log(`  boons walked ${rows.reduce((sum, row) => sum + row.boons, 0)}, halts ${rows.reduce((sum, row) => sum + row.halts, 0)}, takes filed by hand ${rows.reduce((sum, row) => sum + row.handPicks, 0)}`);
  if (rows.some((row) => !row.same || row.boons !== row.halts)) process.exitCode = 1;
}

/** What a device's own records say: completion from the Ladder record and the receipts, hand picks from the saved run. */
export function fromRecords(storage) {
  const parse = (key) => { try { return JSON.parse(storage[key] ?? "null"); } catch { throw new Error(`${key} is not JSON`); } };
  const ladder = parse(FIELD_TEST_KEY) ?? { run: null, best: {} };
  const receipts = (parse(CAREER_KEY)?.data?.receipts ?? []).filter((receipt) => String(receipt.matchId).startsWith("field-run:"));
  const run = ladder.run;
  const handStops = run ? (run.directedStops ?? []) : [];
  const boonPicks = run ? handStops.filter((index) => stopsFor(run)[index]?.kind === "boon").length : 0;
  return {
    runsFinished: ladder.best?.runsFinished ?? 0, runsWon: ladder.best?.runsWon ?? 0,
    receipts: receipts.length, receiptWins: receipts.filter((receipt) => receipt.result === "win").length,
    lastRun: run ? { onOrders: Boolean(run.orders), handPicks: handStops.length, boonPicks, status: run.status } : null,
  };
}

function report(file) {
  const found = fromRecords(JSON.parse(readFileSync(resolve(file), "utf8")));
  console.log(`Records in ${file}:`);
  console.log(`  completion (Ladder record best): ${share(found.runsWon, found.runsFinished)}`);
  console.log(`  completion (field-run receipts, runs that cleared a floor): ${share(found.receiptWins, found.receipts)}`);
  console.log(found.lastRun ? `  saved run: ${found.lastRun.status}, ${found.lastRun.onOrders ? "on orders" : "by hand"}, ${found.lastRun.handPicks} hand picks (${found.lastRun.boonPicks} at boons)` : "  no saved run");
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const arg = (name, fallback) => process.argv.find((entry) => entry.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
  const save = arg("save", null);
  if (save) report(save);
  else await simulate({ runs: Number(arg("runs", 40)), base: Number(arg("seed", 1)) });
}
