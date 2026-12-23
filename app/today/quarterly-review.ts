// The Quarterly Review (content/quarterly-review.json): the weekly boss. Pure bookkeeping plus a small local store.
// The week (ISO, Monday to Sunday, local time) seeds the Regional Manager, its Equipment and the bout's shuffle, so
// every attempt that week starts from the same table. Your score is the damage dealt before you go down. The
// Equipment is drawn from the cards the Second Printing deals (content `bossEquipment`).
import config from "../../content/quarterly-review.json" with { type: "json" };
import packs from "../../content/packs.json" with { type: "json" };
import { seedFromText } from "../ladder/run-seeds.ts";
import { FIGHTER_CARDS, SHELL_BOSS_CARDS } from "../cards/card-index.ts";
import { Rng } from "../../engine/rng.mjs";
import { weeklyMilestones } from "../../engine/economy/weekly-milestones.mjs";
import { V3_LIVE } from "../play/boss-rules-switch.ts";
import { isEdition, type Edition } from "../play/editions.ts";
import type { SavedSession } from "../mat/engine-session.ts";
import { asObject, defineRecord } from "../platform/save-record.ts";
import { recordSaveOutcome } from "../career/career.ts";
import { filedToday, localDay } from "./local-day.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { formatAmount } from "../ui/amount.ts";
/**
 * The Managers a week can draw: every fighter present that week. A fighter dropped in later (content/additions/fighters,
 * its `addedWeek` from the ID ledger) joins from its added week on, so a past week's draw never changes; the base
 * roster is always present.
 */
export const fightersIn = (week: string, roster: { catalogId: string; addedWeek?: string }[] = FIGHTER_CARDS) => roster.filter((card) => !card.addedWeek || card.addedWeek <= week).map((card) => card.catalogId);
/** The Equipment the Regional Manager may carry: the Second Printing cards that run (the runtime pack), in its order. */
// The shell slice holds every card of the Equipment subtypes (scripts/build/build-card-index.mjs reads the same config).
const EQUIPMENT = SHELL_BOSS_CARDS.filter((card) => config.bossEquipment.subtypes.includes(card.subtype)).map((card) => card.catalogId);
const NAMES = new Map(SHELL_BOSS_CARDS.map((card) => [card.catalogId, card.name]));
export const REVIEW = config;
/** The Boss rules a review is dealt on: the V3 raid when the switch is on, in the Second Printing; else today's (null). */
export const reviewBossRevision = (edition: Edition = "second-printing", live = V3_LIVE): 3 | null => (live && edition === "second-printing" ? 3 : null);
/** The damage milestones an attempt on Boss rules `bossRevision` is paid on (V3's raid has its own table). */
export const reviewMilestones = (bossRevision: number | null = reviewBossRevision()) => weeklyMilestones(packs.earnRules, bossRevision) as typeof packs.earnRules.weeklyBoss.milestones;
/** This week's damage milestones, for the Boss rules a new attempt is dealt on now. A paused attempt shows its own
 * revision's table: reviewMilestones(its revision). */
export const REVIEW_MILESTONES = reviewMilestones();
export type ReviewMilestone = (typeof REVIEW_MILESTONES)[number];
/** What a milestone pays, in words: "60 Merit + a Ticket Stub". */
export const rewardLabel = (milestone: Partial<ReviewMilestone>) => [milestone.merit ? `${formatAmount(milestone.merit)} Merit` : "", milestone["booster-ticket"] ? "a Booster Ticket" : "", milestone["ticket-stub"] ? "a Ticket Stub" : ""].filter(Boolean).join(" + ");
/** The line under the Start button (W2-08): the next milestone this week and what it pays. */
export const nextPayWords = (next: Partial<ReviewMilestone> | undefined) => next ? `Next: ${next.damage} damage → ${rewardLabel(next)}` : "Every milestone paid this week";
/** The Manager's Equipment in one line: its first rule, without the Hands it takes. */
export const equipmentRule = (rulesText: string | undefined) => rulesText?.replace(/^\d+ Hands?\.\s*/, "").split(". ")[0]?.replace(/\.?$/, ".") ?? "";
export function reviewScoreGoal(best: number) {
  const next = REVIEW_MILESTONES.find((entry) => entry.damage > best);
  return next ? `Deal damage to set your weekly score. ${next.damage - best} more to the next milestone.` : "All weekly damage milestones reached.";
}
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
export type CoachedAttemptSave = {
  id: string;
  fighterId: string;
  edition: Edition;
  /** A Bosses V3 raid's team of three (app/today/quarterly-raid.ts), kept so a resumed attempt deals the same bout. */
  team?: string[];
  /** The Boss rules revision the attempt was dealt (3: the V3 raid; none: today's Quick Duel), so a resume deals the same. */
  bossRevision?: 3;
  plans: string[];
  beat: number;
  handoff?: SavedSession;
};

type ReviewPaySave = { merit: number; counted: number; tickets: number; stubs: number };
export type ReviewReportSave = { id: string; damage: number; rounds: number; match: ReviewPaySave | null; milestones: ReviewPaySave | null };
type ReviewRecord = { week: string; best: number; bestFighter: string | null; attempts: Record<string, number>; lastWeek: { week: string; best: number } | null; active?: CoachedAttemptSave; reports?: ReviewReportSave[] };

const nonnegative = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
function readPay(raw: unknown): ReviewPaySave | null {
  const value = asObject(raw);
  if (!value) return null;
  const { merit, counted, tickets, stubs } = value;
  return nonnegative(merit) && nonnegative(counted) && nonnegative(tickets) && nonnegative(stubs) ? { merit, counted, tickets, stubs } : null;
}

function readReports(raw: unknown): ReviewReportSave[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-5).flatMap((item) => {
    const value = asObject(item);
    if (!value || typeof value.id !== "string" || !nonnegative(value.damage) || !nonnegative(value.rounds)) return [];
    return [{ id: value.id, damage: value.damage, rounds: value.rounds, match: readPay(value.match), milestones: readPay(value.milestones) }];
  });
}

const planIds = new Set(config.coaching.plans.map((plan) => plan.id));
function readCoachedAttempt(raw: unknown): CoachedAttemptSave | undefined {
  const value = asObject(raw);
  if (!value || typeof value.id !== "string" || typeof value.fighterId !== "string" || !isEdition(value.edition)) return;
  const { id, fighterId, edition, beat, plans } = value;
  if (typeof beat !== "number" || !Number.isSafeInteger(beat) || beat < -1 || !Array.isArray(plans) || plans.length > config.coaching.calls || !plans.every((plan) => planIds.has(plan))) return;
  const team = Array.isArray(value.team) && value.team.length === 3 && value.team.every((member) => typeof member === "string") ? { team: value.team as string[] } : {};
  const revision = value.bossRevision === 3 ? { bossRevision: 3 as const } : {};
  const handoff = asObject(value.handoff);
  if (handoff?.setup && Array.isArray(handoff.decisions)) return { id, fighterId, edition, ...team, ...revision, beat, plans, handoff: handoff as SavedSession };
  return { id, fighterId, edition, ...team, ...revision, beat, plans };
}
const blank = (week: string): ReviewRecord => ({ week, best: 0, bestFighter: null, attempts: {}, lastWeek: null });
const reviewRecord = defineRecord<Partial<ReviewRecord>>({ label: "Quarterly Review record",
  key: saveKey("paper-fu-quarterly-review-v1"),
  version: 1,
  parse: asObject,
  empty: () => ({}),
});

/** The record for `week`: a new week starts fresh and keeps the previous week's best as last week's. */
export function readReview(week = weekKey()): ReviewRecord {
  const saved = reviewRecord.read(); // unreadable: start the week fresh
  const reports = readReports(saved.reports);
  if (saved.week === week) {
    const { active, reports: _unchecked, ...record } = saved;
    const coached = readCoachedAttempt(active);
    return { ...blank(week), ...record, ...(coached ? { active: coached } : {}), ...(reports.length ? { reports } : {}) };
  }
  if (typeof saved.week === "string") return { ...blank(week), lastWeek: { week: saved.week, best: saved.best as number }, ...(reports.length ? { reports } : {}) };
  return blank(week);
}
/**
 * Store a week's best, merged into the record as it is stored at that moment: newer attempts are kept, a better score
 * already filed wins, and a record that has moved on to a later week is left alone. False when storage refused it.
 */
function storeBest(week: string, damage: number, fighterId: string): boolean {
  if ((readReview(week).lastWeek?.week ?? "") > week) return true;
  const current = readReview(week);
  return damage <= current.best || reviewRecord.write({ ...current, best: damage, bestFighter: fighterId });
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
function storeAttempt(week: string, today: string, coach?: Pick<CoachedAttemptSave, "fighterId" | "edition" | "team" | "bossRevision">) {
  const record = readReview(week);
  if ((record.lastWeek?.week ?? "") > week || record.active || attemptsLeft(record, today) < 1) return null;
  const number = (record.attempts[today] ?? 0) + 1;
  const active = coach && { ...coach, id: `${week}:${today}:${number}`, plans: [], beat: -1 };
  const spent = { ...record, attempts: { ...record.attempts, [today]: number }, ...(active ? { active } : {}) };
  return reviewRecord.write(spent) ? spent : null;
}

export function spendAttempt(week = weekKey(), today = dayKey()) {
  return storeAttempt(week, today);
}

/** Count the attempt and store how to replay it in the same write, with the Boss rules revision it was dealt. */
export function startCoachedAttempt(week: string, fighterId: string, edition: Edition, today = dayKey(), team?: string[], bossRevision?: 3) {
  return storeAttempt(week, today, { fighterId, edition, ...(team ? { team } : {}), ...(bossRevision ? { bossRevision } : {}) })?.active ?? null;
}

/** Keep later checkpoint beats and refuse to overwrite a different plan or a handoff from another tab. */
export function saveCoachedAttempt(week: string, previous: CoachedAttemptSave, next: CoachedAttemptSave) {
  const record = readReview(week);
  const active = record.active;
  if (!active || active.id !== previous.id || next.id !== active.id || active.handoff || active.plans.join() !== previous.plans.join()) return false;
  return reviewRecord.write({ ...record, active: { ...next, beat: Math.max(active.beat, next.beat) } });
}

export function closeCoachedAttempt(week: string, id: string, report?: ReviewReportSave) {
  const record = readReview(week);
  if (record.active?.id !== id) return true;
  const { active: _closed, ...rest } = record;
  const reports = report?.id === id ? [...(rest.reports ?? []).filter((entry) => entry.id !== id), report].slice(-5) : rest.reports;
  return reviewRecord.write(reports ? { ...rest, reports } : rest);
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
