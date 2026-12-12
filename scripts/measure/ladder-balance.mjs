// Corporate Ladder balance simulator (npm run ladder:balance; docs/ladder-balance.md). Plays whole Ladder runs on the
// REAL app model, like scripts/measure/ladder-measure.mjs: Standing Orders (app/ladder/ladder-orders.ts decide, through
// app/mat/auto-continue.ts chainStep) make every non-bout choice, and every bout is a real engine bout on the Second
// Printing (the run's printing), set up by app/ladder/ladder-run.ts boutSetup. What this adds to ladder:measure:
//
// - Players. `hand` (your seat at Master: a careful player fighting by hand), `novice` (your seat at Certified: a
//   first-time player fighting by hand), and `auto-<style>` (your seat on that Auto style's Ladder habits, as
//   auto-continue fights). Every player makes its non-bout choices on Standing Orders in its style (balanced for the
//   hand players).
// - Routes at a fork: `orders` (the default order), `quiet`, `fight` (the lane tagged fight/risk) and `random`.
// - Per-floor numbers: reached and cleared, bout win rate and HP lost per bout (as a share of Max HP), and the build
//   at each floor's door (Max HP, cards added, Equipment, Focus) against the floor's opponent HP: the snowball.
// - Merit and time: Merit per run and per hour by hand (100 a win / 40 a loss x difficulty x the field-test effort 1.5,
//   plus the run commendation; packs.json earnRules) and on Auto (x 0.6, no effort); a hand bout takes 9 minutes x its
//   rounds / 5.8 (the progression model's phone figure), a grudge reel 1 minute, any other stop 20 seconds.
// - Whether choices matter: `--cf=N` replays N runs once per fork and per incident with the other choice taken, and
//   counts how often that changes whether the run passes (or the floor it reaches).
//
// Usage: node --experimental-strip-types --no-warnings scripts/measure/ladder-balance.mjs [--runs=100]
//          [--players=novice,hand,auto-balanced,auto-defensive,auto-offensive] [--routes=orders]
//          [--seed=1] [--workers=N] [--cf=0] [--json=out.json] [--md]
// Exit 1 when a target (TARGETS below) misses, unless --no-targets.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const DAY0 = Date.UTC(2026, 11, 1, 8);

/**
 * The targets (docs/ladder-balance.md). Owner: "Go easier like a Capybara Go run feels". `firstClear`: the pass rate
 * of the first-time players (novice and hand, pooled, on the default route). `autoClear`: each Auto style on the
 * default route. `floorShare`: no floor ends more than this share of the runs that reach it (pooled, every player).
 * `lateThreat`: Floors 6-7 still end at least this share of pooled runs. `deadRuns`: at most this share of pooled
 * runs end on Floors 1-2.
 */
export const TARGETS = { firstClear: [0.5, 0.7], autoClear: [0.5, 0.75], floorShare: 0.22, lateThreat: 0.04, deadRuns: 0.12 };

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
  const lo = await import("../../app/ladder/ladder-orders.ts");
  const chain = await import("../../app/mat/auto-continue.ts");
  const kit = await import("../../app/ladder/run-kit.ts");
  const styles = await import("../../app/mat/auto-styles.ts");
  const { withEdition } = await import("../../app/play/editions.ts");
  const { EngineSession } = await import("../../app/mat/engine-session.ts");
  const { coachedPolicy, difficultyPolicy } = await import("../../engine/bots/difficulty.mjs");
  const packs = (await import("../../content/packs.json", { with: { type: "json" } })).default;
  const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
  model = { ft, lo, chain, kit, styles, table, EngineSession, coachedPolicy, difficultyPolicy, earn: packs.earnRules };
  return model;
}

/** Your seat's policy for a player: Master or Certified by hand, or an Auto style on its Ladder habits. */
function policyFor(player) {
  const { styles, coachedPolicy, difficultyPolicy } = model;
  if (player === "hand") return difficultyPolicy("master");
  if (player === "novice") return difficultyPolicy("certified");
  const style = styles.autoStyleById(player.replace(/^auto-/, ""));
  return coachedPolicy(styles.AUTO_STYLES.base, styles.ladderHabitsOf(style), { peeksAtHand: styles.AUTO_STYLES.peeksAtHand });
}
const styleOf = (player) => (player.startsWith("auto-") ? player.slice(5) : "balanced");

/** One engine bout at the run's current stop (the same setup and seat split as app/ladder/ladder-bout.ts autoBattle). */
function playBout(run, player) {
  const { ft, EngineSession, difficultyPolicy, table } = model;
  const setup = ft.boutSetup(run);
  const mine = policyFor(player);
  const theirs = difficultyPolicy(setup.difficulty);
  const seatOf = (game) => (game.pendingChoice ? game.pendingChoice.playerId : game.activePlayer);
  const policy = {
    chooseAction: (game, legal) => (seatOf(game) === 0 ? mine : theirs).chooseAction(game, legal),
    chooseChoice: (game, pending) => (pending.playerId === 0 ? mine : theirs).chooseChoice(game, pending),
  };
  const session = new EngineSession({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], humanSeats: [], rulesVersion: "field-test", table, difficulty: setup.difficulty, position: setup.position, event: setup.event }, policy);
  const game = session.game;
  const opponentStart = game.players[1].hp;
  for (let guard = 0; guard < 3000 && game.winner === null; guard += 1) session.stepBots(200);
  return { won: game.winner === 0, hpAfter: game.players[0].hp, opponentHpAfter: Math.max(0, game.players[1].hp), opponentId: setup.opponentId, rounds: game.round, difficulty: setup.difficulty, opponentStart };
}

/** The lane a route policy takes at a fork (null: leave it to the orders). */
function routeLane(run, route, rng) {
  const fork = model.ft.forkFor(run);
  if (!fork || route === "orders") return null;
  if (route === "random") return fork.lanes[Math.floor(rng() * fork.lanes.length)].id;
  const tagged = (tags) => fork.lanes.find((lane) => tags.some((tag) => lane.tags.includes(tag)));
  return (route === "fight" ? tagged(["fight", "risk"]) : tagged(["quiet"]))?.id ?? fork.lanes[0].id;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The orders a player walks on: its style's defaults, nothing asks, every stop toggle off. */
function ordersFor(player, route) {
  const { lo } = model;
  const orders = lo.defaultOrders(styleOf(player));
  orders.stops = Object.fromEntries(Object.keys(orders.stops).map((id) => [id, false]));
  for (const row of lo.AUTO_CONTINUE.orders) if (orders.choices[row.id] === "ask") orders.choices[row.id] = row.options.find((option) => option.id !== "ask").id;
  if (route === "quiet") orders.choices.fork = "quiet";
  return orders;
}

/** Merit a bout pays (packs.json earnRules): by hand with the field-test effort, on Auto at the auto-battle share. */
function boutMerit(bout, kind, byHand) {
  if (kind === "rival") return 0;
  const { earn } = model;
  const base = (bout.won ? earn.matchResults.win.merit : earn.matchResults.loss.merit) * (earn.difficultyMeritMultipliers[bout.difficulty] ?? 1);
  if (bout.rounds < earn.eligibility.minimumCompletedRounds) return 0;
  return byHand ? base * (earn.eventMeritMultipliers["field-test"] ?? 1) : base * 0.6;
}

/**
 * Walk a run from `run` to its end. `flip`: at decision number `flip.at` (counting forks and incidents), take the
 * other choice. Returns the record.
 */
function walk(start, { player, route, seed, flip = null, decisions = null }) {
  const { ft, lo, chain } = model;
  const rng = mulberry(seed ^ 0x5bd1e995);
  const context = { handFloor: ft.FLOORS.length, unpaid: false, ack: null };
  let run = start;
  const byHand = !player.startsWith("auto-");
  const rec = { bouts: 0, wins: 0, grudges: 0, grudgeWins: 0, steps: 0, minutes: 0, merit: 0, lostAt: null, stuck: null, floors: [], fights: [] };
  let floorSeen = -1;
  let decision = 0;
  for (let guard = 0; guard < 3000; guard += 1) {
    const stop = ft.currentStop(run);
    if (!stop) break;
    if (stop.floor !== floorSeen && stop.segment !== "half") {
      floorSeen = stop.floor;
      rec.floors[stop.floor] = { hp: run.hp, maxHp: run.maxHp, focus: run.focus, equipment: run.equipment.length, added: run.added.length, removed: run.removed.length, opponentHp: ft.FLOORS[stop.floor].opponentHp };
    }
    const before = run;
    const resolver = ft.resolverOf(stop.kind);
    let step = null;
    if (resolver === "route" || resolver === "incident") {
      const index = decision++;
      let natural = null;
      if (resolver === "route") { const lane = routeLane(run, route, rng); natural = lane ? { kind: "lane", lane } : lo.decide(run, run.orders, { ...context, timesheetFull: false }); }
      else natural = lo.decide(run, run.orders, { ...context, timesheetFull: false });
      if (decisions) decisions.push({ at: index, kind: resolver, run: before, natural });
      if (flip && flip.at === index) {
        if (natural.kind === "lane") natural = { kind: "lane", lane: natural.lane === "a" ? "b" : "a" };
        else if (natural.kind === "incident") {
          const choices = ft.incidentFor(run)?.choices ?? [];
          const others = choices.map((choice, i) => ({ choice, i })).filter(({ choice, i }) => i !== natural.index && !choice.disabled);
          if (others.length) natural = { kind: "incident", index: others[0].i };
        }
      }
      step = natural;
    }
    if (step && step.kind !== "stop" && step.kind !== "fight") {
      run = lo.applyStep(run, step);
      rec.steps += 1;
      rec.minutes += 1 / 3;
    } else {
      let fought = null;
      const result = chain.chainStep(run, context, { timesheetFull: () => false, fight(current) { fought = playBout(current, player); return { ...fought, merit: null, unpaid: false, text: "" }; } });
      run = result.run;
      rec.steps += 1;
      if (fought) {
        rec.bouts += 1;
        if (fought.won) rec.wins += 1;
        const lostShare = (before.hp - fought.hpAfter) / before.maxHp;
        rec.fights.push({ floor: stop.floor, kind: stop.kind, won: fought.won, lostShare, rounds: fought.rounds, oppHp: fought.opponentStart, hpIn: before.hp / before.maxHp });
        if (stop.kind === "rival") { rec.grudges += 1; if (fought.won) rec.grudgeWins += 1; rec.minutes += 1; }
        else rec.minutes += byHand ? 9 * fought.rounds / 5.8 : 0;
        rec.merit += boutMerit(fought, stop.kind, byHand);
        if (run.status === "lost") rec.lostAt = { floor: stop.floor + 1, kind: stop.kind, half: stop.segment === "half" };
      } else rec.minutes += 1 / 3;
      if (run.status !== "active") break;
      if (result.stop && result.stop !== "spare-used") { rec.stuck = result.stop; break; }
      if (result.step.kind === "stop") { rec.stuck = result.step.reason; break; }
    }
    if (run.status !== "active") break;
  }
  if (run.status === "active" && !rec.stuck) rec.stuck = "step-limit";
  rec.status = run.status;
  rec.floor = ft.floorReached(run);
  const cleared = run.status === "won" ? ft.FLOORS.length : rec.floor - 1;
  const rules = model.earn.fieldTestRun;
  const commendation = cleared * rules.meritPerFloorCleared + (run.status === "won" ? rules.pass.merit : 0);
  rec.merit += byHand ? commendation : commendation * 0.6;
  rec.maxHp = run.maxHp;
  rec.added = run.added.length;
  rec.equipment = run.equipment.length;
  return rec;
}

export async function simulateRun({ player, route, index, base = 1, cf = false }) {
  await loadModel();
  const { ft, kit, chain } = model;
  const started = performance.now();
  const seed = seedFor(base, index);
  const fighterId = kit.FIGHTERS[(index + base) % kit.FIGHTERS.length];
  const now = new Date(DAY0 + (index % 31) * 86_400_000).toISOString();
  const start = chain.startChain(ft.newRun(fighterId, seed, now), ordersFor(player, route));
  const decisions = cf ? [] : null;
  const rec = walk(start, { player, route, seed, decisions });
  Object.assign(rec, { player, route, index, seed, fighterId });
  if (cf) {
    rec.flips = [];
    for (const point of decisions) {
      // Replay from the decision itself with the other choice (the run state carries everything a walk reads).
      const alt = walk(point.run, { player, route, seed: seed + point.at, flip: { at: 0 } });
      rec.flips.push({ kind: point.kind, floor: ft.currentStop(point.run)?.floor ?? 0, passChanged: (alt.status === "won") !== (rec.status === "won"), floorDelta: alt.floor - rec.floor });
    }
  }
  rec.ms = Math.round(performance.now() - started);
  return rec;
}

// ---------- Summaries ----------
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const pct = (value, digits = 0) => `${(value * 100).toFixed(digits)}%`;
const fx = (value, digits = 1) => value.toFixed(digits);

export function summarize(records, floors = 7) {
  const passed = records.filter((rec) => rec.status === "won");
  const reached = Array.from({ length: floors }, (_, i) => records.filter((rec) => rec.floor >= i + 1).length);
  const lost = Array.from({ length: floors }, (_, i) => records.filter((rec) => rec.status === "lost" && rec.lostAt?.floor === i + 1).length);
  const hours = mean(records.map((rec) => rec.minutes)) / 60;
  const perFloor = Array.from({ length: floors }, (_, f) => {
    const fights = records.flatMap((rec) => rec.fights.filter((fight) => fight.floor === f && fight.kind !== "rival"));
    const of = (kind) => fights.filter((fight) => fight.kind === kind);
    const doors = records.map((rec) => rec.floors[f]).filter(Boolean);
    return {
      reached: reached[f], lost: lost[f], endShare: lost[f] / Math.max(1, reached[f]),
      boutWin: mean(of("bout").map((x) => (x.won ? 1 : 0))), boutLoss: mean(of("bout").map((x) => x.lostShare)),
      eliteWin: mean(of("elite").map((x) => (x.won ? 1 : 0))), eliteLoss: mean(of("elite").map((x) => x.lostShare)),
      bossWin: mean(of("boss").map((x) => (x.won ? 1 : 0))), bossLoss: mean(of("boss").map((x) => x.lostShare)),
      maxHp: mean(doors.map((d) => d.maxHp)), hpIn: mean(doors.map((d) => d.hp / d.maxHp)), added: mean(doors.map((d) => d.added)), equipment: mean(doors.map((d) => d.equipment)), focus: mean(doors.map((d) => d.focus)),
      oppHp: mean(of("bout").map((x) => x.oppHp)), rounds: mean(fights.map((x) => x.rounds)),
    };
  });
  const flips = records.flatMap((rec) => rec.flips ?? []);
  return {
    runs: records.length,
    pass: passed.length / Math.max(1, records.length),
    lost, reached, perFloor,
    dead: records.filter((rec) => rec.status === "lost" && rec.lostAt.floor <= 2).length / Math.max(1, records.length),
    late: records.filter((rec) => rec.status === "lost" && rec.lostAt.floor >= 6).length / Math.max(1, records.length),
    meanFloor: mean(records.map((rec) => rec.floor)),
    bouts: mean(records.map((rec) => rec.bouts)), boutsPassed: mean(passed.map((rec) => rec.bouts)),
    hours, hoursPassed: mean(passed.map((rec) => rec.minutes)) / 60,
    merit: mean(records.map((rec) => rec.merit)), meritPerHour: mean(records.map((rec) => rec.merit)) / Math.max(1e-9, hours),
    grudgeWin: records.reduce((s, r) => s + r.grudgeWins, 0) / Math.max(1, records.reduce((s, r) => s + r.grudges, 0)),
    maxHpEnd: mean(passed.map((rec) => rec.maxHp)),
    lostKinds: records.filter((rec) => rec.status === "lost").reduce((acc, rec) => { const key = `F${rec.lostAt.floor} ${rec.lostAt.kind}${rec.lostAt.half ? "½" : ""}`; acc[key] = (acc[key] ?? 0) + 1; return acc; }, {}),
    flips: flips.length, flipPass: flips.filter((f) => f.passChanged).length / Math.max(1, flips.length), flipFloor: flips.filter((f) => f.floorDelta !== 0).length / Math.max(1, flips.length),
    flipFork: flips.filter((f) => f.kind === "route" && f.passChanged).length / Math.max(1, flips.filter((f) => f.kind === "route").length),
    flipIncident: flips.filter((f) => f.kind === "incident" && f.passChanged).length / Math.max(1, flips.filter((f) => f.kind === "incident").length),
    stuck: records.filter((rec) => rec.stuck).map((rec) => `${rec.player}/${rec.route}#${rec.index}:${rec.stuck}`),
  };
}

function report(cells, pooled) {
  const out = [];
  out.push("| Player | Route | Runs | Pass | Lost F1/F2/F3/F4/F5/F6/F7 | Dead (F1-2) | Mean floor | Bouts (passed run) | Hours (passed run) | Merit/run | Merit/h | Max HP at end (passed) | Grudge won |");
  out.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const [key, s] of cells) {
    const [player, route] = key.split("|");
    out.push(`| ${player} | ${route} | ${s.runs} | **${pct(s.pass, 1)}** | ${s.lost.join(" / ")} | ${pct(s.dead)} | ${fx(s.meanFloor)} | ${fx(s.bouts)} (${fx(s.boutsPassed)}) | ${fx(s.hours, 2)} (${fx(s.hoursPassed, 2)}) | ${Math.round(s.merit)} | ${player.startsWith("auto-") ? "-" : Math.round(s.meritPerHour)} | ${fx(s.maxHpEnd)} | ${pct(s.grudgeWin)} |`);
  }
  out.push("");
  out.push("Pooled, floor by floor (every player and route): reached, the share of runs reaching the floor that end there, bout/elite/boss win rate and HP lost per fight (share of Max HP), and the build at the floor's door.");
  out.push("");
  out.push("| Floor | Reached | Ends here | Bout win / HP lost | Elite win / HP lost | Boss win / HP lost | Opp. bout HP | Max HP at door | HP at door | Cards added | Equipment | Focus | Rounds |");
  out.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  pooled.perFloor.forEach((f, i) => out.push(`| ${i + 1} | ${f.reached} | **${pct(f.endShare, 1)}** | ${pct(f.boutWin)} / ${pct(f.boutLoss)} | ${pct(f.eliteWin)} / ${pct(f.eliteLoss)} | ${pct(f.bossWin)} / ${pct(f.bossLoss)} | ${fx(f.oppHp)} | ${fx(f.maxHp)} | ${pct(f.hpIn)} | ${fx(f.added)} | ${fx(f.equipment)} | ${fx(f.focus)} | ${fx(f.rounds)} |`));
  out.push("");
  out.push(`Pooled: pass ${pct(pooled.pass, 1)}, dead runs (lost on F1-2) ${pct(pooled.dead, 1)}, lost on F6-7 ${pct(pooled.late, 1)}.`);
  if (pooled.flips) out.push(`Choices matter (counterfactual, ${pooled.flips} flips): the other choice changes pass/fail ${pct(pooled.flipPass, 1)} of the time (forks ${pct(pooled.flipFork, 1)}, incidents ${pct(pooled.flipIncident, 1)}); changes the floor reached ${pct(pooled.flipFloor, 1)}.`);
  const kinds = Object.entries(pooled.lostKinds).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${v}`).join(", ");
  out.push(`Top run-enders: ${kinds}.`);
  return out.join("\n");
}

/** Check the targets on the cells. Returns the misses (empty: every target holds). */
export function checkTargets(cells, pooled) {
  const misses = [];
  const first = [...cells].filter(([key]) => /^(novice|hand)\|orders$/.test(key)).map(([, s]) => s);
  if (first.length) {
    const pass = first.reduce((s, c) => s + c.pass * c.runs, 0) / first.reduce((s, c) => s + c.runs, 0);
    if (pass < TARGETS.firstClear[0] || pass > TARGETS.firstClear[1]) misses.push(`first-time clear ${pct(pass, 1)} outside ${pct(TARGETS.firstClear[0])}-${pct(TARGETS.firstClear[1])}`);
  }
  for (const [key, s] of cells) if (/^auto-.*\|orders$/.test(key) && (s.pass < TARGETS.autoClear[0] || s.pass > TARGETS.autoClear[1])) misses.push(`${key} clear ${pct(s.pass, 1)} outside ${pct(TARGETS.autoClear[0])}-${pct(TARGETS.autoClear[1])}`);
  pooled.perFloor.forEach((f, i) => { if (f.endShare > TARGETS.floorShare) misses.push(`Floor ${i + 1} ends ${pct(f.endShare, 1)} of the runs that reach it (> ${pct(TARGETS.floorShare)})`); });
  if (pooled.late < TARGETS.lateThreat) misses.push(`Floors 6-7 end ${pct(pooled.late, 1)} of runs (< ${pct(TARGETS.lateThreat)})`);
  if (pooled.dead > TARGETS.deadRuns) misses.push(`dead runs ${pct(pooled.dead, 1)} (> ${pct(TARGETS.deadRuns)})`);
  for (const [, s] of cells) if (s.stuck.length) misses.push(`stuck: ${s.stuck.join(", ")}`);
  return misses;
}

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((arg) => { const [key, value = "true"] = arg.replace(/^--/, "").split("="); return [key, value]; }));
  const runs = Number(args.runs ?? 100);
  const base = Number(args.seed ?? 1);
  const cfRuns = Number(args.cf ?? 0);
  const players = String(args.players ?? "novice,hand,auto-balanced,auto-defensive,auto-offensive").split(",");
  const routes = String(args.routes ?? "orders").split(",");
  const jobs = [];
  for (const player of players) for (const route of routes) for (let index = 0; index < runs; index += 1) jobs.push({ player, route, index, base, cf: index < cfRuns && route === "orders" });
  // Long (counterfactual) jobs first, so the workers finish together.
  jobs.sort((a, b) => Number(b.cf) - Number(a.cf));
  const workers = Math.max(1, Math.min(Number(args.workers ?? availableParallelism()), jobs.length));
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
  const cells = new Map();
  for (const player of players) for (const route of routes) cells.set(`${player}|${route}`, summarize(results.filter((r) => r.player === player && r.route === route).sort((a, b) => a.index - b.index)));
  const pooled = summarize(results);
  console.log(`Corporate Ladder balance: ${runs} runs per player and route, base seed ${base}, ${workers} workers, ${fx(wall, 0)} s wall (${results.length} runs).`);
  console.log("");
  console.log(report(cells, pooled));
  if (args.json) writeFileSync(args.json, JSON.stringify({ runs, base, wall, cells: Object.fromEntries(cells), pooled, records: args.records ? results : undefined }, null, 1));
  const misses = checkTargets(cells, pooled);
  console.log("");
  console.log(misses.length ? `Targets missed:\n- ${misses.join("\n- ")}` : "Every target holds.");
  if (misses.length && !args["no-targets"]) process.exitCode = 1;
}

if (!isMainThread && workerData?.child) parentPort.on("message", async (job) => parentPort.postMessage(await simulateRun(job)));
else if (isMainThread && process.argv[1] === SELF) await main();
