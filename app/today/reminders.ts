// The daily reminder and the app badge (Overhaul v2, content/reminders.json). Pure and framework-free, so Node tests it:
// which reminder copy a day shows for the open tasks (app/today/open-tasks.ts), and whether today's reminder is due.
// The app decides the trigger and the opt-in; the copy only rotates, seeded by the day key, so one day always reads the same.
import copy from "../../content/reminders.json" with { type: "json" };
import type { OpenTask } from "./open-tasks.ts";

export type Reminder = { id: string; title: string; body: string };

const REMINDERS = copy.reminders as Reminder[];

/** The reminder copy's event id for an open task (content/reminders.json keys parked runs by their own names). */
const EVENT_FOR_TASK: Readonly<Record<string, string>> = { "story-run": "parked-story-run", "ladder-run": "parked-ladder-run" };

/** A small string hash (FNV-1a): the day key and event id pick a variant without any random state. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) value = Math.imul(value ^ text.charCodeAt(index), 0x01000193);
  return value >>> 0;
}

/** Today's reminder for these open tasks: the first task's event (else "generic"), its variant rotated by `dayKey`. */
export function reminderFor(tasks: readonly OpenTask[], dayKey: string, reminders: readonly Reminder[] = REMINDERS): Reminder | null {
  if (!tasks.length) return null;
  const event = EVENT_FOR_TASK[tasks[0].id] ?? tasks[0].id;
  const variants = reminders.filter((entry) => entry.id === event);
  const pool = variants.length ? variants : reminders.filter((entry) => entry.id === "generic");
  return pool.length ? pool[hash(`${dayKey}:${event}`) % pool.length] : null;
}

/** At most one reminder a day: on, permission granted, open work, and none shown yet on `dayKey`. */
export const reminderDue = ({ on, granted, openCount, lastDay, dayKey }: { on: boolean; granted: boolean; openCount: number; lastDay: string | null; dayKey: string }) =>
  on && granted && openCount > 0 && lastDay !== dayKey;
