// Hit Your Numbers on Today (docs/cleanup/plan.md §2.7 idea 3): Quota as a Job Board contract kind and as a
// weekly-rotating Contract of the Day format. Both only choose the table: the bout is played at a Quota table (the
// house rule quota, engine/table-rules/quota.mjs) on the same quota tables (content/scoring.json quota), and its
// quarters are paid by the bout's own payroll line (content/packs.json earnRules.ideas quota). The settings live in
// content/job-board.json `quota`. Framework-free and seeded only, so Node tests read it and every player gets the same
// format on the same date.
import config from "../../content/job-board.json" with { type: "json" };
import { hashText } from "../../engine/run/seeds.mjs";
import { QUOTA_RULE_ID } from "../../engine/table-rules/quota.mjs";
import { DAILY_TABLE } from "./daily-bout.ts";

type QuotaConfig = { label: string; houseRules: string[]; contractOfTheDay: { enabled: boolean; label: string; weekdays: number[] } };
const QUOTA = config.quota as QuotaConfig;
const DAY_MS = 86_400_000;

export const QUOTA_KIND = QUOTA_RULE_ID;
export const QUOTA_LABEL = QUOTA.label;
export const QUOTA_FORMAT_LABEL = QUOTA.contractOfTheDay.label;

/** A Job Board contract's kind ("quota"), or undefined for an ordinary one. */
type Kinded = { kind?: string };
export const isQuotaContract = (contract: Kinded) => contract.kind === QUOTA_KIND;

/** The house rules a contract's table plays: a quota contract's are the Quota table's, any other's none. */
export const contractHouseRules = (contract: Kinded): string[] => (isQuotaContract(contract) ? [...QUOTA.houseRules] : []);

// ---------- The Contract of the Day format ----------

/** The weekday (0 Sunday to 6 Saturday) of a Daily Bout day number (days since 1970-01-01, the player's local date). */
export const weekdayOf = (day: number) => new Date(day * DAY_MS).getUTCDay();
/** The day number of the Monday that starts `day`'s week. */
export const weekOf = (day: number) => day - ((weekdayOf(day) + 6) % 7);

/** The weekday that plays Hit Your Numbers in `day`'s week, picked by a seed of the week; null while the format is off. */
export function quotaWeekday(day: number): number | null {
  const { enabled, weekdays } = QUOTA.contractOfTheDay;
  if (!enabled || !weekdays.length) return null;
  return weekdays[hashText(`contract-of-the-day:quota:${weekOf(day)}`) % weekdays.length];
}

export type DailyFormat = { id: "standard" | "quota"; label: string; houseRules: string[] };
const STANDARD: DailyFormat = { id: "standard", label: "Standard", houseRules: [] };

/** The Contract of the Day's format on a day: Hit Your Numbers on its week's Quota day, else the standard table. */
export function dailyFormat(day: number): DailyFormat {
  return quotaWeekday(day) === weekdayOf(day) ? { id: "quota", label: QUOTA_FORMAT_LABEL, houseRules: [...QUOTA.houseRules] } : STANDARD;
}

/** The Daily Bout's table on a day: the shared table, with the day's format's house rules. */
export const dailyTableFor = (day: number) => ({ ...DAILY_TABLE, houseRules: dailyFormat(day).houseRules });

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** "Wednesday": this week's Quota day, in words, or null while the format is off. */
export const quotaWeekdayName = (day: number) => { const weekday = quotaWeekday(day); return weekday === null ? null : WEEKDAY_NAMES[weekday]; };

/** One line on how a Quota table plays, for the Contract of the Day; a contract's terms add QUOTA_JOB. */
export const QUOTA_TERMS = "Every two rounds is a quarter: hit your numbers each quarter and pick a Perk between them.";
export const QUOTA_JOB = `${QUOTA_TERMS} Win to finish the job.`;
