import rulesJson from "../data/rules.json" with { type: "json" };

type QuickDuelSupportStatus = "supported" | "planned" | "not-applicable";

type QuickDuelHouseRule = {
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

export const HOUSE_RULES = canonicalHouseRules;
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
