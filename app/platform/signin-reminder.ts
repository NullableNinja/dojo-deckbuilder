// The sign-in reminder (docs/design/nav-shell/plan.md, section 2 and M7), framework-free so Node tests every rule.
//
// It only exists for a signed-out player on a build with cloud sign-in, outside a frame, who has not said "Don't ask
// again" and has no snooze running, and only once per visit. It shows after 30 seconds of visible time on the site,
// then waits for a calm moment: never over a match, a tour, a pack opening, a dialog, the Desk or the ID card, never
// while the player types or has just tapped, and 5 seconds after the last of those ends.
import type { ShellHoldReason } from "../shell/shell-busy.ts";
import { saveKey } from "./save-manifest.ts";
import { softFailure } from "./soft-failure.ts";
export const REMINDER_KEY = saveKey("signin-reminder-v1");
/** The visit flag: the reminder has shown in this tab already. */
export const REMINDER_VISIT_KEY = saveKey("signin-reminder-shown");

export const VISIBLE_MS = 30_000;
export const SETTLE_MS = 5_000;
export const INPUT_QUIET_MS = 2_500;
export const POLL_MS = 250;
const DAY = 86_400_000;
/** Not now, the 1st, 2nd and 3rd-and-later time. */
const SNOOZE_DAYS = [3, 7, 30] as const;
const SIGNED_OUT_DAYS = 3;

/** Stored per device, in the save (app/platform/save-manifest.ts lists it as a setting, so it travels with the save file). */
export type ReminderRecord = { notNow: number; snoozedUntil: number | null; never: boolean };
export const EMPTY_RECORD: ReminderRecord = { notNow: 0, snoozedUntil: null, never: false };

export function parseReminderRecord(text: string | null): ReminderRecord {
  try {
    const value = JSON.parse(text ?? "null") as Partial<ReminderRecord> | null;
    if (!value || typeof value !== "object") return { ...EMPTY_RECORD };
    return {
      notNow: Number.isFinite(value.notNow) ? Math.max(0, Math.floor(value.notNow as number)) : 0,
      snoozedUntil: typeof value.snoozedUntil === "number" && Number.isFinite(value.snoozedUntil) ? value.snoozedUntil : null,
      never: value.never === true,
    };
  } catch (error) {
    softFailure("signin-reminder-record", error);
    return { ...EMPTY_RECORD };
  }
}

type ReminderGate = {
  /** readCloudConfig() is not null: VITE_SUPABASE_* set, a public key, not the offline package or file://. */
  configured: boolean;
  signedIn: boolean;
  framed: boolean;
  /** null when storage is blocked: the reminder may still show, at most once per visit. */
  record: ReminderRecord | null;
  shownThisVisit: boolean;
  now: number;
};

/** Whether the reminder may exist at all this visit (before the clock and the calm moment). */
export function reminderAllowed({ configured, signedIn, framed, record, shownThisVisit, now }: ReminderGate): boolean {
  if (!configured || signedIn || framed || shownThisVisit) return false;
  if (!record) return true;
  if (record.never) return false;
  return record.snoozedUntil === null || now >= record.snoozedUntil;
}

/** "Not now", × or Escape: back in 3 days, then 7, then 30. */
export function snoozeNotNow(record: ReminderRecord, now: number): { record: ReminderRecord; days: number } {
  const days = SNOOZE_DAYS[Math.min(record.notNow, SNOOZE_DAYS.length - 1)];
  return { record: { ...record, notNow: record.notNow + 1, snoozedUntil: now + days * DAY }, days };
}

/** Signed out on purpose: 3 days, not counted as a Not now. */
export const snoozeSignedOut = (record: ReminderRecord, now: number): ReminderRecord => ({ ...record, snoozedUntil: now + SIGNED_OUT_DAYS * DAY });
export const dontAskAgain = (record: ReminderRecord): ReminderRecord => ({ ...record, never: true });
/** "Don't ask again" shows from the second reminder on. */
export const offersDontAsk = (record: ReminderRecord | null) => Boolean(record && record.notNow >= 1);

/** The toast after "Not now": the snooze is explained here, once, never in the memo itself. */
export const snoozeToast = (days: number) => `Okay. We'll ask again in ${days} days. Sign in any time from your ID card, top right.`;

/**
 * Visible time on the site: only time with the tab showing counts, and changing pages does not reset it. Feed it the
 * clock and whether the tab is hidden on every tick.
 */
export class VisibleClock {
  private visible = 0;
  private last: number | null = null;
  tick(now: number, hidden: boolean): number {
    if (this.last !== null && !hidden) this.visible += Math.max(0, Math.min(now - this.last, 5 * POLL_MS));
    this.last = now;
    return this.visible;
  }
  get elapsed() { return this.visible; }
}

type BlockerFacts = {
  holds: readonly ShellHoldReason[];
  /** An open <dialog> or aria-modal element the registry did not hear about. */
  domModal: boolean;
  /** Focus is in an input, textarea, select or contenteditable. */
  typing: boolean;
  hidden: boolean;
  lastInputAt: number;
  now: number;
};
type ReminderBlocker = ShellHoldReason | "typing" | "input" | "hidden";

/** The first reason the reminder must wait right now, or null when the moment is calm. */
export function reminderBlocker(facts: BlockerFacts): ReminderBlocker | null {
  if (facts.hidden) return "hidden";
  if (facts.holds.length) return facts.holds[0];
  if (facts.domModal) return "modal";
  if (facts.typing) return "typing";
  if (facts.now - facts.lastInputAt < INPUT_QUIET_MS) return "input";
  return null;
}

/**
 * The reminder's timing as a small state machine: it is due once the visible clock passes 30 seconds and nothing has
 * blocked it for 5 seconds. While it shows, any blocker makes it step aside; it comes back 5 seconds after the blocker
 * ends.
 */
export class ReminderTimer {
  private calmSince: number | null = null;
  step(visibleMs: number, blocker: ReminderBlocker | null, now: number): "wait" | "show" | "hide" {
    if (blocker) { this.calmSince = null; return "hide"; }
    if (this.calmSince === null) this.calmSince = now;
    if (visibleMs < VISIBLE_MS) return "wait";
    return now - this.calmSince >= SETTLE_MS ? "show" : "wait";
  }
}

export type ReminderProgress = { level: number; cards: number; finishedMatches: number };

/** What the memo says. A player with no finished match gets no numbers at all. */
export function reminderCopy(progress: ReminderProgress | null): { title: string; body: string } {
  if (!progress || progress.finishedMatches < 1) return {
    title: "Been here before?",
    body: "Sign in to bring your file to this device. New here? Sign in any time; everything you earn follows you to every device.",
  };
  const cards = progress.cards > 0 ? ` and ${progress.cards.toLocaleString("en-US")} ${progress.cards === 1 ? "card" : "cards"}` : "";
  return {
    title: "Keep your progress safe.",
    body: `Level ${progress.level}${cards} live only in this browser. Sign in once and ${cards ? "they follow" : "it follows"} you to every device.`,
  };
}
