// The table-rule hook points (engine/table-rules/index.mjs lists the rules). The engine calls these at fixed places;
// each runs the hook of every rule enabled at this table, in registry order. Rules stay data-driven and seeded: they
// read the game and change it only through the game's own methods and its seeded RNG, and they never branch on a
// card's ID or name.

import { TABLE_RULES } from "./index.mjs";

/**
 * @typedef {object} TableRule
 * @property {string} id                                     stable name ("quota", "stakes"); also the save/replay label
 * @property {(game: any) => boolean} enabled                 is this rule on at this table (read game.tableOptions)
 * @property {(game: any, round: number) => void} [onRoundEnd] after a round completes (the table enters Honor)
 * @property {(game: any, event: any) => void} [onAttackResolved] after each strike resolves (its "attack" event)
 * @property {Record<string, ChoiceKind>} [choiceKinds]       pendingChoice kinds this rule raises and answers
 * @property {(game: any, playerId: number) => any[]} [extraActions]  more legal actions for that player now
 * @property {(game: any, action: any) => boolean | undefined} [applyAction]  performs an action it offered (true or
 *                                                            false), or returns undefined when the action is not its own
 */
/**
 * @typedef {object} ChoiceKind
 * @property {(game: any, pending: any, selected: string) => any} resolve  answers the pending choice (already cleared)
 * @property {(game: any, pending: any) => string} [defaultOption]         the option a computer or timeout takes
 */

/** The rules on at this table. */
export const enabledTableRules = (game, rules = TABLE_RULES) => rules.filter((rule) => rule.enabled(game));

/** A round has completed (the table has entered Honor). */
export function tableRulesRoundEnded(game, round, rules = TABLE_RULES) {
  for (const rule of enabledTableRules(game, rules)) rule.onRoundEnd?.(game, round);
}

/** A strike has resolved (its "attack" event was just emitted). */
export function tableRulesAttackResolved(game, event, rules = TABLE_RULES) {
  for (const rule of enabledTableRules(game, rules)) rule.onAttackResolved?.(game, event);
}

/** The enabled rule's handler for a pendingChoice kind, or null when no table rule raised that kind. */
export function tableRuleChoiceKind(game, kind, rules = TABLE_RULES) {
  for (const rule of enabledTableRules(game, rules)) if (rule.choiceKinds?.[kind]) return rule.choiceKinds[kind];
  return null;
}

/** Every extra action the enabled rules offer this player now (none when no rule is on). */
export function tableRuleActions(game, playerId, rules = TABLE_RULES) {
  return enabledTableRules(game, rules).flatMap((rule) => rule.extraActions?.(game, playerId) ?? []);
}

/** Performs an action a rule offered: its result, or undefined when no enabled rule owns the action. */
export function applyTableRuleAction(game, action, rules = TABLE_RULES) {
  for (const rule of enabledTableRules(game, rules)) {
    const result = rule.applyAction?.(game, action);
    if (result !== undefined) return result;
  }
  return undefined;
}
