// What counts toward the Clearance Level, in plain words (owner, Dec 12: "Stretch the curve we want online playing to
// be prioritized for level increases"; content/packs.json earnRules.clearance). Every Merit paid is the player's to
// keep, but only playing yourself counts in full toward the level; the payroll slip, the level meter and the "While you
// were out" sheet say how much counted and why the rest is Spare Merit (its name is in content/player-names.json). Tiny and framework-free, so tests can read it.
import packsJson from "../data/packs-rules.json" with { type: "json" };
import playerNames from "../../content/player-names.json" with { type: "json" };
import type { CareerProgress, CareerState, Payroll, PayrollLine } from "./career.ts";
import { sourceLabel } from "./timesheet-words.ts";
import { fullPayEarnRules } from "../../engine/economy/full-pay.mjs";
import { formatAmount } from "../ui/amount.ts";

type ClearanceRules = { weights: Record<string, number>; watchedBySpeed?: Record<string, number>; handOffFullCreditShare?: number };
const RULES = (packsJson.earnRules as { clearance?: ClearanceRules }).clearance ?? null;
const SPARE = playerNames.names.spareMerit;

export function clearanceGoalLabel({ level, maxed }: Pick<CareerProgress, "level" | "maxed">, short = false) {
  return maxed ? "the next bonus reward" : `${short ? "Level" : "Clearance Level"} ${level + 1}`;
}

/** The share of a source's Merit that counts toward the level, as a whole per cent (100 without rules). */
const countsPercent = (source: string) => Math.round((RULES?.weights[source] ?? 1) * 100);

/** The share of watched Auto's Merit that counts at `speed`, as a whole per cent: the listed speed at or below it. */
function watchedPercent(speed: number) {
  const table = RULES?.watchedBySpeed ?? {};
  const listed = Object.keys(table).map(Number).filter((entry) => entry <= speed).sort((a, b) => b - a)[0];
  return Math.round((listed !== undefined ? table[String(listed)] : RULES?.weights.watched ?? 1) * 100);
}

const list = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

// Story's Auto (earnRules.autoPlay.handRateEvents) pays in full, so its level credit is told as the one rule, not as cuts.
const STORY_PACE = "watching at normal speed counts in full; speeding up or skipping counts the time you watched";

/** Why a payroll's Merit did not all count toward the level: each part that counts for less, with its share. */
export function meritOnlyReasons(lines: PayrollLine[]): string[] {
  const reasons: string[] = [];
  const add = (words: string, source: string) => { if (countsPercent(source) < 100) reasons.push(`${words} (${countsPercent(source)}%)`); };
  const split = lines.find((line) => line.id === "auto-share");
  // Watched at 1x it counts in full; faster or skipped, it counts by the time it took.
  if (split?.asHand) { if (split.unwatchedTurns || Object.keys(split.watchedSpeeds ?? {}).length) reasons.push(STORY_PACE); }
  else if (split) {
    const turns = split.turns ?? 0;
    const unwatched = split.unwatchedTurns ?? 0;
    const handTurns = turns - (split.autoTurns ?? 0);
    const watched = (split.autoTurns ?? 0) - unwatched;
    const fast = Object.entries(split.watchedSpeeds ?? {}).map(([speed, count]) => [Number(speed), count] as const).sort((a, b) => a[0] - b[0]);
    const atOne = watched - fast.reduce((sum, [, count]) => sum + count, 0);
    if (atOne > 0 && watchedPercent(1) < 100) reasons.push(`Auto turns you watched (${watchedPercent(1)}%)`);
    for (const [speed] of fast) if (watchedPercent(speed) < 100) reasons.push(`Auto turns you watched at ${speed}× (${watchedPercent(speed)}%)`);
    if (unwatched > 0 && handTurns > 0 && turns > 0 && handTurns / turns < (RULES?.handOffFullCreditShare ?? 0)) add("a bout handed to Auto before you played half of it", "unwatched");
  }
  for (const line of lines) {
    if (line.id === "timesheet" && !line.unpaid && (line.charged ?? 0) > 0 && line.source) add(sourceLabel(line.source), line.source);
    // An exempt match (Story Mode) is not charged, but what Auto played unwatched still counts at that source's weight.
    // Its Merit is paid in full (earnRules.autoPlay.handRateEvents), so say so rather than name a cut.
    if (line.id === "timesheet-exempt" && (line.asked ?? 0) > 0 && line.source && countsPercent(line.source) < 100) reasons.push(STORY_PACE);
    if (line.id === "paid-time-off") add("the Paid Time Off bonus", "paid-time-off");
    // A watched reel counts by its time on screen (engine/economy/watched-source.mjs).
    if (line.id === "watched-time") reasons.push(`a watched reel: level progress follows your time (${Math.round(100 * (line.share ?? 1))}%)`);
  }
  return [...new Set(reasons)];
}

/**
 * The payroll's split in words, or null when nothing was paid. `title`: "All 120 Merit counts toward your level" or
 * "64 toward your level · 56 Spare Merit". `detail`: why, and that Spare Merit is still the player's.
 */
export function clearanceSplitWords(payroll: Pick<Payroll, "merit" | "counted" | "meritOnly" | "lines">) {
  if (!payroll.merit) return null;
  const meritOnly = payroll.meritOnly ?? 0;
  const counted = payroll.counted ?? payroll.merit;
  if (meritOnly <= 0) return { counted, meritOnly: 0, title: `All ${formatAmount(payroll.merit)} Merit counts toward your level`, detail: "It all counts in full, played yourself or watched on Auto." };
  const reasons = meritOnlyReasons(payroll.lines);
  const why = reasons.length ? `Counted for less than playing yourself: ${list(reasons)}.` : "Some of it was earned without you playing.";
  return {
    counted, meritOnly,
    title: `${formatAmount(counted)} toward your level · ${formatAmount(meritOnly)} ${SPARE}`,
    detail: `${why} ${SPARE} is still yours (it fills Petty Cash); it just does not move your Clearance Level.`,
  };
}

/**
 * The level meter's note for a career with Spare Merit: "+1,240 Spare Merit: yours to spend, not counted toward your
 * level." `short` (the compact meter on Home and the Field Agent menu): "+1,240 Spare Merit, not counted toward your level".
 */
export function meritOnlyNote(state: Pick<CareerState, "meritOnly"> | null, short = false) {
  const meritOnly = state?.meritOnly ?? 0;
  if (meritOnly <= 0) return null;
  const amount = `+${formatAmount(meritOnly)} ${SPARE}`;
  return short ? `${amount}, not counted toward your level` : `${amount}: yours to spend, not counted toward your level.`;
}

/** What a source counts on full pay (earnRules.fullPay.rules), as a whole per cent. */
const fullPayPercent = (source: string) => Math.round(((fullPayEarnRules(packsJson.earnRules) as { clearance?: ClearanceRules } | null)?.clearance?.weights[source] ?? 1) * 100);

/** A source's share in a sentence: "Sparring reports count in full toward your level." (or its share, and that the rest is Spare Merit). */
export function sourceShareWords(source: string) {
  const percent = fullPayPercent(source);
  return percent >= 100 ? `${sourceLabel(source)} count in full toward your level.` : `${sourceLabel(source)} count ${percent}% toward your level; the rest is ${SPARE}, still yours to spend.`;
}
