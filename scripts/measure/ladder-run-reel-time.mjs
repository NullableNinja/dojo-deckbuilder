// How long a whole Ladder run's reels play on auto-continue (owner-path pass #6): seeded runs on the default Standing
// Orders, the big moments off and every other handoff pressed through, each bout's reel timed as the reel times it
// (scripts/measure/reel-seconds.mjs's formula: the face-off, every beat's hold, the K.O. hold), summed per run, then
// read at the chain's 2x and 4x. "Before" is the same bouts at the flat beat lengths before #411. Seeded and pure.
//
//   node --experimental-strip-types --import ./tests/helpers/tsx-hooks.mjs scripts/measure/ladder-run-reel-time.mjs [runs=24]
import "../../tests/equivalence/base-roster-pin.mjs"; // first: the roster the digests use
const { autoBattle } = await import("../../app/ladder/ladder-bout.ts");
const { newRun, FLOORS } = await import("../../app/ladder/ladder-run.ts");
const { AUTO_CONTINUE, defaultOrders } = await import("../../app/ladder/ladder-orders.ts");
const { chainStep, startChain } = await import("../../app/mat/auto-continue.ts");
const { TABLE } = await import("../../app/ladder/ladder-fighters.ts");
const { reelBeatMs } = await import("../../app/mat/reel-timing.ts");
const { KO_HOLD_MS } = await import("../../app/mat/impact.ts");
/** The flat beat lengths before #411 (every status and promotion its own beat). */
const FLAT_BEAT_MS_BEFORE_411 = { attack: 1050, promotion: 900, status: 950, finish: 0, break: 450 };
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-004", "DDB-CHR-CORE-006", "DDB-CHR-CORE-011", "DDB-CHR-CORE-020", "DDB-CHR-CORE-030"];

/** A reel's seconds at 1x, as it plays now and at the flat beat lengths before #411. */
function reelSeconds(reel) {
  const { beats, maxHp } = reel;
  const knockout = beats.at(-1)?.kind === "finish" && /knockout/.test(beats.at(-1).reason);
  const now = 700 + beats.reduce((sum, beat, index) => sum + reelBeatMs(beat, beats[index + 1], maxHp), 0) + (knockout ? KO_HOLD_MS : 0);
  const before = 700 + beats.flatMap((beat) => [...(beat.folded ?? []), beat]).reduce((sum, beat) => sum + FLAT_BEAT_MS_BEFORE_411[beat.kind], 0);
  return { now: now / 1000, before: before / 1000 };
}

/** The default orders with the run's big moments (a floor boss, a rare find) off, so nothing waits for a hand. */
function handsOffOrders() {
  const orders = defaultOrders();
  for (const row of AUTO_CONTINUE.stops) if (row.bigMoment) orders.stops[row.id] = false;
  return orders;
}

/** One whole seeded run on orders, pressing on through every handoff: its reels' seconds at 1x and its bouts. */
function playRun(fighter, seed) {
  const total = { now: 0, before: 0, bouts: 0 };
  const fight = (run, { style }) => {
    const bout = autoBattle(run, { table: TABLE, style, names: String });
    const seconds = reelSeconds(bout.reel);
    total.now += seconds.now; total.before += seconds.before; total.bouts += 1;
    return { won: bout.won, hpAfter: bout.hpAfter, opponentHpAfter: bout.opponentHpAfter, opponentId: bout.setup.opponentId, text: "bout", merit: null, unpaid: false };
  };
  let run = startChain(newRun(fighter, seed, "2026-12-11T08:00:00Z"), handsOffOrders());
  let reason = null;
  let acknowledged = null;
  for (let step = 0; step < 600 && reason !== "run-over"; step += 1) {
    ({ run, stop: reason } = chainStep(run, { handFloor: FLOORS.length, unpaid: false, ack: acknowledged }, { timesheetFull: () => false, fight }));
    acknowledged = reason ? run.stop : null;
  }
  return { ...total, won: run.status === "won" };
}

const count = Number(process.argv[2] ?? 24);
const runs = Array.from({ length: count }, (_, index) => playRun(FIGHTERS[index % FIGHTERS.length], 1000 + index * 7919));
const mean = (key) => runs.reduce((sum, run) => sum + run[key], 0) / runs.length;
const ordered = runs.map((run) => run.now).sort((a, b) => a - b);
const minutes = (seconds, rate) => +(seconds / 60 / rate).toFixed(2);
console.log(JSON.stringify({
  runs: runs.length, wonRuns: runs.filter((run) => run.won).length, boutsPerRun: +mean("bouts").toFixed(1),
  minutesAt1x: { before: minutes(mean("before"), 1), now: minutes(mean("now"), 1) },
  minutesAt2x: { before: minutes(mean("before"), 2), now: minutes(mean("now"), 2), nowMedian: minutes(ordered[Math.floor(runs.length / 2)], 2), nowLongest: minutes(ordered.at(-1), 2) },
  minutesAt4x: { now: minutes(mean("now"), 4) },
  secondsPerBoutAt2x: +(mean("now") / mean("bouts") / 2).toFixed(1), nowOverBefore: +(mean("now") / mean("before")).toFixed(2),
}, null, 1));
