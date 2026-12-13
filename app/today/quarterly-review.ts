// The Quarterly Review (content/quarterly-review.json): the weekly boss. Pure bookkeeping plus a small local store.
// The week (ISO, Monday to Sunday, local time) seeds the Regional Manager, its Equipment and the bout's shuffle, so
// every attempt that week starts from the same table. Your score is the damage dealt before you go down. The
// Equipment is drawn from the cards the Second Printing deals (content `bossEquipment`).
import config from "../../content/quarterly-review.json" with { type: "json" };
import { seedFromText } from "../ladder/run-seeds.ts";
import { FIGHTER_CARDS, SECOND_PRINTING_RUNTIME_CARDS } from "../cards/card-index.ts";
import { Rng } from "../../engine/rng.mjs";
import type { Edition } from "../play/editions.ts";
import { asObject, defineRecord } from "../platform/save-record.ts";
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
/** The raid revision the review is dealt under: 2 is the weekly raid (content/quarterly-raid.json), anything else the Manager. */
const RAID_REVISION = 2;
/**
 * Whether the review is the weekly raid (docs/quarterly-review-v2.md): only while content `raidRevision` is 2 (off by
 * default). Only the flag lives here, so Home's first paint never carries the raid tables (app/today/quarterly-raid.ts).
 */
export const raidActive = (flag: unknown = (config as { raidRevision?: unknown }).raidRevision) => flag === RAID_REVISION;
/** A dealt card's name (the Equipment's, on the review page), or null when the Second Printing does not deal it. */
export const reviewCardName = (catalogId: string) => NAMES.get(catalogId) ?? null;

/** The ISO week of a local date, as "2026-W49". */
export function weekKey(date = new Date()) {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const weekday = day.getUTCDay() || 7; // Monday 1 ... Sunday 7
  day.setUTCDate(day.getUTCDate() + 4 - weekday); // the week's Thursday decides its year
  const week = Math.ceil(((day.getTime() - Date.UTC(day.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
const dayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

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
/** `bestHandled`: the raid's best "mechanics handled" tally this week (parts broken + deadlines pushed back), a personal record kept beside the damage. */
type ReviewRecord = { week: string; best: number; bestFighter: string | null; attempts: Record<string, number>; lastWeek: { week: string; best: number } | null; bestHandled?: number };
const blank = (week: string): ReviewRecord => ({ week, best: 0, bestFighter: null, attempts: {}, lastWeek: null });
const reviewRecord = defineRecord<Partial<ReviewRecord>>({
  key: saveKey("paper-fu-quarterly-review-v1"),
  version: 1,
  parse: asObject,
  empty: () => ({}),
});

/** The record for `week`: a new week starts fresh and keeps the previous week's best as last week's. */
export function readReview(week = weekKey()): ReviewRecord {
  const saved = reviewRecord.read(); // unreadable: start the week fresh
  if (saved.week === week) return { ...blank(week), ...saved };
  if (typeof saved.week === "string") return { ...blank(week), lastWeek: { week: saved.week, best: saved.best as number } };
  return blank(week);
}
const writeReview = (record: ReviewRecord) => { reviewRecord.write(record); return record; }; // storage blocked: lasts this visit

export const attemptsLeft = (record: ReviewRecord, today = dayKey()) => Math.max(0, config.attemptsPerDay - (record.attempts[today] ?? 0));

/** Spend one of today's attempts (when the bout starts, so leaving it halfway still counts). */
export function spendAttempt(week = weekKey(), today = dayKey()) {
  const record = readReview(week);
  if (attemptsLeft(record, today) < 1) return null;
  return writeReview({ ...record, attempts: { ...record.attempts, [today]: (record.attempts[today] ?? 0) + 1 } });
}

/**
 * File an attempt's damage: it becomes the week's best when it beats it. A raid attempt also files its mechanics
 * handled (`handled`), kept as its own personal best; the classic review files none and its record never gains the field.
 */
export function fileDamage(week: string, damage: number, fighterId: string, handled?: number) {
  const record = readReview(week);
  const improved = damage > record.best;
  const handledBest = handled !== undefined && handled > (record.bestHandled ?? -1);
  const next = { ...record, ...(improved ? { best: damage, bestFighter: fighterId } : {}), ...(handledBest ? { bestHandled: handled } : {}) };
  return { record: writeReview(improved || handledBest ? next : record), improved, previous: record.best, previousHandled: record.bestHandled ?? 0, handledImproved: handledBest };
}
