// The one earn-rule reader for the idea pay rules (content/packs.json earnRules.ideas, docs/cleanup/pages-combo-ideas.md
// F5). Every idea's pay rule lives in that one block, off until its idea ships; this module is the only place that turns
// a rule into grants, so the `practice` gate (a Redo the Meeting bout pays nothing) is enforced once.
//
// A rule: { id, enabled, summary, grants?, eventCard?, cost?, fullPayPerDay?, afterFullPayShare?, unitsPerDay?,
// stakeMultiplier?, stakeCapMerit? }. `eventCard`: the rule also grants the card its event names (the Daily Bout's card),
// as the grant EVENT_CARD. Pure: no clock, no storage, no randomness.

const NOTHING = /* @__PURE__ */ Object.freeze({});
/** The grant of the card an event names: the card, or a foil of it when it is owned (engine/economy/wallet.mjs). */
export const EVENT_CARD = "event-card";

/**
 * What a bout may change. A practice bout (`practice: true`, a redo cut from a saved match) changes nothing: no Merit,
 * no stamps, no records, no run state.
 */
export function earnGate({ practice = false } = {}) {
  const counts = !practice;
  return { pays: counts, stamps: counts, records: counts, runs: counts };
}

/** The idea's rule, or null when it is missing or switched off. */
export function ideaRule(earnRules, id) {
  const rule = (earnRules?.ideas?.rules ?? []).find((entry) => entry.id === id);
  return rule?.enabled ? rule : null;
}

const scaled = (grants, factor) => Object.fromEntries(
  Object.entries(grants ?? {}).map(([currency, amount]) => [currency, Math.floor(amount * factor)]).filter(([, amount]) => amount > 0),
);

/**
 * The grants one event of an idea pays: the rule's per-unit grants x `units` (capped at `unitsPerDay` less
 * `unitsToday`), at `afterFullPayShare` once `fullPaidToday` reaches `fullPayPerDay`. Nothing for a practice bout or a
 * rule that is off.
 */
export function ideaPay(earnRules, id, { units = 1, unitsToday = 0, fullPaidToday = 0, practice = false } = {}) {
  const rule = ideaRule(earnRules, id);
  if (!rule || !earnGate({ practice }).pays) return NOTHING;
  const room = rule.unitsPerDay == null ? units : Math.max(0, Math.min(units, rule.unitsPerDay - unitsToday));
  const share = rule.fullPayPerDay != null && fullPaidToday >= rule.fullPayPerDay ? rule.afterFullPayShare ?? 0 : 1;
  const grants = scaled(rule.grants, room * share);
  return rule.eventCard && room * share > 0 ? { ...grants, [EVENT_CARD]: 1 } : grants;
}

/**
 * The extra Merit a raised stake adds to a bout's `baseMerit`: (stakeMultiplier - 1) x baseMerit, never more than
 * stakeCapMerit. Nothing for a practice bout or a rule that is off.
 */
export function stakeBonus(earnRules, id, { baseMerit = 0, practice = false } = {}) {
  const rule = ideaRule(earnRules, id);
  if (!rule || !earnGate({ practice }).pays) return 0;
  const extra = Math.floor(Math.max(0, baseMerit) * Math.max(0, (rule.stakeMultiplier ?? 1) - 1));
  return Math.min(extra, rule.stakeCapMerit ?? extra);
}

/** What claiming an idea's prize costs (Lost & Found), or nothing when it is free or off. */
export function ideaCost(earnRules, id, { freeClaimsLeft = 0 } = {}) {
  const rule = ideaRule(earnRules, id);
  if (!rule || freeClaimsLeft > 0) return NOTHING;
  return { ...(rule.cost ?? {}) };
}
