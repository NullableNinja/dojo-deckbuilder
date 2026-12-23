// Corporate Ladder difficulty measure (npm run ladder:measure). Plays whole runs on the REAL app model: Standing Orders
// decide every step (app/ladder/ladder-orders.ts through app/mat/auto-continue.ts chainStep) and every bout, grudge matches
// included, is played on the engine by app/ladder/ladder-bout.ts autoBattle, the same function auto-continue uses in the
// browser. Orders: each row's default, the chosen Auto style, no stop toggles (nothing asks), handFloor = every floor
// (no new-ground stops), Timesheet never full. Fighters rotate through every fighter; seeds are fixed per run index,
// so every style meets the same fighters on the same seeds. Runs are spread over worker threads.
//
// Usage: node --experimental-strip-types scripts/measure/ladder-measure.mjs [--runs=60] [--styles=balanced,defensive,offensive]
//          [--seed=1] [--workers=N] [--json=out.json] [--no-bands] [--grade=N]
// --grade=N climbs every run at Pay Grade N (engine/ladder/pay-grades.mjs: its run fields, bout twists and table); the
// pass band is the ungraded Ladder's, so a graded measure never checks it.
// Exit 1 when balanced lands outside its band (BANDS below) or a run got stuck, unless --no-bands.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import autoStylesJson from "../../content/auto-styles.json" with { type: "json" };
import autoModeFloors from "../../content/auto-mode-floors.json" with { type: "json" };

const SELF = fileURLToPath(import.meta.url);
/** Pass-rate bands, by style: the default style's is the Ladder's band in content/auto-mode-floors.json (`runs.ladder`). */
export const BANDS = { [autoStylesJson.default]: autoModeFloors.runs.ladder.band };
const DAY0 = Date.UTC(2026, 11, 1, 8);

/** A stable 32-bit seed for run `index` under base seed `base` (the same for every style). */
export function seedFor(base, index) {
  let h = (Math.imul(base ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(index + 1, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) || 1;
}

let model = null;
async function loadModel() {
  if (model) return model;
  const ft = await import("../../app/ladder/ladder-run.ts");
  const orders = await import("../../app/ladder/ladder-orders.ts");
  const chain = await import("../../app/mat/auto-continue.ts");
  const bout = await import("../../app/ladder/ladder-bout.ts");
  const kit = await import("../../app/ladder/run-kit.ts");
  const { withEdition } = await import("../../app/play/editions.ts");
  const grades = await import("../../engine/ladder/pay-grades.mjs");
  const config = (await import("../../content/field-test.json", { with: { type: "json" } })).default;
  const tradeOf = new Map(config.halfFloorShape.layouts.map((layout) => [layout.id, layout.trade]));
  model = { ft, orders, chain, bout, kit, withEdition, tradeOf, grades };
  return model;
}

/** Play one whole run on Standing Orders in `style`. Returns its record (plain data, safe to post between threads). */
export async function measureRun({ style, index, base = 1, grade = 0 }) {
  const { ft, orders: lo, chain, bout, kit, withEdition, tradeOf, grades } = await loadModel();
  const started = performance.now();
  const seed = seedFor(base, index);
  const fighterId = kit.FIGHTERS[(index + base) % kit.FIGHTERS.length];
  const now = new Date(DAY0 + (index % 31) * 86_400_000).toISOString();
  const orders = lo.defaultOrders(style);
  orders.stops = Object.fromEntries(Object.keys(orders.stops).map((id) => [id, false]));
  for (const row of lo.AUTO_CONTINUE.orders) if (orders.choices[row.id] === "ask") orders.choices[row.id] = row.options.find((option) => option.id !== "ask").id;
  let run = chain.startChain(grade ? { ...ft.newRun(fighterId, seed, now), ...grades.gradeRunPatch(grade) } : ft.newRun(fighterId, seed, now), orders);
  const context = { handFloor: ft.FLOORS.length, unpaid: false, ack: null };
  const rec = { style, index, seed, fighterId, notice: run.buildingNotice?.id ?? null, bouts: 0, paidBouts: 0, wins: 0, grudges: 0, grudgeWins: 0, cashEarned: 0, cashSpent: 0, bought: 0, sparesUsed: 0, steps: 0, lostAt: null, stuck: null, kinds: {} };
  let fought = null;
  const deps = {
    timesheetFull: () => false,
    fight(current, { style: boutStyle }) {
      const played = bout.autoBattle(current, { table: withEdition(grades.gradeTable({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, current.payGrade), "second-printing"), style: boutStyle, names: String });
      fought = played;
      return { won: played.won, hpAfter: played.hpAfter, opponentHpAfter: played.opponentHpAfter, opponentId: played.setup.opponentId, merit: null, unpaid: false, text: played.won ? "won" : "lost" };
    },
  };
  for (let guard = 0; guard < 3000; guard += 1) {
    const stop = ft.currentStop(run);
    const before = run;
    fought = null;
    const result = chain.chainStep(run, context, deps);
    run = result.run;
    rec.steps += 1;
    if (stop) rec.kinds[stop.kind] = (rec.kinds[stop.kind] ?? 0) + 1;
    const cash = (run.cash ?? 0) - (before.cash ?? 0);
    if (cash > 0) rec.cashEarned += cash; else rec.cashSpent -= cash;
    if (result.step.kind === "buy") rec.bought += 1;
    if (fought) {
      rec.bouts += 1;
      if (fought.won) rec.wins += 1;
      if (stop.kind === "rival") { rec.grudges += 1; if (fought.won) rec.grudgeWins += 1; } else rec.paidBouts += 1;
      if ((run.spares ?? 0) < (before.spares ?? 0)) rec.sparesUsed += 1;
      if (run.status === "lost") rec.lostAt = { floor: stop.floor + 1, kind: stop.kind, segment: stop.segment };
    }
    if (run.status !== "active") break;
    if (result.stop && result.stop !== "spare-used") { rec.stuck = result.stop; break; }
    if (result.step.kind === "stop") { rec.stuck = result.step.reason; break; }
  }
  if (run.status === "active" && !rec.stuck) rec.stuck = "step-limit";
  const trades = (run.layouts ?? []).map((id) => tradeOf.get(id));
  rec.forkRepeats = trades.slice(1).filter((trade, i) => trade === trades[i]).length;
  rec.status = run.status;
  rec.floor = ft.floorReached(run);
  rec.events = new Set(run.eventsSeen ?? []).size;
  rec.maxHp = run.maxHp;
  rec.added = run.added.length;
  rec.equipment = run.equipment.length;
  rec.ms = Math.round(performance.now() - started);
  return rec;
}

const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const median = (list) => { if (!list.length) return 0; const s = [...list].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const fixed = (value, digits = 1) => value.toFixed(digits);

/** One style's row from its run records. */
export function summarize(records, floors = 7) {
  const passed = records.filter((rec) => rec.status === "won");
  const lost = records.filter((rec) => rec.status === "lost");
  const lossesByFloor = Array.from({ length: floors }, (_, i) => lost.filter((rec) => rec.lostAt?.floor === i + 1).length);
  const lossesByKind = {};
  for (const rec of lost) { const key = `${rec.lostAt?.kind}${rec.lostAt?.segment === "half" ? "(half)" : ""}`; lossesByKind[key] = (lossesByKind[key] ?? 0) + 1; }
  return {
    runs: records.length,
    pass: passed.length / Math.max(1, records.length),
    lossesByFloor,
    lossesByKind,
    medianFloor: median(records.map((rec) => rec.floor)),
    meanFloor: mean(records.map((rec) => rec.floor)),
    events: mean(records.map((rec) => rec.events)),
    eventsPassed: mean(passed.map((rec) => rec.events)),
    grudges: mean(records.map((rec) => rec.grudges)),
    grudgeWins: mean(records.map((rec) => rec.grudgeWins)),
    grudgeWinRate: records.reduce((s, r) => s + r.grudgeWins, 0) / Math.max(1, records.reduce((s, r) => s + r.grudges, 0)),
    cashEarned: mean(records.map((rec) => rec.cashEarned)),
    cashSpent: mean(records.map((rec) => rec.cashSpent)),
    bought: mean(records.map((rec) => rec.bought)),
    paidBoutsPassed: mean(passed.map((rec) => rec.paidBouts)),
    sparesUsed: mean(records.map((rec) => rec.sparesUsed)),
    maxHpEnd: mean(records.map((rec) => rec.maxHp)),
    forkRepeats: records.reduce((s, r) => s + r.forkRepeats, 0),
    stuck: records.filter((rec) => rec.stuck).map((rec) => `${rec.index}:${rec.stuck}`),
    msPerRun: mean(records.map((rec) => rec.ms)),
  };
}

function table(rows) {
  const lines = [
    "| Style | Runs | Pass | Lost F1/F2/F3/F4/F5/F6/F7 | Median floor (mean) | Events/run (passed) | Grudge fought / won | Per Diem earned / spent (buys) | Paid bouts, passed run | Spares used | Max HP at end | Fork trade repeats | s/run |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
  ];
  for (const [style, s] of rows) lines.push(`| ${style} | ${s.runs} | **${fixed(s.pass * 100)}%** | ${s.lossesByFloor.join(" / ")} | ${s.medianFloor} (${fixed(s.meanFloor)}) | ${fixed(s.events)} (${fixed(s.eventsPassed)}) | ${fixed(s.grudges, 2)} / ${fixed(s.grudgeWins, 2)} (${fixed(s.grudgeWinRate * 100, 0)}%) | ${fixed(s.cashEarned)} / ${fixed(s.cashSpent)} (${fixed(s.bought)}) | ${fixed(s.paidBoutsPassed)} (plan-2: 27) | ${fixed(s.sparesUsed, 2)} | ${fixed(s.maxHpEnd)} | ${s.forkRepeats} | ${fixed(s.msPerRun / 1000, 1)} |`);
  return lines.join("\n");
}

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((arg) => { const [key, value = "true"] = arg.replace(/^--/, "").split("="); return [key, value]; }));
  const runs = Number(args.runs ?? 60);
  const base = Number(args.seed ?? 1);
  const styles = String(args.styles ?? "balanced,defensive,offensive").split(",");
  const workers = Math.max(1, Math.min(Number(args.workers ?? availableParallelism()), runs * styles.length));
  const grade = Number(args.grade ?? 0);
  const jobs = styles.flatMap((style) => Array.from({ length: runs }, (_, index) => ({ style, index, base, grade })));
  const results = [];
  const started = performance.now();
  let next = 0;
  await Promise.all(Array.from({ length: workers }, () => new Promise((resolve, reject) => {
    const worker = new Worker(SELF, { workerData: { child: true } });
    const feed = () => { if (next < jobs.length) worker.postMessage(jobs[next++]); else worker.terminate().then(resolve); };
    worker.on("message", (rec) => { results.push(rec); if (!args.quiet) process.stderr.write(`\r${results.length}/${jobs.length} runs`); feed(); });
    worker.on("error", reject);
    worker.on("online", feed);
  })));
  const wall = (performance.now() - started) / 1000;
  process.stderr.write("\n");
  const rows = styles.map((style) => [style, summarize(results.filter((rec) => rec.style === style).sort((a, b) => a.index - b.index))]);
  console.log(`Corporate Ladder measure${grade ? ` at Pay Grade ${grade}` : ""}: ${runs} runs per style, base seed ${base}, ${workers} workers, ${fixed(wall, 0)} s wall.`);
  console.log(table(rows));
  for (const [style, s] of rows) console.log(`${style}: losses by stop ${JSON.stringify(s.lossesByKind)}${s.stuck.length ? `; STUCK ${s.stuck.join(", ")}` : ""}`);
  if (args.json) writeFileSync(args.json, JSON.stringify({ runs, base, workers, wall, rows: Object.fromEntries(rows), records: results }, null, 1));
  if (args["no-bands"] || grade) return;
  let failed = false;
  for (const [style, s] of rows) {
    const band = BANDS[style];
    if (band && (s.pass < band[0] || s.pass > band[1])) { console.error(`${style} pass ${fixed(s.pass * 100)}% is outside ${band[0] * 100}-${band[1] * 100}%`); failed = true; }
    if (s.stuck.length) { console.error(`${style}: ${s.stuck.length} runs stopped before the end`); failed = true; }
  }
  if (failed) process.exit(1);
}

if (!isMainThread && workerData?.child) parentPort.on("message", async (job) => parentPort.postMessage(await measureRun(job)));
else if (isMainThread && process.argv[1] === SELF) await main();
