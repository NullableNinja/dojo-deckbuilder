// What a launch request may ask for (app/play/launch-queue.ts). A queued request is kept in this tab's storage, which the
// player can edit, so the mat takes nothing on trust that decides pay: the event kind must be one this build launches,
// the mode it belongs to must be open at this Clearance Level (checked again here, not only on the page that queued
// it), and a paying kind keyed to the clock (the Daily Bout, the Quarterly Review) must carry today's day or week and
// the seed that day deals, worked out here from the local, monotonic clock. Framework-free, so Node tests read it.
import { careerStore, collectionActive, economy, type CareerSnapshot } from "../career/career.ts";
import { modeAccess, modeById } from "./mode-unlocks.ts";
import { MATCH_EVENTS } from "../result/match-events.ts";
import { dailyChallenge } from "../today/daily-challenge.ts";
import { localDayNumber } from "../today/local-day.ts";
import { reviewFor, weekKey } from "../today/quarterly-review.ts";
import type { AuditRule } from "../platform/internal-audit.ts";

type LaunchEvent = { kind: string; id?: string; day?: number };
type Launch = { seed: number; event: LaunchEvent };

/**
 * The mode (content/modes.json) whose Clearance Level gate a launch of each kind passes again here. Kinds of the match
 * registry (app/result/match-events.ts) not listed need no mode beyond Play itself; the last three are launched outside
 * the registry: friendlies (pass-and-play, postcards) and the Card Forge's test bench.
 */
const EVENT_MODES: Record<string, string> = {
  daily: "today", weekly: "quarterly-review", contract: "job-board", incident: "quick-duel", case: "boss-blitz", "boss-preview": "boss-blitz",
  story: "story-mode", "story-mode": "story-mode", saga: "story-mode", "field-test": "corporate-ladder", "ladder-grudge": "corporate-ladder",
  "temp-contract": "corporate-ladder", exam: "fundamentals", personnel: "personnel", kata: "kata",
  hotseat: "friend-duels", postcard: "friend-duels", forge: "forge",
};
const OTHER_KINDS = new Set(["hotseat", "postcard", "forge"]);

type ClockRefusal = "not-today" | "wrong-seed" | null;
/** Per clock-keyed paying kind: null when the request names today's match as this build deals it, else why not. */
const CLOCK_KEYED: Record<string, (launch: Launch) => ClockRefusal> = {
  // The seed the day's challenge deals (app/today/daily-launch.ts launches exactly this), not a bare day seed.
  daily: ({ seed, event }) => (event.day !== localDayNumber() ? "not-today" : seed === dailyChallenge(event.day).seed ? null : "wrong-seed"),
  weekly: ({ seed, event }) => (event.id !== weekKey() ? "not-today" : seed === reviewFor(event.id).seed ? null : "wrong-seed"),
};

/** Whether a mode is open to this career (no career in use, or everything unlocked: every mode is). */
function modeOpen(id: string, snapshot: CareerSnapshot): boolean {
  const mode = modeById(id);
  if (!mode) return true;
  const everything = economy.unlockEverything || !collectionActive(snapshot);
  return modeAccess(mode, { level: economy.levelOf(snapshot.state), used: new Set(snapshot.state?.modesUsed ?? []), everything, unlockLevel: economy.modeUnlockLevel }).open;
}

export type LaunchRefusal = "unknown-kind" | "locked" | "not-today" | "wrong-seed";

/**
 * The Internal Audit rule a refusal reports (app/platform/internal-audit.ts), or null. Another day's match is not
 * reported: a launch queued just before midnight and built just after is honest.
 */
export const auditRuleForLaunch = (refusal: LaunchRefusal | null): AuditRule | null =>
  refusal === "wrong-seed" ? "audit-seed-rebind" : refusal === "unknown-kind" || refusal === "locked" ? "audit-launch-paperwork" : null;

/** Why a launch is refused, or null when it may start. */
export function launchRefusal(launch: Launch, snapshot: CareerSnapshot = careerStore.get()): LaunchRefusal | null {
  const { kind } = launch.event;
  if (!(kind in MATCH_EVENTS) && !OTHER_KINDS.has(kind)) return "unknown-kind";
  const mode = EVENT_MODES[kind] ?? null;
  if (mode && !modeOpen(mode, snapshot)) return "locked";
  const keyed = CLOCK_KEYED[kind];
  return keyed ? keyed(launch) : null;
}
