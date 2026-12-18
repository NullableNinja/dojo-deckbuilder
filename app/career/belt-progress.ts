// "What do I still need for my next Belt?" for the Ascend desk, read from the engine's own state.
// It only reports; the engine alone decides whether a promotion is legal (`game.canPromote`).
import type { EngineGame, EngineSeat } from "../mat/engine-session.ts";
import { fighterPowers, type FighterPower } from "../mat/fighter-abilities.ts";

type BeltStep = { label: string; met: boolean };
export type BeltRequirements = {
  /** The Belt being worked toward, or null at the top rank. */
  next: { name: string; xp: number; rewardSummary: string } | null;
  xp: { have: number; need: number; met: boolean };
  exam: { title: string; summary: string; done: boolean; steps: BeltStep[] } | null;
  /** Promotion is a once-per-turn Belt Check; true when it was already spent this turn. */
  checkUsed: boolean;
  /** Both requirements are met and the Belt Check is still available. */
  ready: boolean;
  /** One plain sentence about what to do next. */
  nextStep: string;
};

type ExamState = {
  examProgress?: { zones?: string[]; purchasedTypes?: string[]; koWhileBrown?: boolean };
  honorStats?: { attacked?: boolean; blocked?: boolean };
  turnStats?: { attacksThisTurn?: number; hit?: boolean; playsThisTurn?: number; playedAttack?: boolean; playedKata?: boolean; equippedThisTurn?: boolean; usedConsumableThisTurn?: boolean };
  comboTriggeredThisGame?: boolean;
  beltCheckActionUsed?: boolean;
};

const ZONES = ["High", "Mid", "Low"];

/** The checklist for one exam kind, from the same facts `checkBeltExam` reads in engine/game-base.mjs. */
export function examSteps(kind: string, seat: EngineSeat): BeltStep[] {
  const state = seat as EngineSeat & ExamState;
  const progress = state.examProgress ?? {};
  const turn = state.turnStats ?? {};
  switch (kind) {
    case "three-zones":
      return ZONES.map((zone) => ({ label: `${zone} Attack made`, met: (progress.zones ?? []).includes(zone) }));
    case "two-attacks-hit":
      return [{ label: "Two Attacks in one Yell", met: (turn.attacksThisTurn ?? 0) >= 2 }, { label: "At least one Hit", met: Boolean(turn.hit) }];
    case "attack-and-defend":
      return [{ label: "Make an Attack", met: Boolean(state.honorStats?.attacked) }, { label: "Block an Attack", met: Boolean(state.honorStats?.blocked) }];
    // Counters are capped at their target so a step never reads past it ("3 of 2").
    case "market-types": {
      const bought = (progress.purchasedTypes ?? []).length;
      return [{ label: `Market card types bought: ${Math.min(bought, 2)} of 2`, met: bought >= 2 }];
    }
    case "equipment-count":
      return [{ label: `Equipment attached: ${Math.min(seat.equipment.length, 2)} of 2`, met: seat.equipment.length >= 2 }];
    case "combo":
      return [{ label: "Trigger a learned Combo", met: Boolean(state.comboTriggeredThisGame) }];
    case "mixed-turn":
      return [
        { label: `Cards played this Yell: ${Math.min(turn.playsThisTurn ?? 0, 4)} of 4`, met: (turn.playsThisTurn ?? 0) >= 4 },
        { label: "An Attack", met: Boolean(turn.playedAttack) },
        { label: "A Kata", met: Boolean(turn.playedKata) },
        { label: "Equipment or a Consumable", met: Boolean(turn.equippedThisTurn || turn.usedConsumableThisTurn) },
      ];
    case "ko":
      return [{ label: "Knock out an opposing fighter", met: Boolean(progress.koWhileBrown) }];
    default:
      return [];
  }
}

/** Where a requirement can still be earned, in the words a player would use. */
function nextStepFor(kind: string, steps: BeltStep[]): string {
  const missing = steps.filter((step) => !step.met).map((step) => step.label);
  if (kind === "market-types" || kind === "equipment-count") return "You can finish this exam right now: buy the card from the Market tab.";
  if (kind === "combo") return "Use a Learned Combo you know; a Belt draft or a Breakthrough teaches one.";
  return `Still needed: ${missing.join("; ") || "in progress"}. Earn it during a Yell or Honor; it stays done once you finish it.`;
}

export function beltRequirements(game: EngineGame, seat: EngineSeat): BeltRequirements {
  const next = game.definition.progression.belts[seat.beltIndex + 1] ?? null;
  const checkUsed = Boolean((seat as EngineSeat & ExamState).beltCheckActionUsed);
  // At the top rank there is nothing to earn, so the XP bar reads full and the desk never offers a promotion.
  if (!next) return { next: null, xp: { have: seat.xp, need: seat.xp, met: true }, exam: null, checkUsed, ready: false, nextStep: "Every Belt is certified." };
  const exam = next.exam as { title: string; summary: string; kind?: string };
  const done = seat.completedTasks.includes(seat.beltIndex + 1);
  const steps = examSteps(exam.kind ?? "", seat);
  const xpMet = seat.xp >= next.xp;
  const ready = game.canPromote(seat);
  const spent = checkUsed && !ready ? "Belt Check used this turn. " : "";
  const nextStep = spent + (ready
    ? `Promote to ${next.name} Belt now. It costs your Belt Check for this turn.`
    : checkUsed && xpMet && done
      ? `Promote to ${next.name} Belt next Ascend.`
      : !xpMet && !done
        ? `Earn ${next.xp - seat.xp} more XP (each Honor, card effects and knockouts pay XP) and finish the exam.`
        : !xpMet
          ? `Exam done. Earn ${next.xp - seat.xp} more XP (each Honor, card effects and knockouts pay XP).`
          : nextStepFor(exam.kind ?? "", steps));
  return { next: { name: next.name, xp: next.xp, rewardSummary: next.reward.summary }, xp: { have: seat.xp, need: next.xp, met: xpMet }, exam: { title: exam.title, summary: exam.summary, done, steps }, checkUsed, ready, nextStep };
}

export type StripeStatus = {
  /** False when this mode (or a fork) does not use Training Stripes. */
  enabled: boolean;
  held: number;
  max: number;
  healHp: number;
  /** A Stripe earned at this turn's Belt Check can only be spent on a later turn. */
  provisional: boolean;
  /** Why a recovery cannot be taken right now, in a plain sentence; null when it can. */
  blocker: string | null;
  /** One sentence on how Stripes are earned. */
  howEarned: string;
};

type StripeState = { held?: number; provisional?: boolean };

/** Training Stripes (content/dojo-game.json progression.trainingStripes): held count, and what stops a recovery. */
export function stripeStatus(game: EngineGame, seat: EngineSeat, canRecover: boolean): StripeStatus {
  const rule = (game.definition.progression as { trainingStripes?: { enabled?: boolean; maxHeld?: number; spend?: { healHp?: number } } }).trainingStripes;
  const mode = (game as EngineGame & { mode?: { trainingStripes?: boolean } }).mode;
  const state = ((seat as EngineSeat & { trainingStripes?: StripeState }).trainingStripes ?? {}) as StripeState;
  const enabled = Boolean(rule?.enabled) && mode?.trainingStripes !== false;
  const held = state.held ?? 0;
  // Fallbacks match content/dojo-game.json (maxHeld 3, healHp 2) for a ruleset that leaves them out.
  const max = rule?.maxHeld ?? 3;
  const healHp = rule?.spend?.healHp ?? 2;
  const checkUsed = Boolean((seat as EngineSeat & ExamState).beltCheckActionUsed);
  // Each line names one of the conditions engine canRecoverTrainingStripe checks; the rest (wrong phase, the
  // per-turn use) fall to the last line.
  const blocker = canRecover ? null
    : held === 0 ? "No Training Stripe held yet."
    : state.provisional ? "This Stripe was just earned. You can spend it from your next turn."
    : seat.hp >= seat.maxHp ? "Your HP is already full."
    : checkUsed ? "Belt Check already used this turn."
    : "Not available right now.";
  return { enabled, held, max, healHp, provisional: Boolean(state.provisional), blocker, howEarned: `You earn a Stripe at Belt Check when you have the XP for your next Belt but have not passed its exam (up to ${max} per Belt). They clear when you promote.` };
}

// ---------- What promotions pay ----------

/** One Belt on the road: its XP, the perk every fighter gets, and what this fighter's own card unlocks there. */
export type BeltStop = { name: string; xp: number; color?: string; perk: string; unlock: FighterPower | null; state: "earned" | "current" | "next" | "ahead" };

type BeltDef = { name: string; xp: number; color?: string; reward?: { summary?: string } };
const beltsOf = (game: EngineGame) => (game.definition as unknown as { progression: { belts: BeltDef[] } }).progression.belts;
const powersOf = (seat: EngineSeat) => fighterPowers((seat.character as { rulesText?: string | null }).rulesText);

/** Every Belt from White to Black for this fighter, with the perk and the fighter's own unlock at each. */
export function beltRoad(game: EngineGame, seat: EngineSeat): BeltStop[] {
  const powers = powersOf(seat);
  const index = (seat as EngineSeat & { beltIndex: number }).beltIndex;
  return beltsOf(game).map((belt, at) => ({
    name: belt.name, xp: belt.xp, color: belt.color, perk: belt.reward?.summary ?? "",
    unlock: powers.find((power) => power.belt === belt.name) ?? null,
    state: at < index ? "earned" : at === index ? "current" : at === index + 1 ? "next" : "ahead",
  }));
}

/** The promotion this fighter made this turn (for the receipt on the Belt step), or null. */
export function promotionThisTurn(game: EngineGame, seat: EngineSeat): BeltStop | null {
  const history = (seat as EngineSeat & { promotionHistory?: { to: number; round: number }[] }).promotionHistory ?? [];
  const last = history[history.length - 1];
  // Promotion is legal only in Ascend (engine `promote`), so a receipt outside this seat's Ascend would be stale.
  if (!last || last.round !== game.round || game.activePlayer !== seat.id || game.phase !== "Ascend") return null;
  return beltRoad(game, seat)[last.to] ?? null;
}
