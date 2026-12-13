// The app badge and the opt-in daily reminder (app/today/reminders.ts), fed by the shell's open tasks
// (app/today/use-open-tasks.ts loads this module after first paint, so the reminder copy stays off Home's first paint). Both are guarded enhancements: the badge only where navigator.setAppBadge exists, the
// reminder only when the player turned Reminders on in Settings and the browser granted notifications. This is a local
// notification shown when the app opens or comes back after midnight; there is no server push.
import { remindersEnabled } from "../platform/local-toggle.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { localDay } from "./local-day.ts";
import { reminderDue, reminderFor } from "./reminders.ts";
import type { OpenTask } from "./open-tasks.ts";
import mark from "../assets/notifications/notification-mark-192.webp";
import badge from "../assets/notifications/notification-mark-96.webp";

const LAST_DAY_KEY = saveKey("reminder-last-day-v1");

type BadgeNavigator = Navigator & { setAppBadge?: (count?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

/** The app icon's badge: the number of open tasks, cleared at zero. Skipped where the browser has no Badging API. */
export function showAppBadge(count: number) {
  const nav = navigator as BadgeNavigator;
  if (typeof nav.setAppBadge !== "function") return;
  const done = count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge?.();
  done?.catch((error) => softFailure("app-badge", error));
}

const notificationsGranted = () => typeof Notification !== "undefined" && Notification.permission === "granted";

function readLastDay(): string | null {
  try { return saveStorage.getItem(LAST_DAY_KEY); } catch (error) { softFailure("reminder-day", error); return null; }
}

/** Shows today's reminder once, if it is due. */
export function maybeRemind(tasks: readonly OpenTask[], now = new Date()) {
  const dayKey = localDay(now);
  if (!reminderDue({ on: remindersEnabled.get(), granted: notificationsGranted(), openCount: tasks.length, lastDay: readLastDay(), dayKey })) return;
  const reminder = reminderFor(tasks, dayKey);
  if (!reminder) return;
  try {
    saveStorage.setItem(LAST_DAY_KEY, dayKey);
    new Notification(reminder.title, { body: reminder.body, icon: mark, badge, tag: "paper-fu-daily" });
  } catch (error) { softFailure("daily-reminder", error); }
}

/** Puts the badge on the open-task count and offers today's reminder (on open, on return, after midnight). */
export function applyReminders(tasks: readonly OpenTask[]) {
  showAppBadge(tasks.length);
  maybeRemind(tasks);
}
