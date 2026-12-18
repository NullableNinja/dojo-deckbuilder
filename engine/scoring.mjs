// The shared scoring vocabulary (cleanup F2): one generic reader over the engine event log. A scoring rule says which
// event counts ("on"), which of those events qualify ("where"), what each one is worth ("add") and how much the rule
// may pay in a quarter or a day ("cap"). A clause is an objective test over a finished match ("win with 10+ HP",
// "within 6 rounds", "without buying from the Market"). Both are data in content/scoring.json, checked against
// content/scoring.schema.json. Hit Your Numbers, Rivalry, Office Pool and Job Board bonus clauses all read through
// here. Scoring only reads the log: it never changes damage, HP or any rule. Pure, deterministic, framework-free;
// it never names a card.

import { schemaProblems } from "./content/schema-check.mjs";

/** Rounds per quarter when the scoring file does not say. */
export const DEFAULT_QUARTER_ROUNDS = 2;

const isAttack = (event) => event.type === "attack";
const fullyBlocked = (event) => event.damage === 0 && event.defense != null;

/**
 * Every event kind a rule may score, as the engine log records it: which log entries are that kind, and which seat
 * the entry belongs to. "block" reads the same attack entry from the defender's side, when they put up a defense card.
 */
export const EVENT_KINDS = /* @__PURE__ */ Object.freeze({
  attack: { matches: isAttack, seatOf: (event) => event.attacker },
  block: { matches: (event) => isAttack(event) && event.defense != null, seatOf: (event) => event.defender },
  knockout: { matches: (event) => event.type === "knockout", seatOf: (event) => event.by },
  purchase: { matches: (event) => event.type === "purchase", seatOf: (event) => event.player },
  combo: { matches: (event) => event.type === "combo-completed", seatOf: (event) => event.player },
  reaction: { matches: (event) => event.type === "reaction", seatOf: (event) => event.player },
  promotion: { matches: (event) => event.type === "promotion", seatOf: (event) => event.player },
});

/** The kinds a rule's "on" may name. content/scoring.schema.json lists the same words. */
export const eventKinds = () => Object.keys(EVENT_KINDS);

const kindOf = (on) => {
  const kind = EVENT_KINDS[on];
  if (!kind) throw new Error(`Unknown scoring event kind "${on}". Use one of: ${eventKinds().join(", ")}.`);
  return kind;
};

/** The round of each kind's last entry in the log, so "lastOfRound" can ask "was this the round's closing one?". */
function lastIndexPerRound(events, kind) {
  const last = new Map();
  events.forEach((event, index) => { if (kind.matches(event)) last.set(event.round, index); });
  return last;
}

/** The log entries of one kind that belong to `seat` and pass the rule's `where`, in log order. */
export function matchingEvents(events, on, where = {}, seat = null) {
  const kind = kindOf(on);
  const closing = where.lastOfRound === undefined ? null : lastIndexPerRound(events, kind);
  return events.filter((event, index) => {
    if (!kind.matches(event)) return false;
    if (seat !== null && kind.seatOf(event) !== seat) return false;
    if (where.zone !== undefined && event.zone !== where.zone) return false;
    if (where.blocked !== undefined && fullyBlocked(event) !== where.blocked) return false;
    if (where.minDamage !== undefined && !(Number(event.damage) >= where.minDamage)) return false;
    if (closing && (closing.get(event.round) === index) !== where.lastOfRound) return false;
    return true;
  });
}

/** What one qualifying event is worth under `add`. */
export function eventPoints(add, event) {
  const raw = (add.perEvent ?? 0) + (add.ofDamage ?? 0) * (Number(event.damage) || 0);
  return add.floor ? Math.floor(raw) : raw;
}

const quarterOf = (round, quarterRounds) => Math.max(1, Math.ceil((Number(round) || 1) / quarterRounds));

/** Pays `points` into a rule's running totals without breaking its caps; returns what was actually paid. */
function payWithinCaps(points, cap, ledger, quarter) {
  const quarterSoFar = ledger.quarters.get(quarter) ?? 0;
  let paid = points;
  if (cap.perQuarter !== undefined) paid = Math.min(paid, Math.max(0, cap.perQuarter - quarterSoFar));
  if (cap.perDay !== undefined) paid = Math.min(paid, Math.max(0, cap.perDay - ledger.day));
  ledger.quarters.set(quarter, quarterSoFar + paid);
  ledger.day += paid;
  return paid;
}

/**
 * Score one rule for one seat over an event log.
 * @param {object} rule a scoring rule from content/scoring.json
 * @param {object[]} events the engine event log (game.events or result.events)
 * @param {{ seat: number, quarterRounds?: number, earnedToday?: number, auto?: boolean }} options earnedToday: what this
 *   rule already paid today in earlier matches, so the perDay cap holds across a whole day; auto: the match was Auto's,
 *   so each event is worth the rule's `autoWeight` share of its points (1 when the rule has none) before the caps
 * @returns {{ id: string, count: number, points: number, capped: number, quarters: Record<number, number> }}
 */
export function scoreRule(rule, events, { seat, quarterRounds = DEFAULT_QUARTER_ROUNDS, earnedToday = 0, auto = false }) {
  const cap = rule.cap ?? {};
  const ledger = { quarters: new Map(), day: earnedToday };
  let points = 0;
  let capped = 0;
  const matched = matchingEvents(events, rule.on, rule.where, seat);
  const weight = auto ? Math.min(1, Math.max(0, rule.autoWeight ?? 1)) : 1;
  for (const event of matched) {
    const worth = eventPoints(rule.add, event) * weight;
    const paid = payWithinCaps(worth, cap, ledger, quarterOf(event.round, quarterRounds));
    points += paid;
    capped += worth - paid;
  }
  return { id: rule.id, count: matched.length, points, capped, quarters: Object.fromEntries(ledger.quarters) };
}

/**
 * Score every rule for one seat. `earnedToday` maps a rule id to what it already paid today.
 * @returns {{ total: number, rules: ReturnType<typeof scoreRule>[] }}
 */
export function scoreEvents(rules, events, { seat, quarterRounds = DEFAULT_QUARTER_ROUNDS, earnedToday = {} }) {
  const scored = rules.map((rule) => scoreRule(rule, events, { seat, quarterRounds, earnedToday: earnedToday[rule.id] ?? 0 }));
  return { total: scored.reduce((sum, rule) => sum + rule.points, 0), rules: scored };
}

/**
 * The log a finished match files: its events, plus a "knockout" entry for each knocked-out seat the log does not name
 * when the match was won by knockout. A 1v1 Quick Duel ends on its K.O. without logging one (engine/game-base.mjs
 * checkWinner keeps its certified log bit for bit), so the K.O. that wins the match is added here, at filing.
 * @param {{ events: object[], winner?: number|null, reason?: string, round?: number, players?: { id: number, hp: number }[] }} record
 */
export function filedEvents(record) {
  const events = record.events ?? [];
  if (record.winner == null || record.reason !== "knockout") return events;
  const named = new Set(events.filter((event) => event.type === "knockout").map((event) => event.player));
  const missing = (record.players ?? []).filter((player) => player.id !== record.winner && player.hp <= 0 && !named.has(player.id));
  if (!missing.length) return events;
  return [...events, ...missing.map((player) => ({ type: "knockout", player: player.id, by: record.winner, round: record.round ?? lastRound(events) }))];
}

// ---- Clauses -------------------------------------------------------------------------------------------------------

const lastRound = (events) => events.reduce((round, event) => Math.max(round, Number(event.round) || 0), 0);
const winnerOf = (record) => record.winner ?? record.events?.findLast?.((event) => event.type === "victory")?.player ?? null;

/** Each test a clause may hold, read from a finished match record ({ events, winner?, rounds?, players? }). */
const CLAUSE_TESTS = {
  won: (expected, record, seat) => ({ passed: (winnerOf(record) === seat) === expected, actual: winnerOf(record) === seat }),
  minHp: (min, record, seat) => {
    const hp = record.players?.find((player) => player.id === seat)?.hp;
    return { passed: Number.isFinite(hp) && hp >= min, actual: hp ?? null };
  },
  maxRounds: (max, record) => {
    const rounds = record.rounds ?? lastRound(record.events ?? []);
    return { passed: rounds <= max, actual: rounds };
  },
  counts: (counts, record, seat) => {
    const actual = counts.map((count) => matchingEvents(record.events ?? [], count.on, count.where, seat).length);
    const passed = counts.every((count, index) => actual[index] >= (count.min ?? 0) && actual[index] <= (count.max ?? Infinity));
    return { passed, actual };
  },
};

/** The clause tests content/scoring.schema.json allows; a clause must hold at least one. */
export const clauseTests = () => Object.keys(CLAUSE_TESTS);

/**
 * Judge an objective clause for one seat over a finished match. Every test the clause holds must pass.
 * @param {object} clause a clause from content/scoring.json
 * @param {{ events: object[], winner?: number|null, rounds?: number, players?: { id: number, hp: number }[] }} record
 *   the engine's match result (game.run() / game.result()), or at least its event log
 * @param {number} seat the seat being judged
 * @returns {{ id: string, passed: boolean, tests: Record<string, { passed: boolean, actual: unknown }> }}
 */
export function judgeClause(clause, record, seat) {
  const tests = {};
  for (const name of clauseTests()) if (clause[name] !== undefined) tests[name] = CLAUSE_TESTS[name](clause[name], record, seat);
  const results = Object.values(tests);
  return { id: clause.id, passed: results.length > 0 && results.every((test) => test.passed), tests };
}

// ---- Checking the scoring file -------------------------------------------------------------------------------------

function duplicateIds(entries, label) {
  const seen = new Set();
  return entries.filter((entry) => (seen.has(entry.id) ? true : (seen.add(entry.id), false))).map((entry) => `${label} id "${entry.id}" is used twice.`);
}

/**
 * Every problem with a scoring file: schema problems first (as plain sentences), then what a schema cannot say
 * (unique ids, a rule that can never score, a clause with no test, kind words out of step with the engine).
 */
export function scoringFileProblems(doc, schema) {
  const problems = schemaProblems(doc, schema).map((problem) => `${problem.problem} ${problem.fix}`);
  if (problems.length) return problems;
  const sameWords = (words) => JSON.stringify([...(words ?? [])].sort()) === JSON.stringify([...eventKinds()].sort());
  const ruleKinds = schema.properties?.rules?.items?.properties?.on?.enum;
  const countKinds = schema.properties?.clauses?.items?.properties?.counts?.items?.properties?.on?.enum;
  if (!sameWords(ruleKinds) || !sameWords(countKinds)) problems.push(`The schema's "on" words differ from engine/scoring.mjs EVENT_KINDS (${eventKinds().join(", ")}).`);
  problems.push(...duplicateIds(doc.rules, "Rule"), ...duplicateIds(doc.clauses ?? [], "Clause"));
  for (const rule of doc.rules) {
    if (!rule.add.perEvent && !rule.add.ofDamage) problems.push(`Rule "${rule.id}" adds nothing: give it perEvent or ofDamage.`);
  }
  for (const clause of doc.clauses ?? []) {
    if (!clauseTests().some((name) => clause[name] !== undefined)) problems.push(`Clause "${clause.id}" has no test: give it one of ${clauseTests().join(", ")}.`);
  }
  return problems;
}
