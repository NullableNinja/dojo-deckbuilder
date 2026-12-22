// The Daily Bout's reward (docs/design/daily-bout-v2.md): a finished bout that meets the day's challenge grants the
// day's card, or a foil of it when owned, through the one reward door (careerStore.fileIdeaPay, the "daily-bout" earn
// rule), once per day as `daily-bout:<day>`. Only on the day itself, by the filed clock (app/today/local-day.ts), so a
// clock set back or yesterday's bout finished after midnight grants nothing. The verdict is the engine's
// (engine/daily/challenge.mjs). A filed card may also certify the week's page (app/today/daily-week-certify.ts). Framework-free,
// so Node tests hand in a career.
import { challengeVerdict } from "../../engine/daily/challenge.mjs";
import type { Payroll } from "../career/career.ts";
import { collectionKey, DAILY_RULE, dailyChallenge, dailyReceiptId } from "./daily-challenge.ts";
import { certifyWeekPage } from "./daily-week-certify.ts";


/** What a win gives: the card joins the collection, turns foil, or is already foil; "late" is a bout finished after its day. */
export type DailyReward = "added" | "foil" | "kept" | "already" | "late" | "none";
export type ChallengePart = { id: string; done: boolean; count?: number; needed?: number; round?: number };
export type DailyChallengeFiling = { day: number; met: boolean; parts: ChallengePart[]; reward: DailyReward };

/** The career the reward reads and files to (the browser's careerStore; Node tests hand in their own). */
export type RewardCareer = {
  owns: (key: string) => boolean;
  foiled: (key: string) => boolean;
  fileIdeaPay: (ruleId: string, receiptId: string, usage: { card?: string }) => Payroll;
  /** Whether a receipt id was paid on this career (the weekly page reads its days' cards from these). */
  wasPaid: (receiptId: string) => boolean;
};

/** What the challenge reads of a finished game (engine/daily/challenge.mjs). */
export type FinishedGame = { winner: number | null; round: number; events: { type: string }[]; players: { id: number; hp: number; cardUses?: Record<string, number>; knockedOutBy?: { player: number; card: string } }[] };
type DailySetup = { event?: { kind?: string; day?: number } };

/** What a win would give for this card now: "added" (not owned), "foil" (owned), "kept" (already foil). */
export const rewardFor = (career: Pick<RewardCareer, "owns" | "foiled">, catalogId: string): DailyReward => {
  const key = collectionKey(catalogId);
  return !career.owns(key) ? "added" : career.foiled(key) ? "kept" : "foil";
};

/**
 * Check a finished Daily Bout against its challenge and, when met on its own day, file the card. Null for any other
 * match. `today`: the day by the filed clock.
 */
export function fileDailyChallenge(game: FinishedGame, setup: DailySetup, seat: number, today: number, career: RewardCareer): DailyChallengeFiling | null {
  const day = setup.event?.day;
  if (setup.event?.kind !== "daily" || typeof day !== "number" || game.winner === null) return null;
  const challenge = dailyChallenge(day);
  const { met, parts } = challengeVerdict(game as never, seat, challenge.type, challenge.card) as { met: boolean; parts: ChallengePart[] };
  if (!met) return { day, met, parts, reward: "none" };
  if (day !== today) return { day, met, parts, reward: "late" };
  const reward = rewardFor(career, challenge.card.catalogId);
  const payroll = career.fileIdeaPay(DAILY_RULE, dailyReceiptId(day), { card: collectionKey(challenge.card.catalogId) });
  // A filed card may complete the week's binder page (paid once a week; nothing while the page's rule is off).
  certifyWeekPage(career, day);
  if (payroll.eligible) return { day, met, parts, reward };
  return { day, met, parts, reward: payroll.reason === "already-paid" ? "already" : "none" };
}
