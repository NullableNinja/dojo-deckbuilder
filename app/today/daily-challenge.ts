// Today's Daily Bout challenge (docs/design/daily-bout-v2.md): the rotation entry for a day (content/daily-bout-rotation.json,
// proven by scripts/build/build-daily-rotation.mjs), its card and challenge type (content/daily-bout.json), and the exact
// bout it deals. The browser's launch and the rotation's proof both build the bout here, so the proof plays what the
// player plays. Framework-free, so Node runs it.
import config from "../../content/daily-bout.json" with { type: "json" };
import rotationFile from "../../content/daily-bout-rotation.json" with { type: "json" };
import { challengeFighters, challengeHouseRules, challengePosition, challengeSeed, placementOf, rotationEntry } from "../../engine/daily/challenge.mjs";
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { SECOND_PRINTING_RUNTIME_CARDS } from "../cards/runtime-card-index.ts";
import { DAILY_TABLE, dailyNumber } from "./daily-bout.ts";
import type { SeatedPosition } from "../mat/engine-session.ts";

export type ChallengeGoal = { win?: boolean; uses?: number; finishingBlow?: boolean; onlyAttack?: boolean; byRound?: number; standingAtRound?: number };
export type ChallengeType = {
  id: string; name: string; brief: string;
  fits?: { subtypes?: string[]; placements?: string[] };
  setup: { inHand?: number; onDeck?: number; opponentHpBonus?: number; opponentHp?: number; houseRules?: string[] };
  goal: ChallengeGoal;
};
export type ChallengeCard = { catalogId: string; name: string; subtype: string };
type Rotation = { schemaVersion: number; cycleLength: number; cycles: [string, string, number][][] };

export const CHALLENGE_TYPES = config.types as ChallengeType[];
export const ROTATION_RULES = config.rotation;
const ROTATION = rotationFile as unknown as Rotation;
const typeById = new Map(CHALLENGE_TYPES.map((type) => [type.id, type]));
const cardById = new Map(SECOND_PRINTING_RUNTIME_CARDS.map((card) => [card.catalogId, card]));

/** The fighters a Daily Bout deals from, in catalog order (the proof uses the same list). */
export const CHALLENGE_FIGHTER_IDS = FIGHTER_CARDS.map((card) => card.catalogId);

export const challengeType = (id: string) => typeById.get(id) ?? null;
export const challengeCard = (catalogId: string): ChallengeCard | null => cardById.get(catalogId) ?? null;
/** The Daily Bout's earn rule (content/packs.json), and the receipt a day's card is paid under: once per day, for good. */
export const DAILY_RULE = "daily-bout";
export const dailyReceiptId = (day: number) => `${DAILY_RULE}:${day}`;
/** The collection key of a Second Printing card ("SP:" + its catalog ID): what the career owns and foils. */
export const collectionKey = (catalogId: string) => `SP:${catalogId}`;

export type DailyChallenge = {
  day: number; number: number; seed: number; fighterId: string; opponentId: string;
  card: ChallengeCard; type: ChallengeType; cycle: number; index: number;
};

/** The challenge of one rotation slot (cycle, index, attempt): what the proof tries and the day deals. */
export function challengeAt(cycle: number, index: number, catalogId: string, typeId: string, attempt: number, day = 0): DailyChallenge {
  const card = challengeCard(catalogId);
  const type = challengeType(typeId);
  if (!card || !type) throw new Error(`Daily Bout rotation names an unknown ${card ? "challenge type" : "card"}: ${card ? typeId : catalogId}`);
  const seed = challengeSeed(cycle, catalogId, attempt);
  const [fighterId, opponentId] = challengeFighters(seed, CHALLENGE_FIGHTER_IDS);
  return { day, number: dailyNumber(day), seed, fighterId, opponentId, card, type, cycle, index };
}

/** The Daily Bout of a day: the rotation runs from Daily Bout #1 (app/today/daily-bout.ts DAILY_EPOCH_DAY). */
export function dailyChallenge(day: number, rotation: Rotation = ROTATION): DailyChallenge {
  const entry = rotationEntry(rotation, dailyNumber(day) - 1);
  return challengeAt(entry.cycle, entry.index, entry.catalogId, entry.typeId, entry.attempt, day);
}

/** The days a full turn of the rotation takes, and how many cards one cycle shows. */
export const rotationSpan = () => ({ cycleLength: ROTATION.cycleLength, cycles: ROTATION.cycles.length, days: ROTATION.cycleLength * ROTATION.cycles.length });

/** The table of a challenge: the shared daily table, with the challenge's house rules. */
export const challengeTable = (challenge: Pick<DailyChallenge, "type">) => ({ ...DAILY_TABLE, houseRules: challengeHouseRules(challenge.type) });

/** Where the challenge's bout starts: the card placed for seat 0, the opponent's HP as the type sets it. */
export const challengeStart = (challenge: Pick<DailyChallenge, "type" | "card">): SeatedPosition =>
  challengePosition(challenge.type, challenge.card, { seat: 0, sceneCopies: ROTATION_RULES.sceneCopies }) as SeatedPosition;

/** A challenge's brief with the day's card named: the data writes it as {card}, so no rule line says only "it". */
export const challengeBrief = (challenge: Pick<DailyChallenge, "type" | "card">) => challenge.type.brief.replaceAll("{card}", challenge.card.name);

/** Where the card is at the start, in words for the brief. */
export function placementWords(card: ChallengeCard) {
  const placement = placementOf(card);
  return placement === "scene" ? "It is the opening scene." : placement === "combo" ? "It starts in your Combo slot." : "It starts in your hand.";
}
