// The Quarterly Review (content/quarterly-review.json): the weekly boss. Pure bookkeeping plus a small local store.
// The week (ISO, Monday to Sunday, local time) seeds the Regional Manager, its Equipment and the bout's shuffle, so
// every attempt that week starts from the same table. Your score is the damage dealt before you go down. The
// Equipment is drawn from the cards the Second Printing deals (content `bossEquipment`).
import config from "../../content/quarterly-review.json" with { type: "json" };
import { seedFromText } from "../ladder/run-seeds.ts";
import { FIGHTER_CARDS, SECOND_PRINTING_RUNTIME_CARDS } from "../cards/card-index.ts";
import { Rng } from "../../engine/rng.mjs";
import type { Edition } from "../play/editions.ts";
import { saveStorage } from "../platform/save-store.ts";
import { filedToday, localDay } from "./local-day.ts";
import { recordSaveOutcome } from "../platform/save-health.ts";
import { softFailure } from "../platform/soft-failure.ts";

import { saveKey } from "../platform/save-manifest.ts";
/**
 * The Managers a week can draw: every fighter present that week. A fighter dropped in later (content/additions/fighters,
 * its `addedWeek` from the ID ledger) joins from its added week on, so a past week's draw never changes; the base
 * roster is always present.
 */
export const fightersIn = (week: string, roster: { catalogId: string; addedWeek?: string }[] = FIGHTER_CARDS) => roster.filter((card) => !card.addedWeek || card.addedWeek <= week).map((card) => card.catalogId);
/** The Equipment the Regional Manager may carry: the Second Printing cards that run (the runtime pack), in its order. */
const EQUIPMENT = SECOND_PRINTING_RUNTIME_CARDS.filter((card) => config.bossEquipment.subtypes.includes(card.subtype)).map((card) => card.catalogId);
const NAMES = new Map(SECOND_PRINTING_RUNTIME_CARDS.map((card) => [card.catalogId, card.name]));
export const REVIEW = config;
/** A dealt card's name (the Equipment's, on the review page), or null when the Second Printing does not deal it. */
export const reviewCardName = (catalogId: string) => NAMES.get(catalogId) ?? null;

/** The ISO week of a local date, as "2026-W49". */
export function weekKey(date = filedToday()) {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const weekday = day.getUTCDay() || 7; // Monday 1 ... Sunday 7
  day.setUTCDate(day.getUTCDate() + 4 - weekday); // the week's Thursday decides its year
  const week = Math.ceil(((day.getTime() - Date.UTC(day.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
/** Today's attempts are counted on the filed day, so a clock set back never hands out a fresh day of attempts. */
const dayKey = () => localDay();

/** FNV-1a (app/ladder/run-seeds.ts): a stable seed from the week. */
const seedOf = seedFromText;

/** This week's Regional Manager, its Equipment and the bout's seed (`edition`: the printing the review is dealt in;
 * `roster`: the fighters, FIGHTER_CARDS unless a test passes another). */
export function reviewFor(week: string, edition: Edition = "second-printing", roster = FIGHTER_CARDS) {
  const seed = seedOf(`quarterly-review:${week}`);
  const rng = new Rng(seed);
  for (let warm = 0; warm < 3; warm += 1) rng.next();
  const bossId = rng.pick(fightersIn(week, roster))!;
  const equipment = rng.pick(EQUIPMENT)!;
  const briefing = rng.pick(config.briefings)!;
  return { week, edition, bossId, equipment, briefing, seed: (rng.next() * 2 ** 31) >>> 0 || 1 };
}

/** The Quick Duel for an attempt in a printing: your fighter against the Regional Manager, as an engine position. */
export function reviewSetup(week: string, fighterId: string, edition: Edition = "second-printing") {
  const review = reviewFor(week, edition);
  // Your own fighter can be this week's Manager: then you face a different one, the same for everyone who does.
  const fighters = fightersIn(week);
  const bossId = review.bossId === fighterId ? fighters[(fighters.indexOf(review.bossId) + 1) % fighters.length] : review.bossId;
  return {
    edition, fighterId, opponentId: bossId, seed: review.seed, difficulty: config.difficulty,
    position: { seats: [{}, { maxHp: config.bossHp, hp: config.bossHp, equipment: [review.equipment] }] },
    event: { kind: "weekly", id: week },
  };
}

// ---------- Store ----------
type ReviewRecord = { week: string; best: number; bestFighter: string | null; attempts: Record<string, number>; lastWeek: { week: string; best: number } | null };
const KEY = saveKey("paper-fu-quarterly-review-v1");
const blank = (week: string): ReviewRecord => ({ week, best: 0, bestFighter: null, attempts: {}, lastWeek: null });

/** The record for `week`: a new week starts fresh and keeps the previous week's best as last week's. */
export function readReview(week = weekKey()): ReviewRecord {
  try {
    const saved = JSON.parse(saveStorage.getItem(KEY) ?? "null") as ReviewRecord | null;
    if (saved && saved.week === week) return { ...blank(week), ...saved };
    if (saved && typeof saved.week === "string") return { ...blank(week), lastWeek: { week: saved.week, best: saved.best } };
  } catch { /* unreadable: start the week fresh */ }
  return blank(week);
}
/** Store the record; false when storage refused it (full or blocked). */
function storeReview(record: ReviewRecord): boolean {
  try { saveStorage.setItem(KEY, JSON.stringify(record)); return true; } catch (error) { softFailure("quarterly-review-save", error); return false; }
}
/**
 * Store a week's best, merged into the record as it is stored at that moment: newer attempts are kept, a better score
 * already filed wins, and a record that has moved on to a later week is left alone. False when storage refused it.
 */
function storeBest(week: string, damage: number, fighterId: string): boolean {
  if ((readReview(week).lastWeek?.week ?? "") > week) return true;
  const current = readReview(week);
  return damage <= current.best || storeReview({ ...current, best: damage, bestFighter: fighterId });
}
/** Store a score; a refused write is shown with a retry, which merges again at retry time (app/platform/save-health.ts). */
function writeBest(week: string, damage: number, fighterId: string) {
  const retry = (): boolean => recordSaveOutcome(storeBest(week, damage, fighterId), { area: "quarterly-review", label: "Your Quarterly Review score", retry });
  retry();
}

export const attemptsLeft = (record: ReviewRecord, today = dayKey()) => Math.max(0, config.attemptsPerDay - (record.attempts[today] ?? 0));

/**
 * Spend one of today's attempts (when the bout starts, so leaving it halfway still counts). Null when none is left, or
 * when the spend could not be stored (storage full or blocked): an attempt that is not on record never starts, so a
 * refused write can never make attempts unlimited. `unsavedSpend` tells the two apart.
 */
export function spendAttempt(week = weekKey(), today = dayKey()) {
  const record = readReview(week);
  if (attemptsLeft(record, today) < 1) return null;
  const spent = { ...record, attempts: { ...record.attempts, [today]: (record.attempts[today] ?? 0) + 1 } };
  return storeReview(spent) ? spent : null;
}
/** Whether a refused spend (rather than a used-up day) is why spendAttempt returned null. */
export const unsavedSpend = (week = weekKey(), today = dayKey()) => attemptsLeft(readReview(week), today) > 0;

/** File an attempt's damage: it becomes the week's best when it beats it. */
export function fileDamage(week: string, damage: number, fighterId: string) {
  const record = readReview(week);
  const improved = damage > record.best;
  if (improved) writeBest(week, damage, fighterId);
  return { record: improved ? { ...record, best: damage, bestFighter: fighterId } : record, improved, previous: record.best };
}
