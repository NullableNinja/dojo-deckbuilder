/**
 * The Boss verbs of rules revision 3 (docs/bosses-v3.md §4.3). Revision 2's verbs stay (engine/bosses/boss-v2-verbs.mjs);
 * revision 3 changes two of them:
 *   strike   draws from the Boss's own signature Arsenal (`card`, else `zone`), may be a wind-up (`notice: 2` with an
 *            `interrupt` damage), and is answerable by a Block unless the step says `answer: "none"`
 *   guardUp  draws a Boss Defense from that Arsenal (`card`, else `zone`); breaking it is an answer
 * status, deadline and armorPart are revision 2's. Nothing here branches on a Boss's or a card's name or ID.
 *
 * `plan(game, step, planned)` may use the game's seeded RNG (it runs at an announcement); `execute(game, entry)` returns
 * true when the Boss Turn pauses for a defender to answer.
 */
import { attackPower } from "../../bots/bots.mjs";
import { VERBS as V2_VERBS, liveTarget, planTarget } from "../boss-v2-verbs.mjs";

const ZONES = new Set(["High", "Mid", "Low"]);
const TARGETS = new Set(["lowestHp", "highestHp"]);
/** A wind-up lands in the Boss Turn after the one it is announced for. */
export const WINDUP_NOTICE = 2;

const isInt = (value) => Number.isInteger(value);
const between = (value, low, high) => isInt(value) && value >= low && value <= high;
const unknown = (step, keys) => Object.keys(step).filter((key) => !keys.includes(key)).map((key) => `unknown field "${key}"`);

function sourceErrors(step) {
  const errors = [];
  if (step.card !== undefined && (typeof step.card !== "string" || !step.card)) errors.push("card must be a catalog ID");
  if (step.zone !== undefined && !ZONES.has(step.zone)) errors.push("zone must be High, Mid or Low");
  return errors;
}

/** Set aside the next Arsenal card of `subtype` that the step names (its card, else its zone, else any), deck end first;
 * the discard is shuffled in only when needed. */
export function reserveFromArsenal(game, subtype, step) {
  const boss = game.boss;
  const named = (card) => card.subtype === subtype && card.catalogId === step.card;
  const zoned = (card) => card.subtype === subtype && (!step.zone || card.zone === step.zone);
  const any = (card) => card.subtype === subtype;
  // Any card of the subtype is the last resort, so the step still happens; the memo then shows the card's real zone
  // (docs/boss-encounter-v2.md, The five verbs).
  for (const fits of step.card ? [named, any] : [zoned, any]) {
    let at = boss.deck.findLastIndex(fits);
    if (at < 0 && boss.discard.some(fits)) {
      boss.deck = game.rng.shuffle([...boss.deck, ...boss.discard.splice(0)]);
      game.reportShuffle(boss.id, "refill", boss.deck.length);
      at = boss.deck.findLastIndex(fits);
    }
    if (at >= 0) return boss.deck.splice(at, 1)[0];
  }
  return null;
}

const shownCard = (card) => ({ card, cardId: card.catalogId, cardName: card.name, rulesText: card.rulesText ?? null, zone: card.zone });

const strike = {
  validate(step) {
    const errors = [...unknown(step, ["verb", "card", "zone", "power", "target", "notice", "interrupt", "answer"]), ...sourceErrors(step)];
    if (step.power !== undefined && !between(step.power, 0, 5)) errors.push("power must be 0 to 5");
    if (step.target !== undefined && !TARGETS.has(step.target)) errors.push("target must be lowestHp or highestHp");
    if (step.notice !== undefined && step.notice !== WINDUP_NOTICE) errors.push(`notice must be ${WINDUP_NOTICE}`);
    if ((step.notice === undefined) !== (step.interrupt === undefined)) errors.push("a wind-up needs both notice and interrupt");
    if (step.interrupt !== undefined && !between(step.interrupt, 1, 12)) errors.push("interrupt must be 1 to 12");
    if (step.answer !== undefined && step.answer !== "none") errors.push('answer may only be "none"');
    return errors;
  },
  plan(game, step, planned) {
    const card = reserveFromArsenal(game, "Boss Attack", step);
    if (!card) return null;
    const bonus = step.power ?? 0;
    const answerable = step.answer !== "none";
    // One wind-up at a time (a second is planned as a plain strike): one interrupt meter on the phone header, never
    // two (docs/decisions/bosses-v3-engine.md).
    if (step.notice && !game.v3.windup) return { verb: "windup", ...shownCard(card), bonus, power: attackPower(card) + game.boss.atk + bonus, interrupt: step.interrupt, target: step.target, answerable, dealt: 0 };
    return strikeEntry(game, card, { bonus, target: step.target, answerable }, planned);
  },
  execute(game, entry) {
    if (entry.cancelled) { if (entry.card) game.boss.discard.push(entry.card); return false; } // a called-off landing's card is already back
    if (entry.windup) game.windupLands(entry);
    const boss = game.boss;
    const target = liveTarget(game, entry.targetId);
    if (!target) { boss.discard.push(entry.card); return false; }
    if (target.id !== entry.targetId) game.emit({ type: "boss-retarget", card: entry.cardId, from: entry.targetId, to: target.id });
    if (entry.bonus) game.addStatus(boss, { action: "modifyAttackPower", amount: entry.bonus, duration: "nextAttack", sourceId: "plan" });
    if (game.bossTurn.attacks === 0) game.bossTurn.firstTargetId = target.id;
    game.bossTurn.attacks += 1;
    boss.hand.push(entry.card);
    if (game.beginAttack(boss.id, entry.card, { targetId: target.id, zone: entry.zone })) return true; // the defender answers
    boss.hand.splice(boss.hand.indexOf(entry.card), 1); boss.discard.push(entry.card);
    return false;
  },
};

/**
 * A strike as the memo shows it. `power` is the Boss's base for this strike (printed + ATK + announced bonuses); the
 * card's own riders and the defender's answers are decided as it is played. A deadline's due Power rides on the first
 * strike announced after it fired.
 */
export function strikeEntry(game, card, { bonus = 0, target, answerable = true, windup = false }, planned) {
  // A called-off line is only shown: it takes no due Power and no fighter is avoided for it.
  const struck = planned.filter((entry) => entry.verb === "strike" && !entry.cancelled).map((entry) => entry.targetId);
  const chosen = planTarget(game, target, struck);
  const due = struck.length ? 0 : game.takeDuePower();
  const total = bonus + due;
  return { verb: "strike", ...shownCard(card), bonus: total, due, power: attackPower(card) + game.boss.atk + total, targetId: chosen?.id ?? null, answerable, windup, answered: false, cancelled: false };
}

/** A wind-up announced this turn: the Boss only winds up (it lands next turn, `strikeEntry` with `windup`). */
const windup = {
  execute(game, entry) { if (entry.cancelled) return false; game.emit({ type: "boss-windup", card: entry.cardId, zone: entry.zone, power: entry.power, interrupt: entry.interrupt }); return false; },
};

const guardUp = {
  validate(step) { return [...unknown(step, ["verb", "card", "zone"]), ...sourceErrors(step)]; },
  plan(game, step) {
    const card = reserveFromArsenal(game, "Boss Defense", step);
    if (!card) return null;
    const rule = game.guardRule(card);
    return { verb: "guardUp", ...shownCard(card), zone: rule?.zone ?? card.zone, reduction: rule?.reduction ?? 0, answered: false };
  },
  execute(game, entry) { game.replaceGuard(entry.card); game.v3.guardToBreak = entry.card.instanceId; return false; },
};

export const VERBS = Object.freeze({ strike, windup, guardUp, status: V2_VERBS.status, deadline: V2_VERBS.deadline, armorPart: V2_VERBS.armorPart });
/** The verbs a Boss Turn's steps may use (a wind-up is a strike with notice; the others are standing verbs). */
export const STEP_VERBS = new Set(["strike", "guardUp", "status"]);
export const STANDING_VERBS = new Set(["armorPart", "deadline"]);
