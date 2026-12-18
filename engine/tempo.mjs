/**
 * Tempo, the once-a-round bonus (rules: Tempo; content/dojo-game.json `turn.tempo`). Framework-free and pure: the
 * rule is data, and nothing here knows a card, a fighter or a printing.
 *
 *   holder        who may use Tempo this round:
 *                   "acts-first"  the fighter who acts before the opposing fighter in the round's locked turn order
 *                                 (in a duel, whoever goes first). Speed is read once, at Honor.
 *                   "faster"      the fighter whose current Speed is higher when the card is played (the earlier rule;
 *                                 data without a `tempo` block plays it).
 *   tieBreak      "alternate": a Speed tie goes to the seat nearest the referee marker, which passes every round.
 *   perSpeedLead  Tempo grows by this much per point of Speed lead (0: a flat bonus)...
 *   max           ...up to this. It never drops below the printed base (`turn.tempoAttackPower` on an Attack,
 *                 `turn.tempoDefenseGuard` on a Defense), so a tie or a 1-point lead gives the base.
 *   bosses        false: a Boss never holds or spends Tempo.
 *
 * Stacking: what a printed card or Location adds to Tempo ("Tempo gives +2 instead of +1") is added on top of this
 * bonus (engine/game-base.mjs resolveAttack), so a Location's +1 turns Tempo +1 into +2 and Tempo +2 into +3.
 */

const TEMPO_HOLDERS = /* @__PURE__ */ Object.freeze(["acts-first", "faster"]);
const TEMPO_TIE_BREAKS = /* @__PURE__ */ Object.freeze(["alternate"]);

const number = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

/** The Tempo rule a definition plays, with its defaults filled in. */
export function tempoRule(definition) {
  const turn = definition?.turn ?? {};
  const block = turn.tempo ?? {};
  return {
    holder: block.holder ?? "faster",
    tieBreak: block.tieBreak ?? "alternate",
    perSpeedLead: number(block.perSpeedLead),
    max: block.max === undefined || block.max === null ? null : number(block.max),
    base: { attack: number(turn.tempoAttackPower), guard: number(turn.tempoDefenseGuard) },
  };
}

/** Problems with a definition's `turn.tempo` block (empty when it is sound or absent). */
export function tempoRuleProblems(definition) {
  const block = definition?.turn?.tempo;
  if (block === undefined) return [];
  const problems = [];
  if (!TEMPO_HOLDERS.includes(block.holder)) problems.push(`turn.tempo.holder must be one of ${TEMPO_HOLDERS.join(", ")}`);
  if (block.tieBreak !== undefined && !TEMPO_TIE_BREAKS.includes(block.tieBreak)) problems.push(`turn.tempo.tieBreak must be one of ${TEMPO_TIE_BREAKS.join(", ")}`);
  if (block.perSpeedLead !== undefined && !(Number.isInteger(block.perSpeedLead) && block.perSpeedLead >= 0)) problems.push("turn.tempo.perSpeedLead must be a whole number, 0 or more");
  if (block.max !== undefined && !(Number.isInteger(block.max) && block.max >= 1)) problems.push("turn.tempo.max must be a whole number, 1 or more");
  if (block.bosses !== undefined && block.bosses !== false) problems.push("turn.tempo.bosses must be false: a Boss never uses Tempo");
  return problems;
}

/** What Tempo gives one strike, for a Speed lead (the holder's Speed minus the opposing fighter's). */
export function tempoBonus(rule, use, lead) {
  const base = use === "guard" ? rule.base.guard : rule.base.attack;
  if (!rule.perSpeedLead) return base;
  const grown = Math.max(base, Math.floor(number(lead)) * rule.perSpeedLead);
  return rule.max === null ? grown : Math.max(base, Math.min(rule.max, grown));
}

/** Whether `id` acts before `other` in a locked turn order (a fighter not in the order acts after everyone in it). */
export function actsBefore(order, id, other) {
  const mine = (order ?? []).indexOf(id), theirs = (order ?? []).indexOf(other);
  return mine >= 0 && (theirs < 0 || mine < theirs);
}
