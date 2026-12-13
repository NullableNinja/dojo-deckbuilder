// The house rules Play offers: the canonical ones (content/rules.json, generated into app/data/rules.json) and, after
// them, the HOUSE_RULE_REGISTRY below. The registry is APPEND-ONLY (docs/cleanup/plan.md): a lane that adds a house rule
// adds ONE line to it, its own entry on its own line, and never edits another's; merge desks keep both sides of a
// conflict. The rule's behaviour lives in the engine behind its table option; an entry here only offers it on Play.
import rulesJson from "../data/rules.json" with { type: "json" };

type QuickDuelSupportStatus = "supported" | "planned" | "not-applicable";

export type QuickDuelHouseRule = {
  id: string;
  name: string;
  rule: string;
  category?: string;
  summary?: string;
  notes?: string;
  /** The printings this rule belongs to (content/rules.json); without it, every printing. */
  editions?: string[];
  /** An assist (the Care Package): it helps one player, so shared and friend matches never use it. */
  assist?: boolean;
  quickDuel: {
    status: QuickDuelSupportStatus;
    reason: string;
    /** False when the retiring classic mat does not run the rule (only the shared engine does). */
    classicMat?: boolean;
  };
};


const canonicalHouseRules = (rulesJson as unknown as { houseRules: QuickDuelHouseRule[] }).houseRules;

/** Append-only: one house rule per line, below the canonical ones. Never reorder, edit or remove another lane's line. */
const HOUSE_RULE_REGISTRY: readonly QuickDuelHouseRule[] = [
  ...canonicalHouseRules,
  { id: "escalate", name: "Escalate to HR", category: "Stakes", summary: "Double the stakes; the other side signs or settles.", rule: "At the start of your turn you may escalate: the stake doubles if your opponent signs the memo, or they settle and concede the bout at the old stake. Only the side that did not escalate last may escalate next; the stake stops at ×4.", notes: "Two-player tables only. Against the computer, it reads the match by playing it out before it answers. Merit from a raised stake is capped.", quickDuel: { status: "supported", reason: "The engine plays it as the stakes table option (engine/table-rules/stakes.mjs).", classicMat: false } },
];

/** Every house rule, each id once: the first entry with an id wins, so the registry never shadows a canonical rule. */
export const HOUSE_RULES = HOUSE_RULE_REGISTRY.filter((rule, index) => HOUSE_RULE_REGISTRY.findIndex((entry) => entry.id === rule.id) === index);
export const QUICK_DUEL_HOUSE_RULES = HOUSE_RULES.filter((rule) => rule.quickDuel.status === "supported");
const QUICK_DUEL_HOUSE_RULE_IDS = new Set(QUICK_DUEL_HOUSE_RULES.map((rule) => rule.id));


export function sanitizeQuickDuelHouseRuleIds(value: unknown) {
  if (!Array.isArray(value)) return [] as string[];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && QUICK_DUEL_HOUSE_RULE_IDS.has(id)))];
}


/** Whether a house rule can be played in this printing (a rule without `editions` fits every printing). */
export const houseRuleFitsEdition = (rule: Pick<QuickDuelHouseRule, "editions">, edition: string) => !rule.editions || rule.editions.includes(edition);

/**
 * The chosen house rules a table in this printing records: rules of another printing stay chosen on this device (the
 * player's preference) but never reach that table.
 */
export function houseRulesForEdition(enabledIds: readonly string[], edition: string) {
  return enabledIds.filter((id) => {
    const rule = QUICK_DUEL_HOUSE_RULES.find((entry) => entry.id === id);
    return Boolean(rule && houseRuleFitsEdition(rule, edition));
  });
}
