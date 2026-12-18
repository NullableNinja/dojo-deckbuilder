// The one-line effect a compact card face shows (docs/card-faces-plan.md, section 2.7), generated from the card's
// structured effect program, never written by hand, so it cannot drift from the rules. Grammar:
//   "<When>: <effect>, <effect> · <limit>"   "give" is the opponent, "gain" is you; Katas and Consumables leave out
//   "Play:" (playing them is the whole point). Examples: "Hit: give 1 Paper Cut", "After: draw 1, discard 1 · 1/turn".
// All or nothing: if any step is a shape this grammar can't phrase, it returns null and the face shows the trigger
// label and "Read" instead of half a sentence. Presentation text, not card copy. Pure, no imports.

export type ProgramStep = {
  action?: string; target?: string; amount?: number; stacks?: number; status?: string; duration?: string; trigger?: string;
  conditions?: ProgramCondition[]; then?: ProgramStep[]; options?: unknown; limit?: { per?: string } | null;
};
type ProgramCondition = { kind?: string; target?: string; status?: string; value?: unknown; amount?: unknown; operator?: string };
type ChoiceOption = { effects?: ProgramStep[] };
type HandlerOptions = { handler?: string; amount?: number; zones?: string[]; operation?: string; program?: ProgramStep[] };

/** Families that are played for their effect: "Play:" goes without saying. */
const IMPLIED_PLAY = new Set(["kata", "consumable", "reaction", "junk"]);
const WHEN: Readonly<Record<string, string>> = {
  onPlay: "Play", onAttackDeclared: "Play", onDefenseDeclared: "Play", onHit: "Hit", onBlock: "Block", afterResolve: "After",
  passive: "", onInitiate: "Initiate", onEquip: "Equip", onHide: "Hide", activate: "Use",
};
const ZONES = new Set(["High", "Mid", "Low"]);

const count = (step: ProgramStep) => step.amount ?? step.stacks ?? 1;
const allPhrased = (parts: (string | null)[]): parts is string[] => parts.length > 0 && parts.every(Boolean);

function phraseChoice(step: ProgramStep): string | null {
  if (Array.isArray(step.options)) {
    const options = (step.options as ChoiceOption[]).map((option) => (option.effects ?? []).map(phraseStep));
    return options.every(allPhrased) ? options.map((parts) => parts.join(", ")).join(" or ") : null;
  }
  const options = (step.options ?? {}) as HandlerOptions;
  const handler = options.handler ?? "";
  // Handler ids are namespaced ("paperfu.weaponContribution"), so match on the name's end.
  if (handler.endsWith("weaponContribution")) return `Attacks +${options.amount} Power`;
  if (handler.endsWith("armorContribution")) {
    const zones = options.zones ?? [];
    return `${zones.length === 1 ? zones[0] : zones.map((zone) => zone[0]).join("/")} Armor ${options.amount}`;
  }
  if (options.operation === "commitDefense") {
    const program = options.program ?? [];
    const guard = program.filter((entry) => entry.action === "modifyGuard").map(phraseStep);
    if (!guard.every(Boolean)) return null;
    const after = program.filter((entry) => entry.trigger === "onBlock").map((entry) => phraseAbility(entry, "combo"));
    if (!after.every(Boolean)) return null;
    return [guard.length ? `your Defense ${guard.join(", ")}` : "commit a Defense", ...after].join(" · ");
  }
  return null;
}

/** One step of a program as a few words, or null when the grammar can't phrase it. */
export function phraseStep(step: ProgramStep): string | null {
  const n = count(step);
  const theirs = step.target === "opponent";
  switch (step.action) {
    case "applyStatus": return `${theirs ? "give" : "gain"} ${n} ${step.status}`;
    case "removeStatus": return `${theirs ? "strip" : "remove"} ${n} ${step.status}`;
    case "modifyAttackPower": {
      const signed = typeof n === "number" && n < 0 ? `−${-n}` : `+${n}`;
      return String(step.duration ?? "").startsWith("next") ? `${theirs ? "their " : ""}next Attack ${signed}` : `${signed} Power`;
    }
    case "modifyGuard": return `+${n} Guard`;
    case "modifySpeed": return `+${n} Speed`;
    case "draw": return `draw ${n}`;
    case "discard": return `discard ${n}`;
    case "gainFocus": return `+${n} Focus`;
    case "heal": return `heal ${n}`;
    case "loseHP": return theirs ? `deal ${n} damage` : `lose ${n} HP`;
    case "inspect": return `look at ${n}`;
    case "destroyJunk": return "trash Junk";
    case "choice": return phraseChoice(step);
    case "conditional": {
      const parts = (step.then ?? []).map(phraseStep);
      return allPhrased(parts) ? parts.join(", ") : null;
    }
    default: return null;
  }
}

/** A condition as a short "if" clause; unknown kinds are left out (the trigger label still names the timing). */
function phraseCondition(condition: ProgramCondition): string | null {
  switch (condition.kind) {
    case "hasStatus": return `if ${condition.target === "opponent" ? "they have" : "you have"} ${condition.status}`;
    case "attackZone": return `if ${condition.value}`;
    case "firstAttack": return "1st Attack";
    case "hasEquipment": return "with Equipment";
    case "handSizeAtDeclaration": return `hand ${String(condition.operator ?? "<=").startsWith("<") ? "≤" : "≥"} ${condition.value ?? condition.amount}`;
    case "currentHPAtMostHalfMax": return "at ≤ half HP";
    case "actualAttackCardsPlayedThisTurn": return `${condition.value ?? condition.amount ?? 2}+ Attacks`;
    default: return null;
  }
}

function phraseAbility(ability: ProgramStep, family: string): string | null {
  const body = phraseStep(ability);
  if (!body) return null;
  let when = WHEN[ability.trigger ?? ""] ?? "";
  if (when === "Play" && IMPLIED_PLAY.has(family)) when = "";
  if (when === "Use" && family === "combo") when = "";
  let conditions = (ability.conditions ?? []).map(phraseCondition).filter((text): text is string => Boolean(text));
  const zone = conditions[0]?.startsWith("if ") ? conditions[0].slice(3) : "";
  if (when === "Hit" && ZONES.has(zone)) { when = `${zone} hit`; conditions = conditions.slice(1); }
  // Only the first condition is printed, to keep the face's one-line grammar (docs/card-faces-plan.md, section 2.7).
  const text = `${when ? `${when}: ` : ""}${conditions[0] ? `${conditions[0]}: ` : ""}${body}`;
  const limit = ability.limit?.per === "turn" ? " · 1/turn" : "";
  return `${text[0].toUpperCase()}${text.slice(1)}${limit}`;
}

/** The card's one-line effect from its program, or null when any part can't be phrased (or there is no program). */
export function summarize(program: readonly ProgramStep[] | null | undefined, family: string): string | null {
  if (!program?.length) return null;
  const parts = program.map((ability) => phraseAbility(ability, family));
  return allPhrased(parts) ? parts.join(" · ") : null;
}
