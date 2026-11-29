// Orientation Day: a guided first match. The engine plays a normal Quick Duel; this file only decides which
// lesson the Orientation Officer shows, from facts about the table. Lessons appear when they become useful
// (not on a fixed script) and leave when the player has done the thing they teach. Pure and tested.
import type { MatPhase } from "./mat-view.ts";

export const ORIENTATION = {
  fighterId: "DDB-CHR-CORE-030", // Sensei Ducktape: steady stats, and the fighter with a full pose set
  opponentId: "DDB-CHR-CORE-007", // Crash Test Dummy: "Every concussion advances the literature."
  seed: 5, // the player moves first, with two Attacks and three Defenses in the opening hand
  difficulty: "student",
  // Fewer moving parts for a first match: no Tempo, no scene changes. Everything else is the real game.
  table: { tempo: false, locations: false, balancedMarket: true, houseRules: [] as string[], cardPool: null },
} as const;

export type LessonId =
  | "welcome" | "initiate" | "attack" | "damage" | "practice" | "to-ascend" | "market" | "bought"
  | "promote" | "combo" | "defense" | "reversal" | "opponent" | "round-two" | "focus";

export type OrientationFacts = {
  phase: MatPhase;
  round: number;
  over: boolean;
  /** Attacks the player can throw right now. */
  canAttack: boolean;
  attacksThisTurn: number;
  canPractice: boolean;
  practiced: boolean;
  canBuy: boolean;
  purchases: number;
  canPromote: boolean;
  promotions: number;
  comboOffered: boolean;
  focus: number;
};

export type Lesson = {
  id: LessonId;
  title: string;
  text: string;
  /** The part of the mat to point at. */
  target?: "hand" | "pill" | "readout" | "desk" | "hud" | "belt";
  /** The lesson is shown while this holds (and it has not been seen). */
  when: (facts: OrientationFacts) => boolean;
  /** The player did the thing; the lesson files itself. Without it, the lesson waits for "Got it". */
  done?: (facts: OrientationFacts) => boolean;
};

export const LESSONS: Lesson[] = [
  { id: "welcome", title: "Welcome to the field test", target: "hud", when: (f) => f.round === 1 && f.phase === "player-initiate",
    text: "You are Sensei Ducktape, on the left. First to knock the other fighter to 0 HP wins. Every round runs H.I.Y.A.H.: Honor, then each fighter takes a turn of Initiate, Yell, Ascend and Hide." },
  { id: "initiate", title: "Initiate: get ready", target: "pill", when: (f) => f.phase === "player-initiate", done: (f) => f.phase !== "player-initiate",
    text: "Initiate is where Equipment readies and start-of-turn powers happen. You have nothing to set up yet, so press Proceed to Yell." },
  { id: "defense", title: "Incoming!", target: "hand", when: (f) => f.phase === "defense-window", done: (f) => f.phase !== "defense-window",
    text: "The Dummy is attacking one zone: High, Mid or Low. A Defense card that covers that zone adds its Guard to your DEF. Tap one to read it, tap again to block. Or take the hit: the button shows what it costs." },
  { id: "reversal", title: "A Reversal window", target: "hand", when: (f) => f.phase === "reversal-window", done: (f) => f.phase !== "reversal-window",
    text: "You blocked, so once per round you may strike straight back with an Attack from your hand. Counter now, or decline and keep the card." },
  { id: "attack", title: "Yell: throw an Attack", target: "hand", when: (f) => f.phase === "player-yell" && f.canAttack && f.attacksThisTurn === 0, done: (f) => f.attacksThisTurn > 0,
    text: "Your hand is at the bottom. Tap an Attack once to stand it up and read it; the tag shows the damage it would do. Tap it again to throw it. You can throw as many Attacks as you have." },
  { id: "damage", title: "How damage works", target: "readout", when: (f) => f.attacksThisTurn > 0,
    text: "Attack Power (the card plus your ATK) minus the defender's DEF (plus any Guard) is the damage. Zero means Blocked. Every Attack and every Defense also earns XP toward your next Belt." },
  { id: "practice", title: "Spare Defense? Practice it", target: "hand", when: (f) => f.phase === "player-yell" && f.canPractice && !f.practiced, done: (f) => f.practiced || f.phase !== "player-yell",
    text: "Once a turn you can Practice a Defense card you will not need: it turns into Focus, the money you spend in Ascend. Cards marked Junk can be cashed in for +1 Focus too." },
  { id: "to-ascend", title: "Done swinging", target: "pill", when: (f) => f.phase === "player-yell" && !f.canAttack && f.attacksThisTurn > 0, done: (f) => f.phase !== "player-yell",
    text: "No Attacks left. Press Proceed to Ascend to spend what you earned." },
  { id: "market", title: "Ascend: the Market", target: "desk", when: (f) => f.phase === "player-ascend" && f.canBuy && f.purchases === 0, done: (f) => f.purchases > 0 || f.phase !== "player-ascend",
    text: "This is the deckbuilding part. Spend Focus on Market cards; they go to your discard pile and come back when you reshuffle, so every buy makes your deck stronger. Pick one you can afford." },
  { id: "bought", title: "Filed to your deck", when: (f) => f.purchases > 0,
    text: "Bought cards wait in your discard pile. When your deck runs out, the discard is shuffled into a new deck, and your purchases start showing up in your hand." },
  { id: "focus", title: "Nothing to buy?", target: "pill", when: (f) => f.phase === "player-ascend" && !f.canBuy && !f.canPromote && f.purchases === 0, done: (f) => f.phase !== "player-ascend",
    text: "You need more Focus for these cards. Practice Defenses and play Kata next turn to earn it. Press Finish turn: Hide discards your hand and draws you a fresh seven." },
  { id: "promote", title: "Promotion ready", target: "belt", when: (f) => f.canPromote, done: (f) => f.promotions > 0,
    text: "You have the XP for your next Belt. Promote in Ascend: each Belt gives you a permanent reward, and higher Belts ask for an exam task first." },
  { id: "combo", title: "A Combo is on offer", target: "desk", when: (f) => f.phase === "player-ascend" && f.comboOffered,
    text: "Combos are learned in Ascend. A learned Combo triggers on its own when you play the cards it asks for, and pays out a bonus. The Combo tab shows what it needs and what it gives." },
  { id: "opponent", title: "The Dummy's turn", when: (f) => f.phase === "ai-ready" && !f.over,
    text: "The computer plays its turn with the same rules. Watch the centre of the mat: when it attacks, you will get a chance to defend." },
  { id: "round-two", title: "A new round", target: "hud", when: (f) => f.round >= 2 && f.phase === "player-initiate",
    text: "Honor started round 2: both fighters gained 1 XP, and the faster fighter goes first. From here it is a real fight. The Officer will chime in when something new comes up." },
];

/** The lesson to show now: the first one that applies and has not been filed, or null. */
export function currentLesson(facts: OrientationFacts, seen: ReadonlySet<LessonId>): Lesson | null {
  if (facts.over) return null;
  return LESSONS.find((lesson) => !seen.has(lesson.id) && lesson.when(facts) && !lesson.done?.(facts)) ?? null;
}

/** Lessons whose task has been done since they appeared: they file themselves without "Got it". */
export function finishedLessons(facts: OrientationFacts, seen: ReadonlySet<LessonId>, shown: ReadonlySet<LessonId>): LessonId[] {
  return LESSONS.filter((lesson) => shown.has(lesson.id) && !seen.has(lesson.id) && lesson.done?.(facts)).map((lesson) => lesson.id);
}

type Action = { type: string };
type Seat = { attackCount?: number; practiceUsed?: boolean; focus: number; comboOffered: unknown; purchases?: number };

/** The facts a lesson needs, read from the engine state. */
export function orientationFacts(input: { phase: MatPhase; round: number; over: boolean; legal: Action[]; pendingKind: string | null; human: Seat; canPromote: boolean; promotions: number }): OrientationFacts {
  const has = (type: string) => input.legal.some((action) => action.type === type);
  return {
    phase: input.phase, round: input.round, over: input.over,
    canAttack: has("play-attack"), attacksThisTurn: input.human.attackCount ?? 0,
    canPractice: has("practice") || has("defense-practice"), practiced: Boolean(input.human.practiceUsed),
    canBuy: has("purchase"), purchases: input.human.purchases ?? 0,
    canPromote: input.canPromote, promotions: input.promotions,
    comboOffered: Boolean(input.human.comboOffered) && has("learn-combo"), focus: input.human.focus,
  };
}
