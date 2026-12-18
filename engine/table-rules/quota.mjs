// Hit Your Numbers: the house rule "Quota" as a table rule (docs/cleanup/pages-combo-ideas.md idea 3; the hook points
// are documented in ./hooks.mjs). Every `quarterRounds` rounds a quarter closes: each fighter's quarter is scored over
// the event log by the scoring vocabulary (engine/scoring.mjs, content/scoring.json `quota`), filed as met or missed
// against the quarter's target, and then each fighter is offered a seeded pick of Perks: one more scoring rule for
// their later quarters. The offer is an engine pendingChoice of kind "perk", so a replay records and replays it.
//
// Scoring only reads the log: it never changes damage, HP or any rule, and a missed quota never ends the bout (it is a
// scored loss on the receipt). Everything the rule knows lives in the event log ("quota-filed" and "quota-perk"
// events), so a copied, restored or replayed game carries it with no extra state. It never names a card.

import scoringJson from "../../content/scoring.json" with { type: "json" };
import { DEFAULT_QUARTER_ROUNDS, scoreRule } from "../scoring.mjs";
import { Rng } from "../rng.mjs";

export const QUOTA_RULE_ID = "quota";
export const PERK_CHOICE = "perk";
const FILED = "quota-filed";
const PERK_TAKEN = "quota-perk";

/** The quota tables from a scoring file (content/scoring.json by default), with each Perk's scoring rule attached. */
export function quotaTables(doc = scoringJson) {
  const ruleById = new Map(doc.rules.map((rule) => [rule.id, rule]));
  const quota = doc.quota;
  return {
    quarterRounds: doc.quarterRounds ?? DEFAULT_QUARTER_ROUNDS,
    rules: quota.rules.map((id) => ruleById.get(id)),
    targets: quota.targets,
    offer: quota.offer,
    perks: quota.perks.map((perk) => ({ ...perk, scoring: ruleById.get(perk.rule) })),
  };
}

/** What a schema cannot say about the quota tables: every rule and Perk names a rule that exists, Perk ids are unique. */
export function quotaProblems(doc = scoringJson) {
  if (!doc.quota) return [];
  const ruleIds = new Set(doc.rules.map((rule) => rule.id));
  const problems = [];
  for (const id of doc.quota.rules) if (!ruleIds.has(id)) problems.push(`Quota rule "${id}" is not a scoring rule.`);
  const perkIds = new Set();
  for (const perk of doc.quota.perks) {
    if (!ruleIds.has(perk.rule)) problems.push(`Perk "${perk.id}" names rule "${perk.rule}", which is not a scoring rule.`);
    if (perkIds.has(perk.id)) problems.push(`Perk id "${perk.id}" is used twice.`);
    perkIds.add(perk.id);
  }
  return problems;
}

const TABLES = /* @__PURE__ */ quotaTables();

/** The target for a quarter (1-based): the quarter's entry, or the last one once the list runs out. */
export const quarterTarget = (quarter, targets = TABLES.targets) => targets[Math.min(quarter, targets.length) - 1];

/** The quarter (1-based) a round belongs to. */
export const quarterOfRound = (round, quarterRounds = TABLES.quarterRounds) => Math.max(1, Math.ceil((Number(round) || 1) / quarterRounds));

/** The seats that keep a quota: every fighter at the table except a Boss. */
const quotaSeats = (game) => game.players.filter((player) => !player.isBoss).map((player) => player.id);

/** The Perks a seat has taken, in order, as { perk, quarter } (the quarter that closed before it was taken). */
export function perksTaken(events, seat) {
  return events.filter((event) => event.type === PERK_TAKEN && event.player === seat).map((event) => ({ perk: event.perk, quarter: event.quarter }));
}

/** The quarters filed for a seat so far, in order. */
export function quartersFiled(events, seat) {
  return events.filter((event) => event.type === FILED && event.player === seat);
}

/**
 * A seat's score for one quarter, line by line: the base rules plus every Perk taken before that quarter opened, each
 * held to its own per-quarter cap.
 */
export function quarterScore(events, seat, quarter, tables = TABLES) {
  // A Perk is stamped with the quarter that closed before it was taken, so it scores from the next quarter on and never
  // retroactively in the quarter it closed.
  const held = new Set(perksTaken(events, seat).filter((taken) => taken.quarter < quarter).map((taken) => taken.perk));
  const rules = [...tables.rules, ...tables.perks.filter((perk) => held.has(perk.id)).map((perk) => perk.scoring)];
  // Each rule's own per-quarter cap (in content/scoring.json) is what stops a Perk like Overhead being farmed
  // (docs/cleanup/pages-combo-ideas.md idea 3).
  const lines = rules.map((rule) => ({ id: rule.id, label: rule.label ?? rule.id, points: scoreRule(rule, events, { seat, quarterRounds: tables.quarterRounds }).quarters[quarter] ?? 0 }));
  return { quarter, target: quarterTarget(quarter, tables.targets), points: lines.reduce((sum, line) => sum + line.points, 0), lines };
}

/** Where a seat stands now: the open quarter's score so far, the quarters filed, and the Perks held. */
export function quotaStanding(game, seat, tables = TABLES) {
  const filed = quartersFiled(game.events, seat);
  const quarter = quarterOfRound(game.round, tables.quarterRounds);
  return {
    open: quarterScore(game.events, seat, quarter, tables),
    roundsLeft: quarter * tables.quarterRounds - (Number(game.round) || 1) + 1,
    filed: filed.map((event) => ({ quarter: event.quarter, points: event.points, target: event.target, met: event.met })),
    perks: perksTaken(game.events, seat).map((taken) => tables.perks.find((perk) => perk.id === taken.perk)).filter(Boolean),
  };
}

/** The quota line for a finished bout's receipt: quarters met and missed, and whether the shift is a scored loss. */
export function quotaReceipt(events, seat) {
  const filed = quartersFiled(events, seat);
  const met = filed.filter((event) => event.met).length;
  return { quarters: filed.length, met, missed: filed.length - met, shift: filed.length && met === filed.length ? "met" : filed.length ? "missed" : "none" };
}

/** A seeded offer of Perks the seat does not hold yet: the same seed, quarter and seat always offer the same Perks. */
export function perkOffer(game, seat, quarter, tables = TABLES) {
  const held = new Set(perksTaken(game.events, seat).map((taken) => taken.perk));
  const open = tables.perks.filter((perk) => !held.has(perk.id));
  const rng = new Rng(((Number(game.seed) || 1) * 7919 + quarter * 104729 + seat * 1299709) >>> 0);
  return rng.shuffle([...open]).slice(0, tables.offer);
}

function closeQuarter(game, quarter, round, tables = TABLES) {
  for (const seat of quotaSeats(game)) {
    const score = quarterScore(game.events, seat, quarter, tables);
    game.emit({ type: FILED, player: seat, quarter, round, points: score.points, target: score.target, met: score.points >= score.target });
  }
  // The closing quarter is still filed when the bout ends on its last round, so the receipt counts it; a Perk for a
  // quarter that will never be played is not offered.
  if (game.winner !== null && game.winner !== undefined) return;
  for (const seat of quotaSeats(game)) {
    if (game.players[seat]?.eliminated) continue;
    const offer = perkOffer(game, seat, quarter, tables);
    if (!offer.length) continue;
    game.offerChoice({
      kind: PERK_CHOICE,
      playerId: seat,
      quarter,
      prompt: `Quarter ${quarter} filed. Pick a Perk for the next quarter.`,
      options: offer.map((perk) => ({ id: perk.id, label: perk.scoring.label ?? perk.id })),
    });
  }
}

/** @type {import("./hooks.mjs").TableRule} */
export const quotaRule = {
  id: QUOTA_RULE_ID,
  enabled: (game) => Boolean(game.tableOptions?.houseRules?.includes(QUOTA_RULE_ID)),
  onRoundEnd(game, round) {
    if (round % TABLES.quarterRounds === 0) closeQuarter(game, quarterOfRound(round), round);
  },
  choiceKinds: {
    [PERK_CHOICE]: {
      resolve(game, pending, selected) {
        game.emit({ type: PERK_TAKEN, player: pending.playerId, perk: selected, quarter: pending.quarter });
        // Each seat's offer queues behind the first (offerChoice never overwrites), so answering one shows the next.
        game.presentQueuedChoice();
        return true;
      },
      // A computer takes the first Perk offered (the offer is already seeded).
      defaultOption: (game, pending) => pending.options[0].id,
    },
  },
};
