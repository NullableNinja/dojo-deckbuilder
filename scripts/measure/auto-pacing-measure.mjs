// How long does one level-up take, by hand and on Auto? (docs/design/auto-pacing-case-study.md)
//
// Every Merit figure comes from the real payout code (engine/economy/collection.mjs reading content/packs.json): each
// simulated bout files a receipt exactly as the mat, the Ladder's auto-battle, Story's Ringside and the Ladder's run
// commendation do. Only the minutes a bout takes and the win rates are assumptions; they are in WAYS below, with
// where each number came from, so anyone can change one and rerun. The proposals are changes to a copy of
// content/packs.json (PROPOSALS); nothing here changes the game.
//
//   node scripts/measure/auto-pacing-measure.mjs                 # today's numbers
//   node scripts/measure/auto-pacing-measure.mjs --proposal=b    # the same table under proposal a, b or c
//   node scripts/measure/auto-pacing-measure.mjs --all           # today and every proposal, plus the typical player
//   add --session=60 to change the length of a play session (minutes, one session a day)
//
// A row starts a fresh career at Level L (its Merit set to the level's total) and plays one way only, one session a
// day, until it reaches Level L + 1, and reports the minutes of play that took and over how many sessions. Level 30
// has no Level 31: its row is the step to the first post-30 bonus (levelTrack.afterFinalLevel), the game's next "level".
// Pure and deterministic (a seeded RNG).
import { Rng } from "../../engine/rng.mjs";
import { createEconomy } from "../../engine/economy/collection.mjs";
import { loadEconomyInputs } from "../lib/economy-inputs.mjs";
import { ladderReelSeconds, noticeDays, REEL_SAMPLE_DAY } from "./ladder-reels.mjs";
import { typicalHoursToLevels, FIT_AWAY } from "./progression-measure.mjs";

/**
 * Bout lengths and win rates. Sources:
 * - Quick Duel by hand: 9 min a match (progression-measure.mjs SESSION.matchMinutes). Auto on the mat at 2x: half of
 *   that (the same simulator's assumption; not timed in a browser).
 * - Ladder bout: 3.7 rounds (measured: 952 auto-battled bouts over 40 runs, seed 1), so 9 x 3.7 / 5.8 = 5.7 min by hand
 *   (docs/ladder-balance.md's model) plus 1 min at its stop.
 * - Ladder bout reels at 1x: a seeded sample of real reels (ladder-reels.mjs: 72 first-stop bouts timed as the reel
 *   times itself; p10 11 s, median 18 s, p90 27 s), each bout taking its own reel's seconds at its speed plus the time
 *   between reels: about 19.6 s for the stop's one-tap reel (the auto-close, the report and the next stop) and about 5 s
 *   in the auto-continue chain's Watch view (lead's review of #423). Unwatched (auto-continue, Skip): about 8 s a floor
 *   (docs/progression.md).
 * - Ladder runs: 24 bouts a run, 50% passed on Auto (balanced), 68% by hand; 4 floors cleared when lost (measured
 *   above; docs/ladder-balance.md).
 * - Story bout: a match plus 1.5 min of board; Ringside watched at 2x; Quick-file about half a minute.
 * `clock` is a way's minutes under a proposal that runs unwatched Auto "on the clock" (a background bout takes as long
 * as its reel at 1x): Ladder 0.7, Quick Duel 1.2 (a 6.5-round reel is about 70 s at 1x). Story's Quick-file stays a skip.
 */
export const WAYS = {
  "ladder-hand": { label: "Ladder, by hand", minutes: 6.7, kind: "ladder", play: "hand", winRate: 0.93, rounds: 4, passRate: 0.68 },
  "ladder-watched": { label: "Ladder, Auto watched (reel at 1x)", minutes: 0.63, reels: true, gapSeconds: 19.6, source: "ladder-watched", kind: "ladder", play: "ladder-watched", winRate: 0.9, rounds: 4, passRate: 0.5 },
  "ladder-chain-watched": { label: "Ladder, auto-continue watched (Watch view at 1x)", minutes: 0.39, reels: true, gapSeconds: 5, source: "auto-continue-watched", kind: "ladder", play: "ladder-watched", winRate: 0.9, rounds: 4, passRate: 0.5 },
  "ladder-unwatched": { label: "Ladder, Auto unwatched (auto-continue)", minutes: 0.15, clock: 0.7, kind: "ladder", play: "ladder-unwatched", winRate: 0.9, rounds: 4, passRate: 0.5 },
  "story-hand": { label: "Story, by hand", minutes: 10.5, kind: "story", play: "hand", winRate: 0.55, rounds: 7 },
  "story-watched": { label: "Story, Auto watched (Ringside 2x)", minutes: 6, kind: "story", play: "watched", speed: 2, winRate: 0.55, rounds: 7 },
  "story-unwatched": { label: "Story, Quick-file (unwatched)", minutes: 0.5, kind: "story", play: "unwatched", winRate: 0.55, rounds: 7 },
  "duel-hand": { label: "Quick Duel, by hand", minutes: 9, kind: "duel", play: "hand", winRate: 0.55, rounds: 7 },
  "duel-watched": { label: "Quick Duel, Auto watched at 2x", minutes: 4.5, kind: "duel", play: "watched", speed: 2, winRate: 0.55, rounds: 7 },
  "duel-unwatched": { label: "Quick Duel, handed to Auto (background)", minutes: 0.5, clock: 1.2, kind: "duel", play: "unwatched", winRate: 0.55, rounds: 7 },
};

const TURNS = 12;
// Belt promotions a bout earns, whoever played its turns: the mat counts them from the bout's events
// (app/career/career-match.ts), and the payroll pays them before Auto's share applies (progression-measure.mjs SESSION).
const PROMOTIONS = 2;
const LEVELS = [1, 5, 10, 20, 30];
const SESSION_MINUTES = 60;
const MAX_SESSIONS = 40;
const UNWATCHED_SOURCES = ["unwatched", "ladder-auto", "auto-continue"];
/** The event kind a watched Ladder reel's bout files under in the proposals (Timesheet-exempt, counted in full). */
const WATCHED_LADDER_EVENT = "ladder-watched";

/**
 * The three proposals (docs/design/auto-pacing-case-study.md part 3). Each is a target, not hand-picked weights: Auto
 * earns a fixed share of hand play's level progress PER MINUTE, and the data that does that is derived from the real
 * payout code (calibrate below), so the economy lane gets exact numbers. The rule behind all three: Auto PAYS by the
 * minute and what a watched Auto bout pays counts toward the level in full (no "Spare Merit" for watched Auto).
 * - watched: watched Auto's Merit per minute as a share of the same mode by hand (the Ladder reel against the Ladder by
 *   hand; mat Auto at 1x against a Quick Duel by hand; faster speeds count by speed so no speed out-levels another).
 * - unwatched: Auto finished without the player (auto-continue, a skipped or background bout) counts this share of hand
 *   play's level progress per minute. It runs "on the clock" (a background bout takes as long as its reel at 1x) and
 *   may count at most `unwatchedSessions` of that a day: one hand session's worth (the Timesheet, raised, with a
 *   share per source so the Ladder's and the mat's unwatched Auto each have their own room).
 * - levelCostCap: no level costs more Merit than this (the back half of the curve flattens; the front is unchanged).
 * Story's Quick-file keeps today's 10% weight in every proposal: Story is finite and exempt from the Timesheet.
 */
export const PROPOSALS = {
  a: { label: "A. No more days", watched: 0.5, unwatched: 0.2, unwatchedSessions: 1, levelCostCap: null },
  b: { label: "B. A level an evening", watched: 0.8, unwatched: 0.35, unwatchedSessions: 1, levelCostCap: 1800 },
  // B's Auto changes alone, on today's curve: what ships if the owner keeps the 100-hour curve.
  b0: { label: "B without the curve cap", watched: 0.8, unwatched: 0.35, unwatchedSessions: 1, levelCostCap: null },
  c: { label: "C. A level a sitting", watched: 0.9, unwatched: 0.5, unwatchedSessions: 1.5, levelCostCap: 1200 },
};

const round2 = (value) => Math.round(value * 100) / 100;
const round3 = (value) => Math.round(value * 1000) / 1000;

/**
 * The data a proposal needs, derived per minute from the payout code: the auto-battle table's share (what a Ladder
 * reel pays), the mat's all-Auto share, the weights by watch speed, the unwatched weight, and the daily cap on unwatched
 * Merit. `ladderWatched` is 1: a watched reel counts in full.
 */
export function calibrate(proposal, sessionMinutes = SESSION_MINUTES) {
  const { economy: base } = economyFor(null);
  const perMinute = (economy, way, options) => sessionYield(economy, way, { sessionMinutes, ...options }).counted / sessionMinutes;
  const handLadder = perMinute(base, "ladder-hand");
  const handDuel = perMinute(base, "duel-hand");
  // What the reel and the clock pay per minute at a share of 1, every Merit counted and nothing capped.
  const open = { ...proposal, autoBattleShare: 1, matShare: 1, weights: { ladderWatched: 1, unwatched: 1, matUnwatched: 1, bySpeed: { 1: 1, 2: 1, 4: 1 } }, unwatchedDaily: 1e7, levelCostCap: null };
  const { economy: probe } = economyFor(open);
  const autoBattleShare = round2((proposal.watched * handLadder) / perMinute(probe, "ladder-watched", { proposal: open }));
  const clockPaid = perMinute(probe, "ladder-unwatched", { proposal: open }) * autoBattleShare;
  const unwatched = round3((proposal.unwatched * handLadder) / clockPaid);
  const matShare = proposal.watched;
  const matUnwatched = round3((proposal.unwatched * handDuel) / (perMinute(probe, "duel-unwatched", { proposal: open }) * matShare));
  const bySpeed = { 1: 1, 2: 0.5, 4: 0.25 };
  const cap = (handRate, weight) => Math.round((proposal.unwatchedSessions * proposal.unwatched * handRate * sessionMinutes) / weight / 50) * 50;
  return { autoBattleShare, matShare, weights: { ladderWatched: 1, unwatched, matUnwatched, bySpeed }, unwatchedDaily: { ladder: cap(handLadder, unwatched), mat: cap(handDuel, matUnwatched) } };
}

/** Apply a calibrated proposal to a copy of packs.json. `storyQuickFile`: keep today's unwatched weight (Story rows). */
export function applyProposal(packs, proposal, { storyQuickFile = false } = {}) {
  const earn = packs.earnRules;
  const { weights, unwatchedDaily } = proposal;
  const clearance = { ...earn.clearance.weights, "ladder-watched": weights.ladderWatched, watched: weights.bySpeed[1], unwatched: storyQuickFile ? earn.clearance.weights.unwatched : weights.matUnwatched };
  for (const source of ["ladder-auto", "auto-continue"]) clearance[source] = weights.unwatched;
  earn.clearance.weights = clearance;
  earn.clearance.watchedBySpeed = weights.bySpeed;
  earn.autoPlay.allAutoMeritShare = proposal.matShare;
  earn.tables.find((table) => table.id === "auto-battle").meritShare = proposal.autoBattleShare;
  // The watched reel is never charged. Each unwatched source gets a room a day, and the Timesheet's allowance is the
  // rooms added up, so the day's unattended total is bounded: the Ladder's unwatched Auto (ladder-auto and
  // auto-continue; the design gives the two ONE shared room, which the engine's per-source dayShare cannot say yet, so
  // a player mixing both could reach twice it; the simulator plays one at a time), the mat's unwatched turns, and
  // sparring and the Quarterly Review's coaching at their rooms today.
  const today = earn.timesheet;
  const todayRoom = (source) => Math.floor(today.dailyMerit * (today.sources[source]?.dayShare ?? 1));
  const daily = typeof unwatchedDaily === "number" ? { ladder: unwatchedDaily, mat: unwatchedDaily } : unwatchedDaily;
  const rooms = { "ladder-auto": daily.ladder, "auto-continue": daily.ladder, unwatched: daily.mat, offline: todayRoom("offline"), "quarterly-review": todayRoom("quarterly-review") };
  const allowance = daily.ladder + daily.mat + rooms.offline + rooms["quarterly-review"];
  earn.timesheet = {
    ...today,
    dailyMerit: allowance,
    sources: { ...Object.fromEntries(Object.entries(today.sources).map(([id, source]) => [id, { ...source, dayShare: Math.min(1, ((rooms[id] ?? 0) + 0.5) / allowance) || undefined }])), "ladder-watched": { label: "Ladder auto-battle you watched" } },
    // A watched reel is never charged: its bouts file under their own event kind, exempt like Story's.
    exempt: { ...today.exempt, events: [...(today.exempt?.events ?? []), WATCHED_LADDER_EVENT] },
  };
  if (proposal.levelCostCap) capLevelCosts(packs, proposal.levelCostCap);
  return packs;
}

/** No level costs more than `cap` Merit: each level's total is the previous total plus its cost, capped. */
function capLevelCosts(packs, cap) {
  const levels = [...packs.levelTrack.levels].sort((a, b) => a.level - b.level);
  let previousOld = 0;
  let previousNew = 0;
  for (const entry of levels) {
    const cost = entry.meritTotal - previousOld;
    previousOld = entry.meritTotal;
    entry.meritTotal = previousNew + Math.min(cost, cap);
    previousNew = entry.meritTotal;
  }
  const after = packs.levelTrack.afterFinalLevel;
  if (after?.meritPerReward) after.meritPerReward = Math.min(after.meritPerReward, cap);
}

const dayName = (day) => new Date(Date.UTC(2027, 0, 1 + day)).toISOString().slice(0, 10);

/** The receipt one bout files, as the game files it today (or, with `watchedSource`, as a proposal would). */
function boutReceipt(way, { serial, won, day, watchedSource, reel }) {
  const base = { matchId: `pace-${serial}`, mode: "quick-duel", table: "vs-bots", result: won ? "win" : "loss", rounds: way.rounds, difficulty: "certified", promotions: PROMOTIONS, opponents: 1, day, at: null };
  const event = way.kind === "ladder" ? { event: "field-test" } : way.kind === "story" ? { event: "story-mode" } : {};
  if (way.play === "hand") return { ...base, ...event };
  if (way.play === "watched") return { ...base, ...event, control: { turns: TURNS, autoTurns: TURNS, ...(way.speed > 1 ? { watchedSpeeds: { [way.speed]: TURNS } } : {}) } };
  if (way.play === "unwatched") return { ...base, ...event, control: { turns: TURNS, autoTurns: TURNS, unwatchedTurns: TURNS } };
  // The Ladder's auto-battle files on the auto-battle table. Today a reel watched to its end files as ladder-watched
  // with its seconds on screen (engine/economy/watched-source.mjs); auto-continue's unwatched bouts as auto-continue.
  if (!watchedSource && reel) return { ...base, ...event, table: "auto-battle", played: {}, timesheet: { source: way.source, watchedSeconds: reel / (way.speed ?? 1), reelSeconds: reel } };
  const source = way.play === "ladder-unwatched" ? "auto-continue" : watchedSource ? "ladder-watched" : "ladder-auto";
  const kind = source === "ladder-watched" ? { event: WATCHED_LADDER_EVENT } : event;
  return { ...base, ...kind, table: "auto-battle", played: {}, timesheet: { source } };
}

/** A career at Level `level`, as if it had just got there. */
export function careerAt(economy, level) {
  const state = economy.newCareer({ profileId: "pace", createdAt: "2027-01-01T00:00:00Z", rngSeed: 7 });
  const total = economy.levels.find((entry) => entry.level === level)?.meritTotal ?? 0;
  return { ...state, merit: total, levelFloor: level };
}

/** The Merit that takes a career from Level `level` to the next (past the last level: the post-30 bonus step). */
export function levelCost(economy, level) {
  const at = economy.levels.find((entry) => entry.level === level);
  const next = economy.levels.find((entry) => entry.level === level + 1);
  if (next) return next.meritTotal - at.meritTotal;
  return economy.packs.levelTrack.afterFinalLevel?.meritPerReward ?? 6500;
}

/** Play `way` for one session of `sessionMinutes` on `day`; returns the state and the minutes used, stopping at `goal`. */
function playSession(economy, state, way, { rng, day, sessionMinutes, proposal, counter, goal = Infinity, reelDay = REEL_SAMPLE_DAY, partialBout = false }) {
  // A watched reel takes its own seconds at its speed, plus the time between reels (`gapSeconds`), from the reel
  // sample dealt on `reelDay` (never the clock: the day's Building Notice changes the reels).
  const reels = way.reels && !proposal ? ladderReelSeconds({ day: reelDay }) : null;
  const reelAt = (serial) => (reels ? reels[serial % reels.length] : null);
  const minutesOf = (reel) => (reel ? (reel / (way.speed ?? 1) + way.gapSeconds) / 60 : proposal && way.clock ? way.clock : way.minutes);
  let used = 0;
  while (used + minutesOf(reelAt(counter.serial + 1)) <= sessionMinutes + 1e-9 && state.merit < goal) {
    counter.serial += 1;
    const reel = reelAt(counter.serial);
    const filed = economy.applyMatchResult(state, boutReceipt(way, { serial: counter.serial, won: rng.next() < way.winRate, day, watchedSource: Boolean(proposal), reel }));
    state = filed.state;
    counter.tickets = (counter.tickets ?? 0) + filed.payroll.tickets;
    used += minutesOf(reel);
    if (way.kind === "ladder" && counter.serial % 24 === 0) {
      const passed = rng.next() < way.passRate;
      const hand = way.play === "hand";
      const source = way.play === "ladder-unwatched" || way.source === "auto-continue-watched" ? "auto-continue" : proposal ? "ladder-watched" : "ladder-auto";
      // The run's commendation names the share of its bouts whose reels were watched, as the game files it
      // (app/ladder/ladder-run-view.tsx): that part counts like a watched reel.
      // That part counts by the share of their 1x length the watched reels played (`watchedPace`).
      const watchedShare = !proposal && way.play === "ladder-watched" ? 1 : 0;
      const watchedPace = Math.min(1, 1 / (way.speed ?? 1));
      const commended = economy.applyFieldTestRun(state, { runId: `run-${counter.serial}`, floorsCleared: passed ? 7 : 4, passed, firstPassWithFighter: false, foughtShare: hand ? 1 : 0, watchedShare, watchedPace, day, at: null, timesheetSource: source });
      state = commended.state;
      counter.tickets = (counter.tickets ?? 0) + commended.payroll.tickets;
    }
  }
  // The session's last minutes, too short for a whole bout, count by time: that share of the next bout's level credit,
  // priced without filing it (a measure of the rate, not a receipt).
  let partial = 0;
  if (partialBout && used < sessionMinutes && state.merit < goal) {
    const reel = reelAt(counter.serial + 1);
    const next = economy.applyMatchResult(state, boutReceipt(way, { serial: counter.serial + 1, won: rng.next() < way.winRate, day, watchedSource: Boolean(proposal), reel }));
    partial = ((sessionMinutes - used) / minutesOf(reel)) * (next.state.merit - state.merit);
  }
  return { state, used, partial };
}

/** Minutes of play (one session a day) to go from Level `level` to the next, playing one way only. */
export function minutesPerLevelUp(economy, wayId, level, { sessionMinutes = SESSION_MINUTES, proposal = null } = {}) {
  const way = WAYS[wayId];
  const rng = new Rng(11 + level * 101);
  const counter = { serial: 0 };
  let state = careerAt(economy, level);
  const goal = state.merit + levelCost(economy, level);
  let minutes = 0;
  const perSession = [];
  for (let session = 0; session < MAX_SESSIONS; session += 1) {
    const start = state.merit;
    const played = playSession(economy, state, way, { rng, day: dayName(session), sessionMinutes, proposal, counter, goal });
    state = played.state;
    minutes += played.used;
    if (state.merit >= goal) return { minutes, sessions: session + 1 };
    perSession.push(state.merit - start);
  }
  // Not there after MAX_SESSIONS: extrapolate from the last ten sessions' rate.
  const recent = perSession.slice(-10).reduce((sum, merit) => sum + merit, 0) / 10;
  if (recent <= 0) return { minutes: Infinity, sessions: Infinity };
  const more = Math.ceil((goal - state.merit) / recent);
  return { minutes: minutes + more * sessionMinutes, sessions: MAX_SESSIONS + more, extrapolated: true };
}

/**
 * Merit counted toward the level and paid, Tickets and bouts, in one fresh-day session at Level 10. `reelDay`: the day
 * the watched Ladder reels are dealt on (default REEL_SAMPLE_DAY), so the result is the same whatever the clock says.
 * `partialBout`: the last minutes, too short for a whole bout, count that share of the next bout's level credit (the
 * rate, not a receipt: `paid`, Tickets and bouts are the whole bouts filed). OPA-3's measures use it.
 */
export function sessionYield(economy, wayId, { sessionMinutes = SESSION_MINUTES, proposal = null, speed = 1, reelDay = REEL_SAMPLE_DAY, partialBout = false } = {}) {
  let state = careerAt(economy, 10);
  const merit = state.merit;
  const paid = economy.lifetimeMerit(state);
  const counter = { serial: 0, tickets: 0 };
  const played = playSession(economy, state, { ...WAYS[wayId], speed }, { rng: new Rng(5), day: dayName(0), sessionMinutes, proposal, counter, reelDay, partialBout });
  state = played.state;
  return { counted: state.merit - merit + played.partial, paid: economy.lifetimeMerit(state) - paid, tickets: counter.tickets, bouts: counter.serial };
}

/** OPA-3's band: a watched way at 1x, past full pay, counts −5%..0% of the Ladder by hand. */
export const WATCHED_BAND = [0.95, 1];
/**
 * The sessions each watched way is held to: the auto-continue chain at a half hour and an hour (OPA-3), the stop's reel
 * at an hour (a half hour by hand is four whole bouts, which no reel factor can match within 5% at both lengths).
 */
export const BAND_SESSIONS = { "ladder-chain-watched": [30, 60], "ladder-watched": [60] };

/**
 * A watched way's level credit against the Ladder by hand on each notice's pinned day (ladder-reels noticeDays) and
 * session length: `[{ notice, day, minutes, ratio }]`. Both sides count the session's last, partial bout by time
 * (lead, Jan 2: a half hour by hand is four whole bouts and 3.2 minutes, which count too). Pure: every day is passed in.
 */
export function watchedBandRatios(economy, wayId, { days = noticeDays(), sessions = BAND_SESSIONS[wayId] } = {}) {
  return sessions.flatMap((minutes) => {
    const hand = sessionYield(economy, "ladder-hand", { sessionMinutes: minutes, partialBout: true }).counted;
    return days.map(({ notice, day }) => ({ notice, day, minutes, ratio: sessionYield(economy, wayId, { sessionMinutes: minutes, reelDay: day, partialBout: true }).counted / hand }));
  });
}

/**
 * The factor of a watched way of the Ladder (earnRules.clearance.watchedReelShare[its source]), to a thousandth: the
 * middle of the factors at which every notice's pinned day, at the way's sessions (BAND_SESSIONS), lands inside the band
 * (lead, Dec 24: Auto is never second-class on any Building Notice), both played through the real payroll over the
 * seeded reels with the way's own time between them. Null when no factor fits every day.
 */
export function watchedReelShareFor(economy, wayId, { days = noticeDays(), sessions = BAND_SESSIONS[wayId] } = {}) {
  const inputs = loadEconomyInputs();
  const { source } = WAYS[wayId];
  const ratiosAt = (thousandths) => {
    const packs = structuredClone(economy.packs);
    packs.earnRules.clearance.watchedReelShare = { ...packs.earnRules.clearance.watchedReelShare, [source]: thousandths / 1000 };
    return watchedBandRatios(createEconomy(packs, inputs.cards, inputs.stamps, inputs.options), wayId, { days, sessions }).map(({ ratio }) => ratio);
  };
  // Credit rises with the factor: bisect for the lowest factor whose every ratio reaches the floor, and the highest
  // whose every ratio stays under the ceiling; the factor is their middle.
  const bisect = (fits, low, high, lowest) => {
    while (low < high) {
      const mid = lowest ? Math.floor((low + high) / 2) : Math.ceil((low + high) / 2);
      if (fits(mid) === lowest) high = lowest ? mid : mid - 1; else low = lowest ? mid + 1 : mid;
    }
    return low;
  };
  const floor = bisect((k) => Math.min(...ratiosAt(k)) >= WATCHED_BAND[0], 1, 2000, true);
  const ceiling = bisect((k) => Math.max(...ratiosAt(k)) <= WATCHED_BAND[1], 1, 2000, false);
  if (floor > ceiling) return null;
  return Math.round((floor + ceiling) / 2) / 1000;
}

/** The economy as it is (no id) or under a proposal. */
export function economyFor(proposal, options = {}) {
  const inputs = loadEconomyInputs();
  const packs = proposal ? applyProposal(structuredClone(inputs.packs), proposal, options) : inputs.packs;
  return { economy: createEconomy(packs, inputs.cards, inputs.stamps, inputs.options), proposal };
}

function show(minutes) {
  if (!Number.isFinite(minutes)) return "never";
  if (minutes < 120) return `${Math.round(minutes)} min`;
  return `${(minutes / 60).toFixed(1)} h`;
}

function report(proposalId, sessionMinutes, typical) {
  const proposal = proposalId ? { ...PROPOSALS[proposalId], ...calibrate(PROPOSALS[proposalId]) } : null;
  const { economy } = economyFor(proposal);
  const { economy: storyEconomy } = economyFor(proposal, { storyQuickFile: true });
  console.log(`\n## ${proposal ? proposal.label : "Today (main)"}: minutes of play per level-up, ${sessionMinutes}-minute sessions, one a day`);
  if (proposal) console.log(`Derived: ${JSON.stringify({ autoBattleShare: proposal.autoBattleShare, matShare: proposal.matShare, weights: proposal.weights, unwatchedDaily: proposal.unwatchedDaily, levelCostCap: proposal.levelCostCap })}`);
  console.log(`| Way | ${LEVELS.map((level) => `L${level}→${level === 30 ? "bonus" : level + 1} (${levelCost(economy, level)})`).join(" | ")} | Counted / paid in a session at L10 |`);
  console.log(`|---|${LEVELS.map(() => "---|").join("")}---|`);
  for (const wayId of Object.keys(WAYS)) {
    const rowEconomy = wayId === "story-unwatched" ? storyEconomy : economy;
    const cells = LEVELS.map((level) => {
      const { minutes, sessions, extrapolated } = minutesPerLevelUp(rowEconomy, wayId, level, { sessionMinutes, proposal });
      return `${show(minutes)}${sessions > 1 && Number.isFinite(sessions) ? ` (${sessions} sessions${extrapolated ? ", est." : ""})` : ""}`;
    });
    const { counted, paid } = sessionYield(rowEconomy, wayId, { sessionMinutes, proposal });
    console.log(`| ${WAYS[wayId].label} | ${cells.join(" | ")} | ${counted} / ${paid} |`);
  }
  if (!typical) return;
  // The typical 45-minute player of progression-measure.mjs (a quarter of turns on Auto at 2x, time away on). The
  // simulator files mat Auto only, so this shows what the curve and the mat levers do, not the Ladder reel's.
  const hours = typicalHoursToLevels(economy, { away: FIT_AWAY, horizon: 140 });
  console.log(`Typical player (progression-measure, time away on), median hours to Level 5 / 10 / 20 / 30: ${[5, 10, 20, 30].map((level) => (hours[level - 1].hours === null ? "-" : hours[level - 1].hours.toFixed(1))).join(" / ")}; Level 30 at ${economy.levels.at(-1).meritTotal} Merit`);
}

function main() {
  const arg = (name) => process.argv.find((value) => value.startsWith(`--${name}=`))?.split("=")[1];
  const sessionMinutes = Number(arg("session") ?? SESSION_MINUTES);
  const all = process.argv.includes("--all");
  const ids = all ? [null, "a", "b", "b0", "c"] : [arg("proposal") ?? null];
  for (const id of ids) report(id, sessionMinutes, all);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
