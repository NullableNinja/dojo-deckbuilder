// How fast does a player climb the Clearance Level track? (docs/progression.md)
//
// Every Merit figure here comes from the real payout code (engine/economy/collection.mjs) reading content/packs.json: a
// simulated player files receipts exactly as the mat, the Ladder, the Job Board and the Quarterly Review do. Only
// the time a match takes, the win rate and the mix of modes are assumptions, and they are listed in SESSION below so
// anyone can change one and rerun:
//
//   node scripts/measure/progression-measure.mjs          # Merit per hour per mode, and the hours to reach each level
//   node scripts/measure/progression-measure.mjs --fit    # the level totals that put each level on the owner's targets
//   node scripts/measure/progression-measure.mjs --away   # hours to each level: no time away, Paid Time Off, sparring, both,
//                                                 # and a player who never leaves the app and hands every bout to Auto
//
// "Merit" below is what counts toward the Clearance Level (the career's `merit`); Merit paid but not counted (the
// career's `meritOnly`, packs.json earnRules.clearance) is still the player's and fills Petty Cash.
//
// Pure and deterministic (a seeded RNG), so tests/career/progression.test.mjs runs the same simulation.
import { Rng } from "../../engine/rng.mjs";
import { createEconomy } from "../../engine/economy/collection.mjs";
import { loadEconomyInputs } from "../lib/economy-inputs.mjs";

/** The assumptions behind every number (minutes are wall-clock on a phone, setup and result screens included). */
export const SESSION = {
  // A Quick Duel lasts 6.5 rounds on average (docs/BALANCE.md, seeded bot matches); a person on a phone spends about
  // 70 seconds a round (both seats' turns, strikes and reactions on screen), plus about 1.5 minutes of setup and payroll.
  matchMinutes: 9,
  // Story Mode's board, its card picks and scenes between bouts; the Ladder's stops (finds, the Supply Closet).
  storyBoardMinutes: 1.5,
  ladderStopMinutes: 1,
  // A typical player wins a little over half their matches at the default (Certified) difficulty.
  winRate: 0.55,
  // Belt promotions the player earns in a match (each pays 5 Merit).
  promotions: 2,
  // Typical players hand some turns to Auto (docs/auto-battle-plan.md): a quarter of their turns, which play at 2x.
  autoTurnShare: 0.25,
  autoSpeed: 2,
  turnsPerMatch: 12,
  // A Ladder run: bouts until it ends, how many floors that clears, and how often it is passed.
  ladderBoutsPerRun: 12,
  ladderFloorsCleared: 3,
  ladderPassRate: 0.15,
  // Daily things a typical player does each day once they are open: the Daily Bout, three Job Board contracts.
  contractsPerDay: 3,
  contractTiers: ["routine", "standard", "hazardous"],
  // The Quarterly Review: one sitting a week, two attempts, reaching the 90-damage milestone.
  reviewAttempts: 2,
  reviewDamage: 90,
  reviewMinutes: 7,
  // A typical day of play, and how the rest of it is split between the three open-from-the-start modes.
  minutesPerDay: 60,
  mix: { "quick-duel": 0.35, story: 0.35, ladder: 0.3 },
  // Story Mode is finite chapter content (owner, Dec 12): about 320 bouts on a first play-through (Classic's 123 chapter
  // bouts and about 200 board bouts, and Story v2's chapters). Its bouts are never charged to the Timesheet, so once
  // they are done the player's Story time goes to Quick Duel.
  storyBouts: 320,
};

/**
 * The owner's targets (Dec 11): hours of typical play to reach each anchor level. Since Dec 12 ("Stretch the curve we
 * want online playing to be prioritized for level increases") they hold for the typical player WITH time away on.
 */
// Dec 18 (lead's call, delegated by the owner): the 1,800-Merit level cap (levelTrack curve revision 4) brings Level 20
// to about 30 hours and Level 30 to about 50; Levels 2-10 keep the owner's first targets.
export const TARGET_HOURS = { 2: 1 / 3, 5: 2.5, 10: 9, 20: 30, 30: 50 };

/** Hours to reach `level` on the owner's curve: straight lines between the anchors in log(hours) against log(level - 1). */
export function targetHours(level) {
  if (level <= 1) return 0;
  const anchors = Object.entries(TARGET_HOURS).map(([key, hours]) => [Number(key), hours]).sort((a, b) => a[0] - b[0]);
  const x = Math.log(level - 1);
  let [left, right] = [anchors[0], anchors[1]];
  for (let index = 1; index < anchors.length; index += 1) { [left, right] = [anchors[index - 1], anchors[index]]; if (level <= right[0]) break; }
  const [x0, x1] = [Math.log(left[0] - 1), Math.log(right[0] - 1)];
  const slope = (Math.log(right[1]) - Math.log(left[1])) / (x1 - x0);
  return Math.exp(Math.log(left[1]) + slope * (x - x0));
}

/** The level each mode opens at, read from the track's `unlock-mode` rewards (none: every mode is open). */
function modeLevels(packs) {
  const levels = new Map();
  for (const entry of packs.levelTrack.levels) for (const reward of entry.rewards) if (reward.kind === "unlock-mode" && !levels.has(reward.mode)) levels.set(reward.mode, entry.level);
  return (mode) => levels.get(mode) ?? 1;
}

// Real calendar days: the Timesheet (engine/economy/timesheet.mjs) compares days to carry unused allowance, so names must not wrap.
const dayName = (day) => new Date(Date.UTC(2027, 0, 1 + day)).toISOString().slice(0, 10);

/**
 * The career a simulation starts from: new, or (`collection: "complete"`) one that owns every booster card, so each
 * Booster Ticket it earns turns into Merit (packs.json boosterRules.completedCollection), as it does for a late player.
 */
export function startingCareer(economy, { profileId, rngSeed, collection = "fresh" }) {
  const fresh = economy.newCareer({ profileId, createdAt: "2027-01-01T00:00:00Z", rngSeed });
  if (collection !== "complete") return fresh;
  return economy.settle({ ...fresh, opened: economy.boosters.flatMap((pack) => pack.cards.map((card) => card.catalogId)) }).state;
}

/**
 * One simulated player. `plan(state, clock)` is called each day; every activity files through the real economy.
 * Returns the Merit and level after every simulated minute block, so callers can read hours-to-level.
 * `away` (off by default, as the curve was fitted): the rest of each day away from the app, banking Paid Time Off
 * (`pto`) and filing a sheet of sparring reports at the sparring difficulty (`offline`), both through the real economy.
 */
export function simulate(economy, { hours = 120, seed = 7, session = { ...SESSION }, only = null, auto = null, away = null, collection = "fresh" } = {}) {
  const rng = new Rng(seed);
  const opensAt = modeLevels(economy.packs);
  const open = (state, mode) => economy.unlockEverything || economy.levelFor(state.merit) >= opensAt(mode);
  let state = startingCareer(economy, { profileId: "sim", rngSeed: seed, collection });
  let minutes = 0;
  let serial = 0;
  const trace = [{ minutes: 0, merit: state.merit, paid: economy.lifetimeMerit(state), level: economy.levelFor(state.merit) }];
  const note = () => trace.push({ minutes, merit: state.merit, paid: economy.lifetimeMerit(state), level: economy.levelFor(state.merit) });
  const turns = session.turnsPerMatch;
  const autoTurns = auto === "all" ? turns : auto === "none" ? 0 : Math.round(turns * session.autoTurnShare);
  // Auto turns watched on the mat at the session's speed (the receipt records turns watched faster than 1x).
  const control = autoTurns ? { turns, autoTurns, ...(session.autoSpeed > 1 ? { watchedSpeeds: { [session.autoSpeed]: autoTurns } } : {}) } : undefined;
  // Turns on Auto play at its speed; a match handed off at once finishes in the background (half a minute of taps), and
  // the turns Auto finished there are unwatched: their Merit is charged to the Timesheet, as the game does.
  const autoMinutes = (base) => (auto === "handoff" ? 0.5 : base * (1 - (autoTurns / turns) * (1 - 1 / session.autoSpeed)));
  // Who played each bout, as the game files it with the match and with its contract fee (app/result/match-kind-filers.ts).
  const boutControl = auto === "handoff" ? { turns, autoTurns: turns - 1, unwatchedTurns: turns - 1 } : control;
  const match = (day, extra = {}) => {
    serial += 1;
    const won = rng.next() < session.winRate;
    const receipt = { matchId: `sim-${serial}`, mode: "quick-duel", table: "vs-bots", result: won ? "win" : "loss", rounds: 7, difficulty: "certified", promotions: session.promotions, opponents: 1, day, at: null, ...(boutControl ? { control: boutControl } : {}), ...extra };
    state = economy.applyMatchResult(state, receipt).state;
    return won;
  };
  const spend = (amount) => { minutes += amount; note(); };
  let ladderBouts = 0;
  let runs = 0;
  const ladderBout = (day) => {
    match(day, { event: "field-test" });
    spend(autoMinutes(session.matchMinutes) + session.ladderStopMinutes);
    ladderBouts += 1;
    if (ladderBouts % session.ladderBoutsPerRun === 0) {
      runs += 1;
      const passed = rng.next() < session.ladderPassRate;
      state = economy.applyFieldTestRun(state, { runId: `run-${runs}`, floorsCleared: passed ? 7 : session.ladderFloorsCleared, passed, firstPassWithFighter: passed && runs < 8, foughtShare: auto === "handoff" ? 1 / turns : 1 - autoTurns / turns, day, at: null }).state;
      note();
    }
  };
  let storyBouts = 0;
  const quickDuel = (day) => { match(day); spend(autoMinutes(session.matchMinutes)); };
  const activity = {
    "quick-duel": quickDuel,
    story: (day) => {
      if (storyBouts >= (session.storyBouts ?? Infinity)) { quickDuel(day); return; }
      storyBouts += 1;
      match(day, { event: "story-mode" }); spend(autoMinutes(session.matchMinutes) + session.storyBoardMinutes);
    },
    ladder: ladderBout,
  };
  const awayHours = Math.max(0, Math.floor(24 - session.minutesPerDay / 60));
  const awayRng = new Rng(seed * 31 + 1);
  for (let day = 0; minutes < hours * 60; day += 1) {
    const today = dayName(day);
    if (away && day > 0) {
      if (away.pto) state = economy.applyPaidTimeOffHours(state, awayHours).state;
      if (away.offline) {
        const reports = Array.from({ length: Math.min(away.maxReports ?? 24, awayHours) }, () => ({ won: awayRng.next() < session.winRate }));
        state = economy.applySparringSheet(state, { sheetId: `sim-${day}`, reports, difficulty: "certified", day: today, at: null }).state;
      }
    }
    const dayEnd = minutes + session.minutesPerDay;
    if (!only && open(state, "today")) { match(today, { event: "daily" }); spend(autoMinutes(session.matchMinutes)); }
    if (!only && open(state, "job-board")) {
      for (let index = 0; index < session.contractsPerDay; index += 1) {
        const won = match(today, { event: "contract" });
        if (won) state = economy.applyJobBoard(state, { day: today, contractId: `c${index}`, tier: session.contractTiers[index % session.contractTiers.length], ...(boutControl ? { control: boutControl } : {}) }).state;
        spend(autoMinutes(session.matchMinutes));
      }
    }
    if (!only && day % 7 === 0 && open(state, "quarterly-review")) {
      for (let attempt = 0; attempt < session.reviewAttempts; attempt += 1) { match(today, { event: "weekly", result: "loss" }); spend(session.reviewMinutes); }
      state = economy.applyWeeklyBoss(state, { week: `w${day / 7}`, damage: session.reviewDamage, at: null }).state;
      note();
    }
    while (minutes < dayEnd) {
      if (only) { activity[only](today); continue; }
      const roll = rng.next();
      let total = 0;
      const pick = Object.entries(session.mix).find(([, share]) => (total += share) > roll)?.[0] ?? "quick-duel";
      activity[pick](today);
    }
  }
  return { trace, state };
}

/** Hours of play when the trace first reaches each level (null: not reached). */
export function hoursToLevels(economy, trace) {
  const reached = new Map();
  for (const point of trace) if (!reached.has(point.level)) reached.set(point.level, point.minutes / 60);
  return economy.levels.map((entry) => ({ level: entry.level, hours: [...reached].filter(([level]) => level >= entry.level).map(([, hours]) => hours).sort((a, b) => a - b)[0] ?? null }));
}

/** Merit after `hours` of play in a trace. */
export function meritAt(trace, hours) {
  const minutes = hours * 60;
  let merit = 0;
  for (const point of trace) { if (point.minutes > minutes) break; merit = point.merit; }
  return merit;
}

/** Merit per hour of one mode alone (first day's bonus included, averaged over `hours`): counted toward the level, and paid. */
export function modeRates(economy, mode, { hours = 10, auto = null, seed = 11, session = SESSION, collection = "fresh" } = {}) {
  const { trace } = simulate(economy, { hours, seed, only: mode, auto, session: { ...session }, collection });
  const perHour = (value) => Math.round(value / (trace.at(-1).minutes / 60));
  return { counted: perHour(trace.at(-1).merit - trace[0].merit), paid: perHour(trace.at(-1).paid - trace[0].paid) };
}
/** Merit per hour of one mode alone that counts toward the level. */
export const modeRate = (economy, mode, options) => modeRates(economy, mode, options).counted;

/** Typical players differ in luck: the simulation runs once per seed, and figures are averaged across them. */
export const SEEDS = [3, 7, 11, 19, 23, 31, 41, 53];

/** Average Merit after each of `hours` of typical play, across SEEDS. */
export function typicalMerit(economy, hours, { seeds = SEEDS, horizon = Math.max(...hours) + 1, away = null, auto = null } = {}) {
  const traces = seeds.map((seed) => simulate(economy, { hours: horizon, seed, away, auto }).trace);
  return hours.map((point) => Math.round(traces.reduce((sum, trace) => sum + meritAt(trace, point), 0) / traces.length));
}

/** Median hours of typical play to reach each level, across SEEDS. */
export function typicalHoursToLevels(economy, { seeds = SEEDS, horizon = 120, away = null, auto = null, session = SESSION } = {}) {
  const runs = seeds.map((seed) => hoursToLevels(economy, simulate(economy, { hours: horizon, seed, away, auto, session }).trace));
  return economy.levels.map((entry, index) => {
    const hours = runs.map((run) => run[index].hours).filter((value) => value !== null).sort((a, b) => a - b);
    return { level: entry.level, hours: hours.length === seeds.length ? hours[Math.floor(hours.length / 2)] : null };
  });
}

/** Time away as the curve is fitted (Dec 12): the rest of each day away, banking Paid Time Off and filing sparring reports. */
export const FIT_AWAY = { pto: true, offline: true };

/**
 * The Merit totals that put each level at the owner's target hours for the fitted player (with time away, FIT_AWAY;
 * `auto` "none": every turn by hand, the lead's Dec 22 fit, so playing by hand is never the slow way), rounded down to
 * a tidy number so no level takes longer than its target. Mode unlocks depend on the curve, so it is refit a few times.
 */
export function fitCurve(packs, cards, stamps, { away = FIT_AWAY, auto = null, options = {} } = {}) {
  let candidate = packs;
  for (let round = 0; round < 4; round += 1) {
    const economy = createEconomy(candidate, cards, stamps, options);
    const merits = typicalMerit(economy, candidate.levelTrack.levels.map((entry) => targetHours(entry.level)), { away, auto });
    const levels = candidate.levelTrack.levels.map((entry, index) => {
      const step = merits[index] < 1000 ? 25 : merits[index] < 10000 ? 50 : 100;
      return { ...entry, meritTotal: entry.level === 1 ? 0 : Math.floor(merits[index] / step) * step };
    });
    candidate = { ...candidate, levelTrack: { ...candidate.levelTrack, levels } };
  }
  return smoothCurve(candidate.levelTrack.levels.map((entry) => entry.meritTotal));
}

/**
 * Each level should cost at least as much as the one before it. The largest curve under the fitted totals with that
 * property is their lower convex hull, so no level gets slower than its target; then each total is rounded down.
 */
export function smoothCurve(totals) {
  const hull = [];
  totals.forEach((merit, index) => {
    while (hull.length >= 2) {
      const [[x1, y1], [x2, y2]] = hull.slice(-2);
      if ((y2 - y1) * (index - x1) >= (merit - y1) * (x2 - x1)) hull.pop(); else break;
    }
    hull.push([index, merit]);
  });
  return totals.map((_, index) => {
    const right = hull.findIndex(([x]) => x >= index);
    const [x2, y2] = hull[right];
    const [x1, y1] = hull[Math.max(0, right - 1)];
    const merit = x2 === x1 ? y2 : y1 + ((y2 - y1) * (index - x1)) / (x2 - x1);
    const step = merit < 1000 ? 25 : merit < 10000 ? 50 : 100;
    return Math.floor(merit / step) * step;
  });
}

async function main() {
  const { packs, cards, stamps, options } = loadEconomyInputs();
  if (process.argv.includes("--fit")) { console.log(JSON.stringify(fitCurve(packs, cards, stamps, { options, auto: process.argv.includes("--hand") ? "none" : null }))); return; }
  const economy = createEconomy(packs, cards, stamps, options);
  const rows = [
    ["Quick Duel, played yourself", modeRates(economy, "quick-duel", { auto: "none" })],
    ["Quick Duel, a quarter of turns on Auto", modeRates(economy, "quick-duel")],
    ["Quick Duel, every turn on Auto, watched at 1x", modeRates(economy, "quick-duel", { auto: "all", session: { ...SESSION, autoSpeed: 1 } })],
    ["Quick Duel, every turn on Auto, watched at 2x", modeRates(economy, "quick-duel", { auto: "all" })],
    ["Quick Duel, every turn on Auto, watched at 4x", modeRates(economy, "quick-duel", { auto: "all", session: { ...SESSION, autoSpeed: 4 } })],
    ["Quick Duel, handed to Auto at once (finishes in the background)", modeRates(economy, "quick-duel", { auto: "handoff" })],
    ["Story Mode bouts", modeRates(economy, "story")],
    ["Corporate Ladder (bouts and run commendations)", modeRates(economy, "ladder")],
  ];
  console.log("Merit per hour, one mode only (first win of each day included): toward the level / paid:");
  for (const [label, rate] of rows) console.log(`  ${label}: ${rate.counted} / ${rate.paid}`);
  const marks = [1, 5, 10, 40, 100];
  const merits = typicalMerit(economy, marks, { away: FIT_AWAY });
  console.log(`\nTypical player with time away, average of ${SEEDS.length} (${SESSION.minutesPerDay} min a day; mix ${JSON.stringify(SESSION.mix)}; dailies once open):`);
  marks.forEach((hours, index) => console.log(`  after ${hours} h: ${merits[index]} Merit toward the level (${Math.round(merits[index] / hours)} an hour)`));
  if (process.argv.includes("--away")) {
    // The same 60-minute player with no time away, Paid Time Off only, sparring only, both (as fitted); and a player who
    // never leaves the app and hands every bout to Auto at once.
    const columns = [
      ["No time away", null, null], ["Paid Time Off", { pto: true }, null], ["Sparring", { offline: true }, null],
      ["Both (fitted)", FIT_AWAY, null], ["All on Auto, never away", null, "handoff"],
    ];
    const tables = columns.map(([, away, auto]) => typicalHoursToLevels(economy, { away, auto, horizon: auto ? 400 : 140 }));
    console.log(`\nMedian hours of play to reach each level: ${columns.map(([label]) => label).join(" | ")}`);
    for (const level of [2, 5, 10, 15, 20, 25, 30]) console.log(`  ${String(level).padStart(2)}  ${tables.map((table) => (table[level - 1].hours === null ? "-" : `${table[level - 1].hours.toFixed(1)} h`).padStart(8)).join("  ")}`);
    return;
  }
  console.log("\nLevel, Merit total, median hours to reach it with time away (target):");
  for (const { level, hours } of typicalHoursToLevels(economy, { away: FIT_AWAY })) {
    const target = targetHours(level);
    console.log(`  ${String(level).padStart(2)} ${String(economy.levels[level - 1].meritTotal).padStart(6)}  ${hours === null ? "  -  " : hours.toFixed(1).padStart(5)} h  (${target.toFixed(1)} h)`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
