// Time away, kept (docs/proposals/progression-plan.md §3.2, milestones M3 and M6). The record paper-fu-away-v1 holds
// the away clock, the drilled fighter, the reports waiting and the last filed sheet (engine/economy/away.mjs). This module
// turns hours away into Paid Time Off and sparring reports, starts a sheet, and files a played sheet exactly once.
//
// Filing is write-ahead: the moment a sheet's reports are played, its Merit is filed to the career and its slip is
// kept, before anything is shown. So a sheet the player ignores (closes, never opens, leaves the app) has still been
// paid, and "Collect" only puts the slip away. Framework-free: every outside call comes in through `AwayDeps`.
import awayJson from "../../content/away.json" with { type: "json" };
import { accrueAway, collectSlip, fileSheet, markPresent, readAway, sheetReports, startSheet, validateAwayRules } from "../../engine/economy/away.mjs";
import type { ReportFacts, ReportSpec } from "./away-sim.ts";
import type { PaidTimeOffStatus, Payroll, SparringSheetFiling, TimesheetStatus } from "./career.ts";

import { saveKey } from "../platform/save-manifest.ts";
import { defineRecord } from "../platform/save-record.ts";
import { reportAudit } from "../platform/internal-audit.ts";
/** `mode`: the mode sparring belongs to (content/modes.json); reports accrue and play only while it is open (mode unlocks). */
export const AWAY_RULES = awayJson as { hoursPerReport: number; maxReports: number; difficulty: string; mode?: string };
{ const errors = validateAwayRules(AWAY_RULES); if (errors.length) throw new Error(errors.join("; ")); }

export const AWAY_KEY = saveKey("paper-fu-away-v1");

type AwaySheet = { id: string; fighterId: string; style: string; edition: string; count: number };
/** A filed sheet waiting to be read: every report's facts, what each was paid, the total and what the share left unpaid. */
export type AwaySlip = { id: string; fighterId: string; style: string; edition: string; reports: ReportFacts[]; paid: Record<number, number>; merit: number; short: number; filedAt: string };
type AwayRecord = { version: 1; clock: number | null; spare: number; drill: string | null; pending: number; seq: number; sheet: AwaySheet | null; slip: AwaySlip | null };

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** Everything outside this module that time away touches: storage, the career, the roster and the clock. */
export type AwayDeps = {
  storage: Store | null;
  now: () => number;
  career: {
    profileId(): string | null;
    creditPaidTimeOff(hours: number): number;
    paidTimeOff(): PaidTimeOffStatus | null;
    recordSparringSheet(sheet: SparringSheetFiling): { payroll: Payroll; perReport: number[] };
    timesheet(): TimesheetStatus | null;
  };
  /** Every fighter a sparring partner can be. */
  roster: () => string[];
  /** The fighters the player may drill (their own). */
  owned: () => string[];
  /** The fighter the player played last, if any. */
  lastFighter: () => string | null;
  /** The player's Auto style. */
  style: () => string;
  /** The printing a new sheet deals. */
  edition: () => string;
  /** Whether sparring's mode (AWAY_RULES.mode) is open for this player; left out, it is. Paid Time Off accrues either way. */
  sparringOpen?: () => boolean;
  /**
   * The earliest the away clock may read: the start of the latest day filed before this visit (app/today/local-day.ts),
   * or null for none. A departure edited back before it is raised to it, so editing the record cannot refill Paid Time
   * Off or reports; an honest departure (after the last filing) is never touched, and accrual stays capped by the rules.
   */
  floor?: () => number | null;
};

const sparringOpen = (deps: Pick<AwayDeps, "sparringOpen">) => deps.sparringOpen?.() ?? true;

/** The away record: the engine reads any stored shape (engine/economy/away.mjs readAway), so nothing needs migrating. */
const awayRecord = defineRecord<AwayRecord>({ label: "time-away record",
  key: AWAY_KEY,
  version: 1,
  parse: (value) => readAway(value, AWAY_RULES.maxReports) as AwayRecord,
  empty: () => readAway(null) as AwayRecord,
});

export function readAwayRecord(storage: Store | null): AwayRecord {
  return awayRecord.read(storage);
}

/** False only when storage refused the write; with no storage at all there is nothing to refuse. */
function writeAwayRecord(record: AwayRecord, storage: Store | null) {
  return storage ? awayRecord.write(record, storage) : true;
}

/**
 * The player is back (the app opened, or its tab shown again): bank the whole hours since they left as Paid Time Off
 * and sparring reports. The clock is written first, so a failed write can lose time away but never pays it twice.
 */
export function accrueNow(deps: AwayDeps) {
  const ptoRules = deps.career.paidTimeOff();
  const ptoHours = ptoRules && ptoRules.perHour > 0 ? Math.ceil(ptoRules.cap / ptoRules.perHour) : 0;
  const stored = readAwayRecord(deps.storage);
  const floor = deps.floor?.() ?? null;
  const raised = floor !== null && stored.clock !== null && stored.clock < floor;
  if (raised) reportAudit("audit-away-clock");
  const before = raised ? { ...stored, clock: floor, spare: 0 } : stored;
  const accrued = accrueAway(before, AWAY_RULES, deps.now(), { ptoHours });
  // A player whose sparring mode is still sealed banks Paid Time Off but no reports: the clock moves on, nothing waits.
  const open = sparringOpen(deps);
  const record = (open ? accrued.record : { ...accrued.record, pending: before.pending }) as AwayRecord;
  if (!writeAwayRecord(record, deps.storage)) return { hours: 0, reports: 0, pto: 0 };
  const pto = accrued.ptoHours > 0 ? deps.career.creditPaidTimeOff(accrued.ptoHours) : 0;
  return { hours: accrued.hours, reports: open ? accrued.reports : 0, pto };
}

/** The player is here: time from now on is not time away (the app stamps this while it is on screen and as it hides). */
export function markHere(deps: Pick<AwayDeps, "storage" | "now">) {
  writeAwayRecord(markPresent(readAwayRecord(deps.storage), deps.now()) as AwayRecord, deps.storage);
}

/** "Before you go": the fighter who trains while the player is away (null: the last fighter played). */
export function setDrill(fighterId: string | null, deps: Pick<AwayDeps, "storage">) {
  const record = readAwayRecord(deps.storage);
  writeAwayRecord({ ...record, drill: fighterId }, deps.storage);
}

/** Who trains: the drilled fighter, else the last fighter played, else the first the player owns (if they own them). */
export function drilledFighter(record: AwayRecord, deps: Pick<AwayDeps, "owned" | "lastFighter">) {
  const owned = deps.owned();
  const pick = [record.drill, deps.lastFighter()].find((id): id is string => Boolean(id) && owned.includes(id!));
  return pick ?? owned[0] ?? null;
}

/**
 * The sheet to play now, with each report's spec: the one being played if a sheet was interrupted (the app closed
 * mid-sheet), else a new sheet from the reports waiting. Null when nothing waits or nobody can train.
 */
export function sheetToPlay(deps: AwayDeps): { sheet: AwaySheet; specs: ReportSpec[] } | null {
  if (!sparringOpen(deps)) return null;
  let record = readAwayRecord(deps.storage);
  if (!record.sheet) {
    const started = startSheet(record, { profileId: deps.career.profileId(), fighterId: drilledFighter(record, deps), style: deps.style(), edition: deps.edition() });
    if (!started) return null;
    if (!writeAwayRecord(started.record as AwayRecord, deps.storage)) return null;
    record = started.record as AwayRecord;
  }
  const sheet = record.sheet!;
  const specs = sheetReports(sheet, deps.roster()).map((report: Omit<ReportSpec, "difficulty">) => ({ ...report, difficulty: AWAY_RULES.difficulty }));
  return { sheet, specs };
}

/**
 * File a played sheet: its Merit to the career (once: the career's receipt is keyed by the sheet id) and its slip to
 * the record. Filing a sheet that is no longer being played (filed already, by another tab) changes nothing and gives
 * back the slip that is waiting.
 */
export function fileSheetReports(sheet: AwaySheet, reports: ReportFacts[], deps: AwayDeps): AwaySlip | null {
  const record = readAwayRecord(deps.storage);
  if (record.sheet?.id !== sheet.id) return record.slip?.id === sheet.id ? record.slip : null;
  const ordered = [...reports].sort((left, right) => left.n - right.n);
  const filed = deps.career.recordSparringSheet({ sheetId: sheet.id, reports: ordered.map((report) => ({ won: report.won })), difficulty: AWAY_RULES.difficulty });
  const timesheetLine = filed.payroll.lines.find((line) => line.id === "timesheet");
  const slip: AwaySlip = {
    id: sheet.id, fighterId: sheet.fighterId, style: sheet.style, edition: sheet.edition, reports: ordered,
    paid: Object.fromEntries(ordered.map((report, index) => [report.n, filed.perReport[index] ?? 0])),
    merit: filed.payroll.merit, short: timesheetLine?.short ?? 0, filedAt: new Date(deps.now()).toISOString(),
  };
  writeAwayRecord(fileSheet(record, slip) as AwayRecord, deps.storage);
  return slip;
}

/** "Collect": the slip is read and put away. Its Merit was filed when the sheet was played. */
export function collectAwaySlip(deps: Pick<AwayDeps, "storage">) {
  writeAwayRecord(collectSlip(readAwayRecord(deps.storage)) as AwayRecord, deps.storage);
}
