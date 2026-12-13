// What a launch request may ask for (app/play/launch-queue.ts). A queued request is kept in this tab's storage, which the
// player can edit, so the mat takes nothing on trust that decides pay: the event kind must be one this build launches,
// the mode it belongs to must be open at this Clearance Level (checked again here, not only on the page that queued
// it), and a paying kind keyed to the clock (the Daily Bout, the Quarterly Review) must carry today's day or week and
// the seed that day deals, worked out here from the local, monotonic clock. Framework-free, so Node tests read it.
import { careerStore, collectionActive, economy, type CareerSnapshot } from "../career/career.ts";
import { modeAccess, modeById } from "./mode-unlocks.ts";
import { eventMode, MATCH_EVENTS } from "../result/match-events.ts";
import { daySeed } from "../today/daily-bout.ts";
import { localDayNumber } from "../today/local-day.ts";
import { reviewFor, weekKey } from "../today/quarterly-review.ts";

type LaunchEvent = { kind: string; id?: string; day?: number };
type Launch = { seed: number; event: LaunchEvent };

/** Kinds launched outside the match registry: friendlies (pass-and-play, postcards) and the Card Forge's test bench. */
const OTHER_KINDS: Record<string, string> = { hotseat: "friend-duels", postcard: "friend-duels", forge: "forge" };

/** Per clock-keyed paying kind: whether the request names today's match, as this build deals it. */
const CLOCK_KEYED: Record<string, (launch: Launch) => boolean> = {
  daily: ({ seed, event }) => event.day === localDayNumber() && seed === daySeed(event.day),
  weekly: ({ seed, event }) => event.id === weekKey() && seed === reviewFor(event.id).seed,
};

/** Whether a mode is open to this career (no career in use, or everything unlocked: every mode is). */
function modeOpen(id: string, snapshot: CareerSnapshot): boolean {
  const mode = modeById(id);
  if (!mode) return true;
  const everything = economy.unlockEverything || !collectionActive(snapshot);
  return modeAccess(mode, { level: economy.levelOf(snapshot.state), used: new Set(snapshot.state?.modesUsed ?? []), everything, unlockLevel: economy.modeUnlockLevel }).open;
}

/** Why a launch is refused, or null when it may start. */
export function launchRefusal(launch: Launch, snapshot: CareerSnapshot = careerStore.get()): "unknown-kind" | "locked" | "not-today" | null {
  const { kind } = launch.event;
  if (!(kind in MATCH_EVENTS) && !(kind in OTHER_KINDS)) return "unknown-kind";
  const mode = eventMode(kind) ?? OTHER_KINDS[kind] ?? null;
  if (mode && !modeOpen(mode, snapshot)) return "locked";
  const keyed = CLOCK_KEYED[kind];
  return keyed && !keyed(launch) ? "not-today" : null;
}
